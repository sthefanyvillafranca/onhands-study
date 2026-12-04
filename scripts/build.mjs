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

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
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
const banner = await readFile(path.join(root, 'assets/atardecer.webp'));
const css = (await readFile(path.join(root, 'src/styles.css'), 'utf8')).replaceAll(
  'url("../assets/atardecer.webp")',
  `url("data:image/webp;base64,${banner.toString('base64')}")`
);
const mark = await readFile(path.join(root, 'assets/mark.svg'));
let html = await readFile(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="\.\/src\/styles\.css"\s*\/?>/, () => `<style>${css}</style>`)
  .replace('href="./assets/mark.svg"', `href="data:image/svg+xml;base64,${mark.toString('base64')}"`)
  .replace('<script type="module" src="./src/app.js"></script>', () =>
    `<script type="importmap">${JSON.stringify({ imports })}</script><script type="module">import 'onhands/src/app.js';</script>`
    );
await writeFile(path.join(output, 'Onhands.html'), html, 'utf8');
await writeFile(path.join(root, 'Onhands.html'), html, 'utf8');
console.log('Web preparada en dist/. Edición portátil: Onhands.html.');
