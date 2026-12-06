// ============================================================
// dados.js — onde os dados do app são lidos, salvos e consultados.
//
// Hoje tudo fica guardado no navegador (localStorage).
// Na fase da nuvem (para usar no celular junto), só este arquivo
// muda. As telas continuam iguais. Por isso ele fica separado.
// ============================================================

const CHAVE_ARMAZENAMENTO = 'painel-casa-v1';

// Como os dados começam na primeira vez que o app abre.
const DADOS_INICIAIS = {
  // { id, tipo: 'entrada' | 'saida', descricao, valor, categoria, data, contaId? }
  lancamentos: [],
  // { id, nome, limite }  (limite = orçamento por mês; 0 = sem limite)
  categorias: [
    { id: 'mercado', nome: 'Mercado', limite: 0 },
    { id: 'moradia', nome: 'Moradia', limite: 0 },
    { id: 'transporte', nome: 'Transporte', limite: 0 },
    { id: 'lazer', nome: 'Lazer', limite: 0 },
    { id: 'saude', nome: 'Saúde', limite: 0 },
    { id: 'contas', nome: 'Contas da casa', limite: 0 },
    { id: 'outros', nome: 'Outros', limite: 0 },
  ],
  // { id, nome, valor, dia, categoria, pagas: ['2026-11', '2026-12', ...] }
  contasFixas: [],
  // { id, nome, alvo, guardado, prazo }
  metas: [],
  // { id, destino, data, orcamento, guardado, checklist: [{ texto, feito }] }
  viagens: [],
  // { id, titulo, data, hora, repete: 'nao' | 'semanal' }
  compromissos: [],
};

