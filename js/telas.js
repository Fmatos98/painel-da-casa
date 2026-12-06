// ============================================================
// telas.js — cada função monta o HTML de uma tela.
// As telas só LEEM os dados. Quem muda os dados são as ações (app.js).
//
// Os botões têm data-acao="nomeDaAcao" e data-id="...".
// O app.js escuta os cliques e chama a ação com esse nome.
// ============================================================

// ---------- Pecinhas reutilizáveis ----------
function botao(texto, acao, id = '', classe = '', valor = '') {
  return `<button class="btn ${classe}" data-acao="${acao}" data-id="${esc(id)}" data-valor="${esc(valor)}">${texto}</button>`;
}

function barra(pct, cor = '') {
  return `<div class="barra"><div class="${cor}" style="width:${pct}%"></div></div>`;
}

function metrica(rotulo, valor, dica = '') {
  return `<div class="metrica" title="${esc(dica)}"><span>${rotulo}</span><strong>${valor}</strong></div>`;
}

function cabecalho(titulo, subtitulo, direita = '') {
  return `<header class="topo">
    <div><h1>${titulo}</h1><p class="sub">${subtitulo}</p></div>
    <div class="topo-acoes">${direita}</div>
  </header>`;
}

function vazio(texto) {
  return `<p class="vazio">${texto}</p>`;
}

function vazioGrande(titulo, texto, acao, rotulo) {
  return `<div class="cartao vazio-grande">
    <h2>${titulo}</h2><p class="texto-suave">${texto}</p>${botao(rotulo, acao, '', 'primario')}
  </div>`;
}

function rotuloDia(iso) {
  const n = diasAte(iso);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  const d = deISO(iso);
  return `${DIAS[d.getDay()]} ${d.getDate()}`;
}

// ---------- Linhas e cartões ----------
function linhaLancamento(l) {
  const ehEntrada = l.tipo === 'entrada';
  const detalhe = ehEntrada ? 'Entrada' : esc(Dados.nomeCategoria(l.categoria));
  return `<div class="linha-item clicavel" data-acao="editarLancamento" data-id="${l.id}">
    <div class="linha-info"><strong>${esc(l.descricao)}</strong><span>${dataCurta(l.data)} · ${detalhe}</span></div>
    <span class="valor ${ehEntrada ? 'texto-verde' : ''}">${ehEntrada ? '+' : '−'} ${dinheiro(l.valor)}</span>
  </div>`;
}

function linhaOrcamento(g) {
  const pct = porcento(g.gasto, g.limite);
  const estourou = g.limite > 0 && g.gasto > g.limite;
  const cor = estourou ? 'vermelho' : pct >= 85 ? 'amarelo' : '';
  return `<div class="orc-linha">
    <div class="orc-topo">
      <span>${esc(g.nome)}</span>
      <span class="${estourou ? 'texto-vermelho' : 'texto-suave'}">${dinheiro(g.gasto)}${g.limite ? ' / ' + dinheiro(g.limite) : ''}</span>
    </div>
    ${g.limite ? barra(pct, cor) : ''}
  </div>`;
}

function linhaConta(c, mes) {
  const paga = Dados.contaPaga(c, mes);
  const dia = Math.min(c.dia, ultimoDiaDoMes(mes));
  const atrasada = !paga && mes === chaveMes(hoje()) && dia < hoje().getDate();
  const etiqueta = atrasada ? ' <span class="pilula vermelho">Atrasada</span>' : '';
  const acao = paga
    ? `<button class="btn pequeno pago" data-acao="desfazerPagamento" data-id="${c.id}" data-valor="${mes}" title="Clique para desfazer">Paga ✓</button>`
    : botao('Marcar paga', 'pagarConta', c.id, 'pequeno', mes);
  return `<div class="linha-item">
    <div class="linha-info clicavel" data-acao="editarConta" data-id="${c.id}">
      <strong>${esc(c.nome)}${etiqueta}</strong><span>Vence dia ${dia} · ${dinheiro(c.valor)}</span>
    </div>
    ${acao}
  </div>`;
}

