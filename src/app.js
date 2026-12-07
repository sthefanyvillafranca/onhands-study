import {
  createBus
} from './core/events.js';
import {
  createWorkspaceStore,
  downloadJSON
} from './core/storage.js';
import {
  createWorkspace,
  normalizeWorkspace
} from './core/workspace.js';
import {
  validDiagramCollection
} from './core/diagrams.js';
import {
  cardFromNode
} from './core/links.js';
import {
  GestureRules
} from './motor/rules.js';
import {
  Camera,
  drawHand
} from './motor/camera.js';
import {
  renderShell
} from './views/shell.js';
import {
  mountHome
} from './views/home.js';
import {
  mountHope
} from './views/hope.js';
import {
  mountDiagrams
} from './views/diagrams.js';
import {
  mountFlashcards
} from './views/flashcards.js';
import {
  mountBackup
} from './views/backup.js';
import {
  createDialogs
} from './views/dialogs.js';
import {
  icon,
  toast
} from './ui.js';
import {
  currentVersion,
  latestVersion,
  createUpdateWatcher
} from './core/update.js';
import {
  watchInstall
} from './views/install.js';
import {
  createCloud,
  redirectSession
} from './core/cloud.js';
import {
  createSync
} from './core/sync.js';
import {
  syncLabel
} from './views/devices.js';

watchInstall();

// Al abrir la app desde el enlace del correo, la cuenta añade la sesión tras «#». Se recoge antes
// de dibujar nada y la dirección vuelve a «Tu copia», sin la sesión a la vista.
const signInRedirect = redirectSession(location.hash.slice(1));
if (signInRedirect) history.replaceState(null, '', `${location.pathname}${location.search}#/backup`);

const bus = createBus();
const routes = {
  home: 'Mi espacio',
  diagrams: 'Diagramas',
  flashcards: 'Flashcards',
  backup: 'Tu copia',
  hope: 'Hope'
};
let repository, loaded, loadError;
try {
  repository = createWorkspaceStore();
  loaded = await repository.load();
} catch (error) {
  loadError = error;
  repository = null;
}
const state = loaded ?? createWorkspace();
renderShell(document.querySelector('#app'));
const main = document.querySelector('#main');
const rules = new GestureRules(bus, () => ({
  width: innerWidth,
  height: innerHeight
}));
const camera = new Camera(document.querySelector('#camera-video'), bus, rules);
const canvas = document.querySelector('#camera-canvas');
const cursors = [...document.querySelectorAll('#hand-cursors i')];
let route = 'home',
  dispose = () => {},
  saveGeneration = 0,
  // Cuenta los cambios hechos en este dispositivo, para que la sincronización sepa si llegó alguno
  // mientras combinaba.
  localVersion = 0,
  unsaved = false,
  savePhase = 'saved',
  sync = null;

// La línea bajo «Tu espacio personal»: el guardado local y, con cuenta, la sincronización.
function showSaveStatus() {
  const cloudPhase = sync?.status().phase ?? 'off';
  document.querySelector('#save-status').textContent = savePhase === 'saved' && cloudPhase !== 'off' ? cloudPhase ===
    'synced' ? 'Guardado y sincronizado' : syncLabel(sync.status()) : {
      saving: 'Guardando…',
      saved: 'Guardado en este dispositivo',
      error: 'Hay cambios sin guardar'
    } [savePhase];
}

function saveStatus(phase, detail = '') {
  savePhase = phase;
  showSaveStatus();
  document.querySelector('#storage-warning').hidden = phase !== 'error';
  document.querySelector('#storage-warning-text').textContent = detail;
}

async function writeSnapshot(next, {
  fromCloud = false
} = {}) {
  const generation = ++saveGeneration;
  if (!fromCloud) localVersion++;
  unsaved = true;
  saveStatus('saving');
  try {
    if (!repository) throw new Error(
      'El navegador no pudo abrir el guardado local. Descarga una copia antes de cerrar y prueba a recargar la página.'
      );
    await repository.save(next);
    if (generation === saveGeneration) {
      unsaved = false;
      saveStatus('saved');
    }
    if (!fromCloud) sync?.schedule();
    return true;
  } catch (error) {
    if (generation === saveGeneration) {
      const message = error.name === 'QuotaExceededError' ?
        'No queda espacio para guardar. Descarga una copia antes de cerrar.' :
        error.message || 'No se pudo guardar. Descarga una copia antes de cerrar.';
      saveStatus('error', message);
    }
    return false;
  }
}

// La primera vez que guardas algo se pide al navegador que no borre este espacio por su cuenta
// cuando le falte sitio. Si no lo concede, todo sigue igual.
let durableAsked = false;

function persist() {
  if (!durableAsked) {
    durableAsked = true;
    try {
      navigator.storage?.persist?.()?.catch(() => {});
    } catch {}
  }
  return writeSnapshot(state);
}

