// El modelo de tu memoria: una regresión logística que aprende, de tu registro de repasos, la
// probabilidad de que recuerdes una tarjeta. Se entrena en tu navegador con descenso de gradiente
// (lo mismo que en el módulo de regresión) y se evalúa con pérdida logarítmica en tus repasos más
// recientes, que el modelo no ha visto al entrenar. Funciones puras y deterministas.
import {
  daysBetween
} from './study.js';

export const MIN_REVIEWS = 40;
// Para aprender cuándo olvidas hacen falta también algunos olvidos (y algunos aciertos).
export const MIN_EACH = 5;
// Un tema entra en el modelo cuando tiene repasos suficientes para decir algo de él.
export const TOPIC_MIN = 8;
export const ITERATIONS = 400;
const RATE = .5;
const LAMBDA = .02;
const EPSILON = 1e-6;

// Lo que el modelo mira de cada repaso, con su nombre para explicarlo.
export const FEATURES = [{
  key: 'elapsed',
  label: 'Días sin repasarla'
}, {
  key: 'overdue',
  label: 'Retraso frente a su intervalo'
}, {
  key: 'interval',
  label: 'Intervalo que llevaba'
}, {
  key: 'first',
  label: 'Es la primera vez'
}, {
  key: 'reps',
  label: 'Aciertos seguidos'
}, {
  key: 'lapses',
  label: 'Olvidos anteriores'
}];

// Tres momentos de una tarjeta para dibujar cómo se olvida con el paso de los días.
export const PROFILES = [{
  key: 'fresh',
  label: 'Recién aprendida',
  interval: 1,
  reps: 1,
  lapses: 0
}, {
  key: 'growing',
  label: 'Con varios aciertos',
  interval: 7,
  reps: 3,
  lapses: 0
}, {
  key: 'learned',
  label: 'Consolidada',
  interval: 30,
  reps: 5,
  lapses: 0
}];

const sigmoid = z => 1 / (1 + Math.exp(-z));
const clamp = p => Math.min(1 - EPSILON, Math.max(EPSILON, p));
const logLoss = (p, y) => -(y ? Math.log(clamp(p)) : Math.log(1 - clamp(p)));

// Las cifras de un repaso: el tiempo y los intervalos van en logaritmo, porque olvidar entre el
// día 1 y el 2 pesa mucho más que entre el 30 y el 31. Además, el tiempo comparado con el
// intervalo: una tarjeta con intervalo de un mes apenas se resiente en tres días; una de un día, sí.
export function featuresOf({
  elapsed,
  interval,
  reps,
  lapses
}) {
  return [Math.log1p(elapsed ?? 0), Math.log1p((elapsed ?? 0) / (1 + interval)), Math.log1p(interval), elapsed === null ?
    1 : 0, Math.min(reps, 12), Math.min(lapses, 12)
  ];
}

// Entrena con descenso de gradiente sobre las cifras estandarizadas (media 0, desviación 1) y
// una regularización suave que evita conclusiones fuertes con pocos datos.
function fit(rows, topics, {
  iterations = ITERATIONS,
  record = false
} = {}) {
  const size = FEATURES.length;
  const mean = Array(size).fill(0),
    spread = Array(size).fill(0);
  for (const row of rows) row.x.forEach((value, index) => {
    mean[index] += value / rows.length;
  });
  for (const row of rows) row.x.forEach((value, index) => {
    spread[index] += (value - mean[index]) ** 2 / rows.length;
  });
  const scale = spread.map(value => Math.sqrt(value) || 1);
  const encode = row => [...row.x.map((value, index) => (value - mean[index]) / scale[index]), ...topics.map(topic => row
    .topic === topic ? 1 : 0)];
  const data = rows.map(row => ({
    x: encode(row),
    y: row.y ? 1 : 0
  }));
  const rate = data.reduce((sum, row) => sum + row.y, 0) / data.length;
  const weights = Array(size + topics.length).fill(0);
  let bias = Math.log(clamp(rate) / (1 - clamp(rate)));
  const losses = [];
  for (let step = 0; step < iterations; step++) {
    const gradient = Array(weights.length).fill(0);
    let gradientBias = 0,
      loss = 0;
    for (const row of data) {
      let z = bias;
      for (let index = 0; index < weights.length; index++) z += weights[index] * row.x[index];
      const p = sigmoid(z);
      const error = p - row.y;
      for (let index = 0; index < weights.length; index++) gradient[index] += error * row.x[index];
      gradientBias += error;
      if (record) loss += logLoss(p, row.y);
    }
    if (record && (step % 10 === 0 || step === iterations - 1)) losses.push({
      step,
      loss: loss / data.length
    });
    for (let index = 0; index < weights.length; index++) weights[index] -= RATE * (gradient[index] / data.length + LAMBDA *
      weights[index]);
    bias -= RATE * gradientBias / data.length;
  }
  return {
    topics,
    mean,
    scale,
    weights,
    bias,
    rate,
    losses
  };
}

function predictRaw(model, x, topic) {
  let z = model.bias;
  x.forEach((value, index) => {
    z += model.weights[index] * (value - model.mean[index]) / model.scale[index];
  });
  const topicIndex = model.topics.indexOf(topic);
  if (topicIndex >= 0) z += model.weights[FEATURES.length + topicIndex];
  return sigmoid(z);
}

