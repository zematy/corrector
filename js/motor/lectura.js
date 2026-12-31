// Motor de lectura. No usa nada del navegador: corre igual en celular, computador y pruebas.
// Entrada: imagen en grises {data:Uint8Array, w, h}. El mismo camino para fotos y para escáner.
import * as H from './hoja.js';

const PX = 7;                                         // píxeles por mm de la hoja enderezada
export const CW = Math.round(H.ANCHO * PX), CH = Math.round(H.ALTO * PX);

export function aGris(rgba, w, h) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  return { data: g, w, h };
}
export function reducir(im, f) {                      // promedio por áreas, f entero
  if (f <= 1) return im;
  const w = Math.floor(im.w / f), h = Math.floor(im.h / f), o = new Uint8Array(w * h), n = f * f;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < f; j++) { let k = (y * f + j) * im.w + x * f; for (let i = 0; i < f; i++) s += im.data[k++]; }
    o[y * w + x] = s / n;
  }
  return { data: o, w, h };
}
function integral(im) {
  const W = im.w + 1, S = new Float64Array(W * (im.h + 1));
  for (let y = 0; y < im.h; y++) { let r = 0; for (let x = 0; x < im.w; x++) { r += im.data[y * im.w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + r; } }
  return S;
}
function media(S, im, x0, y0, x1, y1) {               // [x0,x1) enteros
  const W = im.w + 1;
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(im.w, x1); y1 = Math.min(im.h, y1);
  const n = (x1 - x0) * (y1 - y0); if (n <= 0) return 255;
  return (S[y1 * W + x1] - S[y0 * W + x1] - S[y1 * W + x0] + S[y0 * W + x0]) / n;
}

// ---- 1. Buscar cuadrados oscuros
function candidatos(im, rel) {
  const { w, h, data } = im, S = integral(im), R = Math.round(Math.max(w, h) / 22), bin = new Uint8Array(w * h);
  let oscuros = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (data[y * w + x] < rel * media(S, im, x - R, y - R, x + R + 1, y + R + 1)) { bin[y * w + x] = 1; oscuros++; }
  const lado = Math.max(w, h), amin = (lado * 0.0085) ** 2, amax = (lado * 0.045) ** 2, pila = new Int32Array(w * h), out = [];
  for (let i = 0; i < bin.length; i++) {
    if (bin[i] !== 1) continue;
    let n = 0, p = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; pila[p++] = i; bin[i] = 2;
    while (p) {
      const k = pila[--p], x = k % w, y = (k / w) | 0; n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
      if (x > 0 && bin[k - 1] === 1) { bin[k - 1] = 2; pila[p++] = k - 1; }
      if (x < w - 1 && bin[k + 1] === 1) { bin[k + 1] = 2; pila[p++] = k + 1; }
      if (y > 0 && bin[k - w] === 1) { bin[k - w] = 2; pila[p++] = k - w; }
      if (y < h - 1 && bin[k + w] === 1) { bin[k + w] = 2; pila[p++] = k + w; }
    }
    if (n < amin || n > amax) continue;
    const cx = sx / n, cy = sy / n, a = sxx / n - cx * cx, b = syy / n - cy * cy, c = sxy / n - cx * cy;
    const forma = (a + b) / n;                        // 1/6 en un cuadrado lleno, ~0,24 en uno con hueco
    const dif = Math.sqrt((a - b) ** 2 + 4 * c * c), alarg = Math.sqrt((a + b + dif) / Math.max(1e-6, a + b - dif));
    if (forma < 0.3 && alarg < 1.75) out.push({ x: cx + 0.5, y: cy + 0.5, n, forma });
  }
  return { out, tinta: oscuros / (w * h) };
}

// ---- 2. Homografía
export function homografia(de, a) {
  const M = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = de[i], [u, v] = a[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 9; k++) M[r][k] -= f * M[c][k]; }
  }
  return [...M.map((r, i) => r[8] / r[i]), 1];
}
export const aplicar = (h, x, y) => { const d = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };
function muestra(im, x, y) {
  x -= 0.5; y -= 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 >= im.w - 1 || y0 >= im.h - 1) return -1;
  const fx = x - x0, fy = y - y0, k = y0 * im.w + x0, d = im.data;
  return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) + (d[k + im.w] * (1 - fx) + d[k + im.w + 1] * fx) * fy;
}

