// Carga desde escáner. Cada página terminada queda anotada: si se corta la luz, sigue donde quedó.
import * as B from './base.js';
import { abrirArchivo, leerImagen, pixeles, jpgDe, achicar, PARALELO } from './lector.js';
import { registrar } from './registro.js';
import { MENSAJES_ESCANER } from './motor/lectura.js';

export const activo = { id: null, parar: false };
const avisar = l => dispatchEvent(new CustomEvent('lote', { detail: l }));

export async function crearLote(archivos) {          // archivos: [{nombre, bytes}]
  const l = { id: crypto.randomUUID(), fecha: Date.now(), estado: 'pendiente', archivos: [], total: 0, hechas: [], leidas: 0, repetidas: 0, blancas: [], fallas: [] };
  for (const a of archivos) {
    const id = crypto.randomUUID(); let paginas = 0;
    try { const d = await abrirArchivo(a.nombre, a.bytes); paginas = d.paginas; d.cerrar(); } catch (e) { l.fallas.push({ id, archivo: a.nombre, pagina: 1, motivo: 'archivo', texto: `No se pudo abrir el archivo. ${/password/i.test(e.message) ? 'Tiene clave: guárdalo sin clave.' : 'Puede estar dañado o tener un formato no admitido.'}` }); continue; }
    await B.guardar('archivos', { id, privado: await B.cifrar(a.bytes) });
    l.archivos.push({ id, nombre: a.nombre, paginas, desde: l.total }); l.total += paginas;
  }
  await B.guardar('lotes', l); return l;
}
export async function seguirLote(id) {
  if (activo.id) return; activo.id = id; activo.parar = false;
  const l = await B.leer('lotes', id), hechas = new Set(l.hechas); l.estado = 'leyendo'; avisar(l);
  let anotar = Promise.resolve();
  try {
    for (const a of l.archivos) {
      const faltan = [...Array(a.paginas).keys()].filter(p => !hechas.has(a.desde + p)); if (!faltan.length) continue;
      const doc = await abrirArchivo(a.nombre, await B.descifrarBytes((await B.leer('archivos', a.id)).privado));
      const uno = async () => {
        while (faltan.length && !activo.parar) {
          const p = faltan.shift(), res = await pagina(doc, a, p, l);
          await (anotar = anotar.then(async () => { res(); l.hechas.push(a.desde + p); await B.guardar('lotes', l); avisar(l); }));
        }
      };
      await Promise.all(Array.from({ length: PARALELO }, uno)); doc.cerrar(); if (activo.parar) break;
    }
    l.estado = l.hechas.length >= l.total ? 'listo' : 'pausado';
    if (l.estado === 'listo') await B.borrar('archivos', l.archivos.map(a => a.id)); // terminado: no se guarda el archivo original
  } catch (e) { l.estado = 'pausado'; l.error = e.message; }
  activo.id = null; await B.guardar('lotes', l); avisar(l);
}
async function pagina(doc, a, p, l) {                 // nunca lanza error: una página mala no detiene el lote
  const base = { id: crypto.randomUUID(), archivo: a.nombre, pagina: p + 1 };
  let c = null;
  const falla = async (motivo, texto, r) => {
    let jpg = null; try { jpg = r?.can ? await jpgDe(r.can) : c ? await achicar(c, 900) : null; } catch {}
    if (jpg) await B.guardar('imagenes', { id: base.id, privado: await B.cifrar(jpg) });
    return () => l.fallas.push({ ...base, motivo, texto, medidas: r?.medidas || null, qr: r?.qr || null });
  };
  try {
    c = await doc.pagina(p); const r = await leerImagen(pixeles(c));
    if (!r.ok) return r.motivo === 'blanco' ? () => l.blancas.push({ archivo: a.nombre, pagina: p + 1 }) : await falla(r.motivo, MENSAJES_ESCANER[r.motivo]);
    const g = await registrar(r, { origen: 'escaner', pagina: p + 1, archivo: a.nombre, jpg: await jpgDe(r.can) });
    if (g.tipo === 'sin-qr') return await falla('qr', 'El código QR no se pudo leer. Escribe el folio impreso para recuperarla.', r);
    if (g.tipo === 'sin-ensayo') return await falla('ensayo', `El ensayo ${g.numero} no está en este dispositivo. Agrégalo y vuelve a intentar.`, r);
    return () => { g.tipo === 'nueva' ? l.leidas++ : l.repetidas++; };
  } catch (e) { return falla('error', `No se pudo procesar esta página (${e.message}).`); }
}
export async function rescatar(loteId, fallaId, qr) { // folio escrito a mano o ensayo agregado después
  const l = await B.leer('lotes', loteId), f = l.fallas.find(x => x.id === fallaId), im = await B.leer('imagenes', fallaId);
  const g = await registrar({ qr: qr || f.qr, medidas: f.medidas }, { origen: 'escaner', pagina: f.pagina, archivo: f.archivo, jpg: im && await B.descifrarBytes(im.privado) });
  if (g.tipo === 'sin-ensayo') return `El ensayo ${g.numero} no está en este dispositivo.`;
  l.fallas = l.fallas.filter(x => x.id !== fallaId); g.tipo === 'nueva' ? l.leidas++ : l.repetidas++;
  await B.guardar('lotes', l); await B.borrar('imagenes', fallaId); return null;
}
