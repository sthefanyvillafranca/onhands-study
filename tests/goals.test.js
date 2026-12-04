import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_STEPS,
  validGoals,
  normalizeGoal,
  createGoal,
  updateGoal,
  toggleStep,
  setAchieved,
  goalProgress,
  sortGoals,
  countdown,
  formatDay
} from '../src/core/goals.js';
import {
  createWorkspace,
  normalizeWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';

const DAY = '2026-12-04';
const fields = {
  title: '  Terminar el TFG  ',
  area: 'Universidad',
  kind: 'proyecto',
  due: '2027-06-20',
  message: 'Lo conseguiste. Mereció la pena.',
  color: 'mint',
  steps: 'Elegir tema\n\nEscribir el índice\nElegir tema\nEntregar'
};

test('Una postal nueva guarda la meta limpia y lista para guardarse', () => {
  const goal = createGoal(fields, 'g1', DAY);
  assert.equal(goal.title, 'Terminar el TFG');
  assert.equal(goal.created, DAY);
  assert.equal(goal.achieved, null);
  assert.deepEqual(goal.steps.map(step => step.text), ['Elegir tema', 'Escribir el índice', 'Entregar']);
  assert.ok(goal.steps.every(step => step.done === false));
  assert.equal(validGoals([goal]), true);
  assert.deepEqual(normalizeGoal({
    ...goal,
    extra: 'fuera'
  }), goal);
});

test('Sin destino o con una fecha imposible no hay postal', () => {
  assert.throws(() => createGoal({
    ...fields,
    title: '   '
  }, 'g1', DAY));
  assert.throws(() => createGoal({
    ...fields,
    due: '2027-02-30'
  }, 'g1', DAY));
  const loose = createGoal({
    title: 'Aprender SQL',
    kind: 'otra cosa',
    color: 'rojo'
  }, 'g2', DAY);
  assert.equal(loose.due, null);
  assert.equal(loose.kind, 'estudio');
  assert.equal(loose.color, 'peach');
  assert.deepEqual(loose.steps, []);
});

test('Las paradas tienen un máximo y al editar conservan su marca si no cambian', () => {
  const many = createGoal({
    ...fields,
    steps: Array.from({
      length: 10
    }, (_, index) => `Parada ${index}`).join('\n')
  }, 'g1', DAY);
  assert.equal(many.steps.length, MAX_STEPS);
  let goal = toggleStep(createGoal(fields, 'g1', DAY), 1);
  assert.deepEqual(goalProgress(goal), {
    done: 1,
    total: 3
  });
  goal = updateGoal(goal, {
    ...fields,
    title: 'Entregar el TFG',
    steps: 'Escribir el índice\nRevisar con la tutora'
  });
  assert.equal(goal.title, 'Entregar el TFG');
  assert.equal(goal.created, DAY);
  assert.deepEqual(goal.steps, [{
    text: 'Escribir el índice',
    done: true
  }, {
    text: 'Revisar con la tutora',
    done: false
  }]);
});

test('Cumplir una meta la sella con la fecha y se puede reabrir', () => {
  const goal = createGoal(fields, 'g1', DAY);
  const sealed = setAchieved(goal, '2027-06-18');
  assert.equal(sealed.achieved, '2027-06-18');
  assert.equal(goal.achieved, null);
  assert.equal(setAchieved(sealed, null).achieved, null);
  assert.equal(validGoals([sealed]), true);
});

test('En camino van primero las fechas más cercanas; las cumplidas, la más reciente', () => {
  const make = (id, due, created, achieved = null) => ({
    ...createGoal({
      ...fields,
      due
    }, id, created),
    achieved
  });
  const goals = [make('sin-fecha', null, '2026-01-01'), make('lejos', '2028-01-01', DAY), make('cerca', '2027-01-01', DAY),
    make('vieja', '2026-01-01', DAY, '2026-02-01'), make('reciente', '2026-01-01', DAY, '2026-11-01')
  ];
  const sorted = sortGoals(goals);
  assert.deepEqual(sorted.pending.map(goal => goal.id), ['cerca', 'lejos', 'sin-fecha']);
  assert.deepEqual(sorted.achieved.map(goal => goal.id), ['reciente', 'vieja']);
});

test('El tiempo que falta se cuenta con palabras', () => {
  const at = due => countdown({
    due
  }, DAY);
  assert.equal(at(null), 'sin fecha');
  assert.equal(at(DAY), 'es hoy');
  assert.equal(at('2026-12-05'), 'es mañana');
  assert.equal(at('2026-12-03'), 'era ayer');
  assert.equal(at('2026-12-10'), 'faltan 6 días');
  assert.equal(at('2027-01-01'), 'faltan 4 semanas');
  assert.equal(at('2027-06-20'), 'faltan 7 meses');
  assert.equal(at('2026-11-24'), 'era hace 10 días');
  assert.match(formatDay('2027-06-20'), /20 jun\.? 2027/);
});

test('Las postales guardadas rechazan valores imposibles e identificadores repetidos', () => {
  const goal = createGoal(fields, 'g1', DAY);
  assert.equal(validGoals([]), true);
  assert.equal(validGoals([goal, goal]), false);
  assert.equal(validGoals([{
    ...goal,
    kind: 'viaje'
  }]), false);
  assert.equal(validGoals([{
    ...goal,
    due: 'pronto'
  }]), false);
  assert.equal(validGoals([{
    ...goal,
    steps: [{
      text: '',
      done: false
    }]
  }]), false);
  assert.equal(validGoals('nada'), false);
});

test('El espacio guarda las postales y abre los guardados que aún no las tenían', () => {
  const workspace = createWorkspace();
  assert.deepEqual(workspace.goals, []);
  workspace.goals.push(toggleStep(createGoal(fields, 'g1', DAY), 0));
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(workspace))));
  assert.deepEqual(restored.goals, workspace.goals);
  const {
    goals,
    ...older
  } = workspace;
  assert.deepEqual(normalizeWorkspace(older).goals, []);
  assert.throws(() => normalizeWorkspace({
    ...workspace,
    goals: [{
      id: 'rota'
    }]
  }));
});
