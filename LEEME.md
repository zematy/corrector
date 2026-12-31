# Corrector, Fase 1

App web instalable que corrige pruebas de alternativas con la cámara del celular o un escáner. Funciona sin internet y guarda todo en el dispositivo.

## Publicarla en GitHub Pages

1. En GitHub Desktop: File, New repository. Nombre: `corrector`. Create repository.
2. Toca "Show in Explorer" (o "Show in Finder") y copia ahí **el contenido** de esta carpeta. `index.html` debe quedar en la raíz del repositorio, no dentro de otra carpeta.
3. En GitHub Desktop escribe "Fase 1", toca Commit to main y luego Publish repository. Desmarca "Keep this code private": con la cuenta gratis, Pages necesita un repositorio público.
4. En github.com abre el repositorio: Settings, Pages. En Source elige "Deploy from a branch", en Branch elige `main` y `/ (root)`. Save.
5. Espera un par de minutos. La dirección será `https://TU-USUARIO.github.io/corrector/`.

El repositorio es público: **nunca subas** hojas escaneadas, listas de estudiantes, archivos `ensayo-*.json` ni pautas reales.

Para actualizar, reemplaza los archivos, haz Commit y Push. En el celular cierra y abre la app dos veces.

## Carpetas

- `js/motor`: diseño de la hoja, generador de PDF y motor de lectura. No depende de las pantallas.
- `js`: pantallas, cámara, carga por lotes, reglas y guardado.
- `pruebas`: simulador y medición (para desarrolladores). `simular.py` marca y "escanea" hojas, `medir.mjs` las compara con el valor conocido.
- `vendor` y `licencias`: librerías y sus licencias.
- `ejemplos`: 20 hojas simuladas con datos ficticios.