function guiaVisible(im, h, gx, gy, lado) {           // ¿hay un cuadradito oscuro rodeado de blanco?
  const o = (dx, dy) => { const [x, y] = aplicar(h, gx + dx, gy + dy); return muestra(im, x, y); };
  let mejor = 0;
  for (let dy = -2; dy <= 2; dy += 0.8) for (let dx = -2; dx <= 2; dx += 0.8) {
    const c = (o(dx, dy) + o(dx + .5, dy + .5) + o(dx - .5, dy - .5) + o(dx + .5, dy - .5) + o(dx - .5, dy + .5)) / 5, r = lado / 2 + 1.1;
    if (c < 0) continue;
    const f = Math.min(o(dx + r, dy), o(dx - r, dy), o(dx, dy + r), o(dx, dy - r));
    if (f > 0) mejor = Math.max(mejor, (f - c) / f);
  }
  return mejor;
}

// La marca de arriba a la izquierda tiene un hueco blanco y las otras tres no: confirma que es nuestra hoja y qué lado va arriba
function huecoBien(im, h) {
  const m = H.ESQUINAS.map(([x, y]) => {
    const v = r => [[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => { const [X, Y] = aplicar(h, x + a, y + b); return muestra(im, X, Y); }).reduce((a, b) => a + b) / 4;
    const [X, Y] = aplicar(h, x, y); return { c: muestra(im, X, Y), n: v(2.5), p: v(5.2) };
  });
  return m.every((z, i) => z.p > z.n * 1.25 && (i === 0 ? z.c > z.n + 0.3 * (z.p - z.n) : z.c < z.n + 0.3 * (z.p - z.n)));
}

// Devuelve {ok, h, ...} donde h lleva milímetros de la hoja a píxeles de la imagen
export function detectar(orig) {
  const f = Math.max(1, Math.floor(Math.max(orig.w, orig.h) / 1100)), im = reducir(orig, f);
  let mejor = null, tinta = 0, vistos = 0;
  for (const rel of [0.72, 0.55, 0.85]) {
    const c = candidatos(im, rel); if (rel === 0.72) tinta = c.tinta;
    const P = c.out.sort((a, b) => b.n - a.n).slice(0, 34); vistos = Math.max(vistos, Math.min(4, P.length));
    const K = [];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) for (let l = k + 1; l < P.length; l++) {
      const g = [P[i], P[j], P[k], P[l]], ns = g.map(p => p.n), mn = Math.min(...ns), mx = Math.max(...ns);
      if (mx > 3.2 * mn) continue;
      const cx = (g[0].x + g[1].x + g[2].x + g[3].x) / 4, cy = (g[0].y + g[1].y + g[2].y + g[3].y) / 4;
      g.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)); // horario en pantalla
      const L = [0, 1, 2, 3].map(q => Math.hypot(g[q].x - g[(q + 1) % 4].x, g[q].y - g[(q + 1) % 4].y));
      if (Math.max(L[0], L[2]) > 1.7 * Math.min(L[0], L[2]) || Math.max(L[1], L[3]) > 1.7 * Math.min(L[1], L[3])) continue;
      const area = Math.abs((g[0].x - g[2].x) * (g[1].y - g[3].y) - (g[1].x - g[3].x) * (g[0].y - g[2].y)) / 2;
      const razon = Math.sqrt(area / ((ns[0] + ns[1] + ns[2] + ns[3]) / 4)) / (Math.sqrt(189.9 * 253.4) / 6.8);
      if (razon < 0.7 || razon > 1.4) continue;
      K.push({ g, e: Math.abs(Math.log(razon)) - area / (im.w * im.h) });
    }
    K.sort((a, b) => a.e - b.e);
    for (const { g } of K.slice(0, 14)) for (let r = 0; r < 4; r++) {
      const q = [0, 1, 2, 3].map(i => g[(i + r) % 4]);
      const h = homografia(H.ESQUINAS, q.map(p => [p.x, p.y])); if (!h) continue;
      let vis = 0; for (const [gx, gy] of H.GUIAS) if (guiaVisible(im, h, gx, gy, H.GUIA) > 0.3) vis++;
      if ((!mejor || vis > mejor.vis) && huecoBien(im, h)) mejor = { vis, q };
    }
    if (mejor && mejor.vis >= 27) break;
  }
  if (!mejor || mejor.vis < 21) return { ok: false, tinta, vistos, motivo: tinta < 0.004 ? 'blanco' : 'marcas' };
  const h = homografia(H.ESQUINAS, mejor.q.map(p => [p.x * f, p.y * f]));
  const [a, b, c, d] = mejor.q.map(p => [p.x * f, p.y * f]);
  const pxmm = Math.min(Math.hypot(a[0] - b[0], a[1] - b[1]) / 189.9, Math.hypot(d[0] - c[0], d[1] - c[1]) / 189.9, Math.hypot(a[0] - d[0], a[1] - d[1]) / 253.4, Math.hypot(b[0] - c[0], b[1] - c[1]) / 253.4);
  return { ok: true, h, esquinas: [a, b, c, d], pxmm, borde: borde(orig, h), vis: mejor.vis };
}
// Ancho (mm) de la transición negro→blanco en las esquinas: mide desenfoque y movimiento
function borde(im, h) {
  const anchos = [];
  H.ESQUINAS.forEach(([cx, cy], e) => {
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = [];
      for (let t = 1.7; t <= 5.6; t += 0.1) {
        let s = 0; for (const l of [-1, -.5, 0, .5, 1]) { const [x, y] = aplicar(h, cx + ux * t - uy * l, cy + uy * t + ux * l); s += muestra(im, x, y); }
        v.push(s / 5);
      }
      const lo = Math.min(...v.slice(0, 22)), hi = Math.max(...v.slice(16)); if (hi - lo < 25) continue;
      const iHi = v.findIndex((z, i) => i > 5 && z > lo + 0.8 * (hi - lo)); let iLo = iHi; while (iLo > 0 && v[iLo] > lo + 0.2 * (hi - lo)) iLo--;
      if (iHi > 0) anchos.push((iHi - iLo) * 0.1);
    }
  });
  anchos.sort((a, b) => a - b);
  return anchos.length ? anchos[Math.floor(anchos.length * 0.75)] : 9;
}

