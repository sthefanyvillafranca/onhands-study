import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_NODES,
  NODE_SIZE,
  blankDiagram,
  copyDiagram,
  addNode,
  moveNode,
  updateNode,
  removeNode,
  toggleEdge,
  connectionsOf,
  renameDiagram,
  frame,
  edgeView,
  setEdge
} from '../src/core/diagram-edit.js';
import {
  createHistory
} from '../src/core/history.js';
import {
  normalizeDiagram,
  validDiagramCollection
} from '../src/core/diagrams.js';
import {
  diagrams
} from '../src/data/content.js';

const base = () => blankDiagram('Sistemas operativos', 'abc', 'n1');

test('Un mapa nuevo es válido y guardable desde el primer momento', () => {
  const map = base();
  assert.equal(map.id, 'custom-abc');
  assert.equal(map.nodes.length, 1);
  assert.deepEqual(normalizeDiagram(map), map);
  assert.equal(validDiagramCollection([map]), true);
});

test('Copiar un ejemplo crea un mapa propio sin tocar el original', () => {
  const original = diagrams[0];
  const copy = copyDiagram(original, 'xyz');
  copy.nodes[0].title = 'Cambiado';
  copy.edges.pop();
  assert.equal(copy.id, 'custom-xyz');
  assert.ok(copy.title.endsWith('(copia)'));
  assert.notEqual(original.nodes[0].title, 'Cambiado');
  assert.equal(validDiagramCollection([copy]), true);
});

test('Añadir, mover y editar ideas no modifica el mapa anterior', () => {
  const map = base();
  const added = addNode(map, {
    x: 603,
    y: 207
  }, 'n2');
  assert.equal(map.nodes.length, 1);
  assert.deepEqual([added.nodes[1].x, added.nodes[1].y], [480, 140]);
  const moved = moveNode(added, 'n2', 333, 78);
  assert.deepEqual([moved.nodes[1].x, moved.nodes[1].y], [330, 80]);
  assert.equal(added.nodes[1].x, 480);
  const edited = updateNode(moved, 'n2', {
    title: 'Procesos',
    detail: 'Un programa en ejecución.',
    color: 'peach',
    icon: 'leaf'
  });
  assert.equal(edited.nodes[1].title, 'Procesos');
  assert.equal(edited.nodes[1].color, 'peach');
  assert.equal(moved.nodes[1].title, 'Nueva idea');
  assert.throws(() => addNode(added, {
    x: 0,
    y: 0
  }, 'n2'));
});

test('Los valores no admitidos se ignoran al editar una idea', () => {
  const edited = updateNode(base(), 'n1', {
    title: '   ',
    color: 'rojo',
    icon: 'bomba',
    subtitle: 'x'.repeat(500)
  });
  assert.equal(edited.nodes[0].title, 'Primera idea');
  assert.equal(edited.nodes[0].color, 'mint');
  assert.equal(edited.nodes[0].icon, 'spark');
  assert.equal(edited.nodes[0].subtitle.length, 240);
});

test('Conectar dos ideas dos veces las desconecta, en cualquier sentido', () => {
  const map = addNode(base(), {
    x: 600,
    y: 200
  }, 'n2');
  const linked = toggleEdge(map, 'n1', 'n2');
  assert.deepEqual(linked.edges, [
    ['n1', 'n2', {
      arrow: 'end'
    }]
  ]);
  assert.deepEqual(connectionsOf(linked, 'n2').map(node => node.id), ['n1']);
  assert.deepEqual(toggleEdge(linked, 'n2', 'n1').edges, []);
  assert.equal(toggleEdge(map, 'n1', 'n1'), map);
  assert.equal(toggleEdge(map, 'n1', 'fantasma'), map);
});

test('Eliminar una idea se lleva sus conexiones, y siempre queda al menos una', () => {
  let map = addNode(addNode(base(), {
    x: 600,
    y: 200
  }, 'n2'), {
    x: 900,
    y: 200
  }, 'n3');
  map = toggleEdge(toggleEdge(map, 'n1', 'n2'), 'n2', 'n3');
  const next = removeNode(map, 'n2');
  assert.deepEqual(next.nodes.map(node => node.id), ['n1', 'n3']);
  assert.deepEqual(next.edges, []);
  assert.throws(() => removeNode(base(), 'n1'));
});

test('El lienzo se ajusta al contenido y avisa de cuánto se desplazó', () => {
  const map = moveNode(addNode(base(), {
    x: 600,
    y: 200
  }, 'n2'), 'n1', -300, -120);
  const {
    diagram,
    dx,
    dy
  } = frame(map);
  assert.deepEqual([dx, dy], [380, 200]);
  assert.deepEqual([diagram.nodes[0].x, diagram.nodes[0].y], [80, 80]);
  assert.equal(diagram.width, diagram.nodes[1].x + NODE_SIZE.w + 80);
  assert.deepEqual(normalizeDiagram(diagram), diagram);
  assert.throws(() => normalizeDiagram(map));
  const again = frame(diagram);
  assert.deepEqual([again.dx, again.dy], [0, 0]);
});

test('Un mapa admite un número limitado de ideas', () => {
  let map = base();
  for (let i = 2; i <= MAX_NODES; i++) map = addNode(map, {
    x: i * 20,
    y: 100
  }, `n${i}`);
  assert.throws(() => addNode(map, {
    x: 0,
    y: 0
  }, 'extra'));
});

