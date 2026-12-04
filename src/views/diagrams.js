import {
  diagrams
} from '../data/content.js';
import {
  fitView,
  zoomAt
} from '../core/geometry.js';
import {
  MAX_CUSTOM_DIAGRAMS
} from '../core/diagrams.js';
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

export function mountDiagrams(container, {
  bus,
  help,
  customDiagrams = [],
  saveDiagrams
}) {
  let own = [...customDiagrams],
    collection = [...diagrams, ...own];
  let diagram = collection[0],
    view, fitted, hovered, dragging, activeDialog;
  const abort = new AbortController();
  container.innerHTML =
    `<div class="page-heading"><div><p class="eyebrow">EXPLORA LAS CONEXIONES</p><h1>Un mapa para tus ideas.</h1><p>Al acercarte, descubres un poco más.</p></div><div class="heading-actions"><button class="button subtle" id="add-diagram">${icon('plus')} Añadir diagrama</button><button class="icon-button" id="diagram-help" aria-label="Guía de gestos" title="Guía de gestos">${icon('help')}</button></div></div><div class="diagram-shell glass"><div class="diagram-toolbar"><label class="select-wrap">${icon('nodes')}<select id="diagram-select" aria-label="Elegir diagrama"></select></label><span class="tiny" id="diagram-count"></span><div class="diagram-file-actions"><button class="icon-button" id="export-diagram" aria-label="Exportar diagrama" title="Exportar diagrama JSON">${icon('download')}</button><button class="icon-button" id="delete-diagram" aria-label="Eliminar mi diagrama" title="Eliminar mi diagrama" hidden>${icon('trash')}</button><button class="icon-button" id="reset-view" aria-label="Centrar diagrama" title="Centrar · R">${icon('focus')}</button><button class="icon-button" id="expand-diagram" aria-label="Ver en pantalla grande" aria-pressed="false" title="Pantalla grande · F">${icon('expand')}</button></div></div><div class="diagram-viewport" id="diagram-viewport" tabindex="0" aria-label="Lienzo de ideas. Arrastra para mover, usa la rueda para acercar, R para centrar."><div class="diagram-world" id="diagram-world"></div><div class="map-instruction">${icon('pinch')} Arrastra para explorar <span>·</span> Acércate para descubrir</div></div><div class="map-footer"><span id="semantic-level">Visión general</span><div class="zoom-controls"><button class="icon-button" id="zoom-out" aria-label="Alejar">${icon('minus')}</button><output id="zoom-value">100%</output><button class="icon-button" id="zoom-in" aria-label="Acercar">${icon('plus')}</button></div></div></div><div class="diagram-note" id="diagram-note"></div>`;
  const viewport = container.querySelector('#diagram-viewport'),
    world = container.querySelector('#diagram-world');
  const select = container.querySelector('#diagram-select');
  const on = (el, event, fn, opts = {}) => el.addEventListener(event, fn, {
    ...opts,
    signal: abort.signal
  });

  function apply() {
    world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.scale})`;
    const ratio = view.scale / fitted.scale;
    world.classList.toggle('show-detail', ratio >= 1.65);
    container.querySelector('#zoom-value').textContent = `${Math.round(ratio * 100)}%`;
    container.querySelector('#semantic-level').textContent = diagram.type === 'image' ? 'Tu diagrama · vista libre' :
      ratio >= 1.65 ? 'Detalle · mira un poco más de cerca' : 'Visión general';
  }

  function fit() {
    fitted = fitView(viewport.clientWidth, viewport.clientHeight, diagram.width, diagram.height, 30);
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
  }

  function draw() {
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
      world.innerHTML =
        `<svg class="connections" viewBox="0 0 ${diagram.width} ${diagram.height}" aria-hidden="true">${diagram.edges.map(([from,to]) => {
        const a = diagram.nodes.find(n => n.id === from), b = diagram.nodes.find(n => n.id === to), down = Math.abs(b.y-a.y) > 160;
        const x1 = down ? a.x+a.w/2 : a.x+(b.x>a.x ? a.w:0), y1 = down ? a.y+(b.y>a.y ? a.h:0) : a.y+a.h/2;
        const x2 = down ? b.x+b.w/2 : b.x+(b.x>a.x ? 0:b.w), y2 = down ? b.y+(b.y>a.y ? 0:b.h) : b.y+b.h/2;
        const path = down ? `M${x1} ${y1} C${x1} ${(y1+y2)/2},${x2} ${(y1+y2)/2},${x2} ${y2}` : `M${x1} ${y1} C${(x1+x2)/2} ${y1},${(x1+x2)/2} ${y2},${x2} ${y2}`;
        return `<path d="${path}"/><circle cx="${x1}" cy="${y1}" r="3"/><circle cx="${x2}" cy="${y2}" r="3"/>`;
      }).join('')}</svg>${diagram.nodes.map(n => `<button class="graph-node ${n.color}" data-node="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;width:${n.w}px;min-height:${n.h}px"><span class="node-icon">${icon(n.icon)}</span><strong>${esc(n.title)}</strong><span class="node-subtitle">${esc(n.subtitle)}</span><span class="node-detail">${esc(n.detail)}</span></button>`).join('')}`;
      container.querySelector('#diagram-count').textContent = `${diagram.nodes.length} ideas conectadas`;
      container.querySelector('#diagram-note').innerHTML =
        `<span class="note-icon">${icon('spark')}</span><div><h3>${esc(diagram.title)}</h3><p>Selecciona un nodo para acercarte y descubrir qué hace.</p></div>`;
    }
    refreshSelect();
    fit();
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
    container.querySelector('#diagram-note').innerHTML =
      `<span class="note-icon ${n.color}">${icon(n.icon)}</span><div><h3>${esc(n.title)}</h3><p>${esc(n.detail)}</p></div>`;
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
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') ||
      event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
    const open = document.body.classList.contains('diagram-expanded');
    if (event.key.toLowerCase() === 'f') expand(!open);
    else if (event.key === 'Escape' && open) expand(false);
  });
  on(container.querySelector('#zoom-in'), 'click', () => zoom(1.3));
  on(container.querySelector('#zoom-out'), 'click', () => zoom(1 / 1.3));
  on(world, 'click', e => {
    const n = e.target.closest('[data-node]');
    if (n) focusNode(n.dataset.node);
  });
  on(viewport, 'pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    dragging = {
      x: e.clientX,
      y: e.clientY
    };
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('dragging');
  });
  on(viewport, 'pointermove', e => {
    if (!dragging) return;
    view.x += e.clientX - dragging.x;
    view.y += e.clientY - dragging.y;
    dragging = {
      x: e.clientX,
      y: e.clientY
    };
    apply();
  });
  const end = () => {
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
      if (hovered && !document.querySelector('dialog[open]')) focusNode(hovered);
    }),
    bus.on('fist', () => {
      if (!document.querySelector('dialog[open]')) fit();
    })
  ];
  const observer = new ResizeObserver(fit);
  draw();
  observer.observe(viewport);
  return () => {
    abort.abort();
    document.body.classList.remove('diagram-expanded');
    observer.disconnect();
    unsub.forEach(fn => fn());
    if (activeDialog?.open) activeDialog.close();
  };
}
