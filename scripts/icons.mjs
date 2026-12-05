// Dibuja los iconos de la app a partir de assets/icon.svg con un Chrome o Edge sin ventana.
// Solo hace falta al cambiar el dibujo; los PNG resultantes se guardan con el proyecto.
//   node scripts/icons.mjs
import {
  readFile,
  writeFile,
  mkdtemp,
  rm,
  access
} from 'node:fs/promises';
import {
  fileURLToPath,
  pathToFileURL
} from 'node:url';
import {
  spawnSync
} from 'node:child_process';
import {
  tmpdir
} from 'node:os';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const browsers = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean);
let browser = null;
for (const candidate of browsers) {
  try {
    await access(candidate);
    browser = candidate;
    break;
  } catch {}
}
if (!browser) throw new Error('No encuentro Chrome ni Edge. Indica su ruta en la variable CHROME.');

const svg = await readFile(path.join(root, 'assets/icon.svg'), 'utf8');
// «any»: esquinas redondeadas y fondo transparente. «maskable»: el cuadro entero, porque el
// sistema recorta la forma (el dibujo ya cabe en su zona segura, un círculo del 80 %).
const icons = [{
  file: 'icon-192.png',
  size: 192,
  round: true
}, {
  file: 'icon-512.png',
  size: 512,
  round: true
}, {
  file: 'icon-maskable-512.png',
  size: 512,
  round: false
}, {
  file: 'apple-touch-icon.png',
  size: 180,
  round: false
}];
const folder = await mkdtemp(path.join(tmpdir(), 'onhands-icons-'));
try {
  for (const icon of icons) {
    const page = path.join(folder, `${icon.file}.html`);
    await writeFile(page, `<!doctype html><html><body style="margin:0;background:transparent">
      <div style="width:${icon.size}px;height:${icon.size}px;overflow:hidden;border-radius:${icon.round ? '22%' : '0'}">
        ${svg.replace('<svg ', `<svg width="${icon.size}" height="${icon.size}" `)}
      </div></body></html>`);
    const target = path.join(root, 'assets', icon.file);
    const result = spawnSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
      '--default-background-color=00000000', `--window-size=${icon.size},${icon.size}`, `--screenshot=${target}`,
      pathToFileURL(page).href
    ], {
      encoding: 'utf8'
    });
    if (result.status !== 0) throw new Error(result.stderr || `No se pudo dibujar ${icon.file}.`);
    console.log(`assets/${icon.file}`);
  }
} finally {
  await rm(folder, {
    recursive: true,
    force: true
  });
}
