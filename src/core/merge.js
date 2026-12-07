// Combinar dos espacios que cambiaron por separado (por ejemplo, el del móvil y el del ordenador)
// a partir del último que compartieron, la «base». Es una combinación a tres bandas: lo que solo
// cambió en un lado se toma de ese lado; lo que cambió en los dos se resuelve según qué sea.
// Todo aquí son funciones puras sobre datos JSON.
import {
  MAX_REVIEWS
} from './reviews.js';

// Comparación por contenido, sin que importe el orden de las claves de cada objeto.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter(key => value[key] !== undefined)
    .map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
export const same = (a, b) => a === b || canonical(a) === canonical(b);

// Un valor suelto: si solo cambió en un lado, gana ese lado; si cambió en los dos, decide `tie`.
function pick(base, local, remote, tie = l => l) {
  if (same(local, remote)) return local;
  if (same(base, local)) return remote;
  if (same(base, remote)) return local;
  return tie(local, remote);
}

// Una entrada que puede faltar (undefined) en cualquiera de los tres. Borrar algo que el otro lado
// no tocó lo borra; borrar algo que el otro lado cambió lo conserva con el cambio.
function pickEntry(base, local, remote, tie) {
  if (local === undefined && remote === undefined) return undefined;
  if (local === undefined) return base !== undefined && same(base, remote) ? undefined : remote;
  if (remote === undefined) return base !== undefined && same(base, local) ? undefined : local;
  return pick(base, local, remote, tie);
}

// Listas de objetos con `id` (tarjetas, mapas, postales, mesas). Se conserva el orden local y lo
// nuevo del otro lado va detrás, en su orden.
export function mergeById(base = [], local = [], remote = [], tie) {
  const index = list => new Map(list.map(item => [item.id, item]));
  const b = index(base),
    l = index(local),
    r = index(remote);
  const ids = [...l.keys(), ...[...r.keys()].filter(id => !l.has(id))];
  return ids.map(id => pickEntry(b.get(id), l.get(id), r.get(id), tie)).filter(item => item !== undefined);
}

// Objetos con claves (el calendario de cada tarjeta, el historial por día).
export function mergeKeyed(base = {}, local = {}, remote = {}, tie) {
  const keys = [...new Set([...Object.keys(local), ...Object.keys(remote)])];
  return Object.fromEntries(keys.map(key => [key, pickEntry(base[key], local[key], remote[key], tie)])
    .filter(([, value]) => value !== undefined));
}

// El calendario de una tarjeta repasada en los dos dispositivos: cuenta el repaso más reciente.
const laterReview = (local, remote) => remote.last > local.last || remote.last === local.last && remote.reps > local
  .reps ? remote : local;

// El historial de un día con respuestas en los dos dispositivos: se suman las de cada lado desde
// la base. Sin base común (la primera vez) no se sabe qué está repetido, así que se toma el mayor.
function mergeDay(base, firstSync) {
  return (local, remote) => {
    const value = key => firstSync ? Math.max(local[key], remote[key]) : local[key] + remote[key] - (base?.[key] ??
      0);
    return {
      answers: value('answers'),
      known: value('known'),
      fresh: value('fresh')
    };
  };
}

function mergeHistory(base = {}, local = {}, remote = {}, firstSync = false) {
  const keys = [...new Set([...Object.keys(local), ...Object.keys(remote)])].sort();
  return Object.fromEntries(keys.map(day => [day, pickEntry(base[day], local[day], remote[day], mergeDay(base[day],
    firstSync))]).filter(([, value]) => value !== undefined));
}

// El registro de repasos solo crece (y pierde filas al borrar tarjetas, al deshacer o al llegar al
// límite). Las filas no tienen id, así que se comparan por su contenido: cada lado conserva lo que
// tenía de la base y añade lo suyo. Sin base común, una fila repetida en los dos lados cuenta una vez.
function mergeReviews(base = [], local = [], remote = [], firstSync = false) {
  const key = canonical;
  const counts = list => list.reduce((map, row) => map.set(key(row), (map.get(key(row)) ?? 0) + 1), new Map());
  const b = counts(base),
    l = counts(local),
    r = counts(remote);
  const wanted = new Map();
  for (const k of new Set([...l.keys(), ...r.keys()])) {
    const kept = n => Math.min(n, b.get(k) ?? 0);
    const lc = l.get(k) ?? 0,
      rc = r.get(k) ?? 0;
    wanted.set(k, firstSync ? Math.max(lc, rc) : Math.min(kept(lc), kept(rc)) + (lc - kept(lc)) + (rc - kept(rc)));
  }
  // Orden: las filas de la base, luego las nuevas de cada lado, todo por día.
  const ordered = [...base, ...local, ...remote];
  const result = [];
  for (const row of ordered) {
    const k = key(row);
    if ((wanted.get(k) ?? 0) > 0) {
      wanted.set(k, wanted.get(k) - 1);
      result.push(row);
    }
  }
  const sorted = result.map((row, index) => ({
    row,
    index
  })).sort((a, b) => a.row.day < b.row.day ? -1 : a.row.day > b.row.day ? 1 : a.index - b.index).map(({
    row
  }) => row);
  return sorted.length > MAX_REVIEWS ? sorted.slice(sorted.length - MAX_REVIEWS) : sorted;
}

// Combina dos espacios. `base` es el último que compartieron (o null si nunca lo hicieron: entonces
// se usa `fallback`, el espacio de partida, para que las tarjetas de ejemplo que un lado ya borró
// no vuelvan). La elección de tema o mesa que se está estudiando es de cada dispositivo.
export function mergeWorkspaces(base, local, remote, {
  fallback = null
} = {}) {
  const firstSync = !base;
  const common = base ?? fallback ?? {};
  const cards = mergeById(common.cards, local.cards, remote.cards);
  const ids = new Set(cards.map(card => card.id));
  const progress = mergeKeyed(firstSync ? {} : common.progress, local.progress, remote.progress, laterReview);
  const preferences = Object.fromEntries(Object.keys({
    ...remote.preferences,
    ...local.preferences
  }).map(key => [key, pick(common.preferences?.[key], local.preferences?.[key], remote.preferences?.[key])]));
  return {
    cards,
    progress: Object.fromEntries(Object.entries(progress).filter(([id]) => ids.has(id))),
    history: mergeHistory(firstSync ? {} : common.history, local.history, remote.history, firstSync),
    reviews: mergeReviews(firstSync ? [] : common.reviews, local.reviews, remote.reviews, firstSync).filter(row => ids
      .has(row.card)),
    study: local.study,
    diagrams: mergeById(common.diagrams, local.diagrams, remote.diagrams),
    goals: mergeById(common.goals, local.goals, remote.goals),
    tables: mergeById(common.tables, local.tables, remote.tables),
    preferences
  };
}