export function enderezar(im, h, px = PX, zona = { x: 0, y: 0, w: H.ANCHO, h: H.ALTO }) {
  const w = Math.round(zona.w * px), al = Math.round(zona.h * px), o = new Uint8Array(w * al);
  for (let y = 0; y < al; y++) for (let x = 0; x < w; x++) {
    const X = zona.x + (x + .5) / px, Y = zona.y + (y + .5) / px, d = h[6] * X + h[7] * Y + 1;
    const v = muestra(im, (h[0] * X + h[1] * Y + h[2]) / d, (h[3] * X + h[4] * Y + h[5]) / d);
    o[y * w + x] = v < 0 ? 255 : v;
  }
  return { data: o, w, h: al };
}

// ---- 3. Papel sin sombras: se estima el blanco local "borrando" todo lo más chico que 5,5 mm
function fondo(can) {
  const f = 4, r = reducir(can, f), k = 5;
  const paso = (src, op, dx) => {
    const o = new Uint8Array(src.length), n = dx ? r.w : r.h, m = dx ? r.h : r.w, s = dx ? 1 : r.w, t = dx ? r.w : 1;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      let v = src[j * t + i * s];
      for (let q = Math.max(0, i - k); q <= Math.min(n - 1, i + k); q++) { const z = src[j * t + q * s]; if (op > 0 ? z > v : z < v) v = z; }
      o[j * t + i * s] = v;
    }
    return o;
  };
  let d = paso(paso(r.data, 1, true), 1, false); d = paso(paso(d, -1, true), -1, false);
  const im = { data: d, w: r.w, h: r.h };
  return (x, y) => { const v = muestra(im, Math.min(r.w - 1.6, Math.max(.6, x / f)), Math.min(r.h - 1.6, Math.max(.6, y / f))); return Math.max(8, v); };
}

