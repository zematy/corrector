// Reparte páginas entre los trabajadores y convierte archivos (PDF, TIFF, JPG, PNG) en imágenes.
const N = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)), T = []; let sig = 0; const esperan = new Map();
export const PARALELO = N;
function trabajador(i) {
  if (!T[i]) {
    T[i] = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
    T[i].onmessage = ({ data }) => { const p = esperan.get(data.id); esperan.delete(data.id); data.error ? p.no(new Error(data.error)) : p.ok(data.r); };
    T[i].onerror = e => { for (const [k, p] of esperan) if (p.i === i) { esperan.delete(k); p.no(new Error(e.message || 'El lector no pudo partir')); } T[i] = null; };
  }
  return T[i];
}
export const calentar = () => trabajador(0);
export function leerImagen(img, op = {}) {           // img: ImageData
  const id = ++sig, i = id % N;
  return new Promise((ok, no) => { esperan.set(id, { ok, no, i }); trabajador(i).postMessage({ id, rgba: img.data.buffer, w: img.width, h: img.height, ...op }, [img.data.buffer]); });
}
export function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export async function jpgDe(can, ancho = 1050) {      // hoja enderezada → JPG liviano
  const a = lienzo(can.w, can.h), x = a.getContext('2d'), d = x.createImageData(can.w, can.h);
  for (let i = 0, j = 0; i < can.data.length; i++, j += 4) { d.data[j] = d.data[j + 1] = d.data[j + 2] = can.data[i]; d.data[j + 3] = 255; }
  x.putImageData(d, 0, 0); return achicar(a, ancho);
}
export async function achicar(c, ancho) {
  const b = lienzo(ancho, Math.round(c.height * ancho / c.width)); b.getContext('2d').drawImage(c, 0, 0, b.width, b.height);
  const bl = await new Promise(r => b.toBlob(r, 'image/jpeg', .72)); return bl.arrayBuffer();
}
let pdfjs;
async function verPdf() { if (!pdfjs) { pdfjs = await import('../vendor/pdfjs/pdf.js'); pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.js', import.meta.url).href; } return pdfjs; }
export async function abrirArchivo(nombre, bytes) {   // → {paginas, pagina(i) → canvas, cerrar}
  const u = new Uint8Array(bytes, 0, Math.min(8, bytes.byteLength)), cab = String.fromCharCode(...u);
  if (cab.startsWith('%PDF')) {
    const p = await verPdf(), d = await p.getDocument({ data: new Uint8Array(bytes.slice(0)), wasmUrl: new URL('../vendor/pdfjs/wasm/', import.meta.url).href, isEvalSupported: false }).promise;
    return { paginas: d.numPages, cerrar: () => d.loadingTask.destroy(), pagina: async i => {
      const g = await d.getPage(i + 1), v0 = g.getViewport({ scale: 1 }), v = g.getViewport({ scale: 2200 / Math.max(v0.width, v0.height) }), c = lienzo(Math.round(v.width), Math.round(v.height));
      await g.render({ canvas: c, canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v, intent: 'print' }).promise; g.cleanup(); return c;
    } };
  }
  if (cab.startsWith('II*') || cab.startsWith('MM')) {
    const U = (await import('../vendor/utif.js')).default, ifds = U.decode(bytes).filter(d => d.t256);
    return { paginas: ifds.length, cerrar() {}, pagina: async i => { const d = ifds[i]; U.decodeImage(bytes, d); const r = U.toRGBA8(d), c = lienzo(d.width, d.height); c.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(r.buffer, r.byteOffset, r.length), d.width, d.height), 0, 0); d.data = null; return c; } };
  }
  return { paginas: 1, cerrar() {}, pagina: async () => {
    let m; try { m = await createImageBitmap(new Blob([bytes])); } catch { throw new Error('El archivo no es una imagen que se pueda abrir'); }
    const f = Math.min(1, 3400 / Math.max(m.width, m.height)), c = lienzo(Math.round(m.width * f), Math.round(m.height * f)); c.getContext('2d', { willReadFrequently: true }).drawImage(m, 0, 0, c.width, c.height); m.close(); return c;
  } };
}
export const pixeles = c => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
