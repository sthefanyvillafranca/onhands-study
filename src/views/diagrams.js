import {
  diagrams
} from '../data/content.js';
import {
  fitView,
  zoomAt
} from '../core/geometry.js';
import {
  MAX_CUSTOM_DIAGRAMS,
  detailHeights
} from '../core/diagrams.js';
import {
  linkCounts
} from '../core/links.js';
import {
  downloadJSON
} from '../core/storage.js';
import {
  icon,
  escapeHTML as esc,
  openDialog,
  toast
} from '../ui.js';
import {
  importDiagram
} from './diagram-import.js';
import {
  NODE_SIZE,
  NODE_COLORS,
  NODE_ICONS,
  blankDiagram,
  copyDiagram,
  addNode,
  moveNode,
  updateNode,
  removeNode,
  toggleEdge,
  connectionsOf,
  renameDiagram,
  frame,
  edgeView,
  setEdge
} from '../core/diagram-edit.js';
import {
  createHistory
} from '../core/history.js';
import {
  createTouches
} from '../core/pinch.js';

const COLOR_NAMES = {
  mint: 'Verde',
  blue: 'Azul',
  peach: 'Melocotón',
  lavender: 'Lavanda'
};
const ICON_NAMES = {
  spark: 'Idea',
  nodes: 'Conexión',
  cards: 'Tarjetas',
  eye: 'Observar',
  check: 'Hecho',
  leaf: 'Hoja',
  lab: 'Experimento',
  hand: 'Mano',
  key: 'Teclado',
  camera: 'Cámara'
};

