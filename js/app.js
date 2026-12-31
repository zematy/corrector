import * as B from './base.js';
import * as R from './registro.js';
import * as Lotes from './lotes.js';
import { iniciarCamara } from './camara.js';
import { calentar, abrirArchivo, leerImagen, pixeles, jpgDe, lienzo } from './lector.js';
import * as H from './motor/hoja.js';
import { MENSAJES } from './motor/lectura.js';
import { folio, nuevoLote, folioValido, FOTOCOPIA, ocultar, separarNumero, validarNumero } from './motor/codigos.js';
import { patron } from './motor/patron.js';

// ---------- utilidades
const app = document.getElementById('app');
class Seguro { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => v instanceof Seguro ? v.s : Array.isArray(v) ? v.map(esc).join('') : v == null || v === false ? '' : String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const h = (p, ...v) => new Seguro(p.reduce((s, x, i) => s + x + (i < v.length ? esc(v[i]) : ''), ''));
const $ = s => app.querySelector(s), $$ = s => [...app.querySelectorAll(s)];
let salir = null, urls = [];
function pintar(x, foco = true) { app.innerHTML = x; if (foco) { scrollTo(0, 0); app.focus({ preventScroll: true }); } }
const al = (s, f, ev = 'click') => $$(s).forEach(e => e.addEventListener(ev, z => f(z, e)));
let tAviso; function avisar(t) { const a = document.getElementById('aviso'); a.textContent = t; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 3800); }
const ir = r => { location.hash = r; };
const url = b => { const u = URL.createObjectURL(b instanceof Blob ? b : new Blob([b], { type: 'image/jpeg' })); urls.push(u); return u; };
function bajar(bytes, nombre, tipo) { const a = document.createElement('a'); a.href = url(new Blob([bytes], { type: tipo })); a.download = nombre; document.body.append(a); a.click(); a.remove(); }
const num = n => n.toLocaleString('es-CL'), pl = (n, u, m) => `${num(n)} ${n === 1 ? u : m}`;
const fecha = t => new Date(t).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const volver = (a, t = 'Volver') => h`<a class="boton volver" href="#${a}">‹ ${t}</a>`;
async function idDe(l) { const p = await B.descifrar(l.privado); return { ...p, texto: p.nombre?.nombre || (p.numero ? ocultar(p.numero.cuerpo, p.numero.dv) : R.motivoDe(l) ? 'Por identificar' : `Folio ${l.folio}`) }; }
const copiaDe = l => l.folio === FOTOCOPIA ? 'Hoja fotocopiada' : `Folio ${l.folio}`;

const PRUEBA = { numero: 9001, uid: 'prueba', nombre: 'Prueba con hojas marcadas a mano', preguntas: 40, alternativas: 4, formas: 1, pautas: { 1: 'ABCD'.repeat(10) }, excluidas: [], tabla: null, prueba: true };
const EJEMPLO = { numero: 1000, uid: 'ejemplo', nombre: 'Ensayo de ejemplo (datos ficticios)', preguntas: 65, alternativas: 4, formas: 1, pautas: { 1: 'BDACBADCCABDDBACABCDBCADDACBABDCCDABACDBBDCADBACCABDADCBBCADACDBC' }, excluidas: [], tabla: null };

// ---------- inicio
async function inicio() {
  const es = (await B.todos('ensayos')).sort((a, b) => b.creado - a.creado), ls = await B.todos('lecturas'), lo = (await B.todos('lotes')).filter(l => l.estado !== 'listo' || l.fallas.length);
  const pend = ls.filter(l => R.porRevisar(l) || R.motivoDe(l)).length + lo.reduce((n, l) => n + l.fallas.length, 0);
  pintar(h`<div class="inicio"><div class="marca"><img src="iconos/192.png" alt="">Corrector</div>
  ${!es.length && h`<div class="caja"><h3>Pruébalo en un minuto</h3><p>Carga un ensayo de ejemplo con 20 hojas ya marcadas, todas con datos ficticios.</p><button id="ej">Cargar el ejemplo</button></div>`}
  ${lo.some(l => l.estado === 'pausado' || (l.estado !== 'listo' && Lotes.activo.id !== l.id)) && h`<div class="caja"><p><b>Quedó una carga a medio camino.</b></p><a class="boton" href="#cargar">Continuar la carga</a></div>`}
  <ul class="menu">
  <li><a href="#cargar"><span>Cargar desde escáner<small>PDF, JPG, PNG o TIFF</small></span></a></li>
  <li><a href="#ensayos"><span>Ensayos<small>Crear, cargar la pauta y pasar a otro equipo</small></span><span class="cuenta" aria-label="${es.length} ensayos">${es.length}</span></a></li>
  <li><a href="#hojas"><span>Hojas para imprimir</span></a></li>
  <li><a href="#pendientes"><span>Pendientes<small>Dudosas, por identificar y páginas con problemas</small></span><span class="cuenta ${pend && 'hay'}" aria-label="${pend} pendientes">${num(pend)}</span></a></li>
  <li><a href="#resultados"><span>Resultados<small>Detalle pregunta por pregunta</small></span></a></li>
  <li><a href="#prueba"><span>Prueba con 100 hojas<small>Mide cuánto acierta la lectura</small></span></a></li></ul>
  <a class="boton fuerte escanear" href="#escanear">Escanear con celular</a></div>
  <p class="nota">Fase 1, versión 1.0-527571. Los datos quedan solo en este dispositivo. Usa datos ficticios. <a href="#ayuda">Ayuda y privacidad</a></p>`);
  al('#ej', async (_, b) => { b.disabled = true; await cargarEjemplo(); });
}
async function cargarEjemplo() {
  await B.guardar('ensayos', { ...EJEMPLO, creado: Date.now() });
  try {
    const r = await fetch('ejemplos/20-hojas-simuladas.pdf'); if (!r.ok) throw 0;
    const l = await Lotes.crearLote([{ nombre: '20-hojas-simuladas.pdf', bytes: await r.arrayBuffer() }]); Lotes.seguirLote(l.id); ir('cargar');
  } catch { avisar('No se pudo bajar el archivo de ejemplo. Revisa tu conexión.'); inicio(); }
}

