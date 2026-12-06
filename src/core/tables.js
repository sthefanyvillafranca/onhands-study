// Mesas: cada una reúne, bajo un nombre, los temas de tarjetas, los mapas y las postales de una
// materia. Solo agrupa: lo que contiene sigue viviendo en su herramienta y puede estar en varias
// mesas a la vez. Una mesa también guarda sus listas de pasos (checklists), que sí son suyas.
// Funciones puras.
import {
  diagramFitsTopic
} from './links.js';
import {
  validLists,
  normalizeList
} from './checklists.js';
import {
  validMoodboard,
  normalizeMoodboard
} from './moodboard.js';

export const MAX_TABLES = 12;
export const MAX_TABLE_NAME = 60;
const MAX_ITEMS = 80;
const MAX_REFERENCE = 120;

const text = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const references = value => Array.isArray(value) && value.length <= MAX_ITEMS && new Set(value).size === value
  .length && value.every(item => text(item, MAX_REFERENCE));

export function validTables(tables) {
  return Array.isArray(tables) && tables.length <= MAX_TABLES && new Set(tables.map(table => table?.id)).size ===
    tables.length && tables.every(table => table && text(table.id, 80) && text(table.name, MAX_TABLE_NAME) &&
      references(table.topics) && references(table.diagrams) && references(table.goals) && (table.lists ===
        undefined || validLists(table.lists)) && (table.moodboard === undefined || validMoodboard(table.moodboard)));
}

// Con `known` (lo que existe ahora: nombres de tema e identificadores de mapas y postales) la mesa
// suelta lo que ya no está, como un tema que se quedó sin tarjetas o un mapa borrado.
export function normalizeTable(table, known) {
  const keep = (items, existing) => existing ? items.filter(item => existing.has(item)) : [...items];
  return {
    id: table.id,
    name: table.name,
    topics: keep(table.topics, known?.topics),
    diagrams: keep(table.diagrams, known?.diagrams),
    goals: keep(table.goals, known?.goals),
    // Las mesas anteriores a las listas, o al moodboard, no tienen ninguno.
    lists: (table.lists ?? []).map(normalizeList),
    moodboard: normalizeMoodboard(table.moodboard ?? [])
  };
}

const pick = value => [...new Set((Array.isArray(value) ? value : []).filter(item => text(item, MAX_REFERENCE)))]
  .slice(0, MAX_ITEMS);

function readFields(fields) {
  const name = String(fields.name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_TABLE_NAME);
  if (!name) throw new Error('Ponle un nombre a la mesa.');
  return {
    name,
    topics: pick(fields.topics),
    diagrams: pick(fields.diagrams),
    goals: pick(fields.goals)
  };
}

export function createTable(fields, id) {
  return {
    id,
    ...readFields(fields),
    lists: [],
    moodboard: []
  };
}

// Editar lo que reúne una mesa no toca sus listas.
export function updateTable(table, fields) {
  return {
    id: table.id,
    ...readFields(fields),
    lists: table.lists ?? [],
    moodboard: table.moodboard ?? []
  };
}

// Sustituye el moodboard de una mesa.
export function setMoodboard(tables, tableId, board) {
  return tables.map(table => table.id === tableId ? {
    ...table,
    moodboard: board
  } : table);
}

// Pone una lista en su mesa: la sustituye si ya estaba y, si no, la añade al final.
export function setList(tables, tableId, list) {
  return tables.map(table => table.id !== tableId ? table : {
    ...table,
    lists: (table.lists ?? []).some(item => item.id === list.id) ? table.lists.map(item => item.id === list.id ?
      list : item) : [...(table.lists ?? []), list]
  });
}

export function removeList(tables, tableId, listId) {
  return tables.map(table => table.id !== tableId ? table : {
    ...table,
    lists: (table.lists ?? []).filter(item => item.id !== listId)
  });
}

// Quitar una mesa no toca lo que reunía; sus listas, que son suyas, se van con ella.
export function removeTable(tables, id) {
  return tables.filter(table => table.id !== id);
}

// Un tema que cambia de nombre sigue en sus mesas. Si el nombre nuevo ya estaba, no se repite.
export function renameTopic(tables, from, to) {
  return tables.map(table => table.topics.includes(from) ? {
    ...table,
    topics: [...new Set(table.topics.map(name => name === from ? to : name))]
  } : table);
}

// Lo que una mesa enseña: solo lo que sigue existiendo. Primero lo elegido a mano, en su orden;
// después lo que llega por sus temas sin marcarlo: los mapas de esos temas (por su título o
// porque alguna tarjeta del tema nació de una de sus ideas) y las postales que siguen alguno.
// `related` dice qué entró así.
export function tableContents(table, {
  cards,
  diagrams,
  goals
}) {
  const existing = new Set(cards.map(card => card.topic));
  const topics = table.topics.filter(name => existing.has(name));
  const chosen = (ids, list) => ids.map(id => list.find(item => item.id === id)).filter(Boolean);
  const pickedDiagrams = chosen(table.diagrams, diagrams);
  const pickedGoals = chosen(table.goals, goals);
  const linked = new Set(cards.filter(card => topics.includes(card.topic) && card.link).map(card => card.link.diagram));
  const extraDiagrams = diagrams.filter(diagram => !table.diagrams.includes(diagram.id) && (linked.has(diagram.id) ||
    topics.some(name => diagramFitsTopic(diagram, name))));
  const extraGoals = goals.filter(goal => !table.goals.includes(goal.id) && topics.includes(goal.topic));
  return {
    topics,
    diagrams: [...pickedDiagrams, ...extraDiagrams],
    goals: [...pickedGoals, ...extraGoals],
    related: new Set([...extraDiagrams, ...extraGoals].map(item => item.id))
  };
}
