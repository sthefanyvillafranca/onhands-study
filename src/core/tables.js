// Mesas: cada una reúne, bajo un nombre, los temas de tarjetas, los mapas y las postales de una
// materia. Solo agrupa: lo que contiene sigue viviendo en su herramienta y puede estar en varias
// mesas a la vez. Funciones puras.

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
      references(table.topics) && references(table.diagrams) && references(table.goals));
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
    goals: keep(table.goals, known?.goals)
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
    ...readFields(fields)
  };
}

export function updateTable(table, fields) {
  return {
    id: table.id,
    ...readFields(fields)
  };
}

// Quitar una mesa no toca lo que reunía.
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

// Lo que una mesa enseña: solo lo que sigue existiendo, en el orden en que se eligió.
export function tableContents(table, {
  cards,
  diagrams,
  goals
}) {
  const topics = new Set(cards.map(card => card.topic));
  return {
    topics: table.topics.filter(name => topics.has(name)),
    diagrams: table.diagrams.map(id => diagrams.find(diagram => diagram.id === id)).filter(Boolean),
    goals: table.goals.map(id => goals.find(goal => goal.id === id)).filter(Boolean)
  };
}
