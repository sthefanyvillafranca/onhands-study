# Hoja de ruta

Lo que falta, en el orden previsto. Cada punto se hace y se prueba por separado.

## Hecho

- Repetición espaciada con calendario por tarjeta.
- Temas para organizar las tarjetas; editar, eliminar y buscar tarjetas.
- Deshacer la última respuesta y práctica libre.
- Importar tarjetas sin sustituir la colección.
- Diagramas a pantalla grande (botón o tecla `F`).
- Editor de mapas: crear un mapa, añadir, mover, conectar y editar ideas sin escribir JSON.
- CSS ordenado: un archivo por zona en `src/styles/`, una regla por selector y sin declaraciones anuladas.
- Actualizaciones al instante: los archivos publicados llevan versión y la app avisa cuando hay una nueva.
- Portada para tu día: el banner dice lo que toca hoy y un panel abre el repaso de cada tema.
- Hope: metas de estudio y de proyectos como postales, con paradas, sello de cumplida y copia de seguridad.
- Ambientes como variables: lo que cambia entre atardecer, bosque, noche y contraste está en `src/styles/tokens.css`.
- Importar un temario completo: sus flashcards, ejercicios y glosario como tarjetas, y un mapa por módulo.
- Progreso: racha, respuestas por día, acierto, repasos que vienen y resumen por tema.
- Editor de mapas completo: deshacer y rehacer (Ctrl+Z, Ctrl+Mayús+Z), flechas con sentido y texto en las conexiones; los temarios importados conservan las suyas.
- Herramientas conectadas: crear una tarjeta desde una idea de un mapa (y volver a la idea desde la tarjeta) y postales que siguen el avance de un tema.
- Tarjetas ricas: fórmulas (TeX dibujado con MathML, sin bibliotecas), tarjetas de rellenar el hueco e imágenes elegidas o pegadas, con vista previa al escribir.
- Ambiente de atardecer, banner con imagen y vidrio con bordes de luz.

## Pendiente

Para estudiar mejor:

1. **Hope como constelación.** Las postales relacionadas (por tema, por fecha o por sus paradas) se ven como nodos de una red, al estilo de un mapa de estrellas, y se recorre saltando de una a otra con gestos: un pinch para moverse, la palma para abrir una postal y deslizar para pasar a la vecina. Referencias guardadas: árbol de partículas con paneles de datos y el catálogo de formas de red (radial, rizoma, ramificación).

Para usarlo a diario:

2. **Pegar tarjetas en bloque.** Escribir o pegar varias de una vez (una línea por pregunta y respuesta), además de importar archivos.
3. **Móvil.** Instalable, uso sin conexión y zoom con dos dedos en los diagramas.
4. **Recordatorio de repaso.**
5. **Sincronizar entre dispositivos.** Necesita servidor y cuentas; decidir antes si compensa.

Por dentro:

6. **Guardado más ligero.** Cada respuesta reescribe todo el espacio, imágenes incluidas.
7. **Pruebas de la interfaz** y revisión de accesibilidad con lector de pantalla.

## Decisiones

- **Este repositorio es la base.** La versión privada `onhands` queda congelada; conserva el Laboratorio de captura de gestos, que se traerá aquí solo si hace falta.
