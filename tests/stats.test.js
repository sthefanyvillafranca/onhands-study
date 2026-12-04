import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_DAYS,
  validHistory,
  normalizeHistory,
  recordAnswer,
  streak,
  activity,
  accuracy,
  forecast,
  maturity,
  topicStats,
  niceMax
} from '../src/core/stats.js';
import {
  addDays,
  schedule
} from '../src/core/study.js';
import {
  createWorkspace,
  normalizeWorkspace,
  createBackup,
  parseBackup
} from '../src/core/workspace.js';

const DAY = '2026-12-04';
const day = offset => addDays(DAY, offset);
const entry = (answers, known = answers, fresh = 0) => ({
  answers,
  known,
  fresh
});

test('Cada respuesta suma al día, sin tocar el historial anterior', () => {
  const empty = {};
  let history = recordAnswer(empty, DAY, 'known', true);
  history = recordAnswer(history, DAY, 'review', false);
  history = recordAnswer(history, DAY, 'known', false);
  assert.deepEqual(history, {
    [DAY]: {
      answers: 3,
      known: 2,
      fresh: 1
    }
  });
  assert.deepEqual(empty, {});
  assert.equal(validHistory(history), true);
});

test('El historial olvida los días más antiguos que el límite', () => {
  const history = recordAnswer({
    [day(-HISTORY_DAYS - 5)]: entry(4),
    [day(-10)]: entry(2)
  }, DAY, 'known', false);
  assert.deepEqual(Object.keys(history).sort(), [day(-10), DAY]);
});

test('La racha cuenta días seguidos y aguanta hasta que termine el día', () => {
  const history = {
    [day(-3)]: entry(5),
    [day(-2)]: entry(1),
    [day(-1)]: entry(8)
  };
  assert.deepEqual(streak(history, DAY), {
    days: 3,
    today: false
  });
  assert.deepEqual(streak({
    ...history,
    [DAY]: entry(2)
  }, DAY), {
    days: 4,
    today: true
  });
  assert.deepEqual(streak(history, day(1)), {
    days: 0,
    today: false
  });
  assert.deepEqual(streak({
    [day(-5)]: entry(3),
    [DAY]: entry(0)
  }, DAY), {
    days: 0,
    today: false
  });
});

test('La actividad devuelve un día por columna, con ceros donde no hubo repaso', () => {
  const series = activity({
    [day(-1)]: entry(6, 4),
    [DAY]: entry(2)
  }, DAY, 5);
  assert.deepEqual(series.map(item => item.day), [day(-4), day(-3), day(-2), day(-1), DAY]);
  assert.deepEqual(series.map(item => item.answers), [0, 0, 0, 6, 2]);
  assert.equal(series[3].known, 4);
});

test('El acierto se calcula sobre la ventana pedida y no inventa un porcentaje sin datos', () => {
  const history = {
    [day(-40)]: entry(100, 0),
    [day(-2)]: entry(8, 6),
    [DAY]: entry(2, 2)
  };
  assert.deepEqual(accuracy(history, DAY, 30), {
    answers: 10,
    known: 8,
    rate: 80
  });
  assert.equal(accuracy({}, DAY).rate, null);
});

test('La previsión junta lo atrasado con hoy y reparte el resto por días', () => {
  const at = due => ({
    ...schedule(undefined, 'known', '2026-11-01'),
    due
  });
  const progress = {
    a: at(day(-6)),
    b: at(DAY),
    c: at(day(1)),
    d: at(day(1)),
    e: at(day(30))
  };
  assert.deepEqual(forecast(progress, DAY, 4).map(item => item.due), [2, 2, 0, 0]);
  assert.equal(forecast(progress, DAY, 4)[1].day, day(1));
});

test('El resumen por tema pone delante lo que más se olvida', () => {
  const card = (id, topic) => ({
    id,
    topic,
    question: 'p',
    answer: 'r'
  });
  const cards = [card('a', 'Java'), card('b', 'Java'), card('c', 'SQL'), card('d', 'SQL'), card('e', 'Redes')];
  const known = schedule(undefined, 'known', DAY);
  const progress = {
    a: known,
    c: {
      ...known,
      lapses: 3
    },
    d: {
      ...known,
      interval: 30
    }
  };
  assert.deepEqual(maturity(cards, progress), {
    total: 5,
    fresh: 2,
    learning: 2,
    learned: 1
  });
  const stats = topicStats(cards, progress);
  assert.deepEqual(stats.map(topic => topic.name), ['SQL', 'Java', 'Redes']);
  assert.deepEqual([stats[0].lapses, stats[0].started, stats[0].learned, stats[0].total], [3, 2, 1, 2]);
  assert.equal(stats[2].started, 0);
});

test('El eje de un gráfico termina en un número redondo', () => {
  assert.deepEqual([0, 3, 5, 10, 11, 37, 130, 999].map(niceMax), [4, 4, 5, 10, 15, 40, 150, 1000]);
});

test('El historial guardado rechaza valores imposibles', () => {
  assert.equal(validHistory({}), true);
  assert.equal(validHistory({
    [DAY]: entry(2, 3)
  }), false);
  assert.equal(validHistory({
    ayer: entry(1)
  }), false);
  assert.equal(validHistory({
    [DAY]: {
      answers: -1,
      known: 0,
      fresh: 0
    }
  }), false);
  assert.equal(validHistory([]), false);
  assert.deepEqual(normalizeHistory({
    [DAY]: {
      ...entry(2),
      extra: true
    }
  }), {
    [DAY]: entry(2)
  });
});

test('El espacio guarda el historial y abre los guardados que aún no lo tenían', () => {
  const workspace = createWorkspace();
  assert.deepEqual(workspace.history, {});
  workspace.history = recordAnswer({}, DAY, 'known', true);
  assert.deepEqual(parseBackup(JSON.parse(JSON.stringify(createBackup(workspace)))).history, workspace.history);
  const {
    history,
    ...older
  } = workspace;
  assert.deepEqual(normalizeWorkspace(older).history, {});
  assert.throws(() => normalizeWorkspace({
    ...workspace,
    history: {
      [DAY]: entry(1, 5)
    }
  }));
});
