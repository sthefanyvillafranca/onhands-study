import {
  icon
} from '../ui.js';

export function renderShell(container) {
  const links = [
    ['home', 'home', 'Mi espacio'],
    ['diagrams', 'nodes', 'Diagramas'],
    ['flashcards', 'cards', 'Flashcards'],
    ['backup', 'download', 'Tu copia']
  ];
  container.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar" id="sidebar">
        <a class="brand" href="#/home" aria-label="Onhands, inicio">
          <span class="brand-symbol">${icon('hand')}</span>
          <span>onhands<span class="brand-period">.</span></span>
        </a>
        <div class="sidebar-caption">PIENSA CON LAS MANOS</div>
        <nav class="main-nav" aria-label="Navegación principal">
          ${links.map(([id, symbol, label]) => `
            <a href="#/${id}" data-route="${id}">
              ${icon(symbol)}<span>${label}</span>
              ${id === 'home' ? '<span class="nav-indicator"></span>' : ''}
            </a>
          `).join('')}
          <div class="nav-divider"></div>
          <a href="#/hope" data-route="hope">
            ${icon('maker')}<span>Hope</span>
          </a>
        </nav>
        <div class="sidebar-bottom">
          <div class="camera-card">
            <div class="camera-card-top">${icon('hand')}<span id="camera-label">Tus manos, al mando</span></div>
            <div class="camera-preview" id="camera-preview" hidden>
              <video id="camera-video" autoplay playsinline muted></video>
              <canvas id="camera-canvas" width="640" height="480"></canvas>
            </div>
            <p id="camera-caption">Un gesto para acercarte.<br>Otro para descubrir.</p>
            <button class="button camera-toggle" id="camera-toggle">${icon('camera')}<span>Activar cámara</span></button>
            <span class="camera-local">${icon('lock')} Procesamiento local</span>
          </div>
          <button class="sidebar-action" id="help-button">${icon('help')}<span>Una pequeña guía</span><kbd>?</kbd></button>
          <button class="sidebar-action" id="settings-button">${icon('settings')}<span>Hazlo tuyo</span></button>
          <div class="sidebar-foot">
            <span class="avatar">${icon('leaf')}</span>
            <span>Tu espacio personal<small id="save-status" role="status" aria-live="polite">Abriendo tu espacio…</small></span>
          </div>
        </div>
      </aside>
      <div class="workspace">
        <header class="topbar">
          <div class="breadcrumbs">
            <button class="icon-button mobile-menu" id="mobile-menu" aria-label="Abrir navegación" aria-expanded="false">${icon('menu')}</button>
            <span>Tu estudio</span><span class="breadcrumb-separator">/</span><strong id="breadcrumb-current">Mi espacio</strong>
          </div>
          <div class="topbar-actions">
            <span class="input-mode" id="input-mode">${icon('key')} Ratón y teclado</span>
            <button class="search-button" id="search-button" aria-label="Buscar en tu espacio">${icon('search')}<span>Buscar algo</span><kbd>Ctrl K</kbd></button>
            <button class="icon-button ambience-button" id="ambience-button" aria-label="Cambiar ambiente" title="Cambiar ambiente">${icon('sun')}</button>
          </div>
        </header>
        <div id="storage-warning" class="storage-warning" role="status" hidden>
          <span id="storage-warning-text"></span>
          <button class="text-button" id="storage-backup">Ir a mis copias</button>
        </div>
        <div id="offline-notice" class="storage-warning update-notice" role="status" hidden>
          <span>Sin conexión. Todo sigue funcionando y guardándose en este dispositivo, salvo la cámara.</span>
        </div>
        <div id="update-notice" class="storage-warning update-notice" role="status" hidden>
          <span>Hay una versión nueva de Onhands.</span>
          <button class="text-button" id="update-reload">Actualizar ahora</button>
        </div>
        <main id="main" tabindex="-1"></main>
        <footer class="workspace-footer">
          <span>Un espacio para pensar con calma.</span>
          <span>Aprender también es explorar ${icon('spark')}</span>
        </footer>
      </div>
      <div id="gesture-status" class="gesture-status" aria-hidden="true">A la espera de tu mano</div>
      <button class="mobile-shade" id="mobile-shade" aria-label="Cerrar navegación" hidden></button>
    </div>`;
}
