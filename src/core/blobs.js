// Las imágenes viajan aparte. Antes de subir el espacio, cada imagen (un texto «data:…» largo) se
// cambia por {$blob: huella}, con la huella SHA-256 de su contenido; así cada imagen se sube una
// sola vez y el documento del espacio pesa poco. Al bajarlo se hace el camino inverso. Funciona
// sobre cualquier parte del espacio, sin necesidad de saber dónde guarda cada vista sus imágenes.

// Un texto así de largo que empieza por «data:» es una imagen; uno corto se deja en el documento.
export const BLOB_MIN_LENGTH = 1024;

const isBlobText = value => typeof value === 'string' && value.length >= BLOB_MIN_LENGTH && value.startsWith('data:');
const isToken = value => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length ===
  1 && typeof value.$blob === 'string';

export async function sha256(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function collect(value, found) {
  if (isBlobText(value)) found.add(value);
  else if (Array.isArray(value)) value.forEach(item => collect(item, found));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => collect(item, found));
}

function replace(value, swap) {
  if (Array.isArray(value)) return value.map(item => replace(item, swap));
  if (value && typeof value === 'object') {
    if (isToken(value)) return swap(value);
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replace(item, swap)]));
  }
  return swap(value);
}

// Recuerda las huellas ya calculadas, para no volver a leer cada imagen en cada sincronización.
export function createHasher(hash = sha256) {
  let known = new Map();
  return async function tokenize(value) {
    const texts = new Set();
    collect(value, texts);
    const next = new Map();
    for (const text of texts) next.set(text, known.get(text) ?? await hash(text));
    known = next;
    const blobs = new Map([...next].map(([text, digest]) => [digest, text]));
    return {
      doc: replace(value, item => isBlobText(item) ? {
        $blob: next.get(item)
      } : item),
      blobs
    };
  };
}

// Las huellas que nombra un documento.
export function blobHashes(doc) {
  const hashes = new Set();
  replace(doc, item => {
    if (isToken(item)) hashes.add(item.$blob);
    return item;
  });
  return hashes;
}

// Devuelve el documento con sus imágenes. `lookup(huella)` da el texto de cada una.
export function detokenize(doc, lookup) {
  return replace(doc, item => {
    if (!isToken(item)) return item;
    const text = lookup(item.$blob);
    if (typeof text !== 'string') throw new Error('Falta una imagen del espacio sincronizado.');
    return text;
  });
}
