import {
  icon,
  escapeHTML as esc,
  openDialog
} from '../ui.js';
import {
  MAX_MOOD_IMAGES,
  MOOD_SIZE_NAMES,
  moveInMoodboard,
  orderMoodboard,
  nextMoodSize,
  removeFromMoodboard
} from '../core/moodboard.js';

// Cuánto hay que mover el ratón, o mantener el dedo, para que un toque se convierta en arrastre.
const DRAG_DISTANCE = 6;
const LONG_PRESS_MS = 350;

const isImage = file => file?.type?.startsWith('image/');

// El moodboard de una mesa: una cuadrícula que se rellena sola («dense»), así que al arrastrar
// una imagen las demás se recolocan y todo encaja sin huecos. Con el ratón se arrastra; con el
// dedo, manteniéndolo un momento; con el teclado, con las flechas.
export function renderMoodboard(host, {
  board,
  onChange,
  onAdd
}) {
  const reduced = () => document.documentElement.dataset.motion === 'false' || matchMedia(
    '(prefers-reduced-motion: reduce)').matches;
  host.innerHTML = `
    <section class="moodboard" aria-labelledby="mood-heading">
      <div class="table-lists-head">
        <h3 id="mood-heading">${icon('spark')} Moodboard</h3>
        <button type="button" class="button subtle" data-mood-add>${icon('plus')} Añadir imágenes</button>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-mood-file>
      </div>
      <p class="mood-hint">${board.length ? 'Arrastra una imagen para cambiarla de sitio: las demás se recolocan y encajan solas. En el móvil, mantenla pulsada un momento. Con el teclado, las flechas.' : 'Imágenes para inspirarte: añádelas, suéltalas aquí desde tu ordenador o pégalas con Ctrl+V.'}</p>
      <div class="mood-grid" data-mood-grid>
        ${board.map((item, index) => `
          <figure class="mood-tile size-${item.size}" data-mood="${esc(item.id)}" tabindex="0" aria-label="${esc(`Imagen ${index + 1} de ${board.length}, ${MOOD_SIZE_NAMES[item.size]}. Flechas para moverla, Intro para verla en grande.`)}">
            <img src="${esc(item.image)}" alt="" draggable="false">
            <span class="mood-tools">
              <button type="button" data-mood-size title="Tamaño: ${MOOD_SIZE_NAMES[item.size]}. Pulsa para cambiarlo" aria-label="Cambiar el tamaño (ahora ${MOOD_SIZE_NAMES[item.size]})">${icon('expand')}</button>
              <button type="button" data-mood-remove title="Quitar del moodboard" aria-label="Quitar del moodboard">${icon('trash')}</button>
            </span>
          </figure>`).join('')}
        ${board.length < MAX_MOOD_IMAGES ? `<button type="button" class="mood-drop" data-mood-add>${icon('plus')}<span>Añadir o soltar imágenes</span></button>` : ''}
      </div>
    </section>`;
  const section = host.querySelector('.moodboard');
  const grid = host.querySelector('[data-mood-grid]');
  const fileInput = host.querySelector('[data-mood-file]');
  const tileOf = element => element?.closest?.('[data-mood]');
  const currentIds = () => [...grid.querySelectorAll('[data-mood]')].map(tile => tile.dataset.mood);

  // Las demás imágenes se deslizan a su nuevo sitio en lugar de saltar.
  function flip(mutate) {
    const tiles = [...grid.children];
    const before = new Map(tiles.map(tile => [tile, tile.getBoundingClientRect()]));
    mutate();
    if (reduced()) return;
    for (const tile of tiles) {
      if (tile.classList.contains('is-placeholder')) continue;
      const from = before.get(tile),
        to = tile.getBoundingClientRect();
      const dx = from.left - to.left,
        dy = from.top - to.top;
      if (dx || dy) tile.animate([{
        transform: `translate(${dx}px, ${dy}px)`
      }, {
        transform: 'none'
      }], {
        duration: 180,
        easing: 'ease-out'
      });
    }
  }

  // ——— Añadir ———
  section.addEventListener('click', event => {
    if (event.target.closest('[data-mood-add]')) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files].filter(isImage);
    fileInput.value = '';
    if (files.length) onAdd(files);
  });
  section.addEventListener('dragover', event => {
    if (![...(event.dataTransfer?.types ?? [])].includes('Files')) return;
    event.preventDefault();
    section.classList.add('is-dropping');
  });
  section.addEventListener('dragleave', event => {
    if (!section.contains(event.relatedTarget)) section.classList.remove('is-dropping');
  });
  section.addEventListener('drop', event => {
    const files = [...(event.dataTransfer?.files ?? [])].filter(isImage);
    if (!files.length) return;
    event.preventDefault();
    section.classList.remove('is-dropping');
    onAdd(files);
  });

  // ——— Tamaño, quitar y ver en grande ———
  grid.addEventListener('click', event => {
    const tile = tileOf(event.target);
    if (!tile) return;
    if (event.target.closest('[data-mood-size]')) onChange(nextMoodSize(board, tile.dataset.mood));
    else if (event.target.closest('[data-mood-remove]')) {
      const button = event.target.closest('[data-mood-remove]');
      // Quitar pide un segundo toque, para no borrar una imagen sin querer.
      if (button.dataset.armed !== 'true') {
        button.dataset.armed = 'true';
        button.classList.add('is-armed');
        button.title = 'Pulsa otra vez para quitarla';
        button.innerHTML = icon('check');
        return;
      }
      onChange(removeFromMoodboard(board, tile.dataset.mood));
    }
  });
  const open = tile => {
    const item = board.find(entry => entry.id === tile.dataset.mood);
    if (!item) return;
    const dialog = openDialog('Del moodboard', '<div class="image-zoom"></div>', 'image-dialog');
    const img = document.createElement('img');
    img.src = item.image;
    img.alt = '';
    dialog.querySelector('.image-zoom').append(img);
  };

  // ——— Teclado: las flechas la mueven, Intro la abre ———
  grid.addEventListener('keydown', event => {
    const tile = event.target.closest?.('[data-mood]');
    if (!tile || event.target !== tile) return;
    const index = currentIds().indexOf(tile.dataset.mood);
    const step = {
      ArrowLeft: -1,
      ArrowUp: -1,
      ArrowRight: 1,
      ArrowDown: 1
    } [event.key];
    if (step) {
      event.preventDefault();
      const next = index + step;
      if (next < 0 || next >= board.length) return;
      onChange(moveInMoodboard(board, tile.dataset.mood, next), tile.dataset.mood);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open(tile);
    }
  });

  // ——— Arrastrar ———
  let press = null;

  function startDrag() {
    const tile = press.tile;
    const box = tile.getBoundingClientRect();
    press.dragging = true;
    press.offset = {
      x: press.x - box.left,
      y: press.y - box.top
    };
    // Lo que se ve bajo el dedo o el ratón es una copia; la imagen original queda como hueco.
    const ghost = tile.cloneNode(true);
    ghost.classList.add('mood-ghost');
    ghost.removeAttribute('tabindex');
    ghost.style.width = `${box.width}px`;
    ghost.style.height = `${box.height}px`;
    document.body.append(ghost);
    press.ghost = ghost;
    tile.classList.add('is-placeholder');
    section.classList.add('is-sorting');
    moveGhost(press.x, press.y);
    navigator.vibrate?.(8);
  }

  function moveGhost(x, y) {
    press.ghost.style.transform = `translate(${x - press.offset.x}px, ${y - press.offset.y}px) rotate(-2.5deg) scale(1.03)`;
  }

  // La imagen se cuela delante o detrás de la que tiene debajo, según de dónde venga.
  function sortOver(x, y) {
    const target = tileOf(document.elementFromPoint(x, y));
    if (!target || target === press.tile) {
      press.over = null;
      return;
    }
    if (target === press.over) return;
    press.over = target;
    const tiles = [...grid.querySelectorAll('[data-mood]')];
    const from = tiles.indexOf(press.tile),
      to = tiles.indexOf(target);
    flip(() => (from < to ? target.after(press.tile) : target.before(press.tile)));
  }

  // Cerca del borde de la ventana, la página se desplaza sola.
  function autoScroll(y) {
    const edge = 70;
    if (y < edge) scrollBy(0, -14);
    else if (y > innerHeight - edge) scrollBy(0, 14);
  }

  function onMove(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    const distance = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    if (!press.dragging) {
      if (press.touch) {
        // Con el dedo, moverse antes de tiempo es desplazar la página, no arrastrar.
        if (distance > 10) cancel();
        return;
      }
      if (distance < DRAG_DISTANCE) return;
      startDrag();
    }
    event.preventDefault();
    moveGhost(event.clientX, event.clientY);
    sortOver(event.clientX, event.clientY);
    autoScroll(event.clientY);
  }

  // Mientras se arrastra con el dedo, la página no se desplaza.
  function onTouchMove(event) {
    if (press?.dragging) event.preventDefault();
  }

  function finish(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    const {
      dragging,
      tile
    } = press;
    const ids = dragging ? currentIds() : null;
    cancel();
    if (dragging) {
      const before = board.map(item => item.id).join('|');
      if (ids.join('|') !== before) onChange(orderMoodboard(board, ids), tile.dataset.mood);
    } else if (event.type === 'pointerup') open(tile);
  }

  function cancel() {
    if (!press) return;
    clearTimeout(press.timer);
    press.ghost?.remove();
    press.tile.classList.remove('is-placeholder');
    section.classList.remove('is-sorting');
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerup', finish);
    removeEventListener('pointercancel', finish);
    removeEventListener('touchmove', onTouchMove);
    removeEventListener('keydown', onEscape);
    press = null;
  }

  function onEscape(event) {
    if (event.key !== 'Escape' || !press?.dragging) return;
    // Esc deja todo como estaba.
    const order = board.map(item => item.id);
    cancel();
    flip(() => order.forEach(id => grid.append(grid.querySelector(`[data-mood="${CSS.escape(id)}"]`))));
    grid.append(...grid.querySelectorAll('.mood-drop'));
  }

  grid.addEventListener('pointerdown', event => {
    const tile = tileOf(event.target);
    if (!tile || event.button > 0 || event.target.closest('button')) return;
    cancel();
    press = {
      tile,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      touch: event.pointerType !== 'mouse',
      dragging: false,
      over: null
    };
    if (press.touch) press.timer = setTimeout(() => {
      if (press && !press.dragging) startDrag();
    }, LONG_PRESS_MS);
    addEventListener('pointermove', onMove, {
      passive: false
    });
    addEventListener('pointerup', finish);
    addEventListener('pointercancel', finish);
    addEventListener('touchmove', onTouchMove, {
      passive: false
    });
    addEventListener('keydown', onEscape);
  });
  // El menú del navegador al mantener pulsada una imagen estorbaría al arrastre.
  grid.addEventListener('contextmenu', event => {
    if (tileOf(event.target)) event.preventDefault();
  });

  return {
    // Tras moverla con el teclado, el foco sigue en la misma imagen.
    focus(id) {
      grid.querySelector(`[data-mood="${CSS.escape(id)}"]`)?.focus();
    },
    dispose: cancel
  };
}