// ---------- ensayos
async function cifras(e) {
  const ls = await B.por('lecturas', 'ensayo', e.numero), d = ls.filter(l => R.porRevisar(l)).length, p = ls.filter(l => R.motivoDe(l)).length;
  return h`<div class="cifras"><div><b>${num(ls.length)}</b> ${ls.length === 1 ? 'escaneada' : 'escaneadas'}</div><div><b>${num(d)}</b> con dudas</div><div><b>${num(p)}</b> por identificar</div></div>`;
}
async function ensayos() {
  const es = (await B.todos('ensayos')).sort((a, b) => b.creado - a.creado);
  pintar(h`${volver('')}<h1>Ensayos</h1><div class="fila"><a class="boton fuerte" href="#ensayo/nuevo">Crear ensayo</a><label class="boton" style="margin:0">Abrir archivo de ensayo<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
  ${!es.length && h`<p>Todavía no hay ensayos. Crea el primero o recibe uno desde otro equipo.</p>`}
  <ul class="lista">${await Promise.all(es.map(async e => h`<li><a class="tapa" href="#ensayo/${e.numero}"><b>${e.numero}. ${e.nombre}</b><br>${e.preguntas} preguntas, ${e.alternativas} alternativas${e.formas > 1 && `, ${e.formas} formas`}</a>${await cifras(e)}</li>`))}</ul>
  <p class="nota">Los inscritos y los "inscritos sin hoja" se agregan en la Fase 2.</p>`);
  al('#imp', async (_, i) => { try { avisar(await recibir(JSON.parse(await i.files[0].text()))); } catch { avisar('Ese archivo no es un ensayo de Corrector.'); } ensayos(); }, 'change');
}
const limpiarPauta = (t, e) => t.toUpperCase().replace(/\d+\s*[.)\-:]?/g, ' ').replace(/[^A-E\-*]/g, '').replace(/\*/g, '-');
async function ensayo(id) {
  const nuevo = id === 'nuevo', todos = await B.todos('ensayos'), e = nuevo ? { numero: Math.max(1000, ...todos.filter(x => !x.prueba).map(x => x.numero)) + 1, nombre: '', preguntas: 65, alternativas: 4, formas: 1, pautas: {}, excluidas: [], tabla: null } : todos.find(x => x.numero === +id);
  if (!e) return ir('ensayos');
  const fijo = !nuevo && (e.prueba || (await B.por('lecturas', 'ensayo', e.numero)).length > 0 || e.impresas);
  pintar(h`${volver('ensayos', 'Ensayos')}<h1>${nuevo ? 'Crear ensayo' : `Ensayo ${e.numero}`}</h1>${!nuevo && await cifras(e)}
  ${!nuevo && h`<div class="fila"><a class="boton" href="#pasar/${e.numero}">Pasar a otro equipo</a><a class="boton" href="#hojas/${e.numero}">Imprimir hojas</a><a class="boton" href="#resultados/${e.numero}">Ver resultados</a></div>`}
  <form id="f" class="${e.prueba && 'nota'}"><div class="dos"><div>
  <label for="nombre">Nombre</label><input id="nombre" maxlength="70" value="${e.nombre}" placeholder="Ensayo 1, Competencia Lectora" ${e.prueba && 'disabled'}>
  <label for="numero">Número único</label><input id="numero" inputmode="numeric" value="${e.numero}" ${!nuevo && 'disabled'}><small>Va impreso en la hoja y dentro del QR. No lo repitas en otro equipo.</small>
  <label for="preguntas">Cantidad de preguntas (hasta 80)</label><input id="preguntas" type="number" min="1" max="80" value="${e.preguntas}" ${fijo && 'disabled'}>
  <label for="alternativas">Alternativas</label><select id="alternativas" ${fijo && 'disabled'}><option value="4" ${e.alternativas === 4 && 'selected'}>4 (A a D)</option><option value="5" ${e.alternativas === 5 && 'selected'}>5 (A a E)</option></select>
  <label for="formas">Formas de la prueba</label><select id="formas" ${fijo && 'disabled'}>${[1, 2, 3, 4].map(n => h`<option ${e.formas === n && 'selected'}>${n}</option>`)}</select>
  ${fijo && h`<p class="nota">Ya hay hojas impresas o leídas, así que estos tres datos no se pueden cambiar.</p>`}</div><div>
  <div id="pautas"></div>
  <label for="exc">Preguntas excluidas</label><input id="exc" value="${(e.excluidas || []).join(', ')}" placeholder="Por ejemplo: 12, 40" ${e.prueba && 'disabled'}><small>No cuentan en el porcentaje.</small>
  <label for="tabla">Tabla de puntaje PAES (opcional)</label><textarea id="tabla" placeholder="Pega dos columnas: correctas y puntaje" ${e.prueba && 'disabled'}>${e.tabla ? Object.entries(e.tabla).map(x => x.join(' ')).join('\n') : ''}</textarea><small>Sin tabla no se muestra puntaje.</small></div></div>
  <p class="error" id="er" role="alert"></p>${!e.prueba && h`<button class="fuerte">Guardar ensayo</button>`}</form>
  ${!nuevo && h`<h2>Borrar</h2><p>Borra este ensayo, sus lecturas, fotos y nombres de este dispositivo.</p><button class="peligro" id="del">Borrar ensayo y sus datos</button>`}`);
  const pautas = () => {
    const nf = +$('#formas').value, prev = Object.fromEntries($$('[data-p]').map(t => [t.dataset.p, t.value]));
    $('#pautas').innerHTML = h`${[...Array(nf).keys()].map(i => h`<label for="p${i + 1}">Pauta${nf > 1 ? ` de la forma ${i + 1}` : ''}</label><textarea class="pauta" id="p${i + 1}" data-p="${i + 1}" autocapitalize="characters" spellcheck="false" ${e.prueba && 'disabled'}>${prev[i + 1] ?? (e.pautas[i + 1] || '').replace(/(.{5})/g, '$1 ').trim()}</textarea><small data-c="${i + 1}"></small>`)}`;
    const cuenta = () => $$('[data-p]').forEach(t => { const n = limpiarPauta(t.value).length; $(`[data-c="${t.dataset.p}"]`).textContent = `${n} de ${$('#preguntas').value} respuestas. Escribe solo las letras, en orden.`; });
    al('[data-p]', cuenta, 'input'); cuenta(); $('#preguntas').oninput = cuenta;
  };
  pautas(); $('#formas').onchange = pautas;
  $('#f').onsubmit = async ev => {
    ev.preventDefault(); const v = { ...e, uid: e.uid || crypto.randomUUID(), creado: e.creado || Date.now(), nombre: $('#nombre').value.trim(), numero: +$('#numero').value, preguntas: +$('#preguntas').value, alternativas: +$('#alternativas').value, formas: +$('#formas').value, pautas: {} };
    const err = t => { $('#er').textContent = t; };
    if (!v.nombre) return err('Escribe un nombre para el ensayo.');
    if (!Number.isInteger(v.numero) || v.numero < 1 || v.numero > 9999999) return err('El número debe tener entre 1 y 7 dígitos.');
    if (v.numero === PRUEBA.numero && nuevo) return err('El 9001 está reservado para la prueba con hojas. Usa otro número.');
    if (nuevo && todos.some(x => x.numero === v.numero)) return err(`Ya existe el ensayo ${v.numero}. Usa otro número.`);
    if (!(v.preguntas >= 1 && v.preguntas <= 80 && Number.isInteger(v.preguntas))) return err('La cantidad de preguntas va de 1 a 80.');
    for (let i = 1; i <= v.formas; i++) { const t = limpiarPauta($(`[data-p="${i}"]`).value); if (!t) continue; if (t.length !== v.preguntas) return err(`La pauta${v.formas > 1 ? ` de la forma ${i}` : ''} tiene ${t.length} respuestas y el ensayo tiene ${v.preguntas} preguntas.`); if (v.alternativas === 4 && t.includes('E')) return err('La pauta tiene una E, pero el ensayo tiene 4 alternativas.'); v.pautas[i] = t; }
    v.excluidas = [...new Set(($('#exc').value.match(/\d+/g) || []).map(Number))].sort((a, b) => a - b); if (v.excluidas.some(n => n < 1 || n > v.preguntas)) return err('Hay una pregunta excluida que no existe.');
    const filas = $('#tabla').value.trim().split(/\n+/).filter(Boolean).map(l => (l.replace(/(\d)\.(?=\d{3}\b)/g, '$1').match(/\d+/g) || []).map(Number)); if (filas.some(f => f.length !== 2)) return err('La tabla de puntaje debe tener dos números por línea: correctas y puntaje.');
    v.tabla = filas.length ? Object.fromEntries(filas) : null;
    await B.guardar('ensayos', v); avisar('Ensayo guardado'); ir(`ensayo/${v.numero}`); if (!nuevo) ensayo(v.numero);
  };
  al('#del', async () => {
    const ls = await B.por('lecturas', 'ensayo', e.numero); if (!confirm(`¿Borrar el ensayo ${e.numero} y sus ${ls.length} hojas leídas? No se puede deshacer.`)) return;
    await R.borrarLecturas(ls); await B.borrar('folios', (await B.por('folios', 'ensayo', e.numero)).map(f => f.folio)); await B.borrar('ensayos', e.numero); avisar('Ensayo borrado'); ir('ensayos');
  });
}
// ---------- pasar ensayo a otro equipo
const publico = e => ({ n: e.numero, u: e.uid, t: e.nombre, q: e.preguntas, a: e.alternativas, f: e.formas, p: e.pautas, x: e.excluidas });
const aB64 = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
async function recibir(d) {
  const o = d.ensayo || d, ent = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, ok = ent(o.n, 1, 9999999) && ent(o.q, 1, 80) && ent(o.a, 4, 5) && ent(o.f, 1, 4) && typeof o.t === 'string' && typeof o.u === 'string' && o.p && Object.entries(o.p).every(([k, v]) => /^[1-4]$/.test(k) && /^[A-E-]+$/.test(v) && v.length === o.q);
  if (!ok) throw new Error('formato');
  const ya = await B.leer('ensayos', o.n); if (ya && ya.uid !== o.u) return `Ya tienes otro ensayo con el número ${o.n}. Cambia el número de uno de los dos.`;
  const tabla = d.tabla && Object.entries(d.tabla).every(([a, b]) => Number.isFinite(+a) && Number.isFinite(+b)) ? Object.fromEntries(Object.entries(d.tabla).map(([a, b]) => [+a, +b])) : ya?.tabla || null;
  await B.guardar('ensayos', { ...ya, numero: o.n, uid: o.u, nombre: o.t.slice(0, 70), preguntas: o.q, alternativas: o.a, formas: o.f, pautas: o.p, excluidas: (o.x || []).filter(x => ent(x, 1, o.q)), tabla, creado: ya?.creado || Date.now(), impresas: true });
  for (const f of d.lista || []) if (folioValido(f.folio)) await B.guardar('folios', { folio: f.folio, ensayo: o.n, privado: await B.cifrar({ nombre: String(f.nombre || ''), curso: String(f.curso || ''), colegio: String(f.colegio || ''), rut: String(f.rut || '') }) });
  return `Ensayo ${o.n} listo para escanear`;
}
async function pasar(id) {
  const e = await B.leer('ensayos', +id); if (!e) return ir('ensayos');
  const fs = await B.por('folios', 'ensayo', e.numero), link = `${location.origin}${location.pathname}#e=${aB64(publico(e))}`;
  const qrcode = (await import('../vendor/qrcode.js')).default, q = qrcode(0, 'L'); q.addData(link); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  pintar(h`${volver('ensayo/' + e.numero, 'Ensayo')}<h1>Pasar a otro equipo</h1><div class="dos"><div><h2>Con el celular</h2><ol><li>En el celular abre Corrector y toca <b>Escanear con celular</b>.</li><li>Apunta a este código.</li></ol>
  <svg class="qrg" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Código del ensayo ${e.numero}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg><p class="nota">Incluye la pauta: no lo muestres a los estudiantes. No lleva nombres ni RUT.</p></div>
  <div><h2>Con un archivo</h2><p>${fs.length ? `Incluye la pauta y los datos de ${pl(fs.length, 'estudiante', 'estudiantes')} de las hojas con nombre impreso (nombre, curso, colegio y RUT). Envíalo solo a quien va a escanear.` : 'Incluye la pauta y la tabla de puntaje. No lleva datos de estudiantes.'}</p><button id="arch">Descargar archivo</button><p class="nota">En el otro equipo: Ensayos, Abrir archivo de ensayo.</p></div></div>`);
  al('#arch', async () => bajar(JSON.stringify({ ensayo: publico(e), tabla: e.tabla, lista: await Promise.all(fs.map(async f => ({ folio: f.folio, ...await B.descifrar(f.privado) }))) }), `ensayo-${e.numero}.json`, 'application/json'));
}