function cartaoMeta(m) {
  const pct = porcento(m.guardado, m.alvo);
  const falta = Math.max(0, m.alvo - m.guardado);
  let plano = '';
  if (falta === 0) plano = '<span class="pilula verde">Meta atingida!</span>';
  else if (m.prazo) {
    const meses = mesesAte(m.prazo);
    plano = meses > 0
      ? `Guardar <strong>${dinheiro(falta / meses)}</strong> por mês até ${dataLonga(m.prazo)}`
      : '<span class="texto-vermelho">O prazo já passou</span>';
  }
  return `<section class="cartao">
    <div class="cartao-topo"><h2>${esc(m.nome)}</h2>${botao('Editar', 'editarMeta', m.id, 'pequeno fantasma')}</div>
    <p class="valor-grande">${dinheiro(m.guardado)} <span class="texto-suave">de ${dinheiro(m.alvo)}</span></p>
    ${barra(pct, 'verde')}
    <p class="texto-suave pequeno">${pct}% · faltam ${dinheiro(falta)}</p>
    ${plano ? `<p class="pequeno">${plano}</p>` : ''}
    ${botao('+ Guardar dinheiro', 'guardarMeta', m.id, 'pequeno')}
  </section>`;
}

function cartaoViagem(v) {
  const dias = diasAte(v.data);
  const pct = porcento(v.guardado, v.orcamento);
  const falta = Math.max(0, v.orcamento - v.guardado);
  const quando = dias > 1 ? `faltam ${dias} dias` : dias === 1 ? 'é amanhã!' : dias === 0 ? 'é hoje!' : 'já aconteceu';
  const meses = mesesAte(v.data);
  const plano = falta === 0 ? 'Orçamento completo' : meses > 0 ? `Guardar ${dinheiro(falta / meses)} por mês` : '';
  const feitos = v.checklist.filter((i) => i.feito).length;
  const itens = v.checklist.map((item, i) => `
    <div class="item-check ${item.feito ? 'feito' : ''}">
      <button class="item-marcar" data-acao="alternarItem" data-id="${v.id}" data-valor="${i}">
        <span class="caixa">${item.feito ? '✓' : ''}</span>${esc(item.texto)}
      </button>
      <button class="item-remover" data-acao="removerItem" data-id="${v.id}" data-valor="${i}" aria-label="Remover item">×</button>
    </div>`).join('');

  return `<section class="cartao ${dias < 0 ? 'passada' : ''}">
    <div class="cartao-topo">
      <div><h2>${esc(v.destino)}</h2><p class="texto-suave pequeno">${dataLonga(v.data)} · ${quando}</p></div>
      ${botao('Editar', 'editarViagem', v.id, 'pequeno fantasma')}
    </div>
    <p class="valor-grande">${dinheiro(v.guardado)} <span class="texto-suave">de ${dinheiro(v.orcamento)}</span></p>
    ${barra(pct, 'roxo')}
    <p class="texto-suave pequeno">${plano}</p>
    ${botao('+ Guardar dinheiro', 'guardarViagem', v.id, 'pequeno')}
    <div class="checklist">
      <div class="orc-topo"><strong class="pequeno">Checklist</strong><span class="texto-suave pequeno">${feitos}/${v.checklist.length}</span></div>
      ${itens}
      ${botao('+ Item', 'novoItem', v.id, 'pequeno fantasma')}
    </div>
  </section>`;
}

