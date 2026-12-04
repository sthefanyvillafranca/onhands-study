import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSession,
  revealCard,
  gradeCard,
  isValidSession
} from '../src/core/study.js';
import {
  zoomAt
} from '../src/core/geometry.js';
import {
  createBus
} from '../src/core/events.js';
import {
  GestureRules,
  pinchActive
} from '../src/motor/rules.js';
import {
  cards,
  validateCards
} from '../src/data/content.js';
const deck = cards.slice(0, 5);
test('Una tarjeta oculta no se puede clasificar', () => {
  const s = createSession(deck);
  assert.equal(gradeCard(s, 'known'), s);
  assert.equal(gradeCard(s, 'review'), s);
});
test('Revelar y acertar retira una sola tarjeta', () => {
  const s = createSession(deck),
    n = gradeCard(revealCard(s), 'known');
  assert.equal(n.queue.length, 4);
  assert.deepEqual(n.known, [deck[0].id]);
  assert.equal(n.revealed, false);
  assert.equal(s.queue.length, 5);
});
test('Repasar devuelve la tarjeta tras otras tres', () => {
  const n = gradeCard(revealCard(createSession(deck)), 'review');
  assert.equal(n.queue[3], deck[0].id);
  assert.equal(n.reviews, 1);
  assert.equal(n.known.length, 0);
});
test('Una tarjeta única de repaso no desaparece', () => {
  const n = gradeCard(revealCard(createSession(deck.slice(0, 1))), 'review');
  assert.deepEqual(n.queue, [deck[0].id]);
  assert.equal(n.revealed, false);
});
test('La ronda termina sin duplicados', () => {
  let s = createSession(deck);
  for (let i = 0; i < deck.length; i++) s = gradeCard(revealCard(s), 'known');
  assert.equal(s.queue.length, 0);
  assert.equal(new Set(s.known).size, deck.length);
  assert.equal(gradeCard(s, 'known'), s);
});
test('El estado persistido rechaza identificadores desconocidos y duplicados', () => {
  const s = createSession(deck);
  assert.equal(isValidSession(s, deck), true);
  assert.equal(isValidSession({
    ...s,
    queue: ['unknown', ...s.queue.slice(1)]
  }, deck), false);
  assert.equal(isValidSession({
    ...s,
    known: [s.queue[0]]
  }, deck), false);
});
test('El zoom conserva el punto del mundo bajo el cursor', () => {
  const v = {
      x: 30,
      y: 10,
      scale: .8
    },
    x = 250,
    y = 180,
    w = {
      x: (x - v.x) / v.scale,
      y: (y - v.y) / v.scale
    },
    n = zoomAt(v, 1.4, x, y);
  assert.ok(Math.abs((x - n.x) / n.scale - w.x) < 1e-9);
  assert.ok(Math.abs((y - n.y) / n.scale - w.y) < 1e-9);
});
test('El zoom está limitado', () => {
  assert.equal(zoomAt({
    x: 0,
    y: 0,
    scale: 1
  }, 100, 0, 0, .3, 3).scale, 3);
  assert.equal(zoomAt({
    x: 0,
    y: 0,
    scale: 1
  }, .001, 0, 0, .3, 3).scale, .3);
});
test('La histéresis evita alternar el pinch entre umbrales', () => {
  assert.equal(pinchActive(.32, false), false);
  assert.equal(pinchActive(.32, true), true);
  assert.equal(pinchActive(.4, true), false);
  assert.equal(pinchActive(.1, true, true), false);
});
test('La pérdida de mano libera el arrastre y limpia el estado', () => {
  const bus = createBus();
  let ended = 0;
  bus.on('pinch-end', () => ended++);
  const r = new GestureRules(bus, () => ({
    width: 100,
    height: 100
  }));
  r.mode = 'pan';
  r.pinch.Left = true;
  r.process([], [], 100);
  assert.equal(ended, 1);
  assert.deepEqual(r.pinch, {});
  assert.equal(r.mode, null);
});
test('Los suscriptores se pueden retirar al cambiar de herramienta', () => {
  const bus = createBus();
  let count = 0;
  const off = bus.on('palm', () => count++);
  bus.emit('palm');
  off();
  bus.emit('palm');
  assert.equal(count, 1);
});
test('La importación exige tarjetas completas e identificadores únicos', () => {
  assert.equal(validateCards(cards), true);
  assert.equal(validateCards([cards[0], cards[0]]), false);
  assert.equal(validateCards([{
    ...cards[0],
    answer: ' '
  }]), false);
  assert.equal(validateCards([null]), false);
});
