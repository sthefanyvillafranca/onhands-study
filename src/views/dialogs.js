import {
  icon,
  escapeHTML as esc,
  inlineCode,
  toast,
  openDialog
} from '../ui.js';
import {
  MAX_LISTS,
  LIST_LIMITS,
  listFromText,
  listToText,
  mergeItems,
  createList,
  validLists
} from '../core/checklists.js';
import {
  topicsOf,
  sectionsOf,
  assignSection,
  NEW_PER_DAY_OPTIONS
} from '../core/study.js';
import {
  MAX_CARDS,
  cards as examples,
  diagrams as exampleDiagrams,
  validateCards,
  normalizeCard
} from '../data/content.js';
import {
  MAX_TABLES,
  MAX_TABLE_NAME,
  createTable,
  updateTable,
  removeTable,
  renameTopic,
  setList,
  removeList
} from '../core/tables.js';
import {
  renderRich,
  hasGap
} from '../core/rich.js';
import {
  cardContent,
  cardLine,
  cardSummary
} from './card-content.js';
import {
  withoutCards
} from '../core/reviews.js';
import {
  installState,
  install
} from './install.js';
import {
  cardsFromText,
  findDuplicates
} from '../core/paste.js';
import {
  readCardImage
} from './card-image.js';
import {
  isSyllabus,
  cardsFromSyllabus,
  cardsFromList,
  diagramsFromSyllabus
} from '../core/syllabus.js';
import {
  MAX_CUSTOM_DIAGRAMS,
  validDiagramCollection
} from '../core/diagrams.js';

