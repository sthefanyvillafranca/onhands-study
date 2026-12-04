import {
  MAX_IMAGE_BYTES,
  MAX_IMPORT_BYTES,
  normalizeDiagram,
  diagramTemplate
} from '../core/diagrams.js';
import {
  downloadJSON
} from '../core/storage.js';
import {
  icon,
  openDialog
} from '../ui.js';

function imageData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
}

async function imageSize(source) {
  const img = new Image();
  img.src = source;
  try {
    await img.decode();
  } catch {
    throw new Error('No se pudo abrir la imagen. Prueba con otro PNG, JPG o WebP.');
  }
  return {
    width: img.naturalWidth,
    height: img.naturalHeight
  };
}

export function importDiagram(onImport) {
  const dialog = openDialog('Dale un lugar a tu diagrama.',
    `<form id="diagram-import-form"><p class="modal-lead">Trae un mapa que hayas creado y explóralo a tu ritmo.</p><label class="form-field">Archivo<input id="diagram-file" type="file" accept=".png,.jpg,.jpeg,.webp,.json,image/png,image/jpeg,image/webp,application/json" required></label><p class="tiny">PNG, JPG o WebP hasta 2 MB · Mapa JSON hasta 3 MB.</p><label class="form-field">Nombre<input id="diagram-title" maxlength="120" placeholder="Por ejemplo, El ciclo celular" required></label><div id="diagram-import-preview" class="diagram-import-preview" hidden></div><p id="diagram-import-status" role="status" aria-live="polite"></p><details class="import-details"><summary>¿Qué puedo hacer con cada formato?</summary><p>Una imagen se puede mover y ampliar. Un mapa JSON también permite seleccionar los nodos y leer sus explicaciones.</p><button class="text-button" type="button" id="diagram-template">${icon('download')} Descargar mapa de ejemplo</button></details><div class="modal-actions"><button class="button primary" id="save-diagram" type="submit" disabled>${icon('plus')} Añadir a mis diagramas</button></div></form>`
    );
  const fileInput = dialog.querySelector('#diagram-file');
  const title = dialog.querySelector('#diagram-title');
  const message = dialog.querySelector('#diagram-import-status');
  const preview = dialog.querySelector('#diagram-import-preview');
  const save = dialog.querySelector('#save-diagram');
  let pending = null,
    version = 0;
  dialog.addEventListener('close', () => {
    version++;
  }, {
    once: true
  });
  dialog.querySelector('#diagram-template').onclick = () => downloadJSON(diagramTemplate(),
  'onhands-mapa-ejemplo.json');
  fileInput.onchange = async () => {
    const request = ++version;
    pending = null;
    save.disabled = true;
    preview.hidden = true;
    preview.replaceChildren();
    message.textContent = '';
    const file = fileInput.files[0];
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error('El archivo supera el tamaño permitido.');
      message.textContent = 'Preparando tu diagrama…';
      const id = `custom-${crypto.randomUUID()}`;
      let diagram;
      if (/\.json$/i.test(file.name) || file.type === 'application/json') {
        const input = JSON.parse(await file.text());
        diagram = normalizeDiagram({
          ...input,
          id
        });
        if (diagram.type === 'image') {
          const dimensions = await imageSize(diagram.image);
          diagram = normalizeDiagram({
            ...diagram,
            ...dimensions
          });
        }
      } else {
        if (file.size > MAX_IMAGE_BYTES) throw new Error('La imagen debe pesar 2 MB o menos.');
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(
          'Elige una imagen PNG, JPG o WebP, o un mapa JSON.');
        const image = await imageData(file);
        const dimensions = await imageSize(image);
        diagram = normalizeDiagram({
          id,
          title: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
          type: 'image',
          image,
          ...dimensions
        });
      }
      if (request !== version || !dialog.open) return;
      pending = diagram;
      title.value = diagram.title;
      if (diagram.type === 'image') {
        const img = document.createElement('img');
        img.src = diagram.image;
        img.alt = 'Vista previa del diagrama';
        preview.append(img);
      } else {
        preview.textContent = `${diagram.nodes.length} nodos · ${diagram.edges.length} conexiones`;
      }
      preview.hidden = false;
      save.disabled = false;
      message.textContent = 'Listo para guardar en este navegador.';
    } catch (error) {
      if (request !== version || !dialog.open) return;
      message.textContent = error instanceof SyntaxError ? 'El archivo no contiene un mapa JSON válido.' : error
        .message;
    }
  };
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    if (!pending) return;
    save.disabled = true;
    fileInput.disabled = true;
    title.disabled = true;
    try {
      const diagram = normalizeDiagram({
        ...pending,
        title: title.value
      });
      if (!await onImport(diagram)) {
        message.textContent =
          'No se pudo guardar. Puede que el navegador no tenga espacio; exporta y elimina algún diagrama antes de intentarlo otra vez.';
        return;
      }
      dialog.close();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      save.disabled = false;
      fileInput.disabled = false;
      title.disabled = false;
    }
  };
  return dialog;
}