function applyPreferences(save = true) {
  for (const key of ['atmosphere', 'contrast', 'motion']) document.documentElement.dataset[key] = String(state
    .preferences[key]);
  if (save) void persist();
}
async function saveDiagrams(diagrams) {
  if (!validDiagramCollection(diagrams) || !await writeSnapshot({
      ...state,
      diagrams
    })) return false;
  state.diagrams = diagrams;
  return true;
}
async function restoreWorkspace(value) {
  const next = normalizeWorkspace(value);
  if (!await writeSnapshot(next)) return false;
  Object.assign(state, next);
  applyPreferences(false);
  render();
  return true;
}

// La cuenta y la sincronización. La sesión y la base compartida se guardan junto al espacio.
const cloud = createCloud({
  loadSession: () => repository?.readMeta('session') ?? null,
  saveSession: value => repository?.writeMeta('session', value)
});
let pendingRender = false;
sync = repository ? createSync({
  cloud,
  readMeta: key => repository.readMeta(key),
  writeMeta: (key, value) => repository.writeMeta(key, value),
  getLocal: () => normalizeWorkspace(state),
  getVersion: () => localVersion,
  apply: async next => {
    if (!await writeSnapshot(next, {
        fromCloud: true
      })) return false;
    Object.assign(state, next);
    applyPreferences(false);
    // Un formulario abierto no se cierra por lo que llega de otro dispositivo: se redibuja al cerrarlo.
    const open = document.querySelector('dialog[open]');
    if (open && !pendingRender) {
      pendingRender = true;
      open.addEventListener('close', () => {
        pendingRender = false;
        render();
      }, {
        once: true
      });
    } else if (!open) render();
    return true;
  },
  normalize: normalizeWorkspace,
  fallback: createWorkspace(),
  onStatus: status => {
    showSaveStatus();
    bus.emit('sync', status);
  }
}) : null;

function navigate(next) {
  if (!routes[next]) next = 'home';
  if (location.hash === `#/${next}`) render();
  else location.hash = `/${next}`;
}

function menu(open) {
  document.body.classList.toggle('menu-open', open);
  document.querySelector('#mobile-menu').setAttribute('aria-expanded', String(open));
  document.querySelector('#mobile-shade').hidden = !open;
}

const slug = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '').slice(0, 40) || 'tema';

function toggleCamera() {
  if (['active', 'loading'].includes(camera.status)) camera.stop();
  else void camera.start();
}
const dialogs = createDialogs({
  state,
  routes,
  persist,
  render,
  navigate,
  applyPreferences
});

