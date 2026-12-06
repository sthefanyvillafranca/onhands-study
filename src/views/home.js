import {
  diagrams
} from '../data/content.js';
import {
  tableContents,
  setList,
  setMoodboard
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
import { mountJourney } from './journey.js';
import {
  renderMoodboard
} from './moodboard.js';
import {
  readMoodImage
} from './card-image.js';
import {
  MAX_MOOD_IMAGES,
  MAX_MOOD_IMAGE_BYTES,
  addToMoodboard,
  sizeForImage
} from '../core/moodboard.js';
import {
  icon,
  handArt,
  escapeHTML as esc,
  inlineCode,
  toast,
  openDialog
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
  let journey = null, journeyTable = null, moodboard = null, disposed = false;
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
  // Una mesa es un escritorio visto desde arriba: el cuaderno de sus listas a un lado y, al otro,
  // cada tema como un mazo de tarjetas, cada mapa como un plano y cada postal como una postal.
  // Cada objeto lleva a su sitio.

  // El plano de un mapa: sus ideas y conexiones de verdad, a escala.
  const mapSketch = map => {
    if (!map.nodes?.length) return `<span class="desk-map-image">${icon('eye')}</span>`;
    const minX = Math.min(...map.nodes.map(node => node.x)),
      minY = Math.min(...map.nodes.map(node => node.y));
    const width = Math.max(...map.nodes.map(node => node.x + node.w)) - minX,
      height = Math.max(...map.nodes.map(node => node.y + node.h)) - minY;
    const scale = Math.min(152 / width, 52 / height);
    const left = (160 - width * scale) / 2,
      top = (60 - height * scale) / 2;
    const box = node => ({
      x: left + (node.x - minX) * scale,
      y: top + (node.y - minY) * scale,
      w: node.w * scale,
      h: node.h * scale
    });
    const byId = new Map(map.nodes.map(node => [node.id, box(node)]));
    const lines = (map.edges ?? []).map(([from, to]) => {
      const a = byId.get(from),
        b = byId.get(to);
      return a && b ? `<line x1="${(a.x + a.w / 2).toFixed(1)}" y1="${(a.y + a.h / 2).toFixed(1)}" x2="${(b.x + b.w / 2).toFixed(1)}" y2="${(b.y + b.h / 2).toFixed(1)}"/>` : '';
    }).join('');
    const rects = [...byId.values()].map(item => `<rect x="${item.x.toFixed(1)}" y="${item.y.toFixed(1)}" width="${item.w.toFixed(1)}" height="${item.h.toFixed(1)}" rx="2"/>`).join('');
    return `<svg class="desk-map-sketch" viewBox="0 0 160 60" aria-hidden="true">${lines}${rects}</svg>`;
  };

  // Un tema es un mazo: su número de hoy en una pegatina y sus secciones como pestañas que abren
  // el repaso de esa parte.
  const deckMarkup = topic => {
    const sections = sectionsOf(state.cards, topic.name);
    return `
      <div class="desk-deck">
        <div class="desk-deck-face">
          <button type="button" class="desk-deck-card" data-topic="${esc(topic.name)}" title="Repasar el tema">
            <strong>${esc(topic.name)}</strong>
            <small>${plural(topic.total, 'tarjeta', 'tarjetas')}${sections.length ? ` · ${plural(sections.length, 'sección', 'secciones')}` : ''}</small>
          </button>
          ${sections.length ? `<div class="desk-deck-sections">${sections.slice(0, 3).map(section => `<button type="button" data-topic="${esc(topic.name)}" data-section="${esc(section.name)}" title="Repasar solo «${esc(section.name)}»">${esc(section.name)}</button>`).join('')}${sections.length > 3 ? `<span>+${sections.length - 3}</span>` : ''}</div>` : ''}
        </div>
        <span class="desk-due${topic.due ? '' : ' is-clear'}">${topic.due ? `${topic.due} hoy` : 'al día'}</span>
      </div>`;
  };

  const mapMarkup = (map, related) => `
    <button type="button" class="desk-map" data-map="${esc(map.id)}" title="${related ? 'Está aquí por su tema' : 'Abrir el mapa'}">
      ${mapSketch(map)}
      <strong>${esc(map.title)}</strong>
      <small>${map.type === 'image' ? 'imagen' : plural(map.nodes?.length ?? 0, 'idea', 'ideas')}</small>
    </button>`;

  const postalMarkup = (goal, related) => `
    <button type="button" class="desk-postal${goal.achieved ? ' is-achieved' : ''}" data-goal="${esc(goal.id)}" title="${related ? 'Está aquí porque sigue uno de sus temas' : 'Abrir la postal'}">
      <span class="desk-postal-stamp" aria-hidden="true">${goal.achieved ? icon('check') : ''}</span>
      <strong>${esc(goal.title)}</strong>
      <small>${goal.achieved ? 'cumplida' : countdown(goal, day)}</small>
    </button>`;

  // Las imágenes del moodboard, sueltas por el escritorio como fotos. Caben unas cuantas; si hay
  // más, la última lleva a la sección Moodboard con cuántas faltan.
  const DESK_PHOTOS = 6;
  const photosMarkup = board => {
    const shown = board.length > DESK_PHOTOS ? board.slice(0, DESK_PHOTOS - 1) : board;
    const rest = board.length - shown.length;
    return [
      ...shown.map(item => `
        <button type="button" class="desk-photo size-${item.size}" data-desk-photo="${esc(item.id)}" title="Ver en grande">
          <img src="${esc(item.image)}" alt="" draggable="false">
        </button>`),
      ...(rest ? [`
        <button type="button" class="desk-photo is-more" data-open-mood title="Ver todo el moodboard">
          <img src="${esc(board[DESK_PHOTOS - 1].image)}" alt="" draggable="false">
          <span>+${rest}</span>
        </button>`] : [])
    ];
  };

  // Reparte las fotos entre los demás objetos, a intervalos parejos, en vez de dejarlas al final.
  const scatter = (objects, photos) => {
    if (!photos.length) return objects;
    const result = [...objects];
    const gap = (objects.length + photos.length) / photos.length;
    photos.forEach((photo, index) => result.splice(Math.min(result.length, Math.round(gap * (index + .5))), 0, photo));
    return result;
  };

  // El cuaderno del escritorio: la lista que tiene pasos pendientes, el avance de cada nivel y
  // los siguientes pasos, que se pueden marcar desde aquí.
  const notebookMarkup = lists => {
    if (!lists.length) return `
      <button type="button" class="sheet desk-notebook is-empty" id="desk-new-list">
        <span class="sheet-tab">Cuaderno</span>
        <strong>Empieza una lista</strong>
        <small>Los pasos para avanzar en esta asignatura, como las mejoras de un proyecto. Pégala tal cual y ve marcando lo que haces.</small>
        <span class="button subtle">${icon('plus')} Nueva lista</span>
      </button>`;
    const list = lists.find(item => listProgress(item).done < listProgress(item).total) ?? lists[0];
    const {
      done,
      total
    } = listProgress(list);
    const next = list.items.filter(item => !item.done).slice(0, 4);
    return `
      <div class="sheet desk-notebook tint-mint" data-list="${esc(list.id)}">
        <span class="sheet-tab">Cuaderno</span>
        <header class="desk-notebook-head"><h4>${esc(list.name)}</h4><small>${done} de ${total}</small></header>
        <div class="desk-levels">${groupsOf(list).map((group, index) => `<span class="desk-level tint-${SHEET_TINTS[index % SHEET_TINTS.length]}" title="${esc(group.name || list.name)}">${esc(sheetTitle(group.name).tab.split(' · ')[0] || String(index + 1))} ${group.done}/${group.items.length}</span>`).join('')}</div>
        <p class="desk-label">${next.length ? (next.length === 1 ? 'Último paso' : 'Siguientes pasos') : 'Lista completa'}</p>
        <ul class="desk-next">${next.map(item => `
          <li class="check-item"><label><input type="checkbox" data-item="${esc(item.id)}"><span class="ink">${inlineCode(item.text)}</span></label></li>`).join('')}</ul>
        <footer class="desk-notebook-foot">
          <button type="button" class="text-button" data-open-list="${esc(list.id)}">Abrir el cuaderno ${icon('open')}</button>
          ${lists.length > 1 ? `<small>y ${plural(lists.length - 1, 'lista más', 'listas más')}</small>` : ''}
        </footer>
      </div>`;
  };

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

  // Añadir imágenes al moodboard de una mesa: se reducen y comprimen una a una y se guardan juntas.
  async function addMoodImages(tableId, files) {
    const images = files.filter(file => file.type?.startsWith('image/'));
    if (!images.length) return;
    const current = state.tables.find(item => item.id === tableId);
    const room = MAX_MOOD_IMAGES - (current?.moodboard?.length ?? 0);
    if (room <= 0) {
      toast(`El moodboard de una mesa admite ${MAX_MOOD_IMAGES} imágenes. Quita alguna para hacer sitio.`);
      return;
    }
    if (images.length > 1) toast(`Preparando ${images.length} imágenes…`);
    const added = [];
    let failed = 0,
      lastError = '';
    for (const file of images.slice(0, room)) {
      try {
        const {
          image,
          width,
          height
        } = await readMoodImage(file, MAX_MOOD_IMAGE_BYTES);
        added.push({
          id: crypto.randomUUID(),
          image,
          size: sizeForImage(width, height)
        });
      } catch (error) {
        failed++;
        lastError = error.message;
      }
    }
    const table = state.tables.find(item => item.id === tableId);
    if (!table || !added.length) {
      if (lastError) toast(lastError);
      return;
    }
    const result = addToMoodboard(table.moodboard ?? [], added);
    state.tables = setMoodboard(state.tables, tableId, result.board);
    void persist();
    if (!disposed && lastTable === tableId) renderTable();
    const skipped = result.skipped + Math.max(0, images.length - room);
    toast([
      added.length === 1 ? 'Imagen añadida al moodboard.' : `${added.length} imágenes añadidas al moodboard.`,
      skipped ? `${skipped} no cabían: el límite es ${MAX_MOOD_IMAGES}.` : '',
      failed ? `${failed} no se pudieron leer.` : ''
    ].filter(Boolean).join(' '));
  }

  // Pegar una imagen (Ctrl+V) con una mesa abierta la añade a su moodboard.
  const onPaste = event => {
    const table = state.tables.find(item => item.id === lastTable);
    if (!table || document.querySelector('dialog[open]') || event.target.closest?.(
        'input,textarea,select,[contenteditable="true"]')) return;
    const files = [...(event.clipboardData?.files ?? [])].filter(file => file.type.startsWith('image/'));
    if (!files.length) return;
    event.preventDefault();
    void addMoodImages(table.id, files);
  };
  document.addEventListener('paste', onPaste);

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
    if (!table) {
      journey?.dispose();
      moodboard?.dispose();
      journey = null;
      moodboard = null;
      journeyTable = null;
      view.replaceChildren();
      return;
    }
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
    const board = table.moodboard ?? [];
    const empty = !contents.topics.length && !contents.diagrams.length && !contents.goals.length && !lists.length && !
      board.length;
    const openList = id => {
      const details = view.querySelector(`details[data-list="${CSS.escape(id)}"]`);
      if (!details) return;
      foldedLists.delete(id);
      details.open = true;
      details.scrollIntoView({
        behavior: !state.preferences.motion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
      details.querySelector('summary').focus({ preventScroll: true });
    };
    if (journeyTable !== table.id) {
      journey?.dispose();
      view.innerHTML = '<div id="table-journey"></div><div id="table-content"></div>';
      journeyTable = table.id;
      journey = mountJourney(view.querySelector('#table-journey'), {
        table,
        state,
        onList: openList,
        onGoal: id => { location.hash = `#/hope?postal=${encodeURIComponent(id)}`; },
        onNew: () => listForm(state.tables.find(item => item.id === table.id))
      });
    } else journey.update(table);
    view.querySelector('#table-content').innerHTML = `
      <div class="table-head">
        <p>${empty ? 'Esta mesa todavía no reúne nada.' : [
          contents.topics.length ? `${plural(contents.topics.length, 'tema', 'temas')} · ${due ? `${plural(due, 'tarjeta', 'tarjetas')} para hoy` : 'tarjetas al día'}` : '',
          contents.diagrams.length ? plural(contents.diagrams.length, 'mapa', 'mapas') : '',
          contents.goals.length ? plural(contents.goals.length, 'postal', 'postales') : '',
          lists.length ? plural(lists.length, 'lista', 'listas') : ''
        ].filter(Boolean).join(' · ')}</p>
        <span class="table-head-actions">
          ${contents.topics.length ? `<button class="button primary" id="table-review">${icon('play')} ${due ? `Repasar las ${due} de hoy` : 'Repasar esta mesa'}</button>` : ''}
          ${contents.topics.length ? `<button class="text-button" id="table-sky">${icon('spark')} Ver su cielo</button>` : ''}
          <button class="text-button" id="edit-table">${icon('settings')} ${empty ? 'Elegir qué va en ella' : 'Editar mesa'}</button>
        </span>
      </div>
      <div class="desk">
        ${notebookMarkup(lists)}
        <div class="desk-objects">
          ${scatter([
            ...byTopic.map(deckMarkup),
            ...contents.diagrams.map(map => mapMarkup(map, contents.related.has(map.id))),
            ...contents.goals.map(goal => postalMarkup(goal, contents.related.has(goal.id)))
          ], photosMarkup(board)).join('')}
          ${byTopic.length || contents.diagrams.length || contents.goals.length || board.length ? '' : `<button type="button" class="desk-empty" id="desk-edit">${icon('plus')}<strong>Pon algo en la mesa</strong><small>Sus temas de tarjetas, mapas y postales.</small></button>`}
        </div>
      </div>
      <div id="moodboard-host"></div>
      <section class="table-lists" aria-labelledby="lists-heading">
        <div class="table-lists-head">
          <h3 id="lists-heading">${icon('paste')} Listas</h3>
          <button type="button" class="button subtle" id="new-list">${icon('plus')} Nueva lista</button>
        </div>
        ${lists.length ? lists.map(listMarkup).join('') : '<p class="table-empty">Los pasos para avanzar en esta asignatura, como las mejoras de un proyecto: pega tu lista y ve marcando lo que haces.</p>'}
      </section>`;
    const listOf = element => lists.find(list => list.id === element.closest('[data-list]')?.dataset.list);
    view.querySelector('#new-list').onclick = () => listForm(table);
    view.querySelector('#desk-new-list')?.addEventListener('click', () => listForm(table));
    view.querySelector('#desk-edit')?.addEventListener('click', () => tableForm(table));
    // El moodboard: cambiar el orden, el tamaño o quitar una imagen se guarda al momento.
    moodboard?.dispose();
    moodboard = renderMoodboard(view.querySelector('#moodboard-host'), {
      board,
      onChange: (next, focusId) => {
        state.tables = setMoodboard(state.tables, table.id, next);
        void persist();
        renderTable();
        if (focusId) moodboard?.focus(focusId);
      },
      onAdd: files => addMoodImages(table.id, files)
    });
    // Una foto del escritorio se ve en grande.
    view.querySelectorAll('[data-desk-photo]').forEach(button => button.onclick = () => {
      const item = board.find(entry => entry.id === button.dataset.deskPhoto);
      if (!item) return;
      const dialog = openDialog('Del moodboard', '<div class="image-zoom"></div>', 'image-dialog');
      const img = document.createElement('img');
      img.src = item.image;
      img.alt = '';
      dialog.querySelector('.image-zoom').append(img);
    });
    view.querySelector('[data-open-mood]')?.addEventListener('click', () => view.querySelector('.moodboard')
      ?.scrollIntoView({
        behavior: !state.preferences.motion || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' :
          'smooth',
        block: 'start'
      }));
    // Repasar la mesa: todos sus temas juntos, en Flashcards.
    view.querySelector('#table-review')?.addEventListener('click', () => {
      state.study.topic = null;
      state.study.section = null;
      state.study.table = table.id;
      void persist();
      study();
    });
    // «Abrir el cuaderno» lleva a la lista entera, abierta, más abajo.
    view.querySelectorAll('[data-open-list]').forEach(button => button.onclick = () => {
      openList(button.dataset.openList);
    });
    view.querySelectorAll('details[data-list]').forEach(details => details.addEventListener('toggle', () => {
      if (details.open) foldedLists.delete(details.dataset.list);
      else foldedLists.add(details.dataset.list);
    }));
    view.querySelectorAll('[data-list-edit]').forEach(button => button.onclick = () => listForm(table, listOf(
      button)));
    // Marcar un paso guarda al momento; la mesa se vuelve a dibujar con su avance.
    view.querySelectorAll('[data-item]').forEach(input => input.onchange = () => {
      const list = listOf(input);
      if (!list) return;
      const itemId = input.dataset.item;
      state.tables = setList(state.tables, table.id, toggleItem(list, input.dataset.item));
      void persist();
      renderTable();
      view.querySelector(`input[data-item="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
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
      state.study.table = null;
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
    state.study.table = null;
    void persist();
    study();
  });
  main.querySelector('#home-guide').onclick = help;
  main.querySelector('#gesture-guide').onclick = help;
  renderTable();
  return () => {
    disposed = true;
    journey?.dispose();
    moodboard?.dispose();
    document.removeEventListener('paste', onPaste);
  };
}
