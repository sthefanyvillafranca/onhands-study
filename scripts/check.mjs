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
console.log(`${count} archivos JavaScript e importaciones verificados.`);
