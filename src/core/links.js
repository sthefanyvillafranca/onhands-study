// Conexiones entre herramientas: una tarjeta puede nacer de una idea de un mapa (y recordar
// de cuál) y una postal de Hope puede seguir un tema de tarjetas. Funciones puras.
import {
  topicsOf
} from './study.js';
import {
  maturity
} from './stats.js';

const LINK_ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/;

export function validLink(link) {
  return Boolean(link) && typeof link === 'object' && !Array.isArray(link) && LINK_ID.test(link.diagram ?? '') && LINK_ID
    .test(link.node ?? '');
}

// Cuántas tarjetas salen de cada idea de un mapa.
export function linkCounts(cards, diagramId) {
  const counts = new Map();
  for (const card of cards) {
    if (card.link?.diagram === diagramId) counts.set(card.link.node, (counts.get(card.link.node) ?? 0) + 1);
  }
  return counts;
}

const normalize = text => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Un mapa es de un tema si su título empieza por el nombre del tema, como palabra entera: así
// «M1 · Regresión lineal» encaja con el mapa «M1 · Regresión lineal desde cero», pero «Java» no
// encaja con «JavaScript».
export function diagramFitsTopic(diagram, topic) {
  const title = normalize(diagram.title);
  const name = normalize(topic).replace(/[.:]+$/, '');
  return Boolean(name) && title.startsWith(name) && !/[a-z0-9]/.test(title.charAt(name.length));
}

// El tema que mejor encaja con un mapa (el más largo de los que encajan). Si ninguno encaja, el
// propio título del mapa.
export function topicForDiagram(diagram, cards) {
  const match = topicsOf(cards).map(topic => topic.name).filter(name => diagramFitsTopic(diagram, name)).sort((a, b) =>
    b.length - a.length)[0];
  return match ?? String(diagram.title).slice(0, 80).trim();
}

// Una tarjeta en borrador a partir de una idea: la idea es la pregunta y su explicación,
// la respuesta. Queda enlazada a la idea para poder volver al mapa.
export function cardFromNode(diagram, node, cards) {
  const answer = [node.subtitle, node.detail].map(text => String(text ?? '').trim()).filter(Boolean).join('\n');
  return {
    topic: topicForDiagram(diagram, cards),
    question: `¿Qué es «${node.title}» y para qué sirve?`,
    answer,
    link: {
      diagram: diagram.id,
      node: node.id
    }
  };
}

// El avance de un tema para mostrarlo en una postal. null si el tema ya no tiene tarjetas.
export function topicProgress(cards, progress, topic) {
  const own = cards.filter(card => card.topic === topic);
  if (!own.length) return null;
  const summary = maturity(own, progress);
  return {
    ...summary,
    seen: summary.total - summary.fresh,
    share: Math.round(summary.learned / summary.total * 100)
  };
}
