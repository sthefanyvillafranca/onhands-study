// Edición de mapas: operaciones puras sobre un diagrama de nodos. Ninguna modifica el original.
import {
  MAX_EDGE_LABEL,
  edgeOf
} from './diagrams.js';

export const NODE_SIZE = {
  w: 240,
  h: 140
};
export const MAX_NODES = 120;
export const MAX_EDGES = 500;
export const NODE_COLORS = ['mint', 'blue', 'peach', 'lavender'];
export const NODE_ICONS = ['spark', 'nodes', 'cards', 'eye', 'check', 'leaf', 'lab', 'hand', 'key', 'camera'];

const GRID = 10;
const PADDING = 80;
const MIN_CANVAS = {
  width: 760,
  height: 360
};
const snap = value => Math.round(value / GRID) * GRID;
const clip = (value, max) => String(value ?? '').slice(0, max);

function starterNode(id) {
  return {
    id,
    x: PADDING,
    y: PADDING,
    ...NODE_SIZE,
    title: 'Primera idea',
    subtitle: '',
    detail: '',
    color: 'mint',
    icon: 'spark'
  };
}

export function blankDiagram(title, id, nodeId) {
  return frame({
    id: `custom-${id}`,
    title: clip(title, 120).trim(),
    subtitle: '',
    type: 'graph',
    width: MIN_CANVAS.width,
    height: MIN_CANVAS.height,
    nodes: [starterNode(nodeId)],
    edges: []
  }).diagram;
}

export function copyDiagram(diagram, id) {
  return {
    ...diagram,
    id: `custom-${id}`,
    title: `${clip(diagram.title, 112)} (copia)`,
    nodes: diagram.nodes.map(node => ({
      ...node
    })),
    edges: diagram.edges.map(edge => [...edge])
  };
}

// Coloca el centro del nodo nuevo en el punto indicado (coordenadas del lienzo).
export function addNode(diagram, point, id) {
  if (diagram.nodes.length >= MAX_NODES) throw new Error(`Un mapa admite hasta ${MAX_NODES} ideas.`);
  if (diagram.nodes.some(node => node.id === id)) throw new Error('Ese identificador ya existe.');
  return {
    ...diagram,
    nodes: [...diagram.nodes, {
      ...starterNode(id),
      x: snap(point.x - NODE_SIZE.w / 2),
      y: snap(point.y - NODE_SIZE.h / 2),
      title: 'Nueva idea'
    }]
  };
}

export function moveNode(diagram, id, x, y) {
  return {
    ...diagram,
    nodes: diagram.nodes.map(node => node.id === id ? {
      ...node,
      x: snap(x),
      y: snap(y)
    } : node)
  };
}

export function updateNode(diagram, id, fields) {
  const next = {};
  if (typeof fields.title === 'string' && fields.title.trim()) next.title = clip(fields.title, 120);
  if (typeof fields.subtitle === 'string') next.subtitle = clip(fields.subtitle, 240);
  if (typeof fields.detail === 'string') next.detail = clip(fields.detail, 4000);
  if (NODE_COLORS.includes(fields.color)) next.color = fields.color;
  if (NODE_ICONS.includes(fields.icon)) next.icon = fields.icon;
  return {
    ...diagram,
    nodes: diagram.nodes.map(node => node.id === id ? {
      ...node,
      ...next
    } : node)
  };
}

export function removeNode(diagram, id) {
  if (diagram.nodes.length <= 1) throw new Error('Un mapa necesita al menos una idea.');
  return {
    ...diagram,
    nodes: diagram.nodes.filter(node => node.id !== id),
    edges: diagram.edges.filter(edge => edge[0] !== id && edge[1] !== id)
  };
}

const sameEdge = (edge, a, b) => edge[0] === a && edge[1] === b || edge[0] === b && edge[1] === a;

// Conecta dos ideas, o las desconecta si ya lo estaban (en cualquier sentido).
export function toggleEdge(diagram, from, to) {
  const ids = new Set(diagram.nodes.map(node => node.id));
  if (from === to || !ids.has(from) || !ids.has(to)) return diagram;
  if (diagram.edges.some(edge => sameEdge(edge, from, to))) return {
    ...diagram,
    edges: diagram.edges.filter(edge => !sameEdge(edge, from, to))
  };
  if (diagram.edges.length >= MAX_EDGES) throw new Error(`Un mapa admite hasta ${MAX_EDGES} conexiones.`);
  // Una conexión nueva va de la idea elegida a la otra, con flecha.
  return {
    ...diagram,
    edges: [...diagram.edges, edgeOf(from, to, '', 'end')]
  };
}

// Cómo se ve una conexión desde la idea a: hacia la otra ('to'), desde la otra ('from'),
// en ambos sentidos ('both') o sin flechas ('none'), y su texto.
export function edgeView(diagram, a, b) {
  const edge = diagram.edges.find(item => sameEdge(item, a, b));
  if (!edge) return null;
  const arrow = edge[2]?.arrow ?? 'none';
  return {
    label: edge[2]?.label ?? '',
    direction: arrow === 'end' ? (edge[0] === a ? 'to' : 'from') : arrow
  };
}

// Cambia el texto o la dirección de una conexión existente. La dirección se da vista desde a.
export function setEdge(diagram, a, b, changes) {
  const current = edgeView(diagram, a, b);
  if (!current) return diagram;
  const label = changes.label ?? current.label;
  const direction = changes.direction ?? current.direction;
  if (!['to', 'from', 'both', 'none'].includes(direction)) return diagram;
  const raw = direction === 'from' ? [b, a] : [a, b];
  const arrow = direction === 'to' || direction === 'from' ? 'end' : direction;
  // Mientras se escribe se conserva el texto tal cual (con su espacio final); al cargar se limpia.
  const text = String(label).slice(0, MAX_EDGE_LABEL);
  const next = [...raw, {
    ...(text.trim() ? {
      label: text
    } : {}),
    ...(arrow !== 'none' ? {
      arrow
    } : {})
  }];
  return {
    ...diagram,
    edges: diagram.edges.map(edge => sameEdge(edge, a, b) ? (Object.keys(next[2]).length ? next : raw) : edge)
  };
}

export function connectionsOf(diagram, id) {
  return diagram.edges.filter(edge => edge[0] === id || edge[1] === id).map(edge => diagram.nodes.find(node =>
    node.id === (edge[0] === id ? edge[1] : edge[0])));
}

export function renameDiagram(diagram, fields) {
  return {
    ...diagram,
    ...(typeof fields.title === 'string' && fields.title.trim() ? {
      title: clip(fields.title, 120)
    } : {}),
    ...(typeof fields.subtitle === 'string' ? {
      subtitle: clip(fields.subtitle, 240)
    } : {})
  };
}

// Ajusta el lienzo al contenido con un margen alrededor. Devuelve también cuánto se han desplazado
// los nodos, para que la vista pueda compensarlo y nada salte en pantalla.
export function frame(diagram) {
  const left = Math.min(...diagram.nodes.map(node => node.x));
  const top = Math.min(...diagram.nodes.map(node => node.y));
  const dx = PADDING - left,
    dy = PADDING - top;
  const nodes = diagram.nodes.map(node => ({
    ...node,
    x: node.x + dx,
    y: node.y + dy
  }));
  return {
    dx,
    dy,
    diagram: {
      ...diagram,
      nodes,
      width: Math.max(MIN_CANVAS.width, Math.max(...nodes.map(node => node.x + node.w)) + PADDING),
      height: Math.max(MIN_CANVAS.height, Math.max(...nodes.map(node => node.y + node.h)) + PADDING)
    }
  };
}
