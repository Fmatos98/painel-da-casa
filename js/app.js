// ============================================================
// app.js — o "cérebro" da interface:
//  - cuida do login e de qual casa abrir
//  - guarda qual tela está aberta (UI)
//  - desenha a tela (render)
//  - responde aos cliques (Acoes) e aos formulários
// ============================================================

// Estado da interface (o que está sendo visto agora, não são dados salvos)
const UI = {
  fase: 'carregando',   // carregando | login | casa | semConexao | app
  tela: 'inicio',
  mes: chaveMes(hoje()), // mês visto em Finanças
  semana: 0,             // 0 = esta semana, -1 = anterior, 1 = próxima
  modoLogin: 'entrar',   // entrar | criar
  redesenharDepois: false,
};
const TELAS = ['inicio', 'financas', 'metas', 'viagens', 'semana', 'ajustes'];

function render() {
  const conteudo = document.getElementById('conteudo');
  document.body.classList.toggle('sem-menu', UI.fase !== 'app');
  conteudo.innerHTML = UI.fase === 'app' ? Telas[UI.tela]() : Telas[UI.fase]();
  document.querySelectorAll('.menu button').forEach((b) => {
    b.classList.toggle('ativo', b.dataset.id === UI.tela);
  });
}

// Mensagem rápida que aparece embaixo e some sozinha
let temporizadorAviso;
function avisar(texto) {
  const aviso = document.getElementById('aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.hidden = true; }, 5000);
}

// Traduz os erros mais comuns do Supabase
function traduzirErro(erro) {
  const msg = erro?.message || String(erro);
  if (/Invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(msg)) return 'Você ainda não confirmou o e-mail. Procure a mensagem na caixa de entrada (e no spam).';
  if (/already registered/i.test(msg)) return 'Esse e-mail já tem conta. Use "Já tenho conta" para entrar.';
  if (/Signups not allowed|signup.*disabled/i.test(msg)) return 'Cadastro fechado. Fale com quem configurou o app.';
  if (/Password should be/i.test(msg)) return 'Senha fraca demais. Use pelo menos 8 caracteres.';
  if (/rate limit|too many/i.test(msg)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Sem conexão com a internet.';
  return msg;
}

// ============================================================
// Login e casa
// ============================================================

// Chamada sempre que o login muda (abrir o app, entrar, sair)
async function iniciar(sessao) {
  const usuario = sessao?.user || null;
  if (UI.fase !== 'carregando' && usuario?.id === Dados.usuario?.id) return; // nada mudou
  Dados.usuario = usuario;

  if (!usuario) {
    Dados.pararTempoReal();
    UI.fase = 'login';
    render();
    return;
  }

  // Mostra na hora o que estava guardado no aparelho; depois atualiza pela nuvem
  const temCopia = Dados.lerCache();
  if (temCopia) {
    UI.fase = 'app';
    render();
  }
  try {
    await Dados.buscarCasa();
    if (!Dados.casa) {
      UI.fase = 'casa';
      render();
      return;
    }
    await abrirCasa();
  } catch (erro) {
    console.error(erro);
    if (temCopia) avisar('Sem conexão: mostrando os dados guardados neste aparelho.');
    else {
      UI.fase = 'semConexao';
      render();
    }
  }
}

async function abrirCasa() {
  await Dados.carregar();
  Dados.ligarTempoReal();
  UI.fase = 'app';
  render();
}

// Formulários das telas de login/casa (os que têm data-form="...")
const Formularios = {
  async entrar({ email, senha }) {
    await Dados.entrar(email.trim(), senha);
    // quem continua daqui é o "onAuthStateChange", lá embaixo
  },

  async criarConta({ nome, email, senha, senha2 }) {
    if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
    if (senha !== senha2) throw new Error('As duas senhas não são iguais.');
    const { precisaConfirmar } = await Dados.criarConta(email.trim(), senha, nome.trim());
    if (precisaConfirmar) {
      return 'Conta criada! Enviamos um e-mail de confirmação: abra e toque no link. Depois é só entrar aqui.';
    }
    return '';
  },

  async criarCasa({ nome }) {
    const levar = !!Dados.dadosAntigos()
      && confirm('Encontrei dados salvos neste aparelho (da versão anterior do app). Quer levar esses dados para a casa na nuvem?');
    await Dados.criarCasa(nome, levar);
    await abrirCasa();
    avisar('Casa criada! Convide a outra pessoa em Ajustes.');
  },

  async entrarNaCasa({ codigo }) {
    await Dados.entrarNaCasa(codigo);
    await abrirCasa();
    avisar(`Você entrou em "${Dados.casa.nome}"!`);
  },
};

// ============================================================
// Janela de formulário (uma janela que serve para tudo)
// campos: [{ nome, rotulo, tipo, valor, obrigatorio, dica, opcoes, min, max }]
// ============================================================
function abrirFormulario({ titulo, campos, aoSalvar, aoExcluir }) {
  const modal = document.getElementById('modal');
  const form = document.getElementById('modal-form');

  form.innerHTML = `
    <h2>${esc(titulo)}</h2>
    ${campos.map(campoHTML).join('')}
    <div class="modal-botoes">
      ${aoExcluir ? '<button type="button" class="btn perigo" id="btn-excluir">Excluir</button>' : ''}
      <span class="espaco"></span>
      <button type="button" class="btn" id="btn-cancelar">Cancelar</button>
      <button type="submit" class="btn primario">Salvar</button>
    </div>`;

  form.onsubmit = (evento) => {
    evento.preventDefault();
    const valores = {};
    campos.forEach((c) => {
      const valor = form.elements[c.nome].value;
      valores[c.nome] = (c.tipo === 'dinheiro' || c.tipo === 'number') ? Number(valor) || 0 : valor.trim();
    });
    aoSalvar(valores);
    modal.close();
    render();
  };

  document.getElementById('btn-cancelar').onclick = () => modal.close();
  if (aoExcluir) {
    document.getElementById('btn-excluir').onclick = () => {
      if (!confirm('Excluir mesmo? Não dá para desfazer.')) return;
      aoExcluir();
      modal.close();
      render();
    };
  }

  modal.showModal();
  form.querySelector('input, select')?.focus();
}

function campoHTML(c) {
  const valor = c.valor ?? '';
  const obrigatorio = c.obrigatorio ? 'required' : '';
  let entrada;
  if (c.tipo === 'select') {
    const opcoes = c.opcoes.map((o) =>
      `<option value="${esc(o.valor)}" ${String(o.valor) === String(valor) ? 'selected' : ''}>${esc(o.texto)}</option>`).join('');
    entrada = `<select name="${c.nome}" ${obrigatorio}>${opcoes}</select>`;
  } else {
    const tipo = c.tipo === 'dinheiro' ? 'number' : (c.tipo || 'text');
    const extras = [
      c.tipo === 'dinheiro' ? 'step="0.01" min="0" inputmode="decimal"' : '',
      c.min !== undefined ? `min="${c.min}"` : '',
      c.max !== undefined ? `max="${c.max}"` : '',
    ].join(' ');
    entrada = `<input type="${tipo}" name="${c.nome}" value="${esc(valor)}" placeholder="${esc(c.dica || '')}" ${extras} ${obrigatorio}>`;
  }
  return `<label class="campo"><span>${esc(c.rotulo)}</span>${entrada}</label>`;
}

function opcoesCategorias() {
  return [...Dados.estado.categorias]
    .sort((a, b) => a.nome.localeCompare(b.nome))
    .map((c) => ({ valor: c.id, texto: c.nome }));
}

// ---------- Formulários de cada coisa ----------
function formLancamento(l) {
  const novo = !l.id;
  const entrada = l.tipo === 'entrada';
  const campos = [
    { nome: 'descricao', rotulo: 'Descrição', valor: l.descricao, obrigatorio: true, dica: entrada ? 'Salário' : 'Mercado' },
    { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'dinheiro', valor: l.valor, obrigatorio: true },
    { nome: 'data', rotulo: 'Data', tipo: 'date', valor: l.data, obrigatorio: true },
  ];
  if (!entrada) campos.push({ nome: 'categoria', rotulo: 'Categoria', tipo: 'select', valor: l.categoria, opcoes: opcoesCategorias() });

  abrirFormulario({
    titulo: novo ? (entrada ? 'Nova entrada' : 'Novo gasto') : (entrada ? 'Editar entrada' : 'Editar gasto'),
    campos,
    aoSalvar: (v) => (novo ? Dados.adicionar('lancamentos', { tipo: l.tipo, categoria: '', ...v }) : Dados.atualizar('lancamentos', l.id, v)),
    aoExcluir: novo ? null : () => {
      // Se o gasto veio de "Marcar paga", a conta volta a ficar pendente
      const conta = l.contaId && Dados.buscar('contasFixas', l.contaId);
      if (conta) {
        const mes = l.contaMes || l.data.slice(0, 7);
        Dados.atualizar('contasFixas', conta.id, { pagas: conta.pagas.filter((m) => m !== mes) });
      }
      Dados.remover('lancamentos', l.id);
    },
  });
}

function formConta(c) {
  const nova = !c.id;
  const vencimento = nova
    ? paraISO(hoje())
    : `${c.desde}-${String(Math.min(c.dia, ultimoDiaDoMes(c.desde))).padStart(2, '0')}`;
  const repeticoes = [
    { valor: '0', texto: 'Todo mês (conta fixa)' },
    { valor: '1', texto: 'Só uma vez' },
    ...Array.from({ length: 47 }, (_, i) => ({ valor: String(i + 2), texto: `Parcelado em ${i + 2}x` })),
  ];

  abrirFormulario({
    titulo: nova ? 'Nova conta a pagar' : 'Editar conta',
    campos: [
      { nome: 'nome', rotulo: 'Nome', valor: c.nome, obrigatorio: true, dica: 'Aluguel' },
      { nome: 'valor', rotulo: 'Valor de cada mês (R$)', tipo: 'dinheiro', valor: c.valor, obrigatorio: true },
      { nome: 'repete', rotulo: 'Repete?', tipo: 'select', valor: String(c.parcelas ?? 0), opcoes: repeticoes },
      { nome: 'vencimento', rotulo: 'Primeiro vencimento', tipo: 'date', valor: vencimento, obrigatorio: true },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', valor: c.categoria || 'contas', opcoes: opcoesCategorias() },
    ],
    aoSalvar: (v) => {
      const dados = {
        nome: v.nome,
        valor: v.valor,
        categoria: v.categoria,
        dia: deISO(v.vencimento).getDate(),
        desde: v.vencimento.slice(0, 7),
        parcelas: Number(v.repete) || 0,
      };
      if (nova) Dados.adicionar('contasFixas', { ...dados, pagas: [] });
      else Dados.atualizar('contasFixas', c.id, dados);
    },
    aoExcluir: nova ? null : () => Dados.remover('contasFixas', c.id),
  });
}

function formMeta(m) {
  const nova = !m.id;
  abrirFormulario({
    titulo: nova ? 'Nova meta' : 'Editar meta',
    campos: [
      { nome: 'nome', rotulo: 'Nome da meta', valor: m.nome, obrigatorio: true, dica: 'Reserva de emergência' },
      { nome: 'alvo', rotulo: 'Quanto quer juntar (R$)', tipo: 'dinheiro', valor: m.alvo, obrigatorio: true },
      { nome: 'guardado', rotulo: 'Quanto já tem guardado (R$)', tipo: 'dinheiro', valor: m.guardado ?? 0 },
      { nome: 'prazo', rotulo: 'Até quando (opcional)', tipo: 'date', valor: m.prazo },
    ],
    aoSalvar: (v) => (nova ? Dados.adicionar('metas', v) : Dados.atualizar('metas', m.id, v)),
    aoExcluir: nova ? null : () => Dados.remover('metas', m.id),
  });
}

function formViagem(v) {
  const nova = !v.id;
  abrirFormulario({
    titulo: nova ? 'Nova viagem' : 'Editar viagem',
    campos: [
      { nome: 'destino', rotulo: 'Destino', valor: v.destino, obrigatorio: true, dica: 'Praia nas férias' },
      { nome: 'data', rotulo: 'Data da ida', tipo: 'date', valor: v.data, obrigatorio: true },
      { nome: 'orcamento', rotulo: 'Quanto vai custar (R$)', tipo: 'dinheiro', valor: v.orcamento, obrigatorio: true },
      { nome: 'guardado', rotulo: 'Quanto já tem guardado (R$)', tipo: 'dinheiro', valor: v.guardado ?? 0 },
    ],
    aoSalvar: (val) => (nova ? Dados.adicionar('viagens', { ...val, checklist: [] }) : Dados.atualizar('viagens', v.id, val)),
    aoExcluir: nova ? null : () => Dados.remover('viagens', v.id),
  });
}

// Serve para metas e viagens: soma um valor ao "guardado"
function formGuardar(lista, item, titulo) {
  abrirFormulario({
    titulo,
    campos: [{ nome: 'valor', rotulo: 'Quanto vocês guardaram agora? (R$)', tipo: 'dinheiro', obrigatorio: true }],
    aoSalvar: ({ valor }) => Dados.atualizar(lista, item.id, { guardado: (Number(item.guardado) || 0) + valor }),
  });
}

function formCompromisso(c) {
  const novo = !c.id;
  abrirFormulario({
    titulo: novo ? 'Novo compromisso' : 'Editar compromisso',
    campos: [
      { nome: 'titulo', rotulo: 'O quê', valor: c.titulo, obrigatorio: true, dica: 'Consulta no dentista' },
      { nome: 'data', rotulo: 'Dia', tipo: 'date', valor: c.data, obrigatorio: true },
      { nome: 'hora', rotulo: 'Horário (opcional)', tipo: 'time', valor: c.hora },
      {
        nome: 'repete', rotulo: 'Repete?', tipo: 'select', valor: c.repete,
        opcoes: [{ valor: 'nao', texto: 'Não repete' }, { valor: 'semanal', texto: 'Toda semana neste dia' }],
      },
    ],
    aoSalvar: (v) => (novo ? Dados.adicionar('compromissos', v) : Dados.atualizar('compromissos', c.id, v)),
    aoExcluir: novo ? null : () => Dados.remover('compromissos', c.id),
  });
}

function formCategoria(c) {
  const nova = !c.id;
  abrirFormulario({
    titulo: nova ? 'Nova categoria' : 'Editar categoria',
    campos: [
      { nome: 'nome', rotulo: 'Nome', valor: c.nome, obrigatorio: true, dica: 'Pets' },
      { nome: 'limite', rotulo: 'Limite por mês (R$) — deixe 0 para sem limite', tipo: 'dinheiro', valor: c.limite ?? 0 },
    ],
    aoSalvar: (v) => (nova ? Dados.adicionar('categorias', v) : Dados.atualizar('categorias', c.id, v)),
    aoExcluir: nova ? null : () => Dados.remover('categorias', c.id),
  });
}

// Pagar uma conta = registrar o gasto + marcar o mês dela como pago
function registrarPagamento(id, mes, data) {
  const conta = Dados.buscar('contasFixas', id);
  const dia = String(Math.min(conta.dia, ultimoDiaDoMes(mes))).padStart(2, '0');
  const parcela = Dados.parcelaDoMes(conta, mes);
  Dados.adicionar('lancamentos', {
    tipo: 'saida',
    descricao: parcela ? `${conta.nome} (${parcela})` : conta.nome,
    valor: conta.valor,
    categoria: conta.categoria,
    data: data || `${mes}-${dia}`,
    contaId: conta.id,
    contaMes: mes,
  });
  Dados.atualizar('contasFixas', id, { pagas: [...conta.pagas, mes] });
  render();
}

// ============================================================
// Ações: o que cada botão faz
// O nome aqui é o mesmo do data-acao="..." no HTML.
// ============================================================
const Acoes = {
  irPara(tela) {
    if (location.hash.slice(1) === tela) render();
    else location.hash = tela; // o evento "hashchange" lá embaixo desenha a tela
  },

  // Login e casa
  alternarLogin() {
    UI.modoLogin = UI.modoLogin === 'criar' ? 'entrar' : 'criar';
    render();
  },
  async sair() {
    if (!confirm('Sair da sua conta neste aparelho?')) return;
    await Dados.sair(); // o "onAuthStateChange" mostra a tela de login
  },
  tentarDeNovo() {
    UI.fase = 'carregando';
    render();
    db.auth.getSession().then(({ data }) => iniciar(data.session));
  },
  async enviarConvite() {
    const link = location.origin + location.pathname;
    const texto = `Entra no House Malavazi, o app da nossa casa: ${link}\nCrie sua conta e use o código de convite: ${Dados.casa.codigo_convite}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'House Malavazi', text: texto }); } catch { /* cancelou */ }
    } else {
      await navigator.clipboard.writeText(texto);
      avisar('Convite copiado! Cole no WhatsApp ou onde quiser.');
    }
  },
  async levarDadosAntigos() {
    if (!confirm('Enviar os dados antigos deste aparelho para a casa na nuvem?')) return;
    try {
      await Dados.levarDadosAntigos();
      await Dados.carregar();
      render();
      avisar('Dados enviados para a nuvem.');
    } catch (erro) {
      avisar(traduzirErro(erro));
    }
  },

  // Finanças
  novoLancamento(tipo) {
    formLancamento({ tipo, data: paraISO(hoje()), categoria: Dados.estado.categorias[0]?.id });
  },
  editarLancamento(id) { formLancamento(Dados.buscar('lancamentos', id)); },
  mesAnterior() { UI.mes = somarMeses(UI.mes, -1); render(); },
  proximoMes() { UI.mes = somarMeses(UI.mes, 1); render(); },
  mesAtual() { UI.mes = chaveMes(hoje()); render(); },

  // Contas a pagar
  novaConta() { formConta({}); },
  editarConta(id) { formConta(Dados.buscar('contasFixas', id)); },
  // Marcar paga no mês: no mês atual usa a data de hoje; em outro mês, o dia do vencimento
  pagarConta(id, mes) { registrarPagamento(id, mes, mes === chaveMes(hoje()) ? paraISO(hoje()) : null); },
  // Conta atrasada de um mês que passou: o dinheiro sai hoje
  pagarAtrasada(id, mes) { registrarPagamento(id, mes, paraISO(hoje())); },
  desfazerPagamento(id, mes) {
    const conta = Dados.buscar('contasFixas', id);
    Dados.estado.lancamentos
      .filter((l) => l.contaId === id && (l.contaMes || l.data.slice(0, 7)) === mes)
      .forEach((l) => Dados.remover('lancamentos', l.id));
    Dados.atualizar('contasFixas', id, { pagas: conta.pagas.filter((m) => m !== mes) });
    render();
  },

  // Metas
  novaMeta() { formMeta({}); },
  editarMeta(id) { formMeta(Dados.buscar('metas', id)); },
  guardarMeta(id) { const m = Dados.buscar('metas', id); formGuardar('metas', m, `Guardar para: ${m.nome}`); },

  // Viagens
  novaViagem() { formViagem({}); },
  editarViagem(id) { formViagem(Dados.buscar('viagens', id)); },
  guardarViagem(id) { const v = Dados.buscar('viagens', id); formGuardar('viagens', v, `Guardar para: ${v.destino}`); },
  novoItem(id) {
    const viagem = Dados.buscar('viagens', id);
    abrirFormulario({
      titulo: 'Novo item do checklist',
      campos: [{ nome: 'texto', rotulo: 'O que fazer ou levar', obrigatorio: true, dica: 'Comprar protetor solar' }],
      aoSalvar: ({ texto }) => Dados.atualizar('viagens', id, { checklist: [...viagem.checklist, { texto, feito: false }] }),
    });
  },
  alternarItem(id, indice) {
    const viagem = Dados.buscar('viagens', id);
    const checklist = viagem.checklist.map((item, i) => (i === Number(indice) ? { ...item, feito: !item.feito } : item));
    Dados.atualizar('viagens', id, { checklist });
    render();
  },
  removerItem(id, indice) {
    const viagem = Dados.buscar('viagens', id);
    Dados.atualizar('viagens', id, { checklist: viagem.checklist.filter((_, i) => i !== Number(indice)) });
    render();
  },

  // Semana
  novoCompromisso(data) { formCompromisso({ data: data || paraISO(hoje()), repete: 'nao' }); },
  editarCompromisso(id) { formCompromisso(Dados.buscar('compromissos', id)); },
  semanaAnterior() { UI.semana -= 1; render(); },
  proximaSemana() { UI.semana += 1; render(); },
  semanaAtual() { UI.semana = 0; render(); },

  // Ajustes
  mudarNome() {
    abrirFormulario({
      titulo: 'Seu nome',
      campos: [{ nome: 'nome', rotulo: 'Como o app deve te chamar', valor: Dados.nomeUsuario(), obrigatorio: true, dica: 'Fabricio' }],
      aoSalvar: ({ nome }) => {
        Dados.mudarNome(nome)
          .then(() => { render(); avisar('Nome atualizado.'); })
          .catch((erro) => avisar(traduzirErro(erro)));
      },
    });
  },
  novaCategoria() { formCategoria({}); },
  editarCategoria(id) { formCategoria(Dados.buscar('categorias', id)); },
  baixarBackup() {
    const arquivo = new Blob([Dados.exportar()], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(arquivo);
    link.download = `house-malavazi-backup-${paraISO(hoje())}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  restaurarBackup() {
    const seletor = document.createElement('input');
    seletor.type = 'file';
    seletor.accept = '.json,application/json';
    seletor.onchange = async () => {
      const arquivo = seletor.files[0];
      if (!arquivo) return;
      try {
        await Dados.importar(await arquivo.text());
        render();
        avisar('Backup restaurado.');
      } catch {
        avisar('Esse arquivo não parece um backup do House Malavazi.');
      }
    };
    seletor.click();
  },
};

// ============================================================
// Ligando tudo
// ============================================================

// Um único "ouvinte" de cliques para o app inteiro: ele procura o
// elemento com data-acao mais próximo de onde você clicou.
document.addEventListener('click', (evento) => {
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo) return;
  const acao = Acoes[alvo.dataset.acao];
  if (acao) acao(alvo.dataset.id, alvo.dataset.valor);
});

// Formulários de login/casa (data-form="nomeDoFormulario")
document.addEventListener('submit', async (evento) => {
  const form = evento.target.closest('form[data-form]');
  if (!form) return;
  evento.preventDefault();
  const erro = form.querySelector('.erro');
  const ok = form.querySelector('.ok');
  const enviar = form.querySelector('button[type=submit]');
  erro.textContent = '';
  if (ok) ok.textContent = '';
  enviar.disabled = true;
  try {
    const mensagem = await Formularios[form.dataset.form](Object.fromEntries(new FormData(form)));
    if (mensagem && ok) ok.textContent = mensagem;
  } catch (falha) {
    erro.textContent = traduzirErro(falha);
  } finally {
    enviar.disabled = false;
  }
});

// A tela atual fica no endereço (#financas, #metas…), assim o
// botão "voltar" funciona e recarregar a página não perde a tela.
window.addEventListener('hashchange', () => {
  const tela = location.hash.slice(1);
  UI.tela = TELAS.includes(tela) ? tela : 'inicio';
  if (UI.fase === 'app') render();
  window.scrollTo(0, 0);
});

// Mudança vinda de outro aparelho: redesenha (ou espera a janela fechar)
Dados.aoMudar = () => {
  if (UI.fase !== 'app') return;
  if (document.getElementById('modal').open) UI.redesenharDepois = true;
  else render();
};
Dados.aoErro = avisar;
document.getElementById('modal').addEventListener('close', () => {
  if (UI.redesenharDepois) {
    UI.redesenharDepois = false;
    render();
  }
});

// Ao voltar para o app (celular desbloqueado, aba de novo em foco),
// busca tudo da nuvem: assim nada fica para trás.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || UI.fase !== 'app' || !Dados.casa) return;
  Dados.carregar().then(() => Dados.aoMudar()).catch(() => {});
});

// Liga o "service worker" (sw.js): deixa o app instalável e abrindo sem internet.
// Só funciona quando o app é aberto por um endereço http(s), não como arquivo.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js');
}

const telaInicial = location.hash.slice(1);
if (TELAS.includes(telaInicial)) UI.tela = telaInicial;
render();

if (!db) {
  // A biblioteca do Supabase não carregou (sem internet na primeira vez)
  UI.fase = 'semConexao';
  render();
} else {
  // O Supabase avisa sempre que o login muda — inclusive ao abrir o app.
  // (setTimeout: a documentação pede para não chamar o Supabase dentro deste aviso)
  db.auth.onAuthStateChange((_evento, sessao) => {
    setTimeout(() => iniciar(sessao), 0);
  });
}
