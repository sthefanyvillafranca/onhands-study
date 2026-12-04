import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEW_PER_DAY,
  EASE,
  MAX_INTERVAL,
  localDay,
  isDay,
  addDays,
  daysBetween,
  schedule,
  validProgress,
  topicsOf,
  planDay,
  summarize,
  createSession,
  revealCard,
  gradeCard,
  undoGrade,
  intervalLabel,
  dueLabel
} from '../src/core/study.js';

const DAY = '2026-03-10';
const card = (id, topic = 'Java') => ({
  id,
  topic,
  question: `¿${id}?`,
  answer: id
});
const cards = ['a', 'b', 'c', 'd', 'e'].map(id => card(id));
const answer = (session, progress, grade, day = DAY) => gradeCard(revealCard(session), progress, grade, day);

test('Las fechas se calculan sin depender de la hora ni del cambio de horario', () => {
  assert.equal(localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(addDays('2026-02-27', 3), '2026-03-02');
  assert.equal(addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(isDay('2026-02-30'), false);
  assert.equal(isDay('2026-2-3'), false);
  assert.equal(isDay('2026-02-03'), true);
});

test('Una tarjeta que se sabe se aleja: mañana, tres días y luego cada vez más', () => {
  let entry = schedule(undefined, 'known', DAY);
  assert.equal(entry.due, addDays(DAY, 1));
  assert.equal(entry.first, DAY);
  const intervals = [entry.interval];
  for (let i = 0; i < 4; i++) {
    entry = schedule(entry, 'known', entry.due);
    intervals.push(entry.interval);
  }
  assert.deepEqual(intervals.slice(0, 2), [1, 3]);
  assert.ok(intervals.every((value, index) => index === 0 || value > intervals[index - 1]));
  assert.ok(entry.ease > EASE.start && entry.ease <= EASE.max);
});

test('Fallar una tarjeta aprendida la deja para hoy y acorta sus pasos, una sola vez', () => {
  let entry = schedule(schedule(schedule(undefined, 'known', DAY), 'known', DAY), 'known', DAY);
  const before = entry.ease;
  entry = schedule(entry, 'review', '2026-04-01');
  assert.equal(entry.due, '2026-04-01');
  assert.equal(entry.interval, 0);
  assert.equal(entry.lapses, 1);
  assert.equal(entry.ease, Math.round((before - 0.2) * 100) / 100);
  const again = schedule(entry, 'review', '2026-04-01');
  assert.equal(again.lapses, 1);
  assert.equal(again.ease, entry.ease);
  assert.equal(schedule(again, 'known', '2026-04-01').due, '2026-04-02');
});

test('Fallar una tarjeta nueva no cuenta como olvido', () => {
  const entry = schedule(undefined, 'review', DAY);
  assert.equal(entry.lapses, 0);
  assert.equal(entry.ease, EASE.start);
  assert.equal(entry.due, DAY);
});

test('El intervalo y la facilidad tienen límites', () => {
  let entry = schedule(undefined, 'known', DAY);
  for (let i = 0; i < 30; i++) entry = schedule(entry, 'known', DAY);
  assert.equal(entry.interval, MAX_INTERVAL);
  assert.equal(entry.ease, EASE.max);
  for (let i = 0; i < 20; i++) entry = schedule(schedule(entry, 'review', DAY), 'known', DAY);
  assert.ok(entry.ease >= EASE.min);
  assert.throws(() => schedule(undefined, 'otra', DAY));
});

test('El plan del día pone delante lo más atrasado y limita las tarjetas nuevas', () => {
  const many = Array.from({
    length: 25
  }, (_, index) => card(`n${index}`));
  const progress = {
    n3: {
      ...schedule(undefined, 'known', '2026-03-01'),
      due: '2026-03-09'
    },
    n7: {
      ...schedule(undefined, 'known', '2026-03-01'),
      due: '2026-03-02'
    },
    n9: {
      ...schedule(undefined, 'known', '2026-03-01'),
      due: '2026-03-20'
    }
  };
  const plan = planDay(many, progress, DAY);
  assert.deepEqual(plan.queue.slice(0, 2), ['n7', 'n3']);
  assert.equal(plan.review, 2);
  assert.equal(plan.fresh, NEW_PER_DAY);
  assert.equal(plan.waitingNew, 25 - 3 - NEW_PER_DAY);
  assert.equal(plan.queue.includes('n9'), false);
});

test('Las nuevas ya vistas hoy consumen el cupo, también entre temas', () => {
  const mixed = [...Array.from({
    length: 8
  }, (_, index) => card(`j${index}`, 'Java')), ...Array.from({
    length: 8
  }, (_, index) => card(`s${index}`, 'SQL'))];
  let progress = {};
  for (let i = 0; i < 8; i++) progress[`j${i}`] = schedule(undefined, 'known', DAY);
  const plan = planDay(mixed, progress, DAY, {
    topic: 'SQL'
  });
  assert.equal(plan.fresh, NEW_PER_DAY - 8);
  assert.equal(plan.waitingNew, 8 - (NEW_PER_DAY - 8));
  assert.equal(planDay(mixed, progress, DAY, {
    topic: 'SQL',
    extraNew: 10
  }).fresh, 8);
  assert.equal(planDay(mixed, progress, addDays(DAY, 1), {
    topic: 'SQL'
  }).fresh, 8);
});

test('Una tarjeta oculta no se puede clasificar', () => {
  const session = createSession(['a', 'b']);
  const progress = {};
  const result = gradeCard(session, progress, 'known', DAY);
  assert.equal(result.session, session);
  assert.equal(result.progress, progress);
});

test('Acertar retira la tarjeta y la programa; el estado anterior no cambia', () => {
  const session = createSession(cards.map(c => c.id));
  const progress = {};
  const next = answer(session, progress, 'known');
  assert.equal(next.session.queue.length, 4);
  assert.equal(next.session.done, 1);
  assert.equal(next.session.revealed, false);
  assert.equal(next.progress.a.due, addDays(DAY, 1));
  assert.deepEqual(progress, {});
  assert.equal(session.queue.length, 5);
});

test('Repasar devuelve la tarjeta tras otras tres y sigue pendiente hoy', () => {
  const next = answer(createSession(cards.map(c => c.id)), {}, 'review');
  assert.equal(next.session.queue[3], 'a');
  assert.equal(next.session.reviews, 1);
  assert.equal(next.session.done, 0);
  assert.equal(next.progress.a.due, DAY);
  const single = answer(createSession(['a']), {}, 'review');
  assert.deepEqual(single.session.queue, ['a']);
});

test('Lo que queda pendiente reaparece al volver a abrir la sesión', () => {
  let state = {
    session: createSession(planDay(cards, {}, DAY).queue),
    progress: {}
  };
  state = answer(state.session, state.progress, 'known');
  state = answer(state.session, state.progress, 'review');
  const reopened = planDay(cards, state.progress, DAY);
  assert.equal(reopened.queue[0], 'b');
  assert.equal(reopened.queue.includes('a'), false);
  assert.equal(reopened.queue.length, 4);
  assert.deepEqual(planDay(cards, state.progress, addDays(DAY, 1)).queue.slice(0, 2), ['b', 'a']);
});

test('Deshacer devuelve la tarjeta revelada y su calendario anterior', () => {
  const session = createSession(['a', 'b']);
  const first = answer(session, {}, 'known');
  const undone = undoGrade(first.session, first.progress);
  assert.deepEqual(undone.session.queue, ['a', 'b']);
  assert.equal(undone.session.revealed, true);
  assert.equal(undone.session.done, 0);
  assert.deepEqual(undone.progress, {});
  assert.equal(undone.session.undo, null);
  const kept = {
    a: schedule(undefined, 'known', '2026-03-01')
  };
  const failed = answer(createSession(['a']), kept, 'review');
  assert.deepEqual(undoGrade(failed.session, failed.progress).progress, kept);
  const idle = createSession(['a']);
  assert.equal(undoGrade(idle, kept).session, idle);
});

test('La práctica libre no mueve el calendario', () => {
  const progress = {
    a: schedule(undefined, 'known', '2026-03-01')
  };
  const next = answer(createSession(['a', 'b'], 'free'), progress, 'known');
  assert.equal(next.progress, progress);
  assert.equal(next.session.done, 1);
  assert.equal(undoGrade(next.session, next.progress).progress, progress);
});

test('El resumen cuenta lo de hoy, lo hecho y lo consolidado', () => {
  const progress = {
    a: schedule(undefined, 'known', DAY),
    b: {
      ...schedule(undefined, 'known', '2026-01-01'),
      interval: 30,
      due: '2026-03-12'
    },
    c: {
      ...schedule(undefined, 'known', '2026-03-01'),
      due: DAY
    }
  };
  const summary = summarize(cards, progress, DAY);
  assert.equal(summary.total, 5);
  assert.equal(summary.review, 1);
  assert.equal(summary.fresh, 2);
  assert.equal(summary.due, 3);
  assert.equal(summary.doneToday, 1);
  assert.equal(summary.learned, 1);
  assert.equal(summary.nextDay, addDays(DAY, 1));
  assert.equal(summary.nextCount, 1);
  assert.equal(summarize(cards, progress, DAY, 'Otro').total, 0);
});

test('El progreso guardado rechaza tarjetas ajenas y valores imposibles', () => {
  const entry = schedule(undefined, 'known', DAY);
  assert.equal(validProgress({}, cards), true);
  assert.equal(validProgress({
    a: entry
  }, cards), true);
  assert.equal(validProgress({
    zzz: entry
  }, cards), false);
  assert.equal(validProgress({
    a: {
      ...entry,
      due: 'mañana'
    }
  }, cards), false);
  assert.equal(validProgress({
    a: {
      ...entry,
      ease: 9
    }
  }, cards), false);
  assert.equal(validProgress({
    a: {
      ...entry,
      interval: -1
    }
  }, cards), false);
  assert.equal(validProgress([], cards), false);
});

test('Los temas se listan en orden de aparición con su número de tarjetas', () => {
  assert.deepEqual(topicsOf([card('a', 'Java'), card('b', 'SQL'), card('c', 'Java')]), [{
    name: 'Java',
    count: 2
  }, {
    name: 'SQL',
    count: 1
  }]);
});

test('Los plazos se describen con palabras', () => {
  assert.equal(intervalLabel(0), 'hoy');
  assert.equal(intervalLabel(1), 'mañana');
  assert.equal(intervalLabel(3), 'en 3 días');
  assert.equal(intervalLabel(21), 'en 3 semanas');
  assert.equal(intervalLabel(90), 'en 3 meses');
  assert.equal(intervalLabel(365), 'en un año');
  assert.equal(dueLabel(undefined, DAY), 'nueva');
  assert.equal(dueLabel({
    due: '2026-03-01'
  }, DAY), 'hoy');
});
