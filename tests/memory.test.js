import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reviewOf,
  logReview,
  validReviews,
  withoutCards,
  MAX_REVIEWS
} from '../src/core/reviews.js';
import {
  trainMemory,
  predictRecall,
  forgettingCurve,
  daysAbove,
  memoryFor,
  PROFILES,
  MIN_REVIEWS
} from '../src/core/memory.js';
import {
  schedule,
  planDay,
  addDays,
  daysBetween
} from '../src/core/study.js';
import {
  createWorkspace,
  normalizeWorkspace
} from '../src/core/workspace.js';

// Un generador de azar con semilla: la misma simulación da siempre los mismos repasos.
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 >>> 0;
    let t = state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Un estudiante simulado que olvida como una curva exponencial: cuanto más largo el intervalo
// que lleva una tarjeta, más despacio la olvida; las de «Difícil» se olvidan el doble de rápido y cada olvido
// (hasta tres) la debilita un poco.
function simulate({
  cards = 60,
  days = 120,
  seed = 7
} = {}) {
  const random = seeded(seed);
  const deck = Array.from({
    length: cards
  }, (_, index) => ({
    id: `c${index}`,
    topic: index % 2 ? 'Difícil' : 'Fácil',
    question: `¿${index}?`,
    answer: 'r'
  }));
  let progress = {},
    reviews = [];
  const answer = (card, day, chance) => {
    const known = random() < chance;
    reviews = logReview(reviews, reviewOf(card.id, progress[card.id], known, day));
    progress = {
      ...progress,
      [card.id]: schedule(progress[card.id], known ? 'known' : 'review', day)
    };
    return known;
  };
  for (let index = 0; index < days; index++) {
    const day = addDays('2026-01-01', index);
    for (const id of planDay(deck, progress, day).queue) {
      const card = deck.find(item => item.id === id);
      const entry = progress[id];
      const stability = entry ? 2 * (1 + entry.interval) ** 1.1 * .85 ** Math.min(entry.lapses, 3) * (card.topic === 'Difícil' ? .5 :
        1) : null;
      const chance = entry ? Math.exp(-daysBetween(entry.last, day) / stability) : .35;
      if (!answer(card, day, chance)) answer(card, day, .85);
    }
  }
  return {
    cards: deck,
    reviews,
    progress
  };
}

test('Cada repaso guarda lo que se sabía de la tarjeta justo antes de responder', () => {
  assert.deepEqual(reviewOf('a', undefined, false, '2026-12-04'), {
    card: 'a',
    day: '2026-12-04',
    known: false,
    elapsed: null,
    interval: 0,
    reps: 0,
    lapses: 0
  });
  const entry = schedule(schedule(undefined, 'known', '2026-12-01'), 'known', '2026-12-02');
  assert.deepEqual(reviewOf('a', entry, true, '2026-12-05'), {
    card: 'a',
    day: '2026-12-05',
    known: true,
    elapsed: 3,
    interval: 3,
    reps: 2,
    lapses: 0
  });
});

test('El registro tiene un límite, se valida y olvida las tarjetas borradas', () => {
  const row = reviewOf('a', undefined, true, '2026-12-04');
  let reviews = [];
  for (let index = 0; index < MAX_REVIEWS + 5; index++) reviews = logReview(reviews, {
    ...row,
    card: `c${index}`
  });
  assert.equal(reviews.length, MAX_REVIEWS);
  assert.equal(reviews[0].card, 'c5');
  assert.equal(validReviews(reviews), true);
  assert.equal(validReviews([{
    ...row,
    known: 'sí'
  }]), false);
  assert.equal(validReviews([{
    ...row,
    elapsed: -1
  }]), false);
  assert.deepEqual(withoutCards([row, {
    ...row,
    card: 'b'
  }], new Set(['a'])).map(item => item.card), ['b']);
});

test('Un espacio anterior al registro empieza con él vacío; uno dañado se rechaza', () => {
  const {
    reviews,
    ...older
  } = createWorkspace();
  assert.deepEqual(normalizeWorkspace(older).reviews, []);
  assert.throws(() => normalizeWorkspace({
    ...createWorkspace(),
    reviews: [{
      card: 'x'
    }]
  }), /registro de repasos/);
});

test('Sin datos suficientes el modelo no se entrena y dice cuánto falta', () => {
  const few = Array.from({
    length: 12
  }, (_, index) => reviewOf(`c${index}`, undefined, index % 2 === 0, '2026-12-04'));
  const result = trainMemory(few, []);
  assert.equal(result.ready, false);
  assert.equal(result.missing.reviews, MIN_REVIEWS - 12);
  const allKnown = Array.from({
    length: 60
  }, (_, index) => reviewOf(`c${index}`, undefined, true, '2026-12-04'));
  const lucky = trainMemory(allKnown, []);
  assert.equal(lucky.ready, false);
  assert.equal(lucky.missing.forgotten, 5);
});

test('Con un estudiante simulado, el modelo aprende cómo olvida y predice mejor que adivinar', () => {
  const {
    cards,
    reviews
  } = simulate();
  assert.ok(reviews.length > 300, `${reviews.length} repasos`);
  const result = trainMemory(reviews, cards);
  assert.equal(result.ready, true);
  // Mejor que decir siempre la tasa media de aciertos, en repasos que no vio al entrenar.
  assert.ok(result.validation.loss < result.validation.baseline, JSON.stringify(result.validation));
  const effect = key => result.effects.find(item => item.key === key).weight;
  assert.ok(effect('elapsed') < 0, 'el tiempo sin repasar hace olvidar');
  assert.ok(effect('interval') > 0, 'un intervalo largo protege');
  // El tema difícil sale como el que más cuesta.
  assert.equal(result.topicEffects[0].name, 'Difícil');
  // Y la pérdida baja mientras aprende.
  assert.ok(result.model.losses.at(-1).loss < result.model.losses[0].loss);
});

test('Las curvas de olvido bajan con los días y una tarjeta consolidada aguanta más', () => {
  const {
    cards,
    reviews
  } = simulate();
  const {
    model
  } = trainMemory(reviews, cards);
  const [fresh, , learned] = PROFILES.map(profile => forgettingCurve(model, profile, 30));
  for (const curve of [fresh, learned]) {
    assert.equal(curve.length, 31);
    assert.ok(curve.every((point, index) => index === 0 || point.recall <= curve[index - 1].recall + 1e-9));
  }
  assert.ok(learned[10].recall > fresh[10].recall);
  assert.equal(daysAbove([{
    day: 0,
    recall: .95
  }, {
    day: 1,
    recall: .92
  }, {
    day: 2,
    recall: .85
  }]), 1);
  assert.equal(daysAbove([{
    day: 0,
    recall: .99
  }]), null);
});

test('Predice cada tarjeta según su calendario, siempre igual y sin repetir el entrenamiento', () => {
  const {
    cards,
    reviews,
    progress
  } = simulate();
  const first = trainMemory(reviews, cards);
  const second = trainMemory(reviews, cards);
  assert.deepEqual(first.model.weights, second.model.weights);
  const card = cards[0];
  const entry = progress[card.id];
  const soon = predictRecall(first.model, card, entry, entry.last);
  const late = predictRecall(first.model, card, entry, addDays(entry.last, 60));
  assert.ok(soon > late && soon < 1 && late > 0);
  assert.equal(memoryFor(reviews, cards), memoryFor(reviews, cards));
});
