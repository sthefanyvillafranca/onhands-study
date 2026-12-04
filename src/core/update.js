// Aviso de versión nueva. La página publicada conoce su versión (una etiqueta <meta> que añade
// la compilación) y pregunta de vez en cuando cuál es la última publicada.

export function currentVersion(doc = document) {
  return doc.querySelector('meta[name="onhands-version"]')?.content || null;
}

export async function latestVersion(fetcher = fetch, now = Date.now()) {
  try {
    const response = await fetcher(`./version.json?t=${now}`, {
      cache: 'no-store'
    });
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.version === 'string' && data.version ? data.version : null;
  } catch {
    return null;
  }
}

// Comprueba como mucho una vez cada `minInterval` y avisa una sola vez.
export function createUpdateWatcher({
  current,
  fetchLatest,
  onUpdate,
  minInterval = 5 * 60 * 1000,
  now = Date.now
}) {
  let last = -Infinity,
    notified = false,
    running = false;
  return {
    async check() {
      if (notified || running || now() - last < minInterval) return false;
      running = true;
      last = now();
      try {
        const latest = await fetchLatest();
        if (latest && latest !== current) {
          notified = true;
          onUpdate(latest);
          return true;
        }
        return false;
      } finally {
        running = false;
      }
    }
  };
}
