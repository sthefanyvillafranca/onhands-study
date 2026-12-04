// Historial para deshacer y rehacer. Guarda estados completos (que nunca se modifican) y agrupa
// los cambios seguidos de la misma clase, como escribir un título, en un solo paso.
export function createHistory({
  limit = 100,
  window = 1200,
  now = Date.now
} = {}) {
  let past = [],
    future = [],
    lastKey = null,
    lastAt = -Infinity;
  return {
    // before: el estado justo antes del cambio. key: el tipo de cambio, para agrupar.
    record(before, key = null) {
      const at = now();
      future = [];
      if (key !== null && key === lastKey && at - lastAt < window) {
        lastAt = at;
        return;
      }
      past.push(before);
      if (past.length > limit) past.shift();
      lastKey = key;
      lastAt = at;
    },
    undo(current) {
      if (!past.length) return null;
      future.push(current);
      lastKey = null;
      return past.pop();
    },
    redo(current) {
      if (!future.length) return null;
      past.push(current);
      lastKey = null;
      return future.pop();
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() {
      past = [];
      future = [];
      lastKey = null;
    }
  };
}
