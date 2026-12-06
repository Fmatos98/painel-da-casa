// ============================================================
// app.js — o "cérebro" da interface:
//  - guarda qual tela está aberta (UI)
//  - desenha a tela (render)
//  - responde aos cliques (Acoes)
//  - abre os formulários
// ============================================================

// Estado da interface (o que está sendo visto agora, não são dados salvos)
const UI = {
  tela: 'inicio',
  mes: chaveMes(hoje()), // mês visto em Finanças
  semana: 0,             // 0 = esta semana, -1 = anterior, 1 = próxima
};
const TELAS = ['inicio', 'financas', 'metas', 'viagens', 'semana', 'ajustes'];

function render() {
  document.getElementById('conteudo').innerHTML = Telas[UI.tela]();
  document.querySelectorAll('.menu button').forEach((b) => {
    b.classList.toggle('ativo', b.dataset.id === UI.tela);
  });
}

// ---------- Formulário genérico (uma janela que serve para tudo) ----------
// campos: [{ nome, rotulo, tipo, valor, obrigatorio, dica, opcoes, min, max }]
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
  return Dados.estado.categorias.map((c) => ({ valor: c.id, texto: c.nome }));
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
      if (conta) conta.pagas = conta.pagas.filter((m) => m !== l.data.slice(0, 7));
      Dados.remover('lancamentos', l.id);
    },
  });
}

