(() => {
  const MAX_AUDIO_CACHE = 60;
  const audioCache = new Map();

  function accentOf(url) {
    const match = url.match(/[-_](uk|gb|us)(?:[_.-]|$)/i);
    return match ? (match[1].toLowerCase() === 'us' ? 'us' : 'uk') : '';
  }

  function pronunciation(entries) {
    const { normalizeIpa } = self.VocaSnapIpa;
    const result = { phoneticAny: '', audioUk: '', audioUs: '' };
    for (const entry of entries) {
      result.phoneticAny ||= normalizeIpa(entry.phonetic);
      for (const p of entry.phonetics || []) {
        const ipa = normalizeIpa(p?.text);
        result.phoneticAny ||= ipa;
        if (typeof p?.audio !== 'string') continue;
        const audio = p.audio.trim().replace(/^\/\//, 'https://');
        const accent = accentOf(audio);
        if (!accent) continue;
        const suffix = accent === 'uk' ? 'Uk' : 'Us';
        result['audio' + suffix] ||= audio;
        result['phonetic' + suffix] ||= ipa;
      }
    }
    return result;
  }

  function mergeMeanings(groups, mapPosToVi) {
    const byPos = new Map();
    for (const group of groups) {
      const pos = group.partOfSpeech?.trim().toLowerCase();
      const definitions = group.definitions || group.senses;
      if (!pos || !Array.isArray(definitions) || !definitions.length) continue;
      if (!byPos.has(pos)) byPos.set(pos, { lists: [], synonyms: new Set() });
      const bucket = byPos.get(pos);
      bucket.lists.push(definitions);
      for (const synonym of group.synonyms || []) {
        if (typeof synonym === 'string' && synonym.trim()) bucket.synonyms.add(synonym.trim());
      }
    }

    const meanings = [];
    for (const [pos, { lists, synonyms }] of byPos) {
      const seen = new Map();
      // Interleave homonyms before applying the display limit.
      for (let i = 0; lists.some((list) => i < list.length) && seen.size < 6; i++) {
        for (const list of lists) {
          const d = list[i];
          if (typeof d?.definition !== 'string' || !d.definition.trim()) continue;
          const definition = d.definition.trim();
          const key = definition.toLowerCase().replace(/\s+/g, ' ').replace(/[.]$/, '');
          const example = d.example || d.examples?.[0];
          if (!seen.has(key)) seen.set(key, { definition, definitionVi: '', example: '', exampleVi: '' });
          if (typeof example === 'string') seen.get(key).example ||= example.trim();
          for (const syn of d.synonyms || []) {
            if (typeof syn === 'string' && syn.trim()) synonyms.add(syn.trim());
          }
          if (seen.size >= 6) break;
        }
      }
      if (!seen.size) continue;
      meanings.push({
        partOfSpeech: pos, partOfSpeechVi: mapPosToVi(pos),
        definitions: [...seen.values()], synonyms: [...synonyms].slice(0, 5)
      });
      if (meanings.length === 5) break;
    }
    return meanings;
  }

  async function fetchEntries(word) {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`;
    try {
      const data = await VocaSnapNetwork.json(url, 3000);
      if (!Array.isArray(data)) throw new Error('Invalid dictionary response.');
      return { entries: data };
    } catch (error) {
      return { entries: [], failed: error.status !== 404 };
    }
  }

  async function fetchDictionary(word, mapPosToVi) {
    const { getLemmaCandidates, fetchFreeDictionary, fillMissingIpa } = self.VocaSnapIpa;
    const cleanWord = word.trim().replace(/’/g, "'").toLowerCase();
    const [primary, free] = await Promise.all([fetchEntries(cleanWord), fetchFreeDictionary(cleanWord)]);
    const audio = pronunciation(primary.entries);
    const ipa = await fillMissingIpa(cleanWord, audio, free);
    let groups = primary.entries.flatMap((e) => e.meanings || []);
    const lemmas = free.lemmas;
    let failed = primary.failed || free.failed || ipa.failed;
    if (!groups.length && !free.entries.length && !primary.failed) {
      for (const candidate of getLemmaCandidates(cleanWord)) {
        const match = await fetchEntries(candidate);
        if (match.failed) {
          failed = true;
          break;
        }
        groups = match.entries.flatMap((e) => e.meanings || []);
        if (groups.length) {
          lemmas.push(candidate);
          break;
        }
      }
    }
    const meanings = mergeMeanings([...groups, ...free.entries], mapPosToVi);
    if (!meanings.length && !ipa.phonetic && !audio.audioUk && !audio.audioUs && failed) return null;
    return {
      word, meanings, lemma: lemmas.length === 1 ? lemmas[0] : '', lemmas,
      lemmaParts: free.lemmaParts || [],
      phonetic: ipa.phonetic, phoneticUk: ipa.phoneticUk, phoneticUs: ipa.phoneticUs,
      audioUk: audio.audioUk, audioUs: audio.audioUs,
      partial: Boolean(failed), missing: !meanings.length && !primary.entries.length && !free.entries.length,
      fromWiktionary: free.entries.length ? cleanWord : ''
    };
  }

  async function translateBatchLines(lines, translateViaGoogle) {
    const normalized = (Array.isArray(lines) ? lines : []).map((s) =>
      String(s ?? '').replace(/\s*\r?\n\s*/g, ' ').trim()
    );
    const out = new Array(normalized.length).fill('');
    const nonEmptyIndices = [];
    for (let i = 0; i < normalized.length; i++) {
      if (normalized[i]) nonEmptyIndices.push(i);
    }
    if (nonEmptyIndices.length === 0) return out;

    const chunks = [];
    let current = [];
    let currentLen = 0;
    for (const idx of nonEmptyIndices) {
      const len = normalized[idx].length + 1;
      if (current.length > 0 && currentLen + len > 1200) {
        chunks.push(current);
        current = [];
        currentLen = 0;
      }
      current.push(idx);
      currentLen += len;
    }
    if (current.length > 0) chunks.push(current);

    await Promise.all(
      chunks.map(async (chunk) => {
        const joined = chunk.map((idx) => normalized[idx]).join('\n');
        let mapped = false;
        try {
          const res = await translateViaGoogle(joined, false);
          const split = String(res?.translation || '')
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean);
          if (split.length === chunk.length) {
            chunk.forEach((origIdx, k) => { out[origIdx] = split[k]; });
            mapped = true;
          }
        } catch {
          // Retrying each line on service or transport errors amplifies outages.
          return;
        }

        if (!mapped) {
          const singles = await Promise.all(
            chunk.map((origIdx) =>
              translateViaGoogle(normalized[origIdx], false)
                .then((r) => r?.translation || '')
                .catch(() => '')
            )
          );
          chunk.forEach((origIdx, k) => { out[origIdx] = singles[k]; });
        }
      })
    );
    return out;
  }

  async function enrichDictionaryWithVi(dict, translateViaGoogle, initialPerPos = 2) {
    if (!dict || !Array.isArray(dict.meanings) || dict.meanings.length === 0) return dict;
    const targets = [];
    const lines = [];

    for (const m of dict.meanings) {
      const defs = Array.isArray(m.definitions) ? m.definitions.slice(0, initialPerPos) : [];
      for (const d of defs) {
        const defIdx = lines.length;
        lines.push(d.definition || '');
        const exIdx = d.example ? lines.length : -1;
        if (d.example) lines.push(d.example);
        targets.push({ d, defIdx, exIdx });
      }
    }

    if (lines.length === 0) return dict;
    const translated = await translateBatchLines(lines, translateViaGoogle);
    for (const { d, defIdx, exIdx } of targets) {
      if (translated[defIdx]) d.definitionVi = translated[defIdx];
      if (exIdx >= 0 && translated[exIdx]) d.exampleVi = translated[exIdx];
      d.viLoaded = Boolean(d.definitionVi && (exIdx < 0 || d.exampleVi));
      if (!d.viLoaded) dict.partial = true;
    }
    return dict;
  }

  function bufferToBase64(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }

  function setAudioCache(key, value) {
    if (audioCache.has(key)) audioCache.delete(key);
    else if (audioCache.size >= MAX_AUDIO_CACHE) audioCache.delete(audioCache.keys().next().value);
    audioCache.set(key, value);
  }

  async function fetchAudioAsDataUrl(url) {
    return VocaSnapNetwork.request(url, 4500, async (resp) => {
      const mime = (resp.headers.get('content-type') || '').split(';')[0].trim();
      if (!mime.startsWith('audio/')) return '';
      const buf = await resp.arrayBuffer();
      return buf.byteLength ? `data:${mime};base64,${bufferToBase64(buf)}` : '';
    });
  }

  async function fetchPronunciationAudio({ text, accent = 'us', audioUrl = '' } = {}) {
    const cleanText = String(text || '').trim();
    const normAccent = accent === 'uk' ? 'uk' : 'us';
    if (!cleanText || cleanText.length > 200) return { ok: false };

    const cacheKey = `${normAccent}:${cleanText}`;
    const cached = audioCache.get(cacheKey);
    if (cached) return { ok: true, dataUrl: cached };

    let dataUrl = '';
    if (audioUrl && accentOf(audioUrl) === normAccent && /^https:\/\/api\.dictionaryapi\.dev\//i.test(audioUrl)) {
      try { dataUrl = await fetchAudioAsDataUrl(audioUrl); } catch { dataUrl = ''; }
    }
    if (!dataUrl) {
      try {
        const tl = normAccent === 'uk' ? 'en-GB' : 'en-US';
        const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encodeURIComponent(cleanText)}`;
        dataUrl = await fetchAudioAsDataUrl(ttsUrl);
      } catch {
        dataUrl = '';
      }
    }

    if (!dataUrl) return { ok: false };
    setAudioCache(cacheKey, dataUrl);
    return { ok: true, dataUrl };
  }

  self.VocaSnapDict = {
    fetchDictionary,
    translateBatchLines,
    enrichDictionaryWithVi,
    fetchPronunciationAudio
  };
})();
