import {
  icon,
  escapeHTML as esc,
  openDialog,
  toast
} from '../ui.js';
import {
  localDay,
  topicsOf
} from '../core/study.js';
import {
  topicProgress
} from '../core/links.js';
import {
  MAX_GOALS,
  MAX_STEPS,
  GOAL_COLORS,
  createGoal,
  updateGoal,
  toggleStep,
  setAchieved,
  goalProgress,
  sortGoals,
  countdown,
  formatDay,
  removeGoal
} from '../core/goals.js';
import {
  mountConstellation
} from './constellation.js';

// La vista elegida (postales o constelación) se recuerda al volver a Hope.
let lastView = 'cards';

const KIND_NAMES = {
  estudio: 'Estudios',
  proyecto: 'Proyecto'
};
const COLOR_NAMES = {
  peach: 'Melocotón',
  mint: 'Verde',
  blue: 'Azul',
  lavender: 'Lavanda'
};

// Hope: metas escritas como postales que te envías desde el futuro.
export function mountHope(main, {
  state,
  persist,
  bus
}) {
  let tab = 'pending',
    view = lastView,
    sky = null,
    dialog;
  const abort = new AbortController();

  main.innerHTML = `
    <div class="page-heading">
      <div>
        <p class="eyebrow">POSTALES DESDE TU FUTURO</p>
        <h1>Hope.</h1>
        <p>Escribe a dónde quieres llegar, como si ya te escribieras desde allí.</p>
      </div>
      <div class="heading-actions">
        <button class="button subtle" id="new-goal">${icon('plus')} Nueva postal</button>
      </div>
    </div>
    <div class="goal-toolbar">
      <div class="segmented" role="tablist" aria-label="Postales" id="goal-tabs">
        <button role="tab" data-tab="pending" id="tab-pending"></button>
        <button role="tab" data-tab="achieved" id="tab-achieved"></button>
      </div>
      <div class="segmented" aria-label="Cómo ver tus metas">
        <button data-view="cards" aria-pressed="false">${icon('cards')} Postales</button>
        <button data-view="sky" aria-pressed="false">${icon('spark')} Constelación</button>
      </div>
    </div>
    <div class="postcards" id="postcards" role="tabpanel"></div>
    <div id="hope-sky" hidden></div>`;
  const list = main.querySelector('#postcards');
  const skyHost = main.querySelector('#hope-sky');

  // Si la postal sigue un tema, muestra cuánto llevas consolidado y lleva a repasarlo.
  function topicChip(topic) {
    const done = topicProgress(state.cards, state.progress, topic);
    const label = done ? `Repasar ${topic}: ${done.learned} de ${done.total} tarjetas consolidadas` : `${topic}: ya no tiene tarjetas`;
    return `
      <button type="button" class="postcard-chip chip-topic" data-study-topic="${esc(topic)}" aria-label="${esc(label)}" ${done ? '' : 'disabled'}>
        <span class="chip-label">Tarjetas</span>
        <strong>${esc(topic)}</strong>
        <small>${done ? `${done.learned} de ${done.total} consolidadas · ${done.seen} vistas` : 'Este tema ya no tiene tarjetas'}</small>
        <span class="chip-share" aria-hidden="true">${done ? `${done.share}%` : '—'}</span>
        <span class="chip-meter" aria-hidden="true"><i style="width:${done ? done.share : 0}%"></i></span>
      </button>`;
  }

  function postcard(goal, day) {
    const progress = goalProgress(goal);
    const dueDay = goal.due ? Number(goal.due.slice(8)) : '∞';
    return `
      <article class="postcard ${goal.color}${goal.achieved ? ' is-achieved' : ''}" data-goal="${esc(goal.id)}">
        <div class="postcard-side postcard-front">
          <header class="postcard-head">
            <span class="postcard-brand">Onhands</span>
            <span class="postcard-kind">${KIND_NAMES[goal.kind]}<small>escrita el ${formatDay(goal.created)}</small></span>
          </header>
          <h2 class="postcard-title">${esc(goal.title)}</h2>
          <div class="postcard-chips">
            <div class="postcard-chip">
              <span class="chip-label">Cuándo</span>
              <strong>${goal.due ? formatDay(goal.due) : 'Cuando llegue'}</strong>
              <small>${goal.achieved ? `cumplida el ${formatDay(goal.achieved)}` : countdown(goal, day)}</small>
              <span class="chip-date" aria-hidden="true">${dueDay}</span>
            </div>
            <div class="postcard-chip">
              <span class="chip-label">Dónde</span>
              <strong>${esc(goal.area || KIND_NAMES[goal.kind])}</strong>
              <small>${progress.total ? `${progress.done} de ${progress.total} paradas` : 'sin paradas'}</small>
              <span class="chip-pin" aria-hidden="true">${icon(goal.kind === 'estudio' ? 'cards' : 'nodes')}</span>
            </div>
            ${goal.topic ? topicChip(goal.topic) : ''}
          </div>
        </div>
        <div class="postcard-side postcard-back">
          <span class="postcard-stamp" aria-hidden="true">${icon(goal.achieved ? 'check' : 'leaf')}<small>${goal.achieved ? 'llegó' : 'en camino'}</small></span>
          <p class="postcard-message">${esc(goal.message || 'Todavía no te has escrito nada.')}</p>
          ${goal.steps.length ? `<ul class="postcard-steps">${goal.steps.map((step, index) => `
            <li><button class="postcard-step" role="checkbox" aria-checked="${step.done}" data-step="${index}"><span class="step-box" aria-hidden="true">${step.done ? icon('check') : ''}</span>${esc(step.text)}</button></li>`).join('')}</ul>` : ''}
          <p class="postcard-sign">— tú, desde el futuro</p>
        </div>
        ${goal.achieved ? `<span class="postcard-seal" aria-hidden="true">Cumplida<small>${formatDay(goal.achieved)}</small></span>` : ''}
        <div class="postcard-actions">
          <span class="postcard-tools">
            <button class="icon-button" data-edit aria-label="Editar postal" title="Editar">${icon('edit')}</button>
            ${goal.topic && topicProgress(state.cards, state.progress, goal.topic) ? `<button class="icon-button" data-see-sky="${esc(goal.topic)}" aria-label="${esc(`Ver las tarjetas de ${goal.topic} en el cielo`)}" title="Ver sus tarjetas en el cielo">${icon('spark')}</button>` : ''}
          </span>
          <button class="button ${goal.achieved ? 'subtle' : 'primary'}" data-achieve>${goal.achieved ? `${icon('repeat')} Volver al camino` : `${icon('check')} La cumplí`}</button>
        </div>
      </article>`;
  }

  function render() {
    main.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset
      .view === view)));
    const inSky = view === 'sky';
    // En la constelación el titular se recoge para que el cielo quepa en la ventana.
    main.querySelector('.page-heading').classList.toggle('compact', inSky);
    list.hidden = inSky;
    main.querySelector('#goal-tabs').hidden = inSky;
    skyHost.hidden = !inSky;
    if (inSky) {
      if (sky) sky.update();
      else sky = mountConstellation(skyHost, {
        state,
        bus,
        onOpen: openPostcard,
        onNew: () => form(),
        onCards: seeInSky
      });
      return;
    }
    sky?.dispose();
    sky = null;
    const day = localDay();
    const sorted = sortGoals(state.goals);
    main.querySelector('#tab-pending').textContent = `En camino · ${sorted.pending.length}`;
    main.querySelector('#tab-achieved').textContent = `Cumplidas · ${sorted.achieved.length}`;
    main.querySelectorAll('[data-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset
      .tab === tab)));
    const shown = sorted[tab];
    list.setAttribute('aria-labelledby', `tab-${tab}`);
    list.innerHTML = shown.length ? shown.map(goal => postcard(goal, day)).join('') : `
      <div class="postcard-empty glass">
        <span class="note-icon">${icon(tab === 'pending' ? 'spark' : 'check')}</span>
        <h2>${tab === 'pending' ? (state.goals.length ? 'No hay postales en camino.' : 'Tu primera postal está por escribir.') : 'Aquí llegarán las que cumplas.'}</h2>
        <p>${tab === 'pending' ? 'Una meta de estudio o de un proyecto: a dónde quieres llegar, para cuándo y unas líneas que te apetezca leer ese día.' : 'Cuando marques una meta como cumplida, su postal quedará sellada con la fecha.'}</p>
        ${tab === 'pending' ? `<button class="button primary" data-new>${icon('plus')} Escribir una postal</button>` : ''}
      </div>`;
  }

  function replace(next) {
    state.goals = state.goals.map(goal => goal.id === next.id ? next : goal);
    void persist();
    render();
  }

  // Un mismo formulario escribe una postal nueva o corrige una existente.
  function form(goal) {
    if (!goal && state.goals.length >= MAX_GOALS) {
      toast(`Tu espacio admite hasta ${MAX_GOALS} postales.`);
      return;
    }
    const value = key => esc(goal?.[key] ?? '');
    const kind = goal?.kind ?? 'estudio';
    const color = goal?.color ?? GOAL_COLORS[state.goals.length % GOAL_COLORS.length];
    dialog = openDialog(goal ? 'Corrige tu postal.' : 'Una postal para tu yo de mañana.', `
      <form id="goal-form">
        <label class="form-field">¿A dónde quieres llegar?<input name="title" maxlength="120" placeholder="Por ejemplo, aprobar Bases de datos" value="${value('title')}" required></label>
        <div class="goal-form-row">
          <fieldset class="choice-field"><legend>Es de</legend>
            <label class="choice-pill"><input type="radio" name="kind" value="estudio" ${kind === 'estudio' ? 'checked' : ''}> Estudios</label>
            <label class="choice-pill"><input type="radio" name="kind" value="proyecto" ${kind === 'proyecto' ? 'checked' : ''}> Proyecto</label>
          </fieldset>
          <label class="form-field">Para cuándo <span class="tiny">Opcional</span><input type="date" name="due" value="${value('due')}"></label>
        </div>
        <label class="form-field">Dónde <span class="tiny">Opcional</span><input name="area" maxlength="80" placeholder="La universidad, tu trabajo, un proyecto personal…" value="${value('area')}"></label>
        <label class="form-field">Sigue un tema de tarjetas <span class="tiny">Opcional · la postal mostrará cuánto llevas consolidado</span>
          <select name="topic">
            <option value="">Ninguno</option>
            ${[...new Set([...topicsOf(state.cards).map(item => item.name), ...(goal?.topic ? [goal.topic] : [])])].map(name => `<option value="${esc(name)}" ${goal?.topic === name ? 'selected' : ''}>${esc(name)}</option>`).join('')}
          </select>
        </label>
        ${state.goals.some(item => item.id !== goal?.id) ? `<fieldset class="choice-field goal-links"><legend>Unida a <span class="tiny">Opcional · aparecerán enlazadas en la constelación</span></legend>${state.goals.filter(item => item.id !== goal?.id).map(item => `<label class="choice-pill"><input type="checkbox" name="links" value="${esc(item.id)}" ${goal?.links?.includes(item.id) || item.links?.includes(goal?.id) ? 'checked' : ''}> ${esc(item.title)}</label>`).join('')}</fieldset>` : ''}
        <label class="form-field">Escríbete unas líneas <span class="tiny">Como si ya hubieras llegado</span><textarea name="message" rows="3" maxlength="400" placeholder="Lo conseguiste. ¿Te acuerdas de cuando parecía tan lejos?">${value('message')}</textarea></label>
        <label class="form-field">Paradas del camino <span class="tiny">Una por línea, hasta ${MAX_STEPS}</span><textarea name="steps" rows="3" maxlength="800" placeholder="Hacer el esquema del tema 1&#10;Resolver los exámenes de otros años">${esc((goal?.steps ?? []).map(step => step.text).join('\n'))}</textarea></label>
        <fieldset class="choice-field"><legend>Color del papel</legend>${GOAL_COLORS.map(name => `<label class="swatch-option"><input type="radio" name="color" value="${name}" ${name === color ? 'checked' : ''}><span class="swatch ${name}" title="${COLOR_NAMES[name]}"></span><span class="sr-only">${COLOR_NAMES[name]}</span></label>`).join('')}</fieldset>
        <div class="modal-actions">
          ${goal ? `<button class="text-button danger" id="delete-goal" type="button">${icon('trash')} Romper la postal</button>` : ''}
          <button class="button primary" type="submit">${icon(goal ? 'check' : 'plus')} ${goal ? 'Guardar cambios' : 'Enviar al futuro'}</button>
        </div>
      </form>`);
    const current = dialog;
    current.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const data = new FormData(event.target);
      const fields = {
        ...Object.fromEntries(data),
        links: data.getAll('links')
      };
      try {
        // Un lazo hecho a mano vale en los dos sentidos: al quitarlo aquí, se quita también de la otra.
        if (goal) state.goals = state.goals.map(item => item.id === goal.id ? updateGoal(item, fields) : item.links?.includes(goal.id) && !fields.links.includes(item.id) ? {
          ...item,
          links: item.links.filter(other => other !== goal.id)
        } : item);
        else {
          state.goals = [...state.goals, createGoal(fields, crypto.randomUUID(), localDay())];
          tab = 'pending';
        }
      } catch (error) {
        toast(error.message);
        return;
      }
      void persist();
      current.close();
      render();
      toast(goal ? 'Postal actualizada.' : 'Tu postal ya va de camino.');
    };
    const remove = current.querySelector('#delete-goal');
    if (remove) remove.onclick = () => {
      if (remove.dataset.armed !== 'true') {
        remove.dataset.armed = 'true';
        remove.innerHTML = `${icon('trash')} Sí, romperla para siempre`;
        return;
      }
      state.goals = removeGoal(state.goals, goal.id);
      void persist();
      current.close();
      render();
      toast('Postal eliminada.');
    };
  }

  main.querySelector('#new-goal').addEventListener('click', () => form(), {
    signal: abort.signal
  });
  main.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => {
    tab = button.dataset.tab;
    render();
  }, {
    signal: abort.signal
  }));
  // Abrir una postal desde la constelación: la misma postal, dentro de un diálogo.
  function openPostcard(id) {
    const goal = state.goals.find(item => item.id === id);
    if (!goal) return;
    dialog = openDialog('Tu postal', `<div class="postcard-dialog-body">${postcard(goal, localDay())}</div>`, 'postcard-dialog');
    const current = dialog;
    const body = current.querySelector('.postcard-dialog-body');
    body.addEventListener('click', event => {
      handleAction(event);
      // Si la postal sigue abierta (marcar una parada, sellarla), se vuelve a dibujar.
      const updated = state.goals.find(item => item.id === id);
      if (current.open && body.isConnected && updated) body.innerHTML = postcard(updated, localDay());
    });
  }

  // Las tarjetas del tema que sigue una postal, como constelación en el cielo de Flashcards.
  function seeInSky(topic) {
    if (dialog?.open) dialog.close();
    location.hash = `#/flashcards?tab=sky&tema=${encodeURIComponent(topic)}`;
  }

  function handleAction(event) {
    const study = event.target.closest('[data-study-topic]');
    if (study) {
      state.study.topic = study.dataset.studyTopic;
      state.study.section = null;
      state.study.table = null;
      void persist();
      if (dialog?.open) dialog.close();
      location.hash = '#/flashcards?tab=study';
      return;
    }
    const see = event.target.closest('[data-see-sky]');
    if (see) {
      seeInSky(see.dataset.seeSky);
      return;
    }
    const card = event.target.closest('[data-goal]');
    if (!card) return;
    const goal = state.goals.find(item => item.id === card.dataset.goal);
    const step = event.target.closest('[data-step]');
    if (step) replace(toggleStep(goal, Number(step.dataset.step)));
    else if (event.target.closest('[data-edit]')) form(goal);
    else if (event.target.closest('[data-achieve]')) {
      const done = !goal.achieved;
      replace(setAchieved(goal, done ? localDay() : null));
      toast(done ? 'Sellada. Lo que te escribiste ya es verdad.' : 'La postal vuelve al camino.');
    }
  }

  list.addEventListener('click', event => {
    if (event.target.closest('[data-new]')) form();
    else handleAction(event);
  }, {
    signal: abort.signal
  });
  main.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
    view = lastView = button.dataset.view;
    render();
  }, {
    signal: abort.signal
  }));
  // El cielo de Flashcards enlaza a una postal: #/hope?postal=<id>. Se abre encima de su pestaña.
  const linked = new URLSearchParams(location.hash.split('?')[1] ?? '').get('postal');
  const linkedGoal = state.goals.find(goal => goal.id === linked);
  if (location.hash.includes('?')) history.replaceState(null, '', '#/hope');
  if (linkedGoal && view === 'cards') tab = linkedGoal.achieved ? 'achieved' : 'pending';
  render();
  if (linkedGoal) openPostcard(linkedGoal.id);
  return () => {
    abort.abort();
    sky?.dispose();
    if (dialog?.open) dialog.close();
  };
}
