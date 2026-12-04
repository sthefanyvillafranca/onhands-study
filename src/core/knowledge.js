// El cielo de lo que estudias: cada tarjeta es una estrella y cada tema, una constelación.
// Funciones puras y deterministas.
import {
  LEARNED_FROM,
  topicsOf,
  daysBetween
} from './study.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SPACING = 34;
const GAP = 90;
const MARGIN = 90;

// En qué punto está una tarjeta: nueva, aprendiendo o consolidada, si toca hoy y cuánto brilla.
export function cardState(card, progress, day) {
  const entry = progress[card.id];
  if (!entry) return {
    status: 'new',
    due: false,
    light: 0,
    days: null
  };
  const learned = entry.interval >= LEARNED_FROM;
  return {
    status: learned ? 'learned' : 'learning',
    due: entry.due <= day,
    light: learned ? 1 : .2 + .6 * Math.min(1, entry.interval / LEARNED_FROM),
    days: Math.max(0, daysBetween(day, entry.due))
  };
}

const clusterRadius = count => SPACING * Math.sqrt(Math.max(count, 1)) + 30;

// Cada tema se dibuja como un girasol de tarjetas (en el orden en que las tienes) y los temas se
// colocan en espiral sin solaparse, en su orden: el primero en el centro y los siguientes hacia
// fuera, como un camino que se lee desde donde empezaste.
export function layoutKnowledge(cards) {
  const topics = topicsOf(cards).map((topic, order) => ({
    ...topic,
    order,
    radius: clusterRadius(topic.count)
  }));
  if (!topics.length) return {
    width: 0,
    height: 0,
    positions: new Map(),
    topics: []
  };
  const placed = [];
  for (const topic of topics) {
    let angle = 0,
      x = 0,
      y = 0;
    for (let tries = 0; tries < 5000; tries++) {
      const radius = 9 * angle;
      x = radius * Math.cos(angle);
      y = radius * Math.sin(angle) * .72;
      if (placed.every(other => Math.hypot(other.x - x, other.y - y) >= other.radius + topic.radius + GAP)) break;
      angle += .25;
    }
    placed.push({
      ...topic,
      x,
      y
    });
  }
  const minX = Math.min(...placed.map(topic => topic.x - topic.radius)),
    minY = Math.min(...placed.map(topic => topic.y - topic.radius));
  const shiftX = MARGIN - minX,
    shiftY = MARGIN + 20 - minY;
  const centers = new Map(placed.map(topic => [topic.name, {
    ...topic,
    x: Math.round(topic.x + shiftX),
    y: Math.round(topic.y + shiftY)
  }]));
  const positions = new Map();
  const seen = new Map();
  for (const card of cards) {
    const center = centers.get(card.topic);
    const index = seen.get(card.topic) ?? 0;
    seen.set(card.topic, index + 1);
    const radius = SPACING * Math.sqrt(index + .5);
    positions.set(card.id, {
      x: Math.round(center.x + radius * Math.cos(index * GOLDEN)),
      y: Math.round(center.y + radius * Math.sin(index * GOLDEN))
    });
  }
  const list = topics.map(topic => centers.get(topic.name));
  return {
    width: Math.round(Math.max(...list.map(topic => topic.x + topic.radius)) + MARGIN),
    height: Math.round(Math.max(...list.map(topic => topic.y + topic.radius)) + MARGIN),
    positions,
    topics: list
  };
}

// La figura de cada constelación: el árbol más corto que une sus estrellas (algoritmo de Prim),
// como las líneas que se dibujan entre las estrellas de una constelación de verdad.
export function topicFigures(cards, positions) {
  const links = [];
  for (const topic of topicsOf(cards)) {
    const ids = cards.filter(card => card.topic === topic.name).map(card => card.id);
    if (ids.length < 2) continue;
    const inTree = new Set([ids[0]]);
    const best = new Map(ids.slice(1).map(id => [id, {
      from: ids[0],
      distance: distance(positions.get(ids[0]), positions.get(id))
    }]));
    while (best.size) {
      let next = null;
      for (const [id, candidate] of best)
        if (!next || candidate.distance < best.get(next).distance) next = id;
      links.push({
        a: best.get(next).from,
        b: next,
        kinds: ['tema']
      });
      inTree.add(next);
      best.delete(next);
      for (const [id, candidate] of best) {
        const through = distance(positions.get(next), positions.get(id));
        if (through < candidate.distance) best.set(id, {
          from: next,
          distance: through
        });
      }
    }
  }
  return links;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
