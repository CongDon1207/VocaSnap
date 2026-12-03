const DEFAULT_SETTINGS = {
  enabled: true,
  triggerMode: 'auto',
  disabledDomains: []
};

const POS_VI_MAP = {
  noun: 'Danh từ',
  verb: 'Động từ',
  adjective: 'Tính từ',
  adverb: 'Trạng từ',
  preposition: 'Giới từ',
  conjunction: 'Liên từ',
  pronoun: 'Đại từ',
  interjection: 'Thán từ',
  exclamation: 'Thán từ',
  abbreviation: 'Từ viết tắt',
  determiner: 'Từ hạn định',
  article: 'Mạo từ',
  prefix: 'Tiền tố',
  suffix: 'Hậu tố',
  phrasal_verb: 'Cụm động từ',
  'phrasal verb': 'Cụm động từ',
  idiom: 'Thành ngữ'
};

const MAX_CACHE_SIZE = 100;
const lookupCache = new Map();

function mapPosToVi(pos) {
  if (!pos || typeof pos !== 'string') return '';
  const key = pos.trim().toLowerCase();
  return POS_VI_MAP[key] || pos.trim();
}

function stripEdgePunctuation(text) {
  return (text || '')
    .trim()
    .replace(/^[\s"'“”‘’()\[\]{}<>,.;:!?]+|[\s"'“”‘’()\[\]{}<>,.;:!?]+$/g, '');
}

function isSingleWord(text) {
  const cleaned = stripEdgePunctuation(text);
  return cleaned.length > 0 && cleaned.length <= 40 && /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/.test(cleaned);
}

function normalizeVocabId(text) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function splitIntoChunks(text, maxLen = 1400) {
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return [trimmed];

  const chunks = [];
  let remaining = trimmed;

  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen);
    let splitAt = -1;

    // Prefer splitting at newline or sentence punctuation
    const newlineIdx = slice.lastIndexOf('\n');
    if (newlineIdx > maxLen * 0.4) {
      splitAt = newlineIdx + 1;
    } else {
      const sentenceMatches = [...slice.matchAll(/[.!?。！？]+(?:\s+|$)/g)];
      if (sentenceMatches.length > 0) {
        const last = sentenceMatches[sentenceMatches.length - 1];
        if (last.index > maxLen * 0.35) {
          splitAt = last.index + last[0].length;
        }
      }
    }

    // Fallback to last whitespace
    if (splitAt <= 0) {
      const spaceIdx = slice.lastIndexOf(' ');
      splitAt = spaceIdx > maxLen * 0.3 ? spaceIdx + 1 : maxLen;
    }

    const piece = remaining.slice(0, splitAt).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

function parseViDict(rawDict) {
  if (!Array.isArray(rawDict)) return [];
  const result = [];

  for (const group of rawDict) {
    if (!Array.isArray(group) || group.length < 2) continue;
    const posEn = typeof group[0] === 'string' ? group[0].trim() : '';
    const rawTerms = Array.isArray(group[1]) ? group[1] : [];
    const seen = new Set();
    const terms = [];

    for (const term of rawTerms) {
      if (typeof term !== 'string') continue;
      const clean = term.normalize('NFC').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        terms.push(clean);
      }
      if (terms.length >= 6) break;
    }

    if (terms.length > 0) {
      result.push({
        pos: mapPosToVi(posEn),
        posEn,
        terms
      });
    }
  }

  return result;
}

async function translateViaGoogle(chunk, includeDict) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: 'vi',
    q: chunk
  });
  params.append('dt', 't');
  if (includeDict) params.append('dt', 'bd');

  const url = `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Google Translate HTTP ${resp.status}`);
  }
  const data = await resp.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Dữ liệu dịch không hợp lệ');
  }

  const translation = data[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
    .normalize('NFC')
    .trim();

  const detectedLang = typeof data[2] === 'string' ? data[2] : 'en';
  const viDict = includeDict ? parseViDict(data[1]) : [];

  return { translation, detectedLang, viDict };
}

async function translateViaMyMemory(text) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|vi`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`MyMemory HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const translated = data?.responseData?.translatedText;
  if (!translated || typeof translated !== 'string') {
    throw new Error('Không thể dịch văn bản');
  }
  return {
    translation: translated.normalize('NFC').trim(),
    detectedLang: 'en',
    viDict: []
  };
}

