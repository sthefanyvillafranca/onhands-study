import {
  icon,
  escapeHTML as esc,
  toast,
  openDialog
} from '../ui.js';
import {
  recordAnswer
} from '../core/stats.js';
import {
  reviewOf,
  logReview
} from '../core/reviews.js';
import {
  diagrams as exampleDiagrams
} from '../data/content.js';
import {
  cardContent,
  cardLine,
  isCloze
} from './card-content.js';
import {
  mountStats
} from './stats.js';
import {
  mountKnowledgeSky
} from './knowledge-sky.js';
import {
  tableContents
} from '../core/tables.js';
import {
  localDay,
  planDay,
  summarize,
  topicsOf,
  sectionsOf,
  schedule,
  createSession,
  revealCard,
  gradeCard,
  undoGrade,
  intervalLabel,
  dueLabel
} from '../core/study.js';

// La pestaña elegida y la estrella del cielo sobreviven a los redibujados que siguen a crear o
// editar una tarjeta.
let lastTab = 'study',
  lastStar = null,
  // La mesa cuyo cielo se está viendo; vacío, todo el cielo.
  lastSkyTable = '';
const TABS = ['study', 'cards', 'stats', 'sky'];

// Otras vistas pueden abrir una pestaña concreta: #/flashcards?tab=sky&tema=SQL. El enlace se
// lee una vez y se limpia, para que volver a dibujar no lo repita.
function readLink() {
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  if (!params.size) return;
  if (TABS.includes(params.get('tab'))) lastTab = params.get('tab');
  if (params.get('tema')) lastStar = `topic:${params.get('tema')}`;
  if (params.has('mesa')) {
    lastSkyTable = params.get('mesa');
    lastStar = null;
  }
  history.replaceState(null, '', '#/flashcards');
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const normalize = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function mountFlashcards(container, {
  bus,
  state,
  persist,
  help,
  dialogs,
  exportCards
}) {
  readLink();
  let tab = lastTab,
    sky = null,
    session = null,
    historyBefore = null,
    busy = false,
    disposed = false,
    timeout, filter = '';
  const abort = new AbortController();
  const listen = (target, type, handler) => target.addEventListener(type, handler, {
    signal: abort.signal
  });
  const $ = selector => container.querySelector(selector);
  // La mesa cuyos temas se repasan juntos, si se eligió una en el selector y no un tema.
  const mesa = () => state.study.topic === null ? state.tables.find(item => item.id === state.study.table) ??
    null : null;
  // El tema elegido: un nombre, la lista de temas de una mesa o null para todos.
  const topic = () => {
    const table = mesa();
    return table ? tableContents(table, {
      cards: state.cards,
      diagrams: [],
      goals: []
    }).topics : state.study.topic;
  };
  const newLimit = () => state.preferences.newPerDay;
  // La sección elegida solo cuenta mientras alguna tarjeta del tema la lleve.
  const sections = () => typeof topic() === 'string' ? sectionsOf(state.cards, topic()) : [];
  const section = () => sections().some(item => item.name === state.study.section) ? state.study.section : null;
  const inScope = card => {
    const chosen = topic();
    return chosen === null || (Array.isArray(chosen) ? chosen.includes(card.topic) : card.topic === chosen);
  };
  const scope = () => state.cards.filter(card => inScope(card) && (section() ===
    null || card.section === section()));
  const blocked = () => busy || Boolean(document.querySelector('dialog[open]'));
  // La idea de la que nació una tarjeta, si su mapa y su idea siguen existiendo.
  const linkedIdea = card => {
    if (!card?.link) return null;
    const diagram = [...exampleDiagrams, ...state.diagrams].find(item => item.id === card.link.diagram);
    const node = diagram?.nodes?.find(item => item.id === card.link.node);
    return node ? {
      diagram,
      node
    } : null;
  };

  container.innerHTML = `
    <div class="page-heading compact">
      <div>
        <p class="eyebrow">RECUERDA. REVELA. APRENDE.</p>
        <h1>Una idea a la vez.</h1>
        <p>Cada tarjeta vuelve justo cuando empiezas a olvidarla.</p>
      </div>
      <div class="heading-actions">
        <button class="button subtle" id="paste-cards">${icon('paste')} Pegar varias</button>
        <button class="button subtle" id="add-card">${icon('plus')} Nueva tarjeta</button>
        <button class="icon-button" id="flash-help" aria-label="Ayuda de flashcards">${icon('help')}</button>
      </div>
    </div>
    <div class="study-toolbar">
      <div class="segmented study-tabs" role="tablist" aria-label="Vista de flashcards">
        <button role="tab" data-tab="study" id="tab-study">Estudiar</button>
        <button role="tab" data-tab="cards" id="tab-cards">Mis tarjetas</button>
        <button role="tab" data-tab="stats" id="tab-stats">Progreso</button>
        <button role="tab" data-tab="sky" id="tab-sky">Cielo</button>
      </div>
      <label class="select-wrap topic-select">${icon('cards')}<span class="select-label">Tema</span><select id="topic-select" aria-label="Tema que quieres estudiar"></select></label>
      <label class="select-wrap topic-select sky-table-select" hidden>${icon('home')}<span class="select-label">Cielo</span><select id="sky-table-select" aria-label="Qué parte del cielo ver"></select></label>
      <label class="select-wrap topic-select section-select" hidden>${icon('leaf')}<span class="select-label">Sección</span><select id="section-select" aria-label="Sección del tema"></select></label>
      <div class="study-tools">
        <button class="icon-button" id="import-cards" aria-label="Importar tarjetas" title="Importar JSON">${icon('upload')}</button>
        <button class="icon-button" id="export-cards" aria-label="Exportar tarjetas" title="Exportar JSON">${icon('download')}</button>
        <button class="icon-button" id="focus-study" aria-label="Modo concentración" aria-pressed="false" title="Modo concentración">${icon('expand')}</button>
      </div>
    </div>
    <div class="study-area" id="study-panel" role="tabpanel" aria-labelledby="tab-study">
      <div class="study-progress"><span id="study-count"></span><span class="study-progress-side"><button class="text-button undo-button" id="undo-grade" hidden>${icon('repeat')} Deshacer <kbd>Z</kbd></button><span id="study-mode"></span></span></div>
      <div class="progress-track"><i id="study-bar"></i></div>
      <div class="card-stack" id="card-stack"></div>
      <div class="study-actions" id="study-actions"></div>
      <p class="study-hint" id="study-hint" aria-live="polite"></p>
    </div>
    <div class="cards-panel" id="cards-panel" role="tabpanel" aria-labelledby="tab-cards" hidden>
      <label class="command-input cards-filter">${icon('search')}<input id="cards-filter" placeholder="Busca en tus tarjetas…" autocomplete="off" maxlength="100" aria-label="Buscar en tus tarjetas"></label>
      <div id="cards-list"></div>
    </div>
    <div class="stats-panel" id="stats-panel" role="tabpanel" aria-labelledby="tab-stats" hidden></div>
    <div class="knowledge-panel" id="sky-panel" role="tabpanel" aria-labelledby="tab-sky" hidden></div>`;

  function begin(mode = 'due', extraNew = 0) {
    const queue = mode === 'free' ? scope().map(card => card.id) : planDay(state.cards, state.progress, localDay(), {
      topic: topic(),
      section: section(),
      newLimit: newLimit(),
      extraNew
    }).queue;
    session = createSession(queue, mode);
  }

  function renderTopics() {
    const day = localDay();
    const option = (value, name) => {
      const summary = summarize(state.cards, state.progress, day, value, null, newLimit());
      const note = summary.due ? `${summary.due} hoy` : plural(summary.total, 'tarjeta', 'tarjetas');
      return `<option value="${esc(value ?? '')}" ${!mesa() && value === topic() ? 'selected' : ''}>${esc(name)} · ${note}</option>`;
    };
    // Las mesas van primero: elegir una repasa todos sus temas juntos.
    const tables = state.tables.map(table => {
      const names = tableContents(table, {
        cards: state.cards,
        diagrams: [],
        goals: []
      }).topics;
      const summary = summarize(state.cards, state.progress, day, names, null, newLimit());
      return `<option value="" data-mesa="${esc(table.id)}" ${mesa()?.id === table.id ? 'selected' : ''}>Mesa · ${esc(table.name)} · ${summary.due ? `${summary.due} hoy` : plural(summary.total, 'tarjeta', 'tarjetas')}</option>`;
    }).join('');
    $('#topic-select').innerHTML = option(null, 'Todos los temas') + (tables ? `<optgroup label="Mesas">${tables}</optgroup><optgroup label="Temas">` : '') + topicsOf(state.cards).map(item => option(item.name,
      item.name)).join('') + (tables ? '</optgroup>' : '');
    // Un tema con secciones deja elegir una: el repaso y la lista se quedan en esa parte.
    $('#section-select').innerHTML = `<option value="">Todo el tema</option>${sections().map(item => {
      const summary = summarize(state.cards, state.progress, day, topic(), item.name, newLimit());
      return `<option value="${esc(item.name)}" ${item.name === section() ? 'selected' : ''}>${esc(item.name)} · ${summary.due ? `${summary.due} hoy` : plural(summary.total, 'tarjeta', 'tarjetas')}</option>`;
    }).join('')}`;
  }

  function renderDone() {
    const summary = summarize(state.cards, state.progress, localDay(), topic(), section(), newLimit());
    const stack = $('#card-stack');
    const actions = $('#study-actions');
    const hint = $('#study-hint');
    if (!summary.total) {
      stack.innerHTML = `<article class="flash-card complete-card"><span class="complete-icon">${icon('plus')}</span>
        <h2>${topic() === null ? 'Tu colección está vacía.' : Array.isArray(topic()) ? 'Esta mesa no tiene tarjetas.' : 'Este tema no tiene tarjetas.'}</h2>
        <p>Escribe tu primera pregunta o pega muchas de una vez, desde tus apuntes.</p>
        <div class="complete-actions">
          <button class="button primary" id="empty-add">${icon('plus')} Nueva tarjeta</button>
          <button class="button subtle" id="empty-paste">${icon('paste')} Pegar varias</button>
        </div></article>`;
      actions.innerHTML = '';
      hint.textContent = '';
      $('#empty-add').onclick = () => dialogs.cardForm();
      $('#empty-paste').onclick = () => dialogs.pasteCards();
      return;
    }
    const free = session.mode === 'free';
    const next = summary.nextDay ?
      `Tu próximo repaso es ${dueLabel({ due: summary.nextDay }, localDay())}: ${plural(summary.nextCount, 'tarjeta', 'tarjetas')}.` :
      'No hay repasos pendientes.';
    stack.innerHTML = `<article class="flash-card complete-card"><span class="complete-icon">${icon('check')}</span>
      <p class="eyebrow">${free ? 'PRÁCTICA TERMINADA' : 'HECHO POR HOY'}</p>
      <h2>${free ? 'Una vuelta más,<br>un poco más tuyo.' : session.total || summary.doneToday ? 'Un poco hoy.<br>Mucho mañana.' : 'Hoy no toca nada.'}</h2>
      <p>${next}</p>
      <div class="complete-actions">
        ${!free && summary.waitingNew ? `<button class="button primary" id="more-new">${icon('plus')} Aprender ${Math.min(newLimit(), summary.waitingNew)} nuevas más</button>` : ''}
        ${free && summary.due ? `<button class="button primary" id="back-due">${icon('play')} Volver al repaso de hoy</button>` : ''}
        <button class="button ${!free && summary.waitingNew || free && summary.due ? 'subtle' : 'primary'}" id="free-practice">${icon('repeat')} ${free ? 'Otra vuelta' : 'Práctica libre'}</button>
      </div></article>`;
    actions.innerHTML = '';
    hint.textContent = 'La práctica libre recorre todo el tema sin mover tu calendario. Cierra el puño o pulsa R para empezarla.';
    $('#free-practice').onclick = startFree;
    if ($('#more-new')) $('#more-new').onclick = () => {
      begin('due', newLimit());
      render();
    };
    if ($('#back-due')) $('#back-due').onclick = () => {
      begin();
      render();
    };
  }

  function renderStudy() {
    const card = state.cards.find(item => item.id === session.queue[0]);
    const free = session.mode === 'free';
    $('#study-count').textContent = session.total ? `${session.done} de ${session.total} ${free ? 'repasadas' : 'hoy'}` : '';
    $('#study-mode').textContent = free ? 'Práctica libre' : 'Repaso de hoy';
    $('#study-bar').style.width = `${session.total ? session.done / session.total * 100 : 0}%`;
    $('#undo-grade').hidden = !session.undo;
    if (!card) {
      renderDone();
      return;
    }
    const entry = state.progress[card.id];
    const status = !entry ? 'Nueva' : entry.interval === 0 ? 'Aprendiendo' : 'Repaso';
    // El mazo adelgaza a medida que avanzas: detrás asoman tantas cartas como quedan (hasta dos).
    $('#card-stack').innerHTML = `
      ${session.queue.length > 2 ? '<div class="stack-sheet sheet-two" aria-hidden="true"></div>' : ''}
      ${session.queue.length > 1 ? '<div class="stack-sheet sheet-one" aria-hidden="true"></div>' : ''}
      <article class="flash-card${session.revealed ? ' is-revealed' : ''}${isCloze(card) ? ' is-cloze' : ''}" id="active-card">
        <div class="flash-card-top">
          <span class="topic">${icon(session.revealed ? 'eye' : 'spark')}${esc(card.topic)}${card.section ? ` · ${esc(card.section)}` : ''}</span>
          <span class="tiny">${isCloze(card) ? (session.revealed ? 'COMPLETA' : 'RELLENA EL HUECO') : session.revealed ? 'RESPUESTA' : 'PREGUNTA'}</span>
        </div>
        <div class="flash-content">${cardContent(card, session.revealed)}</div>
        <div class="flash-card-bottom">
          <span>${icon('leaf')} ${status}</span>
          ${linkedIdea(card) ? `<button type="button" class="text-button card-map-link" data-open-idea>${icon('nodes')} Ver «${esc(linkedIdea(card).node.title)}» en su mapa</button>` : ''}
          <span>${plural(session.queue.length, 'pendiente', 'pendientes')}</span>
        </div>
      </article>`;
    const later = free ? '' : `<small>${intervalLabel(schedule(entry, 'known', localDay()).interval)}</small>`;
    const soon = free ? '' : '<small>vuelve hoy</small>';
    $('#study-actions').innerHTML = session.revealed ?
      `<button class="button review-button" id="grade-review">${icon('repeat')}<span class="grade-label">Quiero repasarla${soon}</span><kbd>←</kbd></button>
       <button class="button primary" id="grade-known">${icon('check')}<span class="grade-label">La sabía${later}</span><kbd>→</kbd></button>` :
      `<button class="button primary reveal-button" id="reveal-card">${icon('hand')} Revelar respuesta <kbd>Espacio</kbd></button>`;
    $('#study-hint').innerHTML = session.revealed ?
      `${icon('swipe')} Desliza la mano a la izquierda para repasar, a la derecha si la sabías.` :
      `${icon('hand')} También puedes tocar la tarjeta, o abrir la palma y mantenerla quieta un momento.`;
    if (session.revealed) {
      $('#grade-review').onclick = () => grade('review');
      $('#grade-known').onclick = () => grade('known');
    } else $('#reveal-card').onclick = reveal;
  }

  function renderCards() {
    const day = localDay();
    const query = normalize(filter.trim());
    const matches = card => !query || normalize(`${card.question} ${card.answer} ${card.topic}`).includes(query);
    const groups = topicsOf(scope()).map(item => ({
      ...item,
      cards: scope().filter(card => card.topic === item.name && matches(card))
    })).filter(group => group.cards.length);
    $('#cards-list').innerHTML = groups.length ? groups.map(group => `
      <section class="card-group glass">
        <header class="card-group-head">
          <h2>${esc(group.name)} <span class="tag">${plural(group.count, 'tarjeta', 'tarjetas')}</span></h2>
          <span class="card-group-actions">
            <button class="text-button" data-topic-sections="${esc(group.name)}">${icon('leaf')} Secciones</button>
            <button class="text-button" data-topic-edit="${esc(group.name)}">${icon('settings')} Editar tema</button>
          </span>
        </header>
        <ul class="card-rows">${group.cards.map(card => `
          <li class="card-row">
            <span class="card-row-text"><strong>${cardLine(card).question}</strong><small>${card.section ? `<span class="row-mark">${icon('leaf')} ${esc(card.section)}</span>` : ''}${linkedIdea(card) ? `<span class="row-mark">${icon('nodes')} mapa</span>` : ''}${isCloze(card) ? `<span class="row-mark">${icon('edit')} hueco</span>` : ''}${card.image ? `<span class="row-mark">${icon('eye')} imagen</span>` : ''}${cardLine(card).answer}</small></span>
            <span class="tag card-row-due">${dueLabel(state.progress[card.id], day)}</span>
            <button class="icon-button" data-card-edit="${esc(card.id)}" aria-label="Editar tarjeta" title="Editar">${icon('edit')}</button>
            <button class="icon-button" data-card-delete="${esc(card.id)}" aria-label="Eliminar tarjeta" title="Eliminar">${icon('trash')}</button>
          </li>`).join('')}
        </ul>
      </section>`).join('') : `<p class="cards-empty">${state.cards.length ? 'Ninguna tarjeta coincide con esa búsqueda.' : 'Todavía no hay tarjetas. Crea la primera con «Nueva tarjeta».'}</p>`;
  }

  function render() {
    renderTopics();
    container.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset
      .tab === tab)));
    $('#study-panel').hidden = tab !== 'study';
    $('#cards-panel').hidden = tab !== 'cards';
    $('#stats-panel').hidden = tab !== 'stats';
    $('#sky-panel').hidden = tab !== 'sky';
    // El progreso y el cielo muestran todo tu estudio: ahí los selectores de tema y sección no aplican.
    // En el cielo se elige, en cambio, si verlo entero o solo el de una mesa.
    $('#topic-select').parentElement.hidden = tab === 'stats' || tab === 'sky';
    $('#section-select').parentElement.hidden = tab === 'stats' || tab === 'sky' || !sections().length;
    if (!state.tables.some(table => table.id === lastSkyTable)) lastSkyTable = '';
    $('#sky-table-select').parentElement.hidden = tab !== 'sky' || !state.tables.length;
    $('#sky-table-select').innerHTML = `<option value="">Todo el cielo</option>${state.tables.map(table => `<option value="${esc(table.id)}" ${table.id === lastSkyTable ? 'selected' : ''}>Mesa · ${esc(table.name)}</option>`).join('')}`;
    if (tab !== 'sky') {
      sky?.dispose();
      sky = null;
    }
    if (tab === 'study') renderStudy();
    else if (tab === 'cards') renderCards();
    else if (tab === 'stats') mountStats($('#stats-panel'), state);
    else if (sky) sky.update();
    else sky = mountKnowledgeSky($('#sky-panel'), {
      state,
      bus,
      initial: lastStar,
      onStudy: studyTopic,
      onEdit: card => dialogs.cardForm(card),
      onNew: () => dialogs.cardForm(),
      onHope: id => {
        location.hash = `#/hope?postal=${encodeURIComponent(id)}`;
      },
      onSelect: id => {
        lastStar = id;
      },
      scope: skyScope,
      onAll: () => showSkyOf('')
    });
  }

  // Los temas de la mesa elegida, para ver solo su parte del cielo.
  function skyScope() {
    const table = state.tables.find(item => item.id === lastSkyTable);
    if (!table) return null;
    return {
      name: table.name,
      topics: new Set(tableContents(table, {
        cards: state.cards,
        diagrams: [],
        goals: []
      }).topics)
    };
  }

  // Cambiar de mesa monta el cielo de nuevo, encuadrando solo sus constelaciones.
  function showSkyOf(id) {
    lastSkyTable = id;
    lastStar = null;
    sky?.dispose();
    sky = null;
    render();
  }

  // Desde el cielo: elegir un tema y ponerse a repasarlo.
  function studyTopic(name) {
    state.study.topic = name;
    state.study.section = null;
    state.study.table = null;
    void persist();
    tab = lastTab = 'study';
    begin();
    render();
  }

  function reveal() {
    if (tab !== 'study' || blocked() || session.revealed || !session.queue.length) return;
    session = revealCard(session);
    render();
  }

  function grade(value) {
    if (tab !== 'study' || blocked() || !session.queue.length) return;
    if (!session.revealed) {
      toast('Primero revela la respuesta; después decide si la sabías.');
      return;
    }
    busy = true;
    $('#active-card')?.classList.add(value === 'known' ? 'leave-right' : 'leave-left');
    container.querySelectorAll('#study-actions button').forEach(button => {
      button.disabled = true;
    });
    timeout = setTimeout(() => {
      if (disposed) return;
      const day = localDay();
      const id = session.queue[0];
      const next = gradeCard(session, state.progress, value, day);
      // La práctica libre no cuenta: las estadísticas y el registro de repasos (con el que aprende
      // el modelo de tu memoria) reflejan el repaso real. Se guarda lo anterior por si deshaces.
      if (session.mode === 'due') {
        historyBefore = {
          history: state.history,
          reviews: state.reviews
        };
        state.history = recordAnswer(state.history, day, value, !state.progress[id]);
        state.reviews = logReview(state.reviews, reviewOf(id, state.progress[id], value === 'known', day));
      } else historyBefore = null;
      session = next.session;
      state.progress = next.progress;
      void persist();
      busy = false;
      render();
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  }

  function undo() {
    if (tab !== 'study' || blocked() || !session.undo) return;
    const previous = undoGrade(session, state.progress);
    session = previous.session;
    state.progress = previous.progress;
    if (historyBefore) Object.assign(state, historyBefore);
    historyBefore = null;
    void persist();
    render();
  }

  function startFree() {
    if (tab !== 'study' || blocked() || session.queue.length || !scope().length) return;
    begin('free');
    render();
  }

  listen($('#add-card'), 'click', () => dialogs.cardForm());
  listen($('#paste-cards'), 'click', () => dialogs.pasteCards());
  listen($('#flash-help'), 'click', help);
  listen($('#import-cards'), 'click', dialogs.importCards);
  listen($('#export-cards'), 'click', () => exportCards(scope(), mesa()?.name ?? state.study.topic));
  listen($('#undo-grade'), 'click', undo);
  // Modo concentración: queda la tarjeta y este botón, que pasa a ser el de salir.
  function setFocus(open) {
    const button = $('#focus-study');
    document.body.classList.toggle('focus-mode', open);
    button.setAttribute('aria-pressed', String(open));
    button.setAttribute('aria-label', open ? 'Salir del modo concentración' : 'Modo concentración');
    button.title = open ? 'Salir · Esc' : 'Modo concentración';
    button.innerHTML = icon(open ? 'shrink' : 'expand');
    if (open && tab !== 'study') {
      tab = lastTab = 'study';
      render();
    }
  }
  listen($('#focus-study'), 'click', () => setFocus(!document.body.classList.contains('focus-mode')));
  listen(document, 'keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('focus-mode')) setFocus(false);
  });
  listen($('#topic-select'), 'change', event => {
    const table = event.target.selectedOptions[0]?.dataset.mesa ?? null;
    state.study.topic = table ? null : event.target.value || null;
    state.study.table = table;
    state.study.section = null;
    void persist();
    begin();
    render();
  });
  listen($('#sky-table-select'), 'change', event => showSkyOf(event.target.value));
  listen($('#section-select'), 'change', event => {
    state.study.section = event.target.value || null;
    void persist();
    begin();
    render();
  });
  container.querySelectorAll('[data-tab]').forEach(button => listen(button, 'click', () => {
    tab = lastTab = button.dataset.tab;
    render();
  }));
  listen($('#cards-filter'), 'input', event => {
    filter = event.target.value;
    renderCards();
  });
  listen($('#cards-list'), 'click', event => {
    const edit = event.target.closest('[data-card-edit]');
    const remove = event.target.closest('[data-card-delete]');
    const topicEdit = event.target.closest('[data-topic-edit]');
    const topicSections = event.target.closest('[data-topic-sections]');
    if (edit) dialogs.cardForm(state.cards.find(card => card.id === edit.dataset.cardEdit));
    else if (remove) dialogs.deleteCard(remove.dataset.cardDelete);
    else if (topicEdit) dialogs.editTopic(topicEdit.dataset.topicEdit);
    else if (topicSections) dialogs.topicSections(topicSections.dataset.topicSections);
  });

  let start;
  const stack = $('#card-stack');
  // Una imagen de la tarjeta se puede ver a tamaño completo; una tarjeta nacida de un mapa
  // lleva de vuelta a su idea.
  listen(stack, 'click', event => {
    if (event.target.closest('[data-open-idea]')) {
      const card = state.cards.find(item => item.id === session.queue[0]);
      const idea = card && linkedIdea(card);
      if (idea) location.hash = `#/diagrams?map=${encodeURIComponent(idea.diagram.id)}&node=${encodeURIComponent(idea.node.id)}`;
      return;
    }
    const zoom = event.target.closest('[data-zoom-image]');
    if (!zoom) return;
    const dialog = openDialog('La imagen de la tarjeta', '<div class="image-zoom"></div>', 'image-dialog');
    const img = zoom.querySelector('img').cloneNode();
    dialog.querySelector('.image-zoom').append(img);
  });
  listen(stack, 'pointerdown', event => {
    if (!event.target.closest('button')) start = {
      x: event.clientX,
      y: event.clientY
    };
  });
  listen(stack, 'pointerup', event => {
    if (!start) return;
    const dx = event.clientX - start.x,
      dy = event.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 70) grade(dx > 0 ? 'known' : 'review');
    // Un toque sin arrastrar sobre la tarjeta la revela (no si se estaba seleccionando texto).
    else if (Math.hypot(dx, dy) < 8 && event.button === 0 && event.target.closest('#active-card') &&
      !event.target.closest('button,a,[data-zoom-image]') && !String(getSelection()).trim()) reveal();
  });
  listen(stack, 'pointercancel', () => {
    start = null;
  });

  const unsubscribe = [
    bus.on('palm', reveal),
    bus.on('swipe', detail => grade(detail.direction === 'right' ? 'known' : 'review')),
    bus.on('fist', startFree),
    bus.on('undo', undo)
  ];
  begin();
  render();
  return () => {
    disposed = true;
    clearTimeout(timeout);
    abort.abort();
    sky?.dispose();
    unsubscribe.forEach(off => off());
    document.body.classList.remove('focus-mode');
  };
}