function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const Dados = {
  estado: null,

  // ---------- Ler e gravar ----------
  carregar() {
    let salvo = null;
    try {
      salvo = JSON.parse(localStorage.getItem(CHAVE_ARMAZENAMENTO));
    } catch {
      salvo = null;
    }
    this.estado = { ...structuredClone(DADOS_INICIAIS), ...(salvo || {}) };
  },

  salvar() {
    localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(this.estado));
  },

  buscar(lista, id) {
    return this.estado[lista].find((item) => item.id === id);
  },

  adicionar(lista, item) {
    const novo = { ...item, id: novoId() };
    this.estado[lista].push(novo);
    this.salvar();
    return novo;
  },

  atualizar(lista, id, mudancas) {
    const item = this.buscar(lista, id);
    if (item) {
      Object.assign(item, mudancas);
      this.salvar();
    }
    return item;
  },

  remover(lista, id) {
    this.estado[lista] = this.estado[lista].filter((item) => item.id !== id);
    this.salvar();
  },

  // ---------- Backup ----------
  exportar() {
    return JSON.stringify(this.estado, null, 2);
  },

  importar(texto) {
    const dados = JSON.parse(texto);
    if (!dados || !Array.isArray(dados.lancamentos)) throw new Error('Arquivo inválido');
    this.estado = { ...structuredClone(DADOS_INICIAIS), ...dados };
    this.salvar();
  },

  apagarTudo() {
    this.estado = structuredClone(DADOS_INICIAIS);
    this.salvar();
  },

  // ---------- Consultas (perguntas que as telas fazem aos dados) ----------
  lancamentosDoMes(mes) {
    return this.estado.lancamentos
      .filter((l) => l.data.startsWith(mes))
      .sort((a, b) => b.data.localeCompare(a.data));
  },

  contaPaga(conta, mes) {
    return conta.pagas.includes(mes);
  },

  resumoDoMes(mes) {
    const doMes = this.lancamentosDoMes(mes);
    const entradas = soma(doMes.filter((l) => l.tipo === 'entrada'));
    const gastos = soma(doMes.filter((l) => l.tipo === 'saida'));
    const contasPendentes = this.estado.contasFixas
      .filter((c) => !this.contaPaga(c, mes))
      .sort((a, b) => a.dia - b.dia);
    const aPagar = soma(contasPendentes);
    return {
      lancamentos: doMes,
      entradas,
      gastos,
      contasPendentes,
      aPagar,
      saldo: entradas - gastos,
      // "livre" = o que sobra depois de pagar as contas fixas que faltam
      livre: entradas - gastos - aPagar,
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

  // Contas fixas que vencem num dia (dia 31 vira o último dia em meses curtos)
  contasDoDia(iso) {
    const data = deISO(iso);
    const mes = iso.slice(0, 7);
    const ultimo = ultimoDiaDoMes(mes);
    return this.estado.contasFixas
      .filter((c) => Math.min(c.dia, ultimo) === data.getDate())
      .map((c) => ({ ...c, paga: this.contaPaga(c, mes) }));
  },

  // ---------- Dados de exemplo (para ver o app preenchido) ----------
  carregarExemplo() {
    const h = hoje();
    const mes = chaveMes(h);
    const diaHoje = h.getDate();
    const noMes = (dia) => `${mes}-${String(Math.min(dia, diaHoje)).padStart(2, '0')}`;
    const daquiA = (n) => paraISO(somarDias(h, n));

    const e = structuredClone(DADOS_INICIAIS);
    const limites = { mercado: 1500, moradia: 2000, transporte: 600, lazer: 400, saude: 300, contas: 500, outros: 300 };
    e.categorias.forEach((c) => { c.limite = limites[c.id] || 0; });

    const lanc = (tipo, descricao, valor, dia, categoria = '') => ({
      id: novoId(), tipo, descricao, valor, data: noMes(dia), categoria,
    });
    e.lancamentos = [
      lanc('entrada', 'Salário (pessoa 1)', 5200, 5),
      lanc('entrada', 'Salário (pessoa 2)', 3300, 5),
      lanc('saida', 'Mercado', 380, 2, 'mercado'),
      lanc('saida', 'Farmácia', 75, 3, 'saude'),
      lanc('saida', 'Uber', 48, 4, 'transporte'),
      lanc('saida', 'Feira', 95, 6, 'mercado'),
      lanc('saida', 'Cinema', 90, 6, 'lazer'),
      lanc('saida', 'Combustível', 220, 8, 'transporte'),
      lanc('saida', 'Delivery', 130, 9, 'lazer'),
      lanc('saida', 'Mercado', 410, 12, 'mercado'),
    ];

    const contas = [
      { nome: 'Academia', valor: 160, dia: 5, categoria: 'saude' },
      { nome: 'Aluguel', valor: 1800, dia: 10, categoria: 'moradia' },
      { nome: 'Internet', valor: 120, dia: 15, categoria: 'contas' },
      { nome: 'Luz', valor: 210, dia: 20, categoria: 'contas' },
    ];
    e.contasFixas = contas.map((c) => {
      const conta = { ...c, id: novoId(), pagas: [] };
      if (c.dia < diaHoje) {
        conta.pagas.push(mes);
        e.lancamentos.push({ ...lanc('saida', c.nome, c.valor, c.dia, c.categoria), contaId: conta.id });
      }
      return conta;
    });

    e.metas = [
      { id: novoId(), nome: 'Reserva de emergência', alvo: 15000, guardado: 9300, prazo: daquiA(365) },
      { id: novoId(), nome: 'Notebook novo', alvo: 6000, guardado: 2100, prazo: daquiA(240) },
    ];

    e.viagens = [
      {
        id: novoId(), destino: 'Praia nas férias', data: daquiA(200), orcamento: 5000, guardado: 2400,
        checklist: [
          { texto: 'Pedir férias no trabalho', feito: true },
          { texto: 'Reservar hospedagem', feito: true },
          { texto: 'Comprar passagens', feito: false },
          { texto: 'Fazer a mala', feito: false },
        ],
      },
      { id: novoId(), destino: 'Fim de semana na serra', data: daquiA(40), orcamento: 1200, guardado: 900, checklist: [] },
    ];

    e.compromissos = [
      { id: novoId(), titulo: 'Reunião de equipe', data: daquiA(1), hora: '09:00', repete: 'nao' },
      { id: novoId(), titulo: 'Academia', data: daquiA(1), hora: '18:30', repete: 'semanal' },
      { id: novoId(), titulo: 'Dentista', data: daquiA(2), hora: '14:00', repete: 'nao' },
      { id: novoId(), titulo: 'Academia', data: daquiA(3), hora: '18:30', repete: 'semanal' },
      { id: novoId(), titulo: 'Jantar com amigos', data: daquiA(4), hora: '20:00', repete: 'nao' },
      { id: novoId(), titulo: 'Feira e compras', data: daquiA(5), hora: '', repete: 'nao' },
    ];

    this.estado = e;
    this.salvar();
  },
};