// ---------- hojas para imprimir
async function hojas(id) {
  const es = (await B.todos('ensayos')).filter(e => !e.prueba).sort((a, b) => b.creado - a.creado);
  if (!es.length) return pintar(h`${volver('')}<h1>Hojas para imprimir</h1><p>Primero crea un ensayo: su número va impreso en cada hoja.</p><a class="boton fuerte" href="#ensayo/nuevo">Crear ensayo</a>`);
  pintar(h`${volver('')}<h1>Hojas para imprimir</h1><label for="en">Ensayo</label><select id="en">${es.map(e => h`<option value="${e.numero}" ${+id === e.numero && 'selected'}>${e.numero}. ${e.nombre}</option>`)}</select>
  <label for="mo">Tipo de hoja</label><select id="mo"><option value="folio">Folio único por hoja (recomendado)</option><option value="curso">Con nombre impreso, para un curso</option><option value="copia">Una hoja para fotocopiar</option></select><div id="op"></div>
  <p class="error" id="er" role="alert"></p><button class="fuerte" id="ge">Crear PDF</button><progress id="pr" max="1" value="0" hidden></progress>
  <div class="caja"><h3>Al imprimir</h3><p>Usa papel tamaño carta, una cara, en "Tamaño real" o 100%. Blanco y negro sirve. No fotocopies hojas que tengan folio.</p></div>`);
  const op = () => { $('#op').innerHTML = { folio: h`<label for="n">Cantidad de hojas (hasta 2.000 por PDF)</label><input id="n" type="number" min="1" max="2000" value="40"><small>Imprime un 5% extra. Para más estudiantes, crea varios PDF: los folios nunca se repiten.</small>`,
    curso: h`<label for="co">Colegio</label><input id="co" maxlength="70"><label for="cu">Curso</label><input id="cu" maxlength="30"><label for="li">Lista del curso</label><textarea id="li" placeholder="Un estudiante por línea. RUT opcional:&#10;Antonia Pérez Soto; 11.111.111-1&#10;Diego Rojas Vera"></textarea><small>Los nombres quedan cifrados en este dispositivo. En esta fase usa solo nombres ficticios.</small>`,
    copia: h`<div class="caja"><p>Sin folio, el control de repetidos depende del número que marque el estudiante. Sus fotocopias iguales a otra hoja se avisan, y las que no tengan número válido quedan por identificar.</p></div>` }[$('#mo').value]; };
  op(); $('#mo').onchange = op;
  al('#ge', async (_, b) => {
    const er = t => { $('#er').textContent = t; }; er(''); const e = await B.leer('ensayos', +$('#en').value), m = $('#mo').value, lote = nuevoLote(); let hs;
    if (m === 'copia') hs = [{ folio: FOTOCOPIA }];
    else if (m === 'folio') { const n = +$('#n').value; if (!(Number.isInteger(n) && n > 0 && n <= 2000)) return er('Escribe una cantidad entre 1 y 2.000.'); hs = Array.from({ length: n }, (_, i) => ({ folio: folio(lote, i + 1) })); }
    else {
      const ls = $('#li').value.split('\n').map(x => x.trim()).filter(Boolean); if (!ls.length) return er('Escribe al menos un estudiante.'); hs = []; const vistos = new Set();
      for (const [i, x] of ls.entries()) {
        const [nombre, rut] = x.split(/[;\t]/).map(z => z?.trim());
        if (rut) { const r = separarNumero(rut), malo = validarNumero(r.cuerpo, r.dv, 'rut'); if (malo) return er(`Línea ${i + 1}: ${malo.toLowerCase()}.`); if (vistos.has(r.cuerpo)) return er(`Línea ${i + 1}: ese RUT ya está en la lista.`); vistos.add(r.cuerpo); }
        hs.push({ folio: folio(lote, i + 1), nombre, rut: rut || '', curso: $('#cu').value.trim(), colegio: $('#co').value.trim() });
      }
    }
    b.disabled = true; $('#pr').hidden = false;
    try {
      const { pdfHojas } = await import('./motor/pdf-hoja.js'), pdf = await pdfHojas(e, hs, v => { const p = $('#pr'); if (p) p.value = v; });
      if (m === 'curso') await B.guardar('folios', await Promise.all(hs.map(async z => ({ folio: z.folio, ensayo: e.numero, privado: await B.cifrar({ nombre: z.nombre, curso: z.curso, colegio: z.colegio, rut: z.rut }) }))));
      await B.guardar('ensayos', { ...e, impresas: true }); bajar(pdf, `hojas-ensayo-${e.numero}-${m === 'copia' ? 'fotocopiar' : lote}.pdf`, 'application/pdf'); avisar(`PDF listo: ${pl(hs.length, 'hoja', 'hojas')}`);
    } catch (x) { er('No se pudo crear el PDF: ' + x.message); }
    if (b.isConnected) { b.disabled = false; $('#pr').hidden = true; }
  });
}

