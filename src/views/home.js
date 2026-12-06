import {
  diagrams
} from '../data/content.js';
import {
  tableContents,
  setList
} from '../core/tables.js';
import {
  groupsOf,
  sheetTitle,
  listProgress,
  toggleItem,
  linkCard,
  cardDraftFromItem
} from '../core/checklists.js';
import {
  countdown
} from '../core/goals.js';
import {
  icon,
  handArt,
  escapeHTML as esc,
  inlineCode
} from '../ui.js';
import {
  localDay,
  summarize,
  topicsOf,
  sectionsOf,
  dueLabel,
  daysBetween,
  isDay
} from '../core/study.js';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// Cuándo se descargó la última copia desde este dispositivo (lo anota «Tu copia»).
function backupStatus(day) {
  let last = null;
  try {
    last = localStorage.getItem('onhands:last-backup');
  } catch {}
  if (!isDay(last)) return 'Aún sin copia descargada';
  const days = daysBetween(last, day);
  return days <= 0 ? 'Copia descargada hoy' : days === 1 ? 'Última copia: ayer' : `Última copia: hace ${days} días`;
}

// La mesa abierta sobrevive a volver a la portada. Vacío: «Todo», las cuatro herramientas.
let lastTable = '';
// Las listas que plegaste siguen plegadas al volver.
const foldedLists = new Set();
// El color de la pestaña de cada hoja, por orden.
const SHEET_TINTS = ['mint', 'peach', 'lavender', 'blue'];

// Lo que dice la portada depende de cómo va el día: hay repaso pendiente, ya está hecho,
// hoy no toca nada o todavía no hay tarjetas.
function dayStatus(today, day, busiest) {
  if (!today.total) return {
    title: 'Tu espacio está en blanco.',
    echo: 'Empieza con una idea.',
    copy: 'Escribe una pregunta y su respuesta con tus palabras.',
    action: 'Crear mi primera tarjeta',
    step: 'Tu colección espera su primera idea.'
  };
  if (today.due) return {
    title: `${plural(today.due, 'idea te espera', 'ideas te esperan')} hoy.`,
    echo: 'En tus manos.',
    copy: `${today.review ? `${plural(today.review, 'repaso', 'repasos')} y ${plural(today.fresh, 'tarjeta nueva', 'tarjetas nuevas')}` : plural(today.fresh, 'tarjeta nueva', 'tarjetas nuevas')}.${busiest ? ` Puedes empezar por ${busiest}.` : ''}`,
    action: today.doneToday ? 'Continuar el repaso' : 'Empezar el repaso',
    step: 'Un poco hoy. Mucho mañana.'
  };
  const next = today.nextDay ? `Tu próximo repaso es ${dueLabel({ due: today.nextDay }, day)}.` : 'Añade tarjetas cuando quieras.';
  return today.doneToday ? {
    title: 'Hecho por hoy.',
    echo: 'Mañana, un poco más.',
    copy: `${plural(today.doneToday, 'tarjeta repasada', 'tarjetas repasadas')}. ${next}`,
    action: 'Ver mis tarjetas',
    step: 'Hecho por hoy.'
  } : {
    title: 'Hoy no toca repasar.',
    echo: 'Tus ideas descansan.',
    copy: next,
    action: 'Ver mis tarjetas',
    step: 'Hoy no toca repasar.'
  };
}

