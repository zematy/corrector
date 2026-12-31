// Reglas de guardado de una hoja leída: duplicados, identificación, revisión y corrección.
import * as B from './base.js';
import { clasificar } from './motor/lectura.js';
import { validarNumero, separarNumero, FOTOCOPIA } from './motor/codigos.js';

let cola = Promise.resolve();                         // de a una: así dos hojas iguales leídas a la vez no se duplican
export const registrar = (...a) => (cola = cola.catch(() => {}).then(() => _registrar(...a)));

export const porRevisar = l => l.respuestas.filter(r => (r.estado === 'dudosa' || r.estado === 'doble') && !r.rev).length + (l.forma.estado === 'marcada' ? 0 : 1);
const contradice = (a, b) => a.reduce((n, r, i) => n + (r.estado === 'marcada' && b[i]?.estado === 'marcada' && r.valor !== b[i].valor ? 1 : 0), 0);
const iguales = (a, b) => a.every((r, i) => r.estado === b[i]?.estado && r.valor === b[i]?.valor);
const clave = (e, f, origen) => `${e.numero}|${f}${e.prueba ? '|' + origen : ''}`;

// r: resultado del motor (o de una falla rescatada); c: lectura ya acordada entre dos capturas, si existe
async function _registrar(r, { origen, pagina = null, archivo = null, c = null, jpg = null }) {
  if (!r.qr) return { tipo: 'sin-qr' };
  const e = await B.leer('ensayos', r.qr.ensayo);
  if (!e) return { tipo: 'sin-ensayo', numero: r.qr.ensayo };
  c ??= clasificar(r.medidas, e);
  const copia = r.qr.folio === FOTOCOPIA, k = clave(e, r.qr.folio, origen), n = c.numero;
  const lista = copia ? null : await B.leer('folios', r.qr.folio);
  const id = await identificar(e, n, lista);
  let aviso = null;
  if (!copia) for (const p of await B.por('lecturas', 'clave', k)) {
    const otroNumero = p.huellaOriginal && id.huella && p.huellaOriginal !== id.huella;
    if (!otroNumero && contradice(c.respuestas, p.original.respuestas) < 3) return { tipo: 'ya-leida', lectura: p, ensayo: e };
    aviso = 'Este folio ya se leyó con otras respuestas. Puede ser una fotocopia de una hoja con folio.';
  } else if (id.huella) for (const p of await B.por('lecturas', 'huella', id.huella)) if (iguales(c.respuestas, p.original.respuestas)) return { tipo: 'ya-leida', lectura: p, ensayo: e };
  const l = {
    id: crypto.randomUUID(), ensayo: e.numero, clave: k, folio: r.qr.folio, origen, pagina, archivo, fecha: Date.now(),
    original: { respuestas: c.respuestas, forma: c.forma, numero: { problema: n.problema, vacio: n.vacio } }, // lectura de la máquina: nunca se modifica
    respuestas: c.respuestas.map(x => ({ ...x })), forma: { ...c.forma }, correcciones: [],
    motivo: aviso || id.motivo, huella: id.huella, huellaOriginal: id.huella, repetida: false,
    privado: await B.cifrar({ original: n, numero: id.numero, nombre: lista ? await B.descifrar(lista.privado) : null }),
  };
  if (jpg) await B.guardar('imagenes', { id: l.id, privado: await B.cifrar(jpg) });
  await B.guardar('lecturas', l); await marcarRepetidas(l.huella);
  return { tipo: 'nueva', lectura: await B.leer('lecturas', l.id), ensayo: e };
}
async function identificar(e, n, lista) {
  if (lista) {
    const p = await B.descifrar(lista.privado);
    if (n.vacio || !p.rut) return n.vacio || (!n.problema && !validarNumero(n.cuerpo, n.dv, n.tipo))
      ? { motivo: null, numero: p.rut ? separarNumero(p.rut) : n.vacio ? null : n, huella: await B.huella(e.numero, p.rut ? separarNumero(p.rut).cuerpo : n.vacio ? 'folio ' + lista.folio : n.cuerpo) }
      : { motivo: n.problema || validarNumero(n.cuerpo, n.dv, n.tipo), numero: null, huella: null };
    if (!n.problema && n.cuerpo === separarNumero(p.rut).cuerpo) return { motivo: null, numero: n, huella: await B.huella(e.numero, n.cuerpo) };
    return { motivo: 'El RUT marcado no coincide con el del nombre impreso.', numero: null, huella: null };
  }
  const malo = n.problema || validarNumero(n.cuerpo, n.dv, n.tipo);
  return malo ? { motivo: malo, numero: null, huella: null } : { motivo: null, numero: { cuerpo: n.cuerpo, dv: n.dv, tipo: n.tipo }, huella: await B.huella(e.numero, n.cuerpo) };
}
async function marcarRepetidas(h) {                   // el mismo número en dos hojas: ambas quedan por identificar
  if (!h) return;
  const g = await B.por('lecturas', 'huella', h), vis = new Set(g.map(l => (l.origen))), prueba = (await B.leer('ensayos', g[0]?.ensayo))?.prueba;
  for (const l of g) { const rep = (prueba ? g.filter(x => x.origen === l.origen) : g).length > 1; if (l.repetida !== rep) { l.repetida = rep; await B.guardar('lecturas', l); } }
}
export const motivoDe = l => l.motivo || (l.repetida ? 'Hay otra hoja de este ensayo con el mismo número.' : null);