// ---- 4. Guías pequeñas: corrigen hojas curvadas o arrugadas
function ajustarGuias(can) {
  const S = integral(can), a = Math.round(H.GUIA * PX / 2 * 0.85), b = Math.round(H.GUIA * PX / 2 * 1.75), R = Math.round(3.4 * PX), P = [];
  for (const [gx, gy] of H.GUIAS) {
    const cx = Math.round(gx * PX), cy = Math.round(gy * PX); let m = null;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = cx + dx, y = cy + dy, i = media(S, can, x - a, y - a, x + a, y + a), g = media(S, can, x - b, y - b, x + b, y + b);
      const na = 4 * a * a, nb = 4 * b * b, ext = (g * nb - i * na) / (nb - na), v = (ext - i) / Math.max(20, ext) - 0.0012 * Math.hypot(dx, dy);
      if (!m || v > m.v) m = { v, dx, dy, i, ext };
    }
    if (m.v > 0.3) P.push({ x: gx, y: gy, dx: m.dx / PX, dy: m.dy / PX, neg: m.i / m.ext });
  }
  for (const [x, y] of H.ESQUINAS) P.push({ x, y, dx: 0, dy: 0 });
  // Descarta una guía que no se mueve como sus vecinas (por ejemplo, un rayón encima)
  const buenas = P.filter(p => {
    const v = P.filter(q => q !== p).sort((q, r) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(r.x - p.x, r.y - p.y)).slice(0, 5);
    const med = k => v.map(q => q[k]).sort((s, t) => s - t)[2];
    return Math.hypot(p.dx - med('dx'), p.dy - med('dy')) < 1.3;
  });
  const negro = buenas.filter(p => p.neg != null).map(p => p.neg).sort((x, y) => x - y);
  return { P: buenas, negro: negro.length ? Math.min(0.6, negro[negro.length >> 1]) : 0.2, n: negro.length };
}
function desplazamiento(P, x, y) {                    // plano local ajustado con las guías cercanas
  let s = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0, u = 0, ux = 0, uy = 0, v = 0, vx = 0, vy = 0;
  for (const p of P) {
    const X = p.x - x, Y = p.y - y, w = Math.exp(-(X * X + Y * Y) / (2 * 26 * 26)) + 1e-6;
    s += w; sx += w * X; sy += w * Y; xx += w * X * X; yy += w * Y * Y; xy += w * X * Y;
    u += w * p.dx; ux += w * X * p.dx; uy += w * Y * p.dx; v += w * p.dy; vx += w * X * p.dy; vy += w * Y * p.dy;
  }
  xx += s * 20; yy += s * 20;
  const A = xx * yy - xy * xy, B = sx * yy - sy * xy, C = sx * xy - sy * xx, D = s * A - sx * B + sy * C;
  return [(u * A - ux * B + uy * C) / D, (v * A - vx * B + vy * C) / D];
}

// ---- 5. Medir cada burbuja: 0 = vacía, 1 = negra como la tinta impresa
const DISCO = []; for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (Math.hypot(x, y) <= 1.6 * PX) DISCO.push([x, y]);
export function medir(im, det) {
  let base = im, h = det.h;
  const f = Math.floor(det.pxmm / PX + 0.15);
  if (f >= 2) { base = reducir(im, f); h = homografia(H.ESQUINAS, det.esquinas.map(([x, y]) => [x / f, y / f])); }
  const can = enderezar(base, h), W = fondo(can), G = ajustarGuias(can);
  const una = ([mx, my]) => {
    const [dx, dy] = desplazamiento(G.P, mx, my), cx = Math.round((mx + dx) * PX), cy = Math.round((my + dy) * PX);
    let s = 0, c = 0;
    for (const [i, j] of DISCO) {
      const x = cx + i, y = cy + j, r = can.data[y * CW + x] / W(x, y), d = Math.max(0, Math.min(1.2, (1 - r) / (1 - G.negro)));
      s += d; if (d > 0.22) c++;
    }
    return [s / DISCO.length, c / DISCO.length];
  };
  const m = { rut: [], tipo: una(H.TIPO_INSCRIPCION), formas: [], preg: [], guias: G.n, negro: G.negro };
  for (let c = 0; c < 9; c++) m.rut.push(H.DIGITOS.map((_, d) => (c < 8 && d === 10 ? null : una(H.burbujaRut(c, d)))));
  for (let k = 0; k < 4; k++) m.formas.push(una(H.burbujaForma(k)));
  for (let q = 0; q < 80; q++) m.preg.push(H.LETRAS.map((_, a) => una(H.burbujaPregunta(q, a))));
  let luz = 0; for (const [x, y] of H.GUIAS) luz += W(x * PX, y * PX); m.luz = luz / H.GUIAS.length;
  return { medidas: m, can };
}

