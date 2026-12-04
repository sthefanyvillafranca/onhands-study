import test from 'node:test';
import assert from 'node:assert/strict';
import {
  goalLinks,
  neighborsOf,
  layoutStars,
  starInDirection
} from '../src/core/constellation.js';
import {
  createGoal,
  updateGoal,
  validGoals,
  normalizeGoal,
  removeGoal
} from '../src/core/goals.js';

const DAY = '2026-12-04';
const goal = (id, fields = {}) => createGoal({
  title: `Meta ${id}`,
  ...fields
}, id, DAY);

test('Las postales se unen por tema, fecha cercana, lugar y a mano', () => {
  const goals = [
    goal('a', {
      topic: 'SQL',
      due: '2027-01-20',
      area: 'Universidad'
    }),
    goal('b', {
      topic: 'SQL',
      due: '2027-02-10',
      area: ' universidad '
    }),
    goal('c', {
      due: '2027-06-01',
      links: ['a']
    }),
    goal('d')
  ];
  assert.deepEqual(goalLinks(goals), [{
    a: 'a',
    b: 'b',
    kinds: ['tema', 'fecha', 'lugar']
  }, {
    a: 'a',
    b: 'c',
    kinds: ['mano']
  }]);
  assert.deepEqual(goalLinks(goals, {
    window: 10
  })[0].kinds, ['tema', 'lugar']);
  assert.deepEqual(neighborsOf(goalLinks(goals), 'a').map(item => item.id), ['b', 'c']);
  assert.deepEqual(neighborsOf(goalLinks(goals), 'd'), []);
});

test('Las postales sin tema ni lugar no se unen por estar vacías', () => {
  assert.deepEqual(goalLinks([goal('a'), goal('b')]), []);
});

test('El cielo es siempre el mismo para las mismas postales', () => {
  const goals = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) => goal(id, {
    topic: index < 3 ? 'SQL' : 'Java'
  }));
  const links = goalLinks(goals);
  const first = layoutStars(goals, links);
  const second = layoutStars(goals, links);
  assert.deepEqual([...first.positions], [...second.positions]);
});

test('Las estrellas unidas quedan más cerca que las sueltas y todas dentro del lienzo', () => {
  const goals = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, index) => goal(id, {
    topic: index < 4 ? 'SQL' : 'Java'
  }));
  const links = goalLinks(goals);
  const {
    positions,
    width,
    height
  } = layoutStars(goals, links);
  const distance = (a, b) => Math.hypot(positions.get(a).x - positions.get(b).x, positions.get(a).y - positions.get(b).y);
  const linked = links.map(link => distance(link.a, link.b));
  const loose = [];
  for (const a of ['a', 'b', 'c', 'd'])
    for (const b of ['e', 'f', 'g', 'h']) loose.push(distance(a, b));
  const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
  assert.ok(mean(linked) < mean(loose) * .75, `${mean(linked)} frente a ${mean(loose)}`);
  for (const point of positions.values()) {
    assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
    assert.ok(point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height);
  }
  const keys = new Set([...positions.values()].map(point => `${point.x},${point.y}`));
  assert.equal(keys.size, goals.length);
});

test('Un cielo vacío o de una estrella también se dibuja', () => {
  assert.equal(layoutStars([], []).positions.size, 0);
  const single = layoutStars([goal('a')], []);
  const point = single.positions.get('a');
  assert.ok(point.x > 0 && point.x < single.width && point.y > 0 && point.y < single.height);
});

test('Viajar en una dirección elige la estrella que cae hacia allí, mejor si está unida', () => {
  const positions = new Map([
    ['centro', {
      x: 500,
      y: 300
    }],
    ['derecha-cerca', {
      x: 640,
      y: 310
    }],
    ['derecha-unida', {
      x: 760,
      y: 260
    }],
    ['izquierda', {
      x: 300,
      y: 300
    }],
    ['arriba', {
      x: 510,
      y: 120
    }]
  ]);
  const links = [{
    a: 'centro',
    b: 'derecha-unida',
    kinds: ['tema']
  }];
  assert.equal(starInDirection(positions, links, 'centro', 'right'), 'derecha-unida');
  assert.equal(starInDirection(positions, [], 'centro', 'right'), 'derecha-cerca');
  assert.equal(starInDirection(positions, links, 'centro', 'left'), 'izquierda');
  assert.equal(starInDirection(positions, links, 'centro', 'up'), 'arriba');
  assert.equal(starInDirection(positions, links, 'izquierda', 'left'), null);
  assert.equal(starInDirection(positions, links, 'nadie', 'right'), null);
  assert.equal(starInDirection(positions, links, 'centro', 'diagonal'), null);
});

test('Unir postales a mano: sin repetir, sin unirse a sí misma y desatándolas al romper una', () => {
  const a = goal('a', {
    links: ['b', 'b', 'a', 'c', '']
  });
  assert.deepEqual(a.links, ['b', 'c']);
  assert.deepEqual(updateGoal(a, {
    title: 'Otra'
  }).links, ['b', 'c']);
  assert.deepEqual(updateGoal(a, {
    title: 'Otra',
    links: []
  }).links, []);
  const goals = [a, goal('b', {
    links: ['a']
  }), goal('c')];
  assert.equal(validGoals(goals), true);
  assert.equal(validGoals([{
    ...a,
    links: ['a']
  }]), false);
  assert.equal(validGoals([{
    ...a,
    links: ['b', 'b']
  }]), false);
  const {
    links,
    ...older
  } = a;
  assert.equal(validGoals([older]), true);
  assert.deepEqual(normalizeGoal(older).links, []);
  const after = removeGoal(goals, 'a');
  assert.deepEqual(after.map(item => item.id), ['b', 'c']);
  assert.deepEqual(after[0].links, []);
});

test('Las estrellas quedan lo bastante separadas para que sus nombres no se pisen', () => {
  const goals = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(id => goal(id, {
    topic: 'SQL'
  }));
  const {
    positions
  } = layoutStars(goals, goalLinks(goals));
  const points = [...positions.values()];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const spread = Math.hypot((points[i].x - points[j].x) / 170, (points[i].y - points[j].y) / 64);
      assert.ok(spread > .9, `estrellas ${i} y ${j} demasiado juntas`);
    }
  }
});