// ---------- escanear con celular
async function escanear() {
  let cam = null, n = 0, cerrado = false; calentar();
  pintar(h`<div class="visor"><div class="foto"><video playsinline muted></video><canvas></canvas><span class="cont" aria-live="off">0 hojas</span></div><div class="panel"><p class="estado" role="status" data-s="Buscando">Abriendo la cámara…</p>
  <div class="fila"><a class="boton" href="#">Terminar</a><button id="luz" hidden aria-pressed="false">Linterna</button><label class="boton" style="margin:0">Usar foto<input type="file" id="foto" accept="image/*" hidden></label><a class="boton" id="ver" hidden>Ver resultado</a></div></div></div>`);
  const S = { busca: 'Buscando', lee: 'Leyendo', bien: 'Leída', mal: 'Atención' };
  const estado = (t, s = 'busca') => { const p = $('.estado'); if (p && p.textContent !== t) { p.textContent = t; p.dataset.s = S[s]; } };
  const marco = (q, w, hh, ok) => { const c = $('.visor canvas'); if (!c) return; c.width = w; c.height = hh; if (!q) return; const x = c.getContext('2d'); x.lineWidth = w / 130; x.strokeStyle = ok ? '#ffc629' : '#fff'; if (!ok) x.setLineDash([w / 40, w / 60]); x.beginPath(); q.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.stroke(); };
  const codigo = t => { const m = /#e=([\w-]+)$/.exec(t); if (!m) return false; try { recibir(deB64(m[1])).then(a => { estado(a, 'bien'); }); return true; } catch { return false; } };
  const resultado = g => {
    if (g.tipo === 'nueva') {
      const d = R.porRevisar(g.lectura), mo = R.motivoDe(g.lectura); n++; $('.cont').textContent = pl(n, 'hoja', 'hojas'); navigator.vibrate?.(60);
      estado(`Guardada. ${d ? `${pl(d, 'respuesta queda', 'respuestas quedan')} por revisar. ` : 'Sin dudas. '}${mo ? 'Queda por identificar: ' + mo : ''} Pasa a la siguiente.`, 'bien');
    } else if (g.tipo === 'ya-leida') estado(`Esta hoja ya se había leído (${fecha(g.lectura.fecha)}). No se guardó de nuevo.`, 'mal');
    else return estado(g.tipo === 'sin-qr' ? MENSAJES.qr : `El ensayo ${g.numero} no está en este celular.`, 'mal');
    const v = $('#ver'); v.hidden = false; v.href = '#resultado/' + g.lectura.id;
  };
  salir = () => { cerrado = true; cam?.parar(); };
  al('#foto', async (_, i) => {
    const f = i.files[0]; if (!f) return; estado('Leyendo la foto…', 'lee');
    try { const c = await (await abrirArchivo(f.name, await f.arrayBuffer())).pagina(0), r = await leerImagen(pixeles(c), { exigente: true, buscarCodigo: true }); if (!r.ok) { if (!(r.codigo && codigo(r.codigo))) estado(MENSAJES[r.motivo], 'mal'); } else resultado(await R.registrar(r, { origen: 'celular', jpg: await jpgDe(r.can) })); } catch (e) { estado(e.message, 'mal'); }
    i.value = '';
  }, 'change');
  try {
    const c = await iniciarCamara($('video'), { estado, marco, resultado, codigo }); cam = c; if (cerrado) return c.parar();
    estado('Apunta a la hoja completa, con los cuatro cuadrados negros a la vista.');
    if (c.luz) { const b = $('#luz'); b.hidden = false; b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); b.textContent = v ? 'Apagar linterna' : 'Linterna'; c.linterna(v); }; }
  } catch (e) { if (!cerrado) estado(e.name === 'NotAllowedError' ? 'No hay permiso para la cámara. Actívalo en los ajustes del navegador para este sitio, o toca "Usar foto".' : 'No se pudo abrir la cámara. Toca "Usar foto" para sacar o elegir una imagen.', 'mal'); }
}

