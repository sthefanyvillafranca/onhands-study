import {
  icon,
  escapeHTML as esc,
  openDialog
} from '../ui.js';
import {
  localDay,
  dueLabel,
  intervalLabel
} from '../core/study.js';
import {
  cardState,
  layoutKnowledge,
  topicFigures
} from '../core/knowledge.js';
import {
  countdown,
  formatDay
} from '../core/goals.js';
import {
  cardContent,
  cardSummary,
  isCloze
} from './card-content.js';
import {
  memoryFor,
  predictRecall
} from '../core/memory.js';
import {
  mountSky
} from './sky.js';
import {
  TINTS,
  glowDefs,
  shorten
} from './constellation.js';

const TOPIC_TINTS = ['lavender', 'peach', 'mint', 'blue'];
const STATUS = {
  new: 'Nueva',
  learning: 'Aprendiendo',
  learned: 'Consolidada'
};
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const share = (part, total) => total ? Math.round(part / total * 100) : 0;
const sentence = text => /[.?!…:]$/.test(text) ? text : `${text}.`;
// De lejos, un tema se nombra corto para no pisar a sus vecinos: «M3 · Generalizar bien» es «M3».
const shortName = name => {
  const code = name.split(' · ')[0];
  return name.includes(' · ') && code.length <= 6 ? code : shorten(name, 14);
};

// Las nebulosas de cada constelación y el brillo dorado de lo consolidado.
const defs = () => `${glowDefs()}
  ${Object.entries(TINTS).map(([name, color]) => `<radialGradient id="nebula-${name}"><stop offset="0" stop-color="${color}" stop-opacity=".17"/><stop offset=".55" stop-color="${color}" stop-opacity=".07"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`).join('')}
  <radialGradient id="glow-learned"><stop offset="0" stop-color="#ffe7c2" stop-opacity=".8"/><stop offset=".3" stop-color="#ffd9a8" stop-opacity=".25"/><stop offset="1" stop-color="#ffd9a8" stop-opacity="0"/></radialGradient>`;

const LEGEND = `
  <li><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><circle class="legend-new" r="2.4"/></svg>nueva</li>
  <li><svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true"><circle class="legend-learning" r="3.6"/></svg>aprendiendo</li>
  <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden="true"><path class="legend-spikes" d="M-7 0H7M0-7V7"/><circle class="legend-learned" r="4"/></svg>consolidada</li>
  <li><svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true"><circle class="legend-due" r="7"/><circle class="legend-learning" r="2.6"/></svg>toca hoy</li>
  <li><svg width="16" height="14" viewBox="-8 -7 16 14" aria-hidden="true"><rect class="legend-goal" x="-6" y="-4.5" width="12" height="9" rx="1.5"/></svg>postal de Hope</li>`;

