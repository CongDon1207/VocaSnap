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

  const irregular = new Map();
  for (const forms of [
    'be am is are was were been being', 'have has had', 'do does did done', 'go went gone',
    'get got gotten', 'say said', 'make made', 'take took taken', 'come came', 'run ran',
    'give gave given', 'write wrote written', 'see saw seen', 'eat ate eaten', 'know knew known',
    'think thought', 'buy bought', 'bring brought', 'teach taught', 'tell told', 'find found',
    'leave left', 'feel felt', 'keep kept', 'build built', 'choose chose chosen', 'speak spoke spoken',
    'begin began begun', 'break broke broken', 'drive drove driven', 'drink drank drunk',
    'child children', 'man men', 'woman women', 'foot feet', 'tooth teeth', 'mouse mice',
    'good better best', 'well better best', 'bad worse worst', 'badly worse worst',
    'live lives', 'life lives', 'lie lying', 'die dying', 'tie tying'
  ]) {
    const [base, ...variants] = forms.split(' ');
    for (const form of variants) {
      if (!irregular.has(form)) irregular.set(form, []);
      irregular.get(form).push(base);
    }
  }

  function getLemmaCandidates(word) {
    const w = (word || '').toLowerCase();
    if (irregular.has(w)) return [...irregular.get(w)];
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return [];
    const candidates = [];
    const add = (c) => {
      if (c && c.length >= 2 && c !== w && !candidates.includes(c)) candidates.push(c);
    };

    if (w.endsWith('ies') && w.length > 4) add(w.slice(0, -3) + 'y');
    if (/(?:s|x|z|ch|sh|o)es$/.test(w)) add(w.slice(0, -2));
    if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));

    const suffix = w.match(/(ing|ed|er|est)$/)?.[0];
    if (suffix) {
      const stem = w.slice(0, -suffix.length);
      if (stem.endsWith('i')) add(stem.slice(0, -1) + 'y');
      if (/([bcdfghjklmnpqrstvwxz])\1$/.test(stem)) add(stem.slice(0, -1));
      if (/[^aeiou][aeiou][bcdgklmnprstvz]$/.test(stem)) add(stem + 'e');
      add(stem);
      add(stem + 'e');
    }
    return candidates.slice(0, 3);
  }

  async function fetchFreeDictionary(word) {
    try {
      const url = `https://freedictionaryapi.com/api/v1/entries/en/${encodeURIComponent(word)}`;
      const data = await VocaSnapNetwork.json(url, 2500);
      if (!Array.isArray(data?.entries)) throw new Error('Invalid dictionary response.');
      const entries = data.entries;
      const excludeRe = /cockney|northern|scotland|new york|cot caught|obsolete/i;
      const ukRe = /received pronunciation|\buk\b|british/i;
      const usRe = /general american|\bus\b/i;

      const candidates = [];
      for (const entry of entries) {
        if (!Array.isArray(entry?.pronunciations)) continue;
        for (const p of entry.pronunciations) {
          if (p?.type && p.type.toLowerCase() !== 'ipa') continue;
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

      const lemmas = new Set();
      const lemmaParts = new Set();
      for (const entry of entries) {
        if (!Array.isArray(entry?.senses)) continue;
        for (const sense of entry.senses) {
          if (!sense?.tags?.includes('form of')) continue;
          const base = sense.definition?.match(/\bof ([a-z]+(?:['-][a-z]+)*)[.!]?$/i)?.[1]?.toLowerCase();
          if (base && base !== word) {
            lemmas.add(base);
            if (entry.partOfSpeech) lemmaParts.add(entry.partOfSpeech.toLowerCase());
          }
        }
      }
      return {
        entries,
        lemmas: [...lemmas],
        lemmaParts: [...lemmaParts],
        variants: candidates.filter((c) => c.isSlash && !c.excluded && !c.isUs && !c.isUk).map((c) => c.ipa),
        uk: pick((c) => c.isUk),
        us: pick((c) => c.isUs),
        any: pick(() => true)
      };
    } catch (error) {
      return { entries: [], lemmas: [], failed: error.status !== 404 };
    }
  }

  // Never use a lemma's IPA for the selected inflection.
  async function fillMissingIpa(word, base, free) {
    const phoneticUk = base?.phoneticUk || free.uk || '';
    let phoneticUs = base?.phoneticUs || free.us || '';
    let phonetic = phoneticUs || phoneticUk || base?.phoneticAny || free.any || '';
    if (!phoneticUs && !phoneticUk && free.variants?.length) {
      const variants = new Set([phonetic, ...free.variants]);
      phonetic = [...variants].slice(0, 2).join(' · ');
    }
    if (!phonetic) {
      try {
        const url = `https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&qe=sp&md=r&ipa=1&max=1`;
        const data = await VocaSnapNetwork.json(url, 1500);
        const match = data?.[0];
        if (match?.word?.toLowerCase() === word) {
          const tag = match.tags?.find((t) => t.startsWith('ipa_pron:'));
          if (tag) phonetic = phoneticUs = normalizeIpa(tag.slice(9));
        }
      } catch {
        return { phonetic, phoneticUk, phoneticUs, failed: true };
      }
    }
    return { phonetic, phoneticUk, phoneticUs };
  }

  self.VocaSnapIpa = {
    normalizeIpa,
    getLemmaCandidates,
    fetchFreeDictionary,
    fillMissingIpa
  };
})();
