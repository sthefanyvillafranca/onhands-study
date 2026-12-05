import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDiagram,
  validDiagramCollection,
  diagramTemplate,
  MAX_IMAGE_BYTES
} from '../src/core/diagrams.js';
import {
  fitView
} from '../src/core/geometry.js';
import {
  escapeHTML
} from '../src/ui.js';
import {
  diagrams
} from '../src/data/content.js';

const graph = () => ({
  ...diagramTemplate(),
  id: 'custom-example'
});
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=';
const picture = () => ({
  id: 'custom-image',
  title: 'Mi imagen',
  type: 'image',
  image: pixel,
  width: 1,
  height: 1
});

test('Los mapas de ejemplo y la plantilla se pueden exportar e importar', () => {
  for (const map of [...diagrams, diagramTemplate()]) {
    const imported = normalizeDiagram(JSON.parse(JSON.stringify(map)));
    assert.equal(imported.nodes.length, map.nodes.length);
    assert.deepEqual(imported.edges, map.edges);
  }
});
test('La importación conserva los datos del mapa y descarta campos ajenos', () => {
  const clean = normalizeDiagram({
    ...graph(),
    title: '  Biología  ',
    extra: 'descartar'
  });
  assert.equal(clean.title, 'Biología');
  assert.equal('extra' in clean, false);
  assert.deepEqual(clean.nodes, graph().nodes);
});
test('Las conexiones rotas y los nodos duplicados se rechazan antes del renderizado', () => {
  assert.throws(() => normalizeDiagram({
    ...graph(),
    edges: [
      ['idea', 'missing']
    ]
  }));
  assert.throws(() => normalizeDiagram({
    ...graph(),
    edges: [
      ['idea', 'idea']
    ]
  }));
  const map = graph();
  map.nodes.push({
    ...map.nodes[0]
  });
  assert.throws(() => normalizeDiagram(map));
});
test('El mapa rechaza dimensiones no finitas y nodos fuera del lienzo', () => {
  for (const width of [0, Infinity, NaN, 13000]) assert.throws(() => normalizeDiagram({
    ...graph(),
    width
  }));
  for (const x of [-10, 10000, Infinity]) {
    const map = graph();
    map.nodes[0].x = x;
    assert.throws(() => normalizeDiagram(map));
  }
  assert.throws(() => normalizeDiagram({
    ...graph(),
    width: 12000,
    height: 12000
  }));
});
test('Los identificadores y atributos de presentación no permiten inyectar marcado', () => {
  const map = graph();
  map.nodes[0].id = 'bad" onclick="x';
  assert.throws(() => normalizeDiagram(map));
  const other = graph();
  other.nodes[0].color = 'blue" onclick="x';
  other.nodes[0].icon = '<script>';
  const safe = normalizeDiagram(other);
  assert.equal(safe.nodes[0].color, 'mint');
  assert.equal(safe.nodes[0].icon, 'nodes');
  assert.equal(escapeHTML('<img src=x onerror="x">'), '&lt;img src=x onerror=&quot;x&quot;&gt;');
});
test('Las imágenes admiten datos locales raster y rechazan URL externas o SVG', () => {
  assert.equal(normalizeDiagram(picture()).image, pixel);
  for (const image of ['https://example.com/image.png', 'javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/png;base64,aaa'
    ]) {
    assert.throws(() => normalizeDiagram({
      ...picture(),
      image
    }));
  }
});
test('Una imagen que excede el límite no se guarda dentro de un mapa JSON', () => {
  const oversized = 'data:image/png;base64,' + Buffer.alloc(MAX_IMAGE_BYTES + 1).toString('base64');
  assert.throws(() => normalizeDiagram({
    ...picture(),
    image: oversized
  }));
});
test('La colección personal admite vacíos, limita cantidad y rechaza colisiones', () => {
  assert.equal(validDiagramCollection([]), true);
  assert.equal(validDiagramCollection([graph(), picture()]), true);
  assert.equal(validDiagramCollection([graph(), graph()]), false);
  assert.equal(validDiagramCollection([diagramTemplate()]), false);
  assert.equal(validDiagramCollection(Array.from({
    length: 21
  }, (_, i) => ({
    ...graph(),
    id: 'custom-' + i
  }))), false);
  assert.equal(validDiagramCollection([null]), false);
});
test('Una imagen grande cabe completa al centrarla en una pantalla pequeña', () => {
  const view = fitView(300, 400, 12000, 1000, 30);
  assert.ok(12000 * view.scale <= 240);
  assert.ok(1000 * view.scale <= 340);
  assert.ok(view.x >= 30 && view.y >= 30);
});

test('Al acercarse, una idea crece solo hasta donde empieza la que tiene debajo', async () => {
  const {
    detailHeights,
    DETAIL_HEIGHT
  } = await import('../src/core/diagrams.js');
  const node = (id, x, y, h = 120) => ({
    id,
    x,
    y,
    w: 240,
    h
  });
  const heights = detailHeights([node('arriba', 0, 0), node('debajo', 100, 180), node('lejos', 0, 600), node('al-lado',
    400, 20), node('alta', 800, 0, 300)]);
  // «debajo» empieza en 180: «arriba» puede llegar hasta 164 (180 menos el aire entre ambas).
  assert.deepEqual(heights.get('arriba'), {
    min: 164,
    max: 164
  });
  // Con sitio de sobra crece hasta la altura de detalle y tiene como tope la siguiente idea.
  assert.deepEqual(heights.get('debajo'), {
    min: DETAIL_HEIGHT,
    max: 404
  });
  // Sin nada debajo no tiene tope; una idea a un lado no cuenta.
  assert.deepEqual(heights.get('lejos'), {
    min: DETAIL_HEIGHT,
    max: null
  });
  assert.equal(heights.get('al-lado').max, null);
  // Una idea más alta que el detalle no encoge.
  assert.equal(heights.get('alta').min, 300);
  // Dos ideas que ya se pisaban en el mapa no encogen por debajo de su tamaño.
  assert.equal(detailHeights([node('a', 0, 0), node('b', 0, 50)]).get('a').max, 120);
});