export function mountDiagrams(container, {
  bus,
  help,
  customDiagrams = [],
  saveDiagrams,
  cards = () => [],
  cardFromIdea = null
}) {
  let own = [...customDiagrams],
    collection = [...diagrams, ...own];
  let diagram = collection[0],
    view, fitted, hovered, dragging, activeDialog;
  let editing = false,
    selected = null,
    connecting = false,
    nodeDrag = null,
    saveTimer = 0,
    dirty = false,
    expandedBefore = false,
    counts = new Map(),
    heights = new Map(),
    detailShown = false,
    fittedSize = '';
  const abort = new AbortController();
  container.innerHTML =
    `<div class="page-heading compact"><div><p class="eyebrow">EXPLORA LAS CONEXIONES</p><h1>Un mapa para tus ideas.</h1><p>Al acercarte, descubres un poco más.</p></div><div class="heading-actions"><button class="button subtle" id="new-map">${icon('plus')} Nuevo mapa</button><button class="button subtle" id="add-diagram">${icon('upload')} Importar</button><button class="icon-button" id="diagram-help" aria-label="Guía de gestos" title="Guía de gestos">${icon('help')}</button></div></div><div class="diagram-shell"><div class="diagram-toolbar"><label class="select-wrap">${icon('nodes')}<span class="select-label">Mapa</span><select id="diagram-select" aria-label="Elegir diagrama"></select></label><span class="tiny" id="diagram-count"></span><div class="diagram-file-actions"><button class="icon-button" id="edit-diagram" aria-label="Editar mapa" aria-pressed="false" title="Editar mapa">${icon('edit')}</button><button class="icon-button" id="export-diagram" aria-label="Exportar diagrama" title="Exportar diagrama JSON">${icon('download')}</button><button class="icon-button" id="delete-diagram" aria-label="Eliminar mi diagrama" title="Eliminar mi diagrama" hidden>${icon('trash')}</button><button class="icon-button" id="reset-view" aria-label="Centrar diagrama" title="Centrar · R">${icon('focus')}</button><button class="icon-button" id="expand-diagram" aria-label="Ver en pantalla grande" aria-pressed="false" title="Pantalla grande · F">${icon('expand')}</button></div></div><div class="diagram-stage"><div class="diagram-viewport" id="diagram-viewport" tabindex="0" aria-label="Lienzo de ideas. Arrastra para mover, usa la rueda para acercar, R para centrar."><div class="diagram-world" id="diagram-world"></div><div class="map-edit-bar" id="map-edit-bar" hidden><button class="button primary" id="add-node">${icon('plus')} Añadir idea</button><button class="icon-button" id="undo-map" aria-label="Deshacer" title="Deshacer · Ctrl+Z" disabled>${icon('undo')}</button><button class="icon-button" id="redo-map" aria-label="Rehacer" title="Rehacer · Ctrl+Mayús+Z" disabled>${icon('redo')}</button><button class="button subtle" id="done-editing">${icon('check')} Listo</button></div></div><div class="map-footer"><div class="map-instruction">${icon('pinch')} Arrastra para explorar <span>·</span> Acércate para descubrir</div><span id="semantic-level">Visión general</span><div class="zoom-controls"><button class="icon-button" id="zoom-out" aria-label="Alejar">${icon('minus')}</button><output id="zoom-value">100%</output><button class="icon-button" id="zoom-in" aria-label="Acercar">${icon('plus')}</button></div></div></div><div class="diagram-note idle" id="diagram-note"></div></div>`;
  const viewport = container.querySelector('#diagram-viewport'),
    world = container.querySelector('#diagram-world');
  const select = container.querySelector('#diagram-select');
  const on = (el, event, fn, opts = {}) => el.addEventListener(event, fn, {
    ...opts,
    signal: abort.signal
  });

  const nodeMarkup = n =>
    `<button class="graph-node ${n.color}${n.id === selected ? ' selected' : ''}" data-node="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;min-height:${n.h}px;--detail-min:${heights.get(n.id)?.min ?? n.h}px;${heights.get(n.id)?.max ? `--detail-max:${heights.get(n.id).max}px;` : ''}"><span class="node-icon">${icon(n.icon)}</span><strong>${esc(n.title)}</strong><span class="node-subtitle">${esc(n.subtitle)}</span><span class="node-detail">${esc(n.detail)}</span>${counts.get(n.id) ? `<span class="node-cards" title="${counts.get(n.id)} ${counts.get(n.id) === 1 ? 'tarjeta sale' : 'tarjetas salen'} de esta idea">${icon('cards')}${counts.get(n.id)}</span>` : ''}</button>`;
  // Cada conexión es una curva entre dos ideas. Las flechas usan un marcador SVG; el texto va en el
  // punto medio de la curva. Un extremo sin flecha lleva un punto.
  const edgesMarkup = () => `<defs><marker id="edge-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 9 5 0 9z"/></marker></defs>${diagram.edges.map(([from,to,options]) => {
        const a = diagram.nodes.find(n => n.id === from), b = diagram.nodes.find(n => n.id === to), down = Math.abs(b.y-a.y) > 160;
        const x1 = down ? a.x+a.w/2 : a.x+(b.x>a.x ? a.w:0), y1 = down ? a.y+(b.y>a.y ? a.h:0) : a.y+a.h/2;
        const x2 = down ? b.x+b.w/2 : b.x+(b.x>a.x ? 0:b.w), y2 = down ? b.y+(b.y>a.y ? 0:b.h) : b.y+b.h/2;
        const path = down ? `M${x1} ${y1} C${x1} ${(y1+y2)/2},${x2} ${(y1+y2)/2},${x2} ${y2}` : `M${x1} ${y1} C${(x1+x2)/2} ${y1},${(x1+x2)/2} ${y2},${x2} ${y2}`;
        const arrow = options?.arrow ?? 'none', label = options?.label ?? '';
        const [cx1, cy1, cx2, cy2] = down ? [x1, (y1+y2)/2, x2, (y1+y2)/2] : [(x1+x2)/2, y1, (x1+x2)/2, y2];
        const mx = (x1 + 3*cx1 + 3*cx2 + x2) / 8, my = (y1 + 3*cy1 + 3*cy2 + y2) / 8;
        const markers = `${arrow !== 'none' ? ' marker-end="url(#edge-arrow)"' : ''}${arrow === 'both' ? ' marker-start="url(#edge-arrow)"' : ''}`;
        return `<path d="${path}"${markers}/>${arrow === 'both' ? '' : `<circle cx="${x1}" cy="${y1}" r="3"/>`}${arrow === 'none' ? `<circle cx="${x2}" cy="${y2}" r="3"/>` : ''}${label.trim() ? `<text class="edge-label" x="${mx}" y="${my}">${esc(label.trim())}</text>` : ''}`;
      }).join('')}`;
  const graphMarkup = () =>
    `<svg class="connections" viewBox="0 0 ${diagram.width} ${diagram.height}" aria-hidden="true">${edgesMarkup()}</svg>${diagram.nodes.map(nodeMarkup).join('')}`;

  function apply() {
    world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.scale})`;
    const ratio = view.scale / fitted.scale;
    // Al editar las ideas conservan su tamaño: se colocan tal como se verán de lejos.
    const detail = ratio >= 1.65 && !editing;
    world.classList.toggle('show-detail', detail);
    if (detail !== detailShown) {
      detailShown = detail;
      markClipped();
    }
    container.querySelector('#zoom-value').textContent = `${Math.round(ratio * 100)}%`;
    container.querySelector('#semantic-level').textContent = diagram.type === 'image' ? 'Tu diagrama · vista libre' :
      ratio >= 1.65 ? 'Detalle · mira un poco más de cerca' : 'Visión general';
  }

  // Una idea que no puede crecer del todo (tiene otra debajo) se desvanece por abajo para avisar
  // de que hay más: elegirla la abre entera.
  function markClipped() {
    if (!detailShown) return;
    world.querySelectorAll('[data-node]:not(.selected)').forEach(element => element.classList.toggle('clipped',
      element.scrollHeight > element.clientHeight + 2));
  }

  function fit() {
    fittedSize = `${viewport.clientWidth}x${viewport.clientHeight}`;
    fitted = fitView(viewport.clientWidth, viewport.clientHeight, diagram.width, diagram.height, 56);
    view = {
      ...fitted
    };
    apply();
  }

  function refreshSelect() {
    select.innerHTML =
      `<optgroup label="Ejemplos">${diagrams.map(d => `<option value="${esc(d.id)}">${esc(d.title)}</option>`).join('')}</optgroup>${own.length ? `<optgroup label="Mis diagramas">${own.map(d => `<option value="${esc(d.id)}">${esc(d.title)}</option>`).join('')}</optgroup>` : ''}`;
    select.value = diagram.id;
    container.querySelector('#delete-diagram').hidden = !own.some(d => d.id === diagram.id);
    container.querySelector('#edit-diagram').hidden = diagram.type === 'image';
  }

  function draw(keepView = false) {
    counts = diagram.type === 'image' ? new Map() : linkCounts(cards(), diagram.id);
    hovered = null;
    dragging = null;
    viewport.classList.remove('dragging');
    world.style.width = `${diagram.width}px`;
    world.style.height = `${diagram.height}px`;
    world.classList.toggle('image-diagram', diagram.type === 'image');
    if (diagram.type === 'image') {
      world.replaceChildren();
      const img = document.createElement('img');
      img.className = 'diagram-image';
      img.src = diagram.image;
      img.alt = diagram.title;
      img.draggable = false;
      img.width = diagram.width;
      img.height = diagram.height;
      world.append(img);
      container.querySelector('#diagram-count').textContent = 'Imagen personal';
      container.querySelector('#diagram-note').innerHTML =
        `<span class="note-icon">${icon('eye')}</span><div><h3>${esc(diagram.title)}</h3><p>Arrastra y amplía para explorar tu imagen. Las imágenes no contienen nodos interactivos.</p></div>`;
    } else {
      heights = detailHeights(diagram.nodes);
      world.innerHTML = graphMarkup();
      container.querySelector('#diagram-count').textContent = `${diagram.nodes.length} ideas conectadas`;
      container.querySelector('#diagram-note').innerHTML =
        `<span class="note-icon">${icon('spark')}</span><div><h3>${esc(diagram.title)}</h3><p>Selecciona un nodo para acercarte y descubrir qué hace.</p></div>`;
    }
    // Sin idea elegida la nota no dice nada nuevo: sobre el lienzo se recoge para no taparlo.
    container.querySelector('#diagram-note').classList.add('idle');
    refreshSelect();
    if (keepView && view) {
      fitted = fitView(viewport.clientWidth, viewport.clientHeight, diagram.width, diagram.height, 56);
      apply();
    } else fit();
    markClipped();
    if (editing) renderInspector();
  }

  function focusNode(id) {
    const n = diagram.nodes?.find(n => n.id === id);
    if (!n) return;
    const scale = Math.min(fitted.scale * 2.2, viewport.clientWidth / (n.w * 1.35));
    view = {
      scale,
      x: viewport.clientWidth / 2 - (n.x + n.w / 2) * scale,
      y: viewport.clientHeight / 2 - (n.y + 105) * scale
    };
    world.querySelectorAll('[data-node]').forEach(el => el.classList.toggle('selected', el.dataset.node === id));
    const count = counts.get(n.id) ?? 0;
    container.querySelector('#diagram-note').classList.remove('idle');
    container.querySelector('#diagram-note').innerHTML =
      `<span class="note-icon ${n.color}">${icon(n.icon)}</span><div><h3>${esc(n.title)}</h3><p>${esc(n.detail)}</p>${cardFromIdea ? `<div class="note-actions"><button class="button subtle" data-card-from-node="${esc(n.id)}">${icon('plus')} Crear tarjeta de esta idea</button>${count ? `<span class="tiny">${icon('cards')} ${count} ${count === 1 ? 'tarjeta sale' : 'tarjetas salen'} de aquí</span>` : ''}</div>` : ''}</div>`;
    apply();
  }

  function zoom(factor, cx, cy) {
    const r = viewport.getBoundingClientRect();
    view = zoomAt(view, factor, cx ?? r.width / 2, cy ?? r.height / 2, fitted.scale * .5, fitted.scale * 8);
    apply();
  }
  on(container.querySelector('#add-diagram'), 'click', () => {
    if (own.length >= MAX_CUSTOM_DIAGRAMS) {
      toast('Puedes guardar hasta 20 diagramas personales. Exporta y elimina alguno para hacer sitio.');
      return;
    }
    if (editing) setEditing(false);
    activeDialog = importDiagram(async added => {
      if (abort.signal.aborted || !await saveDiagrams([...own, added])) return false;
      if (abort.signal.aborted) return true;
      own = [...own, added];
      collection = [...diagrams, ...own];
      diagram = added;
      draw();
      toast('Tu diagrama ya tiene un lugar aquí.');
      return true;
    });
  });
  on(container.querySelector('#export-diagram'), 'click', () => downloadJSON(diagram, 'onhands-diagrama.json'));
  on(container.querySelector('#delete-diagram'), 'click', () => {
    if (!own.some(d => d.id === diagram.id)) return;
    if (editing) setEditing(false);
    const id = diagram.id;
    activeDialog = openDialog('¿Quitar este diagrama?',
      `<p>Se eliminará «${esc(diagram.title)}» de este navegador. Exporta una copia antes si quieres conservarlo.</p><div class="modal-actions"><button class="button subtle" id="keep-diagram">Conservar</button><button class="button primary" id="confirm-delete-diagram">Eliminar diagrama</button></div>`
      );
    activeDialog.querySelector('#keep-diagram').onclick = () => activeDialog.close();
    activeDialog.querySelector('#confirm-delete-diagram').onclick = async () => {
      activeDialog.querySelector('#confirm-delete-diagram').disabled = true;
      const next = own.filter(d => d.id !== id);
      if (!await saveDiagrams(next)) {
        toast('No se pudo actualizar el almacenamiento.');
        activeDialog.querySelector('#confirm-delete-diagram').disabled = false;
        return;
      }
      if (abort.signal.aborted) return;
      own = next;
      collection = [...diagrams, ...own];
      diagram = collection[0];
      draw();
      activeDialog.close();
      toast('Diagrama eliminado.');
    };
  });
  on(container.querySelector('#diagram-help'), 'click', help);
  on(select, 'change', e => {
    if (editing) setEditing(false);
    diagram = collection.find(d => d.id === e.target.value);
    draw();
  });
  on(container.querySelector('#reset-view'), 'click', fit);
  // Pantalla grande: el diagrama ocupa toda la ventana y el resto de la interfaz se aparta.
  const expandButton = container.querySelector('#expand-diagram');

  function expand(open) {
    document.body.classList.toggle('diagram-expanded', open);
    expandButton.setAttribute('aria-pressed', String(open));
    expandButton.setAttribute('aria-label', open ? 'Salir de pantalla grande' : 'Ver en pantalla grande');
    expandButton.title = open ? 'Salir · Esc' : 'Pantalla grande · F';
    expandButton.innerHTML = icon(open ? 'shrink' : 'expand');
  }
  on(expandButton, 'click', () => expand(!document.body.classList.contains('diagram-expanded')));
  on(window, 'keydown', event => {
    // Ctrl+Z deshace y Ctrl+Mayús+Z o Ctrl+Y rehace. Dentro de un campo de texto mandan los del navegador.
    const key = event.key.toLowerCase();
    if (editing && (event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y') && !document
      .querySelector('dialog[open]') && !event.target.closest?.('input,textarea,select,[contenteditable="true"]')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
      return;
    }
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') ||
      event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const open = document.body.classList.contains('diagram-expanded');
    const focused = editing ? event.target.closest?.('[data-node]') : null;
    const step = event.shiftKey ? 50 : 10;
    const arrows = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step]
    };
    if (focused && arrows[event.key]) {
      event.preventDefault();
      const node = diagram.nodes.find(item => item.id === focused.dataset.node);
      selected = node.id;
      commitLayout(moveNode(diagram, node.id, node.x + arrows[event.key][0], node.y + arrows[event.key][1]), node.id, {
        key: `move:${node.id}`
      });
    } else if (event.key === 'Escape' && editing && connecting) {
      connecting = false;
      renderInspector();
    } else if (event.key.toLowerCase() === 'f') expand(!open);
    else if (event.key === 'Escape' && open) expand(false);
  });

  // ——— Edición de mapas ———
  // Los cambios se aplican al momento en pantalla y se guardan solos, con una pequeña espera
  // para no escribir en disco a cada tecla.
  const shell = container.querySelector('.diagram-shell');
  const note = container.querySelector('#diagram-note');
  const editButton = container.querySelector('#edit-diagram');
  const editBar = container.querySelector('#map-edit-bar');
  const isOwn = () => own.some(item => item.id === diagram.id);
  const newNodeId = () => `n-${crypto.randomUUID().slice(0, 8)}`;
  const nodeElement = id => [...world.querySelectorAll('[data-node]')].find(el => el.dataset.node === id);

  async function flush() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    dirty = false;
    if (!await saveDiagrams(own)) {
      dirty = true;
      toast('No se pudo guardar el mapa. Revisa el aviso de guardado.');
    }
  }

  // Deshacer y rehacer: cada cambio guarda el mapa de antes. Lo escrito seguido (un título, el texto
  // de una flecha) y los movimientos seguidos con el teclado cuentan como un solo paso.
  const changes = createHistory();
  const undoButton = container.querySelector('#undo-map');
  const redoButton = container.querySelector('#redo-map');

  function updateHistoryButtons() {
    undoButton.disabled = !changes.canUndo();
    redoButton.disabled = !changes.canRedo();
  }

  function restore(state) {
    replaceDiagram(state, {
      record: false
    });
    if (selected && !diagram.nodes.some(node => node.id === selected)) selected = null;
    connecting = false;
    draw(true);
    updateHistoryButtons();
  }

  function undo() {
    const previous = editing ? changes.undo(diagram) : null;
    if (previous) restore(previous);
  }

  function redo() {
    const next = editing ? changes.redo(diagram) : null;
    if (next) restore(next);
  }

  function replaceDiagram(next, {
    before = diagram,
    key = null,
    record = true
  } = {}) {
    if (record && editing && before !== next) {
      changes.record(before, key);
      updateHistoryButtons();
    }
    own = own.map(item => item.id === next.id ? next : item);
    collection = [...diagrams, ...own];
    diagram = next;
    dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 500);
  }

  function markSelection() {
    world.querySelectorAll('[data-node]').forEach(el => {
      el.classList.toggle('selected', el.dataset.node === selected);
      el.classList.toggle('connect-source', connecting && el.dataset.node === selected);
    });
    shell.classList.toggle('connecting', connecting);
  }

  const DIRECTIONS = [
    ['to', '→ hacia ella'],
    ['from', '← desde ella'],
    ['both', '↔ en los dos sentidos'],
    ['none', '— sin flecha']
  ];

  // Cada conexión de la idea elegida: hacia dónde apunta y qué dice.
  function connectionRows(node) {
    const others = connectionsOf(diagram, node.id);
    if (!others.length) return '';
    return `<ul class="link-rows">${others.map(other => {
      const edge = edgeView(diagram, node.id, other.id);
      return `<li class="link-row">
        <div class="link-row-head"><span class="link-name">${esc(other.title)}</span><button type="button" class="icon-button" data-unlink="${esc(other.id)}" aria-label="Quitar la conexión con ${esc(other.title)}" title="Quitar la conexión">${icon('close')}</button></div>
        <div class="link-row-fields">
          <select data-edge-direction="${esc(other.id)}" aria-label="Sentido de la conexión con ${esc(other.title)}">${DIRECTIONS.map(([value, name]) => `<option value="${value}" ${edge.direction === value ? 'selected' : ''}>${name}</option>`).join('')}</select>
          <input data-edge-label="${esc(other.id)}" maxlength="80" placeholder="Texto de la conexión" value="${esc(edge.label)}" aria-label="Texto de la conexión con ${esc(other.title)}">
        </div>
      </li>`;
    }).join('')}</ul>`;
  }

  function renderInspector() {
    const node = diagram.nodes.find(item => item.id === selected);
    note.classList.add('inspector');
    note.classList.remove('idle');
    note.innerHTML = node ? `
      <form class="inspector-form" id="node-form">
        <label class="form-field">Idea<input name="title" maxlength="120" value="${esc(node.title)}" required></label>
        <label class="form-field">En una línea <span class="tiny">Opcional</span><input name="subtitle" maxlength="240" value="${esc(node.subtitle)}"></label>
        <label class="form-field wide">Explicación <span class="tiny">Se lee al acercarte</span><textarea name="detail" rows="3" maxlength="4000">${esc(node.detail)}</textarea></label>
        <fieldset class="choice-field"><legend>Color</legend>${NODE_COLORS.map(color => `<button type="button" class="swatch ${color}" data-color="${color}" aria-pressed="${node.color === color}" aria-label="${COLOR_NAMES[color]}" title="${COLOR_NAMES[color]}"></button>`).join('')}</fieldset>
        <fieldset class="choice-field"><legend>Icono</legend>${NODE_ICONS.map(name => `<button type="button" class="icon-button" data-icon="${name}" aria-pressed="${node.icon === name}" aria-label="${ICON_NAMES[name]}" title="${ICON_NAMES[name]}">${icon(name)}</button>`).join('')}</fieldset>
        <div class="inspector-links wide">
          <button type="button" class="button subtle" id="connect-node" aria-pressed="${connecting}">${icon('nodes')} ${connecting ? 'Ahora elige la otra idea…' : 'Conectar con otra idea'}</button>
          ${connectionRows(node)}
        </div>
        <button type="button" class="text-button danger wide" id="remove-node" ${diagram.nodes.length <= 1 ? 'disabled' : ''}>${icon('trash')} Eliminar esta idea</button>
      </form>` : `
      <form class="inspector-form" id="map-form">
        <label class="form-field">Nombre del mapa<input name="title" maxlength="120" value="${esc(diagram.title)}" required></label>
        <label class="form-field">Descripción <span class="tiny">Opcional</span><input name="subtitle" maxlength="240" value="${esc(diagram.subtitle)}"></label>
        <p class="tiny wide">Elige una idea para escribirla. Arrástrala para moverla, o usa las flechas del teclado. Todo se guarda solo.</p>
      </form>`;
    markSelection();
  }

  function setEditing(next) {
    editing = next;
    changes.clear();
    updateHistoryButtons();
    selected = null;
    connecting = false;
    shell.classList.toggle('editing', next);
    if (view) apply();
    editBar.hidden = !next;
    editButton.setAttribute('aria-pressed', String(next));
    container.querySelector('.map-instruction').hidden = next;
    // Editar necesita sitio: el mapa pasa a pantalla grande y el panel flota a un lado.
    if (next) {
      expandedBefore = document.body.classList.contains('diagram-expanded');
      expand(true);
      renderInspector();
    } else {
      if (!expandedBefore) expand(false);
      note.classList.remove('inspector');
      void flush();
      draw(true);
    }
  }

  async function startEditing() {
    if (diagram.type === 'image') return;
    if (!isOwn()) {
      if (own.length >= MAX_CUSTOM_DIAGRAMS) {
        toast('Puedes guardar hasta 20 diagramas personales. Elimina alguno para editar una copia de este.');
        return;
      }
      const copy = copyDiagram(diagram, crypto.randomUUID());
      if (!await saveDiagrams([...own, copy])) {
        toast('No se pudo crear tu copia del mapa.');
        return;
      }
      if (abort.signal.aborted) return;
      own = [...own, copy];
      collection = [...diagrams, ...own];
      diagram = copy;
      draw();
      toast('Los ejemplos no se modifican: estás editando una copia tuya.');
    }
    setEditing(true);
  }

  function pickNode(id) {
    if (connecting && selected && id !== selected) {
      try {
        replaceDiagram(toggleEdge(diagram, selected, id));
      } catch (error) {
        toast(error.message);
      }
      connecting = false;
      world.querySelector('.connections').innerHTML = edgesMarkup();
    } else {
      selected = id;
      connecting = false;
    }
    renderInspector();
  }

  // Tras mover o añadir, el lienzo se ajusta al contenido y la vista compensa el desplazamiento.
  function commitLayout(next, focusId, options = {}) {
    const framed = frame(next);
    view.x -= framed.dx * view.scale;
    view.y -= framed.dy * view.scale;
    replaceDiagram(framed.diagram, options);
    draw(true);
    if (focusId) nodeElement(focusId)?.focus();
  }

  on(editButton, 'click', () => editing ? setEditing(false) : void startEditing());
  on(undoButton, 'click', undo);
  on(redoButton, 'click', redo);
  on(container.querySelector('#done-editing'), 'click', () => setEditing(false));
  // Una idea nueva nace a la derecha de la elegida, ya conectada con ella; si no hay ninguna
  // elegida, a la derecha de todo el mapa. Si el hueco está ocupado, baja hasta encontrar sitio.
  on(container.querySelector('#add-node'), 'click', () => {
    const parent = diagram.nodes.find(node => node.id === selected);
    const anchor = parent ?? diagram.nodes.reduce((right, node) => node.x + node.w > right.x + right.w ? node : right);
    const center = {
      x: anchor.x + anchor.w + 80 + NODE_SIZE.w / 2,
      y: anchor.y + anchor.h / 2
    };
    const taken = () => diagram.nodes.some(node => Math.abs(node.x + node.w / 2 - center.x) < (node.w + NODE_SIZE.w) / 2 &&
      Math.abs(node.y + node.h / 2 - center.y) < (node.h + NODE_SIZE.h) / 2);
    while (taken()) center.y += NODE_SIZE.h + 40;
    const id = newNodeId();
    try {
      let next = addNode(diagram, center, id);
      if (parent) next = toggleEdge(next, parent.id, id);
      selected = id;
      connecting = false;
      commitLayout(next);
      // Si la idea nueva queda fuera de la vista, el mapa se desplaza hasta ella.
      const node = diagram.nodes.find(item => item.id === id);
      const left = node.x * view.scale + view.x,
        top = node.y * view.scale + view.y;
      if (left < 0 || top < 0 || left + node.w * view.scale > viewport.clientWidth || top + node.h * view.scale >
        viewport.clientHeight) {
        view.x = viewport.clientWidth / 2 - (node.x + node.w / 2) * view.scale;
        view.y = viewport.clientHeight / 2 - (node.y + node.h / 2) * view.scale;
        apply();
      }
      const title = note.querySelector('[name=title]');
      title.focus();
      title.select();
    } catch (error) {
      selected = parent?.id ?? null;
      toast(error.message);
    }
  });
  on(container.querySelector('#new-map'), 'click', () => {
    if (own.length >= MAX_CUSTOM_DIAGRAMS) {
      toast('Puedes guardar hasta 20 diagramas personales. Exporta y elimina alguno para hacer sitio.');
      return;
    }
    if (editing) setEditing(false);
    activeDialog = openDialog('Un mapa nuevo.',
      `<form id="new-map-form"><label class="form-field">Nombre del mapa<input name="title" maxlength="120" placeholder="Por ejemplo, Sistemas operativos" required></label><p class="tiny">Empieza con una idea. Después añade más, muévelas y conéctalas.</p><div class="modal-actions"><button class="button primary" type="submit">${icon('plus')} Crear mapa</button></div></form>`
      );
    const dialog = activeDialog;
    dialog.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      const title = new FormData(event.target).get('title').trim();
      if (!title) return;
      const map = blankDiagram(title, crypto.randomUUID(), newNodeId());
      if (!await saveDiagrams([...own, map])) {
        toast('No se pudo guardar el mapa nuevo.');
        return;
      }
      if (abort.signal.aborted) return;
      own = [...own, map];
      collection = [...diagrams, ...own];
      diagram = map;
      if (dialog.open) dialog.close();
      draw();
      setEditing(true);
      pickNode(map.nodes[0].id);
    };
  });
  on(note, 'submit', event => event.preventDefault());
  on(note, 'input', event => {
    if (!editing) return;
    const edgeLabel = event.target.dataset?.edgeLabel;
    const edgeDirection = event.target.dataset?.edgeDirection;
    if (selected && (edgeLabel || edgeDirection)) {
      const other = edgeLabel || edgeDirection;
      replaceDiagram(setEdge(diagram, selected, other, edgeLabel ? {
        label: event.target.value
      } : {
        direction: event.target.value
      }), {
        key: edgeLabel ? `edge:${selected}:${other}` : null
      });
      world.querySelector('.connections').innerHTML = edgesMarkup();
      return;
    }
    const field = event.target.name;
    if (!field) return;
    if (selected) {
      replaceDiagram(updateNode(diagram, selected, {
        [field]: event.target.value
      }), {
        key: `node:${selected}:${field}`
      });
      const element = nodeElement(selected);
      if (element) element.outerHTML = nodeMarkup(diagram.nodes.find(node => node.id === selected));
    } else {
      replaceDiagram(renameDiagram(diagram, {
        [field]: event.target.value
      }), {
        key: `map:${field}`
      });
      refreshSelect();
    }
  });
  on(note, 'click', event => {
    if (!editing || !selected) return;
    const choice = event.target.closest('[data-color],[data-icon]');
    const unlink = event.target.closest('[data-unlink]');
    if (choice) {
      replaceDiagram(updateNode(diagram, selected, {
        ...choice.dataset
      }));
      nodeElement(selected).outerHTML = nodeMarkup(diagram.nodes.find(node => node.id === selected));
      const selector = choice.dataset.color ? `[data-color="${choice.dataset.color}"]` :
        `[data-icon="${choice.dataset.icon}"]`;
      renderInspector();
      note.querySelector(selector)?.focus();
    } else if (unlink) {
      replaceDiagram(toggleEdge(diagram, selected, unlink.dataset.unlink));
      world.querySelector('.connections').innerHTML = edgesMarkup();
      renderInspector();
    } else if (event.target.closest('#connect-node')) {
      connecting = !connecting;
      renderInspector();
      note.querySelector('#connect-node').focus();
    } else if (event.target.closest('#remove-node')) {
      try {
        const next = removeNode(diagram, selected);
        selected = null;
        commitLayout(next);
      } catch (error) {
        toast(error.message);
      }
    }
  });
  on(container.querySelector('#zoom-in'), 'click', () => zoom(1.3));
  on(container.querySelector('#zoom-out'), 'click', () => zoom(1 / 1.3));
  on(world, 'click', e => {
    const n = e.target.closest('[data-node]');
    if (!n) return;
    if (!editing) focusNode(n.dataset.node);
    else if (e.detail === 0) pickNode(n.dataset.node);
  });
  // Con dos dedos (en el móvil) se acerca, se aleja y se mueve el mapa; el segundo dedo cancela
  // lo que hubiera empezado el primero.
  const touches = createTouches();
  on(viewport, 'pointerdown', e => {
    if (e.button !== 0) return;
    if (touches.down(e) >= 2) {
      if (nodeDrag?.moved) {
        diagram = nodeDrag.before;
        draw(true);
      }
      nodeDrag = null;
      dragging = null;
      viewport.classList.remove('dragging');
      viewport.setPointerCapture(e.pointerId);
      return;
    }
    const grabbed = editing ? e.target.closest('[data-node]') : null;
    if (grabbed) {
      const node = diagram.nodes.find(item => item.id === grabbed.dataset.node);
      nodeDrag = {
        before: diagram,
        id: node.id,
        startX: e.clientX,
        startY: e.clientY,
        x: node.x,
        y: node.y,
        moved: false
      };
      viewport.setPointerCapture(e.pointerId);
      return;
    }
    if (e.target.closest('button')) return;
    dragging = {
      x: e.clientX,
      y: e.clientY,
      moved: false
    };
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('dragging');
  });
  on(viewport, 'pointermove', e => {
    const pinch = touches.move(e);
    if (pinch) {
      const r = viewport.getBoundingClientRect();
      view.x += pinch.dx;
      view.y += pinch.dy;
      zoom(pinch.factor, pinch.cx - r.left, pinch.cy - r.top);
      return;
    }
    if (touches.count >= 2) return;
    if (nodeDrag) {
      const dx = e.clientX - nodeDrag.startX,
        dy = e.clientY - nodeDrag.startY;
      if (!nodeDrag.moved && Math.hypot(dx, dy) < 5) return;
      nodeDrag.moved = true;
      diagram = moveNode(diagram, nodeDrag.id, nodeDrag.x + dx / view.scale, nodeDrag.y + dy / view.scale);
      const node = diagram.nodes.find(item => item.id === nodeDrag.id);
      const element = nodeElement(node.id);
      element.style.left = `${node.x}px`;
      element.style.top = `${node.y}px`;
      world.querySelector('.connections').innerHTML = edgesMarkup();
      return;
    }
    if (!dragging) return;
    view.x += e.clientX - dragging.x;
    view.y += e.clientY - dragging.y;
    dragging = {
      x: e.clientX,
      y: e.clientY,
      moved: true
    };
    apply();
  });
  const end = e => {
    touches.up(e);
    if (nodeDrag) {
      const drag = nodeDrag;
      nodeDrag = null;
      if (e.type === 'pointercancel') {
        diagram = own.find(item => item.id === diagram.id) ?? diagram;
        draw(true);
      }
      else if (drag.moved) {
        selected = drag.id;
        commitLayout(diagram, drag.id, {
          before: drag.before
        });
      } else pickNode(drag.id);
      return;
    }
    // Un clic en el fondo, sin arrastrar, suelta la idea elegida.
    if (editing && dragging && !dragging.moved && e.type === 'pointerup' && (selected || connecting)) {
      selected = null;
      connecting = false;
      renderInspector();
    }
    dragging = null;
    viewport.classList.remove('dragging');
  };
  on(viewport, 'pointerup', end);
  on(viewport, 'pointercancel', end);
  on(viewport, 'wheel', e => {
    e.preventDefault();
    const r = viewport.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top);
  }, {
    passive: false
  });
  const unsub = [
    bus.on('pinch-move', d => {
      if (document.querySelector('dialog[open]')) return;
      view.x += d.dx;
      view.y += d.dy;
      apply();
    }),
    bus.on('zoom', d => {
      if (document.querySelector('dialog[open]')) return;
      const r = viewport.getBoundingClientRect();
      zoom(d.factor, d.cx - r.left, d.cy - r.top);
    }),
    bus.on('cursor', d => {
      if (!diagram.nodes) return;
      const r = viewport.getBoundingClientRect(),
        x = (d.x - r.left - view.x) / view.scale,
        y = (d.y - r.top - view.y) / view.scale;
      hovered = diagram.nodes.find(n => x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h)?.id;
      world.querySelectorAll('[data-node]').forEach(el => el.classList.toggle('hovered', el.dataset.node ===
        hovered));
    }),
    bus.on('palm', () => {
      if (hovered && !editing && !document.querySelector('dialog[open]')) focusNode(hovered);
    }),
    bus.on('fist', () => {
      if (!document.querySelector('dialog[open]')) fit();
    })
  ];
  // Una tarjeta nueva desde la idea elegida. Al guardarla, la idea muestra su contador.
  on(container.querySelector('#diagram-note'), 'click', event => {
    const button = event.target.closest('[data-card-from-node]');
    if (!button || editing || !cardFromIdea) return;
    const node = diagram.nodes?.find(item => item.id === button.dataset.cardFromNode);
    if (!node) return;
    const mapId = diagram.id;
    activeDialog = cardFromIdea(diagram, node, () => {
      if (abort.signal.aborted || diagram.id !== mapId) return;
      draw(true);
      focusNode(node.id);
    });
  });
  // Solo se reencuadra si el lienzo cambia de tamaño de verdad (no al empezar a observarlo),
  // para no deshacer el acercamiento a una idea abierta desde una tarjeta.
  const observer = new ResizeObserver(() => {
    if (`${viewport.clientWidth}x${viewport.clientHeight}` !== fittedSize) fit();
  });
  draw();
  observer.observe(viewport);
  // Desde una tarjeta se llega con #/diagrams?map=…&node=…: se abre ese mapa en esa idea.
  const target = new URLSearchParams(location.hash.split('?')[1] ?? '');
  if (target.has('map')) {
    history.replaceState(null, '', '#/diagrams');
    const map = collection.find(item => item.id === target.get('map'));
    if (map) {
      diagram = map;
      draw();
      if (map.nodes?.some(item => item.id === target.get('node'))) focusNode(target.get('node'));
    } else toast('Ese mapa ya no existe.');
  }
  return () => {
    abort.abort();
    void flush();
    document.body.classList.remove('diagram-expanded');
    observer.disconnect();
    unsub.forEach(fn => fn());
    if (activeDialog?.open) activeDialog.close();
  };
}
