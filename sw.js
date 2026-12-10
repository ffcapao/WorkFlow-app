/* WorkFlow — service worker: funciona sem internet. Network-first para os próprios ficheiros; nunca pede nada fora da app.
   Subir o número da cache a cada versão nova. Um ficheiro novo tem de entrar na lista. */
const CACHE = 'workflow-v17';
const FICHEIROS = ['./', 'index.html', 'estilo.css', 'base.js', 'logica.js', 'xlsx.js', 'qr.js', 'dados.js', 'ecras.js', 'chefe.js', 'equipa.js', 'navegacao.js',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHEIROS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
