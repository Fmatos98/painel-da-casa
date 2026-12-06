// ============================================================
// sw.js — "service worker": um ajudante que o navegador roda por
// trás do app. Ele guarda uma cópia dos arquivos para o app abrir
// mesmo sem internet, e é o que permite instalar no celular.
//
// Estratégia "rede primeiro": tenta buscar a versão mais nova;
// se estiver sem internet, usa a cópia guardada.
// ============================================================

const CACHE = 'painel-casa-v1';
const ARQUIVOS = [
  './',
  './index.html',
  './css/style.css',
  './js/util.js',
  './js/dados.js',
  './js/telas.js',
  './js/app.js',
  './manifest.json',
  './icones/icone-192.png',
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
  if (evento.request.method !== 'GET' || !evento.request.url.startsWith(self.location.origin)) return;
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
