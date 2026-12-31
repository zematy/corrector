const VERSION = '1.0-527571';
const ARCHIVOS = ['./', './css/app.css', './fuentes/400.woff2', './fuentes/700.woff2', './iconos/192.png', './iconos/512.png', './iconos/apple.png', './iconos/mascara.png', './index.html', './js/app.js', './js/base.js', './js/camara.js', './js/lector.js', './js/lotes.js', './js/motor/codigos.js', './js/motor/hoja.js', './js/motor/lectura.js', './js/motor/patron.js', './js/motor/pdf-hoja.js', './js/motor/procesar.js', './js/registro.js', './js/trabajador.js', './manifest.webmanifest', './vendor/pdf-lib.js', './vendor/pdfjs/pdf.js', './vendor/pdfjs/pdf.worker.js', './vendor/pdfjs/wasm/jbig2.wasm', './vendor/pdfjs/wasm/openjpeg.wasm', './vendor/pdfjs/wasm/qcms_bg.wasm', './vendor/qrcode.js', './vendor/utif.js', './vendor/zxing-share.js', './vendor/zxing.js', './vendor/zxing_reader.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open('corrector-' + VERSION).then(c => c.addAll(ARCHIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('corrector-') && x !== 'corrector-' + VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open('corrector-' + VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await c.match('./index.html'))) || fetch(e.request)));
});
