(() => {
  const MAX_AUDIO_CACHE = 60;
  const audioCache = new Map();

  async function fetchDictionaryEntry(cleanWord, mapPosToVi) {
    const { normalizeIpa, fetchWithTimeout } = self.VocaSnapIpa;
    try {
      const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`;
      const resp = await fetchWithTimeout(url, 3000);
      if (!resp.ok) return null;

      const entries = await resp.json();
      if (!Array.isArray(entries) || entries.length === 0) return null;

      let phoneticUk = '';
      let phoneticUs = '';
      let phoneticAny = '';
      let audioUk = '';
      let audioUs = '';
      let audioAny = '';

      for (const entry of entries) {
        if (!phoneticAny) phoneticAny = normalizeIpa(entry.phonetic);
        if (!Array.isArray(entry.phonetics)) continue;
        for (const p of entry.phonetics) {
          const ipa = normalizeIpa(p?.text);
          let audio = typeof p?.audio === 'string' ? p.audio.trim() : '';
          if (audio.startsWith('//')) audio = `https:${audio}`;

          if (ipa && !phoneticAny) phoneticAny = ipa;
          if (!audio) continue;
          if (!audioAny) audioAny = audio;
          if (/(?:^|[-_/])uk\./i.test(audio)) {
            if (!audioUk) audioUk = audio;
            if (ipa && !phoneticUk) phoneticUk = ipa;
          } else if (/(?:^|[-_/])us\./i.test(audio)) {
            if (!audioUs) audioUs = audio;
            if (ipa && !phoneticUs) phoneticUs = ipa;
          }
        }
      }

      const seenPos = new Set();
      const meanings = [];
      for (const entry of entries) {
        if (!Array.isArray(entry.meanings)) continue;
        for (const m of entry.meanings) {
          const pos = typeof m?.partOfSpeech === 'string' ? m.partOfSpeech.trim().toLowerCase() : '';
          if (!pos || seenPos.has(pos)) continue;

          const defs = Array.isArray(m.definitions)
            ? m.definitions
                .filter((d) => typeof d?.definition === 'string' && d.definition.trim())
                .slice(0, 6)
                .map((d) => ({
                  definition: d.definition.trim(),
                  definitionVi: '',
                  example: typeof d.example === 'string' ? d.example.trim() : '',
                  exampleVi: ''
                }))
            : [];
          if (defs.length === 0) continue;

          seenPos.add(pos);
          const synonyms = Array.isArray(m.synonyms)
            ? m.synonyms.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5)
            : [];
          meanings.push({ partOfSpeech: pos, partOfSpeechVi: mapPosToVi(pos), definitions: defs, synonyms });
          if (meanings.length >= 5) break;
        }
        if (meanings.length >= 5) break;
      }

      const phonetic = phoneticUs || phoneticUk || phoneticAny || '';
      return {
        word: entries[0]?.word || cleanWord,
        phonetic,
        phoneticUk,
        phoneticUs,
        phoneticAny,
        audioUk,
        audioUs,
        audioUrl: audioUs || audioUk || audioAny,
        meanings
      };
    } catch {
      return null;
    }
  }

  async function fetchDictionary(word, mapPosToVi) {
    const { getLemmaCandidates, fetchFreeDictIpa, fillMissingIpa } = self.VocaSnapIpa;
    const cleanWord = word.trim().replace(/’/g, "'").toLowerCase();
    const freeDictPromise = fetchFreeDictIpa(cleanWord);
    let entry = await fetchDictionaryEntry(cleanWord, mapPosToVi);
    let lemma = '';

    if (!entry) {
      const candidates = getLemmaCandidates(cleanWord).slice(0, 3);
      if (candidates.length > 0) {
        const results = await Promise.all(
          candidates.map((cand) => fetchDictionaryEntry(cand, mapPosToVi).then((e) => ({ cand, e })))
        );
        const match = results.find((r) => Boolean(r.e));
        if (match) {
          entry = match.e;
          lemma = match.cand;
        }
      }
    }

    const ipa = await fillMissingIpa(cleanWord, lemma, entry, freeDictPromise);
    if (!entry) {
      if (!ipa.phonetic) return null;
      return {
        word: cleanWord,
        phonetic: ipa.phonetic,
        phoneticUk: ipa.phoneticUk,
        phoneticUs: ipa.phoneticUs,
        audioUk: '',
        audioUs: '',
        audioUrl: '',
        meanings: []
      };
    }

    const result = {
      word: entry.word,
      phonetic: ipa.phonetic || entry.phonetic,
      phoneticUk: ipa.phoneticUk,
      phoneticUs: ipa.phoneticUs,
      audioUk: entry.audioUk,
      audioUs: entry.audioUs,
      audioUrl: entry.audioUrl,
      meanings: entry.meanings
    };
    if (lemma) result.lemma = lemma;
    return result;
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
          // Fallback per item below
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
      d.viLoaded = true;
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

  async function fetchAudioAsDataUrl(url, fallbackMime) {
    const resp = await self.VocaSnapIpa.fetchWithTimeout(url, 4500);
    if (!resp.ok) return '';
    const buf = await resp.arrayBuffer();
    if (!buf || buf.byteLength === 0) return '';
    const rawType = (resp.headers.get('content-type') || fallbackMime).split(';')[0].trim();
    const mime = rawType.startsWith('audio/') ? rawType : fallbackMime;
    return `data:${mime};base64,${bufferToBase64(buf)}`;
  }

  async function fetchPronunciationAudio({ text, accent = 'us', audioUrl = '' } = {}) {
    const cleanText = String(text || '').trim();
    const normAccent = accent === 'uk' ? 'uk' : 'us';
    if (!cleanText || cleanText.length > 200) return { ok: false };

    const cacheKey = `${normAccent}:${cleanText.toLowerCase()}`;
    const cached = audioCache.get(cacheKey);
    if (cached) return { ok: true, dataUrl: cached };

    let dataUrl = '';
    if (audioUrl) {
      try { dataUrl = await fetchAudioAsDataUrl(audioUrl, 'audio/mpeg'); } catch { dataUrl = ''; }
    }
    if (!dataUrl) {
      try {
        const tl = normAccent === 'uk' ? 'en-GB' : 'en-US';
        const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${encodeURIComponent(cleanText)}`;
        dataUrl = await fetchAudioAsDataUrl(ttsUrl, 'audio/mpeg');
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
