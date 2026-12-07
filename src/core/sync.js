// Sincronizar el espacio de este dispositivo con el de la cuenta.
//
// La nube guarda un documento por persona con su revisión. Este dispositivo recuerda la «base»: el
// documento que compartió la última vez y su revisión. Al sincronizar:
//   1. Si la nube cambió desde la base, se baja y se combina con lo local (merge.js).
//   2. Si el resultado difiere de lo que hay en la nube, se suben las imágenes nuevas y el
//      documento, pero solo si la nube sigue en la revisión que se leyó; si otro dispositivo se
//      adelantó, se vuelve a empezar.
// Mientras tanto se puede seguir estudiando: si lo local cambia durante una vuelta, se repite.
import {
  mergeWorkspaces,
  same
} from './merge.js';
import {
  createHasher,
  blobHashes,
  detokenize
} from './blobs.js';
import {
  CloudAuthError,
  CloudConflictError,
  CloudOfflineError
} from './cloud.js';

const ATTEMPTS = 4;
// Las imágenes que ya no usa nadie se borran de la nube como mucho una vez al día, y solo si
// llevan allí más de un día.
const DAY_MS = 86400000;

export function createSync({
  cloud,
  readMeta,
  writeMeta,
  // El espacio actual y un número que cambia con cada cambio local.
  getLocal,
  getVersion,
  // Guarda en el dispositivo el espacio combinado y lo muestra. Devuelve si pudo.
  apply,
  normalize,
  fallback,
  onStatus = () => {},
  now = () => Date.now(),
  tokenize = createHasher()
}) {
  let running = null,
    again = false,
    timer = null,
    status = {
      phase: 'off'
    };

  const report = next => {
    status = next;
    onStatus(next);
  };

  async function meta(user) {
    const saved = await readMeta('sync');
    return saved?.user === user.id ? saved : {
      user: user.id,
      base: null,
      revision: 0,
      cleaned: 0
    };
  }

  async function cleanBlobs(state, doc) {
    if (now() - (state.cleaned ?? 0) < DAY_MS) return state;
    const used = blobHashes(doc);
    const stored = await cloud.blobHashes();
    const unused = [...stored].filter(([hash, created]) => !used.has(hash) && now() - created > DAY_MS).map(([hash]) =>
      hash);
    if (unused.length) await cloud.deleteBlobs(unused, now() - DAY_MS);
    return {
      ...state,
      cleaned: now()
    };
  }

  async function round(user) {
    let state = await meta(user);
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const version = getVersion();
      const local = getLocal();
      const {
        doc: localDoc,
        blobs
      } = await tokenize(local);
      const revision = await cloud.revision();
      let doc = localDoc,
        expected = state.revision;
      if (revision !== state.revision) {
        const remote = await cloud.pull();
        if (remote) {
          const merged = mergeWorkspaces(state.base, localDoc, remote.doc, {
            fallback
          });
          const missing = [...blobHashes(merged)].filter(hash => !blobs.has(hash));
          const fetched = missing.length ? await cloud.getBlobs(missing) : new Map();
          const full = normalize(detokenize(merged, hash => blobs.get(hash) ?? fetched.get(hash)));
          if (!same(full, local)) {
            // Si mientras tanto estudiaste algo, se combina otra vez con eso.
            if (getVersion() !== version) continue;
            if (!await apply(full)) throw new Error('No se pudo guardar en este dispositivo lo sincronizado.');
          }
          doc = (await tokenize(full)).doc;
          expected = remote.revision;
          if (same(doc, remote.doc)) {
            state = {
              ...state,
              base: remote.doc,
              revision: remote.revision
            };
            await writeMeta('sync', state);
            return state;
          }
        } else expected = 0;
      } else if (state.base && same(localDoc, state.base)) return state;
      const needed = blobHashes(doc);
      if (needed.size) {
        const stored = await cloud.blobHashes();
        const upload = new Map([...needed].filter(hash => !stored.has(hash)).map(hash => [hash, blobs.get(hash) ??
          null
        ]).filter(([, text]) => text));
        if (upload.size) await cloud.putBlobs(upload);
      }
      try {
        const next = await cloud.push(doc, expected);
        state = {
          ...state,
          base: doc,
          revision: next
        };
        await writeMeta('sync', state);
      } catch (error) {
        if (error instanceof CloudConflictError) {
          // Se vuelve a leer la nube en la siguiente vuelta.
          state = {
            ...state,
            revision: -1
          };
          continue;
        }
        throw error;
      }
      try {
        state = await cleanBlobs(state, doc);
        await writeMeta('sync', state);
      } catch {}
      return state;
    }
    throw new Error('Otro dispositivo está guardando a la vez. Se volverá a intentar.');
  }

  async function run() {
    const user = await cloud.user();
    if (!user) {
      report({
        phase: 'off'
      });
      return status;
    }
    report({
      phase: 'syncing',
      user,
      at: status.at
    });
    try {
      do {
        again = false;
        await round(user);
      } while (again);
      report({
        phase: 'synced',
        user,
        at: now()
      });
    } catch (error) {
      if (error instanceof CloudAuthError) report({
        phase: 'signed-out',
        message: error.message
      });
      else if (error instanceof CloudOfflineError) report({
        phase: 'offline',
        user,
        at: status.at,
        message: error.message
      });
      else report({
        phase: 'error',
        user,
        at: status.at,
        message: error.message || 'No se pudo sincronizar.'
      });
    }
    return status;
  }

  // Una sincronización a la vez; si se pide otra mientras dura, se hace una vuelta más al final.
  function sync() {
    clearTimeout(timer);
    timer = null;
    if (running) {
      again = true;
      return running;
    }
    running = run().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    sync,
    // Tras cada cambio local se espera un poco, para subir varios cambios seguidos de una vez.
    schedule(delay = 4000) {
      if (status.phase === 'off' || status.phase === 'signed-out') return;
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), delay);
    },
    // Lo que falta por subir, ya (al ocultar la app).
    flush() {
      if (timer) return sync();
      return running ?? Promise.resolve(status);
    },
    status: () => status,
    // Al salir de la cuenta se olvida la base: si se vuelve a entrar, se combina como la primera vez.
    async forget() {
      clearTimeout(timer);
      timer = null;
      await running?.catch(() => {});
      await writeMeta('sync', null);
      report({
        phase: 'off'
      });
    }
  };
}
