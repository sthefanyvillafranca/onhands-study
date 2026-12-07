// La cuenta y el guardado en la nube (Supabase), con fetch y sin bibliotecas. Entrar es con un
// código de 6 cifras que llega por correo; la sesión se guarda en el dispositivo y se renueva sola.
// Cada persona solo puede leer y escribir su propio espacio: lo impiden las reglas de la base de
// datos (seguridad por filas), no este código.

export const CLOUD = {
  url: 'https://emfzkrznqbkzbfmhdcfw.supabase.co',
  key: 'sb_publishable_w0ada62ymE-FoMlqtWfahw_M3xHeK99'
};

// Una petición que no llegó (sin conexión, servidor dormido) se distingue de una rechazada.
export class CloudOfflineError extends Error {
  constructor() {
    super('Sin conexión con tu cuenta. Se sincronizará al volver la conexión.');
    this.name = 'CloudOfflineError';
  }
}

export class CloudAuthError extends Error {
  constructor(message = 'Tu sesión ha caducado. Vuelve a entrar para seguir sincronizando.') {
    super(message);
    this.name = 'CloudAuthError';
  }
}

// Otro dispositivo guardó antes: hay que bajar su versión y combinarla.
export class CloudConflictError extends Error {
  constructor() {
    super('Otro dispositivo guardó a la vez.');
    this.name = 'CloudConflictError';
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Lo que cabe de imágenes en una sola subida.
const BATCH_BYTES = 3 * 1024 * 1024;
const HASHES_PER_READ = 40;

function authMessage(status, body) {
  const code = body?.error_code ?? body?.code ?? '';
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Has pedido varios códigos seguidos. Espera unos minutos y vuelve a intentarlo.';
  if (code === 'otp_expired' || code === 'invalid_otp' || /expired|invalid/i.test(body?.msg ?? body?.message ?? '')) return 'El código no es válido o ha caducado. Pide uno nuevo.';
  if (code === 'signup_disabled' || code === 'otp_disabled') return 'Este correo no tiene cuenta en Onhands.';
  if (code === 'email_address_invalid' || code === 'email_address_not_authorized') return 'No se puede enviar un código a este correo.';
  return body?.msg ?? body?.message ?? body?.error_description ?? 'No se pudo completar. Inténtalo de nuevo.';
}

// El enlace del correo apunta a /auth/v1/verify?token=…&type=…: con eso se puede entrar sin
// abrirlo, pegándolo en la app (así funciona también dentro de la app instalada en el iPhone).
export function linkToken(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const token = url.searchParams.get('token');
  const type = url.searchParams.get('type');
  if (!url.pathname.endsWith('/auth/v1/verify') || !token || !['magiclink', 'signup', 'email', 'invite'].includes(
      type)) return null;
  return {
    token,
    type
  };
}

// Lo que añade la cuenta tras «#» al volver a la app desde el enlace: la sesión o el error.
export function redirectSession(text) {
  const hash = String(text).includes('#') ? String(text).slice(String(text).indexOf('#') + 1) : String(text);
  const params = new URLSearchParams(hash);
  if (params.get('error') || params.get('error_code')) return {
    error: /expired|invalid/i.test(`${params.get('error_code')} ${params.get('error_description')}`) ?
      'El enlace ya se usó o ha caducado. Pide uno nuevo.' : params.get('error_description') ?? 'No se pudo entrar.'
  };
  if (!params.get('access_token') || !params.get('refresh_token')) return null;
  return Object.fromEntries(['access_token', 'refresh_token', 'expires_at', 'expires_in'].map(key => [key, params.get(
    key)]));
}

export function sessionFrom(body, now) {
  if (!body?.access_token || !body?.refresh_token || !body?.user?.id) throw new CloudAuthError('La respuesta de la cuenta no es válida.');
  return {
    access: body.access_token,
    refresh: body.refresh_token,
    expires: Number.isFinite(body.expires_at) ? body.expires_at * 1000 : now + (body.expires_in ?? 3600) * 1000,
    user: {
      id: body.user.id,
      email: body.user.email ?? ''
    }
  };
}

export function createCloud({
  url = CLOUD.url,
  key = CLOUD.key,
  fetch = (...args) => globalThis.fetch(...args),
  now = () => Date.now(),
  loadSession = async () => null,
  saveSession = async () => {}
} = {}) {
  let session, refreshing;

  async function call(path, {
    method = 'GET',
    body,
    headers = {},
    token
  } = {}) {
    let response;
    try {
      response = await fetch(`${url}${path}`, {
        method,
        headers: {
          apikey: key,
          ...(token ? {
            Authorization: `Bearer ${token}`
          } : {}),
          ...(body !== undefined ? {
            'Content-Type': 'application/json'
          } : {}),
          ...headers
        },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new CloudOfflineError();
    }
    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {}
    return {
      status: response.status,
      ok: response.ok,
      body: parsed
    };
  }

  async function current() {
    if (session === undefined) session = await loadSession() ?? null;
    return session;
  }

  async function store(next) {
    session = next;
    await saveSession(next);
  }

  // Otra pestaña puede haber renovado ya la sesión (cada renovación invalida la anterior).
  async function fresher(active) {
    const stored = await loadSession();
    return stored && stored.refresh !== active.refresh ? stored : null;
  }

  async function renew() {
    const active = await current();
    if (!active) throw new CloudAuthError('Entra en tu cuenta para sincronizar.');
    const other = await fresher(active);
    if (other && other.expires - now() > 60000) {
      session = other;
      return session;
    }
    const response = await call('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: {
        refresh_token: (other ?? active).refresh
      }
    });
    if (response.status >= 500) throw new CloudOfflineError();
    if (!response.ok) {
      const latest = await fresher(other ?? active);
      if (latest) {
        session = latest;
        return session;
      }
      await store(null);
      throw new CloudAuthError();
    }
    await store(sessionFrom(response.body, now()));
    return session;
  }

  // Un token válido durante al menos un minuto más; si no, se renueva (una sola vez a la vez).
  async function token() {
    const active = await current();
    if (!active) throw new CloudAuthError('Entra en tu cuenta para sincronizar.');
    if (active.expires - now() > 60000) return active.access;
    refreshing ??= renew().finally(() => {
      refreshing = null;
    });
    return (await refreshing).access;
  }

  async function data(path, options = {}) {
    let response = await call(path, {
      ...options,
      token: await token()
    });
    // Un token rechazado antes de tiempo (por ejemplo, tras cambiar la hora del dispositivo).
    if (response.status === 401) {
      session.expires = 0;
      response = await call(path, {
        ...options,
        token: await token()
      });
    }
    if (response.status === 401 || response.status === 403) throw new CloudAuthError();
    if (response.status >= 500 || response.status === 0) throw new CloudOfflineError();
    return response;
  }

  const failed = response => new Error(response.body?.message ?? 'La nube rechazó el cambio.');

  return {
    async user() {
      return (await current())?.user ?? null;
    },

    // Envía el correo para entrar. Trae un enlace (y un código, si la plantilla lo incluye); el
    // enlace vuelve a `returnTo`, la dirección de la app.
    async sendCode(email, returnTo) {
      const address = email.trim().toLowerCase();
      if (!EMAIL.test(address)) throw new Error('Escribe un correo válido.');
      const response = await call(`/auth/v1/otp${returnTo ? `?redirect_to=${encodeURIComponent(returnTo)}` : ''}`, {
        method: 'POST',
        body: {
          email: address,
          create_user: true
        }
      });
      if (!response.ok) throw new Error(authMessage(response.status, response.body));
      return address;
    },

    async verifyCode(email, code) {
      const digits = String(code).replace(/\s+/g, '');
      if (!/^\d{6,10}$/.test(digits)) throw new Error('El código son las cifras que llegaron a tu correo.');
      const response = await call('/auth/v1/verify', {
        method: 'POST',
        body: {
          type: 'email',
          email: email.trim().toLowerCase(),
          token: digits
        }
      });
      if (!response.ok) throw new Error(authMessage(response.status, response.body));
      await store(sessionFrom(response.body, now()));
      return session.user;
    },

    // Entrar con lo que se pegue del correo: el código o el enlace entero.
    async verify(email, pasted) {
      const text = String(pasted).trim();
      if (/^[\d\s]+$/.test(text)) return this.verifyCode(email, text);
      const link = linkToken(text);
      if (link) {
        const response = await call('/auth/v1/verify', {
          method: 'POST',
          body: {
            type: link.type,
            token_hash: link.token
          }
        });
        if (!response.ok) throw new Error(authMessage(response.status, response.body));
        await store(sessionFrom(response.body, now()));
        return session.user;
      }
      const redirect = redirectSession(text);
      if (redirect) return this.adopt(redirect);
      throw new Error('Pega el enlace «Sign in» del correo entero.');
    },

    // La sesión que trae la app al abrirse desde el enlace del correo (en la dirección, tras «#»).
    async adopt(redirect) {
      if (redirect.error) throw new Error(redirect.error);
      const response = await call('/auth/v1/user', {
        token: redirect.access_token
      });
      if (!response.ok) throw new Error(authMessage(response.status, response.body));
      await store(sessionFrom({
        ...redirect,
        expires_at: Number(redirect.expires_at) || undefined,
        expires_in: Number(redirect.expires_in) || 3600,
        user: response.body
      }, now()));
      return session.user;
    },

    async signOut() {
      const active = await current();
      await store(null);
      if (active) await call('/auth/v1/logout', {
        method: 'POST',
        token: active.access
      }).catch(() => {});
    },

    // La revisión del espacio en la nube (0 si aún no hay ninguno), sin bajar el documento.
    async revision() {
      const response = await data('/rest/v1/workspaces?select=revision');
      if (!response.ok) throw failed(response);
      return response.body?.[0]?.revision ?? 0;
    },

    async pull() {
      const response = await data('/rest/v1/workspaces?select=revision,data');
      if (!response.ok) throw failed(response);
      const row = response.body?.[0];
      return row ? {
        revision: row.revision,
        doc: row.data
      } : null;
    },

    // Guarda el documento si la nube sigue en `expected`; si otro dispositivo guardó antes, avisa.
    async push(doc, expected) {
      const user = (await current())?.user;
      if (!user) throw new CloudAuthError('Entra en tu cuenta para sincronizar.');
      const response = expected === 0 ? await data('/rest/v1/workspaces?select=revision', {
        method: 'POST',
        headers: {
          Prefer: 'return=representation'
        },
        body: {
          user_id: user.id,
          revision: 1,
          data: doc
        }
      }) : await data(`/rest/v1/workspaces?user_id=eq.${user.id}&revision=eq.${expected}&select=revision`, {
        method: 'PATCH',
        headers: {
          Prefer: 'return=representation'
        },
        body: {
          revision: expected + 1,
          data: doc
        }
      });
      if (response.status === 409 || response.ok && !response.body?.length) throw new CloudConflictError();
      if (!response.ok) throw failed(response);
      return response.body[0].revision;
    },

    // Las imágenes guardadas en la nube, con cuándo se subió cada una.
    async blobHashes() {
      const response = await data('/rest/v1/blobs?select=hash,created_at');
      if (!response.ok) throw failed(response);
      return new Map(response.body.map(row => [row.hash, Date.parse(row.created_at)]));
    },

    async getBlobs(hashes) {
      const found = new Map();
      const list = [...hashes];
      for (let start = 0; start < list.length; start += HASHES_PER_READ) {
        const part = list.slice(start, start + HASHES_PER_READ);
        const response = await data(`/rest/v1/blobs?select=hash,data&hash=in.(${part.join(',')})`);
        if (!response.ok) throw failed(response);
        response.body.forEach(row => found.set(row.hash, row.data));
      }
      return found;
    },

    // Sube imágenes en tandas que no pasen de unos pocos MB. Las que ya estaban se ignoran.
    async putBlobs(blobs) {
      const user = (await current())?.user;
      let batch = [],
        bytes = 0;
      const send = async () => {
        if (!batch.length) return;
        const response = await data('/rest/v1/blobs?on_conflict=user_id,hash', {
          method: 'POST',
          headers: {
            Prefer: 'resolution=ignore-duplicates,return=minimal'
          },
          body: batch
        });
        if (!response.ok) throw failed(response);
        batch = [];
        bytes = 0;
      };
      for (const [hash, text] of blobs) {
        if (bytes + text.length > BATCH_BYTES) await send();
        batch.push({
          user_id: user.id,
          hash,
          data: text
        });
        bytes += text.length;
      }
      await send();
    },

    // Borra imágenes que ya nadie usa, solo si se subieron antes de `before` (otro dispositivo
    // podría estar a punto de guardar un espacio que use una recién subida).
    async deleteBlobs(hashes, before) {
      const list = [...hashes];
      const older = `&created_at=lt.${new Date(before).toISOString()}`;
      for (let start = 0; start < list.length; start += HASHES_PER_READ) {
        const response = await data(`/rest/v1/blobs?hash=in.(${list.slice(start, start + HASHES_PER_READ).join(',')})${older}`, {
          method: 'DELETE'
        });
        if (!response.ok) throw failed(response);
      }
    },

    // Borra el espacio y las imágenes de la nube. Lo de este dispositivo no se toca.
    async deleteAll() {
      for (const path of ['/rest/v1/workspaces?user_id=not.is.null', '/rest/v1/blobs?user_id=not.is.null']) {
        const response = await data(path, {
          method: 'DELETE'
        });
        if (!response.ok) throw failed(response);
      }
    }
  };
}
