# Onhands

Un espacio personal de estudio: conectar ideas con diagramas, practicar con flashcards y explorar con las manos.

[Abrir Onhands](https://sthefanyvillafranca.github.io/onhands-study/)

> *Think with your hands: a personal study space with idea maps, spaced-repetition flashcards and optional hand-gesture control. Everything stays in your browser unless you sign in to sync your devices.*

<p align="center">
  <img src="docs/capturas/inicio.webp" width="100%" alt="Portada de Onhands: «8 ideas te esperan hoy. En tus manos.», con tarjetas de diagramas, flashcards, tu copia y Hope" />
</p>

<table>
<tr>
<td width="50%"><img src="docs/capturas/diagramas.webp" alt="Un mapa de ideas conectadas: Explora, Conecta, Recuerda, Explícalo y Vuelve" /></td>
<td width="50%"><img src="docs/capturas/flashcards.webp" alt="Una flashcard: «¿Qué diferencia hay entre reconocer una respuesta y recordarla?»" /></td>
</tr>
<tr>
<td align="center"><sub>Diagramas: un mapa para tus ideas</sub></td>
<td align="center"><sub>Flashcards: una idea a la vez</sub></td>
</tr>
</table>

## Una forma de estudiar

1. Organiza un tema en un mapa: créalo aquí mismo, idea a idea, o importa uno que ya tengas.
2. Convierte sus ideas en preguntas y responde antes de revelar cada tarjeta.
3. Marca lo que recuerdas. Cada tarjeta vuelve cuando toca: mañana, a los tres días y después cada vez más tarde.
4. Descarga una copia para conservar tus materiales y tu progreso.

La interfaz utiliza cristal esmerilado, un ambiente de atardecer y movimiento suave. También ofrece más contraste, movimiento reducido y navegación con teclado.

## Herramientas

| Herramienta | Uso |
| --- | --- |
| Diagramas | Mover, ampliar y explorar mapas con detalle progresivo; pantalla grande con la tecla `F`. |
| Editor de mapas | Crear mapas propios: añadir ideas, arrastrarlas, conectarlas con flechas y texto, y escribir su explicación. Deshacer y rehacer con Ctrl+Z y Ctrl+Mayús+Z. Se guarda solo. |
| Contenido propio | Importar PNG, JPG, WebP o mapas JSON; crear, editar, eliminar e importar flashcards, organizadas por temas. |
| Repaso | Repetición espaciada: cada día aparecen los repasos pendientes y hasta 10 tarjetas nuevas (el cupo se cambia en **Hazlo tuyo**). |
| Hope | Metas de estudio y de proyectos escritas como postales: destino, fecha, unas líneas para tu yo futuro y paradas del camino. Al cumplirlas quedan selladas. También se ven como una constelación que se recorre con gestos. |
| Mesas | En la portada, junto a las cuatro herramientas (que guardan todo tu estudio), una tarjeta por mesa, una por materia. Dentro, arriba, **tu camino**: una caminante avanza por un paisaje según los pasos hechos de sus listas y las paradas de sus postales (cada nivel o postal es una etapa; se puede pausar y respeta el movimiento reducido). Debajo, la mesa es un escritorio: el cuaderno de sus listas con los siguientes pasos, cada tema como un mazo de tarjetas (con sus secciones), cada mapa como un plano con el dibujo de sus ideas y cada postal como una postal; **Repasar las N de hoy** repasa todos sus temas juntos, y en Flashcards se puede elegir la mesa en el selector de tema. Al crearla le pones nombre y eliges sus temas de tarjetas; los mapas de esos temas y las postales que los siguen entran solos, y puedes añadir otros. Cada objeto lleva a su sitio, y **Ver su cielo** abre el cielo de tarjetas con solo sus temas (también se elige en la pestaña Cielo). Cada mesa guarda también sus **listas** de pasos (por ejemplo, las mejoras de un proyecto): se pegan tal cual vienen de un chat o de tus apuntes, agrupadas por niveles (cada nivel es una hoja de cuaderno con su pestaña, lo hecho queda subrayado y una hoja completa lleva un sello), se marcan al hacerlas y cada paso puede volverse una tarjeta para repasar lo aprendido. Y un **moodboard** de inspiración: imágenes que añades, sueltas desde el ordenador o pegas con Ctrl+V, en una cuadrícula que encaja sola. Se arrastran para cambiarlas de sitio (en el móvil, manteniéndolas pulsadas; con el teclado, con las flechas), cada una puede ser cuadrada, ancha, alta o grande, y sus imágenes aparecen en el escritorio como fotos sueltas, detrás de los mazos y los planos (hasta seis; si hay más, la última lleva al moodboard). Al abrir una mesa, el saludo del día se aparta para que la mesa empiece arriba. Admite 30 imágenes por mesa, reducidas al guardarlas. Quitar una mesa no borra lo que reunía, pero sí sus listas y su moodboard. |
| Tu copia | Sincronizar el móvil y el ordenador con tu cuenta, y descargar y restaurar materiales, progreso, postales, mesas y preferencias. |
| Gestos opcionales | Mover con un pinch, ampliar con dos manos y revelar con la palma. |

El ratón y el teclado permiten usar las herramientas sin activar la cámara. Las imágenes se pueden mover y ampliar; los nodos interactivos pertenecen a los mapas JSON.

## Cómo funciona el repaso

- Al acertar una tarjeta, se aleja: un día, tres días y luego un intervalo cada vez mayor (hasta un año).
- Al fallarla, sigue pendiente ese mismo día. Si ya estaba aprendida, sus siguientes intervalos se acortan.
- Cada día entran como máximo 10 tarjetas nuevas entre todos los temas (5, 15, 20 o 30 si lo cambias en **Hazlo tuyo**); puedes pedir más al terminar.
- **Deshacer** (tecla `Z`) recupera la última respuesta si te equivocaste al marcarla.
- La **práctica libre** recorre un tema entero sin mover el calendario, útil antes de un examen.
- Un tema puede dividirse en **secciones**: cada tarjeta lleva la suya (opcional). Con un tema elegido aparece un segundo selector para repasar solo una sección, y en una mesa cada sección tiene su propia fila. En **Mis tarjetas**, **Secciones** reparte un tema: marcas varias tarjetas y les pones (o les quitas) la sección de una vez.
- Importar tarjetas las añade a tu colección; no sustituye las que tienes ni su calendario.
- La pestaña **Progreso** muestra la racha, las respuestas de las dos últimas semanas, el acierto de los últimos 30 días, los repasos ya programados y un resumen por tema. Cuenta el repaso real, no la práctica libre, y empieza a registrar desde esta versión.

### Tu memoria: un modelo de machine learning

En **Progreso**, **Tu memoria** es un modelo que aprende de tus repasos cuándo se te olvida cada tarjeta. Se entrena y calcula en tu navegador: ningún servidor lo hace por ti.

- **Los datos.** Cada respuesta del repaso real guarda una fila: qué tarjeta, qué día, si la sabías, cuántos días pasaron desde la vez anterior y su estado justo antes (intervalo, aciertos seguidos, olvidos). La práctica libre no cuenta. Se guardan hasta 8000 filas; al borrar una tarjeta se borran las suyas y **Deshacer** quita la última. Van en la copia de seguridad.
- **El modelo.** Una **regresión logística** con esas cifras (el tiempo en logaritmo y también comparado con el intervalo) y el tema de la tarjeta. Se entrena con **descenso de gradiente** (400 pasos, con regularización suave) en cuanto hay 40 repasos con al menos 5 aciertos y 5 olvidos.
- **La comprobación.** Aprende con el 75 % más antiguo de tus repasos y se mide en el 25 % más reciente, que no ha visto: pérdida logarítmica frente a la de adivinar siempre tu tasa media, acierto y una tabla de calibración («cuando dice 70 %, ¿aciertas un 70 %?»). Después se vuelve a entrenar con todo.
- **Lo que enseña.** Las curvas de olvido de una tarjeta recién aprendida, con varios aciertos y consolidada; qué pesa más en que la recuerdes; los temas que te cuestan más de lo normal; y, en el cielo, la probabilidad de recordar hoy cada tarjeta.

Por ahora el modelo explica y predice; el calendario de repaso sigue con sus reglas. El código está en `src/core/reviews.js` (el registro) y `src/core/memory.js` (el modelo), y sus pruebas entrenan el modelo con un estudiante simulado que olvida como una curva exponencial.

### Pegar varias tarjetas

**Pegar varias** (en Flashcards, o desde el formulario de una tarjeta nueva y desde Importar) crea muchas de una vez a partir de un texto: tus apuntes, una lista o dos columnas copiadas de una hoja de cálculo. Una vista previa enseña qué tarjetas saldrán, cuáles ya tenías (no se repiten) y qué líneas no se entendieron, antes de guardar nada.

- **Una por línea:** pregunta y respuesta separadas con `|`, `::` o un tabulador. Con tres columnas de una hoja de cálculo, la primera es el tema. Una línea sin separador sigue la respuesta anterior.
- **En bloques:** la pregunta en una línea y la respuesta debajo, en las líneas que quieras, con una línea en blanco entre tarjetas. También con `P:` y `R:`, incluso en negrita (`**P:**`).
- **Temas:** `# Bases de datos` o `Tema: Bases de datos` cambia el tema de las que siguen; las demás usan el tema escrito arriba.
- **Secciones:** `## Claves` o `Sección: Claves` abre una sección dentro del tema; un tema nuevo la cierra.
- **Huecos y fórmulas:** una línea con `{{…}}` es una tarjeta de rellenar el hueco; las fórmulas van entre `$…$`.
- Las viñetas (`-`, `*`, `1.`) se ignoran. La lectura del texto está en `src/core/paste.js`.

### Fórmulas, huecos e imágenes

- **Fórmulas.** Dentro de la pregunta o la respuesta, una fórmula entre `$…$` se dibuja en la línea y entre `$$…$$` ocupa su propia línea: `$\frac{1}{2m}\sum_{i=1}^{m}(\hat{y}^{(i)} - y^{(i)})^2$`. Se admite un subconjunto de TeX (índices, fracciones, raíces, letras griegas, acentos, sumatorios, `\mathbf`, `\mathbb`, `\left(`…`\right)`, `\text`) que `src/core/math.js` convierte en MathML, sin bibliotecas externas. Un `$` suelto, como en «129.000 $», sigue siendo texto; `\$` escribe un dólar.
- **Rellenar el hueco.** Una tarjeta de este tipo marca cada hueco con dobles llaves: `La tasa de aprendizaje {{$\alpha$}} controla el paso`. Al estudiar se tapan todos y al revelar se muestran resaltados; la respuesta es una nota opcional.
- **Imágenes.** Cada tarjeta admite una imagen, elegida o pegada con Ctrl+V, en la pregunta o en la respuesta. Se reduce y comprime al guardarla (hasta 300 KB) y se puede ampliar al estudiar.

El formulario muestra una vista previa de las dos caras mientras escribes.

### Herramientas conectadas

- **Del mapa a la tarjeta.** Al elegir una idea de un mapa aparece **Crear tarjeta de esta idea**: el formulario llega relleno con la idea como pregunta y su explicación como respuesta, en el tema que encaja con el mapa. La idea muestra cuántas tarjetas salen de ella.
- **De la tarjeta al mapa.** Una tarjeta nacida de una idea muestra **Ver «…» en su mapa**, que abre ese mapa acercado a la idea. Si el mapa o la idea se borran, el enlace desaparece sin más.
- **Postales que siguen un tema.** Una postal de Hope puede seguir un tema de tarjetas: muestra cuántas llevas consolidadas y, al pulsarlo, abre su repaso.

### Hope como constelación

En Hope, **Constelación** muestra cada postal como una estrella sobre un cielo nocturno. Brilla más cuanto más cerca está su meta (sus paradas o el tema que sigue) y las cumplidas llevan un anillo. Dos postales quedan unidas si siguen el mismo tema de tarjetas, si sus fechas caen a menos de 30 días, si comparten «Dónde» o si las uniste a mano en el formulario («Unida a»). Cada motivo tiene su trazo, explicado en la leyenda.

Para viajar:

| | Ratón y teclado | Manos |
| --- | --- | --- |
| Ir a la estrella vecina | Clic, o las flechas (prefieren las estrellas unidas) | Deslizar la mano a un lado |
| Leer su postal | Intro o Espacio | Abrir la palma |
| Ver todo el cielo | Esc o R | Cerrar el puño |
| Moverse y acercarse | Arrastrar y rueda | Un pinch, y dos para el zoom |
| Pantalla completa | F o su botón (Esc para salir) | — |

El cielo no va dentro de una caja: sus bordes se funden con el atardecer de la página y el panel flota sobre él (en pantallas estrechas, debajo). A pantalla completa ocupa toda la ventana y, si el navegador lo permite, toda la pantalla.

El panel muestra la postal elegida, sus datos y las estrellas a las que está unida, con el motivo de cada lazo. Las reglas de los lazos y la disposición del cielo están en `src/core/constellation.js`.

### El cielo de lo que estudias

En Flashcards, la pestaña **Cielo** muestra todas tus tarjetas como estrellas y cada tema como una constelación, en el orden en que los tienes: el primero en el centro y los demás en espiral hacia fuera.

- Una tarjeta **nueva** es un punto apenas visible; mientras **aprendes** brilla cálida y más cuanto más se aleja su repaso; **consolidada** (repaso a 21 días o más) es dorada y con destellos. Las que **tocan hoy** llevan un anillo que late.
- Cada constelación tiene su nombre y su avance. De lejos solo se lee el nombre corto (`M3`) para que no se pisen; al acercarte, el entero.
- Elegir un tema lo encuadra, apaga un poco los demás y abre su resumen, con **Repasar este tema**. Elegir una tarjeta muestra su pregunta en el panel; Espacio, Intro o la palma muestran la respuesta. Aquí se explora: las tarjetas se califican al estudiar.
- Se viaja igual que por la constelación de Hope: flechas o deslizar la mano para ir a la estrella vecina, Esc, R o el puño para ver todo el cielo, y F para la pantalla completa.

**Puente con Hope.** Las postales que siguen un tema aparecen como pequeñas postales en el borde de su constelación; **Abrir la postal** lleva a ella en Hope. Al revés, la postal (su botón con un destello) y su estrella en la constelación de Hope tienen **Ver sus tarjetas**, que abre el cielo encuadrando ese tema.

Las dos vistas comparten el motor del cielo (`src/views/sky.js`: cámara, polvo de estrellas, teclado y gestos). La disposición de las tarjetas está en `src/core/knowledge.js`.

### Importar un temario

Además de una lista de tarjetas (`topic`, `question`, `answer`, `code` y, opcional, `section`; también se aceptan las claves cortas `tema`, `p`, `r`, `c`, `seccion`), **Importar** admite un temario completo: un JSON con `modulos[]`, cada uno con `lecciones[]` (que traen `flashcards` y `ejercicios`), un `diagrama` opcional y un `glosario` general. De él salen:

- una tarjeta por flashcard, por ejercicio de tipo `predice` o `explica` y por término del glosario, agrupadas por módulo, con su lección como sección;
- un mapa por módulo, con sus ideas ya colocadas y sus conexiones con flecha y texto.

Volver a importar el mismo temario solo añade lo que falte, y pone su sección a las tarjetas que se importaron antes de existir las secciones. El contenido se queda en tu navegador: no forma parte de este repositorio.

Las reglas están en `src/core/study.js` y sus pruebas en `tests/study.test.js`.

## Dónde se guardan mis datos

El espacio se guarda en **IndexedDB, dentro del navegador**. Sin cuenta, no sale de ahí.

- Al volver a la misma dirección desde el mismo navegador y perfil, se recupera el espacio guardado.
- Los materiales personales no se incorporan al repositorio ni se publican en GitHub Pages.
- Para tenerlo en varios dispositivos, entra en tu cuenta (ver abajo) o usa **Tu copia → Descargar copia** y **Restaurar copia**.
- Borrar los datos del navegador, usar una sesión privada o perder el dispositivo puede borrar el guardado. Conserva una copia descargada.
- La interfaz avisa si un guardado falla. Una pestaña desactualizada no sobrescribe los cambios guardados desde otra pestaña.
- Restaurar sustituye el espacio actual después de validar la copia y confirmar la operación.

Se admiten hasta 500 tarjetas, 20 diagramas personales, 60 postales y 12 mesas. Cada imagen admite hasta 2 MB; los mapas JSON, hasta 3 MB. El espacio disponible depende del navegador.

## En el móvil y sin conexión

Onhands se puede **instalar como una app**, en el móvil o en el ordenador, desde la web publicada:

- En Chrome o Edge (Android, Windows, macOS): **Hazlo tuyo → Llévalo contigo → Instalar Onhands**, o el botón de instalar del propio navegador.
- En iPhone o iPad: en Safari, **Compartir → Añadir a pantalla de inicio**.

Una vez abierta, **funciona sin conexión**: un service worker guarda en el dispositivo la página y todos sus archivos de esa versión, y tus datos ya viven en él. Sin red aparece un aviso discreto; lo único que no funciona es la cámara, que descarga el reconocimiento de manos. Al publicar una versión nueva, la app la recibe la próxima vez que se abra con conexión.

En los diagramas y en los cielos, **dos dedos** acercan, alejan y mueven la vista; con uno se arrastra, como con el ratón.

Para que lo que estudias en el móvil aparezca en el ordenador (y al revés), entra en tu cuenta en los dos.

## En todos tus dispositivos

En **Tu copia → En todos tus dispositivos** escribes tu correo y te llega un enlace para entrar, sin contraseña. En el ordenador basta con pulsarlo; en el móvil se copia el enlace y se pega en la app, porque al pulsarlo se abriría en el navegador y no en la app instalada. Con la cuenta abierta en el móvil y en el ordenador, los dos ven lo mismo: tarjetas, calendario de repaso, historial, mapas, postales, mesas y preferencias. El tema o la mesa que estás estudiando es de cada dispositivo.

- **Cuándo se sincroniza.** Al abrir la app, al volver a ella, al recuperar la conexión y unos segundos después de cada cambio. Sin conexión todo sigue funcionando y se sincroniza al volver.
- **Si cambias cosas en los dos a la vez**, se combinan a partir de lo último que compartieron: lo que solo cambió en un lado se toma de ese lado; una tarjeta repasada en los dos conserva el repaso más reciente; el historial de un día suma las respuestas de los dos; y lo borrado en un lado se borra en el otro, salvo que allí lo hayas cambiado después. La combinación está en `src/core/merge.js` y la sincronización en `src/core/sync.js`.
- **Las imágenes** viajan aparte, una sola vez cada una, identificadas por su huella SHA-256 (`src/core/blobs.js`). Las que ya no usa nada se borran de la nube pasado un día.
- **Dónde se guarda.** En una base de datos de Supabase en Europa. Las reglas de la base de datos (seguridad por filas) hacen que cada cuenta solo pueda leer y escribir lo suyo; la clave pública que lleva la app no da acceso a ningún espacio. El cliente, sin bibliotecas, está en `src/core/cloud.js`.
- **Salir de la cuenta** deja el espacio en el dispositivo. **Borrar mis datos de la nube** borra el espacio y las imágenes de la cuenta sin tocar lo del dispositivo.

## Cámara

La cámara se activa únicamente al pulsar **Activar cámara** y conceder permiso. El vídeo se procesa en el dispositivo y no se graba ni se envía para reconocimiento remoto.

Al activarla, la aplicación descarga MediaPipe Tasks Vision 0.10.14 desde jsDelivr y el modelo Hand Landmarker desde Google. Estas descargas requieren conexión; la cámara requiere HTTPS o localhost. Apagarla libera el dispositivo.

## Desarrollo local

Requiere Node.js 22 o posterior. No hay dependencias de instalación.

```sh
npm start
```

Abre http://127.0.0.1:4173.

```sh
npm run check
npm test
npm run build
```

La compilación genera `dist/` para alojamiento estático y `Onhands.html` como edición portátil. Para usar un guardado estable y la cámara, se recomienda la versión HTTPS o el servidor local; el comportamiento de almacenamiento de los archivos abiertos directamente depende del navegador.

## Organización

- `src/core/`: estudio, validación, copias, persistencia, geometría y eventos.
- `src/views/`: pantallas y formularios.
- `src/motor/`: cámara e interpretación gestual.
- `src/data/`: contenido de ejemplo.
- `src/styles/`: un archivo por zona (`tokens`, `base`, `atmosphere`, `shell`, `home`, `diagrams`, `flashcards`, `pages`, `sky`, `dialogs`). Se enlazan en ese orden desde `index.html`; dentro de cada uno van primero las reglas generales y al final las adaptaciones por anchura.
- Ambientes: las reglas no escriben colores de un ambiente concreto. Usan variables (`var(--glass-background)`, por ejemplo) y `tokens.css` decide su valor en cada ambiente y en modo contraste. Para retocar o añadir un ambiente basta con ese archivo.
- `scripts/`: servidor local, comprobaciones, compilación, plantilla del service worker e iconos.
- `tests/`: reglas de estudio y repetición espaciada, estadísticas, el modelo de tu memoria, pegar tarjetas, móvil y sin conexión, importación de temarios, edición de mapas, postales, copias, migración y conflictos de guardado.

Las vistas reciben sus dependencias y escuchan acciones mediante un bus. La persistencia guarda una instantánea validada en una transacción. Los archivos importados tienen límites y su contenido textual se representa escapado.

## Publicación

GitHub Actions comprueba el código, ejecuta las pruebas y compila antes de publicar `dist/` en GitHub Pages. Las propuestas de cambios ejecutan las comprobaciones sin desplegar. Las acciones están fijadas a revisiones concretas y el permiso de publicación se limita al trabajo de despliegue.

Cada compilación calcula una versión a partir de su contenido y la añade a la dirección de todos los archivos publicados (`?v=…`), de modo que al publicar el navegador pide los nuevos en lugar de reutilizar los guardados. La web abierta comprueba `version.json` al volver a la pestaña y, si hay una versión más reciente, muestra un aviso para actualizar.

La compilación también escribe `sw.js`, el service worker de esa versión, a partir de `scripts/sw-template.js`: guarda exactamente los archivos que pide la página (con su `?v=…`), abre la página guardada si no hay red (o si tarda más de 4 segundos) y borra lo de versiones anteriores. `version.json` y lo que viene de fuera (la cámara) van siempre por la red. Los iconos de `manifest.webmanifest` se dibujan desde `assets/icon.svg` con `node scripts/icons.mjs`, que necesita Chrome o Edge.

En **Settings → Pages**, la fuente debe ser **GitHub Actions**. Los archivos de entorno, las copias personales y los resultados de compilación quedan fuera del control de versiones.
