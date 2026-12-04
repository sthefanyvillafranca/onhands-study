// Estadísticas de estudio. El historial guarda, por día, cuántas respuestas se dieron en el
// repaso, cuántas fueron aciertos y cuántas tarjetas se vieron por primera vez.
import {
  LEARNED_FROM,
  isDay,
  addDays,
  topicsOf
} from './study.js';

export const HISTORY_DAYS = 400;
const count = value => Number.isSafeInteger(value) && value >= 0;

export function validHistory(history) {
  if (!history || typeof history !== 'object' || Array.isArray(history)) return false;
  const entries = Object.entries(history);
  return entries.length <= HISTORY_DAYS * 2 && entries.every(([day, entry]) => isDay(day) && entry && count(entry
    .answers) && count(entry.known) && count(entry.fresh) && entry.known <= entry.answers && entry.fresh <= entry.answers);
}

export function normalizeHistory(history) {
  return Object.fromEntries(Object.entries(history).map(([day, entry]) => [day, {
    answers: entry.answers,
    known: entry.known,
    fresh: entry.fresh
  }]));
}

// Suma una respuesta al día indicado y olvida los días más antiguos que el límite.
export function recordAnswer(history, day, grade, wasNew) {
  const entry = history[day] ?? {
    answers: 0,
    known: 0,
    fresh: 0
  };
  const oldest = addDays(day, -HISTORY_DAYS);
  return {
    ...Object.fromEntries(Object.entries(history).filter(([key]) => key > oldest)),
    [day]: {
      answers: entry.answers + 1,
      known: entry.known + (grade === 'known' ? 1 : 0),
      fresh: entry.fresh + (wasNew ? 1 : 0)
    }
  };
}

// Días seguidos con repaso. Si hoy aún no has repasado, la racha de ayer sigue viva.
export function streak(history, day) {
  const studied = date => (history[date]?.answers ?? 0) > 0;
  const today = studied(day);
  let days = 0;
  for (let cursor = today ? day : addDays(day, -1); studied(cursor); cursor = addDays(cursor, -1)) days++;
  return {
    days,
    today
  };
}

export function activity(history, day, days = 14) {
  return Array.from({
    length: days
  }, (_, index) => {
    const date = addDays(day, index - days + 1);
    return {
      day: date,
      answers: history[date]?.answers ?? 0,
      known: history[date]?.known ?? 0
    };
  });
}

export function accuracy(history, day, days = 30) {
  const window = activity(history, day, days);
  const answers = window.reduce((sum, entry) => sum + entry.answers, 0);
  const known = window.reduce((sum, entry) => sum + entry.known, 0);
  return {
    answers,
    known,
    rate: answers ? Math.round(known / answers * 100) : null
  };
}

// Repasos ya programados para los próximos días. Lo atrasado cuenta para hoy.
export function forecast(progress, day, days = 7) {
  const dues = Object.values(progress).map(entry => entry.due);
  return Array.from({
    length: days
  }, (_, index) => {
    const date = addDays(day, index);
    return {
      day: date,
      due: dues.filter(due => index === 0 ? due <= date : due === date).length
    };
  });
}

export function maturity(cards, progress) {
  const entries = cards.map(card => progress[card.id]);
  const learned = entries.filter(entry => entry && entry.interval >= LEARNED_FROM).length;
  const started = entries.filter(Boolean).length;
  return {
    total: cards.length,
    fresh: cards.length - started,
    learning: started - learned,
    learned
  };
}

// Un resumen por tema; delante, los que acumulan más olvidos.
export function topicStats(cards, progress) {
  return topicsOf(cards).map(topic => {
    const own = cards.filter(card => card.topic === topic.name);
    const entries = own.map(card => progress[card.id]).filter(Boolean);
    return {
      name: topic.name,
      ...maturity(own, progress),
      started: entries.length,
      lapses: entries.reduce((sum, entry) => sum + entry.lapses, 0)
    };
  }).sort((a, b) => b.lapses - a.lapses || b.started - a.started);
}

// Techo «redondo» para el eje de un gráfico: 0–4 → 4, 5–10 → 10, 37 → 40, 130 → 150…
export function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(step => step * power).find(step => step >= value);
}
