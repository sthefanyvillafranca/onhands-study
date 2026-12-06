// Repetición espaciada: cada tarjeta guarda cuándo toca volver a verla.
// Todo aquí son funciones puras; el día se recibe como texto 'AAAA-MM-DD' en hora local.

const DAY_MS = 86400000;

export const NEW_PER_DAY = 10;
// Lo que se puede elegir en «Hazlo tuyo» como tarjetas nuevas al día.
export const NEW_PER_DAY_OPTIONS = [5, 10, 15, 20, 30];
export const MAX_INTERVAL = 365;
export const LEARNED_FROM = 21;
export const EASE = {
  start: 2.3,
  min: 1.3,
  max: 2.8
};

const toUTC = day => {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date);
};
const round2 = value => Math.round(value * 100) / 100;

export function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(toUTC(value)).toISOString().slice(0, 10) === value;
}

export function addDays(day, amount) {
  return new Date(toUTC(day) + amount * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from, to) {
  return Math.round((toUTC(to) - toUTC(from)) / DAY_MS);
}

// Calcula el nuevo estado de una tarjeta tras responderla.
// 'known' la aleja (1 día, 3 días y después el intervalo por su facilidad);
// 'review' la deja pendiente hoy y, si ya estaba aprendida, acorta sus pasos futuros.
export function schedule(entry, grade, day) {
  const base = entry ?? {
    due: day,
    interval: 0,
    ease: EASE.start,
    reps: 0,
    lapses: 0,
    first: day,
    last: day
  };
  if (grade === 'review') {
    const lapsed = base.interval > 0;
    return {
      ...base,
      due: day,
      interval: 0,
      reps: 0,
      ease: lapsed ? Math.max(EASE.min, round2(base.ease - 0.2)) : base.ease,
      lapses: base.lapses + (lapsed ? 1 : 0),
      last: day
    };
  }
  if (grade !== 'known') throw new Error('Respuesta desconocida.');
  const relearning = base.interval === 0;
  const reps = base.reps + 1;
  const interval = relearning ? 1 : reps === 2 ? 3 :
    Math.min(MAX_INTERVAL, Math.max(base.interval + 1, Math.round(base.interval * base.ease)));
  return {
    ...base,
    due: addDays(day, interval),
    interval,
    reps,
    ease: relearning ? base.ease : Math.min(EASE.max, round2(base.ease + 0.05)),
    last: day
  };
}

export function validProgress(progress, cards) {
  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return false;
  const ids = new Set(cards.map(card => card.id));
  const count = value => Number.isSafeInteger(value) && value >= 0;
  return Object.entries(progress).every(([id, entry]) => ids.has(id) && entry && typeof entry === 'object' &&
    isDay(entry.due) && isDay(entry.first) && isDay(entry.last) &&
    count(entry.interval) && entry.interval <= MAX_INTERVAL && count(entry.reps) && count(entry.lapses) &&
    Number.isFinite(entry.ease) && entry.ease >= EASE.min && entry.ease <= EASE.max);
}

export function topicsOf(cards) {
  const topics = new Map();
  for (const card of cards) topics.set(card.topic, (topics.get(card.topic) ?? 0) + 1);
  return [...topics].map(([name, count]) => ({
    name,
    count
  }));
}

// Un tema entero o, con section, solo esa parte suya.
// Pone la sección de las tarjetas elegidas o, con un texto vacío, se la quita. Las demás no cambian.
export function assignSection(cards, ids, section) {
  const name = String(section ?? '').trim().slice(0, 80);
  return cards.map(card => {
    if (!ids.has(card.id)) return card;
    const {
      section: previous,
      ...rest
    } = card;
    return name ? {
      ...rest,
      section: name
    } : rest;
  });
}

// Un tema, varios (una lista de nombres, como los temas de una mesa) o todos con null; con
// section, solo esa parte de un tema.
const inTopic = (cards, topic, section = null) => {
  const scope = topic === null ? cards : Array.isArray(topic) ? cards.filter(card => topic.includes(card.topic)) :
    cards.filter(card => card.topic === topic);
  return section === null ? scope : scope.filter(card => card.section === section);
};

// Las secciones de un tema, en el orden en que aparecen sus tarjetas.
export function sectionsOf(cards, topic) {
  const sections = new Map();
  for (const card of cards)
    if (card.topic === topic && card.section) sections.set(card.section, (sections.get(card.section) ?? 0) + 1);
  return [...sections].map(([name, count]) => ({
    name,
    count
  }));
}

// Qué toca hoy: primero lo pendiente (lo más atrasado delante) y después tarjetas nuevas,
// hasta el cupo diario. El cupo se comparte entre todos los temas.
export function planDay(cards, progress, day, {
  topic = null,
  section = null,
  newLimit = NEW_PER_DAY,
  extraNew = 0
} = {}) {
  const scope = inTopic(cards, topic, section);
  const due = scope.filter(card => progress[card.id] && progress[card.id].due <= day)
    .sort((a, b) => progress[a.id].due.localeCompare(progress[b.id].due));
  const unseen = scope.filter(card => !progress[card.id]);
  const introduced = Object.values(progress).filter(entry => entry.first === day).length;
  const room = Math.max(0, newLimit - introduced) + extraNew;
  const fresh = unseen.slice(0, room);
  return {
    queue: [...due, ...fresh].map(card => card.id),
    review: due.length,
    fresh: fresh.length,
    waitingNew: unseen.length - fresh.length
  };
}

export function summarize(cards, progress, day, topic = null, section = null, newLimit = NEW_PER_DAY) {
  const scope = inTopic(cards, topic, section);
  const plan = planDay(cards, progress, day, {
    topic,
    section,
    newLimit
  });
  const entries = scope.map(card => progress[card.id]).filter(Boolean);
  const later = entries.map(entry => entry.due).filter(due => due > day).sort();
  return {
    total: scope.length,
    due: plan.queue.length,
    review: plan.review,
    fresh: plan.fresh,
    waitingNew: plan.waitingNew,
    doneToday: entries.filter(entry => entry.last === day && entry.due > day).length,
    started: entries.length,
    learned: entries.filter(entry => entry.interval >= LEARNED_FROM).length,
    nextDay: later[0] ?? null,
    nextCount: later.filter(due => due === later[0]).length
  };
}

// Una sesión es la cola que se está estudiando ahora. En modo 'due' mueve el calendario;
// en modo 'free' (práctica libre) solo recorre las tarjetas.
export function createSession(queue, mode = 'due') {
  return {
    mode,
    queue: [...queue],
    done: 0,
    total: queue.length,
    reviews: 0,
    revealed: false,
    undo: null
  };
}

export function revealCard(session) {
  return session.queue.length && !session.revealed ? {
    ...session,
    revealed: true
  } : session;
}

export function gradeCard(session, progress, grade, day) {
  if (!session.revealed || !session.queue.length || !['known', 'review'].includes(grade)) return {
    session,
    progress
  };
  const [id, ...rest] = session.queue;
  const queue = [...rest];
  if (grade === 'review') queue.splice(Math.min(3, queue.length), 0, id);
  return {
    session: {
      ...session,
      queue,
      done: session.done + (grade === 'known' ? 1 : 0),
      reviews: session.reviews + (grade === 'review' ? 1 : 0),
      revealed: false,
      undo: {
        id,
        entry: progress[id] ?? null,
        session: {
          ...session,
          undo: null
        }
      }
    },
    progress: session.mode === 'due' ? {
      ...progress,
      [id]: schedule(progress[id], grade, day)
    } : progress
  };
}

// Deshace la última respuesta: la tarjeta vuelve al frente, ya revelada, con su calendario anterior.
export function undoGrade(session, progress) {
  if (!session.undo) return {
    session,
    progress
  };
  const {
    id,
    entry,
    session: previous
  } = session.undo;
  if (previous.mode !== 'due') return {
    session: previous,
    progress
  };
  const restored = {
    ...progress
  };
  if (entry) restored[id] = entry;
  else delete restored[id];
  return {
    session: previous,
    progress: restored
  };
}

export function intervalLabel(days) {
  if (days <= 0) return 'hoy';
  if (days === 1) return 'mañana';
  if (days < 14) return `en ${days} días`;
  if (days < 60) return `en ${Math.round(days / 7)} semanas`;
  const months = Math.round(days / 30);
  return months >= 12 ? 'en un año' : `en ${months} meses`;
}

export function dueLabel(entry, day) {
  if (!entry) return 'nueva';
  return intervalLabel(daysBetween(day, entry.due));
}
