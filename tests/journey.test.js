import test from 'node:test';
import assert from 'node:assert/strict';
import { tableJourney } from '../src/core/journey.js';
import { createTable, setList } from '../src/core/tables.js';
import { createGoal, toggleStep, setAchieved } from '../src/core/goals.js';
import { createList, toggleItem } from '../src/core/checklists.js';
import { createWorkspace, createBackup, parseBackup } from '../src/core/workspace.js';

const DAY = '2026-12-06';
const item = (id, group, done = false) => ({ id, group, text: `Paso ${id}`, done });
const makeTable = () => ({ ...createTable({ name: 'PSP' }, 'psp'), lists: [
  createList('Aprender hilos', [item('a', 'Fundamentos'), item('b', 'Fundamentos'), item('c', 'Coordinación')], 'threads')
] });
const makeState = () => ({ cards: [], diagrams: [], goals: [] });

test('Una mesa sin metas y una mesa con todos los pasos pendientes empiezan en cero', () => {
  const empty = tableJourney(createTable({ name: 'Vacía' }, 'empty'), makeState());
  assert.equal(empty.position, 0);
  assert.equal(empty.percent, 0);
  assert.equal(empty.complete, false);
  assert.equal(empty.total, 0);
  const pending = tableJourney(makeTable(), makeState());
  assert.equal(pending.position, 0);
  assert.equal(pending.percent, 0);
  assert.equal(pending.completed, 0);
  assert.equal(pending.total, 3);
  assert.deepEqual(pending.stages.map(stage => stage.title), ['Fundamentos', 'Coordinación']);
  assert.equal(pending.current.next, 'Paso a');
});

test('Marcar y desmarcar pasos mueve el personaje y conserva las etapas de la lista', () => {
  const table = makeTable();
  table.lists[0] = toggleItem(table.lists[0], 'a');
  let journey = tableJourney(table, makeState());
  assert.equal(journey.done, 1);
  assert.equal(journey.percent, 33);
  assert.equal(journey.position, .5);
  table.lists[0] = toggleItem(table.lists[0], 'b');
  journey = tableJourney(table, makeState());
  assert.equal(journey.position, 1);
  assert.equal(journey.completed, 1);
  assert.equal(journey.current.title, 'Coordinación');
  table.lists[0] = toggleItem(table.lists[0], 'a');
  assert.equal(tableJourney(table, makeState()).position, .5);
});

test('Hacer una etapa posterior cuenta, pero no cruza ni completa la primera pendiente', () => {
  const table = makeTable();
  table.lists[0] = toggleItem(table.lists[0], 'c');
  const journey = tableJourney(table, makeState());
  assert.equal(journey.done, 1);
  assert.equal(journey.completed, 1);
  assert.equal(journey.position, 0);
  assert.equal(journey.current.title, 'Fundamentos');
});

test('Cada mesa usa sus listas y solo sus postales elegidas o vinculadas por tema', () => {
  const state = makeState();
  state.cards = [{ id: 'card', topic: 'Hilos' }];
  state.goals = [
    createGoal({ title: 'Practicar', topic: 'Hilos' }, 'linked', DAY),
    setAchieved(createGoal({ title: 'Otra asignatura', topic: 'SQL' }, 'other', DAY), DAY)
  ];
  const table = { ...makeTable(), topics: ['Hilos'], goals: ['linked', 'missing'] };
  const other = { ...createTable({ name: 'AD', goals: ['other'] }, 'ad'), lists: [] };
  assert.equal(tableJourney(table, state).done, 0);
  assert.equal(tableJourney(table, state).stages.length, 3);
  assert.equal(tableJourney(other, state).percent, 100);
  table.goals = [];
  assert.equal(tableJourney(table, state).stages.at(-1).source, 'linked');
  table.topics = [];
  assert.equal(tableJourney(table, state).stages.length, 2);
});

test('Una postal cuenta sus paradas y su sello; una cumplida tiene todo su avance', () => {
  const table = createTable({ name: 'Metas', goals: ['goal'] }, 'goals');
  const state = makeState();
  let goal = createGoal({ title: 'Entregar práctica', steps: 'Diseñar\nRevisar' }, 'goal', DAY);
  state.goals = [toggleStep(toggleStep(goal, 0), 1)];
  assert.equal(tableJourney(table, state).percent, 66);
  assert.equal(tableJourney(table, state).current.next, 'Marcar la postal como cumplida');
  state.goals = [setAchieved(goal, DAY)];
  let journey = tableJourney(table, state);
  assert.equal(journey.done, 3);
  assert.equal(journey.complete, true);
  assert.equal(journey.percent, 100);
  state.goals = [setAchieved(state.goals[0], null)];
  assert.equal(tableJourney(table, state).percent, 0);
});

test('Completar todo llega al destino; añadir otra etapa vuelve a mostrar trabajo pendiente', () => {
  const table = makeTable();
  table.lists[0].items = table.lists[0].items.map(entry => ({ ...entry, done: true }));
  let journey = tableJourney(table, makeState());
  assert.equal(journey.position, 2);
  assert.equal(journey.complete, true);
  assert.equal(journey.current, null);
  table.lists.push(createList('Proyecto', [item('new', '')], 'project'));
  journey = tableJourney(table, makeState());
  assert.equal(journey.position, 2);
  assert.equal(journey.current.title, 'Proyecto');
  assert.equal(journey.complete, false);
  assert.equal(journey.percent, 75);
});

test('Un paso pendiente nunca redondea a 100% y las listas vacías no crean hitos', () => {
  const table = makeTable();
  table.lists = [createList('Larga', Array.from({ length: 200 }, (_, i) => item(String(i), '', i < 199)), 'long'), createList('Vacía', [], 'empty')];
  const journey = tableJourney(table, makeState());
  assert.equal(journey.percent, 99);
  assert.equal(journey.complete, false);
  assert.equal(journey.stages.length, 1);
});

test('El recorrido se restaura con la copia existente sin guardar ni modificar datos adicionales', () => {
  const state = createWorkspace();
  state.tables = [makeTable()];
  state.tables = setList(state.tables, 'psp', toggleItem(state.tables[0].lists[0], 'a'));
  const before = JSON.stringify(state);
  const journey = tableJourney(state.tables[0], state);
  assert.equal(JSON.stringify(state), before);
  const restored = parseBackup(JSON.parse(JSON.stringify(createBackup(state))));
  assert.deepEqual(tableJourney(restored.tables[0], restored), journey);
});
