import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeWorkspaces,
  mergeById
} from '../src/core/merge.js';
import {
  createHasher,
  blobHashes,
  detokenize
} from '../src/core/blobs.js';
import {
  createSync
} from '../src/core/sync.js';
import {
  createCloud,
  CloudConflictError,
  CloudAuthError,
  linkToken,
  redirectSession
} from '../src/core/cloud.js';
import {
  createWorkspace,
  normalizeWorkspace
} from '../src/core/workspace.js';
import {
  schedule
} from '../src/core/study.js';
import {
  recordAnswer
} from '../src/core/stats.js';
import {
  reviewOf,
  logReview
} from '../src/core/reviews.js';

const clone = value => structuredClone(value);
const card = (id, question = `¿${id}?`) => ({
  id,
  topic: 'Pruebas',
  question,
  answer: `Respuesta de ${id}`
});
// Una imagen válida y lo bastante larga como para viajar aparte.
const image = fill => `data:image/png;base64,${fill.repeat(2000)}`;

// Responder una tarjeta como lo hace el repaso: calendario, historial y registro.
function answer(workspace, id, day, grade = 'known') {
  const entry = workspace.progress[id];
  workspace.reviews = logReview(workspace.reviews, reviewOf(id, entry, grade === 'known', day));
  workspace.history = recordAnswer(workspace.history, day, grade, !entry);
  workspace.progress[id] = schedule(entry, grade, day);
}

test('Lo que cambia en un solo lado se toma de ese lado, y lo borrado sin tocar se borra', () => {
  const base = [card('a'), card('b'), card('c')];
  const local = [card('a', '¿a cambiada?'), card('b')];
  const remote = [card('a'), card('b'), card('c'), card('d')];
  assert.deepEqual(mergeById(base, local, remote).map(item => [item.id, item.question]), [
    ['a', '¿a cambiada?'],
    ['b', '¿b?'],
    ['d', '¿d?']
  ]);
});

test('Lo borrado en un lado pero cambiado en el otro se conserva con el cambio', () => {
  const base = [card('a')];
  assert.deepEqual(mergeById(base, [], [card('a', '¿nueva?')]), [card('a', '¿nueva?')]);
  assert.deepEqual(mergeById(base, [card('a', '¿mía?')], []), [card('a', '¿mía?')]);
});

test('Repasar en los dos dispositivos suma el historial y conserva el repaso más reciente', () => {
  const base = createWorkspace();
  base.cards = [card('a'), card('b')];
  answer(base, 'a', '2026-12-01');
  const phone = clone(base),
    laptop = clone(base);
  answer(phone, 'a', '2026-12-02');
  answer(phone, 'b', '2026-12-02');
  answer(laptop, 'b', '2026-12-02', 'review');
  answer(laptop, 'a', '2026-12-04');
  const merged = normalizeWorkspace(mergeWorkspaces(base, phone, laptop));
  assert.deepEqual(merged.history['2026-12-02'], {
    answers: 3,
    known: 2,
    fresh: 2
  });
  assert.equal(merged.progress.a.last, '2026-12-04');
  assert.equal(merged.reviews.length, 1 + 2 + 2);
  assert.deepEqual(merged.reviews.map(row => row.day), ['2026-12-01', '2026-12-02', '2026-12-02', '2026-12-02',
    '2026-12-04'
  ]);
});

test('Borrar una tarjeta en un lado se lleva su calendario y su registro en el otro', () => {
  const base = createWorkspace();
  base.cards = [card('a'), card('b')];
  answer(base, 'a', '2026-12-01');
  const phone = clone(base),
    laptop = clone(base);
  phone.cards = [card('b')];
  delete phone.progress.a;
  phone.reviews = [];
  answer(laptop, 'b', '2026-12-03');
  const merged = normalizeWorkspace(mergeWorkspaces(base, phone, laptop));
  assert.deepEqual(merged.cards.map(item => item.id), ['b']);
  assert.deepEqual(Object.keys(merged.progress), ['b']);
  assert.ok(merged.reviews.every(row => row.card === 'b'));
});

