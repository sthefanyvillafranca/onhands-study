// Listas: los pasos para mejorar algo (un proyecto, una práctica), agrupados por niveles y
// guardados dentro de una mesa. Cada punto se marca al hacerlo. Funciones puras.

export const MAX_LISTS = 10;
export const MAX_LIST_ITEMS = 200;
export const LIST_LIMITS = {
  name: 120,
  group: 120,
  text: 1000,
  source: 100000
};

const text = (value, max, required = true) => typeof value === 'string' && value.length <= max && (!required || value
  .trim().length > 0);
const unique = list => new Set(list.map(item => item?.id)).size === list.length;

export function validLists(lists) {
  return Array.isArray(lists) && lists.length <= MAX_LISTS && unique(lists) && lists.every(list => list && text(list
      .id, 80) && text(list.name, LIST_LIMITS.name) && Array.isArray(list.items) && list.items.length <=
    MAX_LIST_ITEMS && unique(list.items) && list.items.every(item => item && text(item.id, 80) && text(item.text,
      LIST_LIMITS.text) && text(item.group, LIST_LIMITS.group, false) && typeof item.done === 'boolean' && (item
      .card === undefined || item.card === null || text(item.card, 80))));
}

export function normalizeList(list) {
  return {
    id: list.id,
    name: list.name,
    items: list.items.map(item => ({
      id: item.id,
      group: item.group,
      text: item.text,
      done: item.done,
      ...(item.card ? {
        card: item.card
      } : {})
    }))
  };
}

const clip = (value, max) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
// Lo que añade un chat al copiar: negritas alrededor de la línea.
const clean = line => line.trim().replace(/^(\*\*|__)(.+)\1$/, '$2').trim();

// Un punto con casilla: «□ Hacer algo», «- [ ] Hacer algo», «☑ Hecho», «- [x] Hecho».
const CHECK = /^(?:[-*+•]\s+)?(\[\s?\]|\[[xX✓✔]\]|[☐□▢◻⬜❏☑✅✔✓☒■])\s*(.+)$/u;
const DONE = /[xX✓✔☑✅☒■]/u;
// Un punto de una lista sin casillas: «- Hacer algo», «• Hacer algo», «1. Hacer algo».
const BULLET = /^(?:[-*+•]|\d{1,3}[.)])\s+(.+)$/u;

