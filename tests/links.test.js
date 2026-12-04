import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validLink,
  linkCounts,
  topicForDiagram,
  cardFromNode,
  topicProgress
} from '../src/core/links.js';
import {
  validateCards,
  normalizeCard
} from '../src/data/content.js';
import {
  schedule
} from '../src/core/study.js';
import {
  createGoal,
  updateGoal,
  validGoals,
  normalizeGoal
} from '../src/core/goals.js';
import {
  createWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';

const card = (id, topic, link) => ({
  id,
  topic,
  question: `¿${id}?`,
  answer: id,
  ...(link ? {
    link
  } : {})
});
const diagram = {
  id: 'custom-m1',
  title: 'M1 · Regresión lineal desde cero',
  nodes: []
};
const node = {
  id: 'n-2-j',
  title: 'J(w, b)',
  subtitle: 'coste (error cuadrático)',
  detail: '(1/2m) Σ (ŷ − y)² · mide lo mal que va'
};

test('Un enlace a una idea necesita mapa e idea con identificadores válidos', () => {
  assert.equal(validLink({
    diagram: 'custom-m1',
    node: 'n-2-j'
  }), true);
  assert.equal(validLink({
    diagram: 'custom-m1'
  }), false);
  assert.equal(validLink({
    diagram: 'a b',
    node: 'x'
  }), false);
  assert.equal(validLink('custom-m1'), false);
  assert.equal(validateCards([card('a', 'ML', {
    diagram: 'custom-m1',
    node: 'n-2-j'
  })]), true);
  assert.equal(validateCards([card('a', 'ML', {
    diagram: '',
    node: 'n'
  })]), false);
  assert.deepEqual(normalizeCard(card('a', 'ML', {
    diagram: 'custom-m1',
    node: 'n-2-j',
    extra: 1
  })).link, {
    diagram: 'custom-m1',
    node: 'n-2-j'
  });
});

test('Se cuentan las tarjetas que salen de cada idea de un mapa', () => {
  const cards = [card('a', 'ML', {
    diagram: 'custom-m1',
    node: 'x'
  }), card('b', 'ML', {
    diagram: 'custom-m1',
    node: 'x'
  }), card('c', 'ML', {
    diagram: 'custom-m2',
    node: 'x'
  }), card('d', 'ML')];
  assert.deepEqual([...linkCounts(cards, 'custom-m1')], [
    ['x', 2]
  ]);
  assert.equal(linkCounts(cards, 'otro').size, 0);
});

test('El tema de una tarjeta nueva es el que encaja con el título del mapa', () => {
  const cards = [card('a', 'M1 · Regresión lineal'), card('b', 'M1'), card('c', 'Glosario')];
  assert.equal(topicForDiagram(diagram, cards), 'M1 · Regresión lineal');
  assert.equal(topicForDiagram(diagram, [card('c', 'Glosario')]), 'M1 · Regresión lineal desde cero');
  assert.equal(topicForDiagram({
    title: 'm0 · fundamentos: aprender de datos'
  }, [card('a', 'M0 · Fundamentos')]), 'M0 · Fundamentos');
});

test('Una idea se convierte en el borrador de una tarjeta enlazada a ella', () => {
  const draft = cardFromNode(diagram, node, [card('a', 'M1 · Regresión lineal')]);
  assert.deepEqual(draft, {
    topic: 'M1 · Regresión lineal',
    question: '¿Qué es «J(w, b)» y para qué sirve?',
    answer: 'coste (error cuadrático)\n(1/2m) Σ (ŷ − y)² · mide lo mal que va',
    link: {
      diagram: 'custom-m1',
      node: 'n-2-j'
    }
  });
  assert.equal(cardFromNode(diagram, {
    ...node,
    subtitle: '',
    detail: ''
  }, []).answer, '');
});

test('El avance de un tema cuenta vistas y consolidadas', () => {
  const cards = [card('a', 'SQL'), card('b', 'SQL'), card('c', 'SQL'), card('d', 'Java')];
  const progress = {
    a: {
      ...schedule(undefined, 'known', '2026-12-01'),
      interval: 30
    },
    b: schedule(undefined, 'known', '2026-12-01')
  };
  assert.deepEqual(topicProgress(cards, progress, 'SQL'), {
    total: 3,
    fresh: 1,
    learning: 1,
    learned: 1,
    seen: 2,
    share: 33
  });
  assert.equal(topicProgress(cards, progress, 'Redes'), null);
});

test('Una postal puede seguir un tema; las antiguas no siguen ninguno', () => {
  const goal = createGoal({
    title: 'Aprobar SQL',
    topic: '  SQL  '
  }, 'g1', '2026-12-04');
  assert.equal(goal.topic, 'SQL');
  assert.equal(validGoals([goal]), true);
  assert.equal(updateGoal(goal, {
    title: 'Aprobar SQL',
    topic: ''
  }).topic, null);
  const {
    topic,
    ...older
  } = goal;
  assert.equal(validGoals([older]), true);
  assert.equal(normalizeGoal(older).topic, null);
  assert.equal(validGoals([{
    ...goal,
    topic: 42
  }]), false);
  const workspace = createWorkspace();
  workspace.goals = [goal];
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(createBackup(workspace)))).goals, [goal]);
});
