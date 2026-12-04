import {
  cards as examples,
  validateCards
} from '../data/content.js';
import {
  createSession,
  isValidSession
} from './study.js';
import {
  normalizeDiagram,
  validDiagramCollection
} from './diagrams.js';

export const BACKUP_FORMAT = 'onhands-study';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
export const DEFAULT_PREFERENCES = {
  atmosphere: 'dawn',
  contrast: false,
  motion: true
};

export function createWorkspace() {
  const cards = examples.map(card => ({
    ...card
  }));
  return {
    cards,
    session: createSession(cards),
    diagrams: [],
    preferences: {
      ...DEFAULT_PREFERENCES
    }
  };
}

export function normalizeWorkspace(value) {
  if (!value || !validateCards(value.cards)) throw new Error('La colección de tarjetas no es válida.');
  if (!isValidSession(value.session, value.cards)) throw new Error(
    'El progreso no corresponde a las tarjetas de esta copia.');
  if (!validDiagramCollection(value.diagrams)) throw new Error('Revisa los diagramas de la copia.');
  const preferences = value.preferences;
  if (!preferences || !['dawn', 'dusk', 'forest', 'night'].includes(preferences.atmosphere) || typeof preferences
    .contrast !== 'boolean' || typeof preferences.motion !== 'boolean') throw new Error(
    'La configuración de la copia no es válida.');
  return {
    cards: value.cards.map(({
      id,
      topic,
      question,
      answer,
      code
    }) => ({
      id,
      topic,
      question,
      answer,
      ...(code ? {
        code
      } : {})
    })),
    session: {
      queue: [...value.session.queue],
      known: [...value.session.known],
      reviews: value.session.reviews,
      revealed: value.session.revealed,
      total: value.session.total
    },
    diagrams: value.diagrams.map(normalizeDiagram),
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
  if (!value || value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION) throw new Error(
    'Elige una copia de Onhands compatible con esta versión.');
  return normalizeWorkspace(value.workspace);
}
