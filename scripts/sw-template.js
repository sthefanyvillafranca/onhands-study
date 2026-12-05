// El service worker de la web publicada: guarda la aplicación en el dispositivo para que se abra
// sin conexión. La compilación (scripts/build.mjs) lo escribe en dist/sw.js con su versión y la
// lista de archivos que guardar; cada versión usa su propio almacén y borra los anteriores.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const CACHE = `onhands-${VERSION}`;
// Si la red tarda más que esto en dar la página, se abre la guardada.
const NETWORK_WAIT = 4000;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('onhands-') && key !== CACHE).map(key => caches.delete(
      key))))
    .then(() => self.clients.claim()));
});

const saved = request => caches.open(CACHE).then(cache => cache.match(request));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Lo de fuera (el modelo de la cámara) va siempre por la red, y la comprobación de versión
  // nunca usa una copia guardada.
  if (url.origin !== self.location.origin || url.pathname.endsWith('/version.json')) return;
  if (request.mode === 'navigate') {
    // La página, primero de la red (para recibir la versión publicada) y, sin red, la guardada.
    event.respondWith(Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error('lenta')), NETWORK_WAIT))
    ]).catch(() => saved('./index.html').then(page => page ?? fetch(request))));
    return;
  }
  // Los archivos llevan la versión en su dirección: si están guardados, son exactamente estos.
  event.respondWith(saved(request).then(hit => hit ?? fetch(request)));
});