function formConta(c) {
  const nova = !c.id;
  abrirFormulario({
    titulo: nova ? 'Nova conta fixa' : 'Editar conta fixa',
    campos: [
      { nome: 'nome', rotulo: 'Nome', valor: c.nome, obrigatorio: true, dica: 'Aluguel' },
      { nome: 'valor', rotulo: 'Valor por mês (R$)', tipo: 'dinheiro', valor: c.valor, obrigatorio: true },
      { nome: 'dia', rotulo: 'Dia do vencimento', tipo: 'number', valor: c.dia, obrigatorio: true, min: 1, max: 31 },
      { nome: 'categoria', rotulo: 'Categoria', tipo: 'select', valor: c.categoria, opcoes: opcoesCategorias() },
    ],
    aoSalvar: (v) => (nova ? Dados.adicionar('contasFixas', { ...v, pagas: [] }) : Dados.atualizar('contasFixas', c.id, v)),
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
function formGuardar(item, titulo) {
  abrirFormulario({
    titulo,
    campos: [{ nome: 'valor', rotulo: 'Quanto vocês guardaram agora? (R$)', tipo: 'dinheiro', obrigatorio: true }],
    aoSalvar: ({ valor }) => {
      item.guardado = (Number(item.guardado) || 0) + valor;
      Dados.salvar();
    },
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

// ---------- Ações: o que cada botão faz ----------
// O nome aqui é o mesmo do data-acao="..." no HTML.
const Acoes = {
  irPara(tela) {
    if (location.hash.slice(1) === tela) render();
    else location.hash = tela; // o evento "hashchange" lá embaixo desenha a tela
  },

  // Finanças
  novoLancamento(tipo) {
    formLancamento({ tipo, data: paraISO(hoje()), categoria: Dados.estado.categorias[0]?.id });
  },
  editarLancamento(id) { formLancamento(Dados.buscar('lancamentos', id)); },
  mesAnterior() { UI.mes = somarMeses(UI.mes, -1); render(); },
  proximoMes() { UI.mes = somarMeses(UI.mes, 1); render(); },
  mesAtual() { UI.mes = chaveMes(hoje()); render(); },

  // Contas fixas
  novaConta() { formConta({ dia: 10, categoria: 'contas' }); },
  editarConta(id) { formConta(Dados.buscar('contasFixas', id)); },
  pagarConta(id, mes) {
    const conta = Dados.buscar('contasFixas', id);
    const dia = String(Math.min(conta.dia, ultimoDiaDoMes(mes))).padStart(2, '0');
    const data = mes === chaveMes(hoje()) ? paraISO(hoje()) : `${mes}-${dia}`;
    // Pagar uma conta = registrar o gasto + marcar o mês como pago
    Dados.adicionar('lancamentos', {
      tipo: 'saida', descricao: conta.nome, valor: conta.valor, categoria: conta.categoria, data, contaId: conta.id,
    });
    conta.pagas.push(mes);
    Dados.salvar();
    render();
  },
  desfazerPagamento(id, mes) {
    const conta = Dados.buscar('contasFixas', id);
    conta.pagas = conta.pagas.filter((m) => m !== mes);
    Dados.estado.lancamentos = Dados.estado.lancamentos.filter((l) => !(l.contaId === id && l.data.startsWith(mes)));
    Dados.salvar();
    render();
  },

  // Metas
  novaMeta() { formMeta({}); },
  editarMeta(id) { formMeta(Dados.buscar('metas', id)); },
  guardarMeta(id) { const m = Dados.buscar('metas', id); formGuardar(m, `Guardar para: ${m.nome}`); },

  // Viagens
  novaViagem() { formViagem({}); },
  editarViagem(id) { formViagem(Dados.buscar('viagens', id)); },
  guardarViagem(id) { const v = Dados.buscar('viagens', id); formGuardar(v, `Guardar para: ${v.destino}`); },
  novoItem(id) {
    const viagem = Dados.buscar('viagens', id);
    abrirFormulario({
      titulo: 'Novo item do checklist',
      campos: [{ nome: 'texto', rotulo: 'O que fazer ou levar', obrigatorio: true, dica: 'Comprar protetor solar' }],
      aoSalvar: ({ texto }) => { viagem.checklist.push({ texto, feito: false }); Dados.salvar(); },
    });
  },
  alternarItem(id, indice) {
    const item = Dados.buscar('viagens', id).checklist[indice];
    item.feito = !item.feito;
    Dados.salvar();
    render();
  },
  removerItem(id, indice) {
    Dados.buscar('viagens', id).checklist.splice(indice, 1);
    Dados.salvar();
    render();
  },

  // Semana
  novoCompromisso(data) { formCompromisso({ data: data || paraISO(hoje()), repete: 'nao' }); },
  editarCompromisso(id) { formCompromisso(Dados.buscar('compromissos', id)); },
  semanaAnterior() { UI.semana -= 1; render(); },
  proximaSemana() { UI.semana += 1; render(); },
  semanaAtual() { UI.semana = 0; render(); },

  // Ajustes
  novaCategoria() { formCategoria({}); },
  editarCategoria(id) { formCategoria(Dados.buscar('categorias', id)); },
  baixarBackup() {
    const arquivo = new Blob([Dados.exportar()], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(arquivo);
    link.download = `painel-da-casa-backup-${paraISO(hoje())}.json`;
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
        Dados.importar(await arquivo.text());
        render();
        alert('Backup restaurado.');
      } catch {
        alert('Esse arquivo não parece um backup do Painel da Casa.');
      }
    };
    seletor.click();
  },
  carregarExemplo() {
    if (!confirm('Isso substitui seus dados atuais por dados de exemplo. Continuar?')) return;
    Dados.carregarExemplo();
    Acoes.irPara('inicio');
  },
  apagarTudo() {
    if (!confirm('Apagar TODOS os dados deste navegador? Baixe um backup antes, se quiser.')) return;
    Dados.apagarTudo();
    render();
  },
};

// ---------- Ligando tudo ----------
// Um único "ouvinte" de cliques para o app inteiro: ele procura o
// elemento com data-acao mais próximo de onde você clicou.
document.addEventListener('click', (evento) => {
  const alvo = evento.target.closest('[data-acao]');
  if (!alvo) return;
  const acao = Acoes[alvo.dataset.acao];
  if (acao) acao(alvo.dataset.id, alvo.dataset.valor);
});

// A tela atual fica no endereço (#financas, #metas…), assim o
// botão "voltar" funciona e recarregar a página não perde a tela.
window.addEventListener('hashchange', () => {
  const tela = location.hash.slice(1);
  UI.tela = TELAS.includes(tela) ? tela : 'inicio';
  render();
  window.scrollTo(0, 0);
});

// Se o notebook ficou ligado de um dia para o outro, atualiza ao voltar.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !document.getElementById('modal').open) render();
});

// Liga o "service worker" (sw.js): deixa o app instalável e abrindo sem internet.
// Só funciona quando o app é aberto por um endereço http(s), não como arquivo.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js');
}

Dados.carregar();
const telaInicial = location.hash.slice(1);
if (TELAS.includes(telaInicial)) UI.tela = telaInicial;
render();
