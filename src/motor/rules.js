import {
  clamp,
  distance
} from '../core/geometry.js';
const FINGERS = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18]
];
export const isPalm = lm => FINGERS.every(([t, p]) => distance(lm[t], lm[0]) > distance(lm[p], lm[0]) * 1.1);
export const isFist = lm => FINGERS.every(([t, p]) => distance(lm[t], lm[0]) < distance(lm[p], lm[0]));
export function pinchActive(ratio, previous, fist = false) {
  return !fist && ratio < (previous ? .38 : .28);
}
// Cuánto hay que sostener la palma o el puño para que cuente.
export const HOLD_MS = 500;
// Cuánto debe durar otra postura para que la palma vuelva a contar después de deslizar.
const RELEASE_MS = 200;
export class GestureRules {
  constructor(bus, viewport) {
    this.bus = bus;
    this.viewport = viewport;
    this.reset();
  }
  reset() {
    if (this.mode === 'pan') this.bus.emit('pinch-end');
    this.mode = null;
    this.panKey = null;
    this.previous = null;
    this.previousDistance = 0;
    this.pinch = {};
    this.smooth = {};
    this.history = [];
    this.lastSwipe = -Infinity;
    this.hold = {
      name: '',
      since: 0,
      fired: false
    };
    this.primary = null;
    this.palmLocked = false;
    this.releaseSince = null;
  }
  process(hands, handedness, time) {
    if (!hands.length) {
      this.reset();
      this.bus.emit('hands', {
        points: [],
        label: 'A la espera de tu mano',
        hold: null
      });
      return;
    }
    const {
      width,
      height
    } = this.viewport(), pinches = [], cursors = [], present = new Set();
    hands.forEach((lm, i) => {
      const key = `${handedness[i]?.[0]?.categoryName || 'hand'}-${i}`;
      present.add(key);
      const ratio = distance(lm[4], lm[8]) / Math.max(distance(lm[0], lm[9]), 1e-6),
        pinched = pinchActive(ratio, this.pinch[key], isFist(lm));
      this.pinch[key] = pinched;
      const p = {
        x: clamp((1 - (lm[4].x + lm[8].x) / 2 - .12) / .76, 0, 1) * width,
        y: clamp(((lm[4].y + lm[8].y) / 2 - .12) / .76, 0, 1) * height
      };
      const smooth = this.smooth[key] || {
        ...p
      };
      smooth.x += (p.x - smooth.x) * .45;
      smooth.y += (p.y - smooth.y) * .45;
      this.smooth[key] = smooth;
      cursors.push({
        ...smooth,
        pinched
      });
      if (pinched) pinches.push({
        ...smooth,
        key
      });
    });
    for (const key of Object.keys(this.pinch))
      if (!present.has(key)) {
        delete this.pinch[key];
        delete this.smooth[key];
      }
    this.bus.emit('cursor', cursors[0]);
    let label = 'Mano detectada';
    if (pinches.length === 2) {
      const [a, b] = pinches, d = Math.hypot(a.x - b.x, a.y - b.y), mid = {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2
      };
      if (this.mode === 'pan') this.bus.emit('pinch-end');
      if (this.mode === 'zoom' && this.previousDistance > 20) this.bus.emit('zoom', {
        factor: clamp(d / this.previousDistance, .85, 1.18),
        cx: mid.x,
        cy: mid.y
      });
      this.mode = 'zoom';
      this.previous = mid;
      this.previousDistance = d;
      label = 'Zoom · dos manos';
    } else if (pinches.length === 1) {
      const p = pinches[0];
      if (this.mode === 'pan' && this.panKey === p.key) this.bus.emit('pinch-move', {
        ...p,
        dx: p.x - this.previous.x,
        dy: p.y - this.previous.y
      });
      else {
        if (this.mode === 'pan') this.bus.emit('pinch-end');
        this.bus.emit('pinch-start', p);
      }
      this.panKey = p.key;
      this.previous = p;
      this.mode = 'pan';
      label = 'Pinch · mover';
    } else {
      if (this.mode === 'pan') this.bus.emit('pinch-end');
      this.mode = null;
    }
    const primary = handedness[0]?.[0]?.categoryName || 'hand';
    if (primary !== this.primary) {
      this.history = [];
      this.hold = {
        name: '',
        since: 0,
        fired: false
      };
      this.primary = primary;
    }
    const center = {
      x: 1 - hands[0][9].x,
      y: hands[0][9].y,
      time
    };
    this.history.push(center);
    this.history = this.history.filter(p => time - p.time <= 300);
    const first = this.history[0],
      dx = center.x - first.x,
      dy = center.y - first.y,
      recent = this.history.find(p => time - p.time <= 160) || center;
    const still = Math.hypot(center.x - recent.x, center.y - recent.y) < .025;
    if (!this.mode && time - this.lastSwipe > 850 && Math.abs(dx) > .2 && Math.abs(dy) < .12) {
      this.bus.emit('swipe', {
        direction: dx > 0 ? 'right' : 'left'
      });
      this.lastSwipe = time;
      this.history = [];
      // Después de deslizar (calificar una tarjeta) la mano suele seguir abierta: la palma no
      // vuelve a contar hasta que cambie de postura o salga de cuadro, para que la siguiente
      // tarjeta no se revele sola.
      this.palmLocked = true;
      this.releaseSince = null;
    }
    const pose = isPalm(hands[0]) ? 'palm' : isFist(hands[0]) ? 'fist' : '';
    if (this.palmLocked) {
      // Un fotograma suelto sin palma (la mano borrosa al moverse) no basta para soltarla.
      if (pose === 'palm' || time - this.lastSwipe < 400) this.releaseSince = null;
      else if (this.releaseSince === null) this.releaseSince = time;
      else if (time - this.releaseSince >= RELEASE_MS) this.palmLocked = false;
    }
    const waiting = this.palmLocked && pose === 'palm';
    const name = !this.mode && still && time - this.lastSwipe > 600 && !waiting ? pose : '';
    if (name !== this.hold.name) this.hold = {
      name,
      since: time,
      fired: false
    };
    if (name && !this.hold.fired && time - this.hold.since > HOLD_MS) {
      this.bus.emit(name);
      this.hold.fired = true;
    }
    if (name) label = name === 'palm' ? 'Palma · revelar' : 'Puño · centrar';
    else if (waiting && !this.mode) label = 'Baja o cierra la mano para seguir';
    // Cuánto falta para que la postura sostenida cuente, para dibujarlo junto a la mano.
    this.bus.emit('hands', {
      points: cursors,
      label,
      hold: name && !this.hold.fired ? {
        name,
        progress: clamp((time - this.hold.since) / HOLD_MS, 0, 1)
      } : null
    });
  }
}
