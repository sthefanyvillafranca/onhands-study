import { tableJourney } from '../core/journey.js';
import { escapeHTML as esc, icon } from '../ui.js';

const PAGE_SIZE = 5;
const TRAIL = 'M 70 245 C 156 245 184 169 270 177 S 407 258 505 224 S 635 137 730 155 S 861 205 970 118';

// SVG articulado: la caminata y la respiración se animan con CSS; la posición solo
// cambia al cambiar el trabajo guardado. No hay un temporizador que regale avance.
const walker = `
  <svg class="journey-person" viewBox="0 0 64 100" aria-hidden="true">
    <ellipse class="journey-shadow" cx="32" cy="94" rx="19" ry="4"/>
    <g class="journey-body">
      <g class="journey-leg journey-leg-back"><path d="M29 60 24 77 19 90"/><path class="journey-boot" d="M19 90h10"/></g>
      <g class="journey-arm journey-arm-back"><path d="M30 36 40 49 48 52"/></g>
      <path class="journey-hair" d="M23 17c-9 5-9 19-4 28l16-5 5-21Z"/>
      <rect class="journey-pack" x="13" y="34" width="17" height="25" rx="6" transform="rotate(7 22 46)"/>
      <path class="journey-coat" d="M26 32q10-2 14 9l2 23q-13 6-22-2l3-23Z"/>
      <path class="journey-strap" d="M26 35q-4 12-3 19"/>
      <g class="journey-leg journey-leg-front"><path d="M34 62 37 78 39 90"/><path class="journey-boot" d="M39 90h10"/></g>
      <path class="journey-skin" d="M30 26v9q4 4 8 0l-2-10Z"/>
      <path class="journey-skin" d="M25 14q12-9 18 2v9q-1 8-10 7-10-2-8-18Z"/>
      <path class="journey-hair" d="M23 23q-4-15 9-16 14-1 14 12-6 2-12-5-1 8-11 9Z"/>
      <circle class="journey-eye" cx="41" cy="23" r="1.2"/>
      <path class="journey-scarf" d="M26 33q7 5 13 0l1 6q-8 3-16-1Z"/>
      <path class="journey-scarf-tail" d="M27 36Q16 42 7 36l3 8q12 1 19-6Z"/>
      <g class="journey-arm journey-arm-front"><path d="M32 40 30 54 39 61"/><circle class="journey-skin" cx="39" cy="61" r="3"/></g>
    </g>
  </svg>`;

