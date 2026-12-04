// Hope como constelación: cada postal es una estrella y los lazos las unen. Funciones puras y
// deterministas (la misma entrada da siempre el mismo cielo).
import {
  daysBetween
} from './study.js';

export const LINK_KINDS = ['tema', 'fecha', 'lugar', 'mano'];
export const DATE_WINDOW = 30;

const simple = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Dos postales se unen si siguen el mismo tema de tarjetas, si sus fechas caen a menos de
// DATE_WINDOW días, si comparten «Dónde» o si las uniste a mano. Un lazo guarda todos sus motivos.
export function goalLinks(goals, {
  window = DATE_WINDOW
} = {}) {
  const links = [];
  for (let i = 0; i < goals.length; i++) {
    for (let j = i + 1; j < goals.length; j++) {
      const a = goals[i],
        b = goals[j];
      const kinds = [];
      if (a.topic && a.topic === b.topic) kinds.push('tema');
      if (a.due && b.due && Math.abs(daysBetween(a.due, b.due)) <= window) kinds.push('fecha');
      if (simple(a.area) && simple(a.area) === simple(b.area)) kinds.push('lugar');
      if (a.links?.includes(b.id) || b.links?.includes(a.id)) kinds.push('mano');
      if (kinds.length) links.push({
        a: a.id,
        b: b.id,
        kinds
      });
    }
  }
  return links;
}

export function neighborsOf(links, id) {
  return links.filter(link => link.a === id || link.b === id).map(link => ({
    id: link.a === id ? link.b : link.a,
    kinds: link.kinds
  }));
}

// Disposición por fuerzas (Fruchterman y Reingold): todas las estrellas se repelen, los lazos
// atraen (más cuantos más motivos tienen) y una gravedad suave mantiene el cielo unido.
export function layoutStars(goals, links, {
  iterations = 320
} = {}) {
  const count = goals.length;
  if (!count) return {
    positions: new Map(),
    width: 0,
    height: 0
  };
  const width = Math.round(240 * Math.sqrt(count) + 280);
  const height = Math.round(width * .62);
  const k = Math.sqrt(width * height / count) * .62;
  const index = new Map(goals.map((goal, position) => [goal.id, position]));
  // Arranque en espiral áurea: repartido y sin azar.
  const golden = Math.PI * (3 - Math.sqrt(5));
  const nodes = goals.map((goal, position) => {
    const radius = k * .9 * Math.sqrt(position + .5);
    return {
      x: width / 2 + radius * Math.cos(position * golden),
      y: height / 2 + radius * Math.sin(position * golden) * .7
    };
  });
  const springs = links.map(link => [index.get(link.a), index.get(link.b), link.kinds.length]).filter(([a, b]) => a !==
    undefined && b !== undefined);
  let temperature = width / 8;
  for (let step = 0; step < iterations; step++) {
    const moves = nodes.map(() => ({
      x: 0,
      y: 0
    }));
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        let dx = nodes[i].x - nodes[j].x,
          dy = nodes[i].y - nodes[j].y;
        let distance = Math.hypot(dx, dy);
        if (distance < .01) {
          dx = .01 * (i - j);
          dy = .01;
          distance = Math.hypot(dx, dy);
        }
        const force = k * k / distance;
        moves[i].x += dx / distance * force;
        moves[i].y += dy / distance * force;
        moves[j].x -= dx / distance * force;
        moves[j].y -= dy / distance * force;
      }
    }
    for (const [a, b, weight] of springs) {
      const dx = nodes[a].x - nodes[b].x,
        dy = nodes[a].y - nodes[b].y;
      const distance = Math.max(Math.hypot(dx, dy), .01);
      const force = distance * distance / k * (.6 + .4 * weight);
      moves[a].x -= dx / distance * force;
      moves[a].y -= dy / distance * force;
      moves[b].x += dx / distance * force;
      moves[b].y += dy / distance * force;
    }
    nodes.forEach((node, i) => {
      moves[i].x += (width / 2 - node.x) * .06 * k / 40;
      moves[i].y += (height / 2 - node.y) * .09 * k / 40;
      const length = Math.max(Math.hypot(moves[i].x, moves[i].y), .01);
      node.x += moves[i].x / length * Math.min(length, temperature);
      node.y += moves[i].y / length * Math.min(length, temperature);
    });
    temperature = Math.max(.5, temperature * .985);
  }
  // Se estira el resultado para ocupar el lienzo (en cada eje por separado, como un mapa del
  // cielo), dejando margen para las etiquetas.
  const margin = 90;
  const xs = nodes.map(node => node.x),
    ys = nodes.map(node => node.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spanX = Math.max(maxX - minX, 1),
    spanY = Math.max(maxY - minY, 1);
  const scaleX = Math.min((width - margin * 2) / spanX, 3),
    scaleY = Math.min((height - margin * 2) / spanY, 3);
  const placed = nodes.map(node => ({
    x: (node.x - minX) * scaleX + (width - spanX * scaleX) / 2,
    y: (node.y - minY) * scaleY + (height - spanY * scaleY) / 2
  }));
  separate(placed, width, height, margin);
  return {
    width,
    height,
    positions: new Map(goals.map((goal, i) => [goal.id, {
      x: Math.round(placed[i].x),
      y: Math.round(placed[i].y)
    }]))
  };
}

// Aparta las estrellas demasiado juntas para que sus etiquetas no se pisen. Las etiquetas son
// anchas y bajas, así que se mide en una elipse: más espacio a los lados que arriba y abajo.
function separate(points, width, height, margin, {
  gapX = 170,
  gapY = 64,
  rounds = 60
} = {}) {
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = (points[j].x - points[i].x) / gapX,
          dy = (points[j].y - points[i].y) / gapY;
        const distance = Math.hypot(dx, dy);
        if (distance >= 1) continue;
        moved = true;
        // Si coinciden del todo, se separan en vertical (siempre en el mismo sentido).
        const [ux, uy] = distance > 1e-6 ? [dx / distance, dy / distance] : [0, 1];
        const push = (1 - distance) / 2;
        points[i].x -= ux * push * gapX;
        points[i].y -= uy * push * gapY;
        points[j].x += ux * push * gapX;
        points[j].y += uy * push * gapY;
      }
    }
    for (const point of points) {
      point.x = Math.min(width - margin / 2, Math.max(margin / 2, point.x));
      point.y = Math.min(height - margin / 2, Math.max(margin / 2, point.y));
    }
    if (!moved) break;
  }
}

const DIRECTIONS = {
  right: [1, 0],
  left: [-1, 0],
  up: [0, -1],
  down: [0, 1]
};

// La estrella a la que se viaja con un gesto o una flecha: la que mejor cae en esa dirección,
// con preferencia por las unidas a la actual. null si no hay ninguna hacia allí.
export function starInDirection(positions, links, fromId, direction) {
  const from = positions.get(fromId);
  const [vx, vy] = DIRECTIONS[direction] ?? [0, 0];
  if (!from || (!vx && !vy)) return null;
  const linked = new Set(neighborsOf(links, fromId).map(item => item.id));
  let best = null,
    bestScore = Infinity;
  for (const [id, point] of positions) {
    if (id === fromId) continue;
    const dx = point.x - from.x,
      dy = point.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (!distance) continue;
    const alignment = (dx * vx + dy * vy) / distance;
    if (alignment < .35) continue;
    const score = distance * (2.2 - alignment) * (linked.has(id) ? .4 : 1);
    if (score < bestScore) {
      bestScore = score;
      best = id;
    }
  }
  return best;
}
