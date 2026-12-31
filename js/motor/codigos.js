// RUT, número de inscripción, folio y contenido del QR.
export function dv(cuerpo) {
  let s = 0, m = 2;
  for (const d of String(cuerpo).split('').reverse()) { s += +d * m; m = m === 7 ? 2 : m + 1; }
  const r = 11 - (s % 11);
  return r === 11 ? '0' : r === 10 ? 'K' : String(r);
}
// RUT de personas: 1.000.000 a 49.999.999. Inscripción: 90.000.000 a 99.999.999. Los rangos no se tocan,
// así un número nunca puede confundirse con el otro aunque se olvide marcar el tipo.
export function validarNumero(cuerpo, verificador, tipo) {
  if (!/^\d{7,8}$/.test(cuerpo)) return 'El número debe tener 7 u 8 dígitos';
  const n = +cuerpo;
  if (tipo === 'inscripcion' ? n < 9e7 : n < 1e6 || n >= 5e7)
    return tipo === 'inscripcion' ? 'No es un número de inscripción (parten con 9)' : n >= 9e7 ? 'Parece un número de inscripción, pero no se marcó esa opción' : 'El RUT está fuera de rango';
  if (dv(cuerpo) !== String(verificador).toUpperCase()) return 'El dígito verificador no corresponde';
  return null;
}
export function separarNumero(texto) {
  const t = String(texto).toUpperCase().replace(/[^0-9K]/g, '');
  return { cuerpo: t.slice(0, -1).replace(/^0+/, ''), dv: t.slice(-1) };
}
export const ocultar = (cuerpo, d) => cuerpo ? `••.•••.${cuerpo.slice(-3)}-${d}` : 'sin número';

const ALF = 'ABCDEFGHJKLMNPQRTUVWXYZ2346789'; // 30 símbolos, sin los que se confunden (0 O, 1 I, 5 S)
function control(t) { let s = 0; for (let i = 0; i < t.length; i++) s = (s * 7 + t.charCodeAt(i) * (i + 3)) % 899; return ALF[s % 30]; }
export function nuevoLote() { const b = crypto.getRandomValues(new Uint32Array(4)); return [...b].map(n => ALF[n % 30]).join(''); }
export function folio(lote, n) { const b = `${lote}-${String(n).padStart(5, '0')}`; return `${b}-${control(b)}`; }
export const FOTOCOPIA = 'COPIA';
export function folioValido(f) {
  const m = /^([A-Z2-9]{4}-\d{5})-([A-Z2-9])$/.exec(f);
  return f === FOTOCOPIA || !!m && control(m[1]) === m[2];
}
export const textoQR = (ensayo, f, version) => `HR.${ensayo}.${f}.${version}`;
export function leerQR(t) {
  const m = /^HR\.(\d{1,7})\.([A-Z0-9-]+)\.(\d+)$/.exec(t || '');
  return m && folioValido(m[2]) ? { ensayo: +m[1], folio: m[2], version: +m[3] } : null;
}
