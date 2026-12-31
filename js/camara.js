// Escaneo con el celular: busca la hoja, exige dos capturas que coincidan y guarda sola.
import { leerImagen, lienzo, pixeles, jpgDe } from './lector.js';
import { registrar } from './registro.js';
import { clasificar, acordar, MENSAJES } from './motor/lectura.js';
import * as B from './base.js';

export async function iniciarCamara(video, { estado, marco, resultado, codigo }) {
  let vivo = true, flujo = null, previa = null, ultima = null, intentos = 0, vuelta = 0, desde = 0;
  const parar = () => { vivo = false; flujo?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('sin-camara');
  flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, resizeMode: { ideal: 'none' } } });
  if (!vivo) return { parar };
  video.srcObject = flujo; await video.play();
  const pista = flujo.getVideoTracks()[0], luz = !!pista.getCapabilities?.().torch;
  pista.applyConstraints?.({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  const c = lienzo(1, 1), dudas = r => r.respuestas.filter(x => x.estado === 'dudosa').length;
  (async () => {
    while (vivo) {
      await new Promise(r => setTimeout(r, 60)); if (!video.videoWidth || document.hidden) continue;
      if (c.width !== video.videoWidth || c.height !== video.videoHeight) { c.width = video.videoWidth; c.height = video.videoHeight; }
      c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
      let r; try { r = await leerImagen(pixeles(c), { exigente: true, buscarCodigo: ++vuelta % 4 === 0 }); } catch (e) { estado('El lector tuvo un problema: ' + e.message, 'mal'); await new Promise(x => setTimeout(x, 800)); continue; }
      if (!vivo) break; marco(r.esquinas, c.width, c.height, r.ok);
      if (!r.ok) {
        if (r.codigo && codigo(r.codigo)) continue;
        previa = null; intentos = 0;
        if (Date.now() - desde > 1800) estado(r.motivo === 'marcas' || r.motivo === 'blanco' ? (r.vistos >= 3 ? MENSAJES.marcas : 'Apunta a la hoja completa, con los cuatro cuadrados negros a la vista.') : MENSAJES[r.motivo], r.motivo === 'marcas' || r.motivo === 'blanco' ? 'busca' : 'mal');
        continue;
      }
      const e = await B.leer('ensayos', r.qr.ensayo);
      if (!e) { estado(`El ensayo ${r.qr.ensayo} no está en este celular. Ábrelo en el computador, toca "Pasar a otro equipo" y apunta a ese código.`, 'mal'); continue; }
      const k = r.qr.ensayo + r.qr.folio, l = clasificar(r.medidas, e);
      if (!previa || previa.k !== k) { previa = { k, l, r }; intentos = 0; if (ultima?.k !== k) estado('Hoja encontrada. Mantén el celular quieto.', 'lee'); continue; }
      const a = acordar(previa.l, l);
      if (++intentos < 3 && (dudas(a) > Math.min(dudas(previa.l), dudas(l)) + 1 || (a.numero.problema && !previa.l.numero.problema))) { previa = { k, l, r }; continue; }
      const firma = JSON.stringify([l.numero.cuerpo, l.respuestas.map(x => x.valor)]), misma = ultima?.k === k && (r.qr.folio !== 'COPIA' || parecidas(ultima.firma, firma));
      previa = null; intentos = 0;
      if (misma) { if (Date.now() - desde > 1800) estado('Listo. Pasa a la hoja siguiente.', 'bien'); continue; }
      const g = await registrar(r, { origen: 'celular', c: a, jpg: await jpgDe(r.can) });
      ultima = { k, firma }; desde = Date.now(); if (vivo) resultado(g);
    }
  })();
  return { parar, luz, linterna: v => pista.applyConstraints({ advanced: [{ torch: v }] }) };
}
function parecidas(a, b) { const [n, x] = JSON.parse(a), [m, y] = JSON.parse(b); return n === m && x.filter((v, i) => v !== y[i]).length <= 3; }