// Cuando el modelo dice «alrededor del 70 %», ¿aciertas de verdad un 70 %? Cinco franjas.
function calibration(model, rows) {
  const bins = Array.from({
    length: 5
  }, (_, index) => ({
    from: index / 5,
    to: (index + 1) / 5,
    count: 0,
    predicted: 0,
    actual: 0
  }));
  for (const row of rows) {
    const p = predictRaw(model, row.x, row.topic);
    const bin = bins[Math.min(4, Math.floor(p * 5))];
    bin.count++;
    bin.predicted += p;
    bin.actual += row.y ? 1 : 0;
  }
  return bins.filter(bin => bin.count).map(bin => ({
    from: bin.from,
    to: bin.to,
    count: bin.count,
    predicted: bin.predicted / bin.count,
    actual: bin.actual / bin.count
  }));
}

// Entrena el modelo con tu registro. Si aún no hay datos suficientes, dice cuántos faltan.
// La evaluación es honesta: se entrena con el 75 % más antiguo y se mide en el 25 % más reciente;
// después se vuelve a entrenar con todo para predecir.
export function trainMemory(reviews, cards, {
  iterations = ITERATIONS
} = {}) {
  const known = reviews.filter(review => review.known).length;
  const status = {
    reviews: reviews.length,
    known,
    forgotten: reviews.length - known
  };
  if (reviews.length < MIN_REVIEWS || known < MIN_EACH || status.forgotten < MIN_EACH) return {
    ready: false,
    ...status,
    missing: {
      reviews: Math.max(0, MIN_REVIEWS - reviews.length),
      known: Math.max(0, MIN_EACH - known),
      forgotten: Math.max(0, MIN_EACH - status.forgotten)
    }
  };
  const topicOf = new Map(cards.map(card => [card.id, card.topic]));
  const rows = reviews.map(review => ({
    x: featuresOf(review),
    y: review.known,
    topic: topicOf.get(review.card) ?? null
  }));
  const counts = new Map();
  for (const row of rows)
    if (row.topic !== null) counts.set(row.topic, (counts.get(row.topic) ?? 0) + 1);
  const topics = [...counts].filter(([, count]) => count >= TOPIC_MIN).map(([name]) => name).sort((a, b) => a
    .localeCompare(b, 'es'));

  const split = Math.max(1, Math.min(rows.length - 10, Math.floor(rows.length * .75)));
  const train = rows.slice(0, split),
    test = rows.slice(split);
  const trial = fit(train, topics, {
    iterations
  });
  const loss = test.reduce((sum, row) => sum + logLoss(predictRaw(trial, row.x, row.topic), row.y), 0) / test.length;
  const baseline = test.reduce((sum, row) => sum + logLoss(trial.rate, row.y), 0) / test.length;
  const hits = test.filter(row => (predictRaw(trial, row.x, row.topic) >= .5) === row.y).length;
  const model = fit(rows, topics, {
    iterations,
    record: true
  });
  return {
    ready: true,
    ...status,
    model,
    validation: {
      size: test.length,
      loss,
      baseline,
      // Cuánto mejora frente a adivinar siempre tu tasa media de aciertos.
      gain: baseline > 0 ? (baseline - loss) / baseline : 0,
      accuracy: hits / test.length,
      bins: calibration(trial, test)
    },
    effects: FEATURES.map((feature, index) => ({
      ...feature,
      weight: model.weights[index]
    })),
    topicEffects: topics.map((name, index) => ({
      name,
      weight: model.weights[FEATURES.length + index]
    })).sort((a, b) => a.weight - b.weight)
  };
}

// La probabilidad de recordar hoy una tarjeta, según su calendario.
export function predictRecall(model, card, entry, day) {
  return predictRaw(model, featuresOf({
    elapsed: entry ? Math.max(0, daysBetween(entry.last, day)) : null,
    interval: entry?.interval ?? 0,
    reps: entry?.reps ?? 0,
    lapses: entry?.lapses ?? 0
  }), card.topic);
}

// La curva de olvido de una tarjeta típica en cierto momento: la probabilidad de recordarla a
// medida que pasan los días sin repasarla.
export function forgettingCurve(model, profile, days = 30) {
  return Array.from({
    length: days + 1
  }, (_, elapsed) => ({
    day: elapsed,
    recall: predictRaw(model, featuresOf({
      elapsed,
      interval: profile.interval,
      reps: profile.reps,
      lapses: profile.lapses
    }), null)
  }));
}

// Cuántos días aguanta por encima de cierto umbral (por defecto, el 90 %). null si nunca baja en
// el periodo mirado; 0 si ya empieza por debajo.
export function daysAbove(curve, threshold = .9) {
  const index = curve.findIndex(point => point.recall < threshold);
  return index === -1 ? null : Math.max(0, index - 1);
}

// El entrenamiento se repite solo cuando cambia el registro o las tarjetas.
const cache = new WeakMap();
export function memoryFor(reviews, cards) {
  const hit = cache.get(reviews);
  if (hit && hit.cards === cards && hit.count === cards.length) return hit.result;
  const result = trainMemory(reviews, cards);
  cache.set(reviews, {
    cards,
    count: cards.length,
    result
  });
  return result;
}
