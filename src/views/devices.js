// «En todos tus dispositivos»: entrar en la cuenta con un código por correo y ver cómo va la
// sincronización. Vive en «Tu copia».
import {
  icon,
  escapeHTML,
  toast,
  openDialog
} from '../ui.js';

export function syncLabel(status, time = Date.now()) {
  const when = status.at ? (() => {
    const minutes = Math.round((time - status.at) / 60000);
    if (minutes < 1) return 'hace un momento';
    if (minutes < 60) return `hace ${minutes} min`;
    return `a las ${new Date(status.at).toLocaleTimeString('es', {
      hour: '2-digit',
      minute: '2-digit'
    })}`;
  })() : '';
  return {
    syncing: 'Sincronizando…',
    synced: `Sincronizado ${when}`,
    offline: when ? `Sin conexión · lo último, ${when}` : 'Sin conexión: se sincronizará al volver',
    error: status.message ?? 'No se pudo sincronizar.',
    'signed-out': status.message ?? 'Vuelve a entrar para seguir sincronizando.',
    off: 'Solo en este dispositivo'
  } [status.phase] ?? '';
}

export function mountDevices(host, {
  cloud,
  sync,
  bus
}) {
  const abort = new AbortController();
  let email = '',
    step = 'email',
    busy = false,
    shown = null,
    dialog;

  const signInForm = () => step === 'email' ? `
      <form class="devices-form" id="devices-email">
        <label class="form-field">Tu correo<input id="devices-address" type="email" autocomplete="email" inputmode="email" required value="${escapeHTML(email)}"></label>
        <button class="button primary" type="submit" ${busy ? 'disabled' : ''}>${icon('spark')} Enviarme el enlace</button>
      </form>` : `
      <form class="devices-form" id="devices-code">
        <p class="tiny">Te llega un correo a <strong>${escapeHTML(email)}</strong> con un enlace «Sign in» (puede tardar un minuto; mira también en el correo no deseado). En el ordenador, púlsalo. En el móvil, mejor mantenlo pulsado, elige «Copiar enlace» y pégalo aquí.</p>
        <label class="form-field">Enlace del correo<input id="devices-token" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="https://…"></label>
        <div class="devices-actions">
          <button class="button primary" type="submit" ${busy ? 'disabled' : ''}>${icon('check')} Entrar</button>
          <button class="text-button" type="button" id="devices-back">Usar otro correo</button>
        </div>
      </form>`;

  async function render() {
    const user = await cloud.user().catch(() => null);
    const status = sync.status();
    shown = Boolean(user);
    host.innerHTML = user ? `
      <span class="backup-symbol">${icon('cloud')}</span>
      <h2>En todos tus dispositivos</h2>
      <p>Conectada como <strong>${escapeHTML(user.email)}</strong>. Lo que hagas aquí aparece en tus otros dispositivos al abrir Onhands en ellos, y lo suyo aquí.</p>
      <p class="devices-status" data-phase="${status.phase}" role="status" aria-live="polite">${icon(status.phase === 'synced' ? 'check' : 'repeat')} ${escapeHTML(syncLabel(status))}</p>
      <div class="devices-actions">
        <button class="button primary" id="devices-now" ${status.phase === 'syncing' ? 'disabled' : ''}>${icon('repeat')} Sincronizar ahora</button>
        <button class="button subtle" id="devices-out">Salir de la cuenta</button>
      </div>
      <button class="text-button danger" id="devices-erase">${icon('trash')} Borrar mis datos de la nube</button>` : `
      <span class="backup-symbol">${icon('cloud')}</span>
      <h2>En todos tus dispositivos</h2>
      <p>Entra con tu correo en el móvil y en el ordenador y verás lo mismo en los dos: tarjetas, repasos, mapas, postales y mesas. Sin contraseña: cada vez te llega un enlace para entrar.</p>
      ${status.phase === 'signed-out' ? `<p class="devices-status" data-phase="signed-out" role="status">${escapeHTML(syncLabel(status))}</p>` : ''}
      ${signInForm()}
      <p class="tiny">Tu espacio se guarda en tu cuenta, en un servidor en Europa, y solo tu cuenta puede leerlo. Sin entrar, todo sigue solo en este dispositivo.</p>`;
    wire();
  }

  function wire() {
    host.querySelector('#devices-email')?.addEventListener('submit', async event => {
      event.preventDefault();
      busy = true;
      try {
        email = await cloud.sendCode(host.querySelector('#devices-address').value, location.origin + location.pathname);
        step = 'code';
      } catch (error) {
        toast(error.message);
      }
      busy = false;
      await render();
      host.querySelector('#devices-token')?.focus();
    });
    host.querySelector('#devices-code')?.addEventListener('submit', async event => {
      event.preventDefault();
      busy = true;
      host.querySelector('#devices-code button[type="submit"]').disabled = true;
      try {
        await cloud.verify(email, host.querySelector('#devices-token').value);
        step = 'email';
        busy = false;
        await render();
        const status = await sync.sync();
        if (status.phase === 'synced') toast('Listo: este dispositivo ya está sincronizado.');
      } catch (error) {
        busy = false;
        toast(error.message);
        host.querySelector('#devices-code button[type="submit"]').disabled = false;
      }
    });
    host.querySelector('#devices-back')?.addEventListener('click', () => {
      step = 'email';
      void render();
    });
    host.querySelector('#devices-now')?.addEventListener('click', () => void sync.sync());
    host.querySelector('#devices-out')?.addEventListener('click', async () => {
      await sync.forget();
      await cloud.signOut();
      toast('Has salido. Lo de este dispositivo se queda aquí.');
      await render();
    });
    host.querySelector('#devices-erase')?.addEventListener('click', () => {
      dialog = openDialog('¿Borrar tus datos de la nube?', `
        <p class="modal-lead">Se borran el espacio y las imágenes guardados en tu cuenta, y este dispositivo sale de ella. Lo que hay en este dispositivo no se toca. Si otro dispositivo sigue conectado, volverá a subir lo suyo la próxima vez que se abra.</p>
        <div class="modal-actions"><button class="button subtle" data-cancel>Cancelar</button><button class="button danger-solid" id="devices-erase-confirm">${icon('trash')} Borrar de la nube</button></div>`);
      dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
      dialog.querySelector('#devices-erase-confirm').onclick = async () => {
        try {
          await sync.forget();
          await cloud.deleteAll();
          await cloud.signOut();
          dialog.close();
          toast('Tus datos ya no están en la nube.');
        } catch (error) {
          toast(error.message);
        }
        await render();
      };
    });
  }

  const off = bus.on('sync', () => {
    const line = host.querySelector('.devices-status');
    const status = sync.status();
    if (line && status.phase !== 'off' && status.phase !== 'signed-out') {
      line.dataset.phase = status.phase;
      line.innerHTML = `${icon(status.phase === 'synced' ? 'check' : 'repeat')} ${escapeHTML(syncLabel(status))}`;
      const now = host.querySelector('#devices-now');
      if (now) now.disabled = status.phase === 'syncing';
    } else if (shown !== (status.phase !== 'off' && status.phase !== 'signed-out') || status.phase === 'signed-out')
      void render();
  });
  void render();
  return () => {
    abort.abort();
    off?.();
    if (dialog?.open) dialog.close();
  };
}
