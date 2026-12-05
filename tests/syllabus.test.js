import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSyllabus,
  cardsFromSyllabus,
  diagramsFromSyllabus,
  cardsFromList
} from '../src/core/syllabus.js';
import {
  validateCards
} from '../src/data/content.js';
import {
  validDiagramCollection
} from '../src/core/diagrams.js';

const syllabus = () => ({
  modulos: [{
    id: 'M1',
    titulo: 'Regresión lineal: de la recta al coste',
    objetivo: 'Ajustar una recta a datos reales.',
    diagrama: {
      nodos: [{
        id: 'x',
        t: 'x',
        s: 'features',
        d: ['renta', 'edad']
      }, {
        id: 'f',
        t: 'f(x) = w·x + b',
        s: 'el modelo',
        d: []
      }, {
        id: 'J',
        t: 'J(w, b)',
        s: 'coste'
      }],
      aristas: [{
        de: 'x',
        a: 'f'
      }, {
        de: 'f',
        a: 'J',
        etiqueta: 'comparar con y'
      }, {
        de: 'J',
        a: 'f'
      }, {
        de: 'J',
        a: 'fantasma'
      }]
    },
    lecciones: [{
      id: 'L05',
      flashcards: [{
        id: 'L05-1',
        tema: 'regresión lineal',
        p: '¿Qué representan w y b?',
        c: 'f(x) = w * x + b',
        r: 'La pendiente y el desplazamiento.',
        rc: 'w = 2; b = 1'
      }, {
        id: 'L05-2',
        tema: 'regresión lineal',
        p: '',
        r: 'Sin pregunta no hay tarjeta.'
      }],
      ejercicios: [{
        id: 'L05-E1',
        tipo: 'predice',
        enunciado: 'Si duplicas w, ¿qué le pasa a la predicción?',
        solucion: 'La parte que depende de x se duplica.'
      }, {
        id: 'L05-E2',
        tipo: 'implementa',
        enunciado: 'Escribe la función.',
        solucion: 'def f(x): ...'
      }]
    }]
  }],
  glosario: [{
    termino: 'feature',
    en: 'feature',
    definicion: 'Cada variable de entrada.'
  }, {
    termino: 'etiqueta',
    en: 'label',
    definicion: 'El valor que se quiere predecir.'
  }]
});

test('Un temario se reconoce por sus módulos con lecciones', () => {
  assert.equal(isSyllabus(syllabus()), true);
  assert.equal(isSyllabus([]), false);
  assert.equal(isSyllabus({
    modulos: [{}]
  }), false);
  assert.equal(isSyllabus(null), false);
});

test('Del temario salen las flashcards, los ejercicios de palabra y el glosario', () => {
  const {
    cards,
    counts
  } = cardsFromSyllabus(syllabus());
  assert.deepEqual(counts, {
    flashcards: 1,
    exercises: 1,
    glossary: 2
  });
  assert.equal(validateCards(cards), true);
  assert.deepEqual(cards[0], {
    id: 'tm-l05-1',
    topic: 'M1 · Regresión lineal',
    section: 'L05',
    question: '¿Qué representan w y b?',
    answer: 'La pendiente y el desplazamiento.\nw = 2; b = 1',
    code: 'f(x) = w * x + b'
  });
  assert.equal(cards[1].id, 'tm-l05-e1');
  assert.deepEqual(cards.slice(2).map(card => [card.topic, card.question]), [
    ['Glosario', '¿Qué es «feature»?'],
    ['Glosario', '¿Qué es «etiqueta» (label)?']
  ]);
});

test('Importar dos veces el mismo temario produce las mismas tarjetas', () => {
  assert.deepEqual(cardsFromSyllabus(syllabus()).cards, cardsFromSyllabus(syllabus()).cards);
});

test('Los diagramas del temario se convierten en mapas válidos y ya colocados', () => {
  let next = 0;
  const maps = diagramsFromSyllabus(syllabus(), () => `id${next++}`);
  assert.equal(maps.length, 1);
  assert.equal(validDiagramCollection(maps), true);
  const [map] = maps;
  assert.equal(map.title, 'M1 · Regresión lineal: de la recta al coste');
  assert.deepEqual(map.nodes.map(node => node.title), ['x', 'f(x) = w·x + b', 'J(w, b)']);
  assert.equal(map.nodes[0].detail, 'renta · edad');
  // La conexión de vuelta (J → f) se une a la de ida con flecha doble, conserva su texto, y la que
  // apunta a un nodo inexistente se descarta.
  assert.equal(map.edges.length, 2);
  assert.deepEqual(map.edges.map(edge => edge[2]), [{
    arrow: 'end'
  }, {
    label: 'comparar con y',
    arrow: 'both'
  }]);
  // Cada idea queda a la derecha de la que llega a ella, sin solaparse.
  assert.ok(map.nodes[0].x < map.nodes[1].x && map.nodes[1].x < map.nodes[2].x);
});

test('Un temario sin diagramas no produce mapas', () => {
  const data = syllabus();
  delete data.modulos[0].diagrama;
  assert.deepEqual(diagramsFromSyllabus(data, () => 'id'), []);
});

test('Una lista de tarjetas admite las claves cortas y recibe identificadores', () => {
  let next = 0;
  const cards = cardsFromList([{
    tema: 'SQL',
    p: '¿Qué hace JOIN?',
    r: 'Combina filas de dos tablas.',
    c: 'SELECT * FROM a JOIN b'
  }, {
    id: 'propia',
    topic: 'Java',
    question: '¿Qué es una interfaz?',
    answer: 'Un contrato.'
  }], () => `nuevo-${next++}`);
  assert.equal(validateCards(cards), true);
  assert.deepEqual(cards[0], {
    id: 'nuevo-0',
    topic: 'SQL',
    question: '¿Qué hace JOIN?',
    answer: 'Combina filas de dos tablas.',
    code: 'SELECT * FROM a JOIN b'
  });
  assert.equal(cards[1].id, 'propia');
  assert.equal(cardsFromList({
    no: 'lista'
  }, () => 'x'), null);
  assert.equal(validateCards(cardsFromList([null], () => 'x')), false);
});