test('La primera vez, las tarjetas de ejemplo que el otro lado ya borró no vuelven', () => {
  const fresh = createWorkspace();
  const mine = createWorkspace();
  mine.cards = [card('propia')];
  answer(mine, 'propia', '2026-12-01');
  const merged = mergeWorkspaces(null, fresh, mine, {
    fallback: createWorkspace()
  });
  assert.deepEqual(merged.cards.map(item => item.id), ['propia']);
  assert.equal(merged.history['2026-12-01'].answers, 1);
});

test('La primera vez, el mismo historial en los dos lados no se cuenta dos veces', () => {
  const restored = createWorkspace();
  answer(restored, restored.cards[0].id, '2026-12-01');
  const merged = mergeWorkspaces(null, clone(restored), clone(restored), {
    fallback: createWorkspace()
  });
  assert.equal(merged.history['2026-12-01'].answers, 1);
  assert.equal(merged.reviews.length, 1);
});

test('Las preferencias cambiadas en un lado llegan al otro; el tema que se estudia es de cada uno', () => {
  const base = createWorkspace();
  const phone = clone(base),
    laptop = clone(base);
  laptop.preferences.newPerDay = 20;
  phone.preferences.atmosphere = 'night';
  phone.study.topic = phone.cards[0].topic;
  const merged = mergeWorkspaces(base, phone, laptop);
  assert.equal(merged.preferences.newPerDay, 20);
  assert.equal(merged.preferences.atmosphere, 'night');
  assert.equal(merged.study.topic, phone.cards[0].topic);
});

test('Las imágenes se cambian por su huella y vuelven igual', async () => {
  const workspace = createWorkspace();
  workspace.cards[0].image = image('AAAA');
  workspace.cards[1].image = image('AAAA');
  workspace.cards[2].image = image('BBBB');
  const tokenize = createHasher();
  const {
    doc,
    blobs
  } = await tokenize(workspace);
  assert.equal(blobs.size, 2);
  assert.equal(blobHashes(doc).size, 2);
  assert.deepEqual(doc.cards[0].image, doc.cards[1].image);
  assert.ok(JSON.stringify(doc).length < 5000);
  assert.deepEqual(detokenize(doc, hash => blobs.get(hash)), workspace);
  assert.throws(() => detokenize(doc, () => undefined), /Falta una imagen/);
});

test('Las huellas ya calculadas no se vuelven a calcular', async () => {
  let calls = 0;
  const tokenize = createHasher(async text => {
    calls++;
    return String(text.length).padStart(64, '0');
  });
  const workspace = createWorkspace();
  workspace.cards[0].image = image('AAAA');
  await tokenize(workspace);
  await tokenize(workspace);
  assert.equal(calls, 1);
});

// Una nube en memoria con las mismas reglas que la de verdad: revisión que solo avanza si nadie se
// adelantó, e imágenes por huella.
function fakeCloud() {
  const server = {
    row: null,
    blobs: new Map(),
    pushes: 0
  };
  const user = {
    id: 'u1',
    email: 'yo@example.com'
  };
  return {
    server,
    cloud: {
      user: async () => user,
      revision: async () => server.row?.revision ?? 0,
      pull: async () => server.row ? clone({
        revision: server.row.revision,
        doc: server.row.data
      }) : null,
      async push(doc, expected) {
        if ((server.row?.revision ?? 0) !== expected) throw new CloudConflictError();
        for (const hash of blobHashes(doc)) assert.ok(server.blobs.has(hash), 'la imagen se sube antes que el documento');
        server.pushes++;
        server.row = {
          revision: expected + 1,
          data: clone(doc)
        };
        return expected + 1;
      },
      blobHashes: async () => new Map([...server.blobs.keys()].map(hash => [hash, 0])),
      getBlobs: async hashes => new Map([...hashes].map(hash => [hash, server.blobs.get(hash)])),
      async putBlobs(blobs) {
        for (const [hash, text] of blobs) server.blobs.set(hash, text);
      },
      async deleteBlobs(hashes) {
        for (const hash of hashes) server.blobs.delete(hash);
      }
    }
  };
}

