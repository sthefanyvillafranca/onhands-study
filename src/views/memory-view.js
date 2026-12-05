import {
  icon,
  escapeHTML as esc
} from '../ui.js';
import {
  memoryFor,
  forgettingCurve,
  daysAbove,
  PROFILES,
  MIN_REVIEWS,
  ITERATIONS
} from '../core/memory.js';

// «Tu memoria», en Progreso: lo que el modelo ha aprendido de tus repasos y lo bien que predice.
// Colores comprobados con el validador de paletas sobre el fondo del panel (#3a2443): las curvas
// van de una tarjeta recién aprendida (más oscura) a una consolidada (más clara), como el brillo
// de las estrellas; las barras de peso usan dos polos, con la posición como segunda pista.
const STAGE_COLORS = {
  fresh: '#c7836b',
  growing: '#eab48c',
  learned: '#ffe4c0'
};
const HELPS = '#3fb39b',
  HURTS = '#e4744f';
const DAYS = 30;
const PHRASES = {
  fresh: 'una tarjeta recién aprendida',
  growing: 'una con varios aciertos',
  learned: 'una consolidada'
};

const number = (value, digits = 0) => new Intl.NumberFormat('es', {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits
}).format(value);
const percent = value => `${number(value * 100)} %`;
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const strength = weight => Math.abs(weight) > .5 ? 'mucho' : Math.abs(weight) > .15 ? 'algo' : 'poco';

function waiting(result) {
  const missing = [
    result.missing.reviews ? plural(result.missing.reviews, 'repaso más', 'repasos más') : '',
    result.missing.forgotten ? `${plural(result.missing.forgotten, 'olvido', 'olvidos')} (cuando marcas «Quiero repasarla»)` : '',
    result.missing.known ? plural(result.missing.known, 'acierto', 'aciertos') : ''
  ].filter(Boolean);
  const share = Math.min(1, result.reviews / MIN_REVIEWS);
  return `
    <div class="memory-wait">
      <div class="memory-meter" role="img" aria-label="${result.reviews} de ${MIN_REVIEWS} repasos"><i style="width:${share * 100}%"></i></div>
      <p><strong>${plural(result.reviews, 'repaso guardado', 'repasos guardados')}.</strong> Para aprender le faltan ${missing.join(', ')}.</p>
      <p class="tiny">Cada vez que repasas en «Estudiar» se guarda qué tarjeta era, cuántos días pasaron desde la vez anterior y si la sabías. Con eso aprenderá cuándo se te olvida cada cosa. Todo se queda en tu dispositivo.</p>
    </div>`;
}

