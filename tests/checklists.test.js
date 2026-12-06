import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LIST_ITEMS,
  validLists,
  listFromText,
  listToText,
  mergeItems,
  createList,
  toggleItem,
  linkCard,
  listProgress,
  groupsOf,
  sheetTitle,
  cardDraftFromItem
} from '../src/core/checklists.js';
import {
  createTable,
  updateTable,
  setList,
  removeList,
  validTables
} from '../src/core/tables.js';
import {
  createWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';

// Una lista como las que salen de un chat: una explicación, títulos con letra y nivel, casillas
// y viñetas sueltas que no son pasos.
const CHAT = [
  'Leí el proyecto entero para esto. Por eso te propongo:',
  '• La versión entregada se queda como está.',
  '',
  'A. En el repositorio, sin tocar código',
  '□ Añadir un `schema.sql` con las tablas.',
  '□ Explicar en el README cómo arrancar la aplicación.',
  '**B. Nivel 1: limpieza (no cambia lo que hace el programa)**',
  '☑ Cambiar `new ArrayList()` por `new ArrayList<>()`.',
  '- [ ] Dejar un solo `catch` donde varios hacen lo mismo.',
  'Retiro lo que te dije antes sobre la carpeta de configuración: hace falta para ejecutarla.',
  '## Nivel 2: consultas',
  '- [x] Cambiar las consultas concatenadas por `PreparedStatement` con `?`. Esto arregla las comillas.'
].join('\n');

let next = 0;
const makeId = () => `p${next++}`;

test('Una lista pegada de un chat: las casillas son los pasos y los títulos, sus grupos', () => {
  const {
    items,
    ignored
  } = listFromText(CHAT);
  assert.deepEqual(items.map(item => [item.group, item.done]), [
    ['A. En el repositorio, sin tocar código', false],
    ['A. En el repositorio, sin tocar código', false],
    ['B. Nivel 1: limpieza (no cambia lo que hace el programa)', true],
    ['B. Nivel 1: limpieza (no cambia lo que hace el programa)', false],
    ['Nivel 2: consultas', true]
  ]);
  assert.equal(items[0].text, 'Añadir un `schema.sql` con las tablas.');
  // La viñeta y las explicaciones no son pasos: se ignoran.
  assert.equal(ignored, 2);
});

test('Sin casillas valen las viñetas y, sin viñetas, cada línea', () => {
  assert.deepEqual(listFromText('# Hoy\n- Leer el tema\n- Hacer el ejercicio\nUna nota suelta').items.map(item => item
    .text), ['Leer el tema', 'Hacer el ejercicio']);
  assert.deepEqual(listFromText('Leer el tema\nHacer el ejercicio').items.map(item => item.text), ['Leer el tema',
    'Hacer el ejercicio'
  ]);
  assert.equal(listFromText(Array.from({
    length: MAX_LIST_ITEMS + 5
  }, (_, index) => `- [ ] Paso ${index}`).join('\n')).cut, 5);
});

test('Escrita como texto, la lista se vuelve a leer igual y conserva lo hecho al editarla', () => {
  next = 0;
  const list = createList('Mejorar mi proyecto', mergeItems([], listFromText(CHAT).items, makeId), 'lista-1');
  const again = listFromText(listToText(list)).items;
  assert.deepEqual(again.map(item => [item.group, item.text, item.done]), list.items.map(item => [item.group, item.text,
    item.done
  ]));
  // Al editar: un paso que no cambia conserva su identificador y su tarjeta; uno nuevo recibe otro.
  const withCard = linkCard(list, 'p0', 'tarjeta-1');
  const edited = mergeItems(withCard.items, listFromText(`${listToText(withCard)}\n- [ ] Un paso nuevo`).items,
    makeId);
  assert.equal(edited[0].id, 'p0');
  assert.equal(edited[0].card, 'tarjeta-1');
  assert.equal(edited.at(-1).text, 'Un paso nuevo');
  assert.equal(edited.at(-1).id, 'p5');
});

test('Marcar un paso, el avance de la lista y el de cada grupo', () => {
  next = 0;
  const list = createList('Lista', mergeItems([], listFromText(CHAT).items, makeId), 'lista-1');
  assert.deepEqual(listProgress(list), {
    done: 2,
    total: 5
  });
  const marked = toggleItem(list, 'p0');
  assert.deepEqual(listProgress(marked), {
    done: 3,
    total: 5
  });
  assert.equal(list.items[0].done, false);
  assert.deepEqual(groupsOf(marked).map(group => [group.name.slice(0, 2), group.done, group.items.length]), [
    ['A.', 1, 2],
    ['B.', 1, 2],
    ['Ni', 1, 1]
  ]);
});

test('El nombre de un grupo se reparte entre la pestaña y el título de su hoja', () => {
  assert.deepEqual(sheetTitle('B. Nivel 1: limpieza (no cambia lo que hace el programa)'), {
    tab: 'B · Nivel 1',
    title: 'limpieza (no cambia lo que hace el programa)'
  });
  assert.deepEqual(sheetTitle('A. En los tres repos, sin tocar código'), {
    tab: 'A',
    title: 'En los tres repos, sin tocar código'
  });
  assert.deepEqual(sheetTitle('Nivel 2: consultas'), {
    tab: 'Nivel 2',
    title: 'consultas'
  });
  assert.deepEqual(sheetTitle('Repaso final'), {
    tab: '',
    title: 'Repaso final'
  });
  assert.deepEqual(sheetTitle(''), {
    tab: '',
    title: ''
  });
});

test('Un paso se convierte en el borrador de una tarjeta', () => {
  assert.deepEqual(cardDraftFromItem({
    text: 'Cambiar las consultas concatenadas por `PreparedStatement`. Esto arregla las comillas.'
  }), {
    question: '¿Por qué conviene cambiar las consultas concatenadas por PreparedStatement?',
    answer: 'Esto arregla las comillas.'
  });
  // Una sigla al principio no se pasa a minúsculas.
  assert.equal(cardDraftFromItem({
    text: 'SQL parametrizado en todas las consultas'
  }).question, '¿Por qué conviene SQL parametrizado en todas las consultas?');
});

test('Las listas viven en su mesa, se validan y viajan en la copia', () => {
  next = 0;
  const list = createList('Lista', mergeItems([], listFromText(CHAT).items, makeId), 'lista-1');
  let tables = [createTable({
    name: 'Acceso a datos'
  }, 'mesa-1')];
  tables = setList(tables, 'mesa-1', list);
  assert.ok(validTables(tables));
  assert.ok(validLists(tables[0].lists));
  // Editar lo que reúne la mesa no le quita sus listas.
  assert.equal(updateTable(tables[0], {
    name: 'Acceso a datos'
  }).lists.length, 1);
  // Sustituir una lista no la duplica.
  assert.equal(setList(tables, 'mesa-1', toggleItem(list, 'p1'))[0].lists.length, 1);
  const workspace = createWorkspace();
  workspace.tables = tables;
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(workspace))));
  assert.deepEqual(restored.tables[0].lists, [list]);
  assert.deepEqual(removeList(tables, 'mesa-1', 'lista-1')[0].lists, []);
  assert.ok(!validLists([{
    ...list,
    items: [{
      ...list.items[0],
      done: 'sí'
    }]
  }]));
});