function device(cloud, workspace = createWorkspace(), clock = () => 10 * 86400000) {
  const meta = new Map();
  const local = {
    state: normalizeWorkspace(workspace),
    version: 0,
    statuses: []
  };
  local.sync = createSync({
    cloud,
    readMeta: async key => clone(meta.get(key) ?? null),
    writeMeta: async (key, value) => {
      meta.set(key, clone(value));
    },
    getLocal: () => local.state,
    getVersion: () => local.version,
    apply: async next => {
      local.state = next;
      return true;
    },
    normalize: normalizeWorkspace,
    fallback: createWorkspace(),
    onStatus: status => local.statuses.push(status.phase),
    now: clock
  });
  local.edit = change => {
    const next = clone(local.state);
    change(next);
    local.state = normalizeWorkspace(next);
    local.version++;
  };
  return local;
}

test('Dos dispositivos acaban con el mismo espacio', async () => {
  const {
    cloud,
    server
  } = fakeCloud();
  const laptop = device(cloud);
  laptop.edit(workspace => {
    workspace.cards = [card('a'), {
      ...card('b'),
      image: image('CCCC')
    }];
    workspace.progress = {};
    answer(workspace, 'a', '2026-12-01');
  });
  assert.equal((await laptop.sync.sync()).phase, 'synced');
  assert.equal(server.row.revision, 1);
  assert.equal(server.blobs.size, 1);

  // El móvil recién instalado, con las tarjetas de ejemplo.
  const phone = device(cloud);
  await phone.sync.sync();
  assert.deepEqual(phone.state, laptop.state);
  assert.equal(server.pushes, 1, 'si no hay nada nuevo no se sube');

  phone.edit(workspace => answer(workspace, 'b', '2026-12-02'));
  laptop.edit(workspace => workspace.cards.push(card('c')));
  await phone.sync.sync();
  await laptop.sync.sync();
  await phone.sync.sync();
  assert.deepEqual(phone.state.cards.map(item => item.id), ['a', 'b', 'c']);
  assert.equal(phone.state.cards[1].image, image('CCCC'));
  assert.deepEqual(phone.state.progress, laptop.state.progress);
  assert.deepEqual(phone.state.history, laptop.state.history);
  assert.equal(server.row.revision, 3);
});

test('Si otro dispositivo guarda a la vez, se combina y se vuelve a intentar', async () => {
  const {
    cloud,
    server
  } = fakeCloud();
  const laptop = device(cloud);
  await laptop.sync.sync();
  const phone = device(cloud);
  await phone.sync.sync();
  phone.edit(workspace => workspace.cards.push(card('del-movil')));
  laptop.edit(workspace => workspace.cards.push(card('del-portatil')));
  // El móvil sube justo entre la lectura y la escritura del portátil.
  const push = cloud.push;
  let interrupted = false;
  cloud.push = async (doc, expected) => {
    if (!interrupted) {
      interrupted = true;
      await phone.sync.sync();
    }
    return push(doc, expected);
  };
  assert.equal((await laptop.sync.sync()).phase, 'synced');
  cloud.push = push;
  await phone.sync.sync();
  const ids = state => state.cards.map(item => item.id).filter(id => id.startsWith('del-')).sort();
  assert.deepEqual(ids(laptop.state), ['del-movil', 'del-portatil']);
  assert.deepEqual(ids(phone.state), ['del-movil', 'del-portatil']);
  assert.equal(server.row.revision, 4);
});

test('Lo que estudias mientras se sincroniza no se pierde', async () => {
  const {
    cloud
  } = fakeCloud();
  const laptop = device(cloud);
  laptop.edit(workspace => workspace.cards.push(card('nueva')));
  await laptop.sync.sync();
  const phone = device(cloud);
  const pull = cloud.pull;
  let once = false;
  cloud.pull = async () => {
    const result = await pull();
    if (!once) {
      once = true;
      phone.edit(workspace => answer(workspace, workspace.cards[0].id, '2026-12-05'));
    }
    return result;
  };
  await phone.sync.sync();
  cloud.pull = pull;
  assert.ok(phone.state.cards.some(item => item.id === 'nueva'));
  assert.equal(phone.state.history['2026-12-05']?.answers, 1);
});

