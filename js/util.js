// ============================================================
// util.js — funções pequenas usadas no app todo:
// dinheiro, datas e segurança de texto.
// ============================================================

// ---------- Dinheiro ----------
const formatoMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function dinheiro(valor) {
  return formatoMoeda.format(Number(valor) || 0);
}

// Soma um campo de uma lista. Ex.: soma(lancamentos) soma os "valor".
function soma(lista, campo = 'valor') {
  return lista.reduce((total, item) => total + (Number(item[campo]) || 0), 0);
}

// Quanto "parte" representa de "total", de 0 a 100.
function porcento(parte, total) {
  return total > 0 ? Math.min(100, Math.round((parte / total) * 100)) : 0;
}

// ---------- Datas ----------
// Guardamos datas como texto "AAAA-MM-DD" (ex.: "2026-12-06").
// É fácil de comparar, ordenar e salvar.

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function hoje() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

// Date -> "2026-12-06"
function paraISO(data) {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

// "2026-12-06" -> Date (no fuso local, sem surpresas de horário)
function deISO(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia);
}

function somarDias(data, n) {
  const nova = new Date(data);
  nova.setDate(nova.getDate() + n);
  return nova;
}

// Quantos dias faltam de hoje até a data (negativo = já passou)
function diasAte(iso) {
  return Math.round((deISO(iso) - hoje()) / 86400000);
}

// Quantos meses (aproximados) faltam até a data
function mesesAte(iso) {
  return Math.max(0, Math.ceil(diasAte(iso) / 30.44));
}

// Mês como texto "2026-12"
function chaveMes(data) {
  return paraISO(data).slice(0, 7);
}

function somarMeses(chave, n) {
  const [ano, mes] = chave.split('-').map(Number);
  return chaveMes(new Date(ano, mes - 1 + n, 1));
}

// Quantos meses de "2026-10" até "2027-01"? (= 3)
function mesesEntre(de, ate) {
  const [a1, m1] = de.split('-').map(Number);
  const [a2, m2] = ate.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

// "2026-12" -> "dez/26"
function nomeMesCurto(chave) {
  const [ano, mes] = chave.split('-').map(Number);
  const nome = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${nome}/${String(ano).slice(2)}`;
}

function ultimoDiaDoMes(chave) {
  const [ano, mes] = chave.split('-').map(Number);
  return new Date(ano, mes, 0).getDate();
}

// Segunda-feira da semana de uma data
function inicioDaSemana(data) {
  const inicio = new Date(data);
  const diasDesdeSegunda = (inicio.getDay() + 6) % 7;
  inicio.setDate(inicio.getDate() - diasDesdeSegunda);
  inicio.setHours(0, 0, 0, 0);
  return inicio;
}

function nomeMes(chave) {
  const [ano, mes] = chave.split('-').map(Number);
  return capitalizar(new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
}

function dataCurta(iso) {
  return deISO(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function dataLonga(iso) {
  return deISO(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Texto ----------
function capitalizar(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Evita que um texto digitado (ex.: "<b>") vire HTML de verdade na tela.
function esc(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
