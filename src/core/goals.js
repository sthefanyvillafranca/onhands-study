// Metas como postales: cada una tiene un destino, una fecha, unas líneas escritas a mano
// y unas paradas por el camino. Funciones puras; el día llega como 'AAAA-MM-DD'.
import {
  isDay,
  daysBetween
} from './study.js';

export const MAX_GOALS = 60;
export const MAX_STEPS = 6;
export const GOAL_KINDS = ['estudio', 'proyecto'];
export const GOAL_COLORS = ['peach', 'mint', 'blue', 'lavender'];
const LIMITS = {
  title: 120,
  area: 80,
  message: 400,
  step: 120
};

const text = (value, max, required = false) => typeof value === 'string' && value.length <= max && (!required || value
  .trim().length > 0);

export function validGoals(list) {
  return Array.isArray(list) && list.length <= MAX_GOALS && new Set(list.map(goal => goal?.id)).size === list.length &&
    list.every(goal => goal && text(goal.id, 80, true) && text(goal.title, LIMITS.title, true) && text(goal.area, LIMITS
        .area) && GOAL_KINDS.includes(goal.kind) && (goal.due === null || isDay(goal.due)) && text(goal.message,
        LIMITS.message) && GOAL_COLORS.includes(goal.color) && isDay(goal.created) && (goal.achieved === null ||
        isDay(goal.achieved)) && Array.isArray(goal.steps) && goal.steps.length <= MAX_STEPS && goal.steps.every(
        step => step && text(step.text, LIMITS.step, true) && typeof step.done === 'boolean') && (goal.topic ===
        undefined || goal.topic === null || text(goal.topic, LIMITS.area, true)) && (goal.links === undefined ||
        validLinks(goal.links, goal.id)));
}

// Las postales unidas a mano: identificadores de otras postales, sin repetir ni la propia.
function validLinks(links, id) {
  return Array.isArray(links) && links.length < MAX_GOALS && new Set(links).size === links.length && links.every(item =>
    text(item, 80, true) && item !== id);
}

function readLinks(value, id, previous = []) {
  if (!Array.isArray(value)) return [...previous];
  return [...new Set(value.filter(item => typeof item === 'string' && item.trim() && item !== id))].slice(0, MAX_GOALS -
    1);
}

// Romper una postal también la desata de las que estaban unidas a ella.
export function removeGoal(goals, id) {
  return goals.filter(goal => goal.id !== id).map(goal => goal.links?.includes(id) ? {
    ...goal,
    links: goal.links.filter(item => item !== id)
  } : goal);
}

export function normalizeGoal(goal) {
  return {
    id: goal.id,
    title: goal.title,
    area: goal.area,
    kind: goal.kind,
    due: goal.due,
    message: goal.message,
    color: goal.color,
    steps: goal.steps.map(step => ({
      text: step.text,
      done: step.done
    })),
    created: goal.created,
    achieved: goal.achieved,
    topic: goal.topic ?? null,
    links: [...(goal.links ?? [])]
  };
}

const clean = (value, max) => String(value ?? '').trim().slice(0, max);

// Las paradas se escriben una por línea. Al editar, una parada conserva su marca si su texto no cambia.
function readSteps(lines, previous = []) {
  const seen = new Set();
  return String(lines ?? '').split('\n').map(line => clean(line, LIMITS.step)).filter(line => line && !seen.has(line) &&
    seen.add(line)).slice(0, MAX_STEPS).map(line => ({
    text: line,
    done: previous.find(step => step.text === line)?.done ?? false
  }));
}

function readFields(fields, previous) {
  const title = clean(fields.title, LIMITS.title);
  if (!title) throw new Error('Escribe a dónde quieres llegar.');
  const due = fields.due ? String(fields.due) : null;
  if (due !== null && !isDay(due)) throw new Error('La fecha no es válida.');
  return {
    title,
    area: clean(fields.area, LIMITS.area),
    kind: GOAL_KINDS.includes(fields.kind) ? fields.kind : 'estudio',
    due,
    message: clean(fields.message, LIMITS.message),
    color: GOAL_COLORS.includes(fields.color) ? fields.color : 'peach',
    steps: readSteps(fields.steps, previous?.steps),
    // El tema de tarjetas que sigue esta postal; vacío si no sigue ninguno.
    topic: clean(fields.topic, LIMITS.area) || null
  };
}

export function createGoal(fields, id, day) {
  return {
    id,
    ...readFields(fields),
    links: readLinks(fields.links, id),
    created: day,
    achieved: null
  };
}

export function updateGoal(goal, fields) {
  return {
    ...goal,
    ...readFields(fields, goal),
    links: readLinks(fields.links, goal.id, goal.links ?? [])
  };
}

export function toggleStep(goal, index) {
  return {
    ...goal,
    steps: goal.steps.map((step, position) => position === index ? {
      ...step,
      done: !step.done
    } : step)
  };
}

// Marcar una meta como cumplida sella la postal con la fecha; pasar null la devuelve al camino.
export function setAchieved(goal, day) {
  return {
    ...goal,
    achieved: day
  };
}

export function goalProgress(goal) {
  return {
    done: goal.steps.filter(step => step.done).length,
    total: goal.steps.length
  };
}

// En camino: primero las que tienen fecha, por la más cercana. Cumplidas: la más reciente delante.
export function sortGoals(goals) {
  const pending = goals.filter(goal => !goal.achieved).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') ||
    a.created.localeCompare(b.created));
  const achieved = goals.filter(goal => goal.achieved).sort((a, b) => b.achieved.localeCompare(a.achieved));
  return {
    pending,
    achieved
  };
}

export function countdown(goal, day) {
  if (!goal.due) return 'sin fecha';
  const days = daysBetween(day, goal.due);
  const span = amount => amount >= 60 ? `${Math.round(amount / 30)} meses` : amount >= 14 ?
    `${Math.round(amount / 7)} semanas` : `${amount} días`;
  if (days === 0) return 'es hoy';
  if (days === 1) return 'es mañana';
  if (days === -1) return 'era ayer';
  return days > 0 ? `faltan ${span(days)}` : `era hace ${span(-days)}`;
}

export function formatDay(day, locale = 'es') {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, date)));
}
