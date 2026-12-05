// Dos dedos sobre un lienzo (un diagrama o un cielo): separarlos o juntarlos acerca o aleja
// alrededor del punto entre ellos, y moverlos a la vez desplaza la vista. Sin dependencias.

const middle = ([a, b]) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2
});
const spread = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);

// El cambio entre dos momentos de los mismos dos dedos: cuánto crece la vista (factor), dónde
// (cx, cy, el punto medio actual) y cuánto se ha movido ese punto (dx, dy).
export function pinchChange(before, after) {
  const from = middle(before),
    to = middle(after);
  const distance = spread(before);
  return {
    factor: distance > 0 ? spread(after) / distance : 1,
    cx: to.x,
    cy: to.y,
    dx: to.x - from.x,
    dy: to.y - from.y
  };
}

// Sigue los dedos que tocan un elemento (punteros de tipo «touch»). move() devuelve el cambio
// cuando hay exactamente dos dedos y null en otro caso.
export function createTouches() {
  const points = new Map();
  const pair = () => [...points.values()].slice(0, 2);
  return {
    down(event) {
      if (event.pointerType === 'touch') points.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY
      });
      return points.size;
    },
    move(event) {
      if (!points.has(event.pointerId)) return null;
      const before = pair();
      points.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY
      });
      return points.size === 2 ? pinchChange(before, pair()) : null;
    },
    up(event) {
      points.delete(event.pointerId);
      return points.size;
    },
    get count() {
      return points.size;
    }
  };
}
