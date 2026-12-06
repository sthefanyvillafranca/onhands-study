import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TABLES,
  MAX_TABLE_NAME,
  validTables,
  createTable,
  updateTable,
  removeTable,
  renameTopic,
  tableContents
} from '../src/core/tables.js';
import {
  createWorkspace,
  normalizeWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';
import {
  diagrams as exampleDiagrams
} from '../src/data/content.js';

const fields = {
  name: '  Machine   Learning ',
  topics: ['Machine Learning', 'Machine Learning', '', 'Java'],
  diagrams: [exampleDiagrams[0].id],
  goals: []
};

test('Una mesa nueva limpia su nombre y no repite lo que reúne', () => {
  const table = createTable(fields, 'mesa-1');
  assert.deepEqual(table, {
    id: 'mesa-1',
    name: 'Machine Learning',
    topics: ['Machine Learning', 'Java'],
    diagrams: [exampleDiagrams[0].id],
    goals: [],
    lists: [],
    moodboard: []
  });
  assert.ok(validTables([table]));
  assert.throws(() => createTable({
    ...fields,
    name: '   '
  }, 'mesa-2'), /nombre/);
  assert.equal(createTable({
    name: 'x'.repeat(200)
  }, 'mesa-3').name.length, MAX_TABLE_NAME);
});

test('Editar una mesa conserva su identificador; quitarla solo la quita a ella', () => {
  const first = createTable(fields, 'mesa-1');
  const second = createTable({
    name: 'DAM'
  }, 'mesa-2');
  const edited = updateTable(first, {
    name: 'ML',
    topics: ['Java']
  });
  assert.equal(edited.id, 'mesa-1');
  assert.deepEqual(edited.topics, ['Java']);
  assert.deepEqual(edited.diagrams, []);
  assert.deepEqual(removeTable([first, second], 'mesa-1'), [second]);
});

test('Las mesas mal formadas, repetidas o de más no son válidas', () => {
  const table = createTable(fields, 'mesa-1');
  assert.ok(validTables([]));
  assert.ok(!validTables([table, table]));
  assert.ok(!validTables([{
    ...table,
    name: ''
  }]));
  assert.ok(!validTables([{
    ...table,
    topics: 'Java'
  }]));
  assert.ok(!validTables([{
    ...table,
    goals: ['a', 'a']
  }]));
  assert.ok(!validTables(Array.from({
    length: MAX_TABLES + 1
  }, (_, index) => createTable(fields, `mesa-${index}`))));
});

test('Un tema que cambia de nombre sigue en sus mesas, sin repetirse', () => {
  const tables = [createTable(fields, 'mesa-1'), createTable({
    name: 'Otra',
    topics: ['SQL']
  }, 'mesa-2')];
  const renamed = renameTopic(tables, 'Machine Learning', 'ML');
  assert.deepEqual(renamed[0].topics, ['ML', 'Java']);
  assert.equal(renamed[1], tables[1]);
  assert.deepEqual(renameTopic(tables, 'Machine Learning', 'Java')[0].topics, ['Java']);
});

test('Una mesa enseña solo lo que sigue existiendo', () => {
  const workspace = createWorkspace();
  const topic = workspace.cards[0].topic;
  const table = createTable({
    name: 'Mesa',
    topics: ['Tema borrado', topic],
    diagrams: ['mapa-borrado', exampleDiagrams[0].id],
    goals: ['postal-borrada']
  }, 'mesa-1');
  const contents = tableContents(table, {
    cards: workspace.cards,
    diagrams: exampleDiagrams,
    goals: []
  });
  assert.deepEqual(contents.topics, [topic]);
  assert.deepEqual(contents.diagrams, [exampleDiagrams[0]]);
  assert.deepEqual(contents.goals, []);
});

test('Las mesas se guardan con el espacio, viajan en la copia y sueltan lo que ya no existe', () => {
  const workspace = createWorkspace();
  const topic = workspace.cards[0].topic;
  assert.deepEqual(workspace.tables, []);
  workspace.tables = [createTable({
    name: 'Mesa',
    topics: [topic, 'Tema borrado'],
    diagrams: [exampleDiagrams[0].id, 'mapa-borrado'],
    goals: ['postal-borrada']
  }, 'mesa-1')];
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(workspace))));
  assert.deepEqual(restored.tables, [{
    id: 'mesa-1',
    name: 'Mesa',
    topics: [topic],
    diagrams: [exampleDiagrams[0].id],
    goals: [],
    lists: [],
    moodboard: []
  }]);
  // Un espacio guardado antes de las mesas se abre sin ninguna.
  const legacy = createWorkspace();
  delete legacy.tables;
  assert.deepEqual(normalizeWorkspace(legacy).tables, []);
  assert.throws(() => normalizeWorkspace({
    ...createWorkspace(),
    tables: [{
      id: 'x'
    }]
  }), /mesas/);
});

test('Los mapas y postales de sus temas entran en la mesa sin marcarlos', () => {
  const cards = [{
    id: 'c1',
    topic: 'SP1 · Mapa general',
    question: '¿A?',
    answer: 'B'
  }, {
    id: 'c2',
    topic: 'Java',
    question: '¿C?',
    answer: 'D',
    link: {
      diagram: 'enlazado',
      node: 'n1'
    }
  }];
  const map = (id, title) => ({
    id,
    title,
    nodes: []
  });
  const diagrams = [map('del-tema', 'SP1 · Mapa general: las piezas del sistema'), map('otro', 'SP2 · El MCP'), map(
    'enlazado', 'Un mapa con otro nombre'), map('parecido', 'JavaScript básico'), map('elegido', 'Notas sueltas')];
  const goals = [{
    id: 'sigue',
    topic: 'SP1 · Mapa general'
  }, {
    id: 'suelta',
    topic: null
  }];
  const table = createTable({
    name: 'Acceso a datos',
    topics: ['SP1 · Mapa general', 'Java'],
    diagrams: ['elegido']
  }, 'mesa-1');
  const contents = tableContents(table, {
    cards,
    diagrams,
    goals
  });
  // Primero lo elegido a mano; después, el mapa cuyo título empieza por el tema y el mapa del que
  // nació una tarjeta del tema. «JavaScript» no es del tema «Java».
  assert.deepEqual(contents.diagrams.map(item => item.id), ['elegido', 'del-tema', 'enlazado']);
  assert.deepEqual(contents.goals.map(item => item.id), ['sigue']);
  assert.deepEqual([...contents.related].sort(), ['del-tema', 'enlazado', 'sigue']);
});
