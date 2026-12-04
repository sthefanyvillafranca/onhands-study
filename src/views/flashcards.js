import {
  icon,
  escapeHTML as esc,
  toast
} from '../ui.js';
import {
  createSession,
  gradeCard,
  revealCard
} from '../core/study.js';

export function mountFlashcards(container, {
  bus,
  state,
  persist,
  help,
  newCard,
  importCards,
  exportCards
}) {
  let busy = false,
    disposed = false,
    timeout;
  const abort = new AbortController();
  container.innerHTML =
    `<div class="page-heading"><div><p class="eyebrow">RECUERDA. REVELA. APRENDE.</p><h1>Una idea a la vez.</h1><p>Haz una pausa. Intenta recordarlo antes de mirar.</p></div><div class="heading-actions"><button class="button subtle" id="add-card">${icon('plus')} Nueva tarjeta</button><button class="icon-button" id="flash-help" aria-label="Ayuda de flashcards">${icon('help')}</button></div></div><div class="study-toolbar"><span class="deck-name">${icon('cards')} Tu colección <span class="tag">${state.cards.length} tarjetas</span></span><div><button class="icon-button" id="import-cards" aria-label="Importar tarjetas" title="Importar JSON">${icon('upload')}</button><button class="icon-button" id="export-cards" aria-label="Exportar tarjetas" title="Exportar JSON">${icon('download')}</button><button class="icon-button" id="focus-study" aria-label="Modo concentración" aria-pressed="false" title="Modo concentración">${icon('expand')}</button></div></div><div class="study-area"><div class="study-progress"><span id="study-count"></span><span id="review-count"></span></div><div class="progress-track"><i id="study-bar"></i></div><div class="card-stack" id="card-stack"></div><div class="study-actions" id="study-actions"></div><p class="study-hint" id="study-hint" aria-live="polite"></p></div>`;
  const on = (id, fn) => container.querySelector(id).addEventListener('click', fn, {
    signal: abort.signal
  });
  on('#add-card', newCard);
  on('#flash-help', help);
  on('#import-cards', importCards);
  on('#export-cards', exportCards);
  on('#focus-study', () => {
    document.body.classList.toggle('focus-mode');
    container.querySelector('#focus-study').setAttribute('aria-pressed', String(document.body.classList.contains(
      'focus-mode')));
  });

  function render() {
    const s = state.session,
      c = state.cards.find(c => c.id === s.queue[0]);
    container.querySelector('#study-count').textContent = `${s.known.length} de ${s.total} aprendidas`;
    container.querySelector('#review-count').textContent = `${s.reviews} ${s.reviews === 1 ? 'repaso' : 'repasos'}`;
    container.querySelector('#study-bar').style.width = `${s.known.length/s.total*100}%`;
    const stack = container.querySelector('#card-stack');
    if (!c) {
      stack.innerHTML =
        `<article class="flash-card complete-card"><span class="complete-icon">${icon('check')}</span><p class="eyebrow">RONDA COMPLETADA</p><h2>Un poco más cerca<br>de entenderlo todo.</h2><p>${s.total} ideas aprendidas, a tu ritmo.</p><button class="button primary" id="restart-study">${icon('repeat')} Empezar otra ronda</button></article>`;
      container.querySelector('#study-actions').innerHTML = '';
      container.querySelector('#study-hint').textContent = 'Cierra el puño o pulsa R para volver a empezar.';
      container.querySelector('#restart-study').onclick = restart;
      return;
    }
    stack.innerHTML =
      `<div class="stack-sheet sheet-two" aria-hidden="true"></div><div class="stack-sheet sheet-one" aria-hidden="true"></div><article class="flash-card ${s.revealed ? 'is-revealed' : ''}" id="active-card"><div class="flash-card-top"><span class="topic">${icon(s.revealed ? 'eye' : 'spark')}${esc(c.topic)}</span><span class="tiny">${s.revealed ? 'RESPUESTA' : 'PREGUNTA'}</span></div><div class="flash-content"><h2>${esc(c.question)}</h2>${c.code ? `<pre><code>${esc(c.code)}</code></pre>` : ''}${s.revealed ? `<div class="answer"><span class="answer-label">ASÍ FUNCIONA</span><p>${esc(c.answer)}</p></div>` : '<div class="thinking-mark" aria-hidden="true"><i></i><i></i><i></i></div>'}</div><div class="flash-card-bottom"><span>${icon('leaf')} Sin prisa, con sentido.</span><span>${s.total-s.queue.length+1} / ${s.total}</span></div></article>`;
    container.querySelector('#study-actions').innerHTML = s.revealed ?
      `<button class="button review-button" id="grade-review">${icon('repeat')} Quiero repasarla <kbd>←</kbd></button><button class="button primary" id="grade-known">${icon('check')} La sabía <kbd>→</kbd></button>` :
      `<button class="button primary reveal-button" id="reveal-card">${icon('hand')} Revelar respuesta <kbd>Espacio</kbd></button>`;
    container.querySelector('#study-hint').innerHTML = s.revealed ?
      `${icon('swipe')} Desliza la mano a la izquierda para repasar, a la derecha si la sabías.` :
      `${icon('hand')} O abre la palma y mantenla quieta un momento.`;
    if (s.revealed) {
      container.querySelector('#grade-review').onclick = () => grade('review');
      container.querySelector('#grade-known').onclick = () => grade('known');
    } else container.querySelector('#reveal-card').onclick = reveal;
  }

  function reveal() {
    if (busy || document.querySelector('dialog[open]') || state.session.revealed || !state.session.queue.length) return;
    state.session = revealCard(state.session);
    persist();
    render();
  }

  function grade(value) {
    if (busy || !state.session.queue.length || document.querySelector('dialog[open]')) return;
    if (!state.session.revealed) {
      toast('Primero revela la respuesta; después decide si la sabías.');
      return;
    }
    busy = true;
    container.querySelector('#active-card')?.classList.add(value === 'known' ? 'leave-right' : 'leave-left');
    container.querySelectorAll('#study-actions button').forEach(b => {
      b.disabled = true;
    });
    timeout = setTimeout(() => {
      if (disposed) return;
      state.session = gradeCard(state.session, value);
      persist();
      busy = false;
      render();
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  }

  function restart() {
    if (state.session.queue.length || document.querySelector('dialog[open]')) return;
    state.session = createSession(state.cards);
    persist();
    render();
  }
  const unsub = [bus.on('palm', reveal), bus.on('swipe', d => grade(d.direction === 'right' ? 'known' : 'review')), bus
    .on('fist', restart)
  ];
  let start;
  const stack = container.querySelector('#card-stack');
  stack.addEventListener('pointerdown', e => {
    if (!e.target.closest('button')) start = {
      x: e.clientX,
      y: e.clientY
    };
  }, {
    signal: abort.signal
  });
  stack.addEventListener('pointerup', e => {
    if (!start) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 80 && Math.abs(dy) < 70) grade(dx > 0 ? 'known' : 'review');
  }, {
    signal: abort.signal
  });
  stack.addEventListener('pointercancel', () => {
    start = null;
  }, {
    signal: abort.signal
  });
  render();
  return () => {
    disposed = true;
    clearTimeout(timeout);
    abort.abort();
    unsub.forEach(fn => fn());
    document.body.classList.remove('focus-mode');
  };
}