test('Las imágenes que ya no se usan se borran de la nube pasado un día', async () => {
  const {
    cloud,
    server
  } = fakeCloud();
  let time = 10 * 86400000;
  const laptop = device(cloud, createWorkspace(), () => time);
  laptop.edit(workspace => {
    workspace.cards[0].image = image('DDDD');
  });
  await laptop.sync.sync();
  assert.equal(server.blobs.size, 1);
  laptop.edit(workspace => {
    delete workspace.cards[0].image;
  });
  time += 2 * 86400000;
  await laptop.sync.sync();
  assert.equal(server.blobs.size, 0);
});

test('Sin cuenta no se sincroniza nada', async () => {
  const {
    cloud,
    server
  } = fakeCloud();
  cloud.user = async () => null;
  const laptop = device(cloud);
  assert.equal((await laptop.sync.sync()).phase, 'off');
  assert.equal(server.row, null);
});

// El cliente de la nube, con un fetch de mentira que responde como Supabase.
function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({
      url,
      ...options,
      body: options.body && JSON.parse(options.body)
    });
    const path = url.replace('https://nube.test', '');
    const route = routes.find(([pattern]) => path.startsWith(pattern));
    if (!route) throw new TypeError('sin red');
    const [status, body] = route[1](calls.at(-1));
    return {
      status,
      ok: status >= 200 && status < 300,
      text: async () => body === undefined ? '' : JSON.stringify(body)
    };
  };
  return {
    fetch,
    calls
  };
}

const sessionBody = (access, refresh, expiresIn = 3600) => ({
  access_token: access,
  refresh_token: refresh,
  expires_in: expiresIn,
  user: {
    id: 'u1',
    email: 'yo@example.com'
  }
});

test('Entrar con el código guarda la sesión y la renueva al caducar', async () => {
  let time = 1000000,
    saved = null;
  const {
    fetch,
    calls
  } = fakeFetch([
    ['/auth/v1/otp', () => [200, {}]],
    ['/auth/v1/verify', call => call.body.token === '123456' ? [200, sessionBody('t1', 'r1')] : [403, {
      error_code: 'otp_expired'
    }]],
    ['/auth/v1/token', call => [200, sessionBody('t2', `${call.body.refresh_token}+`)]],
    ['/rest/v1/workspaces?select=revision', () => [200, [{
      revision: 7
    }]]]
  ]);
  const cloud = createCloud({
    url: 'https://nube.test',
    key: 'clave',
    fetch,
    now: () => time,
    saveSession: async value => {
      saved = value;
    }
  });
  await assert.rejects(cloud.sendCode('no es correo'), /correo válido/);
  assert.equal(await cloud.sendCode('  Yo@Example.com '), 'yo@example.com');
  await assert.rejects(cloud.verifyCode('yo@example.com', '000000'), /caducado/);
  assert.equal((await cloud.verifyCode('yo@example.com', '123 456')).id, 'u1');
  assert.equal(saved.access, 't1');
  assert.equal(await cloud.revision(), 7);
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer t1');
  assert.equal(calls.at(-1).headers.apikey, 'clave');
  time += 3600 * 1000;
  await cloud.revision();
  assert.equal(saved.refresh, 'r1+');
  assert.equal(calls.at(-1).headers.Authorization, 'Bearer t2');
});

test('Una sesión rechazada pide volver a entrar', async () => {
  const {
    fetch
  } = fakeFetch([
    ['/auth/v1/token', () => [400, {
      error_code: 'refresh_token_not_found'
    }]]
  ]);
  let saved = {
    access: 't',
    refresh: 'r',
    expires: 0,
    user: {
      id: 'u1'
    }
  };
  const cloud = createCloud({
    url: 'https://nube.test',
    key: 'clave',
    fetch,
    loadSession: async () => saved,
    saveSession: async value => {
      saved = value;
    }
  });
  await assert.rejects(cloud.revision(), CloudAuthError);
  assert.equal(saved, null);
});

