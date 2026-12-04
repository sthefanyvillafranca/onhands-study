import {
  icon,
  escapeHTML as esc
} from '../ui.js';
import {
  fitView,
  zoomAt,
  clamp
} from '../core/geometry.js';
import {
  localDay
} from '../core/study.js';
import {
  goalProgress,
  countdown,
  formatDay
} from '../core/goals.js';
import {
  topicProgress
} from '../core/links.js';
import {
  goalLinks,
  neighborsOf,
  layoutStars,
  starInDirection
} from '../core/constellation.js';

const REASONS = {
  tema: 'mismo tema',
  fecha: 'fechas cercanas',
  lugar: 'mismo lugar',
  mano: 'unidas a mano'
};
// El trazo de un lazo lo decide su motivo más fuerte; la leyenda explica cada uno.
const PRIORITY = ['mano', 'tema', 'lugar', 'fecha'];
const TINTS = {
  peach: '#ffd2b3',
  mint: '#c9f1dc',
  blue: '#c6e2f5',
  lavender: '#ddd3f3'
};
const shorten = (text, max = 26) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset
  .motion === 'false';

// Cuánto ha avanzado una meta: sus paradas, si tiene; si no, el tema que sigue; cumplida, entera.
function brightness(goal, state) {
  if (goal.achieved) return 1;
  const steps = goalProgress(goal);
  if (steps.total) return steps.done / steps.total;
  const topic = goal.topic ? topicProgress(state.cards, state.progress, goal.topic) : null;
  return topic ? topic.share / 100 : 0;
}

