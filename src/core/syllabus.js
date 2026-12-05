// Lee un temario (módulos con lecciones, flashcards, ejercicios, glosario y un diagrama por
// módulo) y lo convierte en tarjetas y mapas de Onhands. Funciones puras.
import {
  NODE_SIZE,
  NODE_COLORS,
  frame
} from './diagram-edit.js';
import {
  edgeOf
} from './diagrams.js';

const clip = (value, max) => String(value ?? '').trim().slice(0, max);
const slug = text => String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g,
  '-').replace(/^-|-$/g, '').slice(0, 60) || 'x';

export function isSyllabus(data) {
  return Boolean(data) && !Array.isArray(data) && Array.isArray(data.modulos) && data.modulos.every(module => module &&
    Array.isArray(module.lecciones));
}

const topicOf = module => clip(`${module.id} · ${String(module.titulo ?? '').split(':')[0]}`, 80);

// Tarjetas: las flashcards de cada lección, los ejercicios que se responden de palabra
// (predecir y explicar) y un término del glosario por tarjeta. Conservan el orden del temario.
export function cardsFromSyllabus(data) {
  const cards = [];
  const counts = {
    flashcards: 0,
    exercises: 0,
    glossary: 0
  };
  const add = (kind, card) => {
    if (!card.question || !card.answer) return;
    cards.push(card);
    counts[kind]++;
  };
  for (const module of data.modulos) {
    const topic = topicOf(module);
    for (const lesson of module.lecciones) {
      // Cada lección es una sección de su módulo, para repasarla por separado.
      const name = clip(lesson.titulo ?? lesson.id, 80);
      const section = name ? {
        section: name
      } : {};
      for (const item of lesson.flashcards ?? []) {
        const code = clip(item.c, 1000);
        add('flashcards', {
          id: `tm-${slug(item.id)}`,
          topic,
          ...section,
          question: clip(item.p, 1000),
          answer: clip([item.r, item.rc].filter(Boolean).join('\n'), 4000),
          ...(code ? {
            code
          } : {})
        });
      }
      for (const item of lesson.ejercicios ?? []) {
        if (!['predice', 'explica'].includes(item.tipo)) continue;
        const code = clip(item.codigo, 1000);
        add('exercises', {
          id: `tm-${slug(item.id)}`,
          topic,
          ...section,
          question: clip(item.enunciado, 1000),
          answer: clip(item.solucion, 4000),
          ...(code ? {
            code
          } : {})
        });
      }
    }
  }
  for (const item of data.glosario ?? []) {
    const english = item.en && item.en !== item.termino ? ` (${item.en})` : '';
    add('glossary', {
      id: `tm-glosario-${slug(item.termino)}`,
      topic: 'Glosario',
      question: clip(`¿Qué es «${item.termino}»${english}?`, 1000),
      answer: clip(item.definicion, 4000)
    });
  }
  // Un identificador repetido en el archivo no debe tumbar toda la importación.
  const seen = new Set();
  const unique = cards.filter(card => !seen.has(card.id) && seen.add(card.id));
  return {
    cards: unique,
    counts
  };
}

// Coloca los nodos por columnas siguiendo las conexiones: cada idea va una columna a la derecha
// de la primera que llega a ella. Los ciclos (un paso que vuelve al principio) no alargan el mapa.
function layout(nodes, edges) {
  const level = new Map();
  const incoming = new Set(edges.map(edge => edge[1]));
  const roots = nodes.filter(node => !incoming.has(node.id));
  const queue = (roots.length ? roots : nodes.slice(0, 1)).map(node => node.id);
  queue.forEach(id => level.set(id, 0));
  while (queue.length) {
    const id = queue.shift();
    for (const [from, to] of edges) {
      if (from === id && !level.has(to)) {
        level.set(to, level.get(id) + 1);
        queue.push(to);
      }
    }
  }
  const rows = new Map();
  return nodes.map(node => {
    const column = level.get(node.id) ?? 0;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    return {
      ...node,
      x: column * (NODE_SIZE.w + 100),
      y: row * (NODE_SIZE.h + 70) + (column % 2) * 40
    };
  });
}

// Mapas: el diagrama de cada módulo, con sus nodos ya colocados.
export function diagramsFromSyllabus(data, makeId) {
  const diagrams = [];
  for (const module of data.modulos) {
    const source = module.diagrama;
    if (!source || !Array.isArray(source.nodos) || !source.nodos.length) continue;
    const ids = new Map(source.nodos.map((node, index) => [node.id, `n-${index}-${slug(node.id)}`.slice(0, 60)]));
    const nodes = source.nodos.map((node, index) => ({
      id: ids.get(node.id),
      ...NODE_SIZE,
      title: clip(node.t, 120) || 'Idea',
      subtitle: clip(node.s, 240),
      detail: clip((node.d ?? []).join(' · '), 4000),
      color: NODE_COLORS[index % NODE_COLORS.length],
      icon: 'spark'
    }));
    // Las aristas del temario tienen sentido (de → a) y a veces texto. Si dos ideas se conectan
    // en los dos sentidos, queda una sola conexión con flecha en cada extremo.
    const edges = [];
    for (const item of source.aristas ?? []) {
      const from = ids.get(item.de),
        to = ids.get(item.a);
      if (!from || !to || from === to) continue;
      const index = edges.findIndex(edge => edge[0] === to && edge[1] === from || edge[0] === from && edge[1] === to);
      if (index < 0) edges.push(edgeOf(from, to, item.etiqueta, 'end'));
      else if (edges[index][0] === to) edges[index] = edgeOf(to, from, edges[index][2]?.label || item.etiqueta, 'both');
    }
    diagrams.push(frame({
      id: `custom-${makeId()}`,
      title: clip(`${module.id} · ${module.titulo}`, 120),
      subtitle: clip(module.objetivo, 240),
      type: 'graph',
      width: 760,
      height: 360,
      nodes: layout(nodes, edges),
      edges
    }).diagram);
  }
  return diagrams;
}

// Una lista de tarjetas puede venir con las claves de Onhands o con las cortas del temario
// (tema, p, r, c). Devuelve tarjetas con identificador, o null si no es una lista.
export function cardsFromList(data, makeId) {
  if (!Array.isArray(data)) return null;
  return data.map(item => {
    if (!item || typeof item !== 'object') return item;
    const code = item.code ?? item.c;
    // Los campos de tarjetas ricas (tipo, imagen) pasan tal cual: la validación decide si sirven.
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id : makeId(),
      topic: clip(item.topic ?? item.tema, 4000),
      ...(typeof(item.section ?? item.seccion) === 'string' && clip(item.section ?? item.seccion, 80) ? {
        section: clip(item.section ?? item.seccion, 80)
      } : {}),
      question: clip(item.question ?? item.p, 4000),
      answer: clip(item.answer ?? item.r, 4000),
      ...(typeof code === 'string' && code.trim() ? {
        code: clip(code, 4000)
      } : {}),
      ...(item.type !== undefined ? {
        type: item.type
      } : {}),
      ...(item.image !== undefined ? {
        image: item.image
      } : {}),
      ...(item.imageOn !== undefined ? {
        imageOn: item.imageOn
      } : {}),
      ...(item.link !== undefined ? {
        link: item.link
      } : {})
    };
  });
}
