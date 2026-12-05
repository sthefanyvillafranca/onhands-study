import {
  cards as examples,
  validateCards,
  normalizeCard
} from '../data/content.js';
import {
  validProgress
} from './study.js';
import {
  normalizeDiagram,
  validDiagramCollection
} from './diagrams.js';
import {
  validGoals,
  normalizeGoal
} from './goals.js';
import {
  validHistory,
  normalizeHistory
} from './stats.js';
import {
  validReviews,
  normalizeReviews
} from './reviews.js';

export const BACKUP_FORMAT = 'onhands-study';
export const BACKUP_VERSION = 2;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
export const DEFAULT_PREFERENCES = {
  atmosphere: 'dawn',
  contrast: false,
  motion: true
};

export function createWorkspace() {
  return {
    cards: examples.map(card => ({
      ...card
    })),
    progress: {},
    history: {},
    reviews: [],
    study: {
      topic: null
    },
    diagrams: [],
    goals: [],
    preferences: {
      ...DEFAULT_PREFERENCES
    }
  };
}

// Los espacios guardados antes de la repetición espaciada tenían una «ronda» (session) en lugar
// de un calendario. La ronda no se puede convertir en fechas, así que el calendario empieza vacío.
function readProgress(value) {
  if (value.progress === undefined && value.session !== undefined) return {};
  if (!validProgress(value.progress, value.cards)) throw new Error(
    'El progreso no corresponde a las tarjetas de esta copia.');
  return Object.fromEntries(Object.entries(value.progress).map(([id, entry]) => [id, {
    due: entry.due,
    interval: entry.interval,
    ease: entry.ease,
    reps: entry.reps,
    lapses: entry.lapses,
    first: entry.first,
    last: entry.last
  }]));
}

function readStudy(value) {
  const topic = value.study?.topic ?? null;
  if (topic !== null && typeof topic !== 'string') throw new Error('El tema elegido no es válido.');
  return {
    topic: value.cards.some(card => card.topic === topic) ? topic : null
  };
}

export function normalizeWorkspace(value) {
  if (!value || !validateCards(value.cards, {
      min: 0
    })) throw new Error('La colección de tarjetas no es válida.');
  const progress = readProgress(value);
  const study = readStudy(value);
  if (!validDiagramCollection(value.diagrams)) throw new Error('Revisa los diagramas de la copia.');
  // Los espacios guardados antes de existir las postales simplemente no tienen ninguna.
  const goals = value.goals ?? [];
  if (!validGoals(goals)) throw new Error('Revisa las postales de metas de la copia.');
  // Igual con el historial de repasos: lo anterior a las estadísticas no dejó registro.
  const history = value.history ?? {};
  if (!validHistory(history)) throw new Error('Revisa el historial de repasos de la copia.');
  // Y con el registro de cada repaso, que empezó con el modelo de tu memoria.
  const reviews = value.reviews ?? [];
  if (!validReviews(reviews)) throw new Error('Revisa el registro de repasos de la copia.');
  const preferences = value.preferences;
  if (!preferences || !['dawn', 'dusk', 'forest', 'night'].includes(preferences.atmosphere) ||
    typeof preferences.contrast !== 'boolean' || typeof preferences.motion !== 'boolean') throw new Error(
    'La configuración de la copia no es válida.');
  return {
    cards: value.cards.map(normalizeCard),
    progress,
    history: normalizeHistory(history),
    reviews: normalizeReviews(reviews),
    study,
    diagrams: value.diagrams.map(normalizeDiagram),
    goals: goals.map(normalizeGoal),
    preferences: {
      atmosphere: preferences.atmosphere === 'dusk' ? 'dawn' : preferences.atmosphere,
      contrast: preferences.contrast,
      motion: preferences.motion
    }
  };
}

export function createBackup(workspace, date = new Date()) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: date.toISOString(),
    workspace: normalizeWorkspace(workspace)
  };
}

export function parseBackup(value) {
  if (!value || value.format !== BACKUP_FORMAT || ![1, BACKUP_VERSION].includes(value.version)) throw new Error(
    'Elige una copia de Onhands compatible con esta versión.');
  return normalizeWorkspace(value.workspace);
}
