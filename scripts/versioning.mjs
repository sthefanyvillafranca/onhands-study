// Cada compilación recibe una versión calculada a partir de su contenido. Los archivos publicados
// la llevan en su dirección (?v=…), así el navegador nunca mezcla archivos de versiones distintas
// ni sigue usando una copia guardada tras publicar.
import {
  createHash
} from 'node:crypto';

export function versionOf(files) {
  const hash = createHash('sha256');
  for (const file of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    hash.update(file.name);
    hash.update('\0');
    hash.update(file.content);
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 10);
}

// Añade la versión al destino de cada importación relativa (./otro.js pasa a ./otro.js?v=VERSION).
export function stampImports(source, version) {
  return source.replace(/(from\s+)(['"])(\.{1,2}\/[^'"?]+)\2/g, (_, prefix, quote, target) =>
    `${prefix}${quote}${target}?v=${version}${quote}`);
}

// url("../../assets/imagen.webp")  →  url("../../assets/imagen.webp?v=VERSION")
export function stampStyles(css, version) {
  return css.replace(/url\("((?:\.\.\/)+assets\/[^"?]+)"\)/g, (_, target) => `url("${target}?v=${version}")`);
}

export function stampHtml(html, version) {
  const stamped = html
    .replace(/(href="\.\/src\/styles\/[\w-]+\.css)"/g, `$1?v=${version}"`)
    .replace('src="./src/app.js"', `src="./src/app.js?v=${version}"`)
    .replace('href="./assets/mark.svg"', `href="./assets/mark.svg?v=${version}"`);
  if (!stamped.includes(`app.js?v=${version}`)) throw new Error('No se pudo versionar la entrada de la aplicación.');
  return stamped.replace('</title>', `</title>\n  <meta name="onhands-version" content="${version}">`);
}
