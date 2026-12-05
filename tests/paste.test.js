import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cardsFromText,
  findDuplicates,
  LIMITS
} from '../src/core/paste.js';

const pick = ({
  cards
}) => cards.map(({
  topic,
  question,
  answer,
  type
}) => type ? {
  topic,
  question,
  answer,
  type
} : {
  topic,
  question,
  answer
});

test('Una tarjeta por línea, separada con «|», «::» o un tabulador', () => {
  const text = [
    '¿Qué es SQL? | Un lenguaje para consultar bases de datos',
    '- ¿Qué hace JOIN? :: Une filas de dos tablas',
    '¿Qué es una clave primaria?\tLo que identifica cada fila'
  ].join('\n');
  assert.deepEqual(pick(cardsFromText(text, {
    topic: 'Bases de datos'
  })), [{
    topic: 'Bases de datos',
    question: '¿Qué es SQL?',
    answer: 'Un lenguaje para consultar bases de datos'
  }, {
    topic: 'Bases de datos',
    question: '¿Qué hace JOIN?',
    answer: 'Une filas de dos tablas'
  }, {
    topic: 'Bases de datos',
    question: '¿Qué es una clave primaria?',
    answer: 'Lo que identifica cada fila'
  }]);
});

test('Tres columnas de una hoja de cálculo son tema, pregunta y respuesta', () => {
  const result = cardsFromText('Java\t¿Qué es la JVM?\tLa máquina que ejecuta el bytecode\nRedes\t¿Qué es TCP?\tUn protocolo fiable');
  assert.deepEqual(result.cards.map(card => card.topic), ['Java', 'Redes']);
  assert.equal(result.cards[1].answer, 'Un protocolo fiable');
});

test('Los encabezados cambian el tema de las tarjetas que siguen', () => {
  const text = [
    '# Bases de datos',
    '¿Qué es SQL? | Un lenguaje',
    '',
    'Tema: Java',
    '¿Qué es la JVM? | Una máquina virtual'
  ].join('\n');
  assert.deepEqual(cardsFromText(text, {
    topic: 'General'
  }).cards.map(card => [card.topic, card.line]), [
    ['Bases de datos', 2],
    ['Java', 5]
  ]);
});

test('Un bloque suelto: la primera línea pregunta y el resto responde, con varias líneas', () => {
  const text = [
    '¿Qué es el descenso de gradiente?',
    'Un método para minimizar una función.',
    '- Calcula la derivada',
    '- Da un paso en sentido contrario',
    '',
    '¿Qué es la tasa de aprendizaje?',
    'R: El tamaño de cada paso.'
  ].join('\r\n');
  const {
    cards,
    problems
  } = cardsFromText(text, {
    topic: 'ML'
  });
  assert.deepEqual(problems, []);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].answer, 'Un método para minimizar una función.\n- Calcula la derivada\n- Da un paso en sentido contrario');
  assert.equal(cards[1].answer, 'El tamaño de cada paso.');
  assert.equal(cards[1].line, 6);
});

test('Con etiquetas P: y R:, varias parejas seguidas y en negrita', () => {
  const text = [
    '**P:** ¿Qué es overfitting?',
    '**R:** Memorizar el entrenamiento',
    'y fallar con datos nuevos.',
    'P: ¿Cómo se evita?',
    'R: Con regularización.'
  ].join('\n');
  assert.deepEqual(pick(cardsFromText(text, {
    topic: 'ML'
  })), [{
    topic: 'ML',
    question: '¿Qué es overfitting?',
    answer: 'Memorizar el entrenamiento\ny fallar con datos nuevos.'
  }, {
    topic: 'ML',
    question: '¿Cómo se evita?',
    answer: 'Con regularización.'
  }]);
});

test('Entre parejas P:/R:, una línea con hueco o con separador es otra tarjeta', () => {
  const text = [
    'P: ¿Qué es una clave primaria?',
    'R: La columna que identifica cada fila.',
    'Una clave {{foránea}} apunta a otra tabla',
    '¿Qué hace un JOIN? | Une filas de dos tablas'
  ].join('\n');
  const {
    cards,
    problems
  } = cardsFromText(text, {
    topic: 'SQL'
  });
  assert.deepEqual(problems, []);
  assert.deepEqual(cards.map(card => [card.question, card.answer, card.type ?? 'basic']), [
    ['¿Qué es una clave primaria?', 'La columna que identifica cada fila.', 'basic'],
    ['Una clave {{foránea}} apunta a otra tabla', '', 'cloze'],
    ['¿Qué hace un JOIN?', 'Une filas de dos tablas', 'basic']
  ]);
});

test('Una línea con huecos es una tarjeta de rellenar; sin huecos ni respuesta, un aviso', () => {
  const text = [
    'La tasa {{$\\alpha$}} controla el paso',
    '¿Qué es un sesgo? | Un término independiente',
    'que desplaza la recta',
    '',
    'Una línea sin respuesta'
  ].join('\n');
  const {
    cards,
    problems
  } = cardsFromText(text, {
    topic: 'ML'
  });
  assert.equal(cards[0].type, 'cloze');
  assert.equal(cards[0].answer, '');
  // Una línea sin separador continúa la respuesta anterior.
  assert.equal(cards[1].answer, 'Un término independiente\nque desplaza la recta');
  assert.deepEqual(problems.map(problem => problem.line), [5]);
});

test('Lo que no cabe se avisa en lugar de recortarse', () => {
  const long = 'x'.repeat(LIMITS.question + 1);
  const {
    cards,
    problems
  } = cardsFromText(`${long} | respuesta\n| solo respuesta`, {
    topic: 'T'
  });
  assert.equal(cards.length, 0);
  assert.equal(problems.length, 2);
  assert.match(problems[0].reason, /pregunta pasa/);
  assert.match(problems[1].reason, /Falta la pregunta/);
});

test('Sin tema, las tarjetas quedan a la espera de uno; un texto vacío no da nada', () => {
  assert.equal(cardsFromText('¿Algo? | Sí').cards[0].topic, '');
  assert.deepEqual(cardsFromText('  \n\n '), {
    cards: [],
    problems: []
  });
});

test('Las tarjetas repetidas se reconocen aunque cambien mayúsculas, tildes o espacios', () => {
  const existing = [{
    topic: 'SQL',
    question: '¿Qué es una tabla?'
  }];
  const pasted = [{
    topic: 'sql',
    question: '¿que es una  TABLA?'
  }, {
    topic: 'SQL',
    question: '¿Qué es una vista?'
  }, {
    topic: 'SQL',
    question: '¿Qué es una vista?'
  }];
  assert.deepEqual([...findDuplicates(pasted, existing)], [0, 2]);
});
