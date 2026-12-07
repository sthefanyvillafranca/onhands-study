import {
  createBackup,
  parseBackup,
  MAX_BACKUP_BYTES
} from '../core/workspace.js';
import {
  downloadJSON
} from '../core/storage.js';
import {
  icon,
  openDialog,
  toast
} from '../ui.js';
import {
  localDay,
  summarize
} from '../core/study.js';
import {
  mountDevices
} from './devices.js';

export function mountBackup(container, {
  state,
  restoreWorkspace,
  cloud,
  sync,
  bus
}) {
  const abort = new AbortController();
  let dialog;
  const download = () => {
    downloadJSON(createBackup(state), `onhands-copia-${new Date().toISOString().slice(0, 10)}.json`);
    // La portada recuerda cuándo fue la última copia de este dispositivo.
    try {
      localStorage.setItem('onhands:last-backup', localDay());
    } catch {}
  };
  container.innerHTML = `
    <div class="page-heading">
      <div><p class="eyebrow">LO QUE APRENDES, CONTIGO</p><h1>Tu espacio tiene memoria.</h1><p>Guarda una copia para cuidar lo que vas construyendo.</p></div>
    </div>
    ${sync ? '<section class="glass backup-card devices-card" id="devices"></section>' : ''}
    <div class="backup-grid">
      <section class="glass backup-card">
        <span class="backup-symbol">${icon('lock')}</span>
        <h2>Guardado en este dispositivo</h2>
        <p>Las tarjetas, los diagramas, las postales y el progreso se guardan automáticamente en este dispositivo. Volver a abrir esta misma dirección y navegador recupera tu espacio.</p>
        <div class="backup-counts">
          <span><strong>${state.cards.length}</strong> tarjetas</span>
          <span><strong>${state.diagrams.length}</strong> diagramas propios</span>
          <span><strong>${state.goals.length}</strong> postales</span>
          <span><strong>${summarize(state.cards, state.progress, localDay()).started}</strong> en tu calendario de repaso</span>
        </div>
        <p class="tiny">El contenido no se sube a GitHub ni se comparte con otras personas. Solo sale de este dispositivo si entras en tu cuenta para sincronizarlo.</p>
      </section>
      <section class="glass backup-card">
        <span class="backup-symbol">${icon('download')}</span>
        <h2>Una copia, un poco de tranquilidad</h2>
        <p>Descarga tus materiales y tu progreso en un archivo. Puedes restaurarlo aquí o llevarlo a otro navegador u otro equipo.</p>
        <button class="button primary" id="download-backup">${icon('download')} Descargar copia</button>
        <button class="button subtle" id="restore-backup">${icon('upload')} Restaurar copia</button>
      </section>
    </div>
    <div class="glass backup-note">
      <h3>Antes de cambiar de dispositivo</h3>
      <p>Entra en tu cuenta en los dos, o descarga una copia y restáuralo allí. Sin cuenta, borrar los datos del navegador, usar una sesión privada o perder este dispositivo puede borrar tus materiales; una copia descargada permite recuperarlos.</p>
    </div>`;
  const devices = sync ? mountDevices(container.querySelector('#devices'), {
    cloud,
    sync,
    bus
  }) : () => {};
  container.querySelector('#download-backup').addEventListener('click', download, {
    signal: abort.signal
  });
  container.querySelector('#restore-backup').addEventListener('click', () => {
    dialog = openDialog('Recupera tu espacio.', `
      <form id="restore-form">
        <p class="modal-lead">Elige una copia descargada desde Onhands. Puedes revisar su contenido antes de restaurarla.</p>
        <label class="form-field">Archivo de copia<input id="backup-file" type="file" accept=".json,application/json" required></label>
        <p id="backup-preview" role="status"></p>
        <button class="text-button" id="download-current" type="button">${icon('download')} Descargar mi espacio actual primero</button>
        <label class="restore-consent"><input id="replace-consent" type="checkbox" required> Sustituir mis tarjetas, diagramas, postales, progreso y preferencias actuales por esta copia.</label>
        <div class="modal-actions"><button class="button primary" id="confirm-restore" type="submit" disabled>Restaurar mi espacio</button></div>
      </form>`);
    const fileInput = dialog.querySelector('#backup-file');
    const message = dialog.querySelector('#backup-preview');
    const confirm = dialog.querySelector('#confirm-restore');
    const consent = dialog.querySelector('#replace-consent');
    let pending = null,
      version = 0;
    dialog.addEventListener('close', () => {
      version++;
    }, {
      once: true
    });
    dialog.querySelector('#download-current').onclick = download;
    fileInput.onchange = async () => {
      const currentVersion = ++version;
      pending = null;
      confirm.disabled = true;
      consent.checked = false;
      message.textContent = '';
      const file = fileInput.files[0];
      if (!file) return;
      try {
        if (file.size > MAX_BACKUP_BYTES) throw new Error('La copia supera el límite de 64 MB.');
        const parsed = parseBackup(JSON.parse(await file.text()));
        if (version !== currentVersion || !dialog.open) return;
        pending = parsed;
        message.textContent =
          `${parsed.cards.length} tarjetas · ${parsed.diagrams.length} diagramas · ${parsed.goals.length} postales · ${Object.keys(parsed.progress).length} con calendario de repaso.`;
        confirm.disabled = false;
      } catch (error) {
        if (version !== currentVersion || !dialog.open) return;
        message.textContent = error instanceof SyntaxError ? 'El archivo no contiene una copia JSON válida.' :
          error.message;
      }
    };
    dialog.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      if (!pending || !consent.checked) return;
      confirm.disabled = true;
      fileInput.disabled = true;
      consent.disabled = true;
      message.textContent = 'Restaurando tu espacio…';
      const restored = await restoreWorkspace(pending);
      if (restored) {
        if (dialog.open) dialog.close();
        toast('Tu espacio se ha restaurado.');
      } else {
        message.textContent = 'No se pudo guardar la copia. Tu espacio anterior se conserva.';
        confirm.disabled = false;
        fileInput.disabled = false;
        consent.disabled = false;
      }
    };
  }, {
    signal: abort.signal
  });
  return () => {
    abort.abort();
    devices();
    if (dialog?.open) dialog.close();
  };
}
