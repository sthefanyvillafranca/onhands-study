import {
  diagrams
} from '../data/content.js';
import {
  icon,
  handArt,
  escapeHTML as esc
} from '../ui.js';
import {
  localDay,
  summarize,
  topicsOf,
  dueLabel
} from '../core/study.js';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// Lo que dice la portada depende de cómo va el día: hay repaso pendiente, ya está hecho,
// hoy no toca nada o todavía no hay tarjetas.
function dayStatus(today, day, busiest) {
  if (!today.total) return {
    title: 'Tu espacio está en blanco.',
    echo: 'Empieza con una idea.',
    copy: 'Escribe una pregunta y su respuesta con tus palabras.',
    action: 'Crear mi primera tarjeta',
    step: 'Tu colección espera su primera idea.'
  };
  if (today.due) return {
    title: `${plural(today.due, 'idea te espera', 'ideas te esperan')} hoy.`,
    echo: 'En tus manos.',
    copy: `${today.review ? `${plural(today.review, 'repaso', 'repasos')} y ${plural(today.fresh, 'tarjeta nueva', 'tarjetas nuevas')}` : plural(today.fresh, 'tarjeta nueva', 'tarjetas nuevas')}.${busiest ? ` Puedes empezar por ${busiest}.` : ''}`,
    action: today.doneToday ? 'Continuar el repaso' : 'Empezar el repaso',
    step: 'Un poco hoy. Mucho mañana.'
  };
  const next = today.nextDay ? `Tu próximo repaso es ${dueLabel({ due: today.nextDay }, day)}.` : 'Añade tarjetas cuando quieras.';
  return today.doneToday ? {
    title: 'Hecho por hoy.',
    echo: 'Mañana, un poco más.',
    copy: `${plural(today.doneToday, 'tarjeta repasada', 'tarjetas repasadas')}. ${next}`,
    action: 'Ver mis tarjetas',
    step: 'Hecho por hoy.'
  } : {
    title: 'Hoy no toca repasar.',
    echo: 'Tus ideas descansan.',
    copy: next,
    action: 'Ver mis tarjetas',
    step: 'Hoy no toca repasar.'
  };
}