export async function corregirRespuesta(id, q, nuevo) { // nuevo: {estado, valor}
  const l = await B.leer('lecturas', id), a = l.respuestas[q];
  l.correcciones.push({ que: `Pregunta ${q + 1}`, antes: a.valor || a.estado, despues: nuevo.valor || nuevo.estado, fecha: Date.now() });
  l.respuestas[q] = { ...nuevo, rev: true }; await B.guardar('lecturas', l); return l;
}
export async function corregirForma(id, f) {
  const l = await B.leer('lecturas', id); l.correcciones.push({ que: 'Forma', antes: l.forma.valor || l.forma.estado, despues: f, fecha: Date.now() });
  l.forma = { estado: 'marcada', valor: f }; await B.guardar('lecturas', l); return l;
}
export async function corregirNumero(id, texto, tipo) {
  const n = { ...separarNumero(texto), tipo }, malo = validarNumero(n.cuerpo, n.dv, tipo); if (malo) return malo;
  const l = await B.leer('lecturas', id), p = await B.descifrar(l.privado), antes = l.huella;
  l.huella = await B.huella(l.ensayo, n.cuerpo); l.motivo = null; l.privado = await B.cifrar({ ...p, numero: n });
  l.correcciones.push({ que: 'Número del estudiante', antes: 'lectura original', despues: 'corregido a mano', fecha: Date.now() }); // sin escribir el número aquí
  await B.guardar('lecturas', l); await marcarRepetidas(antes); await marcarRepetidas(l.huella); return null;
}
export async function borrarLecturas(ls) {
  await B.borrar('imagenes', ls.map(l => l.id)); await B.borrar('lecturas', ls.map(l => l.id));
  for (const h of new Set(ls.map(l => l.huella).filter(Boolean))) await marcarRepetidas(h);
}

export function corregirHoja(e, l) {
  const pauta = e.pautas[l.forma.valor], ex = new Set(e.excluidas || []), t = { correctas: 0, incorrectas: 0, omitidas: 0, revisar: 0, validas: 0 };
  const filas = l.respuestas.map((r, i) => {
    const correcta = pauta?.[i] || null; let estado;
    if (ex.has(i + 1)) estado = 'excluida'; else if (!correcta || correcta === '-') estado = 'sin pauta';
    else {
      t.validas++;
      if (r.estado === 'dudosa' || (r.estado === 'doble' && !r.rev)) { estado = 'por revisar'; t.revisar++; }
      else if (r.estado === 'omitida') { estado = 'omitida'; t.omitidas++; }
      else if (r.estado === 'marcada' && r.valor === correcta) { estado = 'correcta'; t.correctas++; }
      else { estado = r.estado === 'doble' ? 'incorrecta por doble marca' : 'incorrecta'; t.incorrectas++; }
    }
    return { q: i + 1, dio: r.valor, correcta, estado, original: l.original.respuestas[i], sugiere: r.sugiere, crudo: r.estado };
  });
  const listo = !t.revisar && l.forma.estado === 'marcada' && !!pauta;
  return { filas, ...t, logro: t.validas ? 100 * t.correctas / t.validas : null, puntaje: listo && e.tabla ? e.tabla[t.correctas] ?? null : null, listo };
}