// ---------- cargar desde escáner
async function cargar() {
  const lo = (await B.todos('lotes')).sort((a, b) => b.fecha - a.fecha);
  pintar(h`${volver('')}<h1>Cargar desde escáner</h1><p>Elige un PDF de muchas páginas o varias imágenes. No importa el orden ni si hay hojas giradas o al revés.</p>
  <label class="boton fuerte" style="margin:0">Elegir archivos<input type="file" id="ar" multiple accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,application/pdf,image/*" hidden></label>
  <div class="caja"><h3>Configura el escáner así</h3><p>200 ppp, escala de grises, tamaño carta, una cara. Nunca "blanco y negro" ni "texto": borra las marcas suaves.</p></div>
  <div id="lotes">${lo.map(filaLote)}</div>`);
  const refrescar = ev => { const l = ev.detail, d = document.getElementById('l' + l.id); if (d) { const t = document.createElement('template'); t.innerHTML = filaLote(l); d.replaceWith(t.content); botones(); } };
  addEventListener('lote', refrescar); salir = () => removeEventListener('lote', refrescar);
  const botones = () => {
    $$('[data-seguir]').forEach(b => b.onclick = () => Lotes.seguirLote(b.dataset.seguir)); $$('[data-parar]').forEach(b => b.onclick = () => { Lotes.activo.parar = true; b.disabled = true; b.textContent = 'Pausando…'; });
    $$('[data-quitar]').forEach(b => b.onclick = async () => { const l = await B.leer('lotes', b.dataset.quitar); if (!confirm(l.fallas.length ? `Esta carga tiene ${pl(l.fallas.length, 'página', 'páginas')} con problemas sin resolver. ¿Quitarla igual de la lista?` : '¿Quitar esta carga de la lista? Las hojas leídas se conservan.')) return; await B.borrar('archivos', l.archivos.map(a => a.id)); await B.borrar('imagenes', l.fallas.map(f => f.id)); await B.borrar('lotes', l.id); cargar(); });
  }; botones();
  al('#ar', async (_, i) => {
    if (Lotes.activo.id) return avisar('Espera a que termine la carga actual.'); const fs = [...i.files]; if (!fs.length) return; avisar('Preparando los archivos…');
    try { const l = await Lotes.crearLote(await Promise.all(fs.map(async f => ({ nombre: f.name, bytes: await f.arrayBuffer() })))); await cargar(); Lotes.seguirLote(l.id); } catch (e) { avisar(e.name === 'QuotaExceededError' ? 'No queda espacio en este dispositivo.' : 'No se pudo preparar la carga: ' + e.message); }
  }, 'change');
}
const filaLote = l => {
  const x = l.hechas.length, vivo = Lotes.activo.id === l.id;
  return h`<section id="l${l.id}"><h2>${l.archivos.map(a => a.nombre).join(', ') || 'Carga sin archivos válidos'}</h2>
  <progress max="${l.total || 1}" value="${l.total ? x : 1}" aria-label="Avance"></progress><p><b>${num(x)} de ${pl(l.total, 'página', 'páginas')}.</b> ${l.estado === 'listo' || !l.total ? 'Terminado.' : vivo ? 'Leyendo…' : 'En pausa.'} ${l.error || ''}</p>
  <div class="cifras"><div><b>${num(l.leidas)}</b> leídas</div><div><b>${num(l.repetidas)}</b> ya leídas</div><div><b>${num(l.blancas.length)}</b> en blanco</div><div><b>${num(l.fallas.length)}</b> con problemas</div></div>
  ${l.blancas.length > 0 && h`<p class="nota">En blanco: páginas ${l.blancas.map(b => b.pagina).sort((a, b) => a - b).join(', ')}.</p>`}
  ${l.fallas.length > 0 && h`<div class="ancha"><table class="tabla"><tr><th>Página</th><th>Qué pasó</th><th></th></tr>${[...l.fallas].sort((a, b) => a.pagina - b.pagina).slice(0, 60).map(f => h`<tr><td>${f.pagina}${l.archivos.length > 1 && h`<br><small>${f.archivo}</small>`}</td><td>${f.texto}</td><td><a href="#falla/${l.id}/${f.id}">Ver página</a></td></tr>`)}</table></div>`}
  <div class="fila">${vivo ? h`<button data-parar="${l.id}">Pausar</button>` : l.estado !== 'listo' && l.total > 0 ? h`<button class="fuerte" data-seguir="${l.id}">Continuar</button>` : h`<a class="boton" href="#resultados">Ver resultados</a>`}${!vivo && h`<button class="enlace" data-quitar="${l.id}">Quitar de la lista</button>`}</div></section>`;
};
async function falla(lid, fid) {
  const l = await B.leer('lotes', lid), f = l?.fallas.find(x => x.id === fid); if (!f) return ir('cargar');
  const im = await B.leer('imagenes', fid), es = await B.todos('ensayos');
  pintar(h`${volver('cargar', 'Cargas')}<h1>Página ${f.pagina}</h1><p>${f.archivo}</p><div class="caja mal"><p>${f.texto}</p></div>
  ${f.motivo === 'qr' && h`<form id="fo"><label for="e">Ensayo</label><select id="e">${es.map(e => h`<option value="${e.numero}">${e.numero}. ${e.nombre}</option>`)}</select><label for="fl">Folio impreso en la hoja</label><input id="fl" autocapitalize="characters" autocomplete="off" placeholder="K7QM-00012-R"><p class="error" id="er" role="alert"></p><button class="fuerte">Recuperar hoja</button></form>`}
  ${f.motivo === 'ensayo' && h`<button class="fuerte" id="re">Volver a intentar</button><p class="error" id="er" role="alert"></p>`}
  ${!f.medidas && h`<p>Vuelve a escanear esta hoja y cárgala en un archivo nuevo. Si no es una hoja de respuestas, puedes quitarla.</p>`}
  <p>${im ? h`<img class="rec" style="max-width:640px" alt="Imagen de la página ${f.pagina}" src="${url(await B.descifrarBytes(im.privado))}">` : ''}</p><button class="enlace" id="qu">Quitar de la lista de problemas</button>`);
  const fin = r => { if (r) $('#er').textContent = r; else { avisar('Hoja recuperada'); ir('cargar'); } };
  $('#fo')?.addEventListener('submit', async ev => { ev.preventDefault(); const v = $('#fl').value.trim().toUpperCase(); if (!folioValido(v) || v === FOTOCOPIA) return fin('Ese folio no es válido. Revisa letra por letra: el último símbolo detecta errores de tipeo.'); fin(await Lotes.rescatar(lid, fid, { ensayo: +$('#e').value, folio: v, version: 1 })); });
  al('#re', async () => fin(await Lotes.rescatar(lid, fid)));
  al('#qu', async () => { if (!confirm('¿Quitar esta página? Se borra su imagen y no quedará en ningún resultado.')) return; const z = await B.leer('lotes', lid); z.fallas = z.fallas.filter(x => x.id !== fid); await B.guardar('lotes', z); await B.borrar('imagenes', fid); ir('cargar'); });
}