function colunaDia(data, hojeISO) {
  const iso = paraISO(data);
  const eventos = Dados.compromissosDoDia(iso).map((e) => `
    <button class="evento" data-acao="editarCompromisso" data-id="${e.id}">
      ${e.hora ? `<span class="hora">${e.hora}</span>` : ''}${esc(e.titulo)}${e.repete === 'semanal' ? ' <span class="texto-suave" title="Toda semana">↻</span>' : ''}
    </button>`).join('');
  const contas = Dados.contasDoDia(iso).map((c) => `
    <div class="evento conta ${c.paga ? 'paga' : ''}">Vence: ${esc(c.nome)} · ${dinheiro(c.valor)}</div>`).join('');
  return `<div class="dia ${iso === hojeISO ? 'hoje' : ''}">
    <div class="dia-topo"><strong>${DIAS[data.getDay()]}</strong><span>${dataCurta(iso)}</span></div>
    ${eventos}${contas}
    <button class="mais-dia" data-acao="novoCompromisso" data-id="${iso}" aria-label="Novo compromisso neste dia">+</button>
  </div>`;
}

// ============================================================
// As telas
// ============================================================
const Telas = {
  // ---------- Início: a tela que abre quando você liga o notebook ----------
  inicio() {
    const h = hoje();
    const mes = chaveMes(h);
    const r = Dados.resumoDoMes(mes);
    const diasRestantes = ultimoDiaDoMes(mes) - h.getDate() + 1;
    const porDia = Math.max(0, r.livre / diasRestantes);
    const hora = new Date().getHours();
    const saudacao = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    const dataHoje = capitalizar(h.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
    const status = r.livre >= 0
      ? '<span class="pilula verde">Mês no azul</span>'
      : '<span class="pilula vermelho">Mês no vermelho</span>';

    // Próximos 7 dias: compromissos + contas que vencem
    const agenda = [];
    for (let i = 0; i < 7; i++) {
      const iso = paraISO(somarDias(h, i));
      Dados.compromissosDoDia(iso).forEach((c) => agenda.push(`
        <div class="linha-item clicavel" data-acao="editarCompromisso" data-id="${c.id}">
          <span><strong>${rotuloDia(iso)}</strong> ${c.hora ? c.hora + ' · ' : ''}${esc(c.titulo)}</span>
        </div>`));
      Dados.contasDoDia(iso).filter((c) => !c.paga).forEach((c) => agenda.push(`
        <div class="linha-item">
          <span><strong>${rotuloDia(iso)}</strong> Vence: ${esc(c.nome)}</span>
          <span class="pilula amarelo">${dinheiro(c.valor)}</span>
        </div>`));
    }

    const categorias = Dados.gastoPorCategoria(mes).slice(0, 6);
    const temContas = Dados.estado.contasFixas.length > 0;
    const metas = Dados.estado.metas.slice(0, 3);
    const viagem = Dados.estado.viagens
      .filter((v) => diasAte(v.data) >= 0)
      .sort((a, b) => a.data.localeCompare(b.data))[0];

    return `
      ${cabecalho(`${saudacao}!`, `${dataHoje} · faltam ${diasRestantes} dias para o mês acabar`, status)}

      <div class="metricas">
        ${metrica('Entradas do mês', dinheiro(r.entradas))}
        ${metrica('Gasto até agora', dinheiro(r.gastos))}
        ${metrica('Contas fixas a pagar', dinheiro(r.aPagar))}
        ${metrica('Pode gastar por dia', dinheiro(porDia), 'Entradas − gastos − contas fixas que faltam, dividido pelos dias que restam no mês')}
      </div>

      <div class="grade">
        <section class="cartao">
          <div class="cartao-topo"><h2>Gastos por categoria</h2>${botao('+ Gasto', 'novoLancamento', 'saida', 'pequeno')}</div>
          ${categorias.length ? categorias.map(linhaOrcamento).join('') : vazio('Nenhum gasto neste mês ainda.')}
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Próximos 7 dias</h2>${botao('+ Compromisso', 'novoCompromisso', '', 'pequeno')}</div>
          ${agenda.length ? agenda.join('') : vazio('Nada marcado. Semana tranquila!')}
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Contas fixas do mês</h2>${botao('Ver todas', 'irPara', 'financas', 'pequeno fantasma')}</div>
          ${!temContas ? vazio('Cadastre aluguel, internet, luz… em Finanças.')
            : r.contasPendentes.length ? r.contasPendentes.map((c) => linhaConta(c, mes)).join('')
            : vazio('Todas as contas do mês estão pagas.')}
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Metas</h2>${botao('Ver todas', 'irPara', 'metas', 'pequeno fantasma')}</div>
          ${metas.length ? metas.map((m) => {
            const pct = porcento(m.guardado, m.alvo);
            return `<div class="orc-linha"><div class="orc-topo"><span>${esc(m.nome)}</span><span class="texto-suave">${pct}%</span></div>${barra(pct, 'verde')}</div>`;
          }).join('') : vazio('Nenhuma meta ainda.')}
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Próxima viagem</h2>${botao('Ver viagens', 'irPara', 'viagens', 'pequeno fantasma')}</div>
          ${viagem ? `
            <p class="destaque">${esc(viagem.destino)}</p>
            <p class="texto-suave pequeno">${dataLonga(viagem.data)} · ${diasAte(viagem.data) === 0 ? 'é hoje!' : `faltam ${diasAte(viagem.data)} dias`}</p>
            ${barra(porcento(viagem.guardado, viagem.orcamento), 'roxo')}
            <p class="texto-suave pequeno">${dinheiro(viagem.guardado)} guardados de ${dinheiro(viagem.orcamento)}</p>`
            : vazio('Nenhuma viagem planejada. Bora sonhar?')}
        </section>
      </div>`;
  },

  // ---------- Finanças: lançamentos, contas fixas e orçamento ----------
  financas() {
    const mes = UI.mes;
    const r = Dados.resumoDoMes(mes);
    const ehAtual = mes === chaveMes(hoje());
    const contas = [...Dados.estado.contasFixas].sort((a, b) => a.dia - b.dia);
    const categorias = Dados.gastoPorCategoria(mes);

    const navegador = `<div class="navegador">
      ${botao('‹', 'mesAnterior', '', 'pequeno')}
      <strong class="nav-titulo">${nomeMes(mes)}</strong>
      ${botao('›', 'proximoMes', '', 'pequeno')}
      ${ehAtual ? '' : botao('Mês atual', 'mesAtual', '', 'pequeno fantasma')}
    </div>`;

    return `
      ${cabecalho('Finanças', 'Tudo que entrou e saiu no mês', navegador)}

      <div class="botoes">
        ${botao('+ Gasto', 'novoLancamento', 'saida', 'primario')}
        ${botao('+ Entrada', 'novoLancamento', 'entrada')}
      </div>

      <div class="metricas">
        ${metrica('Entradas', dinheiro(r.entradas))}
        ${metrica('Gastos', dinheiro(r.gastos))}
        ${metrica('Saldo', `<span class="${r.saldo < 0 ? 'texto-vermelho' : ''}">${dinheiro(r.saldo)}</span>`)}
        ${metrica('Contas fixas pendentes', dinheiro(r.aPagar))}
      </div>

      <div class="grade">
        <section class="cartao">
          <div class="cartao-topo"><h2>Contas fixas</h2>${botao('+ Conta fixa', 'novaConta', '', 'pequeno')}</div>
          ${contas.length ? contas.map((c) => linhaConta(c, mes)).join('') : vazio('Aluguel, internet, luz, academia… cadastre uma vez e o app lembra todo mês.')}
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Orçamento por categoria</h2>${botao('Ajustar limites', 'irPara', 'ajustes', 'pequeno fantasma')}</div>
          ${categorias.length ? categorias.map(linhaOrcamento).join('') : vazio('Defina limites por categoria em Ajustes.')}
        </section>

        <section class="cartao largo">
          <div class="cartao-topo"><h2>Lançamentos</h2><span class="texto-suave pequeno">${r.lancamentos.length} no mês</span></div>
          ${r.lancamentos.length ? r.lancamentos.map(linhaLancamento).join('') : vazio('Nenhum lançamento neste mês.')}
        </section>
      </div>`;
  },

  // ---------- Metas ----------
  metas() {
    const lista = Dados.estado.metas;
    return `
      ${cabecalho('Metas', 'Para onde o dinheiro guardado está indo', botao('+ Nova meta', 'novaMeta', '', 'primario'))}
      ${lista.length
        ? `<div class="grade">${lista.map(cartaoMeta).join('')}</div>`
        : vazioGrande('Crie sua primeira meta', 'Reserva de emergência, um carro, um curso… Diga quanto quer juntar e até quando, e o app calcula quanto guardar por mês.', 'novaMeta', '+ Nova meta')}`;
  },

  // ---------- Viagens ----------
  viagens() {
    const lista = [...Dados.estado.viagens].sort((a, b) => {
      const passouA = diasAte(a.data) < 0;
      const passouB = diasAte(b.data) < 0;
      if (passouA !== passouB) return passouA ? 1 : -1; // futuras primeiro
      return a.data.localeCompare(b.data);
    });
    return `
      ${cabecalho('Viagens', 'Contagem regressiva, orçamento e checklist', botao('+ Nova viagem', 'novaViagem', '', 'primario'))}
      ${lista.length
        ? `<div class="grade">${lista.map(cartaoViagem).join('')}</div>`
        : vazioGrande('Planeje a próxima viagem', 'Coloque destino, data e quanto vai custar. O app mostra quanto guardar por mês e quantos dias faltam.', 'novaViagem', '+ Nova viagem')}`;
  },

  // ---------- Semana: agenda de compromissos ----------
  semana() {
    const inicio = somarDias(inicioDaSemana(hoje()), UI.semana * 7);
    const fim = somarDias(inicio, 6);
    const hojeISO = paraISO(hoje());
    const dias = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));

    const navegador = `<div class="navegador">
      ${botao('‹', 'semanaAnterior', '', 'pequeno')}
      ${botao('Esta semana', 'semanaAtual', '', 'pequeno')}
      ${botao('›', 'proximaSemana', '', 'pequeno')}
      ${botao('+ Compromisso', 'novoCompromisso', '', 'primario')}
    </div>`;

    return `
      ${cabecalho('Semana', `${dataCurta(paraISO(inicio))} a ${dataCurta(paraISO(fim))}`, navegador)}
      <div class="semana-grade">${dias.map((d) => colunaDia(d, hojeISO)).join('')}</div>`;
  },

  // ---------- Ajustes: categorias, backup e exemplo ----------
  ajustes() {
    const categorias = Dados.estado.categorias.map((c) => `
      <div class="linha-item clicavel" data-acao="editarCategoria" data-id="${c.id}">
        <span>${esc(c.nome)}</span>
        <span class="texto-suave">${c.limite ? dinheiro(c.limite) + ' / mês' : 'sem limite'}</span>
      </div>`).join('');

    return `
      ${cabecalho('Ajustes', 'Categorias, orçamento e backup')}
      <div class="grade">
        <section class="cartao">
          <div class="cartao-topo"><h2>Categorias e orçamento</h2>${botao('+ Categoria', 'novaCategoria', '', 'pequeno')}</div>
          <p class="texto-suave pequeno">Clique numa categoria para definir quanto pode gastar nela por mês.</p>
          ${categorias}
        </section>

        <section class="cartao">
          <h2>Backup</h2>
          <p class="texto-suave pequeno">Por enquanto os dados ficam salvos só neste navegador. Baixe um backup de vez em quando.</p>
          <div class="botoes">${botao('Baixar backup', 'baixarBackup')}${botao('Restaurar backup', 'restaurarBackup')}</div>
        </section>

        <section class="cartao">
          <h2>Dados de exemplo</h2>
          <p class="texto-suave pequeno">Preenche o app com dados fictícios para ver como fica. Substitui o que já existe.</p>
          <div class="botoes">${botao('Carregar exemplo', 'carregarExemplo')}${botao('Apagar tudo', 'apagarTudo', '', 'perigo')}</div>
        </section>
      </div>`;
  },
};
