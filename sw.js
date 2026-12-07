/* Relevamientos Lucciano's — service worker
   Subí el número de CACHE cada vez que cambies index.html o app.js */
const CACHE = 'relevamientos-v35';
const SHELL = ['./', './index.html', './app.js', './manifest.json', './icon-192.png', './icon-512.png', './logo-negro.png', './logo-blanco.png'];

self.addEventListener('install', e => {
  // cache: 'reload' = baja los archivos del servidor, nunca una copia vieja del navegador
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).catch(() => null).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // La API nunca se cachea acá: los datos offline los maneja la app
  const esPropio = url.origin === location.origin;
  const esFuente = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!esPropio && !esFuente) return;
  if (url.pathname.includes('/api/')) return;

  // 3.1.2: PRIMERO LA RED (siempre la versión publicada); lo guardado solo sin señal o si la red tarda más de 4 s.
  // Antes mostraba lo guardado primero y por eso, aun recargando, seguía apareciendo la versión vieja.
  // Las fuentes no cambian nunca: de lo guardado, y si no están, de la red
  if (esFuente) {
    e.respondWith(caches.open(CACHE).then(async cache => (await cache.match(req)) || fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res; })));
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = () => cache.match(req, { ignoreSearch: esPropio });
    const red = fetch(req, esPropio ? { cache: 'no-cache' } : {}).then(res => { if (res.ok) cache.put(req, res.clone()); return res; });
    const lento = new Promise(r => setTimeout(r, 4000)).then(guardado);
    try {
      const r = await Promise.race([red, lento.then(x => x || red)]);
      return r || await red;
    } catch {
      return (await guardado()) || (req.mode === 'navigate' ? await cache.match('./index.html') : null) || Response.error();
    }
  })());
});
