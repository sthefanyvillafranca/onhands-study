import {
  diagrams
} from '../data/content.js';
import {
  icon,
  handArt
} from '../ui.js';
import {
  localDay,
  summarize,
  dueLabel
} from '../core/study.js';

export function mountHome(main, {
  state,
  navigate,
  help
}) {
  const day = localDay();
  const today = summarize(state.cards, state.progress, day);
  const total = today.total;
  const planned = today.due + today.doneToday;
  const progress = planned ? Math.round(today.doneToday / planned * 100) : total ? 100 : 0;
  const started = today.started > 0;
  const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  const next = today.nextDay ? `Tu próximo repaso es ${dueLabel({ due: today.nextDay }, day)}.` : 'Añade tarjetas cuando quieras.';
  const step = !total ? {
    title: 'Tu colección espera su primera idea.',
    text: 'Escribe una pregunta y su respuesta con tus palabras.',
    action: 'Crear mi primera tarjeta'
  } : today.due ? {
    title: 'Un poco hoy. Mucho mañana.',
    text: `${plural(today.due, 'tarjeta te espera', 'tarjetas te esperan')} hoy${today.review ? `: ${plural(today.review, 'repaso', 'repasos')} y ${plural(today.fresh, 'nueva', 'nuevas')}` : ''}.`,
    action: today.doneToday ? 'Seguir con mis tarjetas' : 'Abrir mi primera tarjeta de hoy'
  } : {
    title: 'Hecho por hoy.',
    text: next,
    action: 'Ver mis tarjetas'
  };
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
      title: 'Algo está tomando forma',
      category: 'HOPE',
      meta: 'Próximamente',
      color: 'lavender',
      art: 'hope',
      paper: 'En<br>preparación.',
      sub: 'Cada cosa, a su tiempo.'
    }
  ];
  main.innerHTML =
    `<section class="home-intro"><div><p class="eyebrow">UN LUGAR PARA TU CURIOSIDAD</p><h1>Las ideas cobran vida.<br><span>En tus manos.</span></h1><p class="intro-copy">Explora lo que sabes. Descubre lo que conecta. <br>Aprende a tu manera, un gesto a la vez.</p><div class="intro-actions"><button class="button primary" data-go="flashcards">${icon('play')} ${today.due ? (started ? 'Continuar mi repaso' : 'Empezar a aprender') : 'Ir a mis tarjetas'}</button><button class="button ghost" id="home-guide">Conoce los gestos ${icon('hand')}</button></div><div class="intro-footnote">${icon('key')} También puedes usar ratón y teclado.</div></div><div class="hero-object" aria-hidden="true"><div class="hero-halo"></div><div class="floating-label label-top">${icon('pinch')} Acerca una idea</div><div class="hand-glass">${handArt()}</div><div class="floating-label label-bottom">${icon('spark')} Descubre una conexión</div></div></section><section class="space-section" aria-labelledby="spaces-heading"><div class="section-heading"><h2 id="spaces-heading">Tu mesa de ideas <span>Elige por dónde empezar</span></h2><div class="segmented" aria-label="Filtrar herramientas"><button data-filter="all" aria-pressed="true">Todo</button><button data-filter="study" aria-pressed="false">Estudiar</button><button data-filter="explore" aria-pressed="false">Explorar</button></div></div><div class="module-grid">${modules.map(m => `<button class="module-card ${m.color}" data-go="${m.id}" data-kind="${m.kind}"><span class="module-top"><span>${icon(m.icon)} ${m.category}</span>${m.id === 'hope' ? '<span class="soon-badge">Pronto</span>' : icon('open')}</span><span class="paper-scene ${m.art}" aria-hidden="true"><span class="paper paper-back"><span class="paper-lines"></span></span><span class="paper paper-front"><span class="paper-mark">${icon(m.icon)}</span><strong>${m.paper}</strong><small>${m.sub}</small>${m.art === 'map' ? '<span class="mini-map"><i></i><i></i><i></i></span>' : m.art === 'flash' ? '<span class="paper-formula">w = w − α∇J</span>' : m.art === 'backup' ? '<span class="paper-dots"><i></i><i></i><i></i></span>' : '<span class="paper-dots"><i></i><i></i><i></i></span>'}</span></span><span class="frosted-pocket"><strong>${m.title}</strong><span>${m.meta}</span><span class="pocket-glint"></span></span></button>`).join('')}</div></section><section class="home-bottom"><div class="learning-card glass"><div class="section-top"><span class="eyebrow">TU PRÓXIMO PEQUEÑO PASO</span>${icon('leaf')}</div><div class="learning-content"><div class="progress-orbit" style="--progress:${progress}%"><span>${progress}<small>%</small></span></div><div><h2>${step.title}</h2><p>${step.text}</p><button class="text-button" data-go="flashcards">${step.action} ${icon('cards')}</button></div></div></div><div class="gesture-guide glass"><div class="section-top"><h2>Pequeños gestos, nuevas ideas.</h2><button class="icon-button" id="gesture-guide" aria-label="Ver guía de gestos">${icon('help')}</button></div><div class="gesture-trio"><div><span>${icon('pinch')}</span><strong>Mueve</strong><small>Junta los dedos</small></div><div><span>${icon('hand')}</span><strong>Descubre</strong><small>Abre la palma</small></div><div><span>${icon('swipe')}</span><strong>Avanza</strong><small>Desliza la mano</small></div></div></div></section>`;
  main.querySelectorAll('[data-go]').forEach(b => b.onclick = () => navigate(b.dataset.go));
  main.querySelector('#home-guide').onclick = help;
  main.querySelector('#gesture-guide').onclick = help;
  main.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
    main.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    main.querySelectorAll('[data-kind]').forEach(c => {
      c.hidden = b.dataset.filter !== 'all' && c.dataset.kind !== b.dataset.filter;
    });
  });
}
