// Geometría única de la hoja (milímetros, origen arriba a la izquierda).
// La usan el generador de PDF, el motor de lectura y las pruebas: si algo se mueve aquí, se mueve en todos.
export const VERSION = 1;
export const ANCHO = 215.9, ALTO = 279.4;           // carta
export const MARCA = 7;                              // lado de las marcas de las esquinas
export const ESQUINAS = [[13, 13], [202.9, 13], [202.9, 266.4], [13, 266.4]]; // SI, SD, ID, II
export const HUECO = 3;                              // la marca superior izquierda lleva un hueco blanco: indica qué lado va arriba
export const GUIA = 2.4;                             // lado de las guías pequeñas
export const GUIAS = [];
for (const y of [57, 88, 118]) for (const x of [16, 79, 198]) GUIAS.push([x, y]);
for (const y of [128.9, 159.9, 190.9, 221.9, 252.9]) for (const x of [18, 62, 106, 150, 194.5]) GUIAS.push([x, y]);
export const QR = { x: 171, y: 10, lado: 22 };
export const RADIO = 2.1;                            // radio de cada burbuja
export const LETRAS = ['A', 'B', 'C', 'D', 'E'];
export const DIGITOS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'K'];

export const colRut = c => (c < 8 ? 24 + c * 5.9 : 73);
export const filaRut = d => 60 + d * 5.4;
export const burbujaRut = (c, d) => [colRut(c), filaRut(d)];       // c 0-7 cuerpo, 8 dígito verificador
export const TIPO_INSCRIPCION = [88, 66];                            // burbuja "uso número de inscripción"
export const burbujaForma = f => [122 + f * 9, 78];                  // f 0-3
export function burbujaPregunta(q, a) {                              // q 0-79, a 0-4
  const col = Math.floor(q / 20), fila = q % 20;
  return [20 + col * 44 + 12 + a * 6.2, 132 + fila * 6.2];
}
export function recortePregunta(q) {
  const [x, y] = burbujaPregunta(q, 0);
  return { x: x - 11, y: y - 3.6, w: 41, h: 7.2 };
}
export const RECORTE_RUT = { x: 17.5, y: 38, w: 64, h: 80.5 };
export const RECORTE_NOMBRE = { x: 84, y: 36, w: 113, h: 26 };
export const RECORTE_FORMA = { x: 84, y: 73, w: 80, h: 10 };
