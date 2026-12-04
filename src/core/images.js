// Imágenes guardadas dentro del espacio, como texto data:image/…;base64.
const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export function imageBytes(data) {
  const match = typeof data === 'string' ? DATA_IMAGE.exec(data) : null;
  if (!match || match[2].length % 4 !== 0) return null;
  const padding = match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0;
  return match[2].length * 3 / 4 - padding;
}

// Comprueba el formato antes de mirar el contenido, para no recorrer textos enormes.
export function validImageData(data, maxBytes) {
  if (typeof data !== 'string' || data.length > Math.ceil(maxBytes / 3) * 4 + 40) return false;
  const bytes = imageBytes(data);
  return bytes !== null && bytes > 0 && bytes <= maxBytes;
}
