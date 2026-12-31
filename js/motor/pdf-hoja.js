// Genera las hojas en PDF (tamaño carta). Corre en el navegador y en las pruebas.
import { PDFDocument, StandardFonts, rgb } from '../../vendor/pdf-lib.js';
import qrcode from '../../vendor/qrcode.js';
import * as H from './hoja.js';
import { textoQR, FOTOCOPIA } from './codigos.js';

const mm = 72 / 25.4, N = rgb(0, 0, 0), G = rgb(.45, .45, .45), L = rgb(.55, .55, .55), F = rgb(.72, .72, .72);
const limpiar = t => String(t ?? '').normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff–—“”‘’•]/g, '?');
const pincel = (p, f) => ({
  t: (s, x, y, tam = 9, o = {}) => {
    s = limpiar(s); const fu = o.b ? f.b : f.r; let z = tam;
    if (o.max) while (z > 5 && fu.widthOfTextAtSize(s, z) > o.max * mm) z -= .25;
    const w = fu.widthOfTextAtSize(s, z), X = o.al === 'c' ? x * mm - w / 2 : o.al === 'd' ? x * mm - w : x * mm;
    p.drawText(s, { x: X, y: (H.ALTO - y) * mm, size: z, font: fu, color: o.c || N });
  },
  r: (x, y, w, h, o) => p.drawRectangle({ x: x * mm, y: (H.ALTO - y - h) * mm, width: w * mm, height: h * mm, ...o }),
  l: (x1, y1, x2, y2, g = .5, c = N) => p.drawLine({ start: { x: x1 * mm, y: (H.ALTO - y1) * mm }, end: { x: x2 * mm, y: (H.ALTO - y2) * mm }, thickness: g, color: c }),
  o: (x, y, r, o) => p.drawCircle({ x: x * mm, y: (H.ALTO - y) * mm, size: r * mm, ...o }),
});
function burbuja(D, [x, y], letra) {
  D.o(x, y, H.RADIO, { borderColor: G, borderWidth: .7 });
  if (letra) D.t(letra, x, y + 0.85, 6.6, { al: 'c', c: L });
}
const cuadrado = (D, x, y, l) => D.r(x - l / 2, y - l / 2, l, l, { color: N });

async function plantilla(ensayo, conNombre) {
  const doc = await PDFDocument.create(), p = doc.addPage([H.ANCHO * mm, H.ALTO * mm]);
  const D = pincel(p, { r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold) });
  H.ESQUINAS.forEach(([x, y]) => cuadrado(D, x, y, H.MARCA));
  D.r(H.ESQUINAS[0][0] - H.HUECO / 2, H.ESQUINAS[0][1] - H.HUECO / 2, H.HUECO, H.HUECO, { color: rgb(1, 1, 1) });
  H.GUIAS.forEach(([x, y]) => cuadrado(D, x, y, H.GUIA));

  D.t('Hoja de respuestas', 21, 16, 19, { b: 1 });
  D.t(ensayo.nombre, 21, 22.5, 11, { max: 140 });
  D.t(`Ensayo N° ${ensayo.numero}`, 21, 29, 12, { b: 1 });

  // Número del estudiante
  D.t('RUT', 21, 43, 12, { b: 1 });
  D.t('Escríbelo arriba y rellena una burbuja por columna.', 21, 47, 6.8, { max: 57 });
  for (let c = 0; c < 9; c++) D.r(H.colRut(c) - 2.6, 49.2, 5.2, 6.6, { borderColor: N, borderWidth: .7 });
  D.t('-', 69.2, 53.6, 12, { al: 'c' });
  for (let c = 0; c < 9; c++) H.DIGITOS.forEach((d, i) => { if (c === 8 || i < 10) burbuja(D, H.burbujaRut(c, i), d); });
  D.t('verificador', 72, 121.4, 6.2, { al: 'c' });
  D.t('Si tiene 7 dígitos, deja vacía la primera columna.', 21, 121.2, 6.2, { max: 45 });
  burbuja(D, H.TIPO_INSCRIPCION);
  D.t('No tengo RUT: usé mi número de inscripción', H.TIPO_INSCRIPCION[0] + 4, 67, 8.5);
  if (ensayo.formas > 1) {
    D.t('Forma de la prueba', 86, 79.2, 9, { b: 1 });
    for (let f = 0; f < ensayo.formas; f++) burbuja(D, H.burbujaForma(f), String(f + 1));
  }
  if (!conNombre) [['Nombre', 43], ['Colegio', 51], ['Curso', 59]].forEach(([t, y]) => { D.t(t, 85, y, 8.5); D.l(98, y + .6, 195, y + .6, .6); });

  // Instrucciones
  D.r(85, 86, 108, 34, { borderColor: N, borderWidth: .7 });
  D.t('Cómo marcar', 88, 91.4, 9.5, { b: 1 });
  ['Usa lápiz grafito y rellena la burbuja completa.', 'Marca una sola alternativa por pregunta.', 'Si te equivocas, borra bien antes de marcar otra.', 'No dobles la hoja ni rayes el código ni los cuadrados negros.']
    .forEach((t, i) => D.t(t, 88, 96.6 + i * 4.3, 8, { max: 102 }));
  D.t('Correcta', 88, 117, 8, { b: 1 }); D.o(105, 116, H.RADIO, { color: rgb(.15, .15, .15) });
  D.t('Incorrectas', 115, 117, 8, { b: 1 });
  [137, 144, 151, 158].forEach(x => D.o(x, 116, H.RADIO, { borderColor: G, borderWidth: .7 }));
  D.l(135.6, 114.6, 138.4, 117.4, 1.1); D.l(138.4, 114.6, 135.6, 117.4, 1.1);
  D.l(142.8, 116, 143.8, 117.2, 1.1); D.l(143.8, 117.2, 145.6, 114.4, 1.1);
  D.o(151, 116, .8, { color: N }); D.l(156, 116.8, 160, 115.2, 1.1);

  // Preguntas
  for (let q = 0; q < ensayo.preguntas; q++) {
    const [x, y] = H.burbujaPregunta(q, 0);
    D.t(String(q + 1), x - 4.2, y + 1.15, 9.5, { b: 1, al: 'd' });
    for (let a = 0; a < ensayo.alternativas; a++) burbuja(D, H.burbujaPregunta(q, a), H.LETRAS[a]);
    if (q % 5 === 4 && q % 20 !== 19 && q !== ensayo.preguntas - 1) D.l(x - 8, y + 3.1, x + 27, y + 3.1, .4, F);
  }
  return doc.save();
}