async function translateText(text) {
  const chunks = splitIntoChunks(text, 1400);
  const isSingleChunk = chunks.length === 1;

  try {
    const results = await Promise.all(
      chunks.map((chunk) => translateViaGoogle(chunk, isSingleChunk))
    );
    const translation = results
      .map((r) => r.translation)
      .filter(Boolean)
      .join('\n')
      .trim();

    return {
      translation,
      detectedLang: results[0]?.detectedLang || 'en',
      viDict: isSingleChunk ? results[0]?.viDict || [] : []
    };
  } catch (err) {
    if (text.trim().length <= 450) {
      return await translateViaMyMemory(text.trim());
    }
    throw err;
  }
}

async function fetchDictionary(word) {
  try {
    const cleanWord = word.trim().replace(/’/g, "'").toLowerCase();
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord)}`;
    const resp = await fetch(url);
    if (!resp.ok) return null;

    const entries = await resp.json();
    if (!Array.isArray(entries) || entries.length === 0) return null;

    let phonetic = '';
    let audioUs = '';
    let audioAny = '';

    for (const entry of entries) {
      if (!phonetic && typeof entry.phonetic === 'string' && entry.phonetic.trim()) {
        phonetic = entry.phonetic.trim();
      }
      if (Array.isArray(entry.phonetics)) {
        for (const p of entry.phonetics) {
          if (!phonetic && typeof p?.text === 'string' && p.text.trim()) {
            phonetic = p.text.trim();
          }
          if (typeof p?.audio === 'string' && p.audio.trim()) {
            let audio = p.audio.trim();
            if (audio.startsWith('//')) audio = `https:${audio}`;
            if (!audioAny) audioAny = audio;
            if (!audioUs && /-us\./i.test(audio)) audioUs = audio;
          }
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
              .slice(0, 2)
              .map((d) => ({
                definition: d.definition.trim(),
                example: typeof d.example === 'string' ? d.example.trim() : ''
              }))
          : [];

        if (defs.length === 0) continue;

        seenPos.add(pos);
        const synonyms = Array.isArray(m.synonyms)
          ? m.synonyms.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5)
          : [];

        meanings.push({
          partOfSpeech: pos,
          partOfSpeechVi: mapPosToVi(pos),
          definitions: defs,
          synonyms
        });

        if (meanings.length >= 3) break;
      }
      if (meanings.length >= 3) break;
    }

    return {
      word: entries[0]?.word || cleanWord,
      phonetic,
      audioUrl: audioUs || audioAny,
      meanings
    };
  } catch {
    return null;
  }
}

async function getStorageData(keys) {
  return await chrome.storage.local.get(keys);
}

async function getVocabList() {
  const { vocabList } = await getStorageData(['vocabList']);
  return Array.isArray(vocabList) ? vocabList : [];
}

async function getSettings() {
  const { settings } = await getStorageData(['settings']);
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

function setCache(key, value) {
  if (lookupCache.has(key)) {
    lookupCache.delete(key);
  } else if (lookupCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = lookupCache.keys().next().value;
    lookupCache.delete(oldestKey);
  }
  lookupCache.set(key, value);
}

async function handleLookup(rawText) {
  const trimmedOriginal = (rawText || '').trim();
  if (!trimmedOriginal) {
    return { ok: false, error: 'Văn bản trống.' };
  }

  const strippedWord = stripEdgePunctuation(trimmedOriginal);
  const single = isSingleWord(strippedWord);
  const query = single ? strippedWord : trimmedOriginal;
  const cacheKey = `${single ? 'w' : 's'}:${single ? query.toLowerCase() : query}`;

  let baseResult = lookupCache.get(cacheKey);
  if (!baseResult) {
    const [transResult, dictResult] = await Promise.all([
      translateText(query),
      single ? fetchDictionary(query) : Promise.resolve(null)
    ]);

    baseResult = {
      ok: true,
      mode: single ? 'word' : 'sentence',
      query,
      translation: transResult.translation,
      detectedLang: transResult.detectedLang,
      viDict: transResult.viDict,
      dictionary: dictResult
    };
    setCache(cacheKey, baseResult);
  }

  const vocabList = await getVocabList();
  const targetId = normalizeVocabId(baseResult.query);
  const existing = vocabList.find((item) => item.id === targetId);

  return {
    ...baseResult,
    saved: Boolean(existing),
    savedId: existing ? existing.id : targetId
  };
}

async function handleSaveVocab(item) {
  const wordText = (item?.word || '').trim().replace(/\s+/g, ' ');
  if (!wordText) {
    return { ok: false, error: 'Thiếu nội dung từ vựng.' };
  }

  const id = normalizeVocabId(wordText);
  const vocabList = await getVocabList();
  const existingIndex = vocabList.findIndex((v) => v.id === id);
  const prev = existingIndex >= 0 ? vocabList[existingIndex] : null;

  const entry = {
    id,
    word: wordText,
    isWord: typeof item.isWord === 'boolean' ? item.isWord : isSingleWord(wordText),
    phonetic: item.phonetic || prev?.phonetic || '',
    partOfSpeech: item.partOfSpeech || prev?.partOfSpeech || '',
    viMeaning: (item.viMeaning || prev?.viMeaning || '').trim(),
    viExtra: Array.isArray(item.viExtra) ? item.viExtra : prev?.viExtra || [],
    enDefinition: item.enDefinition || prev?.enDefinition || '',
    example: item.example || prev?.example || '',
    audioUrl: item.audioUrl || prev?.audioUrl || '',
    sourceUrl: item.sourceUrl || prev?.sourceUrl || '',
    sourceTitle: item.sourceTitle || prev?.sourceTitle || '',
    note: typeof item.note === 'string' ? item.note : prev?.note || '',
    mastered: typeof item.mastered === 'boolean' ? item.mastered : prev?.mastered || false,
    createdAt: prev?.createdAt || Date.now()
  };

  const filtered = vocabList.filter((v) => v.id !== id);
  const updated = [entry, ...filtered];
  await chrome.storage.local.set({ vocabList: updated });

  return { ok: true, item: entry, vocabList: updated };
}

async function handleRemoveVocab(id) {
  if (!id) return { ok: false, error: 'Thiếu ID từ vựng.' };
  const vocabList = await getVocabList();
  const updated = vocabList.filter((v) => v.id !== id);
  await chrome.storage.local.set({ vocabList: updated });
  return { ok: true, vocabList: updated };
}

async function handleUpdateVocab(id, patch) {
  if (!id) return { ok: false, error: 'Thiếu ID từ vựng.' };
  const vocabList = await getVocabList();
  let updatedItem = null;
  const updated = vocabList.map((v) => {
    if (v.id !== id) return v;
    updatedItem = {
      ...v,
      ...(typeof patch?.mastered === 'boolean' ? { mastered: patch.mastered } : {}),
      ...(typeof patch?.note === 'string' ? { note: patch.note } : {})
    };
    return updatedItem;
  });

  if (!updatedItem) {
    return { ok: false, error: 'Không tìm thấy từ vựng.' };
  }

  await chrome.storage.local.set({ vocabList: updated });
  return { ok: true, item: updatedItem, vocabList: updated };
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await getStorageData(['settings', 'vocabList']);
  if (!current.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (!Array.isArray(current.vocabList)) {
    await chrome.storage.local.set({ vocabList: [] });
  }

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'vocasnap-lookup',
      title: 'Tra từ / Dịch tiếng Việt: "%s"',
      contexts: ['selection']
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== 'vocasnap-lookup' || !info.selectionText || !tab?.id) return;
  chrome.tabs.sendMessage(
    tab.id,
    { type: 'CONTEXT_LOOKUP', text: info.selectionText },
    () => {
      // Ignore errors on restricted pages such as chrome:// or Chrome Web Store
      void chrome.runtime.lastError;
    }
  );
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message?.type) {
        case 'LOOKUP': {
          const result = await handleLookup(message.text);
          sendResponse(result);
          break;
        }
        case 'SAVE_VOCAB': {
          const result = await handleSaveVocab(message.item);
          sendResponse(result);
          break;
        }
        case 'REMOVE_VOCAB': {
          const result = await handleRemoveVocab(message.id);
          sendResponse(result);
          break;
        }
        case 'GET_VOCAB': {
          const vocabList = await getVocabList();
          sendResponse({ ok: true, vocabList });
          break;
        }
        case 'UPDATE_VOCAB': {
          const result = await handleUpdateVocab(message.id, message.patch);
          sendResponse(result);
          break;
        }
        case 'CLEAR_VOCAB': {
          await chrome.storage.local.set({ vocabList: [] });
          sendResponse({ ok: true, vocabList: [] });
          break;
        }
        case 'GET_SETTINGS': {
          const settings = await getSettings();
          sendResponse({ ok: true, settings });
          break;
        }
        case 'UPDATE_SETTINGS': {
          const current = await getSettings();
          const merged = { ...current, ...(message.settings || {}) };
          await chrome.storage.local.set({ settings: merged });
          sendResponse({ ok: true, settings: merged });
          break;
        }
        default:
          sendResponse({ ok: false, error: 'Lệnh không hợp lệ.' });
      }
    } catch (err) {
      sendResponse({
        ok: false,
        error: err?.message || 'Đã xảy ra lỗi khi kết nối dịch vụ.'
      });
    }
  })();

  return true;
});
