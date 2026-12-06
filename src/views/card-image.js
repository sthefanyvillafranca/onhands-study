import {
  MAX_CARD_IMAGE_BYTES
} from '../data/content.js';

const ACCEPTED = /^image\/(png|jpeg|webp|gif|bmp)$/;
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
// Se prueba de mayor a menor hasta que la imagen cabe en el límite de una tarjeta.
const STEPS = [
  [1400, .86],
  [1200, .82],
  [1000, .78],
  [800, .74],
  [640, .7]
];

const toBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
const toDataURL = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
  reader.readAsDataURL(blob);
});

// Reduce y comprime una imagen (elegida o pegada) para guardarla dentro de la tarjeta.
export async function readCardImage(file) {
  return (await readImage(file, MAX_CARD_IMAGE_BYTES)).image;
}

// Igual, para el moodboard de una mesa: con su propio límite y devolviendo además el tamaño, para
// darle el hueco que le va (ancha, alta…).
export function readMoodImage(file, maxBytes) {
  return readImage(file, maxBytes);
}

async function readImage(file, maxBytes) {
  if (!file || !ACCEPTED.test(file.type)) throw new Error('Elige una imagen PNG, JPG, WebP o GIF.');
  if (file.size > MAX_SOURCE_BYTES) throw new Error('La imagen pesa demasiado. Prueba con una de menos de 20 MB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('No se pudo abrir la imagen. Prueba con otra.');
  }
  try {
    for (const [side, quality] of STEPS) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      // Fondo blanco: una captura con transparencia se lee igual sobre cualquier ambiente.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let blob = await toBlob(canvas, 'image/webp', quality);
      // Algunos navegadores no saben guardar WebP y devuelven PNG: entonces se usa JPEG.
      if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
      if (blob && blob.size <= maxBytes) return {
        image: await toDataURL(blob),
        width: canvas.width,
        height: canvas.height
      };
    }
  } finally {
    bitmap.close?.();
  }
  throw new Error('La imagen sigue siendo demasiado grande incluso reducida. Recórtala y vuelve a intentarlo.');
}