// ---- 6. Decidir. Ante la duda, "dudosa": nunca se adivina.
// 'relativa': se compara con la presión habitual de ese estudiante, así un lápiz suave parejo se lee bien
// y un borrón de alguien que marca fuerte no pasa por marca.
export const UMBRAL = { vacia: 0.10, clara: 0.20, relativa: 0.42, resto: 0.17, razon: 0.34, cobertura: 0.5 };
const mediana = v => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
function decidir(vals, nombres, ref, U = UMBRAL) {         // vals: [oscuridad neta, cobertura neta]
  const o = vals.map((v, i) => ({ v: v[0], c: v[1], n: nombres[i] })).sort((a, b) => b.v - a.v), [p, s] = [o[0], o[1] || { v: 0, c: 0 }];
  const marcada = z => z.v >= Math.max(U.clara, U.relativa * ref) && z.c >= U.cobertura;
  if (p.v < U.vacia && p.c < 0.2) return { estado: 'omitida', valor: null };
  if (marcada(p) && s.v < U.resto && s.v < U.razon * p.v && s.c < 0.5) return { estado: 'marcada', valor: p.n };
  if (marcada(p) && marcada(s) && s.v > 0.62 * p.v && s.c > 0.6) return { estado: 'doble', valor: o.filter(z => marcada(z)).map(z => z.n).sort().join('') };
  return { estado: 'dudosa', valor: null, sugiere: o.filter(z => z.v >= U.vacia).map(z => z.n).sort().join('') };
}
export function clasificar(m, ensayo) {
  const na = ensayo.alternativas, nq = ensayo.preguntas, neto = (v, b) => [v[0] - b[0], v[1] - b[1]];
  // Cada letra impresa oscurece un poco su burbuja: se descuenta lo típico de esa letra en esta misma hoja
  const baseA = []; for (let a = 0; a < na; a++) baseA.push([0, 1].map(k => Math.min(k ? 0.3 : 0.12, mediana(m.preg.slice(0, nq).map(p => p[a][k])))));
  const tope = [0, 1].map(k => mediana(baseA.map(b => b[k])));
  const baseD = H.DIGITOS.map((_, d) => [0, 1].map(k => Math.min(k ? 0.3 : 0.12, mediana(m.rut.map(c => c[d]).filter(Boolean).map(v => v[k])))));
  const altas = [...m.preg.slice(0, nq).map(p => Math.max(...p.slice(0, na).map((v, a) => v[0] - baseA[a][0]))), ...m.rut.map(c => Math.max(...c.filter(Boolean).map((v, d) => v[0] - baseD[d][0])))].filter(v => v > 0.15);
  const ref = Math.min(0.75, mediana(altas));         // presión habitual del lápiz en esta hoja
  const respuestas = []; for (let q = 0; q < nq; q++) respuestas.push(decidir(m.preg[q].slice(0, na).map((v, a) => neto(v, baseA[a])), H.LETRAS, ref));
  const cols = m.rut.map(c => decidir(c.filter(Boolean).map((v, d) => neto(v, baseD[d])), H.DIGITOS, ref));
  const tipo = decidir([neto(m.tipo, tope)], ['inscripcion'], ref);
  const nf = ensayo.formas || 1;
  const forma = nf > 1 ? decidir(m.formas.slice(0, nf).map(v => neto(v, tope)), ['1', '2', '3', '4'], ref) : { estado: 'marcada', valor: '1' };
  let numero = '', problema = null, empezo = false;
  for (let c = 0; c < 8; c++) {
    const r = cols[c];
    if (r.estado === 'marcada') { numero += r.valor; empezo = true; }
    else if (r.estado === 'omitida') { if (empezo) problema ??= 'Falta marcar un dígito'; }
    else problema ??= r.estado === 'doble' ? 'Una columna tiene dos dígitos marcados' : 'Un dígito no se distingue bien';
  }
  const vacio = cols.every(c => c.estado === 'omitida');
  if (vacio) problema = 'No marcó su número'; else if (cols[8].estado !== 'marcada') problema ??= 'El dígito verificador no se distingue';
  if (tipo.estado === 'dudosa') problema ??= 'No queda claro si usó RUT o número de inscripción';
  return { respuestas, numero: { cuerpo: numero.replace(/^0+/, ''), dv: cols[8].valor || '', tipo: tipo.estado === 'marcada' ? 'inscripcion' : 'rut', problema, vacio }, forma };
}
// Dos capturas de la misma hoja: si no coinciden, manda la duda
export function acordar(a, b) {
  const una = (x, y) => (x.estado === y.estado && x.valor === y.valor ? x : { estado: 'dudosa', valor: null, sugiere: [...new Set((x.valor || x.sugiere || '') + (y.valor || y.sugiere || ''))].sort().join('') });
  const n = a.numero, m = b.numero, igual = n.cuerpo === m.cuerpo && n.dv === m.dv && n.tipo === m.tipo;
  return { respuestas: a.respuestas.map((r, i) => una(r, b.respuestas[i])), forma: una(a.forma, b.forma), numero: { ...n, problema: n.problema || m.problema || (igual ? null : 'Las dos capturas no coinciden en el número') } };
}
export function calidad(det) {                        // null si la foto sirve
  if (det.pxmm < 3.6) return 'lejos';
  if (det.borde > 0.85) return 'borrosa';
  return null;
}
export const MENSAJES_ESCANER = {
  marcas: 'No parece una hoja de respuestas completa: no se ven sus cuatro marcas. Puede ser otra página o estar cortada.',
  lejos: 'La hoja quedó muy chica en la imagen. Escanéala a tamaño carta, a 200 ppp.',
  borrosa: 'La imagen está borrosa. Limpia el vidrio del escáner y vuelve a pasarla.',
  bn: 'Está en blanco y negro puro, y así las marcas suaves desaparecen. Vuelve a escanearla en escala de grises.',
};
export const MENSAJES = {
  marcas: 'No se ven las cuatro marcas de las esquinas. Revisa que la hoja esté completa, sin dedos ni dobleces encima.',
  blanco: 'Página en blanco.',
  lejos: 'La hoja se ve muy chica. Acerca el celular hasta que llene la pantalla.',
  borrosa: 'La foto salió borrosa. Apoya los codos, limpia el lente y espera a que enfoque.',
  bn: 'Está escaneada en blanco y negro puro, y así las marcas suaves desaparecen. Vuelve a escanearla en escala de grises.',
  oscura: 'Hay poca luz. Acércate a una ventana o enciende la linterna.',
  qr: 'No se pudo leer el código QR. Revisa que no esté rayado, doblado ni tapado.',
};

// Blanco y negro puro (1 bit): borra las marcas suaves sin dejar rastro, así que esas páginas no se leen
export function esBlancoYNegro(im) {
  const d = im.data, w = im.w; let osc = 0, medio = 0, negro = 0, blanco = 0, n = 0;
  for (let y = 2; y < im.h - 2; y += 1) for (let x = 2 + (y % 3); x < w - 2; x += 3) {
    const k = y * w + x, v = d[k]; n++; if (v >= 250) blanco++;
    if (v < 235) { osc++; if (v < 12) negro++; else if (v > 25 && v < 225 && Math.abs(v - d[k - 1]) < 28 && Math.abs(v - d[k + 1]) < 28 && Math.abs(v - d[k - w]) < 28 && Math.abs(v - d[k + w]) < 28) medio++; }
  }
  return blanco > .6 * n && negro > .35 * osc && medio < .06 * osc;
}
