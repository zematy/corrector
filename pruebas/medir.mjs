// uso: node medir.mjs carpeta celular|escaner [alternativas] [preguntas]
import fs from 'fs'; import sharp from 'sharp';
import { procesar, prepararQR } from '../js/motor/procesar.js'; import { clasificar } from '../js/motor/lectura.js'; import { validarNumero } from '../js/motor/codigos.js';
const [dir, modo, na = 5, nq = 80] = process.argv.slice(2), V = JSON.parse(fs.readFileSync(dir + '/verdad.json'));
await prepararQR({ wasmBinary: fs.readFileSync(new URL('../vendor/zxing_reader.wasm', import.meta.url)).buffer });
const T = { hojas: 0, rechazadas: {}, resp: 0, bien: 0, dudosas: 0, malas: 0, rutBien: 0, rutAviso: 0, rutMalo: 0, qr: 0, porTipo: {} }, det = []; let ms = 0;
for (const v of V) {
  const { data, info } = await sharp(dir + '/' + v.archivo).greyscale().raw().toBuffer({ resolveWithObject: true });
  const t = performance.now(), r = await procesar({ data, w: info.width, h: info.height }, { exigente: modo === 'celular' }); ms += performance.now() - t; T.hojas++;
  if (!r.ok) { T.rechazadas[r.motivo] = (T.rechazadas[r.motivo] || 0) + 1; det.push(`${v.archivo} rechazada ${r.motivo} vistos=${r.vistos} borde=${r.borde?.toFixed(2)} pxmm=${r.pxmm?.toFixed(1)}`); continue; }
  if (r.qr) T.qr++;
  const c = clasificar(r.medidas, { preguntas: +nq, alternativas: +na, formas: 1 });
  c.respuestas.forEach((x, q) => {
    const tg = T.porTipo[v.tags[q]] ??= { n: 0, bien: 0, dudosa: 0, mala: 0 }; T.resp++; tg.n++;
    if (x.estado === 'dudosa') { T.dudosas++; tg.dudosa++; } else if (x.valor === v.respuestas[q]) { T.bien++; tg.bien++; }
    else { T.malas++; tg.mala++; det.push(`MALA ${v.archivo} P${q + 1} ${v.tags[q]} era ${v.respuestas[q]} leyó ${x.valor} ${JSON.stringify(r.medidas.preg[q].map(z => z.map(k => +k.toFixed(2))))} ${JSON.stringify(v.info)}`); }
  });
  const n = c.numero, ok = !n.problema && !validarNumero(n.cuerpo, n.dv, n.tipo);
  if (!ok) { T.rutAviso++; det.push(`rut aviso ${v.archivo} ${n.problema} ${v.suave}`); } else if (`${n.cuerpo}-${n.dv}` === v.rut) T.rutBien++; else { T.rutMalo++; det.push(`RUT MALO ${v.archivo} ${v.rut} ${n.cuerpo}`); }
}
const p = (a, b) => b ? +(100 * a / b).toFixed(3) : 0;
console.log(JSON.stringify({ ...T, pctBien: p(T.bien, T.resp), pctDudosas: p(T.dudosas, T.resp), pctMalasSinAviso: p(T.malas, T.resp), msPorHoja: Math.round(ms / T.hojas) }, null, 1)); console.log(det.slice(0, 25).join('\n'));
if (process.env.SALIDA) fs.writeFileSync(process.env.SALIDA, JSON.stringify(T));
