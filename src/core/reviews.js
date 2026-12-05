// El registro de repasos: una fila por cada respuesta del repaso real, con lo que se sabía de la
// tarjeta justo antes de responderla. Son los datos con los que aprende el modelo de tu memoria.
// La práctica libre no se registra: no mueve el calendario y mezclaría repasos fuera de fecha.
import {
  isDay,
  daysBetween
} from './study.js';

// Unos meses de estudio diario. Al llegar al límite se olvidan las filas más antiguas.
export const MAX_REVIEWS = 8000;

const count = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;

// La fila de una respuesta: tarjeta, día, si la sabías, días desde su repaso anterior (null la
// primera vez) y su estado antes de responder (intervalo, aciertos seguidos y olvidos).
export function reviewOf(id, entry, known, day) {
  return {
    card: id,
    day,
    known,
    elapsed: entry ? Math.max(0, daysBetween(entry.last, day)) : null,
    interval: entry?.interval ?? 0,
    reps: entry?.reps ?? 0,
    lapses: entry?.lapses ?? 0
  };
}

export function logReview(reviews, review) {
  const next = [...reviews, review];
  return next.length > MAX_REVIEWS ? next.slice(next.length - MAX_REVIEWS) : next;
}

// Al borrar tarjetas se borran también sus filas: el registro no guarda nada de lo que ya no tienes.
export function withoutCards(reviews, ids) {
  return reviews.filter(review => !ids.has(review.card));
}

export function validReviews(reviews) {
  return Array.isArray(reviews) && reviews.length <= MAX_REVIEWS && reviews.every(review => review && typeof review ===
    'object' && typeof review.card === 'string' && review.card.length > 0 && review.card.length <= 200 && isDay(review
      .day) && typeof review.known === 'boolean' && (review.elapsed === null || count(review.elapsed, 3650)) && count(
      review.interval, 3650) && count(review.reps, 10000) && count(review.lapses, 10000));
}

export function normalizeReviews(reviews) {
  return reviews.map(({
    card,
    day,
    known,
    elapsed,
    interval,
    reps,
    lapses
  }) => ({
    card,
    day,
    known,
    elapsed,
    interval,
    reps,
    lapses
  }));
}
