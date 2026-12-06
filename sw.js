// ============================================================
// sw.js — "service worker": um ajudante que o navegador roda por
// trás do app. Ele guarda uma cópia dos arquivos para o app abrir
// mesmo sem internet, e é o que permite instalar no celular.
//
// Estratégia "rede primeiro": tenta buscar a versão mais nova;
// se estiver sem internet, usa a cópia guardada.
// Os DADOS não passam por aqui: eles vão direto para o Supabase.
// ============================================================

const CACHE = 'painel-casa-v2';
const BIBLIOTECA_SUPABASE = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
const ARQUIVOS = [
  './',
  './index.html',
  './css/style.css',
  './js/config.js',
  './js/util.js',
  './js/dados.js',
  './js/telas.js',
  './js/app.js',
  './manifest.json',
  './icones/icone-192.png',
  BIBLIOTECA_SUPABASE,
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (evento) => {
  const url = evento.request.url;
  const ehDoApp = url.startsWith(self.location.origin) || url === BIBLIOTECA_SUPABASE;
  if (evento.request.method !== 'GET' || !ehDoApp) return;
  evento.respondWith(
    fetch(evento.request)
      .then((resposta) => {
        const copia = resposta.clone();
        caches.open(CACHE).then((cache) => cache.put(evento.request, copia));
        return resposta;
      })
      .catch(() => caches.match(evento.request, { ignoreSearch: true })),
  );
});
