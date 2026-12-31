// Lee las hojas fuera de la pantalla principal, para que la app no se pegue.
import { aGris } from './motor/lectura.js';
import { procesar, prepararQR, qrSuelto } from './motor/procesar.js';
const listo = prepararQR({ locateFile: (r, p) => (r.endsWith('.wasm') ? new URL('../vendor/zxing_reader.wasm', import.meta.url).href : p + r) });
onmessage = async ({ data: m }) => {
  try {
    await listo;
    const im = aGris(new Uint8ClampedArray(m.rgba), m.w, m.h), r = await procesar(im, { exigente: m.exigente });
    if (!r.ok && m.buscarCodigo) r.codigo = await qrSuelto(im);
    postMessage({ id: m.id, r }, r.can ? [r.can.data.buffer] : []);
  } catch (e) { postMessage({ id: m.id, error: String(e?.message || e) }); }
};