export function mountJourney(host, { table, state, onList, onGoal, onNew }) {
  let model, page = 0, selectedId = null, frame = 0, position = 0, lastTable = null;
  let paused = false, inView = true, destroyed = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const abort = new AbortController();
  host.className = 'table-journey';
  host.innerHTML = `
    <section class="journey" aria-labelledby="journey-title">
      <header class="journey-heading">
        <div><p class="eyebrow">PASO A PASO · TU RECORRIDO</p><h3 id="journey-title"></h3><p class="journey-intro"></p></div>
        <div class="journey-summary"><strong class="journey-percent"></strong><span>de tus pasos</span><small class="journey-count"></small></div>
      </header>
      <div class="journey-scene">
        <div class="journey-sun" aria-hidden="true"></div>
        <span class="journey-cloud journey-cloud-one" aria-hidden="true"></span><span class="journey-cloud journey-cloud-two" aria-hidden="true"></span>
        <svg class="journey-landscape" viewBox="0 0 1040 320" preserveAspectRatio="none" aria-hidden="true">
          <path class="journey-hill-far" d="M0 184Q120 97 268 157T545 132T804 117T1040 83V320H0Z"/>
          <path class="journey-hill-mid" d="M0 233Q134 145 300 221T593 189T823 163T1040 156V320H0Z"/>
          <path class="journey-hill-near" d="M0 286Q191 257 325 286T641 265T1040 213V320H0Z"/>
          <path class="journey-trail-edge" d="${TRAIL}"/>
          <path class="journey-trail" d="${TRAIL}"/>
          <path class="journey-trail-dots" d="${TRAIL}"/>
          <path class="journey-trail-done" d="${TRAIL}"/>
          <g class="journey-plants" fill="none" stroke-linecap="round">
            <path d="M119 276v-18m0 9-6-5m6 11 7-6M395 195v-15m0 9-5-5m5 9 6-5M632 221v-16m0 8-6-6m6 12 7-7M893 119v-18m0 9-6-5m6 10 5-5"/>
          </g>
        </svg>
        <div class="journey-stations"></div>
        <div class="journey-traveler"><span class="journey-you">Estás aquí</span>${walker}</div>
        <div class="journey-scene-tools"><span class="journey-page-label"></span><button type="button" class="journey-pause" aria-label="Pausar animación" aria-pressed="false">${icon('pause')}<span>Pausar</span></button></div>
      </div>
      <div class="journey-stage-list" aria-label="Etapas del recorrido"></div>
      <div class="journey-navigation"><button type="button" class="text-button" data-journey-prev>← Anteriores</button><span></span><button type="button" class="text-button" data-journey-next>Siguientes →</button></div>
      <footer class="journey-footer"><div class="journey-next" aria-live="polite"></div><button type="button" class="button subtle journey-action"></button></footer>
      <details class="journey-explanation"><summary>¿Cómo avanza?</summary><p>El camino usa los pasos de las listas de esta mesa y las paradas de sus postales de Hope. Cada grupo de una lista y cada postal es una etapa. Sellar una postal es su último paso. La caminante avanza por la primera etapa pendiente; si haces otras antes, también quedan contadas. Crear tarjetas, dejar pasar el tiempo o abrir la mesa no suma progreso.</p></details>
    </section>`;
  const root = host.querySelector('.journey');
  const path = host.querySelector('.journey-trail');
  const trailDone = host.querySelector('.journey-trail-done');
  const traveler = host.querySelector('.journey-traveler');
  const totalLength = path.getTotalLength();
  const canMove = () => !paused && inView && !document.hidden && state.preferences.motion && !reduced.matches;
  const pageStages = () => model.stages.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const point = value => path.getPointAtLength(totalLength * Math.max(0, Math.min(1, value)));
  function place(value) {
    position = value;
    const p = point(value);
    traveler.style.left = `${p.x / 1040 * 100}%`;
    traveler.style.top = `${p.y / 320 * 100}%`;
    trailDone.style.strokeDasharray = `${totalLength * value} ${totalLength}`;
  }
  function destination() {
    return Math.max(0, Math.min(1, (model.position - page * PAGE_SIZE) / (pageStages().length || 1)));
  }
  function syncMotion() {
    root.classList.toggle('is-paused', !canMove());
    if (!canMove()) {
      cancelAnimationFrame(frame);
      frame = 0;
      place(destination());
    }
  }
  function moveTo(value, animate) {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!animate || !canMove() || Math.abs(position - value) < .0001) return place(value);
    const from = position, start = performance.now();
    const duration = Math.max(650, Math.min(2600, Math.abs(value - from) * 6500));
    function tick(now) {
      if (destroyed) return;
      const t = Math.min(1, (now - start) / duration);
      place(from + (value - from) * (t * t * (3 - 2 * t)));
      if (t < 1) frame = requestAnimationFrame(tick);
      else frame = 0;
    }
    frame = requestAnimationFrame(tick);
  }
  function selectStage() {
    return model.stages.find(stage => stage.id === selectedId) ?? model.current ?? model.stages.at(-1);
  }
  function renderDetails() {
    const selected = selectStage();
    host.querySelector('.journey-next').innerHTML = !model.total ? '<span>TU PRIMER PASO</span><strong>Todo empieza con una pequeña meta.</strong><p>Añade una lista o vincula tus postales de Hope a esta mesa.</p>' : model.complete && !selectedId ? '<span>RECORRIDO COMPLETADO</span><strong>Lo que parecía lejos, ya está hecho.</strong><p>Todas las etapas de esta mesa están cumplidas.</p>' : `<span>${selected.done === selected.total ? 'ETAPA CUMPLIDA' : selected.id === model.current?.id ? 'TU SIGUIENTE PASO' : 'EN ESTA ETAPA'} · ${selected.done} / ${selected.total}</span><strong>${esc(selected.next || selected.title)}</strong><p>${esc(selected.title)}</p>`;
    const action = host.querySelector('.journey-action');
    action.innerHTML = `${icon(model.total ? selected.kind === 'list' ? 'paste' : 'open' : 'plus')} ${model.total ? selected.kind === 'list' ? 'Abrir esta lista' : 'Abrir esta meta' : 'Añadir mis pasos'}`;
    host.querySelectorAll('[data-journey-stage]').forEach(button => button.setAttribute('aria-pressed', String(model.stages[Number(button.dataset.journeyStage)]?.id === selected?.id)));
  }
  function renderRoute(animate = false) {
    const visible = pageStages();
    const start = page * PAGE_SIZE;
    host.querySelector('.journey-stations').innerHTML = `<span class="journey-start" style="left:6.73%;top:76.56%">${page ? 'Continúa' : 'Inicio'}</span>` + visible.map((stage, index) => {
      const p = point((index + 1) / visible.length);
      return `<button type="button" class="journey-station${stage.done === stage.total ? ' is-done' : ''}${stage.id === model.current?.id ? ' is-current' : ''}" data-journey-stage="${start + index}" style="left:${p.x / 1040 * 100}%;top:${p.y / 320 * 100}%" aria-label="${esc(`Etapa ${start + index + 1}: ${stage.title}. ${stage.done} de ${stage.total} pasos`)}"><span>${stage.done === stage.total ? icon('check') : start + index + 1}</span><i></i></button>`;
    }).join('');
    host.querySelector('.journey-stage-list').innerHTML = visible.map((stage, index) => `<button type="button" class="journey-stage${stage.done === stage.total ? ' is-done' : ''}" data-journey-stage="${start + index}" aria-pressed="false"><span class="journey-stage-number">${stage.done === stage.total ? icon('check') : String(start + index + 1).padStart(2, '0')}</span><span><strong>${esc(stage.title)}</strong><small>${stage.done} de ${stage.total} pasos · ${esc(stage.context)}</small></span><span class="journey-stage-meter" aria-hidden="true"><i style="width:${stage.done / stage.total * 100}%"></i></span></button>`).join('');
    host.querySelector('.journey-stage-list').hidden = !visible.length;
    host.querySelector('.journey-navigation').hidden = model.stages.length <= PAGE_SIZE;
    host.querySelector('[data-journey-prev]').disabled = page === 0;
    host.querySelector('[data-journey-next]').disabled = (page + 1) * PAGE_SIZE >= model.stages.length;
    host.querySelector('.journey-navigation > span').textContent = `Etapas ${start + 1}–${start + visible.length} de ${model.stages.length}`;
    host.querySelector('.journey-page-label').textContent = !model.total ? 'Punto de partida' : model.complete ? 'Has llegado' : `Etapa ${model.currentIndex + 1} de ${model.stages.length}`;
    traveler.hidden = model.position < start || model.position > start + visible.length;
    root.classList.toggle('is-complete', model.complete);
    renderDetails();
    moveTo(destination(), animate);
    syncMotion();
  }
  function update(nextTable) {
    const previous = model;
    table = nextTable;
    model = tableJourney(table, state);
    const changed = lastTable !== table.id;
    const shapeChanged = previous?.stages.map(stage => stage.id).join('|') !== model.stages.map(stage => stage.id).join('|');
    const oldPage = page;
    if (changed || shapeChanged || previous?.position !== model.position) {
      page = Math.floor(Math.max(0, model.complete ? model.stages.length - 1 : model.currentIndex) / PAGE_SIZE);
      selectedId = null;
    }
    lastTable = table.id;
    host.querySelector('#journey-title').textContent = `Tu camino en ${table.name}`;
    host.querySelector('.journey-intro').textContent = !model.done ? 'Estás al comienzo. Un paso pequeño también cuenta.' : model.complete ? 'Cada paso que diste te trajo hasta aquí.' : 'Un poco más cerca, a tu ritmo.';
    host.querySelector('.journey-percent').textContent = `${model.percent}%`;
    host.querySelector('.journey-count').textContent = `${model.done} de ${model.total} pasos · ${model.completed} ${model.completed === 1 ? 'hito cumplido' : 'hitos cumplidos'}`;
    renderRoute(!changed && !shapeChanged && oldPage === page);
  }
  host.addEventListener('click', event => {
    const stage = event.target.closest('[data-journey-stage]');
    if (stage) {
      selectedId = model.stages[Number(stage.dataset.journeyStage)].id;
      renderDetails();
    } else if (event.target.closest('[data-journey-prev], [data-journey-next]')) {
      page += event.target.closest('[data-journey-prev]') ? -1 : 1;
      selectedId = pageStages()[0]?.id ?? null;
      renderRoute();
    } else if (event.target.closest('.journey-pause')) {
      paused = !paused;
      const button = host.querySelector('.journey-pause');
      button.setAttribute('aria-pressed', String(paused));
      button.setAttribute('aria-label', paused ? 'Reanudar animación' : 'Pausar animación');
      button.innerHTML = `${icon(paused ? 'play' : 'pause')}<span>${paused ? 'Reanudar' : 'Pausar'}</span>`;
      syncMotion();
    } else if (event.target.closest('.journey-action')) {
      const selected = selectStage();
      if (!selected) onNew();
      else if (selected.kind === 'list') onList(selected.source);
      else onGoal(selected.source);
    }
  }, { signal: abort.signal });
  // También respeta los ajustes al cambiarlos sin salir de la mesa.
  const settings = new MutationObserver(syncMotion);
  settings.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  const visibility = new IntersectionObserver(entries => {
    inView = entries[0].isIntersecting;
    syncMotion();
  });
  visibility.observe(host);
  reduced.addEventListener('change', syncMotion, { signal: abort.signal });
  document.addEventListener('visibilitychange', syncMotion, { signal: abort.signal });
  update(table);
  return {
    update,
    dispose() {
      destroyed = true;
      cancelAnimationFrame(frame);
      abort.abort();
      settings.disconnect();
      visibility.disconnect();
    }
  };
}