// Lo que enseña la caja de pegar antes de escribir: los tres formatos más comunes.
const PASTE_EXAMPLE = [
  '¿Qué es una clave primaria? | La columna que identifica cada fila',
  '¿Qué hace un JOIN? | Une filas de dos tablas',
  '',
  '¿Qué es la normalización?',
  'Organizar las tablas para no repetir datos.',
  'Se hace por pasos: 1FN, 2FN, 3FN.',
  '',
  'Una clave {{foránea}} apunta a otra tabla'
].join('\n');
// Lo que enseña la caja de una lista antes de escribir: grupos con título y pasos con casilla.
const LIST_EXAMPLE = [
  'A. Sin tocar código',
  '□ Añadir un schema.sql con las tablas',
  '□ Explicar en el README cómo arrancarla',
  '',
  'Nivel 1: limpieza',
  '□ Quitar el código comentado'
].join('\n');
const shorten = (text, max) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function createDialogs({
  state,
  routes,
  persist,
  render,
  navigate,
  applyPreferences
}) {
  function help() {
    openDialog('Un gesto, muchas posibilidades.',
      `<p class="modal-lead">Puedes explorar con las manos, con el ratón o con el teclado. Elige lo que te resulte cómodo.</p><div class="help-grid"><div>${icon('pinch')}<h3>Mueve y acerca</h3><p>Un pinch mueve el diagrama. Dos pinches, uno con cada mano, controlan el zoom. Ábrelo en pantalla grande para estudiarlo con calma.</p><span><kbd>Arrastrar</kbd> <kbd>Rueda</kbd> <kbd>F</kbd></span></div><div>${icon('hand')}<h3>Abre para descubrir</h3><p>Mantén la palma quieta medio segundo para revelar una tarjeta o entrar en un nodo.</p><kbd>Espacio</kbd></div><div>${icon('swipe')}<h3>Recuerda y continúa</h3><p>Después de revelar, desliza a la derecha si la sabías o a la izquierda para repasarla. Si te equivocas al marcarla, deshaz. En los cielos de Hope y de Flashcards, deslizar viaja de estrella en estrella.</p><span><kbd>←</kbd> <kbd>→</kbd> <kbd>Z</kbd></span></div><div>${icon('focus')}<h3>Vuelve al principio</h3><p>Cierra el puño para centrar el mapa o empezar una práctica libre cuando termines las tarjetas de hoy.</p><kbd>R</kbd></div></div><div class="help-footer">${icon('camera')} Para los gestos, activa la cámara y procura que tus manos tengan buena luz.</div>`
      );
  }

  // Cómo instalar Onhands en este dispositivo, según lo que permita el navegador.
  function installText() {
    const state = installState();
    if (state === 'installed') return '<p>Ya la tienes instalada: se abre como una app y funciona sin conexión (la cámara necesita internet).</p>';
    if (state === 'ready') return `<p>Instálala para abrirla como una app, desde tu pantalla de inicio, también sin conexión.</p><button class="button primary" type="button" id="install-app">${icon('download')} Instalar Onhands</button>`;
    if (state === 'ios') return '<p>En iPhone o iPad, ábrela en Safari, toca <strong>Compartir</strong> y después <strong>Añadir a pantalla de inicio</strong>. Se abrirá como una app, también sin conexión.</p>';
    return '<p>Ábrela desde su web en Chrome o Edge (en el móvil, Chrome o Safari) y podrás instalarla como una app que funciona sin conexión.</p>';
  }

  function settings() {
    const d = openDialog('Haz espacio a tu manera.',
      `<p class="modal-lead">Un ambiente que acompañe a tus ideas.</p><fieldset class="setting-field"><legend>La luz de tu espacio</legend><div class="theme-options">${[['dawn','Atardecer'],['forest','Bosque'],['night','Noche']].map(([id,label]) => `<button class="theme-swatch ${id}" data-theme="${id}" aria-pressed="${state.preferences.atmosphere === id}"><span></span>${label}</button>`).join('')}</div></fieldset><label class="setting-toggle"><span><strong>Más contraste</strong><small>Paneles más sólidos y bordes más visibles.</small></span><input type="checkbox" id="contrast-toggle" ${state.preferences.contrast ? 'checked' : ''}></label><label class="setting-toggle"><span><strong>Movimiento suave</strong><small>Animaciones y transiciones del espacio.</small></span><input type="checkbox" id="motion-toggle" ${state.preferences.motion ? 'checked' : ''}></label><label class="setting-toggle"><span><strong>Tarjetas nuevas al día</strong><small>Cuántas tarjetas sin ver entran cada día, entre todos los temas. Los repasos pendientes no cuentan.</small></span><select id="new-per-day" aria-label="Tarjetas nuevas al día">${[...new Set([...NEW_PER_DAY_OPTIONS, state.preferences.newPerDay])].sort((a, b) => a - b).map(amount => `<option value="${amount}" ${amount === state.preferences.newPerDay ? 'selected' : ''}>${amount}</option>`).join('')}</select></label><section class="install-field" aria-labelledby="install-title"><h3 id="install-title">Llévalo contigo</h3>${installText()}</section><div class="help-footer">${icon('lock')} Tus tarjetas, diagramas y progreso se guardan en este navegador. En «Tu copia» puedes descargarlos para conservarlos o trasladarlos a otro equipo.</div>`
      );
    d.querySelector('#install-app')?.addEventListener('click', async () => {
      const accepted = await install();
      if (!d.open) return;
      d.querySelector('.install-field').innerHTML = `<h3 id="install-title">Llévalo contigo</h3>${accepted ? '<p>Instalándose: la encontrarás junto a tus apps.</p>' : installText()}`;
    });
    d.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => {
      state.preferences.atmosphere = b.dataset.theme;
      applyPreferences();
      d.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
    d.querySelector('#contrast-toggle').onchange = e => {
      state.preferences.contrast = e.target.checked;
      applyPreferences();
    };
    d.querySelector('#motion-toggle').onchange = e => {
      state.preferences.motion = e.target.checked;
      applyPreferences();
    };
    // El cupo cambia lo que toca hoy: la pantalla de detrás se pone al día al cerrar.
    d.querySelector('#new-per-day').onchange = e => {
      state.preferences.newPerDay = Number(e.target.value);
      applyPreferences();
      d.addEventListener('close', () => render(), {
        once: true
      });
    };
  }

  function search() {
    const d = openDialog('¿Qué te gustaría explorar?',
      `<label class="command-input">${icon('search')}<input id="search-input" placeholder="Una idea, una tarjeta, una herramienta…" autocomplete="off" maxlength="100" aria-label="Buscar ideas y herramientas"></label><div class="search-results" id="search-results"></div>`,
      'search-dialog');
    const input = d.querySelector('input'),
      results = d.querySelector('#search-results');
    const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    function update() {
      const q = normalize(input.value.trim());
      const items = Object.entries(routes).map(([id, name]) => ({
        name,
        subtitle: 'Herramienta',
        route: id
      }));
      state.cards.forEach(card => items.push({
        name: cardSummary(card).question,
        subtitle: card.topic,
        route: 'flashcards',
        card
      }));
      const found = items.filter(i => normalize(`${i.name} ${i.subtitle}`).includes(q)).slice(0, 8);
      results.innerHTML = found.length ? found.map((i, n) =>
        `<button class="search-result" data-result="${n}">${icon(i.card ? 'cards' : 'spark')}<span><strong>${esc(i.name)}</strong><small>${esc(i.subtitle)}</small></span></button>`
        ).join('') : '<p class="empty-search">No encuentro esa idea. Prueba con otra palabra.</p>';
      results.querySelectorAll('[data-result]').forEach(b => b.onclick = () => {
        const i = found[Number(b.dataset.result)];
        d.close();
        navigate(i.route);
        if (i.card) cardForm(i.card);
      });
    }
    input.oninput = update;
    update();
    input.focus();
    input.onkeydown = e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        results.querySelector('button')?.focus();
      }
      if (e.key === 'Enter') results.querySelector('button')?.click();
    };
  }

  // Un mismo formulario crea una tarjeta o edita una existente. Editar conserva su calendario de repaso.
  // Hay dos tipos: pregunta y respuesta, o rellenar el hueco. Ambos admiten fórmulas e imagen.
  const FORMULA_EXAMPLES = ['$x^2$', '$\\frac{a}{b}$', '$\\sqrt{x}$', '$\\hat{y}$', '$\\alpha$', '$x_j^{(i)}$',
    '$\\sum_{i=1}^{m}$', '$\\mathbf{w}$'
  ];

  // preset rellena una tarjeta nueva (por ejemplo, desde una idea de un mapa) y onSaved deja que
  // quien abrió el formulario se actualice sin redibujar toda la pantalla.
  function cardForm(card, {
    preset = null,
    onSaved = null
  } = {}) {
    const source = card ?? preset;
    const value = key => esc(source?.[key] ?? '');
    const link = card?.link ?? preset?.link ?? null;
    let type = card?.type === 'cloze' ? 'cloze' : 'basic',
      image = card?.image ?? null,
      imageOn = card?.imageOn ?? 'question';
    const d = openDialog(card ? 'Afina esta idea.' : 'Una nueva idea para recordar.', `
      <form id="card-form" class="card-form">
        <fieldset class="choice-field"><legend>Tipo de tarjeta</legend>
          <label class="choice-pill"><input type="radio" name="type" value="basic" ${type === 'basic' ? 'checked' : ''}> Pregunta y respuesta</label>
          <label class="choice-pill"><input type="radio" name="type" value="cloze" ${type === 'cloze' ? 'checked' : ''}> Rellenar el hueco</label>
        </fieldset>
        <label class="form-field">Tema
          <input name="topic" maxlength="80" list="topic-options" placeholder="Por ejemplo, Bases de datos" value="${source?.topic ? value('topic') : esc(state.study.topic ?? '')}" required>
          <datalist id="topic-options">${topicsOf(state.cards).map(topic => `<option value="${esc(topic.name)}">`).join('')}</datalist>
        </label>
        <label class="form-field">Sección <span class="tiny">Opcional · una parte del tema, para repasarla por separado</span>
          <input name="section" maxlength="80" list="section-options" placeholder="Por ejemplo, Claves y relaciones" value="${source ? value('section') : esc(state.study.section ?? '')}" autocomplete="off">
          <datalist id="section-options"></datalist>
        </label>
        <label class="form-field"><span data-question-label></span><textarea name="question" rows="2" maxlength="1000" required>${value('question')}</textarea><span class="tiny" data-question-hint></span></label>
        <label class="form-field"><span data-answer-label></span><textarea name="answer" rows="4" maxlength="4000">${value('answer')}</textarea></label>
        <label class="form-field">Código <span class="tiny">Opcional · se muestra tal cual, sin formato</span><input name="code" maxlength="1000" placeholder="w = w - alpha * dj_dw" value="${value('code')}"></label>
        <div class="form-field">Imagen <span class="tiny">Opcional · elige un archivo o pégala con Ctrl+V</span>
          <div class="card-image-field" id="card-image-field"></div>
          <input type="file" id="card-image-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
        </div>
        <details class="import-details formula-help">
          <summary>Cómo escribir fórmulas</summary>
          <p>Escribe la fórmula entre signos de dólar dentro de la pregunta o la respuesta. Con dos signos a cada lado ocupa su propia línea: <code>$$J(w,b) = \\frac{1}{2m}\\sum_{i=1}^{m} (\\hat{y}^{(i)} - y^{(i)})^2$$</code></p>
          <dl class="formula-examples">${FORMULA_EXAMPLES.map(example => `<div><dt><code>${esc(example)}</code></dt><dd>${renderRich(example)}</dd></div>`).join('')}</dl>
        </details>
        <section class="card-preview" aria-label="Vista previa">
          <div><span class="tiny">Vista previa · pregunta</span><div class="flash-content preview-face" id="preview-front"></div></div>
          <div><span class="tiny">Vista previa · respuesta</span><div class="flash-content preview-face is-revealed" id="preview-back"></div></div>
        </section>
        <p id="card-form-status" class="tiny" role="status"></p>
        <div class="modal-actions">
          ${source ? '' : `<button type="button" class="text-button form-switch" id="to-paste">${icon('paste')} ¿Tienes muchas? Pégalas de una vez</button>`}
          <button class="button primary" type="submit">${icon(card ? 'check' : 'plus')} ${card ? 'Guardar cambios' : 'Guardar tarjeta'}</button>
        </div>
      </form>`);
    d.querySelector('#to-paste')?.addEventListener('click', () => {
      d.close();
      pasteCards();
    });
    const form = d.querySelector('form');
    const status = d.querySelector('#card-form-status');
    const field = d.querySelector('#card-image-field');
    const fileInput = d.querySelector('#card-image-file');

    const draft = () => {
      const data = new FormData(form);
      return {
        id: card?.id ?? 'borrador',
        topic: String(data.get('topic') ?? '').trim(),
        ...(String(data.get('section') ?? '').trim() ? {
          section: String(data.get('section')).trim()
        } : {}),
        question: String(data.get('question') ?? '').trim(),
        answer: String(data.get('answer') ?? '').trim(),
        ...(String(data.get('code') ?? '').trim() ? {
          code: String(data.get('code')).trim()
        } : {}),
        ...(type === 'cloze' ? {
          type
        } : {}),
        ...(image ? {
          image,
          ...(imageOn === 'answer' ? {
            imageOn
          } : {})
        } : {}),
        ...(link ? {
          link
        } : {})
      };
    };

    function renderImageField() {
      field.innerHTML = image ? `
        <img src="${esc(image)}" alt="Imagen elegida para la tarjeta">
        <div class="card-image-actions">
          <fieldset class="choice-field"><legend>Mostrarla en</legend>
            <label class="choice-pill"><input type="radio" name="image-on" value="question" ${imageOn === 'question' ? 'checked' : ''}> La pregunta</label>
            <label class="choice-pill"><input type="radio" name="image-on" value="answer" ${imageOn === 'answer' ? 'checked' : ''}> La respuesta</label>
          </fieldset>
          <button type="button" class="text-button danger" id="card-image-remove">${icon('trash')} Quitar imagen</button>
        </div>` : `<button type="button" class="button subtle" id="card-image-pick">${icon('upload')} Elegir imagen</button>`;
    }

    function update() {
      const cloze = type === 'cloze';
      d.querySelector('[data-question-label]').textContent = cloze ? 'Frase con huecos' : 'Pregunta';
      d.querySelector('[data-question-hint]').textContent = cloze ?
        'Marca cada hueco con dobles llaves: La tasa de aprendizaje {{$\\alpha$}} controla el tamaño del paso.' :
        'Las fórmulas van entre $: $x^2$.';
      d.querySelector('[data-answer-label]').textContent = cloze ? 'Nota (opcional)' : 'Respuesta';
      form.question.placeholder = cloze ? 'El descenso de gradiente resta la {{derivada}} multiplicada por {{$\\alpha$}}.' :
        '¿Qué te gustaría entender mejor?';
      form.answer.placeholder = cloze ? 'Algo que quieras leer al revelar.' : 'Explícalo con tus palabras.';
      form.answer.required = !cloze;
      const preview = draft();
      // Las secciones que se ofrecen son las del tema escrito.
      d.querySelector('#section-options').innerHTML = sectionsOf(state.cards, preview.topic).map(item =>
        `<option value="${esc(item.name)}">`).join('');
      d.querySelector('#preview-front').innerHTML = preview.question ? cardContent(preview, false) :
        '<p class="tiny">Escribe la pregunta para verla aquí.</p>';
      d.querySelector('#preview-back').innerHTML = preview.question ? cardContent(preview, true) : '';
    }

    async function useImage(file) {
      status.textContent = 'Preparando la imagen…';
      try {
        image = await readCardImage(file);
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message;
        return;
      }
      if (!d.open) return;
      renderImageField();
      update();
    }

    form.addEventListener('input', event => {
      if (event.target.name === 'type') type = event.target.value;
      if (event.target.name === 'image-on') imageOn = event.target.value;
      update();
    });
    field.addEventListener('click', event => {
      if (event.target.closest('#card-image-pick')) fileInput.click();
      if (event.target.closest('#card-image-remove')) {
        image = null;
        imageOn = 'question';
        renderImageField();
        update();
      }
    });
    fileInput.onchange = () => {
      if (fileInput.files[0]) void useImage(fileInput.files[0]);
      fileInput.value = '';
    };
    // Pegar una captura en cualquier parte del formulario la añade como imagen; el texto se pega normal.
    form.addEventListener('paste', event => {
      const file = [...(event.clipboardData?.files ?? [])].find(item => item.type.startsWith('image/'));
      if (!file) return;
      event.preventDefault();
      void useImage(file);
    });
    renderImageField();
    update();

    form.onsubmit = event => {
      event.preventDefault();
      if (!card && state.cards.length >= MAX_CARDS) {
        toast(`Tu espacio admite hasta ${MAX_CARDS} tarjetas.`);
        return;
      }
      const next = {
        ...draft(),
        id: card?.id ?? crypto.randomUUID()
      };
      if (!validateCards([next])) {
        status.textContent = type === 'cloze' && !hasGap(next.question) ?
          'Marca al menos un hueco con dobles llaves: {{así}}.' : 'Completa el tema, la pregunta y la respuesta.';
        return;
      }
      const clean = normalizeCard(next);
      const index = card ? state.cards.findIndex(item => item.id === card.id) : -1;
      if (index >= 0) state.cards[index] = clean;
      else state.cards.push(clean);
      void persist();
      d.close();
      if (onSaved) onSaved(clean);
      else render();
      toast(card ? 'Tarjeta actualizada.' : 'Tu nueva idea ya está en la colección.');
    };
    return d;
  }

  function removeCards(ids) {
    state.cards = state.cards.filter(card => !ids.has(card.id));
    state.progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !ids.has(id)));
    state.reviews = withoutCards(state.reviews, ids);
    if (!state.cards.some(card => card.topic === state.study.topic)) state.study.topic = null;
    void persist();
    render();
  }

  function deleteCard(id) {
    const card = state.cards.find(item => item.id === id);
    if (!card) return;
    const d = openDialog('¿Eliminar esta tarjeta?', `
      <p>«${esc(cardSummary(card).question)}»</p>
      <p class="tiny">Se borrará de este navegador junto con su calendario de repaso. No se puede deshacer.</p>
      <div class="modal-actions">
        <button class="button subtle" id="keep-card">Conservar</button>
        <button class="button danger-solid" id="confirm-delete-card">${icon('trash')} Eliminar tarjeta</button>
      </div>`);
    d.querySelector('#keep-card').onclick = () => d.close();
    d.querySelector('#confirm-delete-card').onclick = () => {
      removeCards(new Set([id]));
      d.close();
      toast('Tarjeta eliminada.');
    };
  }

  // Un tema es la etiqueta que comparten sus tarjetas: renombrarlo o eliminarlo actúa sobre todas.
  function editTopic(name) {
    const count = state.cards.filter(card => card.topic === name).length;
    if (!count) return;
    const d = openDialog('Cuida este tema.', `
      <form id="topic-form">
        <label class="form-field">Nombre del tema<input name="topic" maxlength="80" value="${esc(name)}" required></label>
        <p class="tiny">Si usas el nombre de otro tema, sus tarjetas se juntan.</p>
        <div class="modal-actions">
          <button class="text-button danger" id="delete-topic" type="button">${icon('trash')} Eliminar tema y sus ${count} tarjetas</button>
          <button class="button primary" type="submit">${icon('check')} Guardar nombre</button>
        </div>
      </form>`);
    d.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const next = new FormData(event.target).get('topic').trim();
      if (!next) return;
      state.cards = state.cards.map(card => card.topic === name ? {
        ...card,
        topic: next
      } : card);
      if (state.study.topic === name) state.study.topic = next;
      state.tables = renameTopic(state.tables, name, next);
      void persist();
      d.close();
      render();
      toast('Tema actualizado.');
    };
    const remove = d.querySelector('#delete-topic');
    remove.onclick = () => {
      if (remove.dataset.armed !== 'true') {
        remove.dataset.armed = 'true';
        remove.innerHTML = `${icon('trash')} Sí, eliminar ${count} tarjetas para siempre`;
        return;
      }
      removeCards(new Set(state.cards.filter(card => card.topic === name).map(card => card.id)));
      d.close();
      toast('Tema eliminado.');
    };
  }

  // Repartir un tema en secciones: se marcan varias tarjetas y se les pone (o se les quita) la
  // sección de una vez. El diálogo sigue abierto para repetirlo con otras; cada paso se guarda.
  function topicSections(name) {
    if (!state.cards.some(card => card.topic === name)) return null;
    const d = openDialog('Reparte este tema en secciones.', `
      <form id="sections-form">
        <p class="tiny">Marca tarjetas de «${esc(name)}» y ponles una sección. Repítelo con otras: cada paso se guarda.</p>
        <div class="pick-chips" id="section-chips"></div>
        <div class="pick-list tall" id="section-cards"></div>
        <label class="form-field">Sección para las marcadas
          <input name="section" maxlength="80" list="bulk-section-options" placeholder="Por ejemplo, Claves y relaciones" autocomplete="off">
          <datalist id="bulk-section-options"></datalist>
        </label>
        <p id="sections-status" class="tiny" role="status"></p>
        <div class="modal-actions">
          <button type="button" class="text-button form-switch" id="clear-section">${icon('minus')} Quitar su sección</button>
          <button class="button primary" type="submit">${icon('check')} Poner sección</button>
        </div>
      </form>`, 'sections-dialog');
    const form = d.querySelector('form');
    const status = d.querySelector('#sections-status');
    const list = d.querySelector('#section-cards');
    const own = () => state.cards.filter(card => card.topic === name);
    const marked = () => new Set([...list.querySelectorAll('input:checked')].map(input => input.value));
    let changed = false;

    function draw(keep = new Set()) {
      const cards = own();
      const sections = sectionsOf(state.cards, name);
      const loose = cards.filter(card => !card.section).length;
      d.querySelector('#section-chips').innerHTML = `
        <span class="tiny">Marcar:</span>
        ${loose ? `<button type="button" data-pick="">Sin sección · ${loose}</button>` : ''}
        ${sections.map(section => `<button type="button" data-pick="${esc(section.name)}">${esc(section.name)} · ${section.count}</button>`).join('')}
        <button type="button" data-pick-all>Todas</button>
        <button type="button" data-pick-none>Ninguna</button>`;
      list.innerHTML = cards.map(card => `
        <label class="pick"><input type="checkbox" name="card" value="${esc(card.id)}" data-section="${esc(card.section ?? '')}" ${keep.has(card.id) ? 'checked' : ''}><span>${cardLine(card).question}</span><small>${esc(card.section ?? 'sin sección')}</small></label>`).join('');
      d.querySelector('#bulk-section-options').innerHTML = sections.map(section => `<option value="${esc(section.name)}">`).join('');
    }

    function apply(section) {
      const ids = marked();
      if (!ids.size) {
        status.textContent = 'Marca al menos una tarjeta.';
        return;
      }
      state.cards = assignSection(state.cards, ids, section).map(normalizeCard);
      changed = true;
      void persist();
      form.section.value = '';
      draw();
      const count = ids.size === 1 ? '1 tarjeta' : `${ids.size} tarjetas`;
      status.textContent = section ? `${count} en «${section}».` : `${count} sin sección.`;
    }

    d.querySelector('#section-chips').onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      list.querySelectorAll('input').forEach(input => {
        input.checked = 'pickAll' in button.dataset ? true : 'pickNone' in button.dataset ? false : input.dataset
          .section === button.dataset.pick;
      });
      status.textContent = '';
    };
    form.onsubmit = event => {
      event.preventDefault();
      const section = form.section.value.trim();
      if (!section) {
        status.textContent = 'Escribe el nombre de la sección.';
        return;
      }
      apply(section);
    };
    d.querySelector('#clear-section').onclick = () => apply('');
    // La pantalla de detrás se pone al día una vez, al cerrar.
    d.addEventListener('close', () => {
      if (changed) render();
    }, {
      once: true
    });
    draw();
    return d;
  }

  // Importar añade tarjetas: acepta una lista de tarjetas o un temario completo, del que salen
  // también los mapas de cada módulo. Nunca pisa una tarjeta existente ni su calendario.
  function importCards() {
    const exampleIds = new Set(examples.map(card => card.id));
    const d = openDialog('Trae tus propias tarjetas.', `
      <p>Elige un archivo JSON: una lista de tarjetas (<code>topic</code>, <code>question</code>, <code>answer</code> y, si quieres, <code>code</code>) o un temario completo con módulos y lecciones.</p>
      <p class="tiny">Se añaden a tu colección. Las tarjetas que ya tienes y su calendario se conservan.</p>
      <label class="form-field">Archivo<input type="file" id="cards-file" accept=".json,application/json"></label>
      <p id="import-message" role="status"></p>
      <div id="import-options"></div>
      <div class="modal-actions">
        <button type="button" class="text-button form-switch" id="to-paste">${icon('paste')} ¿Las tienes en texto? Pégalas</button>
        <button class="button primary" id="confirm-import" disabled>Añadir tarjetas</button>
      </div>`);
    d.querySelector('#to-paste').onclick = () => {
      d.close();
      pasteCards();
    };
    const message = d.querySelector('#import-message');
    const options = d.querySelector('#import-options');
    const confirm = d.querySelector('#confirm-import');
    let pending = null,
      importVersion = 0;
    d.addEventListener('close', () => {
      importVersion++;
    }, {
      once: true
    });
    d.querySelector('input').onchange = async event => {
      const version = ++importVersion;
      pending = null;
      confirm.disabled = true;
      options.innerHTML = '';
      try {
        const file = event.target.files[0];
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) throw new Error('El archivo debe pesar menos de 3 MB.');
        const data = JSON.parse(await file.text());
        const syllabus = isSyllabus(data);
        const source = syllabus ? cardsFromSyllabus(data) : {
          cards: cardsFromList(data, () => crypto.randomUUID())
        };
        if (!validateCards(source.cards)) throw new Error(
          `Revisa el formato: entre 1 y ${MAX_CARDS} tarjetas, con tema, pregunta y respuesta completos.`);
        if (version !== importVersion || !d.open) return;
        const taken = new Set(state.cards.map(card => card.id));
        // De un temario ya importado solo entra lo nuevo; en una lista suelta, un identificador
        // repetido recibe otro para no confundirse con la tarjeta existente.
        const cards = (syllabus ? source.cards.filter(card => !taken.has(card.id)) : source.cards.map(card => taken.has(
          card.id) ? {
          ...card,
          id: crypto.randomUUID()
        } : card)).map(normalizeCard);
        const titles = new Set(state.diagrams.map(diagram => diagram.title));
        const maps = syllabus ? diagramsFromSyllabus(data, () => crypto.randomUUID()).filter(diagram => !titles.has(
          diagram.title)) : [];
        const leftovers = state.cards.filter(card => exampleIds.has(card.id));
        // Las tarjetas de un temario importado antes de existir las secciones reciben la suya
        // (la lección de la que salieron); una sección puesta a mano no se toca.
        const lessons = new Map(syllabus ? source.cards.filter(card => card.section).map(card => [card.id, card
          .section]) : []);
        const sections = new Map(state.cards.filter(card => !card.section && lessons.has(card.id)).map(card => [card.id,
          lessons.get(card.id)
        ]));
        if (!cards.length && !maps.length && !sections.size) throw new Error('Ya tienes todo lo que trae este archivo.');
        pending = {
          cards,
          maps,
          leftovers,
          sections
        };
        const parts = syllabus ?
          `${source.counts.flashcards} del temario, ${source.counts.exercises} ejercicios y ${source.counts.glossary} términos del glosario` :
          (topicsOf(cards).length === 1 ? '1 tema' : `${topicsOf(cards).length} temas`);
        message.textContent = `${cards.length} tarjetas nuevas (${parts}).${sections.size ? ` ${sections.size} que ya tenías reciben su sección.` : ''}`;
        confirm.textContent = cards.length || !sections.size ? 'Añadir tarjetas' : 'Poner las secciones';
        options.innerHTML = `
          ${maps.length ? `<label class="restore-consent"><input type="checkbox" id="import-maps" checked> Añadir también ${maps.length} mapas a Diagramas, uno por módulo.</label>` : ''}
          ${leftovers.length ? `<label class="restore-consent"><input type="checkbox" id="drop-examples" checked> Quitar las ${leftovers.length} tarjetas de ejemplo.</label>` : ''}`;
        confirm.disabled = false;
      } catch (error) {
        if (version !== importVersion || !d.open) return;
        message.textContent = error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message;
      }
    };
    confirm.onclick = () => {
      if (!pending) return;
      const dropExamples = Boolean(d.querySelector('#drop-examples')?.checked);
      const withMaps = Boolean(d.querySelector('#import-maps')?.checked);
      const kept = dropExamples ? state.cards.filter(card => !exampleIds.has(card.id)) : state.cards;
      if (kept.length + pending.cards.length > MAX_CARDS) {
        message.textContent =
          `Tu espacio admite hasta ${MAX_CARDS} tarjetas: tendrías ${kept.length + pending.cards.length}. Elimina algún tema antes.`;
        return;
      }
      const maps = withMaps ? pending.maps.slice(0, Math.max(0, MAX_CUSTOM_DIAGRAMS - state.diagrams.length)) : [];
      const diagrams = [...state.diagrams, ...maps];
      if (maps.length && !validDiagramCollection(diagrams)) {
        message.textContent = 'Los mapas de este archivo no se pudieron leer. Desmarca la casilla para importar solo las tarjetas.';
        return;
      }
      if (dropExamples) {
        state.progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !exampleIds.has(id)));
        state.reviews = withoutCards(state.reviews, exampleIds);
        if (!kept.some(card => card.topic === state.study.topic)) state.study.topic = null;
      }
      state.cards = [...kept.map(card => pending.sections.has(card.id) && !card.section ? {
        ...card,
        section: pending.sections.get(card.id)
      } : card), ...pending.cards];
      state.diagrams = diagrams;
      void persist();
      d.close();
      render();
      const skipped = withMaps ? pending.maps.length - maps.length : 0;
      toast(!pending.cards.length && !maps.length ? `${pending.sections.size} tarjetas ya tienen su sección.` : `${pending.cards.length} tarjetas añadidas${maps.length ? ` y ${maps.length} mapas` : ''}.${skipped ? ` ${skipped} mapas no cabían: el límite es ${MAX_CUSTOM_DIAGRAMS}.` : ''}`);
    };
  }

  // Pegar varias tarjetas a la vez: de tus apuntes, de una lista o de dos columnas de una hoja de
  // cálculo. La vista previa enseña qué saldrá antes de guardar nada.
  function pasteCards() {
    const exampleIds = new Set(examples.map(card => card.id));
    const leftovers = state.cards.filter(card => exampleIds.has(card.id)).length;
    const d = openDialog('Pega varias tarjetas a la vez.', `
      <form id="paste-form" class="paste-form" novalidate>
        <label class="form-field">Tema <span class="tiny">Para las que no traigan el suyo</span>
          <input name="topic" maxlength="80" list="paste-topics" placeholder="Por ejemplo, Bases de datos" value="${esc(state.study.topic ?? '')}">
          <datalist id="paste-topics">${topicsOf(state.cards).map(topic => `<option value="${esc(topic.name)}">`).join('')}</datalist>
        </label>
        <label class="form-field">Tus tarjetas
          <textarea name="text" rows="10" spellcheck="false" placeholder="${esc(PASTE_EXAMPLE)}"></textarea>
        </label>
        <details class="import-details paste-help">
          <summary>Formatos que entiendo</summary>
          <ul>
            <li><strong>Una por línea:</strong> la pregunta y la respuesta separadas con <code>|</code>, <code>::</code> o un tabulador. Dos columnas copiadas de una hoja de cálculo valen tal cual; con tres, la primera es el tema.</li>
            <li><strong>En bloques:</strong> la pregunta en una línea y la respuesta debajo, en las líneas que quieras. Deja una línea en blanco entre tarjetas. También con <code>P:</code> y <code>R:</code>.</li>
            <li><strong>Temas:</strong> una línea <code># Bases de datos</code> o <code>Tema: Bases de datos</code> cambia el tema de las que siguen.</li>
            <li><strong>Secciones:</strong> una línea <code>## Claves</code> o <code>Sección: Claves</code> abre una parte del tema, para repasarla por separado.</li>
            <li><strong>Huecos:</strong> una línea con <code>{{…}}</code> es una tarjeta de rellenar el hueco. Las fórmulas van entre <code>$…$</code>.</li>
            <li>Las viñetas (<code>-</code>, <code>1.</code>) se ignoran: sirve una lista de tus apuntes o la que te prepare otra persona.</li>
          </ul>
        </details>
        <section class="paste-preview" id="paste-preview" aria-live="polite"></section>
        ${leftovers ? `<label class="restore-consent"><input type="checkbox" name="drop-examples" checked> Quitar las ${leftovers} tarjetas de ejemplo.</label>` : ''}
        <p id="paste-status" class="tiny" role="status"></p>
        <div class="modal-actions"><button class="button primary" type="submit" disabled>${icon('plus')} Añadir tarjetas</button></div>
      </form>`, 'paste-dialog');
    const form = d.querySelector('form');
    const preview = d.querySelector('#paste-preview');
    const status = d.querySelector('#paste-status');
    const submit = form.querySelector('[type=submit]');
    let ready = [],
      timer = 0;

    function read() {
      const text = form.text.value;
      const topic = form.topic.value.trim();
      const {
        cards,
        problems
      } = cardsFromText(text, {
        topic
      });
      const repeated = findDuplicates(cards, state.cards);
      const fresh = cards.filter((_, index) => !repeated.has(index));
      const lines = text.replace(/\r\n?/g, '\n').split('\n');
      const untitled = fresh.filter(card => !card.topic).length;
      ready = untitled ? [] : fresh;
      status.textContent = '';
      submit.disabled = !ready.length;
      submit.innerHTML = `${icon('plus')} ${ready.length ? `Añadir ${ready.length === 1 ? '1 tarjeta' : `${ready.length} tarjetas`}` : 'Añadir tarjetas'}`;
      if (!text.trim()) {
        preview.innerHTML = '';
        return;
      }
      const topics = new Set(fresh.map(card => card.topic || '—'));
      const notes = [
        `<strong>${fresh.length === 1 ? '1 tarjeta' : `${fresh.length} tarjetas`}</strong>${fresh.length ? ` en ${topics.size === 1 ? '1 tema' : `${topics.size} temas`}` : ''}`,
        repeated.size ? `${repeated.size === 1 ? '1 ya la tenías' : `${repeated.size} ya las tenías`}: no se repiten` : '',
        untitled ? `<span class="paste-warn">${untitled === 1 ? '1 necesita' : `${untitled} necesitan`} un tema: escríbelo arriba</span>` : '',
        problems.length ? `<span class="paste-warn">${problems.length === 1 ? '1 línea por revisar' : `${problems.length} líneas por revisar`}</span>` : ''
      ].filter(Boolean);
      const shown = cards.slice(0, 40);
      preview.innerHTML = `
        <p class="paste-summary">${notes.join(' · ')}</p>
        ${problems.length ? `<ul class="paste-problems">${problems.slice(0, 8).map(problem => `<li><span class="tag">Línea ${problem.line}</span> ${esc(problem.reason)} <q>${esc(shorten(lines[problem.line - 1]?.trim() ?? '', 70))}</q></li>`).join('')}</ul>` : ''}
        ${shown.length ? `<ol class="paste-cards">${shown.map((card, index) => {
          const line = cardLine(card);
          return `<li class="${repeated.has(index) ? 'is-repeated' : ''}"><span class="paste-topic">${esc(card.topic || 'Sin tema')}${card.section ? ` · ${esc(card.section)}` : ''}${repeated.has(index) ? ' · ya la tienes' : ''}</span><strong>${line.question}</strong><small>${line.answer}</small></li>`;
        }).join('')}</ol>${cards.length > shown.length ? `<p class="tiny">Y ${cards.length - shown.length} más.</p>` : ''}` : ''}`;
    }

    form.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(read, 120);
    });
    // Ctrl+Intro añade las tarjetas sin salir del texto.
    form.text.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    form.onsubmit = event => {
      event.preventDefault();
      clearTimeout(timer);
      read();
      if (!ready.length) {
        status.textContent = form.text.value.trim() ? 'Revisa el tema o las líneas marcadas.' : 'Pega o escribe tus tarjetas.';
        return;
      }
      const dropExamples = Boolean(form.elements['drop-examples']?.checked);
      const kept = dropExamples ? state.cards.filter(card => !exampleIds.has(card.id)) : state.cards;
      if (kept.length + ready.length > MAX_CARDS) {
        status.textContent =
          `Tu espacio admite hasta ${MAX_CARDS} tarjetas: tendrías ${kept.length + ready.length}. Pega menos o elimina algún tema antes.`;
        return;
      }
      const added = ready.map(({
        topic,
        section,
        question,
        answer,
        type
      }) => normalizeCard({
        id: crypto.randomUUID(),
        topic,
        section,
        question,
        answer,
        type
      }));
      if (!validateCards(added)) {
        status.textContent = 'Alguna tarjeta no se pudo leer. Revisa las líneas marcadas.';
        return;
      }
      if (dropExamples) {
        state.progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !exampleIds.has(id)));
        state.reviews = withoutCards(state.reviews, exampleIds);
        if (!kept.some(card => card.topic === state.study.topic)) state.study.topic = null;
      }
      state.cards = [...kept, ...added];
      void persist();
      d.close();
      render();
      toast(added.length === 1 ? 'Tarjeta añadida.' : `${added.length} tarjetas añadidas.`);
    };
    form.text.focus();
    return d;
  }

  // Una mesa reúne temas de tarjetas, mapas y postales bajo un nombre. El formulario sirve para
  // crearla y para cambiarla; quitarla no borra nada de lo que reunía.
  function tableForm(table = null, {
    onSaved,
    onRemoved
  } = {}) {
    if (!table && state.tables.length >= MAX_TABLES) {
      toast(`Puedes tener hasta ${MAX_TABLES} mesas. Quita alguna para hacer sitio.`);
      return null;
    }
    const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
    const option = (group, value, label, note) => `
      <label class="pick"><input type="checkbox" name="${group}" value="${esc(value)}" ${table?.[group].includes(value) ? 'checked' : ''}><span>${esc(label)}</span><small>${esc(note)}</small></label>`;
    const group = (legend, items, empty) => `
      <fieldset class="pick-field"><legend>${legend}</legend>${items.length ? `<div class="pick-list">${items.join('')}</div>` : `<p class="tiny">${empty}</p>`}</fieldset>`;
    const maps = [...exampleDiagrams, ...state.diagrams];
    const d = openDialog(table ? 'Cuida esta mesa.' : 'Una mesa para una materia.', `
      <form id="table-form">
        <label class="form-field">Nombre de la mesa<input name="name" maxlength="${MAX_TABLE_NAME}" placeholder="Por ejemplo, Machine Learning" value="${esc(table?.name ?? '')}" autocomplete="off" required></label>
        <p class="tiny">Elige sus temas. Los mapas de esos temas y las postales que los siguen entran solos; abajo puedes añadir otros. La mesa solo reúne: nada se mueve ni se copia.</p>
        ${group('Temas de tarjetas', topicsOf(state.cards).map(topic => option('topics', topic.name, topic.name, plural(topic.count, 'tarjeta', 'tarjetas'))), 'Todavía no tienes tarjetas.')}
        ${group('Otros mapas', maps.map(map => option('diagrams', map.id, map.title, map.type === 'image' ? 'imagen' : plural(map.nodes?.length ?? 0, 'idea', 'ideas'))), 'Todavía no tienes mapas.')}
        ${group('Otras postales de Hope', state.goals.map(goal => option('goals', goal.id, goal.title, goal.achieved ? 'cumplida' : 'en camino')), 'Todavía no has escrito ninguna postal.')}
        <div class="modal-actions">
          ${table ? `<button class="text-button danger form-switch" id="delete-table" type="button">${icon('trash')} Quitar esta mesa</button>` : ''}
          <button class="button primary" type="submit">${icon('check')} ${table ? 'Guardar mesa' : 'Crear mesa'}</button>
        </div>
      </form>`, 'table-dialog');
    const form = d.querySelector('form');
    form.onsubmit = event => {
      event.preventDefault();
      const data = new FormData(form);
      const fields = {
        name: data.get('name'),
        topics: data.getAll('topics'),
        diagrams: data.getAll('diagrams'),
        goals: data.getAll('goals')
      };
      let next;
      try {
        next = table ? updateTable(table, fields) : createTable(fields, crypto.randomUUID());
      } catch (error) {
        toast(error.message);
        return;
      }
      state.tables = table ? state.tables.map(item => item.id === table.id ? next : item) : [...state.tables, next];
      void persist();
      d.close();
      onSaved?.(next);
      render();
      toast(table ? 'Mesa actualizada.' : 'Tu mesa ya está puesta.');
    };
    const remove = d.querySelector('#delete-table');
    if (remove) remove.onclick = () => {
      if (remove.dataset.armed !== 'true') {
        remove.dataset.armed = 'true';
        // Lo que es suyo (listas y moodboard) se va con ella; lo que solo reúne, se queda.
        const lists = table.lists?.length ?? 0;
        const images = table.moodboard?.length ?? 0;
        const own = [lists ? (lists === 1 ? 'su lista' : `sus ${lists} listas`) : '', images ? 'su moodboard' : '']
          .filter(Boolean).join(' y ');
        remove.innerHTML = own ? `${icon('trash')} Sí, quitarla con ${own} (lo demás se queda)` :
          `${icon('trash')} Sí, quitarla (su contenido se queda)`;
        return;
      }
      state.tables = removeTable(state.tables, table.id);
      void persist();
      d.close();
      onRemoved?.(table);
      render();
      toast('Mesa quitada. Tus tarjetas, mapas y postales siguen donde estaban.');
    };
    if (!table) form.name.focus();
    return d;
  }

  // Una lista de pasos dentro de una mesa. Se crea pegando el texto tal cual (de un chat, de tus
  // apuntes) y se edita como texto: los pasos que no cambian conservan lo hecho y su tarjeta.
  function listForm(table, list = null) {
    if (!list && (table.lists?.length ?? 0) >= MAX_LISTS) {
      toast(`Una mesa admite hasta ${MAX_LISTS} listas.`);
      return null;
    }
    const d = openDialog(list ? 'Cuida esta lista.' : 'Una lista para avanzar paso a paso.', `
      <form id="list-form">
        <label class="form-field">Nombre de la lista<input name="name" maxlength="${LIST_LIMITS.name}" placeholder="Por ejemplo, Mejorar mis proyectos" value="${esc(list?.name ?? '')}" autocomplete="off" required></label>
        <label class="form-field">Los pasos <span class="tiny">Pega la lista tal cual. Las líneas con casilla (□, [ ], [x]) son pasos; los títulos (A., Nivel 1, ## Título) los agrupan; lo demás se ignora.</span>
          <textarea name="text" rows="10" spellcheck="false" placeholder="${esc(LIST_EXAMPLE)}">${esc(list ? listToText(list) : '')}</textarea>
        </label>
        <section class="paste-preview" id="list-preview" aria-live="polite"></section>
        <p id="list-status" class="tiny" role="status"></p>
        <div class="modal-actions">
          ${list ? `<button class="text-button danger form-switch" id="delete-list" type="button">${icon('trash')} Borrar esta lista</button>` : ''}
          <button class="button primary" type="submit">${icon('check')} ${list ? 'Guardar lista' : 'Crear lista'}</button>
        </div>
      </form>`, 'paste-dialog');
    const form = d.querySelector('form');
    const preview = d.querySelector('#list-preview');
    const status = d.querySelector('#list-status');
    let timer = 0;

    function read() {
      const parsed = listFromText(form.text.value);
      status.textContent = '';
      if (!form.text.value.trim()) {
        preview.innerHTML = '';
        return parsed;
      }
      const groups = new Set(parsed.items.map(item => item.group));
      const done = parsed.items.filter(item => item.done).length;
      const notes = [
        `<strong>${parsed.items.length === 1 ? '1 paso' : `${parsed.items.length} pasos`}</strong>${groups.size > 1 ? ` en ${groups.size} grupos` : ''}`,
        done ? `${done} ya ${done === 1 ? 'hecho' : 'hechos'}` : '',
        parsed.ignored ? `${parsed.ignored === 1 ? '1 línea no es un paso' : `${parsed.ignored} líneas no son pasos`}: se ignoran` : '',
        parsed.cut ? `<span class="paste-warn">${parsed.cut} no caben</span>` : ''
      ].filter(Boolean);
      const shown = parsed.items.slice(0, 60);
      preview.innerHTML = `
        <p class="paste-summary">${notes.join(' · ')}</p>
        ${shown.length ? `<ol class="paste-cards">${shown.map(item => `<li><span class="paste-topic">${esc(item.group || 'Sin grupo')}${item.done ? ' · hecho' : ''}</span><strong>${inlineCode(item.text)}</strong></li>`).join('')}</ol>${parsed.items.length > shown.length ? `<p class="tiny">Y ${parsed.items.length - shown.length} más.</p>` : ''}` : ''}`;
      return parsed;
    }

    form.addEventListener('input', event => {
      if (event.target.name !== 'text') return;
      clearTimeout(timer);
      timer = setTimeout(read, 120);
    });
    form.onsubmit = event => {
      event.preventDefault();
      clearTimeout(timer);
      const parsed = read();
      const name = form.name.value.trim();
      if (!parsed.items.length) {
        status.textContent = 'Pega o escribe al menos un paso.';
        return;
      }
      const next = createList(name, mergeItems(list?.items ?? [], parsed.items, () => crypto.randomUUID()), list?.id ??
        crypto.randomUUID());
      if (!next.name || !validLists([next])) {
        status.textContent = next.name ? 'Algún paso no se pudo leer.' : 'Ponle un nombre a la lista.';
        return;
      }
      state.tables = setList(state.tables, table.id, next);
      void persist();
      d.close();
      render();
      toast(list ? 'Lista actualizada.' : 'Tu lista ya está en la mesa.');
    };
    const remove = d.querySelector('#delete-list');
    if (remove) remove.onclick = () => {
      if (remove.dataset.armed !== 'true') {
        remove.dataset.armed = 'true';
        remove.innerHTML = `${icon('trash')} Sí, borrarla para siempre`;
        return;
      }
      state.tables = removeList(state.tables, table.id, list.id);
      void persist();
      d.close();
      render();
      toast('Lista borrada.');
    };
    read();
    (list ? form.text : form.name).focus();
    return d;
  }

  return {
    help,
    settings,
    search,
    cardForm,
    deleteCard,
    editTopic,
    importCards,
    pasteCards,
    tableForm,
    topicSections,
    listForm
  };
}