// El título de un grupo: «# Nivel 1», «B. Nivel 1: limpieza», «Nivel 2 …», «Fase 1 …» o una línea
// corta que acaba en dos puntos.
function headingOf(line) {
  const markdown = line.match(/^#{1,6}\s+(.+)$/);
  if (markdown) return clean(markdown[1]).replace(/:$/, '');
  if (/^[A-ZÁÉÍÓÚÑ]\.\s+\S/u.test(line) || /^(?:nivel|fase|parte|bloque|etapa|semana|sprint)\b/i.test(line) ||
    line.length <= 80 && line.endsWith(':')) return line.replace(/:$/, '');
  return null;
}

// Lee una lista pegada tal cual viene de un chat o de tus apuntes. Si alguna línea tiene casilla,
// solo esas son puntos (el resto del texto, como las explicaciones, se ignora); si no, valen las
// viñetas y, si tampoco hay, cada línea. Los títulos abren un grupo. Devuelve los puntos sin
// identificador y cuántas líneas se ignoraron.
export function listFromText(source) {
  const lines = String(source ?? '').slice(0, LIST_LIMITS.source).replace(/\r\n?/g, '\n').split('\n').map(clean)
    .filter(Boolean);
  const mode = lines.some(line => CHECK.test(line)) ? 'check' : lines.some(line => BULLET.test(line)) ? 'bullet' :
    'line';
  const items = [];
  let group = '',
    ignored = 0,
    cut = 0;
  const push = (value, done) => {
    const line = clip(value, LIST_LIMITS.text);
    if (!line) return;
    if (items.length >= MAX_LIST_ITEMS) {
      cut++;
      return;
    }
    items.push({
      group,
      text: line,
      done
    });
  };
  for (const line of lines) {
    const check = line.match(CHECK);
    if (check) {
      push(check[2], DONE.test(check[1]));
      continue;
    }
    const heading = headingOf(line);
    if (heading !== null) {
      group = clip(heading, LIST_LIMITS.group);
      continue;
    }
    const bullet = line.match(BULLET);
    if (mode === 'bullet' && bullet) push(bullet[1], false);
    else if (mode === 'line') push(line, false);
    else ignored++;
  }
  return {
    items,
    ignored,
    cut
  };
}

// La lista escrita como texto, para editarla y volver a leerla con listFromText.
export function listToText(list) {
  const lines = [];
  let group = null;
  for (const item of list.items) {
    if (item.group !== group) {
      if (lines.length) lines.push('');
      if (item.group) lines.push(`## ${item.group}`);
      group = item.group;
    }
    lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`);
  }
  return lines.join('\n');
}

const simple = value => String(value).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ')
  .trim();

// Al editar, un punto cuyo texto no cambia conserva su identificador y su tarjeta.
export function mergeItems(previous, parsed, makeId) {
  const pool = [...previous];
  return parsed.map(item => {
    const index = pool.findIndex(old => simple(old.text) === simple(item.text));
    const old = index >= 0 ? pool.splice(index, 1)[0] : null;
    return {
      id: old?.id ?? makeId(),
      group: item.group,
      text: item.text,
      done: item.done,
      ...(old?.card ? {
        card: old.card
      } : {})
    };
  });
}

export function createList(name, items, id) {
  return {
    id,
    name: clip(name, LIST_LIMITS.name),
    items
  };
}

export function toggleItem(list, itemId) {
  return {
    ...list,
    items: list.items.map(item => item.id === itemId ? {
      ...item,
      done: !item.done
    } : item)
  };
}

export function linkCard(list, itemId, cardId) {
  return {
    ...list,
    items: list.items.map(item => item.id === itemId ? {
      ...item,
      card: cardId
    } : item)
  };
}

export function listProgress(list) {
  return {
    done: list.items.filter(item => item.done).length,
    total: list.items.length
  };
}

// Los grupos en el orden en que aparecen, con sus puntos y cuántos están hechos.
export function groupsOf(list) {
  const groups = [];
  for (const item of list.items) {
    let group = groups.find(entry => entry.name === item.group);
    if (!group) groups.push(group = {
      name: item.group,
      items: [],
      done: 0
    });
    group.items.push(item);
    if (item.done) group.done++;
  }
  return groups;
}

// Cada grupo se dibuja como una hoja de cuaderno: una pestaña corta («B · Nivel 1») y un título
// («limpieza (no cambia lo que hace el programa)»), sacados del nombre del grupo.
export function sheetTitle(name) {
  const text = String(name ?? '').trim();
  const letter = text.match(/^([A-ZÁÉÍÓÚÑ])[.)]\s+(.+)$/u);
  const rest = letter ? letter[2] : text;
  const colon = rest.indexOf(':');
  if (colon > 0 && colon < rest.length - 1) {
    const head = rest.slice(0, colon).trim();
    return {
      tab: letter ? `${letter[1]} · ${head}` : head,
      title: rest.slice(colon + 1).trim()
    };
  }
  return {
    tab: letter ? letter[1] : '',
    title: rest
  };
}

// El borrador de una tarjeta a partir de un punto: la primera frase se convierte en la pregunta
// («¿Por qué conviene…?») y el resto, si lo hay, en la respuesta, para completarla con tus palabras.
export function cardDraftFromItem(item) {
  const plain = item.text.replace(/`([^`]+)`/g, '$1');
  const [first, ...rest] = plain.split(/(?<=[.!?])\s+/);
  const action = first.replace(/[.!?]+$/, '');
  const lower = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/u.test(action) ? action.charAt(0).toLowerCase() + action.slice(1) : action;
  return {
    question: `¿Por qué conviene ${lower}?`.slice(0, 1000),
    answer: rest.join(' ').slice(0, 4000)
  };
}
