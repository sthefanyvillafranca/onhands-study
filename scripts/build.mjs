import {
  cp,
  mkdir,
  readdir,
  readFile,
  writeFile,
  rm
} from 'node:fs/promises';
import {
  fileURLToPath
} from 'node:url';
import path from 'node:path';
import {
  versionOf,
  stampImports,
  stampStyles,
  stampHtml
} from './versioning.mjs';

const root =path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const output = path.join(root, 'dist');
if (path.dirname(output) !== root || path.basename(output) !== 'dist') throw new Error('Invalid build directory.');
await rm(output, {
  recursive: true,
  force: true
});
await mkdir(output, {
  recursive: true
});
for (const item of ['index.html', 'src', 'assets']) await cp(path.join(root, item), path.join(output, item), {
  recursive: true
});
await writeFile(path.join(output, '.nojekyll'), '');

// Lo que se publica lleva la versión en su dirección, para que tras publicar el navegador
// pida los archivos nuevos en lugar de reutilizar los que tenía guardados.
const published = [{
  name: 'index.html',
  content: await readFile(path.join(root, 'index.html'))
}];
for (const folder of ['src', 'assets']) {
  for (const entry of await readdir(path.join(root, folder), {
      recursive: true,
      withFileTypes: true
    })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    published.push({
      name: path.relative(root, file).replaceAll('\\', '/'),
      content: await readFile(file)
    });
  }
}
const version = versionOf(published);
for (const file of published) {
  const text = () => file.content.toString('utf8');
  const stamped = file.name === 'index.html' ? stampHtml(text(), version) :
    file.name.endsWith('.js') ? stampImports(text(), version) :
    file.name.endsWith('.css') ? stampStyles(text(), version) : null;
  if (stamped !== null) await writeFile(path.join(output, file.name), stamped, 'utf8');
}
await writeFile(path.join(output, 'version.json'), `${JSON.stringify({ version })}\n`, 'utf8');

const imports = {};
const files = (await readdir(path.join(root, 'src'), {
  recursive: true
})).filter(file => file.endsWith('.js')).sort();
for (const file of files) {
  const name = path.posix.join('src', file.replaceAll('\\', '/'));
  const source = (await readFile(path.join(root, name), 'utf8')).replace(
    /(from\s+)(['"])(\.[^'"]+)\2/g,
    (_, prefix, quote, relative) =>
    `${prefix}${quote}onhands/${path.posix.normalize(path.posix.join(path.posix.dirname(name), relative))}${quote}`
  );
  imports[`onhands/${name}`] = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
}
// Edición portátil: cada hoja de estilos enlazada se incrusta en el HTML, en el mismo orden,
// y la imagen del banner viaja dentro del propio archivo.
const banner = await readFile(path.join(root, 'assets/atardecer.webp'));
const mark = await readFile(path.join(root, 'assets/mark.svg'));
let html = await readFile(path.join(root, 'index.html'), 'utf8');
const sheets = [...html.matchAll(/<link rel="stylesheet" href="\.\/(src\/styles\/[\w-]+\.css)"\s*\/?>\s*/g)];
if (!sheets.length) throw new Error('index.html no enlaza ninguna hoja de estilos.');
const css = (await Promise.all(sheets.map(sheet => readFile(path.join(root, sheet[1]), 'utf8')))).join('\n').replaceAll(
  'url("../../assets/atardecer.webp")',
  `url("data:image/webp;base64,${banner.toString('base64')}")`
);
if (css.includes('url("../')) throw new Error('Queda una ruta relativa sin incrustar en los estilos.');
sheets.forEach((sheet, index) => {
  html = html.replace(sheet[0], () => index === 0 ? `<style>${css}</style>\n  ` : '');
});
html = html
  .replace('href="./assets/mark.svg"', `href="data:image/svg+xml;base64,${mark.toString('base64')}"`)
  .replace('<script type="module" src="./src/app.js"></script>', () =>
    `<script type="importmap">${JSON.stringify({ imports })}</script><script type="module">import 'onhands/src/app.js';</script>`
    );
await writeFile(path.join(output, 'Onhands.html'), html, 'utf8');
await writeFile(path.join(root, 'Onhands.html'), html, 'utf8');
console.log(`Web preparada en dist/ (versión ${version}). Edición portátil: Onhands.html.`);