// hojas: [{folio, nombre, curso, colegio}] — devuelve los bytes del PDF
export async function pdfHojas(ensayo, hojas, avance = () => {}) {
  const doc = await PDFDocument.create(), conNombre = hojas.some(h => h.nombre);
  doc.setTitle(`Hojas de respuestas, ensayo ${ensayo.numero}`);
  const [base] = await doc.embedPdf(await plantilla(ensayo, conNombre));
  const f = { r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold) };
  for (let i = 0; i < hojas.length; i++) {
    const h = hojas[i], p = doc.addPage([H.ANCHO * mm, H.ALTO * mm]), D = pincel(p, f);
    p.drawPage(base);
    const q = qrcode(0, 'Q'); q.addData(textoQR(ensayo.numero, h.folio, H.VERSION)); q.make();
    const n = q.getModuleCount(), m = H.QR.lado / n * mm; let s = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) s += `M${x * m} ${y * m}h${m}v${m}h${-m}z`;
    p.drawSvgPath(s, { x: H.QR.x * mm, y: (H.ALTO - H.QR.y) * mm, color: N });
    D.t(h.folio === FOTOCOPIA ? 'Hoja fotocopiable (sin folio)' : `Folio ${h.folio}`, 21, 34.6, 11);
    D.t(`Ensayo ${ensayo.numero}   ${h.folio === FOTOCOPIA ? 'Hoja fotocopiable' : 'Folio ' + h.folio}`, H.ANCHO / 2, 265, 8, { al: 'c' });
    if (h.nombre) [['Nombre', h.nombre, 43], ['Colegio', h.colegio, 51], ['Curso', h.curso, 59]].forEach(([t, v, y]) => { D.t(t, 85, y, 8.5); D.t(v || '', 98, y, 12, { b: 1, max: 97 }); D.l(98, y + 1.4, 195, y + 1.4, .4, F); });
    if (i % 25 === 0) { avance(i / hojas.length); await new Promise(r => setTimeout(r)); }
  }
  return doc.save();
}

// Cuaderno de llenado para la prueba con hojas marcadas a mano: cuatro hojas por página
export async function pdfCuaderno(ensayo, hojas, patron) {
  const doc = await PDFDocument.create(), f = { r: await doc.embedFont(StandardFonts.Helvetica), b: await doc.embedFont(StandardFonts.HelveticaBold) };
  let D;
  hojas.forEach((h, i) => {
    const c = i % 4;
    if (!c) {
      D = pincel(doc.addPage([H.ANCHO * mm, H.ALTO * mm]), f);
      D.t(`Cuaderno de llenado, ensayo ${ensayo.numero}`, 14, 14, 13, { b: 1 });
      D.t('Copia cada cuadro en la hoja del mismo folio. "—" = deja en blanco. "A y C" = marca las dos. "B, borra D" = marca D, bórrala bien y marca B.', 14, 19.5, 8, { max: 188 });
    }
    const x = 14 + (c % 2) * 95, y = 25 + (c >> 1) * 123, v = patron(h.folio);
    D.r(x, y, 92, 119, { borderColor: N, borderWidth: .8 });
    D.t(`Hoja ${i + 1}`, x + 4, y + 7, 12, { b: 1 }); D.t(`Folio ${h.folio}`, x + 88, y + 7, 10, { al: 'd' });
    D.t(`RUT ficticio  ${v.cuerpo.padStart(8, ' ')}-${v.dv}`, x + 4, y + 14, 12, { b: 1 });
    D.t('Escribe quién la marcó: ______________________', x + 4, y + 20, 8);
    const filas = Math.max(10, Math.ceil(ensayo.preguntas / 4)), paso = 94 / filas;
    v.respuestas.forEach((r, q) => {
      const X = x + 4 + Math.floor(q / filas) * 22, Y = y + 27 + (q % filas) * paso;
      D.t(`${q + 1}`, X + 4.5, Y, 8.5, { al: 'd', c: G });
      D.t(r.borra ? `${r.valor}, borra ${r.borra}` : r.estado === 'omitida' ? '—' : r.valor.split('').join(' y '), X + 6.5, Y, 9.5, { b: 1, max: 14.5 });
    });
  });
  return doc.save();
}
