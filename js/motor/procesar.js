// Una hoja completa: detectar, revisar calidad, leer QR y medir. Lo llaman el trabajador de la app y las pruebas.
import * as L from './lectura.js';
import { QR } from './hoja.js';
import { leerQR } from './codigos.js';
import { prepareZXingModule, readBarcodes } from '../../vendor/zxing.js';

export const prepararQR = overrides => prepareZXingModule({ overrides, fireImmediately: true });
async function qrDe(im) {
  const d = new Uint8ClampedArray(im.w * im.h * 4);
  for (let i = 0, j = 0; i < im.data.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = im.data[i]; d[j + 3] = 255; }
  const r = await readBarcodes({ data: d, width: im.w, height: im.h, colorSpace: 'srgb' }, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 1 });
  return r[0]?.isValid ? r[0].text : null;
}
export async function qrSuelto(im) { return qrDe(L.reducir(im, Math.max(1, Math.floor(Math.max(im.w, im.h) / 900)))); }

// exigente: true en celular (se puede repetir la foto); en escáner solo se rechaza lo ilegible
export async function procesar(im, { exigente = false } = {}) {
  const det = L.detectar(im);
  if (!det.ok) return { ok: false, motivo: det.motivo, vistos: det.vistos };
  const base = { esquinas: det.esquinas, pxmm: det.pxmm, borde: det.borde };
  const cal = L.calidad(det); if (cal) return { ok: false, motivo: cal, ...base };
  if (!exigente && L.esBlancoYNegro(im)) return { ok: false, motivo: 'bn', ...base };
  let qr = null;
  for (const [px, m] of [[10, 4], [7, 5], [14, 3]]) {
    const z = { x: QR.x - m, y: QR.y - m, w: QR.lado + 2 * m, h: QR.lado + 2 * m };
    qr = leerQR(await qrDe(L.enderezar(im, det.h, px, z))); if (qr) break;
  }
  if (!qr && exigente) return { ok: false, motivo: 'qr', ...base };
  const { medidas, can } = L.medir(im, det);
  if (exigente && medidas.luz < 60) return { ok: false, motivo: 'oscura', ...base };
  return { ok: true, qr, medidas, can, ...base };
}
