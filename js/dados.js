// ============================================================
// dados.js — onde os dados do app são lidos, salvos e consultados.
//
// Fase 3: os dados ficam na nuvem (Supabase) e são compartilhados
// por todos os membros da "casa". Uma cópia fica guardada no
// aparelho para o app abrir rápido (e mostrar algo sem internet).
//
// Como funciona salvar: a mudança é feita na hora na memória
// (a tela já atualiza) e enviada para a nuvem logo em seguida.
// Quando outro aparelho muda algo, o Supabase avisa em tempo real
// e aplicamos a mudança aqui também.
// ============================================================

const LISTAS = ['lancamentos', 'categorias', 'contasFixas', 'metas', 'viagens', 'compromissos'];
const CHAVE_CACHE = 'painel-casa-nuvem-v1';   // cópia dos dados da nuvem neste aparelho
const CHAVE_ANTIGA = 'painel-casa-v1';        // dados da versão 1 (antes da nuvem)

// Formato de cada lista:
//  lancamentos:  { id, tipo: 'entrada'|'saida', descricao, valor, categoria, data, contaId?, contaMes? }
//  categorias:   { id, nome, limite }   (limite = orçamento por mês; 0 = sem limite)
//  contasFixas:  { id, nome, valor, dia, categoria, desde: '2026-12', parcelas, pagas: ['2026-12', ...] }
//                parcelas: 0 = todo mês | 1 = uma vez só | N = parcelado em N meses
//  metas:        { id, nome, alvo, guardado, prazo }
//  viagens:      { id, destino, data, orcamento, guardado, checklist: [{ texto, feito }] }
//  compromissos: { id, titulo, data, hora, repete: 'nao'|'semanal' }

const CATEGORIAS_PADRAO = [
  { id: 'mercado', nome: 'Mercado', limite: 0 },
  { id: 'moradia', nome: 'Moradia', limite: 0 },
  { id: 'transporte', nome: 'Transporte', limite: 0 },
  { id: 'lazer', nome: 'Lazer', limite: 0 },
  { id: 'saude', nome: 'Saúde', limite: 0 },
  { id: 'contas', nome: 'Contas da casa', limite: 0 },
  { id: 'outros', nome: 'Outros', limite: 0 },
];

function estadoVazio() {
  return Object.fromEntries(LISTAS.map((lista) => [lista, []]));
}

function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Completa contas antigas com os campos novos (desde, parcelas…)
function normalizarConta(c) {
  c.pagas = Array.isArray(c.pagas) ? c.pagas : [];
  c.parcelas = Number(c.parcelas) || 0;
  c.dia = Number(c.dia) || 1;
  if (!c.desde) c.desde = c.pagas.length ? [...c.pagas].sort()[0] : chaveMes(hoje());
  return c;
}

// Conexão com o Supabase (a biblioteca vem do <script> no index.html)
const db = typeof supabase !== 'undefined'
  ? supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA)
  : null;

