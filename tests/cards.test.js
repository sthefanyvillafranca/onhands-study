import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CARD_IMAGE_BYTES,
  validateCards,
  normalizeCard
} from '../src/data/content.js';
import {
  imageBytes,
  validImageData
} from '../src/core/images.js';
import {
  cardsFromList
} from '../src/core/syllabus.js';
import {
  createWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=';
const basic = {
  id: 'a',
  topic: 'ML',
  question: '¿Qué es $\\alpha$?',
  answer: 'La tasa de aprendizaje.'
};
const cloze = {
  id: 'b',
  topic: 'ML',
  type: 'cloze',
  question: 'La tasa de aprendizaje {{$\\alpha$}} controla el paso.',
  answer: ''
};

test('Una tarjeta de rellenar necesita al menos un hueco y puede no tener nota', () => {
  assert.equal(validateCards([basic, cloze]), true);
  assert.equal(validateCards([{
    ...cloze,
    answer: undefined
  }]), true);
  assert.equal(validateCards([{
    ...cloze,
    question: 'Sin huecos.'
  }]), false);
  assert.equal(validateCards([{
    ...basic,
    answer: ''
  }]), false);
  assert.equal(validateCards([{
    ...basic,
    type: 'otro'
  }]), false);
});

test('Una tarjeta admite una imagen pequeña, en la pregunta o en la respuesta', () => {
  assert.equal(validateCards([{
    ...basic,
    image: PNG
  }]), true);
  assert.equal(validateCards([{
    ...basic,
    image: PNG,
    imageOn: 'answer'
  }]), true);
  assert.equal(validateCards([{
    ...basic,
    image: PNG,
    imageOn: 'abajo'
  }]), false);
  assert.equal(validateCards([{
    ...basic,
    image: 'data:image/svg+xml;base64,PHN2Zz4='
  }]), false);
  assert.equal(validateCards([{
    ...basic,
    image: 'https://ejemplo.com/a.png'
  }]), false);
  const tooBig = `data:image/png;base64,${'A'.repeat(Math.ceil(MAX_CARD_IMAGE_BYTES / 3) * 4 + 8)}`;
  assert.equal(validateCards([{
    ...basic,
    image: tooBig
  }]), false);
});

test('El tamaño de una imagen se calcula sin decodificarla', () => {
  assert.equal(imageBytes(PNG), 68);
  assert.equal(imageBytes('data:image/png;base64,abc'), null);
  assert.equal(validImageData(PNG, 100), true);
  assert.equal(validImageData(PNG, 60), false);
  assert.equal(validImageData(42, 100), false);
});

test('La copia limpia de una tarjeta conserva solo sus campos', () => {
  assert.deepEqual(normalizeCard({
    ...basic,
    extra: 'fuera',
    imageOn: 'answer'
  }), basic);
  assert.deepEqual(normalizeCard({
    ...cloze,
    answer: undefined,
    image: PNG,
    imageOn: 'question'
  }), {
    ...cloze,
    image: PNG
  });
  assert.deepEqual(normalizeCard({
    ...basic,
    image: PNG,
    imageOn: 'answer'
  }).imageOn, 'answer');
});

test('Las tarjetas ricas sobreviven a exportar, importar y a la copia de seguridad', () => {
  const rich = [{
    ...cloze,
    image: PNG,
    imageOn: 'answer'
  }, basic];
  const imported = cardsFromList(JSON.parse(JSON.stringify(rich)), () => 'nuevo').map(normalizeCard);
  assert.equal(validateCards(imported), true);
  assert.deepEqual(imported, rich.map(normalizeCard));
  const workspace = createWorkspace();
  workspace.cards = rich;
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(createBackup(workspace)))).cards, rich.map(normalizeCard));
});