// Hope como constelación: cada postal es una estrella y se viaja de una a otra por sus lazos,
// con el ratón, el teclado o las manos.
export function mountConstellation(host, {
  state,
  bus,
  onOpen,
  onNew,
  initial = null
}) {
  const abort = new AbortController();
  const listen = (target, type, handler, options = {}) => target.addEventListener(type, handler, {
    ...options,
    signal: abort.signal
  });
  let goals = [],
    links = [],
    layout = null,
    view = {
      x: 0,
      y: 0,
      scale: 1
    },
    fitted = view,
    current = initial,
    hovered = null,
    dragging = null,
    animation = 0,
    dustFrame = 0;

  host.innerHTML = `
    <div class="sky-layout">
      <div class="sky" id="sky">
        <canvas class="sky-dust" aria-hidden="true"></canvas>
        <svg class="sky-map" role="group" aria-label="Constelación de tus postales">
          <defs>${Object.entries(TINTS).map(([name, color]) => `<radialGradient id="glow-${name}"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".35" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('')}</defs>
          <g class="sky-world"></g>
        </svg>
        <ul class="sky-legend" aria-label="Qué une a dos estrellas">
          ${PRIORITY.map(kind => `<li><svg width="26" height="8" aria-hidden="true"><line class="sky-link kind-${kind}" x1="1" y1="4" x2="25" y2="4"/></svg>${REASONS[kind]}</li>`).join('')}
        </ul>
        <div class="sky-zoom">
          <button class="icon-button" data-sky-zoom="out" aria-label="Alejar">${icon('minus')}</button>
          <button class="icon-button" data-sky-zoom="fit" aria-label="Ver todo el cielo" title="Ver todo · Esc o puño">${icon('focus')}</button>
          <button class="icon-button" data-sky-zoom="in" aria-label="Acercar">${icon('plus')}</button>
        </div>
      </div>
      <aside class="sky-panel glass" aria-live="polite"></aside>
    </div>
    <p class="sky-hint">${icon('swipe')} Desliza la mano para viajar a la estrella vecina <span>·</span> ${icon('hand')} abre la palma para leer su postal <span>·</span> cierra el puño para ver todo el cielo. <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Intro</kbd> <kbd>Esc</kbd></p>`;
  const sky = host.querySelector('#sky');
  const svg = host.querySelector('.sky-map');
  const world = host.querySelector('.sky-world');
  const panel = host.querySelector('.sky-panel');
  const canvas = host.querySelector('.sky-dust');

  // ——— Polvo de estrellas: un fondo de partículas que se desplaza un poco con la cámara ———
  const dust = Array.from({
    length: 170
  }, (_, index) => {
    const seed = Math.sin(index * 12.9898) * 43758.5453;
    const random = offset => Math.abs(Math.sin(seed + offset) * 10000) % 1;
    return {
      x: random(1),
      y: random(2),
      size: .4 + random(3) * 1.3,
      phase: random(4) * Math.PI * 2,
      depth: .04 + random(5) * .16
    };
  });

  function drawDust(time = 0) {
    const width = sky.clientWidth,
      height = sky.clientHeight,
      ratio = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    for (const particle of dust) {
      const x = ((particle.x * width + view.x * particle.depth) % width + width) % width;
      const y = ((particle.y * height + view.y * particle.depth) % height + height) % height;
      const twinkle = reducedMotion() ? .55 : .35 + .35 * (1 + Math.sin(time / 1400 + particle.phase)) / 2;
      context.globalAlpha = twinkle;
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(x, y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  // El brillo se anima despacio, a unas 20 imágenes por segundo, solo con la pestaña a la vista.
  let lastDust = 0;

  function dustLoop(time) {
    dustFrame = requestAnimationFrame(dustLoop);
    if (document.hidden || time - lastDust < 50) return;
    lastDust = time;
    drawDust(time);
  }

  // ——— Cámara ———
  function apply() {
    world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.scale})`);
    // Como en un mapa del cielo: al acercarse se separan las estrellas, pero no crecen.
    world.style.setProperty('--inv', String(1 / view.scale));
    // Muy lejos (por ejemplo, el cielo entero en un móvil) los nombres se pisarían: solo se ven
    // los de la estrella actual, sus vecinas y la que señalas.
    sky.classList.toggle('is-far', view.scale < .6);
    if (reducedMotion()) drawDust();
  }

  function size() {
    const width = sky.clientWidth,
      height = sky.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    return {
      width,
      height
    };
  }

  function fit() {
    if (!layout?.width) return;
    const {
      width,
      height
    } = size();
    fitted = fitView(width, height, layout.width, layout.height, 24);
    view = {
      ...fitted
    };
    apply();
  }

  function moveTo(target) {
    cancelAnimationFrame(animation);
    if (reducedMotion()) {
      view = target;
      apply();
      return;
    }
    const start = {
        ...view
      },
      began = performance.now(),
      duration = 520;
    const step = now => {
      const t = Math.min(1, (now - began) / duration);
      const ease = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      view = {
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        scale: start.scale + (target.scale - start.scale) * ease
      };
      apply();
      if (t < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }

  function centerOn(id) {
    const point = layout?.positions.get(id);
    if (!point) return;
    const {
      width,
      height
    } = size();
    const scale = clamp(Math.max(view.scale, fitted.scale * 1.7), fitted.scale, fitted.scale * 4);
    moveTo({
      scale,
      x: width / 2 - point.x * scale,
      y: height / 2 - point.y * scale
    });
  }

  // ——— Dibujo ———
  function draw() {
    goals = state.goals;
    links = goalLinks(goals);
    layout = layoutStars(goals, links);
    if (current && !goals.some(goal => goal.id === current)) current = null;
    if (!goals.length) {
      world.innerHTML = '';
      sky.classList.add('is-empty');
      panel.innerHTML = `
        <h2>Tu cielo está vacío.</h2>
        <p>Cada postal que escribas aparecerá aquí como una estrella. Las que compartan tema, fechas cercanas o lugar quedarán unidas.</p>
        <button class="button primary" data-sky-new>${icon('plus')} Escribir una postal</button>`;
      return;
    }
    sky.classList.remove('is-empty');
    const near = new Set(current ? neighborsOf(links, current).map(item => item.id) : []);
    const edges = links.map(link => {
      const a = layout.positions.get(link.a),
        b = layout.positions.get(link.b);
      const kind = PRIORITY.find(item => link.kinds.includes(item));
      const lit = current && (link.a === current || link.b === current);
      return `<line class="sky-link kind-${kind}${lit ? ' is-lit' : ''}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="stroke-width:${1 + (link.kinds.length - 1) * .6}"/>`;
    }).join('');
    const stars = goals.map(goal => {
      const point = layout.positions.get(goal.id);
      const light = brightness(goal, state);
      const classes = ['star', goal.color, goal.achieved ? 'is-achieved' : '', goal.id === current ? 'is-current' : '',
        near.has(goal.id) ? 'is-near' : '', goal.id === hovered ? 'is-hovered' : ''
      ].filter(Boolean).join(' ');
      const label = `${goal.title}. ${goal.achieved ? `Cumplida el ${formatDay(goal.achieved)}` : countdown(goal, localDay())}. ${plural(neighborsOf(links, goal.id).length, 'lazo', 'lazos')}.`;
      return `<g class="${classes}" data-star="${esc(goal.id)}" transform="translate(${point.x} ${point.y})" tabindex="0" role="button" aria-label="${esc(label)}">
        <g class="star-body">
        <circle class="star-hit" r="30"/>
        <circle class="star-halo" r="${30 + light * 22}" fill="url(#glow-${goal.color})" style="opacity:${.45 + light * .55}"/>
        ${goal.achieved ? '<circle class="star-ring" r="13"/>' : ''}
        <circle class="star-core" r="${4.5 + light * 3.5}"/>
        <text class="star-label" y="${goal.achieved ? 34 : 30}">${esc(shorten(goal.title))}</text>
        </g>
      </g>`;
    }).join('');
    world.innerHTML = `<g class="sky-links">${edges}</g><g class="sky-stars">${stars}</g>`;
    renderPanel();
  }

  function renderPanel() {
    if (!goals.length) return;
    const goal = goals.find(item => item.id === current);
    if (!goal) {
      const achieved = goals.filter(item => item.achieved).length;
      panel.innerHTML = `
        <h2>Tu cielo</h2>
        <dl class="sky-stats">
          <div><dt>Estrellas</dt><dd>${goals.length}</dd></div>
          <div><dt>Lazos</dt><dd>${links.length}</dd></div>
          <div><dt>Cumplidas</dt><dd>${achieved}</dd></div>
        </dl>
        <p>Cuanto más brilla una estrella, más cerca está su meta. Elige una, usa las flechas o desliza la mano para empezar el viaje.</p>
        ${links.length ? '' : '<p class="tiny">Todavía no hay lazos. Dos postales se unen si siguen el mismo tema, si sus fechas caen a menos de un mes o si comparten «Dónde». También puedes unirlas a mano al editarlas.</p>'}`;
      return;
    }
    const steps = goalProgress(goal);
    const topic = goal.topic ? topicProgress(state.cards, state.progress, goal.topic) : null;
    const neighbors = neighborsOf(links, goal.id).map(item => ({
      ...item,
      goal: goals.find(other => other.id === item.id)
    }));
    panel.innerHTML = `
      <p class="sky-kicker">${goal.kind === 'estudio' ? 'Estudios' : 'Proyecto'}${goal.area ? ` · ${esc(goal.area)}` : ''}</p>
      <h2>${esc(goal.title)}</h2>
      <dl class="sky-stats">
        <div><dt>Cuándo</dt><dd>${goal.achieved ? `Cumplida el ${formatDay(goal.achieved)}` : goal.due ? `${formatDay(goal.due)} · ${countdown(goal, localDay())}` : 'Sin fecha'}</dd></div>
        ${steps.total ? `<div><dt>Paradas</dt><dd>${steps.done} de ${steps.total}</dd></div>` : ''}
        ${topic ? `<div><dt>Tarjetas</dt><dd>${topic.share} % consolidadas</dd></div>` : ''}
      </dl>
      ${goal.message ? `<p class="sky-message">${esc(goal.message)}</p>` : ''}
      <button class="button primary" data-sky-open>${icon('eye')} Abrir la postal</button>
      ${neighbors.length ? `<h3>Unida a</h3><ul class="sky-neighbors">${neighbors.map(item => `
        <li><button type="button" data-sky-go="${esc(item.id)}"><strong>${esc(item.goal.title)}</strong><small>${item.kinds.map(kind => REASONS[kind]).join(' · ')}</small></button></li>`).join('')}</ul>` : '<p class="tiny">Esta estrella aún no está unida a ninguna.</p>'}`;
  }

  function select(id, {
    focus = true
  } = {}) {
    if (!layout?.positions.has(id)) return;
    current = id;
    draw();
    centerOn(id);
    if (focus) world.querySelector(`[data-star="${CSS.escape(id)}"]`)?.focus({
      preventScroll: true
    });
  }

  function travel(direction) {
    if (!goals.length) return;
    if (!current) {
      select(goals[0].id);
      return;
    }
    const next = starInDirection(layout.positions, links, current, direction);
    if (next) select(next);
    else sky.animate?.([{
      transform: `translateX(${direction === 'left' ? 6 : direction === 'right' ? -6 : 0}px)`
    }, {
      transform: 'none'
    }], {
      duration: 180
    });
  }

  function overview() {
    current = null;
    draw();
    const {
      width,
      height
    } = size();
    fitted = fitView(width, height, layout?.width || width, layout?.height || height, 24);
    moveTo({
      ...fitted
    });
  }

  function zoom(factor, cx, cy) {
    const box = sky.getBoundingClientRect();
    cancelAnimationFrame(animation);
    view = zoomAt(view, factor, cx ?? box.width / 2, cy ?? box.height / 2, fitted.scale * .5, fitted.scale * 5);
    apply();
  }

  // ——— Ratón y teclado ———
  listen(world, 'click', event => {
    const star = event.target.closest('[data-star]');
    if (star && !dragging?.moved) select(star.dataset.star);
  });
  listen(world, 'focusin', event => {
    const star = event.target.closest('[data-star]');
    if (star && star.dataset.star !== current) select(star.dataset.star, {
      focus: false
    });
  });
  listen(svg, 'pointerdown', event => {
    if (event.button !== 0) return;
    cancelAnimationFrame(animation);
    dragging = {
      x: event.clientX,
      y: event.clientY,
      moved: false
    };
  });
  listen(svg, 'pointermove', event => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x,
      dy = event.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(dx, dy) < 4) return;
    if (!dragging.moved) svg.setPointerCapture(event.pointerId);
    dragging.moved = true;
    view.x += dx;
    view.y += dy;
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    sky.classList.add('is-dragging');
    apply();
  });
  const release = () => {
    sky.classList.remove('is-dragging');
    // El clic que sigue a un arrastre no debe elegir estrella.
    setTimeout(() => {
      dragging = null;
    });
  };
  listen(svg, 'pointerup', release);
  listen(svg, 'pointercancel', release);
  listen(svg, 'wheel', event => {
    event.preventDefault();
    const box = sky.getBoundingClientRect();
    zoom(Math.exp(-event.deltaY * .0015), event.clientX - box.left, event.clientY - box.top);
  }, {
    passive: false
  });
  listen(host, 'click', event => {
    const go = event.target.closest('[data-sky-go]');
    const zoomButton = event.target.closest('[data-sky-zoom]');
    if (go) select(go.dataset.skyGo);
    else if (event.target.closest('[data-sky-open]') && current) onOpen(current);
    else if (event.target.closest('[data-sky-new]')) onNew();
    else if (zoomButton) {
      if (zoomButton.dataset.skyZoom === 'fit') overview();
      else zoom(zoomButton.dataset.skyZoom === 'in' ? 1.3 : 1 / 1.3);
    }
  });
  const ARROWS = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down'
  };
  listen(window, 'keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target
      .closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (ARROWS[event.key]) {
      event.preventDefault();
      travel(ARROWS[event.key]);
    } else if (event.key === 'Enter' && event.target.closest?.('[data-star]') && current) {
      event.preventDefault();
      onOpen(current);
    } else if (event.key === 'Escape' && current) overview();
  });

  // ——— Gestos ———
  // El cursor de la mano resalta la estrella más cercana; la palma viaja a ella o, si ya está
  // allí, abre la postal; deslizar viaja a la vecina y el puño muestra todo el cielo.
  const blocked = () => Boolean(document.querySelector('dialog[open]'));
  const unsubscribe = [
    bus.on('cursor', point => {
      if (!point || !layout?.width) return;
      const box = sky.getBoundingClientRect();
      let best = null,
        bestDistance = 46;
      for (const [id, star] of layout.positions) {
        const x = box.left + view.x + star.x * view.scale,
          y = box.top + view.y + star.y * view.scale;
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = id;
        }
      }
      if (best === hovered) return;
      hovered = best;
      world.querySelectorAll('[data-star]').forEach(star => star.classList.toggle('is-hovered', star.dataset.star ===
        hovered));
    }),
    bus.on('palm', () => {
      if (blocked()) return;
      if (hovered && hovered !== current) select(hovered);
      else if (current) onOpen(current);
      else if (goals.length) select(goals[0].id);
    }),
    bus.on('swipe', detail => {
      if (!blocked()) travel(detail.direction === 'right' ? 'right' : 'left');
    }),
    bus.on('fist', () => {
      if (!blocked()) overview();
    }),
    bus.on('pinch-move', detail => {
      if (blocked()) return;
      cancelAnimationFrame(animation);
      view.x += detail.dx;
      view.y += detail.dy;
      apply();
    }),
    bus.on('zoom', detail => {
      if (blocked()) return;
      const box = sky.getBoundingClientRect();
      zoom(detail.factor, detail.cx - box.left, detail.cy - box.top);
    })
  ];

  let lastSize = '';
  const observer = new ResizeObserver(() => {
    const key = `${sky.clientWidth}x${sky.clientHeight}`;
    if (key === lastSize) return;
    lastSize = key;
    fit();
    if (current) centerOn(current);
    drawDust();
  });
  draw();
  observer.observe(sky);
  if (!reducedMotion()) dustFrame = requestAnimationFrame(dustLoop);

  return {
    // Tras cambiar una postal se redibuja el cielo sin mover la cámara.
    update() {
      draw();
    },
    dispose() {
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(animation);
      cancelAnimationFrame(dustFrame);
      unsubscribe.forEach(off => off());
    }
  };
}
