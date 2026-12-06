import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MOOD_IMAGES,
  validMoodboard,
  sizeForImage,
  addToMoodboard,
  moveInMoodboard,
  orderMoodboard,
  nextMoodSize,
  removeFromMoodboard
} from '../src/core/moodboard.js';
import {
  createTable,
  updateTable,
  setMoodboard,
  validTables
} from '../src/core/tables.js';
import {
  createWorkspace,
  createBackup,
  parseBackup,
  normalizeWorkspace
} from '../src/core/workspace.js';

const IMAGE = 'data:image/png;base64,iVBORw0KGgo=';
const pin = (id, size = 's') => ({
  id,
  image: IMAGE,
  size
});

test('Cada imagen recibe el hueco que le va por su forma', () => {
  assert.equal(sizeForImage(1600, 900), 'w');
  assert.equal(sizeForImage(800, 1200), 't');
  assert.equal(sizeForImage(1000, 1000), 's');
  assert.equal(sizeForImage(1200, 1000), 's');
});

test('Añadir respeta el límite y dice cuántas no cupieron', () => {
  const full = Array.from({
    length: MAX_MOOD_IMAGES - 1
  }, (_, index) => pin(`p${index}`));
  const {
    board,
    skipped
  } = addToMoodboard(full, [pin('a'), pin('b'), pin('c')]);
  assert.equal(board.length, MAX_MOOD_IMAGES);
  assert.equal(board.at(-1).id, 'a');
  assert.equal(skipped, 2);
});

test('Arrastrar coloca la imagen en su sitio y corre las demás', () => {
  const board = [pin('a'), pin('b'), pin('c'), pin('d')];
  assert.deepEqual(moveInMoodboard(board, 'a', 2).map(item => item.id), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveInMoodboard(board, 'd', 0).map(item => item.id), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveInMoodboard(board, 'b', 99).map(item => item.id), ['a', 'c', 'd', 'b']);
  assert.equal(moveInMoodboard(board, 'nada', 1), board);
  // El orden que deja el arrastre en pantalla; lo que falte se queda al final.
  assert.deepEqual(orderMoodboard(board, ['c', 'a', 'b']).map(item => item.id), ['c', 'a', 'b', 'd']);
});

test('El tamaño da la vuelta y quitar una imagen deja las demás', () => {
  let board = [pin('a'), pin('b', 'l')];
  board = nextMoodSize(board, 'a');
  assert.equal(board[0].size, 'w');
  assert.equal(nextMoodSize(board, 'b')[1].size, 's');
  assert.deepEqual(removeFromMoodboard(board, 'a').map(item => item.id), ['b']);
});

test('El moodboard se valida, vive en su mesa y viaja en la copia', () => {
  assert.ok(validMoodboard([pin('a', 'w')]));
  assert.ok(!validMoodboard([pin('a', 'enorme')]));
  assert.ok(!validMoodboard([pin('a'), pin('a')]));
  assert.ok(!validMoodboard([{
    ...pin('a'),
    image: 'https://ejemplo.com/foto.png'
  }]));
  let tables = [createTable({
    name: 'Diseño'
  }, 'mesa-1')];
  tables = setMoodboard(tables, 'mesa-1', [pin('a', 't'), pin('b')]);
  assert.ok(validTables(tables));
  // Editar lo que reúne la mesa no le quita su moodboard.
  assert.equal(updateTable(tables[0], {
    name: 'Diseño'
  }).moodboard.length, 2);
  const workspace = createWorkspace();
  workspace.tables = tables;
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(workspace))));
  assert.deepEqual(restored.tables[0].moodboard, [pin('a', 't'), pin('b')]);
  // Una mesa anterior al moodboard se abre con uno vacío.
  delete workspace.tables[0].moodboard;
  assert.deepEqual(normalizeWorkspace(workspace).tables[0].moodboard, []);
});