export function mountHome(main, {
  state,
  navigate,
  persist,
  help
}) {
  const now = new Date();
  const day = localDay(now);
  const today = summarize(state.cards, state.progress, day);
  const total = today.total;
  const planned = today.due + today.doneToday;
  const progress = planned ? Math.round(today.doneToday / planned * 100) : total ? 100 : 0;
  const topics = topicsOf(state.cards).map(topic => ({
    ...topic,
    ...summarize(state.cards, state.progress, day, topic.name)
  })).sort((a, b) => b.due - a.due);
  const status = dayStatus(today, day, topics.length > 1 && topics[0].due ? topics[0].name : null);
  const date = new Intl.DateTimeFormat('es', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(now).toUpperCase();
  const goalsOnTheWay = state.goals.filter(goal => !goal.achieved).length;
  const modules = [{
      id: 'diagrams',
      kind: 'explore',
      icon: 'nodes',
      title: 'Conecta tus ideas',
      category: 'DIAGRAMAS',
      meta: `${diagrams.length + state.diagrams.length} mapas para explorar`,
      color: 'mint',
      art: 'map',
      paper: 'De la mano<br>a la idea',
      sub: 'Cámara · gesto · acción'
    },
    {
      id: 'flashcards',
      kind: 'study',
      icon: 'cards',
      title: 'Haz que se queden',
      category: 'FLASHCARDS',
      meta: today.due ? `${plural(today.due, 'tarjeta', 'tarjetas')} para hoy` : `${plural(total, 'tarjeta', 'tarjetas')} · al día`,
      color: 'blue',
      art: 'flash',
      paper: '¿Cómo aprende<br>un modelo?',
      sub: 'Recuerda antes de revelar'
    },
    {
      id: 'backup',
      kind: 'study',
      icon: 'download',
      title: 'Llévate lo aprendido',
      category: 'TU COPIA',
      meta: 'Tus materiales, contigo',
      color: 'peach',
      art: 'backup',
      paper: 'Un espacio<br>muy tuyo.',
      sub: 'Guarda una copia de tu estudio'
    },
    {
      id: 'hope',
      kind: 'explore',
      icon: 'maker',
      title: 'Escríbele a tu futuro',
      category: 'HOPE',
      meta: goalsOnTheWay ? plural(goalsOnTheWay, 'postal en camino', 'postales en camino') : 'Tus metas, como postales',
      color: 'lavender',
      art: 'hope',
      paper: 'Para mí,<br>dentro de un tiempo.',
      sub: 'A dónde quiero llegar.'
    }
  ];
  main.innerHTML = `
    <section class="home-intro">
      <div>
        <p class="eyebrow">${date}</p>
        <h1>${esc(status.title)}<br><span>${status.echo}</span></h1>
        <p class="intro-copy">${esc(status.copy)}</p>
        <div class="intro-actions">
          <button class="button primary" data-study>${icon('play')} ${status.action}</button>
          <button class="button ghost" id="home-guide">Conoce los gestos ${icon('hand')}</button>
        </div>
        <div class="intro-footnote">${icon('key')} También puedes usar ratón y teclado.</div>
      </div>
      <div class="hero-object" aria-hidden="true">
        <div class="hero-halo"></div>
        <div class="floating-label label-top">${icon('cards')} ${today.due ? `${today.due} para hoy` : 'Al día'}</div>
        <div class="hand-glass">${handArt()}</div>
        <div class="floating-label label-bottom">${icon('spark')} ${today.started ? `${today.started} en tu calendario` : 'Todo por descubrir'}</div>
      </div>
    </section>
    <section class="space-section" aria-labelledby="spaces-heading">
      <div class="section-heading">
        <h2 id="spaces-heading">Tu mesa de ideas <span>Elige por dónde empezar</span></h2>
        <div class="segmented" aria-label="Filtrar herramientas">
          <button data-filter="all" aria-pressed="true">Todo</button>
          <button data-filter="study" aria-pressed="false">Estudiar</button>
          <button data-filter="explore" aria-pressed="false">Explorar</button>
        </div>
      </div>
      <div class="module-grid">${modules.map(m => `
        <button class="module-card ${m.color}" data-go="${m.id}" data-kind="${m.kind}">
          <span class="module-top"><span>${icon(m.icon)} ${m.category}</span>${icon('open')}</span>
          <span class="paper-scene ${m.art}" aria-hidden="true">
            <span class="paper paper-back"><span class="paper-lines"></span></span>
            <span class="paper paper-front"><span class="paper-mark">${icon(m.icon)}</span><strong>${m.paper}</strong><small>${m.sub}</small>${m.art === 'map' ? '<span class="mini-map"><i></i><i></i><i></i></span>' : m.art === 'flash' ? '<span class="paper-formula">w = w − α∇J</span>' : '<span class="paper-dots"><i></i><i></i><i></i></span>'}</span>
          </span>
          <span class="frosted-pocket"><strong>${m.title}</strong><span>${m.meta}</span><span class="pocket-glint"></span></span>
        </button>`).join('')}
      </div>
    </section>
    <section class="home-bottom">
      <div class="learning-card glass">
        <div class="section-top"><span class="eyebrow">HOY, POR TEMA</span>${icon('leaf')}</div>
        <div class="learning-content">
          <div class="progress-orbit" style="--progress:${progress}%"><span>${progress}<small>%</small></span></div>
          <div><h2>${status.step}</h2><p>${planned ? `${today.doneToday} de ${planned} hechas hoy.` : esc(status.copy)}</p></div>
        </div>
        ${topics.length ? `<ul class="topic-rows">${topics.slice(0, 5).map(topic => `
          <li><button class="topic-row" data-topic="${esc(topic.name)}">
            <span class="topic-row-name">${esc(topic.name)}</span>
            <span class="tag">${topic.due ? `${topic.due} hoy` : 'al día'}</span>
            ${icon('open')}
          </button></li>`).join('')}</ul>${topics.length > 5 ? `<button class="text-button" data-go="flashcards">Ver los ${topics.length} temas ${icon('cards')}</button>` : ''}` : ''}
      </div>
      <div class="gesture-guide glass">
        <div class="section-top"><h2>Pequeños gestos, nuevas ideas.</h2><button class="icon-button" id="gesture-guide" aria-label="Ver guía de gestos">${icon('help')}</button></div>
        <div class="gesture-trio">
          <div><span>${icon('pinch')}</span><strong>Mueve</strong><small>Junta los dedos</small></div>
          <div><span>${icon('hand')}</span><strong>Descubre</strong><small>Abre la palma</small></div>
          <div><span>${icon('swipe')}</span><strong>Avanza</strong><small>Desliza la mano</small></div>
        </div>
      </div>
    </section>`;
  main.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
  // Empezar el repaso abre Flashcards en «Estudiar», aunque la última vez estuvieras en otra pestaña.
  const study = () => {
    location.hash = '#/flashcards?tab=study';
  };
  main.querySelector('[data-study]').onclick = study;
  // Elegir un tema lo deja seleccionado y abre directamente su repaso.
  main.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => {
    state.study.topic = b.dataset.topic;
    void persist();
    study();
  });
  main.querySelector('#home-guide').onclick = help;
  main.querySelector('#gesture-guide').onclick = help;
  main.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
    main.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    main.querySelectorAll('[data-kind]').forEach(c => {
      c.hidden = b.dataset.filter !== 'all' && c.dataset.kind !== b.dataset.filter;
    });
  });
}
