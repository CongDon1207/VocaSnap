(() => {
  function normalizeIpa(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    if ((s.startsWith('/') && s.endsWith('/')) || (s.startsWith('[') && s.endsWith(']'))) {
      s = s.slice(1, -1).trim();
    }
    if (!s || s.startsWith('-') || s.endsWith('-')) return '';
    return `/${s}/`;
  }

  async function fetchWithTimeout(url, timeoutMs = 4000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  function getLemmaCandidates(word) {
    const w = (word || '').toLowerCase();
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return [];
    const candidates = [];
    const add = (c) => {
      if (c && c.length >= 2 && c !== w && !candidates.includes(c)) candidates.push(c);
    };

    if (w.endsWith('ies') && w.length > 4) add(w.slice(0, -3) + 'y');
    else if (w.endsWith('es') && w.length > 4) { add(w.slice(0, -1)); add(w.slice(0, -2)); }
    else if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) add(w.slice(0, -1));

    if (w.endsWith('ied') && w.length > 4) add(w.slice(0, -3) + 'y');
    else if (w.endsWith('ed') && w.length > 4) {
      add(w.slice(0, -1));
      const stem = w.slice(0, -2);
      add(stem);
      if (/([bcdfghjklmnpqrstvwxz])\1$/.test(stem)) add(stem.slice(0, -1));
    }

    if (w.endsWith('ing') && w.length > 5) {
      const stem = w.slice(0, -3);
      add(stem);
      add(stem + 'e');
      if (/([bcdfghjklmnpqrstvwxz])\1$/.test(stem)) add(stem.slice(0, -1));
    }

    if (w.endsWith('ly') && w.length > 4) add(w.slice(0, -2));
    if (w.endsWith('er') && w.length > 4) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
    if (w.endsWith('est') && w.length > 5) { add(w.slice(0, -3)); add(w.slice(0, -2)); }

    return candidates.slice(0, 4);
  }

  async function fetchFreeDictIpa(word) {
    try {
      const url = `https://freedictionaryapi.com/api/v1/entries/en/${encodeURIComponent(word)}`;
      const resp = await fetchWithTimeout(url, 1800);
      if (!resp.ok) return { uk: '', us: '', any: '' };

      const data = await resp.json();
      const entries = Array.isArray(data?.entries) ? data.entries : [];
      const excludeRe = /cockney|northern|scotland|new york|cot caught|obsolete/i;
      const ukRe = /received pronunciation|\buk\b|british/i;
      const usRe = /general american|\bus\b/i;

      const candidates = [];
      for (const entry of entries) {
        if (!Array.isArray(entry?.pronunciations)) continue;
        for (const p of entry.pronunciations) {
          const raw = typeof p?.text === 'string' ? p.text.trim() : '';
          const ipa = normalizeIpa(raw);
          if (!ipa) continue;
          const tags = Array.isArray(p?.tags) ? p.tags.join(' ') : '';
          candidates.push({
            ipa,
            isSlash: raw.startsWith('/') && raw.endsWith('/'),
            excluded: excludeRe.test(tags),
            isUk: ukRe.test(tags),
            isUs: usRe.test(tags)
          });
        }
      }

      candidates.sort((a, b) => {
        if (a.isSlash !== b.isSlash) return a.isSlash ? -1 : 1;
        if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
        return 0;
      });

      const pick = (pred) =>
        candidates.find((c) => !c.excluded && pred(c))?.ipa ||
        candidates.find((c) => pred(c))?.ipa ||
        '';

      return {
        uk: pick((c) => c.isUk),
        us: pick((c) => c.isUs),
        any: pick(() => true)
      };
    } catch {
      return { uk: '', us: '', any: '' };
    }
  }

  async function fetchDatamuseIpa(word) {
    try {
      const url = `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&qe=sp&md=r&ipa=1&max=1`;
      const resp = await fetchWithTimeout(url, 1500);
      if (!resp.ok) return '';
      const data = await resp.json();
      const first = Array.isArray(data) ? data[0] : null;
      if (!first || typeof first.word !== 'string') return '';
      if (first.word.toLowerCase() !== word.toLowerCase()) return '';
      const tags = Array.isArray(first.tags) ? first.tags : [];
      const ipaTag = tags.find((t) => typeof t === 'string' && t.startsWith('ipa_pron:'));
      return ipaTag ? normalizeIpa(ipaTag.slice(9)) : '';
    } catch {
      return '';
    }
  }

  async function fillMissingIpa(word, lemma, base, prefetchedFreeDictPromise = null) {
    let phoneticUk = base?.phoneticUk || '';
    let phoneticUs = base?.phoneticUs || '';
    let phoneticAny = base?.phoneticAny || base?.phonetic || '';

    if (!phoneticUk || !phoneticUs) {
      let fd = prefetchedFreeDictPromise
        ? await prefetchedFreeDictPromise.catch(() => ({ uk: '', us: '', any: '' }))
        : await fetchFreeDictIpa(word);
      if (!fd.uk && !fd.us && !fd.any && lemma && lemma !== word) {
        fd = await fetchFreeDictIpa(lemma);
      }
      if (!phoneticUk && fd.uk) phoneticUk = fd.uk;
      if (!phoneticUs && fd.us) phoneticUs = fd.us;
      if (!phoneticAny && fd.any) phoneticAny = fd.any;
    }

    if (!phoneticUk && !phoneticUs && !phoneticAny) {
      let dm = await fetchDatamuseIpa(word);
      if (!dm) {
        const fallbacks = lemma ? [lemma] : getLemmaCandidates(word).slice(0, 2);
        const results = await Promise.all(fallbacks.map((cand) => fetchDatamuseIpa(cand)));
        dm = results.find(Boolean) || '';
      }
      if (dm) phoneticUs = dm;
    }

    const phonetic = phoneticUs || phoneticUk || phoneticAny || '';
    return { phonetic, phoneticUk, phoneticUs };
  }

  self.VocaSnapIpa = {
    normalizeIpa,
    fetchWithTimeout,
    getLemmaCandidates,
    fetchFreeDictIpa,
    fetchDatamuseIpa,
    fillMissingIpa
  };
})();
