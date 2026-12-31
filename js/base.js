// Guardado en el dispositivo (IndexedDB). Lo personal (número, nombres e imágenes) va cifrado.
let bd, llaves;
const pedir = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function abrir() {
  const r = indexedDB.open('corrector', 1);
  r.onupgradeneeded = () => {
    const d = r.result, l = d.createObjectStore('lecturas', { keyPath: 'id' });
    l.createIndex('ensayo', 'ensayo'); l.createIndex('clave', 'clave'); l.createIndex('huella', 'huella');
    d.createObjectStore('ensayos', { keyPath: 'numero' }); d.createObjectStore('imagenes', { keyPath: 'id' }); d.createObjectStore('archivos', { keyPath: 'id' });
    d.createObjectStore('folios', { keyPath: 'folio' }).createIndex('ensayo', 'ensayo');
    d.createObjectStore('lotes', { keyPath: 'id' }); d.createObjectStore('ajustes', { keyPath: 'id' });
  };
  bd = await pedir(r); llaves = await leer('ajustes', 'llaves');
  if (!llaves) {
    llaves = { id: 'llaves', aes: await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), mac: await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']) };
    await guardar('ajustes', llaves);
  }
  navigator.storage?.persist?.();
}
const st = (t, m) => bd.transaction(t, m).objectStore(t);
export const leer = (t, k) => pedir(st(t).get(k));
export const todos = t => pedir(st(t).getAll());
export const por = (t, i, v) => pedir(st(t).index(i).getAll(v));
export function guardar(t, v) { return new Promise((ok, no) => { const x = bd.transaction(t, 'readwrite'); for (const z of [].concat(v)) x.objectStore(t).put(z); x.oncomplete = () => ok(); x.onabort = x.onerror = () => no(x.error); }); }
export function borrar(t, ks) { return new Promise((ok, no) => { const x = bd.transaction(t, 'readwrite'); for (const k of [].concat(ks)) x.objectStore(t).delete(k); x.oncomplete = () => ok(); x.onabort = x.onerror = () => no(x.error); }); }
export async function cifrar(v) { const iv = crypto.getRandomValues(new Uint8Array(12)), b = v instanceof ArrayBuffer ? v : new TextEncoder().encode(JSON.stringify(v)); return { iv, b: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, llaves.aes, b) }; }
const abrirB = c => crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv }, llaves.aes, c.b);
export const descifrar = async c => JSON.parse(new TextDecoder().decode(await abrirB(c)));
export const descifrarBytes = abrirB;
export async function huella(ensayo, n) { const s = await crypto.subtle.sign('HMAC', llaves.mac, new TextEncoder().encode(`${ensayo}|${n}`)); return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join(''); }