// ---------- pendientes
async function pendientes() {
  const ls = (await B.todos('lecturas')).sort((a, b) => a.fecha - b.fecha), d = ls.filter(l => R.porRevisar(l)), p = ls.filter(l => R.motivoDe(l)), lo = (await B.todos('lotes')).filter(l => l.fallas.length);
  const T = 40, li = async (x, f) => h`<ul class="lista">${await Promise.all(x.slice(0, T).map(f))}</ul>${x.length > T && h`<p class="nota">Se muestran las primeras ${T} de ${num(x.length)}.</p>`}`;
  pintar(h`${volver('')}<h1>Pendientes</h1>${!d.length && !p.length && !lo.length && h`<p>No hay nada pendiente. Todas las hojas leídas están completas.</p>`}
  <div class="dos">${d.length > 0 && h`<section><h2>${pl(d.length, 'hoja con dudas', 'hojas con dudas')}</h2><a class="boton fuerte" href="#revisar/${d[0].id}">Revisar una tras otra</a>${await li(d, async l => h`<li><a class="tapa" href="#revisar/${l.id}"><b>${(await idDe(l)).texto}</b><br>Ensayo ${l.ensayo}. ${pl(R.porRevisar(l), 'respuesta por revisar', 'respuestas por revisar')}</a></li>`)}</section>`}
  ${p.length > 0 && h`<section><h2>${pl(p.length, 'hoja por identificar', 'hojas por identificar')}</h2>${await li(p, async l => h`<li><a class="tapa" href="#identificar/${l.id}"><b>${copiaDe(l)}</b><br>Ensayo ${l.ensayo}. ${R.motivoDe(l)}</a></li>`)}</section>`}</div>
  ${lo.length > 0 && h`<section><h2>Páginas de escáner con problemas</h2><p>${pl(lo.reduce((n, l) => n + l.fallas.length, 0), 'página', 'páginas')} sin leer.</p><a class="boton" href="#cargar">Ver páginas</a></section>`}`);
}
async function recorte(id, z, ancho = 1050) {         // recorte de la hoja guardada, en mm
  const im = await B.leer('imagenes', id); if (!im) return null;
  const m = await createImageBitmap(new Blob([await B.descifrarBytes(im.privado)])), k = m.width / H.ANCHO, c = lienzo(Math.round(z.w * k * 2.2), Math.round(z.h * k * 2.2));
  c.getContext('2d').drawImage(m, z.x * k, z.y * k, z.w * k, z.h * k, 0, 0, c.width, c.height); m.close(); return url(await new Promise(r => c.toBlob(r, 'image/jpeg', .9)));
}
async function revisar(id, q0) {
  const l = await B.leer('lecturas', id); if (!l) return ir('pendientes'); const e = await B.leer('ensayos', l.ensayo);
  const q = q0 != null ? +q0 : l.respuestas.findIndex(r => (r.estado === 'dudosa' || r.estado === 'doble') && !r.rev), fo = q0 == null && l.forma.estado !== 'marcada';
  if (q < 0 && !fo) { const s = (await B.todos('lecturas')).sort((a, b) => a.fecha - b.fecha).find(x => R.porRevisar(x)); return s ? ir('revisar/' + s.id) : (avisar('No quedan respuestas por revisar'), ir('pendientes')); }
  const quien = (await idDe(l)).texto;
  if (fo) {
    pintar(h`${volver('pendientes', 'Pendientes')}<h1>Forma de la prueba</h1><p>${quien}, ensayo ${l.ensayo}. ¿Qué forma marcó?</p><img class="rec" alt="Recorte de la forma" src="${await recorte(id, H.RECORTE_FORMA)}"><div class="ops">${[...Array(e.formas).keys()].map(i => h`<button data-f="${i + 1}">${i + 1}</button>`)}</div><p class="nota">Si no marcó ninguna, revisa la hoja en papel antes de elegir.</p>`);
    return al('[data-f]', async (_, b) => { await R.corregirForma(id, b.dataset.f); revisar(id); });
  }
  const r = l.respuestas[q], o = l.original.respuestas[q], quedan = R.porRevisar(l);
  pintar(h`${volver(q0 != null ? 'resultado/' + id : 'pendientes', q0 != null ? 'Resultado' : 'Pendientes')}<h1>Pregunta ${q + 1}</h1><p>${quien}, ensayo ${l.ensayo}. ${q0 == null && `${quedan === 1 ? 'Queda 1' : 'Quedan ' + quedan} en esta hoja.`}</p>
  <img class="rec" alt="Recorte de la pregunta ${q + 1}" src="${await recorte(id, H.recortePregunta(q))}">
  <p><b>${o.estado === 'doble' ? `La app vio marcadas ${o.valor.split('').join(' y ')}.` : o.estado === 'dudosa' ? 'La app no está segura.' : o.estado === 'omitida' ? 'La app la vio en blanco.' : `La app leyó ${o.valor}.`}</b> ¿Qué respondió el estudiante?</p>
  <div class="ops">${H.LETRAS.slice(0, e.alternativas).map(a => h`<button data-v="${a}">${a}</button>`)}<button class="larga" data-v="omitida">En blanco</button><button class="larga" data-v="doble">Doble marca</button></div>`);
  al('[data-v]', async (_, b) => { const v = b.dataset.v; await R.corregirRespuesta(id, q, v === 'omitida' ? { estado: 'omitida', valor: null } : v === 'doble' ? { estado: 'doble', valor: r.estado === 'doble' ? r.valor : o.valor?.length > 1 ? o.valor : 'doble' } : { estado: 'marcada', valor: v }); q0 != null ? ir('resultado/' + id) : revisar(id); });
}
async function identificarH(id) {
  const l = await B.leer('lecturas', id); if (!l) return ir('pendientes'); const p = await idDe(l), g = l.repetida ? (await B.por('lecturas', 'huella', l.huella)).filter(x => x.id !== id) : [];
  pintar(h`${volver('pendientes', 'Pendientes')}<h1>Por identificar</h1><p>${copiaDe(l)}, ensayo ${l.ensayo}. ${l.pagina && `Página ${l.pagina} de ${l.archivo}.`}</p><div class="caja mal"><p>${R.motivoDe(l) || 'Esta hoja ya está identificada.'}</p></div>
  <div class="dos"><div><img class="rec" alt="Nombre, colegio y curso escritos en la hoja" src="${await recorte(id, H.RECORTE_NOMBRE)}"><p></p><img class="rec" style="max-width:380px" alt="Número marcado en la hoja" src="${await recorte(id, H.RECORTE_RUT)}"></div>
  <form id="f"><label for="t">Tipo de número</label><select id="t"><option value="rut">RUT</option><option value="inscripcion" ${p.original?.tipo === 'inscripcion' && 'selected'}>Número de inscripción</option></select><label for="n">Número confirmado</label><input id="n" autocomplete="off" inputmode="text" placeholder="12.345.678-5"><small>Escríbelo solo si lo confirmaste en la hoja o con el estudiante. No se propone ninguno por parecido.</small><p class="error" id="er" role="alert"></p><button class="fuerte">Guardar número</button>
  ${g.length > 0 && h`<h2>La otra hoja</h2><ul class="lista">${g.map(x => h`<li><a class="tapa" href="#identificar/${x.id}"><b>${copiaDe(x)}</b><br>Leída el ${fecha(x.fecha)}</a></li>`)}</ul>`}
  <h2>Quitar</h2><p>Solo si es la misma hoja leída dos veces o una hoja anulada.</p><button type="button" class="peligro" id="del">Borrar esta lectura</button></form></div>`);
  $('#f').onsubmit = async ev => { ev.preventDefault(); const m = await R.corregirNumero(id, $('#n').value, $('#t').value); if (m) $('#er').textContent = m + '.'; else { const x = await B.leer('lecturas', id); avisar(R.motivoDe(x) ? 'Guardado, pero otra hoja tiene el mismo número' : 'Hoja identificada'); R.motivoDe(x) ? identificarH(id) : ir('pendientes'); } };
  al('#del', async () => { if (!confirm('¿Borrar esta lectura y su imagen? No se puede deshacer.')) return; await R.borrarLecturas([l]); ir('pendientes'); });
}