function render() {
  dispose();
  dispose = () => {};
  route = location.hash.replace(/^#\/?/, '').split('?')[0] || 'home';
  if (!routes[route]) route = 'home';
  document.body.dataset.route = route;
  document.title = `${routes[route]} · Onhands`;
  document.querySelector('#breadcrumb-current').textContent = routes[route];
  document.querySelectorAll('[data-route]').forEach(link => {
    if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  menu(false);
  if (route === 'home') dispose = mountHome(main, {
    state,
    navigate,
    persist,
    help: dialogs.help,
    tableForm: dialogs.tableForm,
    listForm: dialogs.listForm,
    cardForm: dialogs.cardForm
  });
  else if (route === 'hope') dispose = mountHope(main, {
    state,
    persist,
    bus
  });
  else if (route === 'diagrams') dispose = mountDiagrams(main, {
    bus,
    help: dialogs.help,
    customDiagrams: state.diagrams,
    saveDiagrams,
    cards: () => state.cards,
    cardFromIdea: (diagram, node, onSaved) => dialogs.cardForm(null, {
      preset: cardFromNode(diagram, node, state.cards),
      onSaved
    })
  });
  else if (route === 'flashcards') dispose = mountFlashcards(main, {
    bus,
    state,
    persist,
    help: dialogs.help,
    dialogs,
    exportCards: (cards, topic) => downloadJSON(cards, `onhands-tarjetas${topic ? `-${slug(topic)}` : ''}.json`)
  });
  else if (route === 'backup') dispose = mountBackup(main, {
    state,
    restoreWorkspace,
    cloud,
    sync,
    bus
  });
  main.scrollTop = 0;
  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });
}

bus.on('camera', ({
  status,
  message
}) => {
  const active = status === 'active',
    loading = status === 'loading';
  document.querySelector('#camera-label').textContent = active ? 'Tus manos, conectadas' : loading ?
    'Conectando tus gestos…' : 'Tus manos, al mando';
  document.querySelector('#camera-caption').textContent = active ? 'A la espera de tu mano' : loading ? message :
    'Un gesto para acercarte. Otro para descubrir.';
  document.querySelector('#camera-toggle').innerHTML =
    `${icon(active || loading ? 'off' : 'camera')}<span>${active || loading ? 'Apagar cámara' : 'Activar cámara'}</span>`;
  document.querySelector('#camera-preview').hidden = !active;
  document.querySelector('#input-mode').innerHTML =
    `${icon(active ? 'hand' : 'key')} ${active ? 'Gestos conectados' : 'Ratón y teclado'}`;
  document.querySelector('#input-mode').classList.toggle('connected', active);
  // Con la barra lateral oculta (concentración, pantalla grande, móvil) el gesto leído se ve aparte.
  document.body.classList.toggle('camera-on', active);
  if (status === 'error') toast(message);
  if (!active) cursors.forEach(cursor => {
    cursor.style.display = 'none';
  });
});
bus.on('hands', ({
  points,
  label,
  hold
}) => {
  cursors.forEach((cursor, index) => {
    const point = points[index];
    cursor.style.display = point ? 'block' : 'none';
    if (point) {
      cursor.style.transform = `translate(${point.x}px,${point.y}px)`;
      cursor.classList.toggle('pinched', point.pinched);
    }
    // Un anillo se llena alrededor de la mano mientras sostienes la palma o el puño.
    const holding = index === 0 && point && hold;
    cursor.classList.toggle('holding', Boolean(holding));
    cursor.style.setProperty('--hold', holding ? hold.progress : 0);
  });
  if (camera.status === 'active') {
    document.querySelector('#camera-caption').textContent = label;
    document.querySelector('#gesture-status').textContent = label;
  }
});
bus.on('landmarks', ({
  hands
}) => drawHand(canvas.getContext('2d'), hands, canvas.width, canvas.height));

document.querySelector('#camera-toggle').onclick = toggleCamera;
document.querySelector('#help-button').onclick = dialogs.help;
document.querySelector('#settings-button').onclick = dialogs.settings;
document.querySelector('#search-button').onclick = dialogs.search;
document.querySelector('#storage-backup').onclick = () => navigate('backup');
document.querySelector('#mobile-menu').onclick = () => menu(!document.body.classList.contains('menu-open'));
document.querySelector('#mobile-shade').onclick = () => menu(false);
document.querySelector('#ambience-button').onclick = () => {
  const themes = ['dawn', 'forest', 'night'];
  state.preferences.atmosphere = themes[(themes.indexOf(state.preferences.atmosphere) + 1) % themes.length];
  applyPreferences();
};
document.querySelector('.skip-link').onclick = event => {
  event.preventDefault();
  main.focus();
};
addEventListener('hashchange', render);
addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!document.querySelector('dialog[open]')) dialogs.search();
    return;
  }
  if (event.key === 'Escape') {
    document.body.classList.remove('focus-mode');
    menu(false);
  }
  // Una tecla que ya usó la vista (por ejemplo, las flechas para viajar por un cielo) no se
  // convierte además en gesto.
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || document
    .querySelector('dialog[open]') || event.target.closest?.('input,textarea,select,[contenteditable="true"]')) return;
  if (event.key === '?') {
    event.preventDefault();
    dialogs.help();
  }
  if (event.key === ' ' && !event.target.closest?.('button,a')) {
    event.preventDefault();
    bus.emit('palm');
  }
  if (route === 'flashcards' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    bus.emit('swipe', {
      direction: event.key === 'ArrowRight' ? 'right' : 'left'
    });
  }
  if (event.key.toLowerCase() === 'r') bus.emit('fist');
  if (route === 'flashcards' && event.key.toLowerCase() === 'z') bus.emit('undo');
});
addEventListener('beforeunload', event => {
  if (!unsaved) return;
  event.preventDefault();
  event.returnValue = '';
});
addEventListener('pagehide', () => camera.stop());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) rules.reset();
  // Al dejar la app se sube lo pendiente; al volver, se trae lo de los otros dispositivos.
  if (document.hidden) void sync?.flush();
  else void sync?.sync();
});
addEventListener('online', () => void sync?.sync());
applyPreferences(false);
render();

// Solo la web publicada conoce su versión; en local y en la edición portátil no hay nada que comprobar.
const version = currentVersion();
if (version) {
  const updates = createUpdateWatcher({
    current: version,
    fetchLatest: () => latestVersion(),
    onUpdate: () => {
      document.querySelector('#update-notice').hidden = false;
    }
  });
  document.querySelector('#update-reload').onclick = () => location.reload();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void updates.check();
  });
  void updates.check();
  // La web publicada se guarda en el dispositivo para abrirse sin conexión (sw.js lo escribe la
  // compilación). En local y en la edición portátil no hay nada que guardar.
  navigator.serviceWorker?.register('./sw.js').catch(() => {});
}

// Sin conexión todo sigue funcionando, salvo la cámara; un aviso lo dice mientras dure.
const offline = () => {
  document.querySelector('#offline-notice').hidden = navigator.onLine !== false;
};
addEventListener('online', offline);
addEventListener('offline', offline);
offline();
if (loadError) saveStatus('error',
  'No se pudo abrir tu guardado. Puedes estudiar en esta sesión y descargar una copia; recarga para volver a intentar abrirlo.'
  );
else if (!loaded) void writeSnapshot(state, {
  fromCloud: true
}).then(() => sync?.sync());
else {
  saveStatus('saved');
  if (!signInRedirect) void sync?.sync();
}
if (signInRedirect && sync) cloud.adopt(signInRedirect).then(async () => {
  bus.emit('sync', sync.status());
  const status = await sync.sync();
  if (status.phase === 'synced') toast('Listo: este dispositivo ya está sincronizado.');
}, error => toast(error.message));