export function mountHome(main, {
  state,
  navigate,
  persist,
  help,
  tableForm,
  listForm,
  cardForm
}) {
  const now = new Date();
  const day = localDay(now);
  const newLimit = state.preferences.newPerDay;
  const today = summarize(state.cards, state.progress, day, null, null, newLimit);
  const total = today.total;
  const planned = today.due + today.doneToday;
  const progress = planned ? Math.round(today.doneToday / planned * 100) : total ? 100 : 0;
  const topics = topicsOf(state.cards).map(topic => ({
    ...topic,
    ...summarize(state.cards, state.progress, day, topic.name, null, newLimit)
  })).sort((a, b) => b.due - a.due);
  const status = dayStatus(today, day, topics.length > 1 && topics[0].due ? topics[0].name : null);
  const date = new Intl.DateTimeFormat('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(now).toUpperCase();
  const goalsOnTheWay = state.goals.filter(goal => !goal.achieved).length;
  const modules = [{
      id: 'diagrams',
      icon: 'nodes',
      title: 'Todos tus mapas',
      category: 'DIAGRAMAS',
      meta: plural(diagrams.length + state.diagrams.length, 'mapa', 'mapas'),
      color: 'mint',
      art: 'map',
      paper: 'Mapas<br>de ideas',
      sub: 'Crear, mover y explorar'
    },
    {
      id: 'flashcards',
      icon: 'cards',
      title: 'Todas tus tarjetas',
      category: 'FLASHCARDS',
      meta: today.due ? `${plural(today.due, 'tarjeta', 'tarjetas')} para hoy` : `${plural(total, 'tarjeta', 'tarjetas')} · al día`,
      color: 'blue',
      art: 'flash',
      paper: 'Tarjetas<br>de repaso',
      sub: 'Pregunta, respuesta y calendario'
    },
    {
      id: 'backup',
      icon: 'download',
      title: 'Copia de todo tu espacio',
      category: 'TU COPIA',
      meta: backupStatus(day),
      color: 'peach',
      art: 'backup',
      paper: 'Copia de<br>seguridad',
      sub: 'Descargar o restaurar'
    },
    {
      id: 'hope',
      icon: 'maker',
      title: 'Todas tus metas',
      category: 'HOPE',
      meta: goalsOnTheWay ? plural(goalsOnTheWay, 'postal en camino', 'postales en camino') : 'Aún sin postales',
      color: 'lavender',
      art: 'hope',
      paper: 'Metas como<br>postales',
      sub: 'Destino, fecha y paradas'
    }
  ];
  // Cada mesa es también una tarjeta junto a las herramientas: su nombre, lo que reúne y, si
  // tiene listas, cuántos pasos llevas.
  const tableCard = (table, index) => {
    const contents = tableContents(table, {
      cards: state.cards,
      diagrams: [...diagrams, ...state.diagrams],
      goals: state.goals
    });
    const due = contents.topics.reduce((sum, name) => sum + summarize(state.cards, state.progress, day, name, null,
      newLimit).due, 0);
    const steps = (table.lists ?? []).reduce((sum, list) => {
      const {
        done,
        total
      } = listProgress(list);
      return {
        done: sum.done + done,
        total: sum.total + total
      };
    }, {
      done: 0,
      total: 0
    });
    const parts = [
      contents.topics.length ? plural(contents.topics.length, 'tema', 'temas') : '',
      contents.diagrams.length ? plural(contents.diagrams.length, 'mapa', 'mapas') : '',
      table.lists?.length ? plural(table.lists.length, 'lista', 'listas') : ''
    ].filter(Boolean).join(' · ') || 'Todavía vacía';
    const meta = [due ? `${plural(due, 'tarjeta', 'tarjetas')} para hoy` : '', steps.total ? `${steps.done} de ${steps.total} pasos` : '']
      .filter(Boolean).join(' · ') || 'Abrir la mesa';
    const checked = steps.total ? Math.round(steps.done / steps.total * 3) : 0;
    return `
      <button class="module-card table-card ${SHEET_TINTS[index % SHEET_TINTS.length]}" data-open-table="${esc(table.id)}">
        <span class="module-top"><span>${icon('home')} MESA</span>${icon('open')}</span>
        <span class="paper-scene" aria-hidden="true">
          <span class="paper paper-back"><span class="paper-lines"></span></span>
          <span class="paper paper-front"><span class="paper-mark">${icon('home')}</span><strong>${esc(table.name)}</strong><small>${esc(parts)}</small><span class="paper-checks">${[0, 1, 2].map(i => `<i class="${i < checked ? 'is-done' : ''}"></i>`).join('')}</span></span>
        </span>
        <span class="frosted-pocket"><strong>Mesa · ${esc(table.name)}</strong><span>${esc(meta)}</span><span class="pocket-glint"></span></span>
      </button>`;
  };
  main.innerHTML = `
    <section class="home-intro">
      <div>
        <p class="eyebrow">${date}</p>
        <h1>${esc(status.title)}<br><span>${status.echo}</span></h1>
        <p class="intro-copy">${esc(status.copy)}</p>
        <div class="intro-actions">
          <button class="button primary" data-study>${icon('play')} ${status.action}</button>
          <button class="button ghost" id="home-guide">Conoce los gestos ${icon('hand')}</button>
        </div>
        <div class="intro-footnote">${icon('key')} También puedes usar ratón y teclado.</div>
      </div>
      <div class="hero-object" aria-hidden="true">
        <div class="hero-halo"></div>
        <div class="floating-label label-top">${icon('cards')} ${today.due ? `${today.due} para hoy` : 'Al día'}</div>
        <div class="hand-glass">${handArt()}</div>
        <div class="floating-label label-bottom">${icon('spark')} ${today.started ? `${today.started} en tu calendario` : 'Todo por descubrir'}</div>
      </div>
    </section>
    <section class="space-section" aria-labelledby="spaces-heading">
      <div class="section-heading">
        <div>
          <h2 id="spaces-heading">Tu mesa de ideas</h2>
          <p class="section-note">Las cuatro herramientas guardan todo tu estudio. Cada mesa reúne lo de una asignatura: sus temas, mapas, postales y listas.</p>
        </div>
        <div class="table-bar">
          <div class="segmented table-tabs" aria-label="Tus mesas">
            <button data-table="" aria-pressed="true">Todo</button>
            ${state.tables.map(table => `<button data-table="${esc(table.id)}" aria-pressed="false">${esc(table.name)}</button>`).join('')}
          </div>
          <button class="button subtle new-table" id="new-table">${icon('plus')} Nueva mesa</button>
        </div>
      </div>
      <div class="table-view" id="table-view" hidden></div>
      <div class="module-grid" id="module-grid">${modules.map(m => `
        <button class="module-card ${m.color}" data-go="${m.id}">
          <span class="module-top"><span>${icon(m.icon)} ${m.category}</span>${icon('open')}</span>
          <span class="paper-scene ${m.art}" aria-hidden="true">
            <span class="paper paper-back"><span class="paper-lines"></span></span>
            <span class="paper paper-front"><span class="paper-mark">${icon(m.icon)}</span><strong>${m.paper}</strong><small>${m.sub}</small>${m.art === 'map' ? '<span class="mini-map"><i></i><i></i><i></i></span>' : m.art === 'flash' ? '<span class="paper-formula">w = w − α∇J</span>' : '<span class="paper-dots"><i></i><i></i><i></i></span>'}</span>
          </span>
          <span class="frosted-pocket"><strong>${m.title}</strong><span>${m.meta}</span><span class="pocket-glint"></span></span>
        </button>`).join('')}
        ${state.tables.map(tableCard).join('')}
        <button class="module-card add-table-card" id="add-table-card">
          <span class="add-table-plus" aria-hidden="true">${icon('plus')}</span>
          <strong>Nueva mesa</strong>
          <small>Reúne en un sitio lo de una asignatura</small>
        </button>
      </div>
    </section>
    <section class="home-bottom">
      <div class="learning-card glass">
        <div class="section-top"><span class="eyebrow">HOY, POR TEMA</span>${icon('leaf')}</div>
        <div class="learning-content">
          <div class="progress-orbit" style="--progress:${progress}%"><span>${progress}<small>%</small></span></div>
          <div><h2>${status.step}</h2><p>${planned ? `${today.doneToday} de ${planned} hechas hoy.` : esc(status.copy)}</p></div>
        </div>
        ${topics.length ? `<ul class="topic-rows">${topics.slice(0, 5).map(topic => `
          <li><button class="topic-row" data-topic="${esc(topic.name)}">
            <span class="topic-row-name">${esc(topic.name)}</span>
            <span class="tag">${topic.due ? `${topic.due} hoy` : 'al día'}</span>
            ${icon('open')}
          </button></li>`).join('')}</ul>${topics.length > 5 ? `<button class="text-button" data-go="flashcards">Ver los ${topics.length} temas ${icon('cards')}</button>` : ''}` : ''}
      </div>
      <div class="gesture-guide glass">
        <div class="section-top"><h2>Pequeños gestos, nuevas ideas.</h2><button class="icon-button" id="gesture-guide" aria-label="Ver guía de gestos">${icon('help')}</button></div>
        <div class="gesture-trio">
          <div><span>${icon('pinch')}</span><strong>Mueve</strong><small>Junta los dedos</small></div>
          <div><span>${icon('hand')}</span><strong>Descubre</strong><small>Abre la palma</small></div>
          <div><span>${icon('swipe')}</span><strong>Avanza</strong><small>Desliza la mano</small></div>
        </div>
      </div>
    </section>`;
  // Una mesa enseña lo suyo en tres columnas: tarjetas por tema, mapas y postales. Cada fila
  // lleva a su sitio. «Todo» devuelve las cuatro herramientas.
  const column = (label, symbol, rows, empty) => `
    <section class="table-column glass">
      <div class="section-top"><span class="eyebrow">${label}</span>${icon(symbol)}</div>
      ${rows.length ? `<ul class="topic-rows">${rows.join('')}</ul>` : `<p class="table-empty">${empty}</p>`}
    </section>`;
  const row = (attribute, value, name, tag, hint = '') => `
    <li><button class="topic-row" ${attribute}="${esc(value)}"${hint ? ` title="${esc(hint)}"` : ''}>
      <span class="topic-row-name">${esc(name)}</span><span class="tag">${esc(tag)}</span>${icon('open')}
    </button></li>`;
  // Bajo cada tema, sus secciones: cada una abre el repaso de esa parte.
  const sectionRows = topic => sectionsOf(state.cards, topic).map(section => {
    const summary = summarize(state.cards, state.progress, day, topic, section.name, newLimit);
    return `
    <li class="section-item"><button class="topic-row section-row" data-topic="${esc(topic)}" data-section="${esc(section.name)}">
      <span class="topic-row-name">${esc(section.name)}</span><span class="tag">${summary.due ? `${summary.due} hoy` : 'al día'}</span>${icon('play')}
    </button></li>`;
  }).join('');

  // Las listas de la mesa: cada paso se marca al hacerlo y puede volverse tarjeta para repasar lo
  // aprendido. Cada lista se pliega con su título.
  const itemMarkup = item => {
    const hasCard = Boolean(item.card) && state.cards.some(card => card.id === item.card);
    const label = hasCard ? 'Ya tiene tarjeta. Crear otra de este paso' : 'Crear una tarjeta de este paso';
    return `
      <li class="check-item${item.done ? ' is-done' : ''}">
        <label><input type="checkbox" data-item="${esc(item.id)}" ${item.done ? 'checked' : ''}><span class="ink">${inlineCode(item.text)}</span></label>
        <button type="button" class="icon-button check-card${hasCard ? ' has-card' : ''}" data-item-card="${esc(item.id)}" aria-label="${label}" title="${label}">${icon(hasCard ? 'check' : 'cards')}</button>
      </li>`;
  };
  const listMarkup = list => {
    const {
      done,
      total
    } = listProgress(list);
    const groups = groupsOf(list);
    return `
      <details class="checklist glass" data-list="${esc(list.id)}" ${foldedLists.has(list.id) ? '' : 'open'}>
        <summary>
          <span class="checklist-name">${esc(list.name)}</span>
          <span class="checklist-meter" aria-hidden="true"><i style="width:${total ? Math.round(done / total * 100) : 0}%"></i></span>
          <span class="tag">${done} de ${total}</span>
        </summary>
        <div class="checklist-body">
          <div class="sheets">${groups.map((group, index) => {
            // Cada nivel es una hoja: su pestaña de color, su título y, si está completa, un sello.
            const {
              tab,
              title
            } = sheetTitle(group.name);
            const complete = group.done === group.items.length;
            return `
            <section class="sheet tint-${SHEET_TINTS[index % SHEET_TINTS.length]}${complete ? ' is-complete' : ''}" aria-label="${esc(group.name || list.name)}">
              ${tab ? `<span class="sheet-tab">${esc(tab)}</span>` : ''}
              ${complete ? '<span class="sheet-stamp" aria-hidden="true">hecho</span>' : ''}
              <header class="sheet-head">${title ? `<h4>${inlineCode(title)}</h4>` : '<span></span>'}<small>${group.done} de ${group.items.length}</small></header>
              <ul class="sheet-lines">${group.items.map(itemMarkup).join('')}</ul>
            </section>`;
          }).join('')}
          </div>
          <div class="checklist-tools"><button type="button" class="text-button" data-list-edit>${icon('edit')} Editar la lista</button></div>
        </div>
      </details>`;
  };

  function renderTable() {
    const table = state.tables.find(item => item.id === lastTable);
    if (!table) lastTable = '';
    main.querySelectorAll('[data-table]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset
      .table === lastTable)));
    const view = main.querySelector('#table-view');
    view.hidden = !table;
    main.querySelector('#module-grid').hidden = Boolean(table);
    // En «Todo», la mesa nueva se crea desde su propia tarjeta, junto a las demás.
    main.querySelector('#new-table').hidden = !table;
    if (!table) return;
    const contents = tableContents(table, {
      cards: state.cards,
      diagrams: [...diagrams, ...state.diagrams],
      goals: state.goals
    });
    const byTopic = contents.topics.map(name => ({
      name,
      ...summarize(state.cards, state.progress, day, name, null, newLimit)
    }));
    const due = byTopic.reduce((sum, topic) => sum + topic.due, 0);
    const lists = table.lists ?? [];
    const empty = !contents.topics.length && !contents.diagrams.length && !contents.goals.length && !lists.length;
    view.innerHTML = `
      <div class="table-head">
        <p>${empty ? 'Esta mesa todavía no reúne nada.' : [
          contents.topics.length ? `${plural(contents.topics.length, 'tema', 'temas')} · ${due ? `${plural(due, 'tarjeta', 'tarjetas')} para hoy` : 'tarjetas al día'}` : '',
          contents.diagrams.length ? plural(contents.diagrams.length, 'mapa', 'mapas') : '',
          contents.goals.length ? plural(contents.goals.length, 'postal', 'postales') : '',
          lists.length ? plural(lists.length, 'lista', 'listas') : ''
        ].filter(Boolean).join(' · ')}</p>
        <span class="table-head-actions">
          ${contents.topics.length ? `<button class="text-button" id="table-sky">${icon('spark')} Ver su cielo</button>` : ''}
          <button class="text-button" id="edit-table">${icon('settings')} ${empty ? 'Elegir qué va en ella' : 'Editar mesa'}</button>
        </span>
      </div>
      <div class="table-columns">
        ${column('TARJETAS', 'cards', byTopic.map(topic => row('data-topic', topic.name, topic.name, topic.due ? `${topic.due} hoy` : 'al día') + sectionRows(topic.name)), 'Ningún tema en esta mesa.')}
        ${column('MAPAS', 'nodes', contents.diagrams.map(map => row('data-map', map.id, map.title, map.type === 'image' ? 'imagen' : plural(map.nodes?.length ?? 0, 'idea', 'ideas'), contents.related.has(map.id) ? 'Está aquí por su tema' : '')), 'Ningún mapa de estos temas. Añade otro en «Editar mesa».')}
        ${column('POSTALES', 'maker', contents.goals.map(goal => row('data-goal', goal.id, goal.title, goal.achieved ? 'cumplida' : countdown(goal, day), contents.related.has(goal.id) ? 'Está aquí porque sigue uno de sus temas' : '')), 'Ninguna postal sigue estos temas. Añade una en «Editar mesa».')}
      </div>
      <section class="table-lists" aria-labelledby="lists-heading">
        <div class="table-lists-head">
          <h3 id="lists-heading">${icon('paste')} Listas</h3>
          <button type="button" class="button subtle" id="new-list">${icon('plus')} Nueva lista</button>
        </div>
        ${lists.length ? lists.map(listMarkup).join('') : '<p class="table-empty">Los pasos para avanzar en esta asignatura, como las mejoras de un proyecto: pega tu lista y ve marcando lo que haces.</p>'}
      </section>`;
    const listOf = element => lists.find(list => list.id === element.closest('[data-list]')?.dataset.list);
    view.querySelector('#new-list').onclick = () => listForm(table);
    view.querySelectorAll('[data-list]').forEach(details => details.addEventListener('toggle', () => {
      if (details.open) foldedLists.delete(details.dataset.list);
      else foldedLists.add(details.dataset.list);
    }));
    view.querySelectorAll('[data-list-edit]').forEach(button => button.onclick = () => listForm(table, listOf(
      button)));
    // Marcar un paso guarda al momento; la mesa se vuelve a dibujar con su avance.
    view.querySelectorAll('[data-item]').forEach(input => input.onchange = () => {
      const list = listOf(input);
      if (!list) return;
      state.tables = setList(state.tables, table.id, toggleItem(list, input.dataset.item));
      void persist();
      renderTable();
    });
    // Una tarjeta de un paso: el borrador va al tema de la mesa, con el grupo como sección. Al
    // guardarla, el paso la recuerda y su tema entra en la mesa.
    view.querySelectorAll('[data-item-card]').forEach(button => button.onclick = () => {
      const list = listOf(button);
      const item = list?.items.find(entry => entry.id === button.dataset.itemCard);
      if (!item) return;
      cardForm(null, {
        preset: {
          topic: table.name,
          section: (item.group || list.name).slice(0, 80),
          ...cardDraftFromItem(item)
        },
        onSaved: card => {
          const current = state.tables.find(entry => entry.id === table.id);
          const saved = current?.lists?.find(entry => entry.id === list.id);
          if (saved) state.tables = setList(state.tables, table.id, linkCard(saved, item.id, card.id));
          state.tables = state.tables.map(entry => entry.id === table.id && !entry.topics.includes(card.topic) && entry
            .topics.length < 80 ? {
              ...entry,
              topics: [...entry.topics, card.topic]
            } : entry);
          void persist();
          navigate('home');
        }
      });
    });
    view.querySelector('#table-sky')?.addEventListener('click', () => {
      location.hash = `#/flashcards?tab=sky&mesa=${encodeURIComponent(table.id)}`;
    });
    view.querySelector('#edit-table').onclick = () => tableForm(table, {
      onRemoved: () => {
        lastTable = '';
      }
    });
    view.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => {
      state.study.topic = b.dataset.topic;
      state.study.section = b.dataset.section ?? null;
      void persist();
      study();
    });
    view.querySelectorAll('[data-map]').forEach(b => b.onclick = () => {
      location.hash = `#/diagrams?map=${encodeURIComponent(b.dataset.map)}`;
    });
    view.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => {
      location.hash = `#/hope?postal=${encodeURIComponent(b.dataset.goal)}`;
    });
  }
  main.querySelectorAll('[data-table]').forEach(b => b.onclick = () => {
    lastTable = b.dataset.table;
    renderTable();
  });
  const newTable = () => tableForm(null, {
    onSaved: table => {
      lastTable = table.id;
    }
  });
  main.querySelector('#new-table').onclick = newTable;
  main.querySelector('#add-table-card').onclick = newTable;
  main.querySelectorAll('[data-open-table]').forEach(b => b.onclick = () => {
    lastTable = b.dataset.openTable;
    renderTable();
    main.querySelector('.space-section').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start'
    });
  });
  main.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
  // Empezar el repaso abre Flashcards en «Estudiar», aunque la última vez estuvieras en otra pestaña.
  const study = () => {
    location.hash = '#/flashcards?tab=study';
  };
  main.querySelector('[data-study]').onclick = study;
  // Elegir un tema lo deja seleccionado y abre directamente su repaso.
  main.querySelectorAll('.learning-card [data-topic]').forEach(b => b.onclick = () => {
    state.study.topic = b.dataset.topic;
    state.study.section = null;
    void persist();
    study();
  });
  main.querySelector('#home-guide').onclick = help;
  main.querySelector('#gesture-guide').onclick = help;
  renderTable();
}
