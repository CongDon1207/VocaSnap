// Limit all providers together. Keep a slot until the response body has been read.
(() => {
  const limit = 4;
  const waiting = [];
  const cooldowns = new Map();
  let active = 0;

  // A Manifest V3 worker can restart before a provider's Retry-After expires.
  const ready = chrome.storage.session?.get(['providerCooldowns']).then(({ providerCooldowns }) => {
    for (const [host, state] of providerCooldowns || []) {
      if (state.until > Date.now()) cooldowns.set(host, state);
    }
  }).catch(() => {});

  function pause(url, retryAfter) {
    const host = new URL(url).hostname;
    const previous = cooldowns.get(host);
    const now = Date.now();
    const delay = previous?.until > now ? previous.delay : Math.min((previous?.delay || 15000) * 2, 900000);
    const retryAt = Number.isFinite(Number(retryAfter))
      ? now + Number(retryAfter) * 1000
      : Date.parse(retryAfter);
    const until = Math.max(now + delay, retryAt || 0, previous?.until || 0);
    cooldowns.set(host, { delay, until });
    chrome.storage.session?.set({ providerCooldowns: [...cooldowns] }).catch(() => {});
  }

  async function request(url, timeout, read, signal) {
    await ready;
    const host = new URL(url).hostname;
    if (active >= limit) await new Promise((resolve) => waiting.push(resolve));
    else active++;

    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timer = setTimeout(cancel, timeout);
    try {
      signal?.throwIfAborted();
      signal?.addEventListener('abort', cancel, { once: true });
      if (cooldowns.get(host)?.until > Date.now()) {
        throw new Error(host + ' is rate limited. Try again later.');
      }
      const response = await fetch(url, { signal: controller.signal });
      if (response.status === 429) pause(url, response.headers?.get('retry-after'));
      if (!response.ok) {
        await response.body?.cancel();
        throw Object.assign(new Error(host + ' HTTP ' + response.status), { status: response.status });
      }
      if (cooldowns.get(host)?.until <= Date.now()) cooldowns.delete(host);
      return await read(response);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (waiting.length) waiting.shift()();
      else active--;
    }
  }

  function json(url, timeout, signal) {
    return request(url, timeout, (response) => response.json(), signal);
  }

  self.VocaSnapNetwork = { request, json, pause };
})();