// Las curvas de olvido: una línea por momento de la tarjeta, con nombre al final de cada una,
// rejilla discreta, una línea de referencia en el 90 % y un rótulo que sigue al ratón o al teclado.
function curveChart(curves) {
  const width = 640,
    height = 250,
    left = 44,
    right = 132,
    top = 14,
    bottom = 30;
  const x = day => left + day / DAYS * (width - left - right);
  const y = value => top + (1 - value) * (height - top - bottom);
  const path = points => points.map((point, index) => `${index ? 'L' : 'M'}${x(point.day).toFixed(1)} ${y(point.recall).toFixed(1)}`).join('');
  // Los nombres al final de cada línea se separan si caen demasiado juntos.
  const ends = curves.map(curve => ({
    ...curve,
    labelY: y(curve.points.at(-1).recall)
  })).sort((a, b) => a.labelY - b.labelY);
  for (let index = 1; index < ends.length; index++) ends[index].labelY = Math.max(ends[index].labelY, ends[index - 1]
    .labelY + 15);
  return `
    <div class="memory-chart">
      <svg viewBox="0 0 ${width} ${height}" class="curve-chart" role="img" tabindex="0" aria-label="Probabilidad de recordar una tarjeta según los días sin repasarla, para tres momentos de la tarjeta. Usa las flechas para recorrer los días." data-left="${left}" data-right="${right}" data-width="${width}">
        ${[0, .25, .5, .75, 1].map(value => `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(value)}" y2="${y(value)}"/><text class="axis" x="${left - 8}" y="${y(value) + 4}" text-anchor="end">${value * 100}%</text>`).join('')}
        <line class="reference" x1="${left}" x2="${width - right}" y1="${y(.9)}" y2="${y(.9)}"/>
        <text class="reference-label" x="${width - right + 6}" y="${y(.9) - 5}">90 %</text>
        ${[0, 7, 14, 21, 28].map(day => `<text class="axis" x="${x(day)}" y="${height - 10}" text-anchor="middle">${day ? `${day} d` : 'hoy'}</text>`).join('')}
        ${curves.map(curve => `<path class="curve" d="${path(curve.points)}" stroke="${curve.color}"/>`).join('')}
        ${ends.map(curve => `<text class="curve-label" x="${width - right + 8}" y="${curve.labelY + 4}">${esc(curve.label)}</text>`).join('')}
        <line class="crosshair" y1="${top}" y2="${height - bottom}" hidden/>
        ${curves.map(curve => `<circle class="crosshair-dot" r="4.5" fill="${curve.color}" data-curve="${curve.key}" hidden/>`).join('')}
        <rect class="curve-hit" x="${left}" y="${top}" width="${width - left - right}" height="${height - top - bottom}"/>
      </svg>
      <div class="chart-tip memory-tip" role="presentation" hidden></div>
    </div>`;
}

function effectBars(effects) {
  const max = Math.max(...effects.map(effect => Math.abs(effect.weight)), .01);
  return `
    <ul class="effect-bars">${effects.map(effect => {
      const helps = effect.weight >= 0;
      const share = Math.abs(effect.weight) / max * 50;
      const text = `${effect.label}: ${helps ? 'ayuda a recordar' : 'hace olvidar'} (${strength(effect.weight)}).`;
      return `<li aria-label="${esc(text)}">
        <span class="effect-name">${esc(effect.label)}</span>
        <span class="effect-track" aria-hidden="true"><i style="${helps ? 'left:50%' : `left:${50 - share}%`};width:${share}%;background:${helps ? HELPS : HURTS}"></i></span>
        <span class="effect-word" aria-hidden="true">${helps ? '+' : '−'} ${strength(effect.weight)}</span>
      </li>`;
    }).join('')}</ul>
    <p class="effect-legend" aria-hidden="true"><span><i style="background:${HURTS}"></i>hace olvidar</span><span><i style="background:${HELPS}"></i>ayuda a recordar</span></p>`;
}

// La pérdida bajando paso a paso mientras aprende: el descenso de gradiente, a la vista.
function lossChart(losses, baseline) {
  const width = 320,
    height = 90,
    pad = 6;
  const values = [...losses.map(point => point.loss), baseline];
  const low = Math.min(...values) * .95,
    high = Math.max(...values) * 1.02;
  const x = step => pad + step / (ITERATIONS - 1) * (width - pad * 2);
  const y = value => pad + (high - value) / (high - low) * (height - pad * 2);
  return `<svg viewBox="0 0 ${width} ${height}" class="loss-chart" role="img" aria-label="La pérdida al entrenar baja de ${number(losses[0].loss, 2)} a ${number(losses.at(-1).loss, 2)}.">
    <line class="reference" x1="${pad}" x2="${width - pad}" y1="${y(baseline)}" y2="${y(baseline)}"/>
    <path class="curve" stroke="${STAGE_COLORS.learned}" d="${losses.map((point, index) => `${index ? 'L' : 'M'}${x(point.step).toFixed(1)} ${y(point.loss).toFixed(1)}`).join('')}"/>
  </svg>`;
}

export function memorySection(state) {
  const result = memoryFor(state.reviews, state.cards);
  const head = `<header class="chart-head"><h2 id="memory-title">${icon('spark')} Tu memoria</h2><p>Un modelo de machine learning que aprende de tus repasos cuándo se te olvida cada tarjeta. Se entrena aquí, en tu navegador.</p></header>`;
  if (!result.ready) return `<section class="chart-card glass memory-card" aria-labelledby="memory-title">${head}${waiting(result)}</section>`;
  const {
    validation,
    model
  } = result;
  const curves = PROFILES.map(profile => ({
    ...profile,
    color: STAGE_COLORS[profile.key],
    points: forgettingCurve(model, profile, DAYS)
  }));
  const holds = curves.map(curve => ({
    key: curve.key,
    days: daysAbove(curve.points)
  }));
  const holdText = item => item.days === null ? `más de ${DAYS} días` : item.days === 0 ? 'ni un día' : plural(item.days,
    'día', 'días');
  const hardest = result.topicEffects.filter(topic => topic.weight < -.05).slice(0, 2);
  const easiest = result.topicEffects.filter(topic => topic.weight > .05).slice(-2).reverse();
  const rows = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30];
  return `
    <section class="chart-card glass memory-card" aria-labelledby="memory-title">
      ${head}
      <div class="memory-figures">
        <div><strong>${percent(validation.accuracy)}</strong><span>de acierto al predecir si sabrás una tarjeta</span></div>
        <div><strong>${validation.gain > 0 ? `${percent(validation.gain)} mejor` : 'Aún no mejora'}</strong><span>que adivinar con tu tasa media de aciertos</span></div>
        <div><strong>${number(result.reviews)}</strong><span>repasos de los que ha aprendido</span></div>
      </div>
      <div class="memory-grid">
        <div>
          <h3>Cómo se te olvida</h3>
          <ul class="curve-legend">${curves.map(curve => `<li><i style="background:${curve.color}"></i>${esc(curve.label)}</li>`).join('')}</ul>
          ${curveChart(curves)}
          <p class="memory-note">Cuánto se mantiene por encima del 90 %: ${holds.map(item => `${PHRASES[item.key]}, <strong>${holdText(item)}</strong>`).join('; ')}.</p>
          <details class="chart-table">
            <summary>Ver como tabla</summary>
            <table><thead><tr><th scope="col">Días sin repasarla</th>${curves.map(curve => `<th scope="col" class="numeric">${esc(curve.label)}</th>`).join('')}</tr></thead>
              <tbody>${rows.map(day => `<tr><th scope="row">${day}</th>${curves.map(curve => `<td class="numeric">${percent(curve.points[day].recall)}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>
          </details>
        </div>
        <div>
          <h3>Qué pesa más</h3>
          ${effectBars(result.effects)}
          ${hardest.length || easiest.length ? `<p class="memory-note">${hardest.length ? `Te cuesta más de lo normal: <strong>${hardest.map(topic => esc(topic.name)).join('</strong> y <strong>')}</strong>.` : ''} ${easiest.length ? `Se te queda mejor: <strong>${easiest.map(topic => esc(topic.name)).join('</strong> y <strong>')}</strong>.` : ''}</p>` : ''}
        </div>
      </div>
      <details class="memory-how">
        <summary>Cómo funciona y cómo se comprueba</summary>
        <p>Es una <strong>regresión logística</strong>: de cada repaso mira los días que pasaron sin verla (también comparados con su intervalo), el intervalo que llevaba, si era la primera vez, sus aciertos seguidos, sus olvidos y su tema, y calcula la probabilidad de que la recuerdes. Aprende con <strong>descenso de gradiente</strong>: ${ITERATIONS} pasos que bajan la pérdida logarítmica.</p>
        <div class="loss-wrap">${lossChart(model.losses, -(model.rate * Math.log(model.rate) + (1 - model.rate) * Math.log(1 - model.rate)))}<p class="tiny">La pérdida al entrenar, de ${number(model.losses[0].loss, 2)} a ${number(model.losses.at(-1).loss, 2)}. La línea discontinua es la de adivinar siempre tu tasa media.</p></div>
        <p>Para comprobarlo sin hacer trampa, aprende con tus repasos más antiguos y se mide en los ${plural(validation.size, 'más reciente', 'más recientes')}, que no ha visto: pérdida de <strong>${number(validation.loss, 2)}</strong> frente a <strong>${number(validation.baseline, 2)}</strong> de adivinar.</p>
        <table class="calibration"><caption>Cuando el modelo dice…</caption>
          <thead><tr><th scope="col">Dijo</th><th scope="col" class="numeric">Acertaste</th><th scope="col" class="numeric">Veces</th></tr></thead>
          <tbody>${validation.bins.map(bin => `<tr><th scope="row">${number(bin.from * 100)}–${number(bin.to * 100)} %</th><td class="numeric">${percent(bin.actual)}</td><td class="numeric">${bin.count}</td></tr>`).join('')}</tbody>
        </table>
      </details>
    </section>`;
}

// El rótulo de las curvas sigue al ratón y, con el gráfico enfocado, a las flechas.
export function wireMemory(container, state) {
  const svg = container.querySelector('.curve-chart');
  if (!svg) return;
  const result = memoryFor(state.reviews, state.cards);
  const curves = PROFILES.map(profile => ({
    ...profile,
    points: forgettingCurve(result.model, profile, DAYS)
  }));
  const tip = container.querySelector('.memory-tip');
  const left = Number(svg.dataset.left),
    right = Number(svg.dataset.right),
    width = Number(svg.dataset.width);
  const hit = svg.querySelector('.curve-hit');
  const line = svg.querySelector('.crosshair');
  let day = null;

  function show(next) {
    day = Math.max(0, Math.min(DAYS, next));
    const x = left + day / DAYS * (width - left - right);
    const box = svg.getBoundingClientRect();
    const ratio = box.width / width;
    line.setAttribute('x1', x);
    line.setAttribute('x2', x);
    line.removeAttribute('hidden');
    svg.querySelectorAll('.crosshair-dot').forEach(dot => {
      const point = curves.find(curve => curve.key === dot.dataset.curve).points[day];
      const top = Number(hit.getAttribute('y')),
        height = Number(hit.getAttribute('height'));
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', top + (1 - point.recall) * height);
      dot.removeAttribute('hidden');
    });
    tip.innerHTML = `<strong>${day ? plural(day, 'día', 'días') : 'Hoy'} sin repasarla</strong>${[...curves].reverse().map(curve => `<span>${esc(curve.label)}: ${percent(curve.points[day].recall)}</span>`).join('')}`;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(box.width - half, Math.max(half, x * ratio))}px`;
  }

  function hide() {
    line.setAttribute('hidden', '');
    svg.querySelectorAll('.crosshair-dot').forEach(dot => {
      dot.setAttribute('hidden', '');
    });
    tip.hidden = true;
  }
  svg.addEventListener('pointermove', event => {
    const box = svg.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * width;
    if (x < left - 10 || x > width - right + 10) return hide();
    show(Math.round((x - left) / (width - left - right) * DAYS));
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('focus', () => show(day ?? 7));
  svg.addEventListener('keydown', event => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      Home: -DAYS,
      End: DAYS
    } [event.key];
    if (step === undefined) {
      if (event.key === 'Escape') hide();
      return;
    }
    event.preventDefault();
    show((day ?? 0) + step);
  });
}
