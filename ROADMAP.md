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
- Hope como constelación: las postales son estrellas unidas por tema, fechas cercanas, lugar o a mano, y se viaja entre ellas con el ratón, el teclado o los gestos.
- El cielo de lo que estudias: en Flashcards, cada tarjeta es una estrella que brilla según lo consolidada que está y cada tema, una constelación; enlazado con las postales de Hope que siguen cada tema.
- Tu memoria: cada repaso se guarda y una regresión logística, entrenada en el navegador con descenso de gradiente, aprende cuándo olvidas; se evalúa con tus repasos más recientes y enseña curvas de olvido, qué pesa más, los temas que cuestan y la probabilidad de recordar cada tarjeta.
- Pegar varias tarjetas a la vez: por líneas, en bloques o desde una hoja de cálculo, con temas, huecos, vista previa y aviso de las repetidas.
- Sin cajas incrustadas: los cielos y el lienzo de los diagramas se funden con la página y sus controles flotan encima; los cielos se abren a pantalla completa (F); la tarjeta de estudio es un mazo que adelgaza a medida que avanzas.
- Editor de mapas completo: deshacer y rehacer (Ctrl+Z, Ctrl+Mayús+Z), flechas con sentido y texto en las conexiones; los temarios importados conservan las suyas.
- Herramientas conectadas: crear una tarjeta desde una idea de un mapa (y volver a la idea desde la tarjeta) y postales que siguen el avance de un tema.
- Tarjetas ricas: fórmulas (TeX dibujado con MathML, sin bibliotecas), tarjetas de rellenar el hueco e imágenes elegidas o pegadas, con vista previa al escribir.
- Ambiente de atardecer, banner con imagen y vidrio con bordes de luz.

## Pendiente

Para usarlo a diario:

1. **Móvil.** Instalable, uso sin conexión y zoom con dos dedos en los diagramas.
2. **Recordatorio de repaso.**
3. **Sincronizar entre dispositivos.** Necesita servidor y cuentas; decidir antes si compensa.

Machine learning:

4. **Repaso guiado por tu modelo.** Cuando el modelo de tu memoria lleve semanas de datos reales y prediga bien, usarlo para decidir cuándo vuelve cada tarjeta (por ejemplo, justo antes de que baje del 90 %), comparándolo con el calendario actual antes de cambiarlo.
5. **Gestos propios.** Grabar un gesto nuevo unas cuantas veces y que un clasificador sencillo lo aprenda (la versión privada tiene un laboratorio de captura que puede servir de base).

Por dentro:

6. **Guardado más ligero.** Cada respuesta reescribe todo el espacio, imágenes incluidas (y ahora también el registro de repasos).
7. **Pruebas de la interfaz** y revisión de accesibilidad con lector de pantalla.

## Decisiones

- **Este repositorio es la base.** La versión privada `onhands` queda congelada; conserva el Laboratorio de captura de gestos, que se traerá aquí solo si hace falta.