// El cielo de lo que estudias: cada tarjeta es una estrella que brilla más cuanto mejor la
// recuerdas, cada tema es una constelación y las postales de Hope que siguen un tema la
// acompañan. Aquí se explora; las tarjetas se califican al estudiar.
export function mountKnowledgeSky(host, {
  state,
  bus,
  initial = null,
  onStudy,
  onEdit,
  onNew,
  onHope,
  onSelect = () => {},
  // Para ver solo una parte del cielo (los temas de una mesa): {name, topics: Set}, o null.
  scope = () => null,
  onAll = () => {}
}) {
  let model = null,
    selected = initial,
    revealed = false;

  // El tema al que pertenece una estrella, sea tarjeta, nombre de tema o postal.
  function topicOf(id) {
    if (!id || !model) return null;
    if (id.startsWith('topic:')) return id.slice(6);
    if (id.startsWith('goal:')) return model.goals.find(item => item.id === id)?.topic.name ?? null;
    return model.cards.find(card => card.id === id)?.topic ?? null;
  }

  function build() {
    const day = localDay();
    const only = scope();
    const cards = only ? state.cards.filter(card => only.topics.has(card.topic)) : state.cards;
    const layout = layoutKnowledge(cards);
    const positions = new Map(layout.positions);
    const states = new Map(cards.map(card => [card.id, cardState(card, state.progress, day)]));
    const links = topicFigures(cards, layout.positions);
    const topics = layout.topics.map(topic => {
      const own = cards.filter(card => card.topic === topic.name);
      const counts = {
        new: 0,
        learning: 0,
        learned: 0,
        due: 0
      };
      for (const card of own) {
        const status = states.get(card.id);
        counts[status.status]++;
        if (status.due) counts.due++;
      }
      const id = `topic:${topic.name}`;
      // El nombre del tema flota sobre su constelación y también es una estrella a la que viajar.
      positions.set(id, {
        x: topic.x,
        y: Math.round(topic.y - topic.radius - 10)
      });
      return {
        ...topic,
        id,
        tint: TOPIC_TINTS[topic.order % TOPIC_TINTS.length],
        cards: own,
        counts
      };
    });
    const byName = new Map(topics.map(topic => [topic.name, topic]));
    // Las postales que siguen un tema se colocan en el borde de su constelación, unidas a ella.
    const goals = [];
    const placed = new Map();
    for (const goal of state.goals) {
      const topic = byName.get(goal.topic);
      if (!topic) continue;
      const index = placed.get(topic.name) ?? 0;
      placed.set(topic.name, index + 1);
      const angle = -Math.PI / 4 + index * .42;
      const radius = topic.radius + 18;
      const id = `goal:${goal.id}`;
      positions.set(id, {
        x: Math.round(topic.x + radius * Math.cos(angle)),
        y: Math.round(topic.y + radius * Math.sin(angle))
      });
      links.push({
        a: id,
        b: topic.id,
        kinds: ['meta']
      });
      goals.push({
        id,
        goal,
        topic
      });
    }
    model = {
      width: layout.width,
      height: layout.height,
      positions,
      links,
      states,
      topics,
      goals,
      cards,
      ids: [...topics.map(topic => topic.id), ...cards.map(card => card.id), ...goals.map(item => item.id)],
      start: topics[0]?.id
    };
    return model;
  }

  function cardStar(card, point) {
    const status = model.states.get(card.id);
    const question = cardSummary(card).question;
    const when = status.due ? 'toca hoy' : status.days === null ? 'aún sin estudiar' : `vuelve ${intervalLabel(status.days)}`;
    const core = status.status === 'new' ? 2.2 : status.status === 'learned' ? 5 : 2.6 + status.light * 3;
    const halo = status.status === 'learned' ?
      '<circle class="star-halo" r="30" fill="url(#glow-learned)"/>' :
      status.status === 'learning' ?
      `<circle class="star-halo" r="${10 + status.light * 16}" fill="url(#glow-peach)" style="opacity:${.35 + status.light * .5}"/>` :
      '';
    return `<g class="star card-star is-${status.status}${status.due ? ' is-due' : ''}" data-star="${esc(card.id)}" transform="translate(${point.x} ${point.y})" role="button" aria-label="${esc(`${sentence(shorten(question, 90))} ${STATUS[status.status]}, ${when}.`)}">
      <g class="star-body">
        <circle class="star-hit" r="14"/>
        ${halo}
        ${status.status === 'learned' ? '<path class="star-spikes" d="M-12 0H12M0-12V12"/>' : ''}
        ${status.due ? '<circle class="star-due" r="9"/>' : ''}
        <circle class="star-core" r="${core.toFixed(1)}"/>
        <text class="star-label" y="${status.due ? 26 : 24}">${esc(shorten(question, 34))}</text>
      </g>
    </g>`;
  }

  function renderWorld() {
    const focus = topicOf(selected);
    const constellations = model.topics.map(topic => {
      const own = new Set(topic.cards.map(card => card.id));
      const figure = model.links.filter(link => own.has(link.a)).map(link => {
        const a = model.positions.get(link.a),
          b = model.positions.get(link.b);
        return `<line class="sky-link kind-tema" data-a="${esc(link.a)}" data-b="${esc(link.b)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
      }).join('');
      const anchor = model.positions.get(topic.id);
      const goals = model.goals.filter(item => item.topic === topic);
      const tethers = goals.map(item => {
        const point = model.positions.get(item.id);
        return `<line class="sky-link kind-fecha" data-a="${esc(item.id)}" data-b="${esc(topic.id)}" x1="${point.x}" y1="${point.y}" x2="${anchor.x}" y2="${anchor.y}"/>`;
      }).join('');
      const learned = share(topic.counts.learned, topic.count);
      const label = `${topic.name}: ${plural(topic.count, 'tarjeta', 'tarjetas')}, ${learned} % consolidadas${topic.counts.due ? `, ${topic.counts.due} para repasar hoy` : ''}.`;
      return `<g class="constellation ${topic.tint}${topic.name === focus ? ' is-focus' : ''}" data-topic="${esc(topic.name)}">
        <circle class="nebula" cx="${topic.x}" cy="${topic.y}" r="${topic.radius + 14}" fill="url(#nebula-${topic.tint})"/>
        <g class="sky-links">${figure}${tethers}</g>
        ${topic.cards.map(card => cardStar(card, model.positions.get(card.id))).join('')}
        ${goals.map(item => {
          const point = model.positions.get(item.id);
          return `<g class="star goal-star ${item.goal.color}${item.goal.achieved ? ' is-achieved' : ''}" data-star="${esc(item.id)}" transform="translate(${point.x} ${point.y})" role="button" aria-label="${esc(`Postal de Hope: ${item.goal.title}.`)}">
            <g class="star-body">
              <circle class="star-hit" r="16"/>
              <circle class="star-halo" r="20" fill="url(#glow-${item.goal.color})"/>
              <rect class="goal-card" x="-8" y="-6" width="16" height="12" rx="2"/>
              <path class="goal-stamp" d="M2.5-3.5h3.5v3.5h-3.5z"/>
              <text class="star-label" y="26">${esc(shorten(item.goal.title))}</text>
            </g>
          </g>`;
        }).join('')}
        <g class="star topic-star" data-star="${esc(topic.id)}" transform="translate(${anchor.x} ${anchor.y})" role="button" aria-label="${esc(label)}">
          <g class="star-body">
            <rect class="topic-hit" x="-116" y="-30" width="232" height="40" rx="12"/>
            <text class="topic-name is-full" y="-12">${esc(shorten(topic.name, 30))}</text>
            <text class="topic-name is-short" y="-6">${esc(shortName(topic.name))}</text>
            <text class="topic-meta" y="3">${plural(topic.count, 'tarjeta', 'tarjetas')} · ${learned} %${topic.counts.due ? ` · ${topic.counts.due} hoy` : ''}</text>
          </g>
        </g>
      </g>`;
    }).join('');
    return `<g class="sky-topics${focus ? ' has-focus' : ''}">${constellations}</g>`;
  }

  // ——— Panel ———
  function meter(counts, total) {
    const parts = [
      ['learned', counts.learned],
      ['learning', counts.learning],
      ['new', counts.new]
    ].filter(([, count]) => count);
    return `<div class="sky-meter" role="img" aria-label="${esc(`${counts.learned} consolidadas, ${counts.learning} aprendiendo y ${counts.new} nuevas de ${total}`)}">${parts.map(([name, count]) => `<i class="is-${name}" style="flex:${count}"></i>`).join('')}</div>`;
  }

  function overviewPanel() {
    const only = scope();
    const counts = {
      new: 0,
      learning: 0,
      learned: 0,
      due: 0
    };
    for (const topic of model.topics)
      for (const key of Object.keys(counts)) counts[key] += topic.counts[key];
    return `
      ${only ? `<p class="sky-kicker">Cielo de la mesa</p><h2>${esc(only.name)}</h2>` : '<h2>Lo que estudias</h2>'}
      ${meter(counts, model.cards.length)}
      <dl class="sky-stats">
        <div><dt>Tarjetas</dt><dd>${model.cards.length}</dd></div>
        <div><dt>Consolidadas</dt><dd>${counts.learned} · ${share(counts.learned, model.cards.length)} %</dd></div>
        <div><dt>Aprendiendo</dt><dd>${counts.learning}</dd></div>
        <div><dt>Repasos para hoy</dt><dd>${counts.due}</dd></div>
      </dl>
      <p>Cada tarjeta es una estrella y cada tema, una constelación. Una estrella brilla más cuanto mejor la recuerdas; las que llevan anillo te esperan hoy.</p>
      <h3>Constelaciones</h3>
      <ul class="sky-neighbors">${model.topics.map(topic => `
        <li><button type="button" data-sky-go="${esc(topic.id)}"><strong>${esc(topic.name)}</strong><small>${plural(topic.count, 'tarjeta', 'tarjetas')} · ${share(topic.counts.learned, topic.count)} % consolidadas${topic.counts.due ? ` · ${topic.counts.due} para hoy` : ''}</small></button></li>`).join('')}
      </ul>
      ${only ? `<button type="button" class="text-button sky-back" data-sky-action="all">${icon('spark')} Ver todo el cielo</button>` : ''}`;
  }

  function topicPanel(topic) {
    const goals = model.goals.filter(item => item.topic === topic);
    return `
      <p class="sky-kicker">Constelación</p>
      <h2>${esc(topic.name)}</h2>
      ${meter(topic.counts, topic.count)}
      <dl class="sky-stats">
        <div><dt>Tarjetas</dt><dd>${topic.count}</dd></div>
        <div><dt>Consolidadas</dt><dd>${topic.counts.learned} · ${share(topic.counts.learned, topic.count)} %</dd></div>
        <div><dt>Aprendiendo</dt><dd>${topic.counts.learning}</dd></div>
        <div><dt>Nuevas</dt><dd>${topic.counts.new}</dd></div>
        <div><dt>Repasos para hoy</dt><dd>${topic.counts.due}</dd></div>
      </dl>
      <div class="sky-actions">
        <button class="button primary" data-sky-action="study" data-topic="${esc(topic.name)}">${icon('play')} Repasar este tema</button>
        <button class="button subtle" data-sky-go="${esc(topic.cards[0].id)}">${icon('spark')} Recorrer sus estrellas</button>
      </div>
      ${goals.length ? `<h3>Postales que lo siguen</h3><ul class="sky-neighbors">${goals.map(item => `
        <li><button type="button" data-sky-go="${esc(item.id)}"><strong>${esc(item.goal.title)}</strong><small>${item.goal.achieved ? `cumplida el ${formatDay(item.goal.achieved)}` : countdown(item.goal, localDay())}</small></button></li>`).join('')}</ul>` : ''}`;
  }

  function cardPanel(card) {
    const status = model.states.get(card.id);
    const entry = state.progress[card.id];
    const topic = model.topics.find(item => item.name === card.topic);
    // Lo que el modelo de tu memoria cree que recordarías hoy, si ya ha aprendido lo suficiente.
    const memory = memoryFor(state.reviews, state.cards);
    const recall = memory.ready ? predictRecall(memory.model, card, entry, localDay()) : null;
    return `
      <p class="sky-kicker">${esc(card.topic)} · ${STATUS[status.status]}${status.due ? ' · toca hoy' : ''}</p>
      <div class="sky-card${revealed ? ' is-revealed' : ''}${isCloze(card) ? ' is-cloze' : ''}">${cardContent(card, revealed)}</div>
      <dl class="sky-stats">
        <div><dt>Próximo repaso</dt><dd>${entry ? dueLabel(entry, localDay()) : 'cuando la estudies'}</dd></div>
        ${entry ? `<div><dt>Vuelve cada</dt><dd>${entry.interval ? plural(entry.interval, 'día', 'días') : 'hoy mismo'}</dd></div>` : ''}
        ${recall === null ? '' : `<div title="Según el modelo de tu memoria (Progreso)"><dt>Hoy la recordarías</dt><dd>${Math.round(recall * 100)} %</dd></div>`}
      </dl>
      <div class="sky-actions">
        <button class="button primary" data-sky-open aria-pressed="${revealed}">${icon(revealed ? 'eye' : 'hand')} ${revealed ? 'Ocultar la respuesta' : 'Ver la respuesta'}</button>
        <button class="button subtle" data-sky-action="edit">${icon('edit')} Editar</button>
      </div>
      <button type="button" class="text-button sky-back" data-sky-go="${esc(topic.id)}">${icon('nodes')} Volver a la constelación</button>`;
  }

  function goalPanel(item) {
    const {
      goal,
      topic
    } = item;
    return `
      <p class="sky-kicker">Postal de Hope · sigue «${esc(topic.name)}»</p>
      <h2>${esc(goal.title)}</h2>
      <dl class="sky-stats">
        <div><dt>Cuándo</dt><dd>${goal.achieved ? `Cumplida el ${formatDay(goal.achieved)}` : goal.due ? `${formatDay(goal.due)} · ${countdown(goal, localDay())}` : 'Sin fecha'}</dd></div>
        <div><dt>Tarjetas del tema</dt><dd>${share(topic.counts.learned, topic.count)} % consolidadas</dd></div>
      </dl>
      ${goal.message ? `<p class="sky-message">${esc(goal.message)}</p>` : ''}
      <div class="sky-actions">
        <button class="button primary" data-sky-action="hope" data-goal="${esc(goal.id)}">${icon('eye')} Abrir la postal</button>
        <button class="button subtle" data-sky-action="study" data-topic="${esc(topic.name)}">${icon('play')} Repasar el tema</button>
      </div>`;
  }

  function renderPanel(_, current) {
    const only = scope();
    if (!model.cards.length && only) return `
      <p class="sky-kicker">Cielo de la mesa</p>
      <h2>${esc(only.name)}</h2>
      <p>Esta mesa todavía no tiene temas con tarjetas. Elígelos en «Editar mesa», en Mi espacio.</p>
      <button type="button" class="button subtle" data-sky-action="all">${icon('spark')} Ver todo el cielo</button>`;
    if (!model.cards.length) return `
      <h2>Tu cielo está vacío.</h2>
      <p>Cada tarjeta que escribas aparecerá aquí como una estrella, agrupada con las de su tema en una constelación.</p>
      <button class="button primary" data-sky-action="new">${icon('plus')} Nueva tarjeta</button>`;
    if (!current) return overviewPanel();
    if (current.startsWith('topic:')) return topicPanel(model.topics.find(topic => topic.id === current));
    if (current.startsWith('goal:')) return goalPanel(model.goals.find(item => item.id === current));
    return cardPanel(model.cards.find(card => card.id === current));
  }

  // Al elegir una estrella, su constelación se enciende y las demás se apagan un poco.
  function highlight() {
    const name = topicOf(selected);
    const group = host.querySelector('.sky-topics');
    if (!group) return;
    group.classList.toggle('has-focus', name !== null);
    group.querySelectorAll('.constellation').forEach(item => item.classList.toggle('is-focus', item.dataset.topic ===
      name));
  }

  const sky = mountSky(host, {
    label: 'El cielo de lo que estudias',
    className: 'is-knowledge',
    defs: defs(),
    legend: LEGEND,
    hint: `${icon('swipe')} Desliza la mano para viajar de estrella en estrella <span>·</span> ${icon('hand')} abre la palma para ver la respuesta <span>·</span> cierra el puño para ver todo el cielo. <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Espacio</kbd> <kbd>Esc</kbd>`,
    bus,
    initial,
    build,
    renderWorld,
    renderPanel,
    // Elegir cualquier estrella encuadra su constelación entera: viajar dentro de un tema no
    // mueve la cámara y saltar a otro tema la lleva hasta allí.
    areaOf(id) {
      const name = topicOf(id);
      const topic = model.topics.find(item => item.name === name);
      return topic ? {
        x: topic.x - topic.radius - 20,
        y: topic.y - topic.radius - 50,
        width: topic.radius * 2 + 40,
        height: topic.radius * 2 + 70
      } : null;
    },
    onActivate(id) {
      if (id.startsWith('topic:')) sky.select(model.topics.find(topic => topic.id === id).cards[0].id);
      else if (id.startsWith('goal:')) onHope(id.slice(5));
      else {
        revealed = !revealed;
        sky.repaint();
      }
    },
    onAction(button) {
      const action = button.dataset.skyAction;
      const card = model.cards.find(item => item.id === sky.current());
      if (action === 'study') onStudy(button.dataset.topic);
      else if (action === 'edit' && card) onEdit(card);
      else if (action === 'new') onNew();
      else if (action === 'hope') onHope(button.dataset.goal);
      else if (action === 'all') onAll();
    },
    onSelect(id) {
      selected = id;
      revealed = false;
      highlight();
      onSelect(id);
    }
  });

  // Una imagen de la tarjeta se puede ver a tamaño completo, como al estudiar.
  const zoomImage = event => {
    const zoom = event.target.closest('.sky-panel [data-zoom-image]');
    if (!zoom) return;
    const dialog = openDialog('La imagen de la tarjeta', '<div class="image-zoom"></div>', 'image-dialog');
    dialog.querySelector('.image-zoom').append(zoom.querySelector('img').cloneNode());
  };
  host.addEventListener('click', zoomImage);
  return {
    update: sky.update,
    dispose() {
      host.removeEventListener('click', zoomImage);
      sky.dispose();
    }
  };
}
