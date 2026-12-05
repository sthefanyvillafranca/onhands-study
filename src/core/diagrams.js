export const MAX_CUSTOM_DIAGRAMS = 20;
export const EDGE_ARROWS = ['none', 'end', 'both'];
export const MAX_EDGE_LABEL = 80;

// Escribe una conexión en su forma más corta: sin opciones si no tiene texto ni flechas.
export function edgeOf(from, to, label = '', arrow = 'none') {
  const text = String(label ?? '').trim().slice(0, MAX_EDGE_LABEL);
  const options = {
    ...(text ? {
      label: text
    } : {}),
    ...(arrow && arrow !== 'none' ? {
      arrow
    } : {})
  };
  return Object.keys(options).length ? [from, to, options] : [from, to];
}
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_BYTES = 3 * 1024 * 1024;
const MAX_DIMENSION = 12000;
const colors = new Set(['mint', 'blue', 'peach', 'lavender']);
const icons = new Set(['nodes', 'spark', 'cards', 'lab', 'hand', 'key', 'camera', 'leaf', 'eye', 'check']);
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(value);
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

function text(value, max, required = false) {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error(
    'Revisa el título y los textos del diagrama.');
  return value.trim();
}

export function normalizeDiagram(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !validId(input.id)) throw new Error(
    'El diagrama necesita un identificador válido.');
  const result = {
    id: input.id,
    title: text(input.title, 120, true),
    subtitle: text(input.subtitle, 240),
    width: input.width,
    height: input.height,
    type: input.type ?? 'graph'
  };
  if (!bounded(result.width, 1, MAX_DIMENSION) || !bounded(result.height, 1, MAX_DIMENSION) || result.width * result
    .height > 24000000) throw new Error(
    'El lienzo es demasiado grande. Usa un máximo de 12 000 píxeles por lado y 24 megapíxeles.');
  if (result.type === 'image') {
    const data = input.image;
    if (typeof data !== 'string' || data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 40 || !
      /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new Error(
      'Usa una imagen PNG, JPG o WebP de hasta 2 MB.');
    const payload = data.slice(data.indexOf(',') + 1);
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    if (payload.length % 4 !== 0 || payload.length * 3 / 4 - padding > MAX_IMAGE_BYTES) throw new Error(
      'La imagen supera los 2 MB o está incompleta.');
    return {
      ...result,
      image: data
    };
  }
  if (result.type !== 'graph' || !Array.isArray(input.nodes) || input.nodes.length < 1 || input.nodes.length > 120 || !
    Array.isArray(input.edges) || input.edges.length > 500) throw new Error(
    'El mapa debe tener entre 1 y 120 nodos y hasta 500 conexiones.');
  const ids = new Set();
  result.nodes = input.nodes.map(node => {
    if (!node || !validId(node.id) || ids.has(node.id)) throw new Error(
      'Cada nodo necesita un identificador único.');
    ids.add(node.id);
    const w = node.w ?? 220,
      h = node.h ?? 140;
    if (!bounded(w, 40, result.width) || !bounded(h, 40, result.height) || !bounded(node.x, 0, result.width - w) ||
      !bounded(node.y, 0, result.height - h)) throw new Error(
      'Las posiciones y tamaños de los nodos deben quedar dentro del lienzo.');
    return {
      id: node.id,
      x: node.x,
      y: node.y,
      w,
      h,
      title: text(node.title, 120, true),
      subtitle: text(node.subtitle, 240),
      detail: text(node.detail, 4000),
      color: colors.has(node.color) ? node.color : 'mint',
      icon: icons.has(node.icon) ? node.icon : 'nodes'
    };
  });
  // Una conexión es [desde, hasta] o [desde, hasta, {label, arrow}]: arrow 'end' dibuja una flecha
  // hacia «hasta», 'both' una en cada extremo y 'none' (o nada) una línea sin flechas.
  result.edges = input.edges.map(edge => {
    if (!Array.isArray(edge) || edge.length < 2 || edge.length > 3 || !ids.has(edge[0]) || !ids.has(edge[1]) || edge[0] ===
      edge[1]) throw new Error('Una conexión apunta a un nodo que no existe o al mismo nodo.');
    const options = edge[2];
    if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options) || options.arrow !==
        undefined && !EDGE_ARROWS.includes(options.arrow) || options.label !== undefined && (typeof options.label !==
          'string' || options.label.length > MAX_EDGE_LABEL))) throw new Error(
      'Revisa las flechas y los textos de las conexiones.');
    return edgeOf(edge[0], edge[1], options?.label, options?.arrow);
  });
  return result;
}

export function validDiagramCollection(value) {
  if (!Array.isArray(value) || value.length > MAX_CUSTOM_DIAGRAMS) return false;
  try {
    const clean = value.map(normalizeDiagram);
    return clean.every(d => d.id.startsWith('custom-')) && new Set(clean.map(d => d.id)).size === clean.length;
  } catch {
    return false;
  }
}

export function diagramTemplate() {
  return {
    id: 'mi-mapa',
    title: 'Mi primer mapa',
    subtitle: 'Dos ideas y una conexión',
    width: 760,
    height: 360,
    type: 'graph',
    nodes: [{
        id: 'idea',
        x: 50,
        y: 100,
        w: 240,
        h: 140,
        title: 'Una idea',
        subtitle: 'El punto de partida',
        detail: 'Escribe aquí la explicación que aparece al seleccionar este nodo.',
        color: 'mint',
        icon: 'spark'
      },
      {
        id: 'ejemplo',
        x: 460,
        y: 100,
        w: 240,
        h: 140,
        title: 'Un ejemplo',
        subtitle: 'Llévala a la práctica',
        detail: 'Añade un ejemplo que te ayude a recordar la idea.',
        color: 'peach',
        icon: 'nodes'
      }
    ],
    edges: [
      ['idea', 'ejemplo']
    ]
  };
}

// Al acercarse (zoom de detalle) cada idea crece para enseñar su explicación. Crece solo hasta
// donde empieza la idea que tiene debajo: así un mapa con ideas juntas no se amontona. Devuelve,
// por idea, la altura mínima con detalle y la máxima (null si no tiene ninguna debajo).
export const DETAIL_HEIGHT = 215;

export function detailHeights(nodes, gap = 16) {
  return new Map(nodes.map(node => {
    const below = nodes.filter(other => other !== node && other.y > node.y && other.x < node.x + node.w && node
      .x < other.x + other.w);
    const max = below.length ? Math.max(node.h, Math.min(...below.map(other => other.y)) - node.y - gap) : null;
    return [node.id, {
      min: Math.max(node.h, Math.min(DETAIL_HEIGHT, max ?? DETAIL_HEIGHT)),
      max
    }];
  }));
}
