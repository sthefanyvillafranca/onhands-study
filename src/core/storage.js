import {
  normalizeWorkspace
} from './workspace.js';

const DATABASE = 'onhands-study';
const STORE = 'workspace';
const KEY = 'current';

export class WorkspaceConflictError extends Error {
  constructor() {
    super('Otra pestaña ha guardado cambios. Descarga una copia de esta sesión y recarga la página para continuar.');
    this.name = 'WorkspaceConflictError';
  }
}

export function nextWorkspaceRecord(current, workspace, expectedRevision) {
  if (current && (current.version !== 1 || !Number.isSafeInteger(current.revision) || current.revision < 1))
  throw new Error('El almacenamiento contiene una versión no compatible.');
  if ((current?.revision ?? 0) !== expectedRevision) throw new WorkspaceConflictError();
  return {
    version: 1,
    revision: expectedRevision + 1,
    workspace: normalizeWorkspace(workspace)
  };
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    if (!factory) {
      reject(new Error('Este navegador no permite guardar datos.'));
      return;
    }
    let finished = false;
    const request = factory.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onblocked = () => {
      finished = true;
      reject(new Error('Cierra otras pestañas de Onhands y vuelve a abrir esta página.'));
    };
    request.onerror = () => {
      finished = true;
      reject(request.error);
    };
    request.onsuccess = () => {
      if (finished) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
  });
}

export function createWorkspaceStore(factory = globalThis.indexedDB) {
  let revision = 0;
  let queue = Promise.resolve();

  async function load() {
    const db = await openDatabase(factory);
    try {
      const current = await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readonly');
        const request = transaction.objectStore(STORE).get(KEY);
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo leer el guardado.'));
        transaction.onerror = () => {};
      });
      if (!current) {
        revision = 0;
        return null;
      }
      if (current.version !== 1 || !Number.isSafeInteger(current.revision) || current.revision < 1) throw new Error(
        'El guardado no es compatible con esta versión.');
      const workspace = normalizeWorkspace(current.workspace);
      revision = current.revision;
      return workspace;
    } finally {
      db.close();
    }
  }

  async function commit(snapshot) {
    const db = await openDatabase(factory);
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        const request = store.get(KEY);
        let next, failure;
        request.onsuccess = () => {
          try {
            next = nextWorkspaceRecord(request.result, snapshot, revision);
            store.put(next, KEY);
          } catch (error) {
            failure = error;
            transaction.abort();
          }
        };
        transaction.oncomplete = () => {
          revision = next.revision;
          resolve(revision);
        };
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error(
          'No se pudo completar el guardado.'));
        transaction.onerror = () => {};
      });
    } finally {
      db.close();
    }
  }

  function save(workspace) {
    const snapshot = normalizeWorkspace(workspace);
    const attempt = queue.catch(() => {}).then(() => commit(snapshot));
    queue = attempt;
    return attempt;
  }

  // Otros datos del dispositivo junto al espacio (la sesión de la cuenta y el estado de la
  // sincronización), cada uno con su clave. No forman parte del espacio ni de la copia.
  async function readMeta(key) {
    const db = await openDatabase(factory);
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readonly');
        const request = transaction.objectStore(STORE).get(`meta:${key}`);
        transaction.oncomplete = () => resolve(request.result ?? null);
        transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo leer el guardado.'));
        transaction.onerror = () => {};
      });
    } finally {
      db.close();
    }
  }

  async function writeMeta(key, value) {
    const db = await openDatabase(factory);
    try {
      await new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, 'readwrite');
        const store = transaction.objectStore(STORE);
        if (value === null || value === undefined) store.delete(`meta:${key}`);
        else store.put(value, `meta:${key}`);
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar.'));
        transaction.onerror = () => {};
      });
    } finally {
      db.close();
    }
  }

  return {
    load,
    save,
    readMeta,
    writeMeta
  };
}

export function downloadJSON(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], {
    type: 'application/json'
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