const Dados = {
  estado: estadoVazio(),
  usuario: null,       // quem está logado
  casa: null,          // { id, nome, codigo_convite }
  totalMembros: 1,
  canal: null,         // conexão de tempo real
  aoMudar: null,       // app.js define: o que fazer quando chega mudança de outro aparelho
  aoErro: null,        // app.js define: como mostrar um erro

  // =================== Login ===================
  async entrar(email, senha) {
    const { error } = await db.auth.signInWithPassword({ email, password: senha });
    if (error) throw error;
  },

  async criarConta(email, senha, nome) {
    const { data, error } = await db.auth.signUp({
      email,
      password: senha,
      options: {
        emailRedirectTo: location.origin + location.pathname,
        data: { nome }, // fica guardado junto com a conta da pessoa
      },
    });
    if (error) throw error;
    return { precisaConfirmar: !data.session };
  },

  // O nome que a pessoa escolheu no cadastro (para o "Bom dia, Fulano!")
  nomeUsuario() {
    return this.usuario?.user_metadata?.nome || '';
  },

  async mudarNome(nome) {
    const { data, error } = await db.auth.updateUser({ data: { nome: nome.trim() } });
    if (error) throw error;
    this.usuario = data.user;
  },

  async sair() {
    this.pararTempoReal();
    localStorage.removeItem(CHAVE_CACHE);
    this.estado = estadoVazio();
    this.casa = null;
    await db.auth.signOut();
  },

  // =================== Casa ===================
  async buscarCasa() {
    const { data, error } = await db
      .from('membros')
      .select('casas(id, nome, codigo_convite)')
      .eq('user_id', this.usuario.id)
      .limit(1);
    if (error) throw error;
    this.casa = data[0]?.casas || null;
    if (this.casa) {
      const { count } = await db
        .from('membros')
        .select('user_id', { count: 'exact', head: true })
        .eq('casa_id', this.casa.id);
      this.totalMembros = count || 1;
    }
    return this.casa;
  },

  async criarCasa(nome, levarDadosAntigos) {
    const { error } = await db.rpc('criar_casa', { nome_casa: nome });
    if (error) throw error;
    await this.buscarCasa();
    if (levarDadosAntigos && this.dadosAntigos()) await this.levarDadosAntigos();
    else await this.enviarVarios(CATEGORIAS_PADRAO.map((item) => ({ lista: 'categorias', item })));
  },

  async entrarNaCasa(codigo) {
    const { error } = await db.rpc('entrar_na_casa', { codigo });
    if (error) throw error;
    await this.buscarCasa();
  },

  // Dados da versão 1, que ficaram salvos só neste aparelho
  dadosAntigos() {
    try {
      const d = JSON.parse(localStorage.getItem(CHAVE_ANTIGA));
      if (d && LISTAS.some((l) => l !== 'categorias' && Array.isArray(d[l]) && d[l].length)) return d;
    } catch { /* arquivo estranho: ignora */ }
    return null;
  },

  async levarDadosAntigos() {
    const d = this.dadosAntigos();
    if (!d) return;
    const pares = [];
    LISTAS.forEach((lista) => (d[lista] || []).forEach((item) => {
      pares.push({ lista, item: lista === 'contasFixas' ? normalizarConta({ ...item }) : item });
    }));
    if (!d.categorias?.length) CATEGORIAS_PADRAO.forEach((item) => pares.push({ lista: 'categorias', item }));
    await this.enviarVarios(pares);
    // Guarda uma cópia com outro nome (por segurança) e para de oferecer
    localStorage.setItem(`${CHAVE_ANTIGA}-ja-enviado`, localStorage.getItem(CHAVE_ANTIGA));
    localStorage.removeItem(CHAVE_ANTIGA);
  },

  // =================== Carregar ===================
  lerCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CHAVE_CACHE));
      if (c && this.usuario && c.usuarioId === this.usuario.id && c.casa) {
        this.casa = c.casa;
        this.totalMembros = c.totalMembros || 1;
        this.estado = { ...estadoVazio(), ...c.estado };
        this.normalizar();
        return true;
      }
    } catch { /* cache estragado: ignora */ }
    return false;
  },

  salvarCache() {
    if (!this.usuario || !this.casa) return;
    localStorage.setItem(CHAVE_CACHE, JSON.stringify({
      usuarioId: this.usuario.id, casa: this.casa, totalMembros: this.totalMembros, estado: this.estado,
    }));
  },

  async carregar() {
    // O Supabase entrega no máximo 1000 linhas por vez, então buscamos em "páginas"
    const linhas = [];
    const passo = 1000;
    for (let de = 0; ; de += passo) {
      const { data, error } = await db
        .from('itens')
        .select('id, lista, dados')
        .eq('casa_id', this.casa.id)
        .order('id')
        .range(de, de + passo - 1);
      if (error) throw error;
      linhas.push(...data);
      if (data.length < passo) break;
    }
    const novo = estadoVazio();
    linhas.forEach((linha) => novo[linha.lista]?.push({ ...linha.dados, id: linha.id }));
    this.estado = novo;
    this.normalizar();
    this.salvarCache();
  },

  normalizar() {
    this.estado.contasFixas.forEach(normalizarConta);
    this.estado.viagens.forEach((v) => { v.checklist = Array.isArray(v.checklist) ? v.checklist : []; });
  },

  // =================== Tempo real ===================
  ligarTempoReal() {
    this.pararTempoReal();
    const casaId = this.casa.id;
    const daCasa = { schema: 'public', table: 'itens', filter: `casa_id=eq.${casaId}` };
    this.canal = db.channel(`itens-${casaId}`)
      .on('postgres_changes', { event: 'INSERT', ...daCasa }, (msg) => this.aplicarRemoto(msg.new))
      .on('postgres_changes', { event: 'UPDATE', ...daCasa }, (msg) => this.aplicarRemoto(msg.new))
      // Apagar não aceita filtro no Supabase: conferimos a casa aqui
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'itens' }, (msg) => {
        if (msg.old?.casa_id === casaId) this.removerLocal(msg.old.id);
      })
      .subscribe();
  },

  pararTempoReal() {
    if (this.canal) {
      db.removeChannel(this.canal);
      this.canal = null;
    }
  },

  aplicarRemoto(linha) {
    const lista = this.estado[linha.lista];
    if (!lista) return;
    const item = { ...linha.dados, id: linha.id };
    const i = lista.findIndex((x) => x.id === item.id);
    if (i >= 0) lista[i] = item;
    else lista.push(item);
    this.normalizar();
    this.salvarCache();
    this.aoMudar?.();
  },

  removerLocal(id) {
    let mudou = false;
    LISTAS.forEach((lista) => {
      const antes = this.estado[lista].length;
      this.estado[lista] = this.estado[lista].filter((x) => x.id !== id);
      if (this.estado[lista].length !== antes) mudou = true;
    });
    if (mudou) {
      this.salvarCache();
      this.aoMudar?.();
    }
  },

  // =================== Mudar dados ===================
  buscar(lista, id) {
    return this.estado[lista].find((item) => item.id === id);
  },

  adicionar(lista, item) {
    const novo = { ...item, id: novoId() };
    this.estado[lista].push(novo);
    this.enviar(lista, novo);
    return novo;
  },

  atualizar(lista, id, mudancas) {
    const item = this.buscar(lista, id);
    if (!item) return null;
    Object.assign(item, mudancas);
    this.enviar(lista, item);
    return item;
  },

  remover(lista, id) {
    this.estado[lista] = this.estado[lista].filter((item) => item.id !== id);
    this.salvarCache();
    this.apagarNaNuvem(id);
  },

  async enviar(lista, item) {
    this.salvarCache();
    const { id, ...dados } = item;
    const { error } = await db.from('itens').upsert({
      casa_id: this.casa.id, id, lista, dados, atualizado_em: new Date().toISOString(),
    });
    if (error) this.falhou(error);
  },

  async apagarNaNuvem(id) {
    const { error } = await db.from('itens').delete().eq('casa_id', this.casa.id).eq('id', id);
    if (error) this.falhou(error);
  },

  // Envia muitos itens de uma vez (dados antigos, backup)
  async enviarVarios(pares) {
    const linhas = pares.map(({ lista, item }) => {
      const { id, ...dados } = item;
      return { casa_id: this.casa.id, id: id || novoId(), lista, dados };
    });
    for (let i = 0; i < linhas.length; i += 500) {
      const { error } = await db.from('itens').upsert(linhas.slice(i, i + 500));
      if (error) throw error;
    }
  },

  falhou(error) {
    console.error(error);
    this.aoErro?.('Não deu para salvar na nuvem (sem internet?). Recarregando os dados…');
    this.carregar().then(() => this.aoMudar?.()).catch(() => {});
  },

  // =================== Backup ===================
  exportar() {
    return JSON.stringify(this.estado, null, 2);
  },

  // Junta o backup com o que já existe na nuvem
  async importar(texto) {
    const d = JSON.parse(texto);
    if (!d || !Array.isArray(d.lancamentos)) throw new Error('Arquivo inválido');
    const pares = [];
    LISTAS.forEach((lista) => (d[lista] || []).forEach((item) => {
      pares.push({ lista, item: lista === 'contasFixas' ? normalizarConta({ ...item }) : item });
    }));
    await this.enviarVarios(pares);
    await this.carregar();
  },

  // =================== Consultas (perguntas que as telas fazem) ===================
  lancamentosDoMes(mes) {
    return this.estado.lancamentos
      .filter((l) => l.data.startsWith(mes))
      .sort((a, b) => b.data.localeCompare(a.data));
  },

  contaPaga(conta, mes) {
    return conta.pagas.includes(mes);
  },

  // A conta tem vencimento neste mês? (considera início e parcelas)
  venceNoMes(conta, mes) {
    if (mes < conta.desde) return false;
    return !conta.parcelas || mesesEntre(conta.desde, mes) < conta.parcelas;
  },

  // "3/10" para contas parceladas; "" para as outras
  parcelaDoMes(conta, mes) {
    return conta.parcelas > 1 ? `${mesesEntre(conta.desde, mes) + 1}/${conta.parcelas}` : '';
  },

  contasDoMes(mes) {
    return this.estado.contasFixas
      .filter((c) => this.venceNoMes(c, mes))
      .sort((a, b) => a.dia - b.dia);
  },

  // Contas de meses anteriores que ninguém marcou como pagas (até 2 anos atrás)
  contasAtrasadas(mesAtual) {
    const atrasadas = [];
    const limite = somarMeses(mesAtual, -24);
    this.estado.contasFixas.forEach((conta) => {
      for (let m = conta.desde > limite ? conta.desde : limite; m < mesAtual; m = somarMeses(m, 1)) {
        if (this.venceNoMes(conta, m) && !this.contaPaga(conta, m)) atrasadas.push({ conta, mes: m });
      }
    });
    return atrasadas.sort((a, b) => a.mes.localeCompare(b.mes) || a.conta.dia - b.conta.dia);
  },

  resumoDoMes(mes) {
    const doMes = this.lancamentosDoMes(mes);
    const entradas = soma(doMes.filter((l) => l.tipo === 'entrada'));
    const gastos = soma(doMes.filter((l) => l.tipo === 'saida'));
    const contasDoMes = this.contasDoMes(mes);
    const contasPendentes = contasDoMes.filter((c) => !this.contaPaga(c, mes));
    const aPagar = soma(contasPendentes);
    const atrasadas = mes === chaveMes(hoje()) ? this.contasAtrasadas(mes) : [];
    const atrasado = atrasadas.reduce((total, a) => total + (Number(a.conta.valor) || 0), 0);
    return {
      lancamentos: doMes,
      entradas,
      gastos,
      contasDoMes,
      contasPendentes,
      aPagar,
      atrasadas,
      atrasado,
      saldo: entradas - gastos,
      // "livre" = o que sobra depois de pagar as contas que faltam (do mês e atrasadas)
      livre: entradas - gastos - aPagar - atrasado,
    };
  },

  gastoPorCategoria(mes) {
    const gastos = this.lancamentosDoMes(mes).filter((l) => l.tipo === 'saida');
    const linhas = this.estado.categorias.map((c) => ({
      id: c.id,
      nome: c.nome,
      limite: Number(c.limite) || 0,
      gasto: soma(gastos.filter((l) => l.categoria === c.id)),
    }));
    const semCategoria = soma(gastos.filter((l) => !this.buscar('categorias', l.categoria)));
    if (semCategoria > 0) linhas.push({ id: '', nome: 'Sem categoria', limite: 0, gasto: semCategoria });
    return linhas.filter((l) => l.gasto > 0 || l.limite > 0).sort((a, b) => b.gasto - a.gasto);
  },

  nomeCategoria(id) {
    const categoria = this.buscar('categorias', id);
    return categoria ? categoria.nome : 'Sem categoria';
  },

  // Compromissos de um dia, incluindo os que se repetem toda semana
  compromissosDoDia(iso) {
    const diaDaSemana = deISO(iso).getDay();
    return this.estado.compromissos
      .filter((c) => c.data === iso
        || (c.repete === 'semanal' && c.data <= iso && deISO(c.data).getDay() === diaDaSemana))
      .sort((a, b) => (a.hora || '').localeCompare(b.hora || ''));
  },

  // Contas que vencem num dia (dia 31 vira o último dia em meses curtos)
  contasDoDia(iso) {
    const data = deISO(iso);
    const mes = iso.slice(0, 7);
    const ultimo = ultimoDiaDoMes(mes);
    return this.contasDoMes(mes)
      .filter((c) => Math.min(c.dia, ultimo) === data.getDate())
      .map((c) => ({ ...c, paga: this.contaPaga(c, mes) }));
  },
};
