import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cardState,
  layoutKnowledge,
  topicFigures
} from '../src/core/knowledge.js';
import {
  schedule
} from '../src/core/study.js';

const DAY = '2026-12-04';
const deck = (spec) => Object.entries(spec).flatMap(([topic, count]) => Array.from({
  length: count
}, (_, index) => ({
  id: `${topic}-${index}`,
  topic,
  question: `¿${index}?`,
  answer: 'r'
})));

test('Cada tarjeta brilla según lo consolidada que está y avisa si toca hoy', () => {
  const card = {
    id: 'a'
  };
  assert.deepEqual(cardState(card, {}, DAY), {
    status: 'new',
    due: false,
    light: 0,
    days: null
  });
  const learning = cardState(card, {
    a: schedule(undefined, 'known', DAY)
  }, DAY);
  assert.equal(learning.status, 'learning');
  assert.equal(learning.due, false);
  assert.equal(learning.days, 1);
  assert.ok(learning.light > 0 && learning.light < 1);
  const due = cardState(card, {
    a: {
      ...schedule(undefined, 'known', '2026-11-01'),
      due: '2026-11-30'
    }
  }, DAY);
  assert.equal(due.due, true);
  assert.equal(due.days, 0);
  const learned = cardState(card, {
    a: {
      ...schedule(undefined, 'known', DAY),
      interval: 40,
      due: '2027-01-10'
    }
  }, DAY);
  assert.equal(learned.status, 'learned');
  assert.equal(learned.light, 1);
});

test('Los temas forman constelaciones separadas y cada tarjeta queda en la suya', () => {
  const cards = deck({
    SQL: 21,
    Java: 6,
    Redes: 1,
    Glosario: 35
  });
  const sky = layoutKnowledge(cards);
  assert.equal(sky.topics.length, 4);
  for (let i = 0; i < sky.topics.length; i++) {
    for (let j = i + 1; j < sky.topics.length; j++) {
      const a = sky.topics[i],
        b = sky.topics[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius, `${a.name} y ${b.name} se solapan`);
    }
  }
  for (const card of cards) {
    const point = sky.positions.get(card.id),
      topic = sky.topics.find(item => item.name === card.topic);
    assert.ok(Math.hypot(point.x - topic.x, point.y - topic.y) <= topic.radius, `${card.id} fuera de su tema`);
    assert.ok(point.x > 0 && point.x < sky.width && point.y > 0 && point.y < sky.height);
  }
  assert.deepEqual(sky.topics.map(topic => topic.name), ['SQL', 'Java', 'Redes', 'Glosario']);
  assert.deepEqual([...layoutKnowledge(cards).positions], [...sky.positions]);
});

test('Un cielo sin tarjetas está vacío', () => {
  assert.deepEqual(layoutKnowledge([]), {
    width: 0,
    height: 0,
    positions: new Map(),
    topics: []
  });
});

test('La figura de cada constelación une todas sus estrellas sin saltar entre temas', () => {
  const cards = deck({
    SQL: 8,
    Java: 5,
    Redes: 1
  });
  const sky = layoutKnowledge(cards);
  const figures = topicFigures(cards, sky.positions);
  const topicOf = id => cards.find(card => card.id === id).topic;
  assert.equal(figures.length, (8 - 1) + (5 - 1));
  assert.ok(figures.every(link => topicOf(link.a) === topicOf(link.b)));
  // Todas las estrellas de un tema quedan conectadas.
  for (const [topic, count] of [
      ['SQL', 8],
      ['Java', 5]
    ]) {
    const reached = new Set([`${topic}-0`]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const link of figures) {
        if (reached.has(link.a) !== reached.has(link.b)) {
          reached.add(link.a);
          reached.add(link.b);
          grew = true;
        }
      }
    }
    assert.equal(reached.size, count);
  }
});
