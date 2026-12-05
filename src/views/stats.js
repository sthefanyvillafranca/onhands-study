import {
  icon,
  escapeHTML as esc
} from '../ui.js';
import {
  localDay
} from '../core/study.js';
import {
  streak,
  activity,
  accuracy,
  forecast,
  maturity,
  topicStats,
  niceMax
} from '../core/stats.js';
import {
  memorySection,
  wireMemory
} from './memory-view.js';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
const INITIALS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const utc = day => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date));
};
const longDate = day => new Intl.DateTimeFormat('es', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC'
}).format(utc(day));

// Gráfico de columnas de una sola serie: una columna por día, con eje, rejilla y vista de tabla.
// Cada columna se puede enfocar y muestra su valor al pasar el ratón o con el teclado.
function columns({
  id,
  title,
  note,
  points,
  today,
  unit
}) {
  const max = niceMax(Math.max(...points.map(point => point.value)));
  const label = point => `${point.day === today ? 'Hoy, ' : ''}${longDate(point.day)}`;
  return `
    <section class="chart-card glass" aria-labelledby="${id}-title">
      <header class="chart-head"><h2 id="${id}-title">${title}</h2><p>${note}</p></header>
      <div class="chart" role="group" aria-label="${title}">
        <div class="chart-axis" aria-hidden="true"><span>${max}</span><span>${Number.isInteger(max / 2) ? max / 2 : ''}</span><span>0</span></div>
        <div class="chart-plot">
          ${points.map(point => `
            <button class="chart-col${point.day === today ? ' is-today' : ''}" style="--share:${point.value / max}" data-value="${point.value}" data-unit="${esc(unit(point))}" data-label="${esc(label(point))}" aria-label="${esc(`${label(point)}: ${unit(point)}`)}">
              <i></i><span aria-hidden="true">${point.day === today ? 'Hoy' : INITIALS[utc(point.day).getUTCDay()]}</span>
            </button>`).join('')}
          <div class="chart-tip" role="presentation" hidden><strong></strong><span></span></div>
        </div>
      </div>
      <details class="chart-table">
        <summary>Ver como tabla</summary>
        <table><thead><tr><th scope="col">Día</th><th scope="col">${title}</th></tr></thead>
          <tbody>${points.map(point => `<tr><th scope="row">${esc(label(point))}</th><td>${esc(unit(point))}</td></tr>`).join('')}</tbody>
        </table>
      </details>
    </section>`;
}

export function mountStats(container, state) {
  const day = localDay();
  const run = streak(state.history, day);
  const recent = activity(state.history, day, 14);
  const rate = accuracy(state.history, day, 30);
  const coming = forecast(state.progress, day, 7);
  const overall = maturity(state.cards, state.progress);
  const topics = topicStats(state.cards, state.progress);
  const todayAnswers = recent.at(-1);
  const started = Object.keys(state.history).length > 0;

  const tiles = [{
      label: 'Racha',
      value: plural(run.days, 'día', 'días'),
      hint: run.days ? (run.today ? 'Hoy ya cuenta.' : 'Repasa hoy para mantenerla.') : 'Empieza hoy con una tarjeta.',
      symbol: 'spark'
    },
    {
      label: 'Hoy',
      value: plural(todayAnswers.answers, 'respuesta', 'respuestas'),
      hint: todayAnswers.answers ? `${plural(todayAnswers.known, 'acierto', 'aciertos')}.` : 'Aún no has repasado.',
      symbol: 'cards'
    },
    {
      label: 'Acierto en 30 días',
      value: rate.rate === null ? '—' : `${rate.rate} %`,
      hint: rate.answers ? `Sobre ${plural(rate.answers, 'respuesta', 'respuestas')}.` : 'Sin respuestas todavía.',
      symbol: 'check'
    },
    {
      label: 'Consolidadas',
      value: `${overall.learned} de ${overall.total}`,
      hint: `${overall.learning} aprendiendo · ${overall.fresh} sin ver.`,
      symbol: 'leaf'
    }
  ];

  container.innerHTML = `
    ${started ? '' : `<p class="stats-note">${icon('help')} Las estadísticas empiezan a contar desde tu próximo repaso: lo que hiciste antes de esta versión no quedó registrado.</p>`}
    <div class="stat-row">${tiles.map(tile => `
      <div class="stat-tile glass">
        <span class="stat-label">${icon(tile.symbol)} ${tile.label}</span>
        <strong class="stat-value">${tile.value}</strong>
        <span class="stat-hint">${tile.hint}</span>
      </div>`).join('')}
    </div>
    <div class="chart-grid">
      ${columns({
        id: 'chart-activity',
        title: 'Respuestas por día',
        note: 'Las dos últimas semanas.',
        today: day,
        points: recent.map(item => ({ day: item.day, value: item.answers, known: item.known })),
        unit: point => point.value ? `${plural(point.value, 'respuesta', 'respuestas')}, ${plural(point.known, 'acierto', 'aciertos')}` : 'sin repaso'
      })}
      ${columns({
        id: 'chart-forecast',
        title: 'Repasos que vienen',
        note: 'Ya programados para los próximos siete días. Las tarjetas nuevas se suman aparte.',
        today: day,
        points: coming.map(item => ({ day: item.day, value: item.due })),
        unit: point => point.value ? plural(point.value, 'repaso', 'repasos') : 'nada programado'
      })}
    </div>
    ${memorySection(state)}
    <section class="chart-card glass" aria-labelledby="topic-stats-title">
      <header class="chart-head"><h2 id="topic-stats-title">Por tema</h2><p>Delante, los temas donde más se te olvidan las tarjetas.</p></header>
      ${topics.length ? `<table class="topic-stats">
        <thead><tr><th scope="col">Tema</th><th scope="col">Vistas</th><th scope="col" class="numeric">Consolidadas</th><th scope="col" class="numeric">Olvidos</th></tr></thead>
        <tbody>${topics.map(topic => `
          <tr>
            <th scope="row">${esc(topic.name)}</th>
            <td><span class="meter" role="img" aria-label="${topic.started} de ${topic.total} vistas"><i style="width:${topic.total ? topic.started / topic.total * 100 : 0}%"></i></span><span class="meter-figure">${topic.started} de ${topic.total}</span></td>
            <td class="numeric">${topic.learned}</td>
            <td class="numeric">${topic.lapses}</td>
          </tr>`).join('')}
        </tbody>
      </table>` : '<p class="cards-empty">Todavía no hay tarjetas.</p>'}
    </section>`;

  wireMemory(container, state);

  // Un único rótulo flotante por gráfico: primero el valor, después la fecha.
  container.querySelectorAll('.chart-plot').forEach(plot => {
    const tip = plot.querySelector('.chart-tip');
    const show = column => {
      tip.querySelector('strong').textContent = column.dataset.unit;
      tip.querySelector('span').textContent = column.dataset.label;
      tip.hidden = false;
      const box = plot.getBoundingClientRect(),
        mark = column.getBoundingClientRect();
      const half = tip.offsetWidth / 2;
      const center = Math.min(box.width - half, Math.max(half, mark.left - box.left + mark.width / 2));
      tip.style.left = `${center}px`;
    };
    const hide = () => {
      tip.hidden = true;
    };
    plot.querySelectorAll('.chart-col').forEach(column => {
      column.addEventListener('pointerenter', () => show(column));
      column.addEventListener('focus', () => show(column));
      column.addEventListener('pointerleave', hide);
      column.addEventListener('blur', hide);
    });
  });
}
