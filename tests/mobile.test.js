import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readFile
} from 'node:fs/promises';
import {
  pinchChange,
  createTouches
} from '../src/core/pinch.js';
import {
  precacheList,
  serviceWorkerSource
} from '../scripts/versioning.mjs';

test('Separar dos dedos acerca alrededor del punto entre ellos; moverlos, desplaza', () => {
  const change = pinchChange([{
    x: 100,
    y: 100
  }, {
    x: 200,
    y: 100
  }], [{
    x: 90,
    y: 110
  }, {
    x: 290,
    y: 110
  }]);
  assert.equal(change.factor, 2);
  assert.deepEqual([change.cx, change.cy, change.dx, change.dy], [190, 110, 40, 10]);
  assert.equal(pinchChange([{
    x: 5,
    y: 5
  }, {
    x: 5,
    y: 5
  }], [{
    x: 5,
    y: 5
  }, {
    x: 9,
    y: 5
  }]).factor, 1);
});

test('Solo cuentan los dedos: el ratón no pellizca y con un dedo no hay cambio', () => {
  const touches = createTouches();
  const finger = (id, x, y, type = 'touch') => ({
    pointerId: id,
    pointerType: type,
    clientX: x,
    clientY: y
  });
  assert.equal(touches.down(finger(9, 0, 0, 'mouse')), 0);
  assert.equal(touches.down(finger(1, 0, 0)), 1);
  assert.equal(touches.move(finger(1, 10, 0)), null);
  assert.equal(touches.down(finger(2, 100, 0)), 2);
  // Los dedos estaban a 90 px (10 y 100); a 180 px, la vista se duplica.
  const change = touches.move(finger(2, 190, 0));
  assert.equal(change.factor, 2);
  assert.equal(touches.up(finger(1, 10, 0)), 1);
  assert.equal(touches.move(finger(2, 220, 0)), null);
  assert.equal(touches.count, 1);
});

test('Sin conexión se guarda cada archivo tal como lo pide la página publicada', () => {
  const files = precacheList(['index.html', 'manifest.webmanifest', 'sw.js', 'src/app.js', 'src/styles/base.css',
    'assets/mark.svg', 'assets/atardecer.webp', 'assets/icon-192.png', 'assets/icon.svg', 'README.md'
  ], 'abc123');
  assert.deepEqual(files, ['./index.html', './manifest.webmanifest', './src/app.js?v=abc123',
    './src/styles/base.css?v=abc123', './assets/mark.svg?v=abc123', './assets/atardecer.webp?v=abc123',
    './assets/icon-192.png'
  ]);
});

test('El service worker de cada versión lleva su versión y su lista, y es JavaScript válido', async () => {
  const template = await readFile(new URL('../scripts/sw-template.js', import.meta.url), 'utf8');
  const source = serviceWorkerSource(template, 'abc123', ['./index.html', './src/app.js?v=abc123']);
  assert.ok(source.includes('const VERSION = "abc123";'));
  assert.ok(source.includes('"./src/app.js?v=abc123"'));
  assert.doesNotThrow(() => new Function(source));
  assert.throws(() => serviceWorkerSource('const nada = 1;', 'x', []), /marcas/);
});

test('El manifiesto describe una app instalable con sus iconos', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  const sizes = manifest.icons.map(icon => `${icon.sizes} ${icon.purpose}`);
  assert.ok(sizes.includes('192x192 any') && sizes.includes('512x512 any') && sizes.includes('512x512 maskable'));
  for (const icon of manifest.icons) await readFile(new URL(`../${icon.src}`, import.meta.url));
});