test('Guardar en la nube avisa si otro dispositivo se adelantó', async () => {
  const {
    fetch,
    calls
  } = fakeFetch([
    ['/rest/v1/workspaces?user_id=eq.u1&revision=eq.3', () => [200, []]],
    ['/rest/v1/workspaces?user_id=eq.u1&revision=eq.4', () => [200, [{
      revision: 5
    }]]],
    ['/rest/v1/workspaces?select=revision', () => [409, {
      code: '23505'
    }]]
  ]);
  const cloud = createCloud({
    url: 'https://nube.test',
    key: 'clave',
    fetch,
    loadSession: async () => ({
      access: 't',
      refresh: 'r',
      expires: Date.now() + 3600000,
      user: {
        id: 'u1'
      }
    })
  });
  await assert.rejects(cloud.push({}, 3), CloudConflictError);
  await assert.rejects(cloud.push({}, 0), CloudConflictError);
  assert.equal(await cloud.push({
    cards: []
  }, 4), 5);
  assert.equal(calls.at(-1).method, 'PATCH');
  assert.deepEqual(calls.at(-1).body, {
    revision: 5,
    data: {
      cards: []
    }
  });
});

test('El enlace del correo se reconoce pegado entero, y lo que no es enlace no', () => {
  assert.deepEqual(linkToken('https://abc.supabase.co/auth/v1/verify?token=9f8e7d&type=magiclink&redirect_to=https://app.test/'), {
    token: '9f8e7d',
    type: 'magiclink'
  });
  assert.equal(linkToken('https://abc.supabase.co/auth/v1/verify?token=9f8e7d&type=recovery'), null);
  assert.equal(linkToken('hola'), null);
  assert.equal(redirectSession('/home'), null);
  assert.deepEqual(redirectSession('https://app.test/#access_token=a&refresh_token=r&expires_in=3600&type=magiclink'), {
    access_token: 'a',
    refresh_token: 'r',
    expires_at: null,
    expires_in: '3600'
  });
  assert.match(redirectSession('error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired').error, /caducado/);
});

test('Entrar pegando el enlace o abriendo la app desde él', async () => {
  let saved = null;
  const {
    fetch,
    calls
  } = fakeFetch([
    ['/auth/v1/otp', () => [200, {}]],
    ['/auth/v1/verify', call => call.body.token_hash === 'hash1' ? [200, sessionBody('t1', 'r1')] : [403, {
      error_code: 'otp_expired'
    }]],
    ['/auth/v1/user', call => call.headers.Authorization === 'Bearer a2' ? [200, {
      id: 'u1',
      email: 'yo@example.com'
    }] : [401, {}]]
  ]);
  const cloud = createCloud({
    url: 'https://nube.test',
    key: 'clave',
    fetch,
    now: () => 1000,
    saveSession: async value => {
      saved = value;
    }
  });
  await cloud.sendCode('yo@example.com', 'https://app.test/onhands/');
  assert.equal(calls[0].url, 'https://nube.test/auth/v1/otp?redirect_to=https%3A%2F%2Fapp.test%2Fonhands%2F');
  await assert.rejects(cloud.verify('yo@example.com', 'no es un enlace'), /enlace/);
  await assert.rejects(cloud.verify('yo@example.com', 'https://nube.test/auth/v1/verify?token=viejo&type=magiclink'), /caducado/);
  assert.equal((await cloud.verify('yo@example.com', ' https://nube.test/auth/v1/verify?token=hash1&type=signup&redirect_to=x ')).id, 'u1');
  assert.deepEqual(calls.at(-1).body, {
    type: 'signup',
    token_hash: 'hash1'
  });
  assert.equal(saved.access, 't1');
  await cloud.adopt(redirectSession('access_token=a2&refresh_token=r2&expires_in=3600'));
  assert.equal(saved.access, 'a2');
  assert.equal(saved.user.email, 'yo@example.com');
  assert.equal(saved.expires, 1000 + 3600 * 1000);
});
