// Patrón conocido de cada hoja de prueba. Se calcula desde el folio, así el celular y el computador
// saben qué debería decir cada hoja sin pasarse ningún archivo.
import { dv } from './codigos.js';
import { LETRAS } from './hoja.js';
export function azar(texto) {
  let h = 2166136261; for (const c of texto) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function patron(folio, ensayo) {
  const r = azar(folio), n = String(r() < .15 ? 7e6 + Math.floor(r() * 2.9e6) : 1e7 + Math.floor(r() * 1.5e7));
  const letra = () => LETRAS[Math.floor(r() * ensayo.alternativas)], otra = l => { let o; do o = letra(); while (o === l); return o; };
  return { cuerpo: n, dv: dv(n), tipo: 'rut', respuestas: Array.from({ length: ensayo.preguntas }, () => {
    const u = r(), l = letra();
    if (u < .05) return { estado: 'omitida', valor: null };
    if (u < .08) return { estado: 'doble', valor: [l, otra(l)].sort().join('') };
    if (u < .14) return { estado: 'marcada', valor: l, borra: otra(l) };
    return { estado: 'marcada', valor: l };
  }) };
}
