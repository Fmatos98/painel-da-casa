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

// Uma conta a pagar. "atrasada" = é de um mês que já passou e ninguém pagou.
function linhaConta(c, mes, atrasada = false) {
  const paga = Dados.contaPaga(c, mes);
  const dia = Math.min(c.dia, ultimoDiaDoMes(mes));
  const parcela = Dados.parcelaDoMes(c, mes);
  const vencida = !paga && mes === chaveMes(hoje()) && dia < hoje().getDate();
  let etiqueta = '';
  if (atrasada) etiqueta = ` <span class="pilula vermelho">Atrasada · ${nomeMesCurto(mes)}</span>`;
  else if (vencida) etiqueta = ' <span class="pilula vermelho">Vencida</span>';

  let acao;
  if (paga) acao = `<button class="btn pequeno pago" data-acao="desfazerPagamento" data-id="${c.id}" data-valor="${mes}" title="Clique para desfazer">Paga ✓</button>`;
  else if (atrasada) acao = botao('Pagar agora', 'pagarAtrasada', c.id, 'pequeno', mes);
  else acao = botao('Marcar paga', 'pagarConta', c.id, 'pequeno', mes);

  return `<div class="linha-item">
    <div class="linha-info clicavel" data-acao="editarConta" data-id="${c.id}">
      <strong>${esc(c.nome)}${etiqueta}</strong>
      <span>${parcela ? `Parcela ${parcela} · ` : ''}Vence dia ${dia} · ${dinheiro(c.valor)}</span>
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
    // Bom dia (5h–11h), Boa tarde (12h–17h), Boa noite (18h–4h) + o nome de quem entrou
    const hora = new Date().getHours();
    const periodo = hora >= 5 && hora < 12 ? 'Bom dia' : hora >= 12 && hora < 18 ? 'Boa tarde' : 'Boa noite';
    const nome = Dados.nomeUsuario();
    const saudacao = nome ? `${periodo}, ${esc(nome)}` : periodo;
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
    const contasAPagar = [
      ...r.atrasadas.map((a) => linhaConta(a.conta, a.mes, true)),
      ...r.contasPendentes.map((c) => linhaConta(c, mes)),
    ].join('');
    const metas = Dados.estado.metas.slice(0, 3);
    const viagem = Dados.estado.viagens
      .filter((v) => diasAte(v.data) >= 0)
      .sort((a, b) => a.data.localeCompare(b.data))[0];

    return `
      ${cabecalho(`${saudacao}!`, `${dataHoje} · faltam ${diasRestantes} dias para o mês acabar`, status)}

      <div class="metricas">
        ${metrica('Entradas do mês', dinheiro(r.entradas))}
        ${metrica('Gasto até agora', dinheiro(r.gastos))}
        ${metrica('Contas a pagar', dinheiro(r.aPagar + r.atrasado), 'Contas do mês que faltam + contas atrasadas de meses anteriores')}
        ${metrica('Pode gastar por dia', dinheiro(porDia), 'Entradas − gastos − contas que faltam pagar (do mês e atrasadas), dividido pelos dias que restam no mês')}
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
          <div class="cartao-topo"><h2>Contas a pagar</h2>${botao('Ver todas', 'irPara', 'financas', 'pequeno fantasma')}</div>
          ${!temContas ? vazio('Cadastre aluguel, internet, parcelas… em Finanças.')
            : contasAPagar || vazio('Tudo pago por aqui!')}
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
    const contas = [
      ...r.atrasadas.map((a) => linhaConta(a.conta, a.mes, true)),
      ...r.contasDoMes.map((c) => linhaConta(c, mes)),
    ].join('');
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
        ${metrica('Contas pendentes', dinheiro(r.aPagar + r.atrasado), 'Contas do mês que faltam + atrasadas de meses anteriores')}
      </div>

      <div class="grade">
        <section class="cartao">
          <div class="cartao-topo"><h2>Contas a pagar</h2>${botao('+ Conta', 'novaConta', '', 'pequeno')}</div>
          ${contas || vazio('Aluguel, internet, parcelas do cartão, um boleto… cadastre uma vez e o app lembra nos meses certos.')}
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

  // ---------- Ajustes: casa, convite, categorias e backup ----------
  ajustes() {
    const categorias = [...Dados.estado.categorias].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => `
      <div class="linha-item clicavel" data-acao="editarCategoria" data-id="${c.id}">
        <span>${esc(c.nome)}</span>
        <span class="texto-suave">${c.limite ? dinheiro(c.limite) + ' / mês' : 'sem limite'}</span>
      </div>`).join('');
    const pessoas = Dados.totalMembros === 1 ? 'Só você está nesta casa por enquanto.' : `${Dados.totalMembros} pessoas nesta casa.`;
    const antigos = Dados.dadosAntigos();

    return `
      ${cabecalho('Ajustes', 'Casa, categorias e backup')}
      <div class="grade">
        <section class="cartao">
          <h2>${esc(Dados.casa.nome)}</h2>
          <p class="texto-suave pequeno">${pessoas}</p>
          <p class="pequeno">Código de convite</p>
          <div class="codigo-convite">${esc(Dados.casa.codigo_convite)}</div>
          <p class="texto-suave pequeno">Para a outra pessoa entrar: ela abre o app, toca em <strong>Criar uma conta</strong> e, depois, em <strong>Recebeu um convite?</strong> digita esse código.</p>
          <div class="botoes">${botao('Enviar convite', 'enviarConvite', '', 'primario')}${botao('Sair da conta', 'sair', '', 'perigo')}</div>
          <div class="linha-item clicavel" data-acao="mudarNome">
            <span>Seu nome</span>
            <span class="texto-suave">${esc(Dados.nomeUsuario() || 'Definir')}</span>
          </div>
          <p class="texto-suave pequeno">Conectado como ${esc(Dados.usuario.email)}</p>
        </section>

        <section class="cartao">
          <div class="cartao-topo"><h2>Categorias e orçamento</h2>${botao('+ Categoria', 'novaCategoria', '', 'pequeno')}</div>
          <p class="texto-suave pequeno">Clique numa categoria para definir quanto pode gastar nela por mês.</p>
          ${categorias}
        </section>

        ${antigos ? `<section class="cartao">
          <h2>Dados antigos deste aparelho</h2>
          <p class="texto-suave pequeno">Este aparelho tem dados da versão anterior do app, que ainda não estão na nuvem.</p>
          ${botao('Enviar para a nuvem', 'levarDadosAntigos', '', 'primario')}
        </section>` : ''}

        <section class="cartao">
          <h2>Backup</h2>
          <p class="texto-suave pequeno">Os dados ficam na nuvem, mas um backup extra nunca é demais. Restaurar junta o arquivo com o que já existe.</p>
          <div class="botoes">${botao('Baixar backup', 'baixarBackup')}${botao('Restaurar backup', 'restaurarBackup')}</div>
        </section>
      </div>`;
  },

  // ============================================================
  // Telas de antes de entrar no app
  // ============================================================
  carregando() {
    return '<div class="tela-login"><p class="texto-suave">Carregando…</p></div>';
  },

  semConexao() {
    return `<div class="tela-login"><div class="cartao login-cartao">
      <h1>Sem conexão</h1>
      <p class="texto-suave">Não consegui falar com a nuvem. Confira a internet e tente de novo.</p>
      ${botao('Tentar de novo', 'tentarDeNovo', '', 'primario largo')}
    </div></div>`;
  },

  login() {
    const criando = UI.modoLogin === 'criar';
    return `<div class="tela-login"><div class="cartao login-cartao">
      <img src="icones/icone-192.png" alt="" class="login-icone">
      <h1>House Malavazi</h1>
      <p class="sub">${criando ? 'Crie sua conta' : 'Entre na sua conta'}</p>
      <form data-form="${criando ? 'criarConta' : 'entrar'}" class="form-login">
        ${criando ? `<label class="campo"><span>Seu nome</span>
          <input name="nome" required autocomplete="given-name" placeholder="Fabricio"></label>` : ''}
        <label class="campo"><span>E-mail</span>
          <input type="email" name="email" required autocomplete="email" inputmode="email"></label>
        <label class="campo"><span>Senha${criando ? ' (mínimo 8 caracteres)' : ''}</span>
          <input type="password" name="senha" required autocomplete="${criando ? 'new-password' : 'current-password'}"></label>
        ${criando ? `<label class="campo"><span>Repita a senha</span>
          <input type="password" name="senha2" required autocomplete="new-password"></label>` : ''}
        <p class="erro"></p><p class="ok"></p>
        <button type="submit" class="btn primario largo">${criando ? 'Criar conta' : 'Entrar'}</button>
      </form>
      ${botao(criando ? 'Já tenho conta' : 'Criar uma conta', 'alternarLogin', '', 'fantasma largo')}
    </div></div>`;
  },

  casa() {
    return `<div class="tela-login"><div class="cartao login-cartao">
      <h1>Quase lá!</h1>
      <p class="sub">Conectado como ${esc(Dados.usuario.email)}</p>

      <form data-form="criarCasa" class="form-login">
        <h2>Primeira pessoa da casa?</h2>
        <p class="texto-suave pequeno">Crie a casa. Depois você convida a outra pessoa com um código.</p>
        <label class="campo"><span>Nome da casa</span><input name="nome" value="Nossa casa" required></label>
        <p class="erro"></p>
        <button type="submit" class="btn primario largo">Criar a casa</button>
      </form>

      <div class="divisor">ou</div>

      <form data-form="entrarNaCasa" class="form-login">
        <h2>Recebeu um convite?</h2>
        <label class="campo"><span>Código de convite</span>
          <input name="codigo" required maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="AB12CD"></label>
        <p class="erro"></p>
        <button type="submit" class="btn largo">Entrar na casa</button>
      </form>

      ${botao('Sair', 'sair', '', 'fantasma largo')}
    </div></div>`;
  },
};
