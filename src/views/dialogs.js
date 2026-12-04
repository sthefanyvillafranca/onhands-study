import {
  icon,
  escapeHTML as esc,
  toast,
  openDialog
} from '../ui.js';
import {
  createSession
} from '../core/study.js';
import {
  validateCards
} from '../data/content.js';

export function createDialogs({
  state,
  routes,
  persist,
  render,
  navigate,
  applyPreferences
}) {
  function help() {
    openDialog('Un gesto, muchas posibilidades.',
      `<p class="modal-lead">Puedes explorar con las manos, con el ratón o con el teclado. Elige lo que te resulte cómodo.</p><div class="help-grid"><div>${icon('pinch')}<h3>Mueve y acerca</h3><p>Un pinch mueve el diagrama. Dos pinches, uno con cada mano, controlan el zoom.</p><span><kbd>Arrastrar</kbd> <kbd>Rueda</kbd></span></div><div>${icon('hand')}<h3>Abre para descubrir</h3><p>Mantén la palma quieta medio segundo para revelar una tarjeta o entrar en un nodo.</p><kbd>Espacio</kbd></div><div>${icon('swipe')}<h3>Recuerda y continúa</h3><p>Después de revelar, desliza a la derecha si la sabías o a la izquierda para repasarla.</p><span><kbd>←</kbd> <kbd>→</kbd></span></div><div>${icon('focus')}<h3>Vuelve al principio</h3><p>Cierra el puño para centrar el mapa o comenzar otra ronda cuando termines las tarjetas.</p><kbd>R</kbd></div></div><div class="help-footer">${icon('camera')} Para los gestos, activa la cámara y procura que tus manos tengan buena luz.</div>`
      );
  }

  function settings() {
    const d = openDialog('Haz espacio a tu manera.',
      `<p class="modal-lead">Un ambiente que acompañe a tus ideas.</p><fieldset class="setting-field"><legend>La luz de tu espacio</legend><div class="theme-options">${[['dawn','Amanecer'],['forest','Bosque'],['night','Noche']].map(([id,label]) => `<button class="theme-swatch ${id}" data-theme="${id}" aria-pressed="${state.preferences.atmosphere === id}"><span></span>${label}</button>`).join('')}</div></fieldset><label class="setting-toggle"><span><strong>Más contraste</strong><small>Paneles más sólidos y bordes más visibles.</small></span><input type="checkbox" id="contrast-toggle" ${state.preferences.contrast ? 'checked' : ''}></label><label class="setting-toggle"><span><strong>Movimiento suave</strong><small>Animaciones y transiciones del espacio.</small></span><input type="checkbox" id="motion-toggle" ${state.preferences.motion ? 'checked' : ''}></label><div class="help-footer">${icon('lock')} Tus tarjetas, diagramas y progreso se guardan en este navegador. En «Tu copia» puedes descargarlos para conservarlos o trasladarlos a otro equipo. Exporta tus colecciones para conservar una copia.</div>`
      );
    d.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => {
      state.preferences.atmosphere = b.dataset.theme;
      applyPreferences();
      d.querySelectorAll('[data-theme]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    });
    d.querySelector('#contrast-toggle').onchange = e => {
      state.preferences.contrast = e.target.checked;
      applyPreferences();
    };
    d.querySelector('#motion-toggle').onchange = e => {
      state.preferences.motion = e.target.checked;
      applyPreferences();
    };
  }

  function search() {
    const d = openDialog('¿Qué te gustaría explorar?',
      `<label class="command-input">${icon('search')}<input id="search-input" placeholder="Una idea, una tarjeta, una herramienta…" autocomplete="off" maxlength="100" aria-label="Buscar ideas y herramientas"></label><div class="search-results" id="search-results"></div>`,
      'search-dialog');
    const input = d.querySelector('input'),
      results = d.querySelector('#search-results');
    const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    function update() {
      const q = normalize(input.value.trim());
      const items = Object.entries(routes).map(([id, name]) => ({
        name,
        subtitle: id === 'hope' ? 'En desarrollo' : 'Herramienta',
        route: id
      }));
      state.cards.forEach(c => items.push({
        name: c.question,
        subtitle: c.topic,
        route: 'flashcards',
        card: c.id
      }));
      const found = items.filter(i => normalize(`${i.name} ${i.subtitle}`).includes(q)).slice(0, 8);
      results.innerHTML = found.length ? found.map((i, n) =>
        `<button class="search-result" data-result="${n}">${icon(i.card ? 'cards' : 'spark')}<span><strong>${esc(i.name)}</strong><small>${esc(i.subtitle)}</small></span></button>`
        ).join('') : '<p class="empty-search">No encuentro esa idea. Prueba con otra palabra.</p>';
      results.querySelectorAll('[data-result]').forEach(b => b.onclick = () => {
        const i = found[Number(b.dataset.result)];
        if (i.card) {
          state.session = {
            ...state.session,
            known: state.session.known.filter(id => id !== i.card),
            queue: [i.card, ...state.session.queue.filter(id => id !== i.card)],
            revealed: false
          };
          persist();
        }
        d.close();
        navigate(i.route);
      });
    }
    input.oninput = update;
    update();
    input.focus();
    input.onkeydown = e => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        results.querySelector('button')?.focus();
      }
      if (e.key === 'Enter') results.querySelector('button')?.click();
    };
  }

  function newCard() {
    const d = openDialog('Una nueva idea para recordar.',
      `<form id="new-card-form"><label class="form-field">Tema<input name="topic" maxlength="80" placeholder="Por ejemplo, Machine Learning" required></label><label class="form-field">Pregunta<textarea name="question" rows="2" maxlength="1000" placeholder="¿Qué te gustaría entender mejor?" required></textarea></label><label class="form-field">Respuesta<textarea name="answer" rows="3" maxlength="4000" placeholder="Explícalo con tus palabras." required></textarea></label><label class="form-field">Código o fórmula <span class="tiny">Opcional</span><input name="code" maxlength="1000" placeholder="w = w − α · derivada(w)"></label><div class="modal-actions"><button class="button primary" type="submit">${icon('plus')} Guardar tarjeta</button></div></form>`
      );
    d.querySelector('form').onsubmit = e => {
      e.preventDefault();
      if (state.cards.length >= 500) {
        toast('Esta colección admite hasta 500 tarjetas.');
        return;
      }
      const f = new FormData(e.target),
        card = {
          id: crypto.randomUUID(),
          topic: f.get('topic').trim(),
          question: f.get('question').trim(),
          answer: f.get('answer').trim()
        };
      if (f.get('code').trim()) card.code = f.get('code').trim();
      if (!validateCards([card])) {
        toast('Completa el tema, la pregunta y la respuesta.');
        return;
      }
      state.cards.push(card);
      state.session.queue.push(card.id);
      state.session.total++;
      persist();
      d.close();
      render();
      toast('Tu nueva idea ya está en la colección.');
    };
  }

  function importCards() {
    const d = openDialog('Trae tus propias tarjetas.',
      `<p>Importa un JSON con una lista de tarjetas. Cada una debe tener <code>id</code>, <code>topic</code>, <code>question</code> y <code>answer</code>. <code>code</code> es opcional.</p><p class="tiny">Esto sustituye tu colección actual y empieza una ronda nueva. Exporta primero tus tarjetas si quieres conservarlas.</p><label class="form-field">Archivo de tarjetas<input type="file" id="cards-file" accept=".json,application/json"></label><p id="import-message" role="status"></p><div class="modal-actions"><button class="button primary" id="confirm-import" disabled>Importar colección</button></div>`
      );
    let pending = null,
      importVersion = 0;
    d.addEventListener('close', () => {
      importVersion++;
    }, {
      once: true
    });
    d.querySelector('input').onchange = async e => {
      const version = ++importVersion;
      pending = null;
      d.querySelector('#confirm-import').disabled = true;
      try {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) throw new Error('El archivo debe pesar menos de 3 MB.');
        const data = JSON.parse(await file.text());
        if (!validateCards(data)) throw new Error(
          'Revisa el formato: entre 1 y 500 tarjetas, identificadores únicos y campos de texto completos.');
        if (version !== importVersion || !d.open) return;
        pending = data.map(({
          id,
          topic,
          question,
          answer,
          code
        }) => ({
          id,
          topic,
          question,
          answer,
          ...(code ? {
            code
          } : {})
        }));
        d.querySelector('#import-message').textContent = `${data.length} tarjetas listas para importar.`;
        d.querySelector('#confirm-import').disabled = false;
      } catch (err) {
        if (version !== importVersion || !d.open) return;
        d.querySelector('#import-message').textContent = err instanceof SyntaxError ?
          'El archivo no contiene JSON válido.' : err.message;
      }
    };
    d.querySelector('#confirm-import').onclick = () => {
      if (!pending) return;
      state.cards = pending;
      state.session = createSession(pending);
      persist();
      d.close();
      render();
      toast('Colección importada.');
    };
  }

  return {
    help,
    settings,
    search,
    newCard,
    importCards
  };
}
