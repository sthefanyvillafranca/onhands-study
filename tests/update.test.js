import test from 'node:test';
import assert from 'node:assert/strict';
import {
  versionOf,
  stampImports,
  stampStyles,
  stampHtml
} from '../scripts/versioning.mjs';
import {
  latestVersion,
  createUpdateWatcher
} from '../src/core/update.js';

test('La versión depende del contenido y no del orden de los archivos', () => {
  const a = {
      name: 'src/a.js',
      content: 'uno'
    },
    b = {
      name: 'src/b.js',
      content: 'dos'
    };
  assert.equal(versionOf([a, b]), versionOf([b, a]));
  assert.match(versionOf([a, b]), /^[0-9a-f]{10}$/);
  assert.notEqual(versionOf([a, b]), versionOf([a, {
    ...b,
    content: 'tres'
  }]));
  assert.notEqual(versionOf([a, b]), versionOf([a, {
    ...b,
    name: 'src/c.js'
  }]));
});

test('Las importaciones relativas llevan la versión; las externas no se tocan', () => {
  // La palabra clave se inserta aparte para que el comprobador del proyecto no tome estas
  // cadenas de ejemplo por importaciones reales.
  const FROM = 'from';
  const source = [
    `import { a } ${FROM} './a.js';`,
    `import {\n  b\n} ${FROM} "../core/b.js";`,
    'const sdk = await import(`${SDK}/vision_bundle.mjs`);',
    `import test ${FROM} 'node:test';`,
    "const texto = 'viene from lejos';"
  ].join('\n');
  const stamped = stampImports(source, 'abc123');
  assert.ok(stamped.includes(`${FROM} './a.js?v=abc123'`));
  assert.ok(stamped.includes(`${FROM} "../core/b.js?v=abc123"`));
  assert.ok(stamped.includes('import(`${SDK}/vision_bundle.mjs`)'));
  assert.ok(stamped.includes("from 'node:test'"));
  assert.ok(stamped.includes("'viene from lejos'"));
  assert.equal(stampImports(stamped, 'zzz'), stamped);
});

test('Las imágenes de los estilos llevan la versión; las incrustadas no', () => {
  const css = '.a{background:url("../../assets/atardecer.webp") center}.b{background:url("data:image/svg+xml,%3Csvg%3E")}';
  const stamped = stampStyles(css, 'abc123');
  assert.ok(stamped.includes('url("../../assets/atardecer.webp?v=abc123")'));
  assert.ok(stamped.includes('url("data:image/svg+xml,%3Csvg%3E")'));
});

test('La página publicada enlaza todo con la versión y la declara', () => {
  const html = [
    '<title>Onhands</title>',
    '<link rel="icon" href="./assets/mark.svg" type="image/svg+xml">',
    '<link rel="stylesheet" href="./src/styles/tokens.css">',
    '<link rel="stylesheet" href="./src/styles/base.css">',
    '<script type="module" src="./src/app.js"></script>'
  ].join('\n');
  const stamped = stampHtml(html, 'abc123');
  assert.ok(stamped.includes('href="./src/styles/tokens.css?v=abc123"'));
  assert.ok(stamped.includes('href="./src/styles/base.css?v=abc123"'));
  assert.ok(stamped.includes('src="./src/app.js?v=abc123"'));
  assert.ok(stamped.includes('<meta name="onhands-version" content="abc123">'));
  assert.throws(() => stampHtml('<title>Sin entrada</title>', 'abc123'));
});

test('La última versión se pide sin usar la copia guardada y tolera fallos', async () => {
  let request;
  const ok = async (url, options) => {
    request = {
      url,
      options
    };
    return {
      ok: true,
      json: async () => ({
        version: 'nueva'
      })
    };
  };
  assert.equal(await latestVersion(ok, 42), 'nueva');
  assert.equal(request.url, './version.json?t=42');
  assert.equal(request.options.cache, 'no-store');
  assert.equal(await latestVersion(async () => ({
    ok: false
  })), null);
  assert.equal(await latestVersion(async () => {
    throw new Error('sin red');
  }), null);
  assert.equal(await latestVersion(async () => ({
    ok: true,
    json: async () => ({})
  })), null);
});

test('El aviso de versión nueva salta una sola vez y respeta la espera entre comprobaciones', async () => {
  let clock = 0,
    latest = 'v1',
    calls = 0;
  const seen = [];
  const watcher = createUpdateWatcher({
    current: 'v1',
    fetchLatest: async () => {
      calls++;
      return latest;
    },
    onUpdate: version => seen.push(version),
    minInterval: 1000,
    now: () => clock
  });
  assert.equal(await watcher.check(), false);
  latest = 'v2';
  assert.equal(await watcher.check(), false);
  assert.equal(calls, 1);
  clock = 1000;
  assert.equal(await watcher.check(), true);
  clock = 5000;
  assert.equal(await watcher.check(), false);
  assert.deepEqual(seen, ['v2']);
  assert.equal(calls, 2);
});

test('Un fallo al comprobar no impide volver a intentarlo', async () => {
  let clock = 0,
    fail = true;
  const seen = [];
  const watcher = createUpdateWatcher({
    current: 'v1',
    fetchLatest: async () => {
      if (fail) throw new Error('sin red');
      return 'v2';
    },
    onUpdate: version => seen.push(version),
    minInterval: 10,
    now: () => clock
  });
  await assert.rejects(watcher.check());
  fail = false;
  clock = 10;
  assert.equal(await watcher.check(), true);
  assert.deepEqual(seen, ['v2']);
});
