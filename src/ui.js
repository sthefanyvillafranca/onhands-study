const paths = {
  "pause": '<path d="M8 5v14M16 5v14"/>',
  "maker": '<circle cx="7" cy="5" r="2.6"/><path d="M3 16v-3a4 4 0 0 1 4-4h1l3 5h4M7 10v6h5v5M3 21v-4h5M2 17h7M12 17h10M19 17v4"/><path d="m13 8 1.5 6H21l1-6Z"/>',
  "home": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"2\"/>",
  "nodes": "<rect x=\"2\" y=\"9\" width=\"6\" height=\"6\" rx=\"2\"/><rect x=\"16\" y=\"2\" width=\"6\" height=\"6\" rx=\"2\"/><rect x=\"16\" y=\"16\" width=\"6\" height=\"6\" rx=\"2\"/><path d=\"M8 12h4V5h4M12 12v7h4\"/>",
  "cards": "<rect x=\"6\" y=\"5\" width=\"13\" height=\"16\" rx=\"3\"/><path d=\"M14 2H5a3 3 0 0 0-3 3v11M10 10h5m-5 4h3\"/>",
  "lab": "<path d=\"M9 3h6m-5 0v7L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2l-6-9V3M7 15h10\"/><path d=\"M10 18h.01M14 17h.01\"/>",
  "orbit": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><ellipse cx=\"12\" cy=\"12\" rx=\"11\" ry=\"5\" transform=\"rotate(-35 12 12)\"/><path d=\"M17 3a10 10 0 0 1 4 14M7 21a10 10 0 0 1-4-14\"/>",
  "search": "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 5 5\"/>",
  "hand": "<path d=\"M8 13V6a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v10a6 6 0 0 1-6 6h-2c-3 0-4-2-6-4l-3-5a2 2 0 0 1 3-2l2 2\"/>",
  "pinch": "<path d=\"M9 12V6a2 2 0 0 1 4 0v4m0-4V4a2 2 0 0 1 4 0v7m0-4a2 2 0 0 1 4 0v9a6 6 0 0 1-6 6h-2c-3 0-5-3-6-5l-3-4a2 2 0 0 1 3-2l5 4\"/><circle cx=\"7\" cy=\"6\" r=\"3\" stroke-dasharray=\"1 3\"/>",
  "swipe": "<path d=\"M9 16v-6a2 2 0 0 1 4 0v3l3-1 4 2v3a5 5 0 0 1-5 5h-2l-6-5a2 2 0 0 1 2-3M3 5h18M6 2 3 5l3 3m12-6 3 3-3 3\"/>",
  "camera": "<rect x=\"3\" y=\"6\" width=\"13\" height=\"13\" rx=\"3\"/><path d=\"m16 10 5-3v11l-5-3\"/>",
  "off": "<path d=\"m3 3 18 18M10 6h3a3 3 0 0 1 3 3v2l5-3v10l-3-2M6 6a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h7a3 3 0 0 0 3-3\"/>",
  "play": "<path d=\"m8 5 11 7-11 7Z\"/>",
  "open": "<path d=\"M7 17 17 7M9 7h8v8\"/>",
  "edit": "<path d=\"M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4\"/>",
  "undo": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 0 11H11\"/>",
  "redo": "<path d=\"m15 14 5-5-5-5\"/><path d=\"M20 9H9.5a5.5 5.5 0 0 0 0 11H13\"/>",
  "plus": "<path d=\"M12 5v14M5 12h14\"/>",
  "minus": "<path d=\"M5 12h14\"/>",
  "close": "<path d=\"m6 6 12 12M6 18 18 6\"/>",
  "check": "<path d=\"m5 12 4 4L19 6\"/>",
  "repeat": "<path d=\"M20 7H7a4 4 0 0 0-4 4m17-4-3-3m3 3-3 3M4 17h13a4 4 0 0 0 4-4M4 17l3 3m-3-3 3-3\"/>",
  "expand": "<path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/>",
  "shrink": "<path d=\"M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5\"/>",
  "focus": "<path d=\"M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "help": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9a2.5 2.5 0 1 1 4 2c-1.5 1-1.5 1.5-1.5 2.5M12 17h.01\"/>",
  "settings": "<path d=\"M4 7h16M4 17h16\"/><circle cx=\"9\" cy=\"7\" r=\"3\"/><circle cx=\"16\" cy=\"17\" r=\"3\"/>",
  "spark": "<path d=\"m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4\"/>",
  "lock": "<rect x=\"5\" y=\"10\" width=\"14\" height=\"11\" rx=\"3\"/><path d=\"M8 10V7a4 4 0 0 1 8 0v3M12 14v3\"/>",
  "key": "<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"3\"/><path d=\"M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 16h8\"/>",
  "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4\"/>",
  "download": "<path d=\"M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5\"/>",
  "upload": "<path d=\"M12 16V4m-4 4 4-4 4 4M4 16v5h16v-5\"/>",
  "paste": "<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"3\"/><path d=\"M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3\"/>",
  "eye": "<path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "trash": "<path d=\"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7\"/>",
  "leaf": "<path d=\"M20 3C10 2 3 6 3 13a7 7 0 0 0 14 0c0-4 1-7 3-10ZM4 21 14 10\"/>",
  "cloud": "<path d=\"M7 19a5 5 0 0 1-.9-9.9A6.5 6.5 0 0 1 18.6 10 4.5 4.5 0 0 1 17.5 19Z\"/><path d=\"m9 15 3-3 3 3M12 12v6\"/>",
  "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>"
};
export const icon = (name, className = '') =>
  `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
export const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} [c]));
// Un texto con `código` entre comillas invertidas, como lo escribe un chat: escapado y con el
// código marcado.
export const inlineCode = value => escapeHTML(value).replace(/`([^`]+)`/g, '<code>$1</code>');
let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4800);
}
export function openDialog(title, body, className = '') {
  const d = document.getElementById('modal');
  d.className = className;
  d.innerHTML =
    `<div class="modal-head"><h2 id="modal-title">${escapeHTML(title)}</h2><button class="icon-button" data-close aria-label="Cerrar">${icon('close')}</button></div>${body}`;
  d.querySelector('[data-close]').onclick = () => d.close();
  d.onclick = e => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    }
  };
  d.showModal();
  return d;
}
export function handArt() {
  return "<svg viewBox=\"0 0 240 240\" class=\"hand-art\" fill=\"none\" aria-hidden=\"true\"><defs><linearGradient id=\"hand-light\" x1=\"50\" y1=\"20\" x2=\"200\" y2=\"230\" gradientUnits=\"userSpaceOnUse\"><stop stop-color=\"#e1fff1\" stop-opacity=\".95\"/><stop offset=\"1\" stop-color=\"#b9e9d8\" stop-opacity=\".15\"/></linearGradient></defs><circle cx=\"120\" cy=\"120\" r=\"103\" stroke=\"currentColor\" stroke-opacity=\".13\"/><circle cx=\"120\" cy=\"120\" r=\"77\" stroke=\"currentColor\" stroke-opacity=\".13\" stroke-dasharray=\"2 7\"/><path d=\"M81 125V65c0-15 23-15 23 0v51-75c0-15 23-15 23 0v75-66c0-15 23-15 23 0v69-46c0-15 23-15 23 0v86c0 38-28 58-54 58-23 0-36-16-47-33l-26-37c-9-13 9-27 19-16l16 16\" fill=\"url(#hand-light)\" fill-opacity=\".12\" stroke=\"url(#hand-light)\" stroke-width=\"1.7\" stroke-linejoin=\"round\"/><path d=\"M81 125c18-9 37 1 42 17M98 180c10 6 27 6 37-1\" stroke=\"url(#hand-light)\" stroke-width=\"1.5\"/><g fill=\"#d5fce9\"><circle cx=\"81\" cy=\"125\" r=\"3.5\"/><circle cx=\"104\" cy=\"75\" r=\"3\"/><circle cx=\"127\" cy=\"64\" r=\"3\"/><circle cx=\"150\" cy=\"72\" r=\"3\"/><circle cx=\"173\" cy=\"95\" r=\"3\"/><circle cx=\"124\" cy=\"203\" r=\"3.5\"/></g><path d=\"m124 203-43-78 23-50 23 67 0-78m-3 139 26-131m-26 131 49-108\" stroke=\"#d5fce9\" stroke-opacity=\".24\" stroke-dasharray=\"3 4\"/></svg>";
}