// ---------- resultados
async function resultados(id, pag = 0) {
  const es = (await B.todos('ensayos')).sort((a, b) => b.creado - a.creado), e = es.find(x => x.numero === +id) || es.find(x => !x.prueba) || es[0]; pag = +pag;
  if (!e) return pintar(h`${volver('')}<h1>Resultados</h1><p>Aún no hay ensayos.</p><a class="boton fuerte" href="#ensayo/nuevo">Crear ensayo</a>`);
  const ls = (await B.por('lecturas', 'ensayo', e.numero)).sort((a, b) => b.fecha - a.fecha), P = 50;
  pintar(h`${volver('')}<h1>Resultados</h1><label for="s">Ensayo</label><select id="s">${es.map(x => h`<option value="${x.numero}" ${x === e && 'selected'}>${x.numero}. ${x.nombre}</option>`)}</select>${await cifras(e)}
  ${!Object.keys(e.pautas).length && h`<div class="caja mal"><p>Falta la pauta de este ensayo. <a href="#ensayo/${e.numero}">Agregar pauta</a></p></div>`}
  ${!ls.length ? h`<p>Todavía no hay hojas leídas de este ensayo.</p>` : h`<div class="ancha"><table class="tabla"><tr><th>Estudiante</th><th>Correctas</th><th>Logro</th><th>Estado</th></tr>${await Promise.all(ls.slice(pag * P, pag * P + P).map(async l => { const c = R.corregirHoja(e, l), m = R.motivoDe(l); return h`<tr><td><a href="#resultado/${l.id}">${(await idDe(l)).texto}</a><br><small>${copiaDe(l)}</small></td><td>${c.correctas} de ${c.validas}</td><td>${c.logro == null ? '—' : Math.round(c.logro) + '%'}${!c.listo && ' provisorio'}</td><td>${[m && 'Por identificar', R.porRevisar(l) && `${R.porRevisar(l)} por revisar`].filter(Boolean).join(', ') || 'Completa'}</td></tr>`; }))}</table></div>`}
  ${ls.length > P && h`<div class="fila">${pag > 0 && h`<a class="boton" href="#resultados/${e.numero}/${pag - 1}">Anteriores</a>`}<span>${pag * P + 1} a ${Math.min(ls.length, pag * P + P)} de ${num(ls.length)}</span>${(pag + 1) * P < ls.length && h`<a class="boton" href="#resultados/${e.numero}/${pag + 1}">Siguientes</a>`}</div>`}
  <p class="nota">Los informes en PDF y Excel llegan en la Fase 4.</p>`);
  $('#s').onchange = x => ir('resultados/' + x.target.value);
}
async function resultado(id) {
  const l = await B.leer('lecturas', id); if (!l) return ir('resultados'); const e = await B.leer('ensayos', l.ensayo), c = R.corregirHoja(e, l), p = await idDe(l), m = R.motivoDe(l), nr = R.porRevisar(l);
  const frase = f => f.estado === 'excluida' ? 'Excluida, no cuenta' : f.estado === 'sin pauta' ? `Contestó ${f.dio || 'en blanco'}, falta la pauta` : f.crudo === 'dudosa' ? `No se distingue bien, correcta ${f.correcta}` : f.crudo === 'omitida' ? `En blanco, correcta ${f.correcta}` : f.crudo === 'doble' ? `Marcó ${f.dio === 'doble' ? 'más de una' : f.dio.split('').join(' y ')}, correcta ${f.correcta}` : `Contestó ${f.dio}, correcta ${f.correcta}`;
  const clase = s => s === 'correcta' ? 'correcta' : s === 'por revisar' ? 'revisar' : s.startsWith('incorrecta') ? 'mala' : '', sig = s => s === 'correcta' ? '✓ ' : s.startsWith('incorrecta') ? '✕ ' : '';
  const im = await B.leer('imagenes', id);
  pintar(h`${volver('resultados/' + e.numero, 'Resultados')}<h1>${p.texto}</h1><p>Ensayo ${e.numero}, ${e.nombre}. ${copiaDe(l)}.${p.nombre && ` ${[p.nombre.curso, p.nombre.colegio].filter(Boolean).join(', ')}.`}${e.formas > 1 && l.forma.valor && ` Forma ${l.forma.valor}.`}</p>
  ${m && h`<div class="caja mal"><p><b>Por identificar.</b> ${m} <a href="#identificar/${id}">Identificar</a></p></div>`}${nr > 0 && h`<div class="caja"><p><b>Resultado provisorio.</b> ${pl(nr, 'dato queda', 'datos quedan')} por revisar.</p><a class="boton fuerte" href="#revisar/${id}">Revisar ahora</a></div>`}
  <div class="tot"><div class="gran"><b>${c.logro == null ? '—' : c.logro.toLocaleString('es-CL', { maximumFractionDigits: 1 }) + '%'}</b>de logro</div><div><b>${c.correctas}</b>correctas</div><div><b>${c.incorrectas}</b>incorrectas</div><div><b>${c.omitidas}</b>omitidas</div>${c.revisar > 0 && h`<div><b>${c.revisar}</b>por revisar</div>`}${c.puntaje != null && h`<div><b>${c.puntaje}</b>puntaje PAES</div>`}</div>
  ${c.puntaje != null && (e.excluidas || []).length > 0 && h`<p class="nota">Hay preguntas excluidas: confirma que la tabla de puntaje corresponda a ${c.validas} preguntas.</p>`}
  <ol class="uno">${c.filas.map(f => h`<li><span class="n">${f.q}</span><span class="bur" aria-hidden="true">${H.LETRAS.slice(0, e.alternativas).map(a => h`<i class="${(f.crudo === 'marcada' || f.crudo === 'doble') && f.dio?.includes(a) && 'dio'} ${f.correcta === a && f.estado !== 'excluida' && 'era'}">${a}</i>`)}</span><span class="est ${clase(f.estado)}">${sig(f.estado)}${f.estado[0].toUpperCase() + f.estado.slice(1)}</span><span class="t">${frase(f)}. <a href="#revisar/${id}/${f.q - 1}" aria-label="Corregir pregunta ${f.q}">Corregir</a></span></li>`)}</ol>
  <p class="nota">Círculo relleno: lo que marcó. Círculo con borde verde doble: la correcta.</p>
  ${l.correcciones.length > 0 && h`<h2>Correcciones a mano</h2><ul class="lista">${l.correcciones.map(x => h`<li>${x.que}: ${x.antes} pasó a ${x.despues}. <small>${fecha(x.fecha)}</small></li>`)}</ul><p class="nota">La lectura original se conserva.</p>`}
  ${im && h`<h2>Hoja leída</h2><img class="rec" style="max-width:720px" alt="Imagen de la hoja leída" src="${url(await B.descifrarBytes(im.privado))}">`}
  <p class="nota">Este resultado no está publicado. Desde la Fase 2, solo se podrá publicar si el estudiante está inscrito.</p>`);
}

