import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorkspace,
  normalizeWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';
import {
  schedule
} from '../src/core/study.js';
import {
  nextWorkspaceRecord,
  WorkspaceConflictError,
  createWorkspaceStore
} from '../src/core/storage.js';

test('La copia completa conserva tarjetas, imágenes, progreso y preferencias', () => {
  const workspace = createWorkspace();
  workspace.progress[workspace.cards[0].id] = schedule(undefined, 'known', '2026-03-10');
  workspace.study.topic = workspace.cards[0].topic;
  workspace.diagrams.push({
    id: 'custom-image',
    title: 'Apuntes',
    subtitle: '',
    type: 'image',
    width: 1,
    height: 1,
    image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII='
  });
  workspace.preferences.atmosphere = 'forest';
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(workspace))));
  assert.deepEqual(restored, workspace);
  assert.notEqual(restored.cards, workspace.cards);
});
test('Una copia con versión desconocida o progreso ajeno se rechaza', () => {
  const backup = createBackup(createWorkspace());
  assert.throws(() => parseBackup({
    ...backup,
    version: 99
  }));
  assert.throws(() => parseBackup({
    ...backup,
    format: 'otro'
  }));
  backup.workspace.progress['missing-card'] = schedule(undefined, 'known', '2026-03-10');
  assert.throws(() => parseBackup(backup));
});
test('Los campos no pertenecientes al espacio no se incluyen en la copia', () => {
  const workspace = createWorkspace();
  workspace.unrelated = 'discard';
  workspace.cards[0].extra = 'discard';
  const backup = createBackup(workspace);
  assert.equal('unrelated' in backup.workspace, false);
  assert.equal('extra' in backup.workspace.cards[0], false);
});
test('El estado inicial es independiente entre espacios', () => {
  const first = createWorkspace(),
    second = createWorkspace();
  first.cards[0].answer = 'Otra respuesta';
  first.progress[first.cards[0].id] = schedule(undefined, 'known', '2026-03-10');
  first.study.topic = 'Java';
  assert.notEqual(first.cards[0].answer, second.cards[0].answer);
  assert.deepEqual(second.progress, {});
  assert.equal(second.study.topic, null);
});
test('La restauración migra el ambiente anterior y valida las preferencias', () => {
  const workspace = createWorkspace();
  workspace.preferences.atmosphere = 'dusk';
  assert.equal(normalizeWorkspace(workspace).preferences.atmosphere, 'dawn');
  assert.throws(() => normalizeWorkspace({
    ...workspace,
    preferences: {}
  }));
});
test('Un espacio guardado con el formato de rondas se abre con el calendario vacío', () => {
  const current = createWorkspace();
  const legacy = {
    cards: current.cards,
    session: {
      queue: current.cards.slice(1).map(card => card.id),
      known: [current.cards[0].id],
      reviews: 2,
      revealed: true,
      total: current.cards.length
    },
    diagrams: [],
    preferences: current.preferences
  };
  const migrated = normalizeWorkspace(legacy);
  assert.deepEqual(migrated.progress, {});
  assert.deepEqual(migrated.study, {
    topic: null,
    section: null,
    table: null
  });
  assert.equal('session' in migrated, false);
  assert.deepEqual(parseBackup({
    format: 'onhands-study',
    version: 1,
    workspace: legacy
  }), migrated);
});
test('Un espacio puede quedarse sin tarjetas y olvida un tema que ya no existe', () => {
  const workspace = createWorkspace();
  workspace.study.topic = 'Tema borrado';
  assert.equal(normalizeWorkspace(workspace).study.topic, null);
  workspace.cards = [];
  assert.deepEqual(normalizeWorkspace(workspace).cards, []);
  workspace.progress = {
    fantasma: schedule(undefined, 'known', '2026-03-10')
  };
  assert.throws(() => normalizeWorkspace(workspace));
});
test('Cada guardado crea una nueva revisión con una copia validada', () => {
  const workspace = createWorkspace();
  const first = nextWorkspaceRecord(null, workspace, 0);
  const second = nextWorkspaceRecord(first, workspace, 1);
  assert.equal(first.revision, 1);
  assert.equal(second.revision, 2);
  workspace.cards[0].answer = 'Changed';
  assert.notEqual(second.workspace.cards[0].answer, workspace.cards[0].answer);
});
test('Una pestaña desactualizada no sobrescribe la revisión más reciente', () => {
  const current = nextWorkspaceRecord(null, createWorkspace(), 0);
  assert.throws(() => nextWorkspaceRecord(current, createWorkspace(), 0), WorkspaceConflictError);
  assert.equal(current.revision, 1);
});
test('Un guardado inválido no cambia el registro anterior', () => {
  const current = nextWorkspaceRecord(null, createWorkspace(), 0);
  const previous = structuredClone(current);
  assert.throws(() => nextWorkspaceRecord(current, {
    cards: []
  }, 1));
  assert.deepEqual(current, previous);
  assert.throws(() => nextWorkspaceRecord({
    ...current,
    version: 2
  }, createWorkspace(), 1));
});
test('El repositorio comunica el bloqueo del almacenamiento', async () => {
  const store = createWorkspaceStore(undefined);
  await assert.rejects(store.load());
  await assert.rejects(store.save(createWorkspace()));
});
