// Instalar Onhands como una app (en el móvil o en el ordenador). Chrome y Edge avisan con
// beforeinstallprompt de que se puede instalar; en iPhone y iPad se hace desde Compartir.
let pending = null;

export function watchInstall() {
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pending = event;
  });
  addEventListener('appinstalled', () => {
    pending = null;
  });
}

// 'installed' si ya se abrió como app, 'ready' si el navegador ofrece instalarla, 'ios' si se
// instala a mano desde Safari y 'unavailable' en los demás casos.
export function installState() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'installed';
  if (pending) return 'ready';
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator
    .maxTouchPoints > 1;
  return apple ? 'ios' : 'unavailable';
}

export async function install() {
  if (!pending) return false;
  const prompt = pending;
  pending = null;
  await prompt.prompt();
  const {
    outcome
  } = await prompt.userChoice;
  return outcome === 'accepted';
}