test('Renombrar el mapa conserva el nombre si el nuevo está vacío', () => {
  const map = renameDiagram(base(), {
    title: '  ',
    subtitle: 'Apuntes del tema 3'
  });
  assert.equal(map.title, 'Sistemas operativos');
  assert.equal(map.subtitle, 'Apuntes del tema 3');
  assert.equal(renameDiagram(map, {
    title: 'Redes'
  }).title, 'Redes');
});

test('Una conexión nueva apunta de la idea elegida a la otra', () => {
  const map = toggleEdge(addNode(base(), {
    x: 600,
    y: 200
  }, 'n2'), 'n1', 'n2');
  assert.deepEqual(edgeView(map, 'n1', 'n2'), {
    label: '',
    direction: 'to'
  });
  assert.deepEqual(edgeView(map, 'n2', 'n1'), {
    label: '',
    direction: 'from'
  });
  assert.equal(edgeView(map, 'n1', 'otra'), null);
});

test('Una conexión cambia de sentido y de texto sin duplicarse', () => {
  let map = toggleEdge(addNode(base(), {
    x: 600,
    y: 200
  }, 'n2'), 'n1', 'n2');
  map = setEdge(map, 'n1', 'n2', {
    label: 'comparar con y'
  });
  assert.deepEqual(map.edges, [
    ['n1', 'n2', {
      label: 'comparar con y',
      arrow: 'end'
    }]
  ]);
  map = setEdge(map, 'n1', 'n2', {
    direction: 'from'
  });
  assert.deepEqual(map.edges, [
    ['n2', 'n1', {
      label: 'comparar con y',
      arrow: 'end'
    }]
  ]);
  assert.deepEqual(setEdge(map, 'n2', 'n1', {
    direction: 'both',
    label: ''
  }).edges, [
    ['n2', 'n1', {
      arrow: 'both'
    }]
  ]);
  assert.deepEqual(setEdge(map, 'n1', 'n2', {
    direction: 'none',
    label: ''
  }).edges, [
    ['n1', 'n2']
  ]);
  assert.equal(setEdge(map, 'n1', 'n2', {
    direction: 'diagonal'
  }), map);
  assert.equal(setEdge(map, 'n1', 'nadie', {
    label: 'x'
  }), map);
  // Lo editado se puede guardar y vuelve a cargarse limpio.
  const typed = setEdge(map, 'n1', 'n2', {
    label: 'nuevos w, b '
  });
  assert.equal(validDiagramCollection([typed]), true);
  assert.equal(normalizeDiagram(typed).edges[0][2].label, 'nuevos w, b');
});

test('Las conexiones guardadas validan su texto y sus flechas', () => {
  const map = addNode(base(), {
    x: 600,
    y: 200
  }, 'n2');
  const withEdge = edge => ({
    ...map,
    edges: [edge]
  });
  assert.deepEqual(normalizeDiagram(withEdge(['n1', 'n2', {
    label: '  sí  ',
    arrow: 'both'
  }])).edges, [
    ['n1', 'n2', {
      label: 'sí',
      arrow: 'both'
    }]
  ]);
  assert.deepEqual(normalizeDiagram(withEdge(['n1', 'n2', {}])).edges, [
    ['n1', 'n2']
  ]);
  assert.throws(() => normalizeDiagram(withEdge(['n1', 'n2', {
    arrow: 'izquierda'
  }])));
  assert.throws(() => normalizeDiagram(withEdge(['n1', 'n2', {
    label: 'x'.repeat(81)
  }])));
  assert.throws(() => normalizeDiagram(withEdge(['n1', 'n2', 'texto'])));
  assert.throws(() => normalizeDiagram(withEdge(['n1', 'n2', {}, 'extra'])));
});

test('Quitar una idea también quita sus conexiones con texto', () => {
  let map = addNode(addNode(base(), {
    x: 600,
    y: 200
  }, 'n2'), {
    x: 900,
    y: 200
  }, 'n3');
  map = setEdge(toggleEdge(map, 'n1', 'n2'), 'n1', 'n2', {
    label: 'x'
  });
  map = toggleEdge(map, 'n2', 'n3');
  assert.deepEqual(removeNode(map, 'n2').edges, []);
  assert.deepEqual(connectionsOf(map, 'n2').map(node => node.id), ['n1', 'n3']);
});

test('Deshacer y rehacer recorren los cambios y agrupan lo escrito seguido', () => {
  let clock = 0;
  const history = createHistory({
    window: 1000,
    now: () => clock
  });
  history.record('a');
  history.record('b', 'texto:n1');
  clock = 300;
  history.record('b+', 'texto:n1');
  clock = 2000;
  history.record('c', 'texto:n1');
  assert.equal(history.undo('d'), 'c');
  assert.equal(history.undo('c'), 'b');
  assert.equal(history.canRedo(), true);
  assert.equal(history.redo('b'), 'c');
  assert.equal(history.undo('c'), 'b');
  assert.equal(history.undo('b'), 'a');
  assert.equal(history.undo('a'), null);
  assert.equal(history.canUndo(), false);
  history.record('nuevo');
  assert.equal(history.canRedo(), false);
});

test('El historial tiene un límite y se puede vaciar', () => {
  const history = createHistory({
    limit: 3
  });
  for (const state of ['a', 'b', 'c', 'd']) history.record(state);
  assert.equal(history.undo('e'), 'd');
  assert.equal(history.undo('d'), 'c');
  assert.equal(history.undo('c'), 'b');
  assert.equal(history.undo('b'), null);
  history.clear();
  assert.equal(history.canUndo() || history.canRedo(), false);
});
