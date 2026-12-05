import {
  readdir,
  readFile,
  access
} from 'node:fs/promises';
import {
  fileURLToPath
} from 'node:url';
import {
  spawnSync
} from 'node:child_process';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
let count = 0;
for (const folder of ['src', 'scripts', 'tests']) {
  for (const name of (await readdir(path.join(root, folder), {
      recursive: true
    })).filter(name => /\.(m?js)$/.test(name))) {
    const file = path.join(root, folder, name);
    const result = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8'
    });
    if (result.status !== 0) throw new Error(result.stderr || 'Invalid JavaScript.');
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
      const resolved = path.resolve(path.dirname(file), match[1]);
      const relative = path.relative(root, resolved);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Import outside the project.');
      await access(resolved);
    }
    count++;
  }
}
const html = await readFile(path.join(root, 'index.html'), 'utf8');
if (!html.includes('lang="es"')) throw new Error('Missing document language.');
if (!html.includes('src="./src/app.js"')) throw new Error('Missing application entry point.');
// Cada hoja de estilos enlazada existe, y ninguna de la carpeta se queda sin enlazar.
const linked = [...html.matchAll(/<link rel="stylesheet" href="\.\/src\/styles\/([\w-]+\.css)"/g)].map(match => match[1]);
const present = (await readdir(path.join(root, 'src/styles'))).filter(name => name.endsWith('.css'));
for (const name of linked) await access(path.join(root, 'src/styles', name));
const orphan = present.filter(name => !linked.includes(name));
if (!linked.length || orphan.length) throw new Error(`Stylesheets not linked from index.html: ${orphan.join(', ') || 'none found'}`);
// La app instalable: el manifiesto enlazado se lee y cada icono que nombra existe.
if (!html.includes('<link rel="manifest" href="./manifest.webmanifest">')) throw new Error('Missing web app manifest link.');
const manifest = JSON.parse(await readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
for (const icon of manifest.icons ?? []) await access(path.join(root, icon.src));
console.log(`${count} archivos JavaScript e importaciones verificados. ${linked.length} hojas de estilo enlazadas. Manifiesto con ${manifest.icons.length} iconos.`);
