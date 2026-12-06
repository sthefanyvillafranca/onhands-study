import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCards,
  normalizeCard
} from '../src/data/content.js';
import {
  sectionsOf,
  assignSection,
  planDay,
  summarize
} from '../src/core/study.js';
import {
  cardsFromText
} from '../src/core/paste.js';
import {
  cardsFromList
} from '../src/core/syllabus.js';
import {
  createWorkspace,
  normalizeWorkspace
} from '../src/core/workspace.js';

const DAY = '2026-12-05';
const card = (id, topic, section) => ({
  id,
  topic,
  question: `¿${id}?`,
  answer: 'Sí.',
  ...(section ? {
    section
  } : {})
});
const cards = [card('a', 'SQL', 'Claves'), card('b', 'SQL', 'Consultas'), card('c', 'SQL', 'Claves'), card('d', 'SQL'),
  card('e', 'Java', 'Claves')
];

test('La sección es un campo opcional de la tarjeta y se guarda limpia', () => {
  assert.ok(validateCards(cards));
  assert.equal(normalizeCard(cards[0]).section, 'Claves');
  assert.equal('section' in normalizeCard(cards[3]), false);
  assert.equal('section' in normalizeCard({
    ...cards[3],
    section: '   '
  }), false);
  assert.ok(!validateCards([{
    ...cards[0],
    section: 7
  }]));
});

test('Las secciones de un tema salen en el orden de sus tarjetas, con su cuenta', () => {
  assert.deepEqual(sectionsOf(cards, 'SQL'), [{
    name: 'Claves',
    count: 2
  }, {
    name: 'Consultas',
    count: 1
  }]);
  assert.deepEqual(sectionsOf(cards, 'Tema sin tarjetas'), []);
});

test('Poner sección a varias tarjetas a la vez no toca las demás; un texto vacío la quita', () => {
  const moved = assignSection(cards, new Set(['a', 'd']), '  Índices ');
  assert.deepEqual(moved.map(item => item.section ?? null), ['Índices', 'Consultas', 'Claves', 'Índices', 'Claves']);
  assert.equal(moved[1], cards[1]);
  assert.ok(validateCards(moved));
  const cleared = assignSection(cards, new Set(['a', 'b']), '   ');
  assert.equal('section' in cleared[0], false);
  assert.equal('section' in cleared[1], false);
  assert.equal(cleared[2].section, 'Claves');
});

test('El repaso de una sección solo trae sus tarjetas, y no las de otro tema con el mismo nombre', () => {
  assert.deepEqual(planDay(cards, {}, DAY, {
    topic: 'SQL',
    section: 'Claves'
  }).queue, ['a', 'c']);
  assert.deepEqual(planDay(cards, {}, DAY, {
    topic: 'SQL'
  }).queue, ['a', 'b', 'c', 'd']);
  const summary = summarize(cards, {}, DAY, 'SQL', 'Consultas');
  assert.equal(summary.total, 1);
  assert.equal(summary.due, 1);
});

test('Al pegar, «## Claves» o «Sección: Claves» abre una sección y un tema nuevo la cierra', () => {
  const {
    cards: pasted,
    problems
  } = cardsFromText([
    '# SQL',
    '¿Sin sección? | Sí',
    '## Claves',
    '¿Qué es una clave primaria? | Identifica cada fila',
    'Sección: Consultas',
    '¿Qué hace un JOIN? | Une filas',
    'Tema: Java',
    '¿Qué es una interfaz? | Un contrato'
  ].join('\n'));
  assert.deepEqual(problems, []);
  assert.deepEqual(pasted.map(item => [item.topic, item.section ?? null]), [
    ['SQL', null],
    ['SQL', 'Claves'],
    ['SQL', 'Consultas'],
    ['Java', null]
  ]);
});

test('Una lista importada puede traer la sección con la clave larga o la corta', () => {
  const list = cardsFromList([{
    tema: 'SQL',
    seccion: 'Claves',
    p: '¿A?',
    r: 'B'
  }, {
    topic: 'SQL',
    section: 'Consultas',
    question: '¿C?',
    answer: 'D'
  }, {
    topic: 'SQL',
    question: '¿E?',
    answer: 'F'
  }], () => 'id');
  assert.deepEqual(list.map(item => item.section ?? null), ['Claves', 'Consultas', null]);
});

test('La sección elegida se guarda con el espacio y se suelta si deja de existir', () => {
  const workspace = createWorkspace();
  workspace.cards = cards.map(item => ({
    ...item
  }));
  workspace.study = {
    topic: 'SQL',
    section: 'Claves',
    table: null
  };
  assert.deepEqual(normalizeWorkspace(workspace).study, workspace.study);
  workspace.study.section = 'Borrada';
  assert.equal(normalizeWorkspace(workspace).study.section, null);
  // Una sección no se arrastra a otro tema ni a «todos los temas».
  workspace.study = {
    topic: null,
    section: 'Claves'
  };
  assert.equal(normalizeWorkspace(workspace).study.section, null);
});

test('El cupo de tarjetas nuevas al día es una preferencia y limita lo que toca hoy', () => {
  const workspace = createWorkspace();
  assert.equal(workspace.preferences.newPerDay, 10);
  workspace.preferences.newPerDay = 20;
  assert.equal(normalizeWorkspace(workspace).preferences.newPerDay, 20);
  // Un espacio anterior al ajuste, o un valor imposible, se queda con el cupo de siempre.
  delete workspace.preferences.newPerDay;
  assert.equal(normalizeWorkspace(workspace).preferences.newPerDay, 10);
  workspace.preferences.newPerDay = 900;
  assert.equal(normalizeWorkspace(workspace).preferences.newPerDay, 10);
  assert.equal(summarize(cards, {}, DAY, null, null, 2).due, 2);
  assert.equal(summarize(cards, {}, DAY, null, null, 2).waitingNew, 3);
  assert.equal(summarize(cards, {}, DAY).due, 5);
});

test('Una mesa se repasa entera: varios temas a la vez, y se recuerda mientras exista', () => {
  assert.deepEqual(planDay(cards, {}, DAY, {
    topic: ['SQL', 'Java']
  }).queue, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(summarize(cards, {}, DAY, ['Java']).total, 1);
  const workspace = createWorkspace();
  workspace.cards = cards.map(item => ({
    ...item
  }));
  workspace.tables = [{
    id: 'mesa-1',
    name: 'Acceso a datos',
    topics: ['SQL'],
    diagrams: [],
    goals: [],
    lists: []
  }];
  workspace.study = {
    topic: null,
    section: null,
    table: 'mesa-1'
  };
  assert.equal(normalizeWorkspace(workspace).study.table, 'mesa-1');
  // Si la mesa ya no existe, o se eligió un tema, la mesa se olvida.
  workspace.tables = [];
  assert.equal(normalizeWorkspace(workspace).study.table, null);
});
