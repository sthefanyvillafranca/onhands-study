import {
  icon
} from '../ui.js';
import {
  fitView,
  zoomAt,
  clamp
} from '../core/geometry.js';
import {
  neighborsOf,
  starInDirection
} from '../core/constellation.js';
import {
  createTouches
} from '../core/pinch.js';

const ARROWS = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down'
};
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset
  .motion === 'false';

// Un cielo por el que se viaja: estrellas sobre polvo de estrellas, una cámara que se arrastra y
// se acerca, viajes de estrella en estrella con las flechas o deslizando la mano, y un panel que
// cuenta la estrella elegida. Qué es cada estrella lo decide quien lo monta: Hope (sus postales)
// o Flashcards (sus tarjetas).
//
// - build() devuelve el modelo: { ids, positions, links, width, height, start? }. Cada estrella
//   dibujada lleva data-star con su id; el motor le pone is-current, is-near e is-hovered. Cada
//   lazo dibujado con data-a y data-b se enciende (is-lit) si sale de la estrella actual.
// - renderWorld(model) dibuja el mundo en SVG; renderPanel(model, current), el panel.
// - areaOf(id, model) puede devolver la zona { x, y, width, height } que encuadrar al elegirla.
// - onActivate(id) se llama con Intro, con la palma sobre la estrella elegida o con [data-sky-open].
// - onAction(element) recibe los clics en [data-sky-action] del panel.
export function mountSky(host, {
  label,
  hint,
  legend = '',
  defs = '',
  className = '',
  build,
  renderWorld,
  renderPanel,
  areaOf = () => null,
  onActivate = () => {},
  onAction = () => {},
  onSelect = () => {},
  bus,
  initial = null
}) {
  const abort = new AbortController();
  const listen = (target, type, handler, options = {}) => target.addEventListener(type, handler, {
    ...options,
    signal: abort.signal
  });
  let model = null,
    view = {
      x: 0,
      y: 0,
      scale: 1
    },
    fitted = view,
    current = initial,
    hovered = null,
    dragging = null,
    animation = 0,
    dustFrame = 0;

  host.innerHTML = `
    <div class="sky-layout ${className}">
      <div class="sky-stage">
        <div class="sky">
          <canvas class="sky-dust" aria-hidden="true"></canvas>
          <svg class="sky-map" role="group" aria-label="${label}">
            <defs>${defs}</defs>
            <g class="sky-world"></g>
          </svg>
        </div>
        ${legend ? `<ul class="sky-legend">${legend}</ul>` : ''}
        <div class="sky-zoom">
          <button class="icon-button" data-sky-zoom="out" aria-label="Alejar">${icon('minus')}</button>
          <button class="icon-button" data-sky-zoom="fit" aria-label="Ver todo el cielo" title="Ver todo · R o puño">${icon('focus')}</button>
          <button class="icon-button" data-sky-zoom="in" aria-label="Acercar">${icon('plus')}</button>
          <button class="icon-button" data-sky-zoom="expand" aria-pressed="false"></button>
        </div>
      </div>
      <aside class="sky-panel" aria-live="polite"></aside>
    </div>
    <p class="sky-hint">${hint} <span>·</span> <kbd>F</kbd> pantalla completa</p>`;
  const layoutBox = host.querySelector('.sky-layout');
  const sky = host.querySelector('.sky');
  const svg = host.querySelector('.sky-map');
  const world = host.querySelector('.sky-world');
  const panel = host.querySelector('.sky-panel');
  const canvas = host.querySelector('.sky-dust');
  const expandButton = host.querySelector('[data-sky-zoom="expand"]');

  // ——— Polvo de estrellas: un fondo de partículas que se desplaza un poco con la cámara ———
  const dust = Array.from({
    length: 170
  }, (_, index) => {
    const seed = Math.sin(index * 12.9898) * 43758.5453;
    const random = offset => Math.abs(Math.sin(seed + offset) * 10000) % 1;
    return {
      x: random(1),
      y: random(2),
      size: .4 + random(3) * 1.3,
      phase: random(4) * Math.PI * 2,
      depth: .04 + random(5) * .16
    };
  });

  function drawDust(time = 0) {
    const width = sky.clientWidth,
      height = sky.clientHeight,
      ratio = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const context = canvas.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    for (const particle of dust) {
      const x = ((particle.x * width + view.x * particle.depth) % width + width) % width;
      const y = ((particle.y * height + view.y * particle.depth) % height + height) % height;
      const twinkle = reducedMotion() ? .55 : .35 + .35 * (1 + Math.sin(time / 1400 + particle.phase)) / 2;
      context.globalAlpha = twinkle;
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(x, y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  // El brillo se anima despacio, a unas 20 imágenes por segundo, solo con la pestaña a la vista.
  let lastDust = 0;

  function dustLoop(time) {
    dustFrame = requestAnimationFrame(dustLoop);
    if (document.hidden || time - lastDust < 50) return;
    lastDust = time;
    drawDust(time);
  }

  // ——— Cámara ———
  function apply() {
    world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.scale})`);
    // Como en un mapa del cielo: al acercarse se separan las estrellas, pero no crecen.
    world.style.setProperty('--inv', String(1 / view.scale));
    // Muy lejos los nombres se pisarían: solo se ven los de la estrella actual, sus vecinas y la
    // que señalas.
    sky.classList.toggle('is-far', view.scale < .6);
    if (reducedMotion()) drawDust();
  }

  function size() {
    const width = sky.clientWidth,
      height = sky.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    return {
      width,
      height
    };
  }

  // La parte del cielo que se ve de verdad. Sus bordes se funden con la página (salvo a pantalla
  // completa), así que las estrellas se encuadran lejos de ellos; y si el panel flota encima (a
  // la derecha o, en un móvil a pantalla completa, abajo), en lo que queda libre a su lado.
  function visible() {
    const {
      width,
      height
    } = size();
    const fade = expanded ? 0 : (parseFloat(getComputedStyle(layoutBox).getPropertyValue('--sky-feather')) || 0) * .35;
    let right = width - fade,
      bottom = height - fade;
    if (getComputedStyle(panel).position === 'absolute') {
      if (panel.offsetLeft > width / 3) right = Math.max(width * .4, panel.offsetLeft - 16);
      else bottom = Math.max(height * .4, panel.offsetTop - 16);
    }
    return {
      x: fade,
      y: fade,
      width: Math.max(1, right - fade),
      height: Math.max(1, bottom - fade)
    };
  }

  // Encaja un rectángulo del mundo (x, y, ancho, alto) en la parte visible del cielo.
  function fitInto(area, padding) {
    const box = visible();
    const fit = fitView(box.width, box.height, area.width || box.width, area.height || box.height, padding);
    return {
      scale: fit.scale,
      x: box.x + box.width / 2 - (area.x + area.width / 2) * fit.scale,
      y: box.y + box.height / 2 - (area.y + area.height / 2) * fit.scale
    };
  }

  function measureFit() {
    fitted = fitInto({
      x: 0,
      y: 0,
      width: model?.width || 0,
      height: model?.height || 0
    }, 16);
    return fitted;
  }

  function moveTo(target) {
    cancelAnimationFrame(animation);
    if (reducedMotion()) {
      view = target;
      apply();
      return;
    }
    const start = {
        ...view
      },
      began = performance.now(),
      duration = 520;
    const step = now => {
      const t = Math.min(1, (now - began) / duration);
      const ease = t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      view = {
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        scale: start.scale + (target.scale - start.scale) * ease
      };
      apply();
      if (t < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }

  // Lleva la cámara a una estrella: a su zona si la tiene (una constelación entera) o a ella sola.
  function frame(id, {
    animate = true
  } = {}) {
    const point = model?.positions.get(id);
    if (!point) return;
    const box = visible();
    const area = areaOf(id, model);
    const scale = area ?
      clamp(fitInto(area, 40).scale, fitted.scale, fitted.scale * 4) :
      clamp(Math.max(view.scale, fitted.scale * 1.7), fitted.scale, fitted.scale * 4);
    const center = area ? {
      x: area.x + area.width / 2,
      y: area.y + area.height / 2
    } : point;
    const target = {
      scale,
      x: box.x + box.width / 2 - center.x * scale,
      y: box.y + box.height / 2 - center.y * scale
    };
    if (animate) moveTo(target);
    else {
      view = target;
      apply();
    }
  }

  // ——— Dibujo ———
  // Quien monta el cielo dibuja lo que es cada estrella; el motor marca su estado (la actual, sus
  // vecinas, la señalada y los lazos que salen de la actual) sin volver a dibujar el mundo, así el
  // foco no se pierde al viajar.
  function mark() {
    const near = new Set(current ? neighborsOf(model.links, current).map(item => item.id) : []);
    const focusable = current ?? model.start ?? model.ids[0];
    world.querySelectorAll('[data-star]').forEach(star => {
      const id = star.dataset.star;
      star.classList.toggle('is-current', id === current);
      star.classList.toggle('is-near', near.has(id));
      star.classList.toggle('is-hovered', id === hovered);
      // Una sola estrella entra en el orden del tabulador; las flechas viajan al resto.
      star.tabIndex = id === focusable ? 0 : -1;
    });
    world.querySelectorAll('[data-a]').forEach(line => line.classList.toggle('is-lit', current !== null && (line.dataset
      .a === current || line.dataset.b === current)));
  }

  function showPanel() {
    panel.innerHTML = renderPanel(model, current);
  }

  function paint() {
    // La estrella elegida puede haber desaparecido (una tarjeta o postal borrada).
    if (current && !model.positions.has(current)) {
      current = null;
      onSelect(null);
    }
    const empty = !model.ids.length;
    layoutBox.classList.toggle('is-empty', empty);
    world.innerHTML = empty ? '' : renderWorld(model);
    if (!empty) mark();
    showPanel();
  }

  function refresh() {
    const wasEmpty = !model?.ids.length;
    model = build();
    measureFit();
    paint();
    if (wasEmpty && model.ids.length) {
      view = {
        ...fitted
      };
      apply();
    }
  }

  function select(id, {
    focus = true,
    animate = true
  } = {}) {
    if (!model?.positions.has(id)) return;
    current = id;
    onSelect(id);
    mark();
    showPanel();
    frame(id, {
      animate
    });
    if (focus) world.querySelector(`[data-star="${CSS.escape(id)}"]`)?.focus({
      preventScroll: true
    });
  }

  function travel(direction) {
    if (!model?.ids.length) return;
    if (!current) {
      select(model.start ?? model.ids[0]);
      return;
    }
    const next = starInDirection(model.positions, model.links, current, direction);
    if (next) select(next);
    else sky.animate?.([{
      transform: `translate(${direction === 'left' ? 6 : direction === 'right' ? -6 : 0}px, ${direction === 'up' ? 6 : direction === 'down' ? -6 : 0}px)`
    }, {
      transform: 'none'
    }], {
      duration: 180
    });
  }

  function overview() {
    current = null;
    onSelect(null);
    if (model?.ids.length) mark();
    showPanel();
    moveTo({
      ...measureFit()
    });
  }

  function zoom(factor, cx, cy) {
    const box = visible();
    cancelAnimationFrame(animation);
    view = zoomAt(view, factor, cx ?? box.x + box.width / 2, cy ?? box.y + box.height / 2, fitted.scale * .5, fitted
      .scale * 5);
    apply();
  }

  // ——— Pantalla completa ———
  // El cielo ocupa la ventana (como los diagramas en pantalla grande) y, si el navegador lo
  // permite, la pantalla entera. Esc, F o el botón vuelven a la página.
  let expanded = false,
    ownsFullscreen = false;

  function labelExpand() {
    expandButton.setAttribute('aria-pressed', String(expanded));
    expandButton.setAttribute('aria-label', expanded ? 'Salir de pantalla completa' : 'Ver en pantalla completa');
    expandButton.title = expanded ? 'Salir · Esc o F' : 'Pantalla completa · F';
    expandButton.innerHTML = icon(expanded ? 'shrink' : 'expand');
  }

  function expand(open) {
    if (open === expanded) return;
    expanded = open;
    document.body.classList.toggle('sky-expanded', open);
    labelExpand();
    if (open) {
      window.scrollTo({
        top: 0,
        behavior: 'instant'
      });
      // Solo funciona tras un clic o una tecla; con un gesto de la cámara basta con la ventana.
      document.documentElement.requestFullscreen?.().then(() => {
        ownsFullscreen = true;
      }, () => {});
    } else if (ownsFullscreen) {
      ownsFullscreen = false;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  }
  labelExpand();
  // Si se sale de la pantalla completa del navegador (con Esc), el cielo vuelve a la página.
  listen(document, 'fullscreenchange', () => {
    if (!document.fullscreenElement && ownsFullscreen) {
      ownsFullscreen = false;
      expand(false);
    }
  });

  // ——— Ratón y teclado ———
  listen(world, 'click', event => {
    const star = event.target.closest('[data-star]');
    if (star && !dragging?.moved) select(star.dataset.star);
  });
  listen(world, 'focusin', event => {
    const star = event.target.closest('[data-star]');
    if (star && star.dataset.star !== current) select(star.dataset.star, {
      focus: false
    });
  });
  // Con dos dedos (en el móvil) se acerca, se aleja y se mueve el cielo.
  const touches = createTouches();
  listen(svg, 'pointerdown', event => {
    if (event.button !== 0) return;
    cancelAnimationFrame(animation);
    if (touches.down(event) >= 2) {
      // El segundo dedo convierte el gesto en pellizco: lo que empezó el primero no elige estrella.
      dragging = {
        moved: true
      };
      sky.classList.remove('is-dragging');
      return;
    }
    dragging = {
      x: event.clientX,
      y: event.clientY,
      moved: false
    };
  });
  listen(svg, 'pointermove', event => {
    const pinch = touches.move(event);
    if (pinch) {
      const box = sky.getBoundingClientRect();
      view.x += pinch.dx;
      view.y += pinch.dy;
      zoom(pinch.factor, pinch.cx - box.left, pinch.cy - box.top);
      drawDust();
      return;
    }
    if (!dragging || touches.count >= 2 || dragging.x === undefined) return;
    const dx = event.clientX - dragging.x,
      dy = event.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(dx, dy) < 4) return;
    if (!dragging.moved) svg.setPointerCapture(event.pointerId);
    dragging.moved = true;
    view.x += dx;
    view.y += dy;
    dragging.x = event.clientX;
    dragging.y = event.clientY;
    sky.classList.add('is-dragging');
    apply();
  });
  const release = event => {
    touches.up(event);
    sky.classList.remove('is-dragging');
    // El clic que sigue a un arrastre no debe elegir estrella.
    setTimeout(() => {
      dragging = null;
    });
  };
  listen(svg, 'pointerup', release);
  listen(svg, 'pointercancel', release);
  listen(svg, 'wheel', event => {
    event.preventDefault();
    const box = sky.getBoundingClientRect();
    zoom(Math.exp(-event.deltaY * .0015), event.clientX - box.left, event.clientY - box.top);
  }, {
    passive: false
  });
  listen(host, 'click', event => {
    const go = event.target.closest('[data-sky-go]');
    const zoomButton = event.target.closest('[data-sky-zoom]');
    const action = event.target.closest('[data-sky-action]');
    if (go) select(go.dataset.skyGo);
    else if (event.target.closest('[data-sky-open]') && current) onActivate(current);
    else if (action) onAction(action);
    else if (zoomButton) {
      const kind = zoomButton.dataset.skyZoom;
      if (kind === 'expand') expand(!expanded);
      else if (kind === 'fit') overview();
      else zoom(kind === 'in' ? 1.3 : 1 / 1.3);
    }
  });
  // Se escucha en document para llegar antes que los atajos globales de la aplicación: la tecla
  // que usa el cielo queda marcada (preventDefault) y la aplicación ya no la convierte en gesto.
  listen(document, 'keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]') || event.target
      .closest?.('input,textarea,select,[contenteditable="true"]')) return;
    if (ARROWS[event.key]) {
      // Las flechas siguen moviendo el texto del panel si estás leyendo allí.
      if (event.target.closest?.('.sky-panel')) return;
      event.preventDefault();
      travel(ARROWS[event.key]);
    } else if (event.key === 'Enter' && event.target.closest?.('[data-star]') && current) {
      event.preventDefault();
      onActivate(current);
    } else if (event.key.toLowerCase() === 'f' && !event.repeat) {
      event.preventDefault();
      expand(!expanded);
    } else if (event.key === 'Escape') {
      // Primero se sale de la pantalla completa; después, de la estrella elegida.
      if (expanded) expand(false);
      else if (current) overview();
    }
  });

  // ——— Gestos ———
  // El cursor de la mano resalta la estrella más cercana; la palma viaja a ella o, si ya está
  // allí, la abre; deslizar viaja a la vecina y el puño muestra todo el cielo.
  const blocked = () => Boolean(document.querySelector('dialog[open]'));
  const unsubscribe = [
    bus.on('cursor', point => {
      if (!point || !model?.ids.length) return;
      const box = sky.getBoundingClientRect();
      let best = null,
        bestDistance = 46;
      for (const [id, star] of model.positions) {
        const x = box.left + view.x + star.x * view.scale,
          y = box.top + view.y + star.y * view.scale;
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = id;
        }
      }
      if (best === hovered) return;
      hovered = best;
      world.querySelectorAll('[data-star]').forEach(star => star.classList.toggle('is-hovered', star.dataset.star ===
        hovered));
    }),
    bus.on('palm', () => {
      if (blocked() || !model?.ids.length) return;
      if (hovered && hovered !== current) select(hovered);
      else if (current) onActivate(current);
      else select(model.start ?? model.ids[0]);
    }),
    bus.on('swipe', detail => {
      if (!blocked()) travel(detail.direction === 'right' ? 'right' : 'left');
    }),
    bus.on('fist', () => {
      if (!blocked()) overview();
    }),
    bus.on('pinch-move', detail => {
      if (blocked()) return;
      cancelAnimationFrame(animation);
      view.x += detail.dx;
      view.y += detail.dy;
      apply();
    }),
    bus.on('zoom', detail => {
      if (blocked()) return;
      const box = sky.getBoundingClientRect();
      zoom(detail.factor, detail.cx - box.left, detail.cy - box.top);
    })
  ];

  let lastSize = '';
  const observer = new ResizeObserver(() => {
    const key = `${sky.clientWidth}x${sky.clientHeight}`;
    if (key === lastSize || !sky.clientWidth) return;
    lastSize = key;
    view = {
      ...measureFit()
    };
    apply();
    if (current) frame(current, {
      animate: false
    });
    drawDust();
  });
  refresh();
  observer.observe(sky);
  if (!reducedMotion()) dustFrame = requestAnimationFrame(dustLoop);

  return {
    // Tras cambiar lo que hay en el cielo se redibuja sin mover la cámara.
    update: refresh,
    // Vuelve a dibujar solo el panel (por ejemplo, al revelar una respuesta).
    repaint: showPanel,
    select,
    overview,
    current: () => current,
    dispose() {
      expand(false);
      abort.abort();
      observer.disconnect();
      cancelAnimationFrame(animation);
      cancelAnimationFrame(dustFrame);
      unsubscribe.forEach(off => off());
    }
  };
}
