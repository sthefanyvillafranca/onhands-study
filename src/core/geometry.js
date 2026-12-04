export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export function zoomAt(view, factor, x, y, min = 0.3, max = 3) {
  const scale = clamp(view.scale * factor, min, max),
    ratio = scale / view.scale;
  return {
    scale,
    x: x - (x - view.x) * ratio,
    y: y - (y - view.y) * ratio
  };
}
export function fitView(width, height, worldWidth, worldHeight, padding = 36) {
  const scale = Math.max(0.01, Math.min((width - padding * 2) / worldWidth, (height - padding * 2) / worldHeight));
  return {
    scale,
    x: (width - worldWidth * scale) / 2,
    y: (height - worldHeight * scale) / 2
  };
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
