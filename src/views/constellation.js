import {
  icon,
  escapeHTML as esc
} from '../ui.js';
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
  layoutStars
} from '../core/constellation.js';
import {
  mountSky
} from './sky.js';

const REASONS = {
  tema: 'mismo tema',
  fecha: 'fechas cercanas',
  lugar: 'mismo lugar',
  mano: 'unidas a mano'
};
// El trazo de un lazo lo decide su motivo más fuerte; la leyenda explica cada uno.
const PRIORITY = ['mano', 'tema', 'lugar', 'fecha'];
export const TINTS = {
  peach: '#ffd2b3',
  mint: '#c9f1dc',
  blue: '#c6e2f5',
  lavender: '#ddd3f3'
};
export const glowDefs = () => Object.entries(TINTS).map(([name, color]) =>
  `<radialGradient id="glow-${name}"><stop offset="0" stop-color="${color}" stop-opacity=".75"/><stop offset=".35" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
).join('');
export const shorten = (text, max = 26) => text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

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
  onCards,
  initial = null
}) {
  return mountSky(host, {
    label: 'Constelación de tus postales',
    defs: glowDefs(),
    legend: PRIORITY.map(kind =>
      `<li><svg width="26" height="8" aria-hidden="true"><line class="sky-link kind-${kind}" x1="1" y1="4" x2="25" y2="4"/></svg>${REASONS[kind]}</li>`
    ).join(''),
    hint: `${icon('swipe')} Desliza la mano para viajar a la estrella vecina <span>·</span> ${icon('hand')} abre la palma para leer su postal <span>·</span> cierra el puño para ver todo el cielo. <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Intro</kbd> <kbd>Esc</kbd>`,
    bus,
    initial,
    build() {
      const goals = state.goals;
      const links = goalLinks(goals);
      const layout = layoutStars(goals, links);
      return {
        ...layout,
        ids: goals.map(goal => goal.id),
        links,
        goals
      };
    },
    renderWorld({
      goals,
      links,
      positions
    }) {
      const edges = links.map(link => {
        const a = positions.get(link.a),
          b = positions.get(link.b);
        const kind = PRIORITY.find(item => link.kinds.includes(item));
        return `<line class="sky-link kind-${kind}" data-a="${esc(link.a)}" data-b="${esc(link.b)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" style="stroke-width:${1 + (link.kinds.length - 1) * .6}"/>`;
      }).join('');
      const stars = goals.map(goal => {
        const point = positions.get(goal.id);
        const light = brightness(goal, state);
        const label = `${goal.title}. ${goal.achieved ? `Cumplida el ${formatDay(goal.achieved)}` : countdown(goal, localDay())}. ${plural(neighborsOf(links, goal.id).length, 'lazo', 'lazos')}.`;
        return `<g class="star ${goal.color}${goal.achieved ? ' is-achieved' : ''}" data-star="${esc(goal.id)}" transform="translate(${point.x} ${point.y})" role="button" aria-label="${esc(label)}">
          <g class="star-body">
          <circle class="star-hit" r="30"/>
          <circle class="star-halo" r="${30 + light * 22}" fill="url(#glow-${goal.color})" style="opacity:${.45 + light * .55}"/>
          ${goal.achieved ? '<circle class="star-ring" r="13"/>' : ''}
          <circle class="star-core" r="${4.5 + light * 3.5}"/>
          <text class="star-label" y="${goal.achieved ? 34 : 30}">${esc(shorten(goal.title))}</text>
          </g>
        </g>`;
      }).join('');
      return `<g class="sky-links">${edges}</g><g class="sky-stars">${stars}</g>`;
    },
    renderPanel({
      goals,
      links
    }, current) {
      if (!goals.length) return `
        <h2>Tu cielo está vacío.</h2>
        <p>Cada postal que escribas aparecerá aquí como una estrella. Las que compartan tema, fechas cercanas o lugar quedarán unidas.</p>
        <button class="button primary" data-sky-action="new">${icon('plus')} Escribir una postal</button>`;
      const goal = goals.find(item => item.id === current);
      if (!goal) {
        const achieved = goals.filter(item => item.achieved).length;
        return `
          <h2>Tu cielo</h2>
          <dl class="sky-stats">
            <div><dt>Estrellas</dt><dd>${goals.length}</dd></div>
            <div><dt>Lazos</dt><dd>${links.length}</dd></div>
            <div><dt>Cumplidas</dt><dd>${achieved}</dd></div>
          </dl>
          <p>Cuanto más brilla una estrella, más cerca está su meta. Elige una, usa las flechas o desliza la mano para empezar el viaje.</p>
          ${links.length ? '' : '<p class="tiny">Todavía no hay lazos. Dos postales se unen si siguen el mismo tema, si sus fechas caen a menos de un mes o si comparten «Dónde». También puedes unirlas a mano al editarlas.</p>'}`;
      }
      const steps = goalProgress(goal);
      const topic = goal.topic ? topicProgress(state.cards, state.progress, goal.topic) : null;
      const neighbors = neighborsOf(links, goal.id).map(item => ({
        ...item,
        goal: goals.find(other => other.id === item.id)
      }));
      return `
        <p class="sky-kicker">${goal.kind === 'estudio' ? 'Estudios' : 'Proyecto'}${goal.area ? ` · ${esc(goal.area)}` : ''}</p>
        <h2>${esc(goal.title)}</h2>
        <dl class="sky-stats">
          <div><dt>Cuándo</dt><dd>${goal.achieved ? `Cumplida el ${formatDay(goal.achieved)}` : goal.due ? `${formatDay(goal.due)} · ${countdown(goal, localDay())}` : 'Sin fecha'}</dd></div>
          ${steps.total ? `<div><dt>Paradas</dt><dd>${steps.done} de ${steps.total}</dd></div>` : ''}
          ${topic ? `<div><dt>Tarjetas</dt><dd>${topic.share} % consolidadas</dd></div>` : ''}
        </dl>
        ${goal.message ? `<p class="sky-message">${esc(goal.message)}</p>` : ''}
        <div class="sky-actions">
          <button class="button primary" data-sky-open>${icon('eye')} Abrir la postal</button>
          ${topic ? `<button class="button subtle" data-sky-action="cards" data-topic="${esc(goal.topic)}">${icon('spark')} Ver sus tarjetas</button>` : ''}
        </div>
        ${neighbors.length ? `<h3>Unida a</h3><ul class="sky-neighbors">${neighbors.map(item => `
          <li><button type="button" data-sky-go="${esc(item.id)}"><strong>${esc(item.goal.title)}</strong><small>${item.kinds.map(kind => REASONS[kind]).join(' · ')}</small></button></li>`).join('')}</ul>` : '<p class="tiny">Esta estrella aún no está unida a ninguna.</p>'}`;
    },
    onActivate: onOpen,
    onAction(button) {
      if (button.dataset.skyAction === 'new') onNew();
      else if (button.dataset.skyAction === 'cards') onCards(button.dataset.topic);
    }
  });
}