// ---------- prueba con hojas marcadas a mano
async function medir(origen) {
  const ls = (await B.por('lecturas', 'ensayo', PRUEBA.numero)).filter(l => l.origen === origen), t = { hojas: ls.length, n: 0, bien: 0, duda: 0, mal: 0, rBien: 0, rDuda: 0, rMal: 0, errores: [] };
  for (const l of ls) {
    const v = patron(l.folio, PRUEBA), o = (await B.descifrar(l.privado)).original;
    l.original.respuestas.forEach((r, i) => { const w = v.respuestas[i]; t.n++; if (r.estado === 'dudosa') t.duda++; else if (r.estado === w.estado && r.valor === w.valor) t.bien++; else { t.mal++; t.errores.push({ id: l.id, q: i, folio: l.folio, era: w.valor || 'en blanco', leyo: r.valor || 'en blanco' }); } });
    const malo = o.problema || validarNumero(o.cuerpo, o.dv, o.tipo); if (malo) t.rDuda++; else if (o.cuerpo === v.cuerpo && o.dv === v.dv) t.rBien++; else { t.rMal++; t.errores.push({ id: l.id, folio: l.folio, era: 'otro RUT', leyo: 'un RUT válido distinto' }); }
  } return t;
}
async function prueba() {
  if (!await B.leer('ensayos', PRUEBA.numero)) await B.guardar('ensayos', { ...PRUEBA, creado: 1 });
  const c = await medir('celular'), s = await medir('escaner'), pc = (a, b) => b ? (100 * a / b).toLocaleString('es-CL', { maximumFractionDigits: 2 }) + '%' : '—';
  const f = (t, k) => h`<tr><th>${t}</th><td>${k(c)}</td><td>${k(s)}</td></tr>`, er = [...c.errores, ...s.errores];
  pintar(h`${volver('')}<h1>Prueba con 100 hojas</h1><p>Sirve para saber cuánto acierta la lectura con lápiz y papel reales. Cada hoja trae respuestas conocidas, así la app compara sola lo que leyó con lo que se marcó.</p>
  <div class="dos"><section><h2>Cómo hacerla</h2><ol><li>Descarga e imprime las 100 hojas y el cuaderno de llenado, al 100% y en carta.</li><li>Reparte las hojas entre 5 a 10 personas con lápices distintos. Son 40 preguntas: calcula unos 5 minutos por hoja, cerca de 8 horas de trabajo en total.</li><li>Cada persona copia en su hoja el RUT ficticio y las respuestas del cuadro con el mismo folio. Que marquen como lo harían en una prueba, sin esmerarse de más.</li><li>Revisa las hojas contra el cuaderno. Un error al copiar se contaría como error de la app.</li><li>Escanéalas con el iPhone y con el Android, en sala, con luz normal. En cada celular abre esta pantalla una vez antes de empezar.</li><li>Pásalas por el escáner a 200 ppp en grises y cárgalas en el computador. Mezcla el orden y pon algunas al revés.</li><li>Vuelve aquí en cada equipo y mira la tabla. Luego toca cada error y compara con el papel.</li></ol>
  <div class="fila"><button class="fuerte" id="ho">Descargar 100 hojas</button><button id="cu">Descargar cuaderno</button></div><p class="nota">Para una prueba corta, imprime solo las primeras 10 hojas y las primeras 3 páginas del cuaderno.</p></section>
  <section><h2>Resultado en este equipo</h2><table class="tabla"><tr><th></th><th>Celular</th><th>Escáner</th></tr>${f('Hojas leídas', t => t.hojas)}${f('Respuestas bien leídas', t => `${pc(t.bien, t.n)} (${num(t.bien)} de ${num(t.n)})`)}${f('Enviadas a revisión', t => `${pc(t.duda, t.n)} (${num(t.duda)})`)}${f('Errores sin aviso', t => num(t.mal))}${f('RUT bien leídos', t => `${pc(t.rBien, t.hojas)} (${t.rBien})`)}${f('RUT enviados a revisión', t => t.rDuda)}${f('RUT errados sin aviso', t => t.rMal)}${f('¿Cumple la meta?', t => !t.hojas ? 'Sin datos' : t.bien / t.n >= .995 && !t.mal && !t.rMal ? '✓ Sí' : '✕ No')}</table><p class="nota">Meta: 99,5% de respuestas bien leídas y cero errores sin aviso. Se mide la lectura original, antes de cualquier corrección.</p>
  ${er.length > 0 && h`<h2>Errores sin aviso</h2><ul class="lista">${er.slice(0, 80).map(x => h`<li><a class="tapa" href="#${x.q != null ? `revisar/${x.id}/${x.q}` : `resultado/${x.id}`}"><b>Folio ${x.folio}${x.q != null && `, pregunta ${x.q + 1}`}</b><br>Debía ser ${x.era}, se leyó ${x.leyo}</a></li>`)}</ul>`}
  ${c.hojas + s.hojas > 0 && h`<button class="peligro" id="lim">Borrar lecturas de la prueba</button>`}</section></div>`);
  const hs = Array.from({ length: 100 }, (_, i) => ({ folio: folio('PRUE', i + 1) }));
  al('#ho', async (_, b) => { b.disabled = true; const { pdfHojas } = await import('./motor/pdf-hoja.js'); bajar(await pdfHojas(PRUEBA, hs), 'prueba-100-hojas.pdf', 'application/pdf'); b.disabled = false; });
  al('#cu', async (_, b) => { b.disabled = true; const { pdfCuaderno } = await import('./motor/pdf-hoja.js'); bajar(await pdfCuaderno(PRUEBA, hs, x => patron(x, PRUEBA)), 'prueba-cuaderno-de-llenado.pdf', 'application/pdf'); b.disabled = false; });
  al('#lim', async () => { if (!confirm('¿Borrar todas las lecturas de la prueba en este equipo?')) return; await R.borrarLecturas(await B.por('lecturas', 'ensayo', PRUEBA.numero)); prueba(); });
}
function ayuda() {
  pintar(h`${volver('')}<h1>Ayuda y privacidad</h1><h2>Instalar en el celular</h2><p><b>iPhone:</b> abre esta página en Safari, toca Compartir y luego Agregar a inicio. <b>Android:</b> ábrela en Chrome, toca el menú y luego Instalar app.</p><p>En iPhone, la app instalada y Safari guardan sus datos por separado. Elige una y úsala siempre.</p>
  <h2>Dónde están los datos</h2><p>Todo queda en este dispositivo: nada se envía a internet. Los números, nombres e imágenes se guardan cifrados, pero quien use este equipo desbloqueado puede abrir la app y verlos. En la Fase 3 se agrega el inicio de sesión.</p><p>Si borras los datos del navegador, se pierden las lecturas. Aún no hay respaldo en línea.</p>
  <h2>Borrar</h2><p>Para borrar un ensayo con sus fotos, entra a Ensayos y toca Borrar ensayo y sus datos. Para dejar la app vacía:</p><button class="peligro" id="todo">Borrar todo de este dispositivo</button>
  <h2>Licencias</h2><p class="nota">Usa zxing-wasm, pdf-lib, qrcode-generator y utif2 (MIT), pako (MIT y Zlib), pdf.js (Apache 2.0) y la letra Atkinson Hyperlegible Next (OFL 1.1). Los textos completos están en la carpeta licencias.</p>`);
  al('#todo', async () => { if (!confirm('¿Borrar todos los ensayos, lecturas y fotos de este dispositivo? No se puede deshacer.')) return; for (const t of ['lecturas', 'imagenes', 'archivos', 'folios', 'lotes', 'ensayos']) { const x = await B.todos(t); await B.borrar(t, x.map(v => v.id ?? v.numero ?? v.folio)); } avisar('Todo borrado'); ir(''); });
}

// ---------- navegación
const rutas = { '': inicio, ensayos, ensayo, pasar, hojas, escanear, cargar, falla, pendientes, revisar, identificar: identificarH, resultados, resultado, prueba, ayuda };
async function navegar() {
  salir?.(); salir = null; urls.forEach(u => setTimeout(() => URL.revokeObjectURL(u), 4000)); urls = [];
  const m = /^#e=([\w-]+)$/.exec(location.hash);
  if (m) { history.replaceState(null, '', location.pathname); try { avisar(await recibir(deB64(m[1]))); } catch { avisar('El código del ensayo no es válido.'); } return ensayos(); }
  const [r, ...a] = location.hash.slice(1).split('/');
  try { await (rutas[r] || inicio)(...a); } catch (e) { console.error(e); pintar(h`${volver('')}<h1>Algo falló</h1><p>${e.message}</p><button id="rc">Volver a cargar</button>`); al('#rc', () => location.reload()); }
}
addEventListener('beforeunload', e => { if (Lotes.activo.id) e.preventDefault(); });
try {
  await B.abrir(); await navegar(); addEventListener('hashchange', navegar);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
} catch (e) { pintar(h`<h1>No se pudo abrir</h1><p>El navegador no permite guardar datos. Si estás en modo incógnito, usa una ventana normal.</p><small>${e.message}</small>`); }
