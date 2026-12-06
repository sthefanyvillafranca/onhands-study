// El moodboard de una mesa: imágenes de inspiración en una cuadrícula que encaja sola. Cada imagen
// ocupa un hueco (cuadrada), dos a lo ancho (ancha), dos a lo alto (alta) o cuatro (grande), y
// su orden es el de la lista. Funciones puras.
import {
  validImageData
} from './images.js';

export const MAX_MOOD_IMAGES = 30;
export const MAX_MOOD_IMAGE_BYTES = 400 * 1024;
export const MOOD_SIZES = ['s', 'w', 't', 'l'];
export const MOOD_SIZE_NAMES = {
  s: 'cuadrada',
  w: 'ancha',
  t: 'alta',
  l: 'grande'
};

const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 80;

export function validMoodboard(board) {
  return Array.isArray(board) && board.length <= MAX_MOOD_IMAGES && new Set(board.map(item => item?.id)).size === board
    .length && board.every(item => item && text(item.id) && MOOD_SIZES.includes(item.size) && validImageData(item
      .image, MAX_MOOD_IMAGE_BYTES));
}

export function normalizeMoodboard(board) {
  return board.map(item => ({
    id: item.id,
    image: item.image,
    size: item.size
  }));
}

// El hueco que le va a una imagen por su forma: las apaisadas, anchas; las verticales, altas.
export function sizeForImage(width, height) {
  const ratio = width / Math.max(height, 1);
  return ratio >= 1.45 ? 'w' : ratio <= .72 ? 't' : 's';
}

// Añade al final lo que quepa. Devuelve el tablero y cuántas no cupieron.
export function addToMoodboard(board, items) {
  const room = Math.max(0, MAX_MOOD_IMAGES - board.length);
  return {
    board: [...board, ...items.slice(0, room)],
    skipped: Math.max(0, items.length - room)
  };
}

// Coloca una imagen en otra posición; las demás se corren para hacerle sitio.
export function moveInMoodboard(board, id, index) {
  const from = board.findIndex(item => item.id === id);
  if (from < 0) return board;
  const next = board.filter(item => item.id !== id);
  next.splice(Math.max(0, Math.min(index, next.length)), 0, board[from]);
  return next;
}

// Ordena el tablero según una lista de identificadores (la que deja el arrastre). Lo que no
// aparezca en ella se queda al final, en su orden.
export function orderMoodboard(board, ids) {
  const byId = new Map(board.map(item => [item.id, item]));
  const ordered = ids.map(id => byId.get(id)).filter(Boolean);
  return [...ordered, ...board.filter(item => !ids.includes(item.id))];
}

export function nextMoodSize(board, id) {
  return board.map(item => item.id === id ? {
    ...item,
    size: MOOD_SIZES[(MOOD_SIZES.indexOf(item.size) + 1) % MOOD_SIZES.length]
  } : item);
}

export function removeFromMoodboard(board, id) {
  return board.filter(item => item.id !== id);
}
