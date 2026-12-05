import test from 'node:test';
import assert from 'node:assert/strict';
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
  assert.equal(validateCards([]), false);
  assert.equal(validateCards([], {
    min: 0
  }), true);
});

// Una mano de 21 puntos. Abierta: las puntas quedan lejos de la muñeca; cerrada, más cerca que
// los nudillos. El pulgar va apartado para que no se lea como pinch.
function hand(x, open = true) {
  const points = Array.from({
    length: 21
  }, () => ({
    x,
    y: .6,
    z: 0
  }));
  points[0] = {
    x,
    y: .9,
    z: 0
  };
  points[4] = {
    x: x - .25,
    y: .7,
    z: 0
  };
  for (const [tip, pip] of [
      [8, 6],
      [12, 10],
      [16, 14],
      [20, 18]
    ]) {
    points[pip] = {
      x,
      y: .6,
      z: 0
    };
    points[tip] = {
      x,
      y: open ? .3 : .75,
      z: 0
    };
  }
  return points;
}

function watch(events = ['palm', 'fist', 'swipe']) {
  const bus = createBus();
  const seen = [];
  let last = null;
  events.forEach(name => bus.on(name, () => seen.push(name)));
  bus.on('hands', detail => {
    last = detail;
  });
  const rules = new GestureRules(bus, () => ({
    width: 1000,
    height: 800
  }));
  // Sostiene una postura quieta durante un rato, a 25 fotogramas por segundo.
  const hold = (from, ms, points) => {
    for (let time = from; time <= from + ms; time += 40) rules.process(points, [], time);
    return from + ms;
  };
  return {
    rules,
    seen,
    hold,
    last: () => last
  };
}

test('La palma sostenida revela una vez y avisa de cuánto falta', () => {
  const {
    rules,
    seen,
    hold,
    last
  } = watch();
  rules.process([hand(.5)], [], 0);
  rules.process([hand(.5)], [], 250);
  assert.equal(last().hold.name, 'palm');
  assert.equal(last().hold.progress, .5);
  hold(290, 600, [hand(.5)]);
  assert.deepEqual(seen, ['palm']);
  assert.equal(last().hold, null);
});

test('Tras deslizar, la palma abierta no revela la siguiente tarjeta hasta que la mano cambia', () => {
  const {
    rules,
    seen,
    hold,
    last
  } = watch();
  // La mirada del espejo: moverse hacia x menores en la imagen es deslizar a la derecha.
  rules.process([hand(.7)], [], 0);
  rules.process([hand(.55)], [], 100);
  rules.process([hand(.4)], [], 200);
  assert.deepEqual(seen, ['swipe']);
  // La mano se queda abierta y quieta dos segundos: no pasa nada.
  let time = hold(240, 2000, [hand(.4)]);
  assert.deepEqual(seen, ['swipe']);
  assert.equal(last().label, 'Baja o cierra la mano para seguir');
  // Un solo fotograma sin palma no la suelta.
  rules.process([hand(.4, false)], [], time + 40);
  time = hold(time + 80, 1000, [hand(.4)]);
  assert.deepEqual(seen, ['swipe']);
  // Cerrarla un momento (menos de lo que cuenta como puño) y volver a abrirla sí.
  time = hold(time + 40, 280, [hand(.4, false)]);
  hold(time + 40, 700, [hand(.4)]);
  assert.deepEqual(seen, ['swipe', 'palm']);
});

test('Sacar la mano de cuadro también deja lista la palma', () => {
  const {
    rules,
    seen,
    hold
  } = watch();
  rules.process([hand(.7)], [], 0);
  rules.process([hand(.55)], [], 100);
  rules.process([hand(.4)], [], 200);
  rules.process([], [], 900);
  hold(1500, 700, [hand(.5)]);
  assert.deepEqual(seen, ['swipe', 'palm']);
});
