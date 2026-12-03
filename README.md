# Faradacity

Proyecto independiente que explora una experiencia web de edición de audio con identidad propia.

## Estado actual
- Landing page responsive con identidad oscura y violeta.
- Página de entrada del estudio en `/studio/`.
- El editor y el motor de audio todavía no están integrados.
- La interfaz de la landing es conceptual; no representa funciones de edición operativas.

## Estructura
- `index.html`: landing principal.
- `styles.css`: sistema visual y estilos responsive.
- `script.js`: partículas de fondo y detalles de interfaz.
- `studio/index.html`: página provisional del estudio.

## Publicación
GitHub Pages debe apuntar a la rama `main` y a la carpeta `/ (root)`.

## Hoja de ruta
La meta técnica es adaptar e integrar el motor de audio de Audacity para ejecutarlo en navegador mediante WebAssembly/Emscripten. Esto requiere adaptar dependencias, entrada/salida de audio, sistema de archivos y compilación. Deben respetarse GPL y las licencias de todos los componentes distribuidos.
