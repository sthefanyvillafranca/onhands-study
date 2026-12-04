import {
  icon,
  escapeHTML as esc,
  toast,
  openDialog
} from '../ui.js';
import {
  topicsOf
} from '../core/study.js';
import {
  MAX_CARDS,
  cards as examples,
  validateCards
} from '../data/content.js';
import {
  isSyllabus,
  cardsFromSyllabus,
  cardsFromList,
  diagramsFromSyllabus
} from '../core/syllabus.js';
import {
  MAX_CUSTOM_DIAGRAMS,
  validDiagramCollection
} from '../core/diagrams.js';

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
      `<p class="modal-lead">Puedes explorar con las manos, con el ratón o con el teclado. Elige lo que te resulte cómodo.</p><div class="help-grid"><div>${icon('pinch')}<h3>Mueve y acerca</h3><p>Un pinch mueve el diagrama. Dos pinches, uno con cada mano, controlan el zoom. Ábrelo en pantalla grande para estudiarlo con calma.</p><span><kbd>Arrastrar</kbd> <kbd>Rueda</kbd> <kbd>F</kbd></span></div><div>${icon('hand')}<h3>Abre para descubrir</h3><p>Mantén la palma quieta medio segundo para revelar una tarjeta o entrar en un nodo.</p><kbd>Espacio</kbd></div><div>${icon('swipe')}<h3>Recuerda y continúa</h3><p>Después de revelar, desliza a la derecha si la sabías o a la izquierda para repasarla. Si te equivocas al marcarla, deshaz.</p><span><kbd>←</kbd> <kbd>→</kbd> <kbd>Z</kbd></span></div><div>${icon('focus')}<h3>Vuelve al principio</h3><p>Cierra el puño para centrar el mapa o empezar una práctica libre cuando termines las tarjetas de hoy.</p><kbd>R</kbd></div></div><div class="help-footer">${icon('camera')} Para los gestos, activa la cámara y procura que tus manos tengan buena luz.</div>`
      );
  }

  function settings() {
    const d = openDialog('Haz espacio a tu manera.',
      `<p class="modal-lead">Un ambiente que acompañe a tus ideas.</p><fieldset class="setting-field"><legend>La luz de tu espacio</legend><div class="theme-options">${[['dawn','Atardecer'],['forest','Bosque'],['night','Noche']].map(([id,label]) => `<button class="theme-swatch ${id}" data-theme="${id}" aria-pressed="${state.preferences.atmosphere === id}"><span></span>${label}</button>`).join('')}</div></fieldset><label class="setting-toggle"><span><strong>Más contraste</strong><small>Paneles más sólidos y bordes más visibles.</small></span><input type="checkbox" id="contrast-toggle" ${state.preferences.contrast ? 'checked' : ''}></label><label class="setting-toggle"><span><strong>Movimiento suave</strong><small>Animaciones y transiciones del espacio.</small></span><input type="checkbox" id="motion-toggle" ${state.preferences.motion ? 'checked' : ''}></label><div class="help-footer">${icon('lock')} Tus tarjetas, diagramas y progreso se guardan en este navegador. En «Tu copia» puedes descargarlos para conservarlos o trasladarlos a otro equipo.</div>`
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
        subtitle: 'Herramienta',
        route: id
      }));
      state.cards.forEach(card => items.push({
        name: card.question,
        subtitle: card.topic,
        route: 'flashcards',
        card
      }));
      const found = items.filter(i => normalize(`${i.name} ${i.subtitle}`).includes(q)).slice(0, 8);
      results.innerHTML = found.length ? found.map((i, n) =>
        `<button class="search-result" data-result="${n}">${icon(i.card ? 'cards' : 'spark')}<span><strong>${esc(i.name)}</strong><small>${esc(i.subtitle)}</small></span></button>`
        ).join('') : '<p class="empty-search">No encuentro esa idea. Prueba con otra palabra.</p>';
      results.querySelectorAll('[data-result]').forEach(b => b.onclick = () => {
        const i = found[Number(b.dataset.result)];
        d.close();
        navigate(i.route);
        if (i.card) cardForm(i.card);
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

  // Un mismo formulario crea una tarjeta o edita una existente. Editar conserva su calendario de repaso.
  function cardForm(card) {
    const value = key => esc(card?.[key] ?? '');
    const d = openDialog(card ? 'Afina esta idea.' : 'Una nueva idea para recordar.', `
      <form id="card-form">
        <label class="form-field">Tema
          <input name="topic" maxlength="80" list="topic-options" placeholder="Por ejemplo, Bases de datos" value="${card ? value('topic') : esc(state.study.topic ?? '')}" required>
          <datalist id="topic-options">${topicsOf(state.cards).map(topic => `<option value="${esc(topic.name)}">`).join('')}</datalist>
        </label>
        <label class="form-field">Pregunta<textarea name="question" rows="2" maxlength="1000" placeholder="¿Qué te gustaría entender mejor?" required>${value('question')}</textarea></label>
        <label class="form-field">Respuesta<textarea name="answer" rows="4" maxlength="4000" placeholder="Explícalo con tus palabras." required>${value('answer')}</textarea></label>
        <label class="form-field">Código o fórmula <span class="tiny">Opcional</span><input name="code" maxlength="1000" placeholder="w = w − α · derivada(w)" value="${value('code')}"></label>
        <div class="modal-actions"><button class="button primary" type="submit">${icon(card ? 'check' : 'plus')} ${card ? 'Guardar cambios' : 'Guardar tarjeta'}</button></div>
      </form>`);
    d.querySelector('form').onsubmit = event => {
      event.preventDefault();
      if (!card && state.cards.length >= MAX_CARDS) {
        toast(`Tu espacio admite hasta ${MAX_CARDS} tarjetas.`);
        return;
      }
      const form = new FormData(event.target);
      const next = {
        id: card?.id ?? crypto.randomUUID(),
        topic: form.get('topic').trim(),
        question: form.get('question').trim(),
        answer: form.get('answer').trim()
      };
      if (form.get('code').trim()) next.code = form.get('code').trim();
      if (!validateCards([next])) {
        toast('Completa el tema, la pregunta y la respuesta.');
        return;
      }
      const index = card ? state.cards.findIndex(item => item.id === card.id) : -1;
      if (index >= 0) state.cards[index] = next;
      else state.cards.push(next);
      void persist();
      d.close();
      render();
      toast(card ? 'Tarjeta actualizada.' : 'Tu nueva idea ya está en la colección.');
    };
  }

  function removeCards(ids) {
    state.cards = state.cards.filter(card => !ids.has(card.id));
    state.progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !ids.has(id)));
    if (!state.cards.some(card => card.topic === state.study.topic)) state.study.topic = null;
    void persist();
    render();
  }

  function deleteCard(id) {
    const card = state.cards.find(item => item.id === id);
    if (!card) return;
    const d = openDialog('¿Eliminar esta tarjeta?', `
      <p>«${esc(card.question)}»</p>
      <p class="tiny">Se borrará de este navegador junto con su calendario de repaso. No se puede deshacer.</p>
      <div class="modal-actions">
        <button class="button subtle" id="keep-card">Conservar</button>
        <button class="button danger-solid" id="confirm-delete-card">${icon('trash')} Eliminar tarjeta</button>
      </div>`);
    d.querySelector('#keep-card').onclick = () => d.close();
    d.querySelector('#confirm-delete-card').onclick = () => {
      removeCards(new Set([id]));
      d.close();
      toast('Tarjeta eliminada.');
    };
  }

  // Un tema es la etiqueta que comparten sus tarjetas: renombrarlo o eliminarlo actúa sobre todas.
  function editTopic(name) {
    const count = state.cards.filter(card => card.topic === name).length;
    if (!count) return;
    const d = openDialog('Cuida este tema.', `
      <form id="topic-form">
        <label class="form-field">Nombre del tema<input name="topic" maxlength="80" value="${esc(name)}" required></label>
        <p class="tiny">Si usas el nombre de otro tema, sus tarjetas se juntan.</p>
        <div class="modal-actions">
          <button class="text-button danger" id="delete-topic" type="button">${icon('trash')} Eliminar tema y sus ${count} tarjetas</button>
          <button class="button primary" type="submit">${icon('check')} Guardar nombre</button>
        </div>
      </form>`);
    d.querySelector('form').onsubmit = event => {
      event.preventDefault();
      const next = new FormData(event.target).get('topic').trim();
      if (!next) return;
      state.cards = state.cards.map(card => card.topic === name ? {
        ...card,
        topic: next
      } : card);
      if (state.study.topic === name) state.study.topic = next;
      void persist();
      d.close();
      render();
      toast('Tema actualizado.');
    };
    const remove = d.querySelector('#delete-topic');
    remove.onclick = () => {
      if (remove.dataset.armed !== 'true') {
        remove.dataset.armed = 'true';
        remove.innerHTML = `${icon('trash')} Sí, eliminar ${count} tarjetas para siempre`;
        return;
      }
      removeCards(new Set(state.cards.filter(card => card.topic === name).map(card => card.id)));
      d.close();
      toast('Tema eliminado.');
    };
  }

  // Importar añade tarjetas: acepta una lista de tarjetas o un temario completo, del que salen
  // también los mapas de cada módulo. Nunca pisa una tarjeta existente ni su calendario.
  function importCards() {
    const exampleIds = new Set(examples.map(card => card.id));
    const d = openDialog('Trae tus propias tarjetas.', `
      <p>Elige un archivo JSON: una lista de tarjetas (<code>topic</code>, <code>question</code>, <code>answer</code> y, si quieres, <code>code</code>) o un temario completo con módulos y lecciones.</p>
      <p class="tiny">Se añaden a tu colección. Las tarjetas que ya tienes y su calendario se conservan.</p>
      <label class="form-field">Archivo<input type="file" id="cards-file" accept=".json,application/json"></label>
      <p id="import-message" role="status"></p>
      <div id="import-options"></div>
      <div class="modal-actions"><button class="button primary" id="confirm-import" disabled>Añadir tarjetas</button></div>`);
    const message = d.querySelector('#import-message');
    const options = d.querySelector('#import-options');
    const confirm = d.querySelector('#confirm-import');
    let pending = null,
      importVersion = 0;
    d.addEventListener('close', () => {
      importVersion++;
    }, {
      once: true
    });
    d.querySelector('input').onchange = async event => {
      const version = ++importVersion;
      pending = null;
      confirm.disabled = true;
      options.innerHTML = '';
      try {
        const file = event.target.files[0];
        if (!file) return;
        if (file.size > 3 * 1024 * 1024) throw new Error('El archivo debe pesar menos de 3 MB.');
        const data = JSON.parse(await file.text());
        const syllabus = isSyllabus(data);
        const source = syllabus ? cardsFromSyllabus(data) : {
          cards: cardsFromList(data, () => crypto.randomUUID())
        };
        if (!validateCards(source.cards)) throw new Error(
          `Revisa el formato: entre 1 y ${MAX_CARDS} tarjetas, con tema, pregunta y respuesta completos.`);
        if (version !== importVersion || !d.open) return;
        const taken = new Set(state.cards.map(card => card.id));
        // De un temario ya importado solo entra lo nuevo; en una lista suelta, un identificador
        // repetido recibe otro para no confundirse con la tarjeta existente.
        const cards = syllabus ? source.cards.filter(card => !taken.has(card.id)) : source.cards.map(card => taken.has(
          card.id) ? {
          ...card,
          id: crypto.randomUUID()
        } : card);
        const titles = new Set(state.diagrams.map(diagram => diagram.title));
        const maps = syllabus ? diagramsFromSyllabus(data, () => crypto.randomUUID()).filter(diagram => !titles.has(
          diagram.title)) : [];
        const leftovers = state.cards.filter(card => exampleIds.has(card.id));
        if (!cards.length && !maps.length) throw new Error('Ya tienes todo lo que trae este archivo.');
        pending = {
          cards,
          maps,
          leftovers
        };
        const parts = syllabus ?
          `${source.counts.flashcards} del temario, ${source.counts.exercises} ejercicios y ${source.counts.glossary} términos del glosario` :
          `${topicsOf(cards).length} temas`;
        message.textContent = `${cards.length} tarjetas nuevas (${parts}).`;
        options.innerHTML = `
          ${maps.length ? `<label class="restore-consent"><input type="checkbox" id="import-maps" checked> Añadir también ${maps.length} mapas a Diagramas, uno por módulo.</label>` : ''}
          ${leftovers.length ? `<label class="restore-consent"><input type="checkbox" id="drop-examples" checked> Quitar las ${leftovers.length} tarjetas de ejemplo.</label>` : ''}`;
        confirm.disabled = false;
      } catch (error) {
        if (version !== importVersion || !d.open) return;
        message.textContent = error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message;
      }
    };
    confirm.onclick = () => {
      if (!pending) return;
      const dropExamples = Boolean(d.querySelector('#drop-examples')?.checked);
      const withMaps = Boolean(d.querySelector('#import-maps')?.checked);
      const kept = dropExamples ? state.cards.filter(card => !exampleIds.has(card.id)) : state.cards;
      if (kept.length + pending.cards.length > MAX_CARDS) {
        message.textContent =
          `Tu espacio admite hasta ${MAX_CARDS} tarjetas: tendrías ${kept.length + pending.cards.length}. Elimina algún tema antes.`;
        return;
      }
      const maps = withMaps ? pending.maps.slice(0, Math.max(0, MAX_CUSTOM_DIAGRAMS - state.diagrams.length)) : [];
      const diagrams = [...state.diagrams, ...maps];
      if (maps.length && !validDiagramCollection(diagrams)) {
        message.textContent = 'Los mapas de este archivo no se pudieron leer. Desmarca la casilla para importar solo las tarjetas.';
        return;
      }
      if (dropExamples) {
        state.progress = Object.fromEntries(Object.entries(state.progress).filter(([id]) => !exampleIds.has(id)));
        if (!kept.some(card => card.topic === state.study.topic)) state.study.topic = null;
      }
      state.cards = [...kept, ...pending.cards];
      state.diagrams = diagrams;
      void persist();
      d.close();
      render();
      const skipped = withMaps ? pending.maps.length - maps.length : 0;
      toast(`${pending.cards.length} tarjetas añadidas${maps.length ? ` y ${maps.length} mapas` : ''}.${skipped ? ` ${skipped} mapas no cabían: el límite es ${MAX_CUSTOM_DIAGRAMS}.` : ''}`);
    };
  }

  return {
    help,
    settings,
    search,
    cardForm,
    deleteCard,
    editTopic,
    importCards
  };
}
