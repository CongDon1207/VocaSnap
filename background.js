importScripts('background-network.js', 'background-ipa.js', 'background-dict.js', 'shared/meanings.js');

const DEFAULT_SETTINGS = {
  enabled: true,
  triggerMode: 'auto',
  cardMode: 'full',
  disabledDomains: [],
  defaultFolderId: '',
  contextTranslation: true
};

const MAX_FOLDER_NAME = 40;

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

const MAX_CACHE_SIZE = 150;
const lookupCache = new Map();
const inflightDict = new Map();
const pendingBaseMap = new Map();
const inflightSnippets = new Map();
const activeTranslations = new Map();
let cacheLoadPromise = null;
let persistTimer = null;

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
  if (trimmed.length <= maxLen) return [{ text: trimmed, separator: '' }];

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

    const piece = remaining.slice(0, splitAt);
    const tail = remaining.slice(splitAt);
    const separator = piece.match(/\s*$/)[0] + tail.match(/^\s*/)[0];
    chunks.push({ text: piece.trim(), separator });
    remaining = tail.trimStart();
  }

  if (remaining) chunks.push({ text: remaining, separator: '' });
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
      if (terms.length >= 16) break;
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

async function translateViaGoogle(chunk, includeDict, signal) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'auto',
    tl: 'vi',
    q: chunk
  });
  params.append('dt', 't');
  if (includeDict) params.append('dt', 'bd');

  const url = `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
  const data = await VocaSnapNetwork.json(url, 8000, signal);
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error('Dữ liệu dịch không hợp lệ');
  }

  const translation = data[0]
    .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
    .join('')
    .normalize('NFC')
    .trim();

  if (!translation) throw new Error('Empty translation.');
  const detectedLang = typeof data[2] === 'string' ? data[2] : 'en';
  const viDict = includeDict ? parseViDict(data[1]) : [];

  return { translation, detectedLang, viDict };
}

async function translateViaMyMemory(text, signal) {
  if (new TextEncoder().encode(text).length > 500) throw new Error('Text exceeds the fallback limit.');
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|vi`;
  const data = await VocaSnapNetwork.json(url, 8000, signal);
  const translated = data?.responseData?.translatedText;
  const quota = Number(data?.responseStatus) === 429 || String(data?.quotaFinished) === 'true' ||
    /^(?:MYMEMORY WARNING|QUOTA EXCEEDED|DAILY LIMIT EXCEEDED)/i.test(String(translated).trim());
  if (quota) VocaSnapNetwork.pause(url);
  if (quota || Number(data?.responseStatus) !== 200 || typeof translated !== 'string' ||
      !translated.trim() || /^QUERY LENGTH LIMIT/i.test(translated.trim())) {
    throw new Error(quota ? 'Translation quota exceeded.' : 'Invalid fallback translation.');
  }
  return {
    translation: translated.normalize('NFC').trim(),
    detectedLang: 'en',
    viDict: [],
    fallback: true
  };
}

async function translateText(text, signal) {
  const chunks = splitIntoChunks(text, 1400);
  const isSingleChunk = chunks.length === 1;

  try {
    const results = await Promise.all(
      chunks.map((chunk) => translateViaGoogle(chunk.text, isSingleChunk, signal))
    );
    const translation = results
      .map((r, i) => r.translation + chunks[i].separator)
      .join('')
      .trim();

    return {
      translation,
      detectedLang: results[0]?.detectedLang || 'en',
      viDict: isSingleChunk ? results[0]?.viDict || [] : []
    };
  } catch (err) {
    signal?.throwIfAborted();
    if (new TextEncoder().encode(text.trim()).length <= 500) {
      return translateViaMyMemory(text.trim(), signal);
    }
    throw err;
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

async function getFolders() {
  const { folders } = await getStorageData(['folders']);
  return Array.isArray(folders) ? folders : [];
}

function resolveFolderId(folderId, folders) {
  if (typeof folderId !== 'string' || !folderId) return '';
  return folders.some((f) => f.id === folderId) ? folderId : '';
}

function cleanFolderName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').slice(0, MAX_FOLDER_NAME);
}

function generateFolderId() {
  return `f_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

async function handleCreateFolder(rawName) {
  const name = cleanFolderName(rawName);
  if (!name) return { ok: false, error: 'Tên thư mục không được để trống.' };

  const folders = await getFolders();
  const duplicate = folders.find((f) => f.name.toLowerCase() === name.toLowerCase());
  if (duplicate) return { ok: false, error: `Thư mục "${duplicate.name}" đã tồn tại.` };

  const folder = { id: generateFolderId(), name, createdAt: Date.now() };
  const updated = [...folders, folder];
  await chrome.storage.local.set({ folders: updated });
  return { ok: true, folder, folders: updated };
}

async function handleRenameFolder(id, rawName) {
  const name = cleanFolderName(rawName);
  if (!id) return { ok: false, error: 'Thiếu ID thư mục.' };
  if (!name) return { ok: false, error: 'Tên thư mục không được để trống.' };

  const folders = await getFolders();
  if (!folders.some((f) => f.id === id)) return { ok: false, error: 'Không tìm thấy thư mục.' };
  const duplicate = folders.find((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase());
  if (duplicate) return { ok: false, error: `Thư mục "${duplicate.name}" đã tồn tại.` };

  const updated = folders.map((f) => (f.id === id ? { ...f, name } : f));
  await chrome.storage.local.set({ folders: updated });
  return { ok: true, folders: updated };
}

async function handleDeleteFolder(id) {
  if (!id) return { ok: false, error: 'Thiếu ID thư mục.' };
  const [folders, vocabList, settings] = await Promise.all([getFolders(), getVocabList(), getSettings()]);

  const updatedFolders = folders.filter((f) => f.id !== id);
  // Words inside the deleted folder are kept and moved back to "Chưa phân loại"
  const updatedVocab = vocabList.map((v) => (v.folderId === id ? { ...v, folderId: '' } : v));
  const updatedSettings = settings.defaultFolderId === id ? { ...settings, defaultFolderId: '' } : settings;

  await chrome.storage.local.set({
    folders: updatedFolders,
    vocabList: updatedVocab,
    settings: updatedSettings
  });
  return { ok: true, folders: updatedFolders, vocabList: updatedVocab, settings: updatedSettings };
}

const DAY = 86400000;
const CACHE_KEY = 'vocaLookupV2';
let persistWords = true;

async function saveLocal(values) {
  try {
    await chrome.storage.local.set(values);
  } catch (error) {
    if (!/quota/i.test(error.message)) throw error;
    // Reclaim the optional word cache before rejecting a vocabulary write.
    persistWords = false;
    await chrome.storage.local.set({ ...values, [CACHE_KEY]: [] });
  }
}

function readCache(key) {
  const item = lookupCache.get(key);
  if (!item) return undefined;
  if (item.expires && item.expires <= Date.now()) {
    lookupCache.delete(key);
    return undefined;
  }
  return item.value;
}

async function loadCacheArea(area) {
  if (!area) return;
  try {
    const entries = (await area.get([CACHE_KEY]))[CACHE_KEY];
    if (!Array.isArray(entries)) return;
    for (const [key, item] of entries.slice(-MAX_CACHE_SIZE)) {
      if (item && (!item.expires || item.expires > Date.now())) lookupCache.set(key, item);
    }
  } catch {
    // Cache misses must not block lookups.
  }
}

function ensureCacheLoaded() {
  cacheLoadPromise ||= Promise.all([loadCacheArea(chrome.storage.local), loadCacheArea(chrome.storage.session)]);
  return cacheLoadPromise;
}

function scheduleCachePersist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const words = [];
    const session = [];
    let budget = 512 * 1024;
    for (const pair of [...lookupCache].reverse()) {
      const [key, item] = pair;
      if (readCache(key) === undefined) continue;
      if (item.local) {
        const size = new TextEncoder().encode(JSON.stringify(pair)).length;
        if (size > budget) continue;
        budget -= size;
        words.push(pair);
      } else {
        session.push(pair);
      }
    }
    if (persistWords) chrome.storage.local.set({ [CACHE_KEY]: words.reverse() }).catch(() => {});
    chrome.storage.session?.set({ [CACHE_KEY]: session.reverse() }).catch(() => {});
  }, 150);
}

function setCache(key, value, ttl = 0, local = false) {
  lookupCache.delete(key);
  if (lookupCache.size >= MAX_CACHE_SIZE) lookupCache.delete(lookupCache.keys().next().value);
  lookupCache.set(key, { value, local, expires: ttl ? Date.now() + ttl : 0 });
  scheduleCachePersist();
}

function loadEnrichedDict(query, local) {
  const key = 'd:' + query;
  const cached = readCache(key);
  if (cached) return Promise.resolve(cached);
  const existing = inflightDict.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const dict = await VocaSnapDict.fetchDictionary(query, mapPosToVi);
    if (dict?.meanings?.length) {
      await VocaSnapDict.enrichDictionaryWithVi(dict, translateViaGoogle, 2);
    }
    if (dict && !dict.partial) {
      setCache(key, dict, dict.missing ? 600000 : 30 * DAY, local && !dict.missing);
    }
    return dict;
  })().finally(() => {
    inflightDict.delete(key);
  });

  inflightDict.set(key, promise);
  return promise;
}

async function attachVocabMeta(baseResult) {
  const [vocabList, folders, settings] = await Promise.all([getVocabList(), getFolders(), getSettings()]);
  const targetId = normalizeVocabId(baseResult.query);
  const savedMeanings = VocaSnapMeanings.entries(vocabList, baseResult.query)
    .map(({ id, word, viMeaning, note, folderId }) => ({ id, word, viMeaning, note, folderId }));
  const existing = savedMeanings[0];

  return {
    ...baseResult,
    saved: Boolean(existing),
    savedMeanings,
    savedId: existing ? existing.id : targetId,
    savedViMeaning: existing ? existing.viMeaning : '',
    savedNote: existing?.note || '',
    savedFolderId: existing ? resolveFolderId(existing.folderId, folders) : '',
    defaultFolderId: resolveFolderId(settings.defaultFolderId, folders),
    folders
  };
}

function parseQuery(rawText) {
  const trimmedOriginal = (rawText || '').trim();
  if (!trimmedOriginal) return null;
  const strippedWord = stripEdgePunctuation(trimmedOriginal);
  const single = isSingleWord(strippedWord);
  const query = single ? strippedWord : trimmedOriginal;
  const cacheKey = `${single ? 'w' : 's'}:${query}`;
  return { single, query, cacheKey };
}

async function handleLookup(rawText, local) {
  const result = await handleLookupFast(rawText, local);
  if (!result.dictPending) return result;
  const extra = await handleLookupDict(result.query, !result.viDict.length);
  result.dictionary = extra.dictionary;
  if (!result.viDict.length && extra.lemmaViDict) result.viDict = extra.lemmaViDict;
  result.dictPending = false;
  return result;
}

async function handleLookupFast(rawText, local, signal) {
  const parsed = parseQuery(rawText);
  if (!parsed) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  signal?.throwIfAborted();
  const { single, query, cacheKey } = parsed;
  const cached = readCache(cacheKey);
  const dictionary = single ? readCache('d:' + query) : null;
  const pending = single && !dictionary ? loadEnrichedDict(query, local).catch(() => null) : null;
  const [transResult, meta] = await Promise.all([
    cached || translateText(query, signal),
    attachVocabMeta({ query })
  ]);
  signal?.throwIfAborted();
  if (!cached && !transResult.fallback) {
    setCache(cacheKey, transResult, single ? 7 * DAY : 0, single && local);
  }

  // Hand the dictionary promise to phase two, even if it finished first.
  if (pending) {
    if (pendingBaseMap.size >= MAX_CACHE_SIZE) pendingBaseMap.delete(pendingBaseMap.keys().next().value);
    const entry = { dictionary: pending };
    pendingBaseMap.set(cacheKey, entry);
    setTimeout(() => {
      if (pendingBaseMap.get(cacheKey) === entry) pendingBaseMap.delete(cacheKey);
    }, 30000);
  }
  return {
    ...meta, ...transResult, ok: true, mode: single ? 'word' : 'sentence',
    dictionary: dictionary || null,
    dictPending: Boolean(pending || (dictionary?.lemma && !transResult.viDict.length))
  };
}

async function handleLookupDict(rawWord, needLemmaViDict = false) {
  const cleanWord = stripEdgePunctuation((rawWord || '').trim());
  if (!cleanWord) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const cacheKey = `w:${cleanWord}`;
  const pending = pendingBaseMap.get(cacheKey);
  const dictResult = await (pending?.dictionary || loadEnrichedDict(cleanWord, false));
  let lemmaViDict = null;
  let lemmaTranslation = '';

  if (needLemmaViDict && dictResult?.lemma) {
    const lemmaKey = 'w:' + dictResult.lemma;
    const request = readCache(lemmaKey) || pending?.lemmaRequest || translateViaGoogle(dictResult.lemma, true).catch(() => null);
    if (pending) pending.lemmaRequest = request;
    const lemmaTrans = await request;
    if (lemmaTrans && !readCache(lemmaKey)) setCache(lemmaKey, lemmaTrans, 7 * DAY);
    if (lemmaTrans?.viDict?.length) {
      const parts = dictResult.lemmaParts;
      lemmaViDict = parts?.length
        ? lemmaTrans.viDict.filter((group) => parts.includes(group.posEn?.toLowerCase()))
        : lemmaTrans.viDict;
      lemmaTranslation = lemmaTrans.translation || '';
    }
  }

  if (pending && pendingBaseMap.get(cacheKey) === pending) pendingBaseMap.delete(cacheKey);

  return { ok: true, dictionary: dictResult, lemmaViDict, lemmaTranslation };
}

async function handleTranslateSnippet(rawText) {
  const clean = (rawText || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const cacheKey = `ctx:${clean}`;
  const cached = readCache(cacheKey);
  if (typeof cached === 'string') {
    return { ok: true, translation: cached };
  }

  if (!inflightSnippets.has(cacheKey)) {
    const request = translateViaGoogle(clean, false)
      .catch((err) => {
        if (new TextEncoder().encode(clean).length > 500) throw err;
        return translateViaMyMemory(clean);
      })
      .finally(() => inflightSnippets.delete(cacheKey));
    inflightSnippets.set(cacheKey, request);
  }
  const res = await inflightSnippets.get(cacheKey);
  if (!res.fallback) setCache(cacheKey, res.translation);
  return { ok: true, translation: res.translation };
}

function lookupFields(item, extra, context) {
  const dict = extra?.dictionary || item.dictionary;
  const groups = item.viDict?.length ? item.viDict : extra?.lemmaViDict || [];
  const meaning = item.selectedPos
    ? dict?.meanings?.find((m) => m.partOfSpeechVi === item.selectedPos)
    : dict?.meanings?.[0];
  // A part of speech alone cannot distinguish two meanings of the same noun.
  const definitions = meaning?.definitions || [];
  const specific = item.selectedPos || item.customMeaning;
  const term = VocaSnapMeanings.key(item.viMeaning);
  const matched = definitions.find((d) => d.definitionVi && VocaSnapMeanings.key(d.definitionVi) === term);
  const definition = matched || (!specific && definitions.length === 1 ? definitions[0] : null);
  return {
    ...item,
    phonetic: dict?.phonetic,
    phoneticUk: dict?.phoneticUk,
    phoneticUs: dict?.phoneticUs,
    audioUrl: dict?.audioUrl,
    audioUk: dict?.audioUk,
    audioUs: dict?.audioUs,
    partOfSpeech: item.selectedPos || meaning?.partOfSpeechVi || groups[0]?.pos,
    viMeaning: item.viMeaning || extra?.lemmaTranslation,
    viExtra: groups.flatMap((g) => g.terms.slice(0, 3)).slice(0, 8),
    enDefinition: definition?.definition,
    viDefinition: definition?.definitionVi,
    example: definition?.example,
    exampleVi: definition?.exampleVi,
    contextTranslation: item.contextTranslation || context?.translation
  };
}

const pendingSaves = new Map();

async function saveWithDetails(item, onStored) {
  const pending = item?.fromLookup && (item.dictPending || item.contextPending);
  const token = Symbol();
  const initial = await inStorageOrder(async () => {
    const saved = await handleSaveVocab(item?.fromLookup ? lookupFields(item) : item);
    if (saved.ok && !saved.duplicate) {
      pendingSaves.delete(saved.item.id);
      if (pending) pendingSaves.set(saved.item.id, token);
    }
    return saved;
  });
  if (!initial.ok || initial.duplicate || !pending) return initial;

  // The vocabulary write is complete. Optional network requests must not block the controls.
  onStored(initial);
  const { id } = initial.item;
  try {
    // Network I/O never holds the storage queue.
    const [extra, context] = await Promise.all([
      item.dictPending ? handleLookupDict(item.word, !item.viDict?.length).catch(() => null) : null,
      item.contextPending ? handleTranslateSnippet(item.contextSentence).catch(() => null) : null
    ]);
    const details = lookupFields(item, extra, context);
    return await inStorageOrder(async () => {
      const vocabList = await getVocabList();
      const current = vocabList.find((v) => v.id === id);
      if (!current) return { ok: false, error: 'Mục này đã bị xóa.' };
      if (pendingSaves.get(id) === token) {
        const fields = ['phonetic', 'phoneticUk', 'phoneticUs', 'audioUk', 'audioUs', 'partOfSpeech'];
        if (current.viMeaning === initial.item.viMeaning) {
          fields.push('enDefinition', 'viDefinition', 'example', 'exampleVi', 'viMeaning');
        }
        for (const field of fields) {
          if (!current[field] && details[field]) current[field] = details[field];
        }
        if (!current.viExtra.length) current.viExtra = details.viExtra;
        if (current.contextSentence === item.contextSentence && details.contextTranslation) {
          current.contextTranslation ||= details.contextTranslation;
        }
        await saveLocal({ vocabList });
      }
      return { ok: true, item: current, vocabList };
    });
  } finally {
    if (pendingSaves.get(id) === token) pendingSaves.delete(id);
  }
}

async function handleSaveVocab(item) {
  const wordText = (item?.word || '').trim().replace(/\s+/g, ' ');
  if (!wordText) {
    return { ok: false, error: 'Thiếu nội dung từ vựng.' };
  }

  const [vocabList, folders, settings] = await Promise.all([getVocabList(), getFolders(), getSettings()]);
  const baseId = normalizeVocabId(wordText);
  const siblings = VocaSnapMeanings.entries(vocabList, wordText);
  const replacement = item.replaceId && siblings.find((v) => v.id === item.replaceId);
  if (item.replaceId && (!replacement || replacement.viMeaning !== item.previousMeaning)) {
    return { ok: false, error: 'Nghĩa cũ đã thay đổi. Hãy tra lại trước khi thay thế.' };
  }
  const multiple = item.fromLookup && item.isWord !== false && isSingleWord(wordText);
  if (multiple) {
    const duplicate = VocaSnapMeanings.matches(siblings, item.viMeaning);
    if (duplicate) return { ok: true, duplicate: true, item: duplicate, vocabList };
  }
  const id = replacement?.id || (multiple && siblings.length ? baseId + '::' + crypto.randomUUID() : baseId);
  const prev = siblings.find((v) => v.id === id);
  if (!prev && vocabList.some((v) => v.id === id)) {
    return { ok: false, error: 'Không thể lưu vì mã mục đã tồn tại.' };
  }
  const previousMeaning = replacement ? null : prev;
  const contextSentence = (previousMeaning?.contextSentence || item.contextSentence || '').trim();
  const contextTranslation = previousMeaning?.contextTranslation ||
    (contextSentence === item.contextSentence ? item.contextTranslation : '');

  let folderId;
  if (typeof item.folderId === 'string') {
    folderId = item.folderId;
  } else if (prev) {
    folderId = prev.folderId || '';
  } else {
    folderId = settings.defaultFolderId || '';
  }
  folderId = resolveFolderId(folderId, folders);

  const entry = {
    id,
    word: wordText,
    isWord: typeof item.isWord === 'boolean' ? item.isWord : isSingleWord(wordText),
    phonetic: item.phonetic || prev?.phonetic || '',
    phoneticUk: item.phoneticUk || prev?.phoneticUk || '',
    phoneticUs: item.phoneticUs || prev?.phoneticUs || '',
    partOfSpeech: item.partOfSpeech || previousMeaning?.partOfSpeech || '',
    viMeaning: (item.viMeaning || prev?.viMeaning || '').trim(),
    viExtra: Array.isArray(item.viExtra) ? item.viExtra : prev?.viExtra || [],
    enDefinition: item.enDefinition || previousMeaning?.enDefinition || '',
    viDefinition: item.viDefinition || previousMeaning?.viDefinition || '',
    example: item.example || previousMeaning?.example || '',
    exampleVi: item.exampleVi || previousMeaning?.exampleVi || '',
    audioUrl: item.audioUrl || prev?.audioUrl || '',
    audioUk: item.audioUk || prev?.audioUk || '',
    audioUs: item.audioUs || prev?.audioUs || '',
    sourceUrl: previousMeaning?.sourceUrl || item.sourceUrl || '',
    sourceTitle: previousMeaning?.sourceTitle || item.sourceTitle || '',
    contextSentence,
    contextTranslation: (contextTranslation || '').trim(),
    note: typeof item.note === 'string' ? item.note : prev?.note || '',
    mastered: typeof item.mastered === 'boolean' ? item.mastered : prev?.mastered || false,
    folderId,
    createdAt: prev?.createdAt || Date.now()
  };

  const filtered = vocabList.filter((v) => v.id !== id);
  const updated = [entry, ...filtered];
  await saveLocal({ vocabList: updated });

  return { ok: true, item: entry, vocabList: updated };
}

const pendingUndo = new Map();

async function handleRemoveVocab(id, clearAll = false) {
  if (!clearAll && !id) return { ok: false, error: 'Thiếu ID từ vựng.' };
  const vocabList = await getVocabList();
  const index = clearAll ? 0 : vocabList.findIndex((v) => v.id === id);
  if (index < 0) return { ok: true, vocabList };
  const updated = vocabList.slice();
  const removed = updated.splice(index, clearAll ? updated.length : 1);
  await chrome.storage.local.set({ vocabList: updated });
  const token = crypto.randomUUID();
  for (const item of removed) pendingSaves.delete(item.id);
  pendingUndo.set(token, { removed, index });
  setTimeout(() => pendingUndo.delete(token), 6000);
  return { ok: true, vocabList: updated, token };
}

async function undoRemove(snapshot) {
  if (!snapshot) return { ok: false, error: 'Đã hết thời gian hoàn tác.' };
  const [vocabList, folders] = await Promise.all([getVocabList(), getFolders()]);
  const restored = VocaSnapMeanings.missingEntries(vocabList, snapshot.removed)
    .map((v) => ({ ...v, folderId: resolveFolderId(v.folderId, folders) }));
  vocabList.splice(snapshot.index, 0, ...restored);
  await saveLocal({ vocabList });
  return { ok: true, vocabList, folders };
}

async function handleUpdateVocab(id, patch) {
  if (!id) return { ok: false, error: 'Thiếu ID từ vựng.' };
  const vocabList = await getVocabList();
  const folders = typeof patch?.folderId === 'string' ? await getFolders() : null;
  const current = vocabList.find((v) => v.id === id);
  const edit = typeof patch?.viMeaning === 'string' && patch.viMeaning.trim() !== current?.viMeaning;
  if (current && edit) {
    const others = VocaSnapMeanings.entries(vocabList, current.word).filter((v) => v.id !== id);
    if (!patch.viMeaning.trim() || VocaSnapMeanings.matches(others, patch.viMeaning)) {
      return { ok: false, error: 'Nghĩa này đã có trong sổ hoặc đang để trống.' };
    }
  }
  let updatedItem = null;
  const updated = vocabList.map((v) => {
    if (v.id !== id) return v;
    updatedItem = {
      ...v,
      ...(typeof patch?.mastered === 'boolean' ? { mastered: patch.mastered } : {}),
      ...(edit ? { viMeaning: patch.viMeaning.trim(), enDefinition: '', viDefinition: '', example: '', exampleVi: '' } : {}),
      ...(typeof patch?.note === 'string' ? { note: patch.note } : {}),
      ...(folders ? { folderId: resolveFolderId(patch.folderId, folders) } : {})
    };
    return updatedItem;
  });

  if (!updatedItem) {
    return { ok: false, error: 'Không tìm thấy từ vựng.' };
  }

  await saveLocal({ vocabList: updated });
  return { ok: true, item: updatedItem, vocabList: updated };
}

function validateBackup(backup) {
  const invalid = () => { throw new Error('Bản sao lưu VocaSnap không hợp lệ. Chưa nhập dữ liệu.'); };
  if (backup?.format !== 'VocaSnap' || backup.version !== 1 ||
      !Array.isArray(backup.vocabList) || !Array.isArray(backup.folders)) invalid();

  const folderIds = new Set();
  for (const folder of backup.folders) {
    if (typeof folder?.id !== 'string' || !folder.id || folderIds.has(folder.id) ||
        typeof folder.name !== 'string' || !cleanFolderName(folder.name) ||
        !Number.isFinite(folder.createdAt)) invalid();
    folderIds.add(folder.id);
  }
  const stringFields = [
    'id', 'word', 'phonetic', 'phoneticUk', 'phoneticUs', 'partOfSpeech', 'viMeaning',
    'enDefinition', 'viDefinition', 'example', 'exampleVi', 'sourceUrl', 'sourceTitle',
    'contextSentence', 'contextTranslation', 'note', 'folderId', 'audioUrl', 'audioUk', 'audioUs'
  ];
  return backup.vocabList.map((entry) => {
    if (typeof entry?.word !== 'string' || !entry.word.trim() ||
        typeof entry.id !== 'string' || typeof entry.viMeaning !== 'string' ||
        typeof entry.mastered !== 'boolean' || typeof entry.isWord !== 'boolean' ||
        !Number.isFinite(entry.createdAt) || !Array.isArray(entry.viExtra) ||
        !entry.viExtra.every((v) => typeof v === 'string') ||
        (entry.folderId && !folderIds.has(entry.folderId))) invalid();
    const baseId = normalizeVocabId(entry.word);
    if (entry.id !== baseId && (!entry.isWord || !isSingleWord(entry.word) ||
        !entry.id.startsWith(baseId + '::') ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(entry.id.slice(baseId.length + 2)))) invalid();
    const { mastered, isWord, createdAt, viExtra } = entry;
    const item = { mastered, isWord, createdAt, viExtra };
    for (const field of stringFields) {
      if (entry[field] !== undefined && typeof entry[field] !== 'string') invalid();
      item[field] = entry[field] || '';
    }
    for (const field of ['audioUrl', 'audioUk', 'audioUs']) {
      if (item[field] && !/^https:\/\/api\.dictionaryapi\.dev\//i.test(item[field])) item[field] = '';
    }
    return item;
  });
}

async function importBackup(backup) {
  const entries = validateBackup(backup);
  const [vocabList, folders] = await Promise.all([getVocabList(), getFolders()]);
  const byName = new Map(folders.map((f) => [f.name.toLowerCase(), f]));
  const folderIds = new Map();
  for (const source of backup.folders) {
    const name = cleanFolderName(source.name);
    let target = byName.get(name.toLowerCase());
    if (!target) {
      target = { id: generateFolderId(), name, createdAt: source.createdAt };
      folders.push(target);
      byName.set(name.toLowerCase(), target);
    }
    folderIds.set(source.id, target.id);
  }
  const before = vocabList.length;
  for (const item of VocaSnapMeanings.missingEntries(vocabList, entries)) {
    item.folderId = folderIds.get(item.folderId) || '';
    vocabList.push(item);
  }
  await saveLocal({ vocabList, folders });
  return { ok: true, vocabList, folders, added: vocabList.length - before };
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await getStorageData(['settings', 'vocabList', 'folders']);
  if (!current.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (!Array.isArray(current.vocabList)) {
    await chrome.storage.local.set({ vocabList: [] });
  }
  if (!Array.isArray(current.folders)) {
    await chrome.storage.local.set({ folders: [] });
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
    { frameId: info.frameId ?? 0 },
    () => {
      // Ignore errors on restricted pages such as chrome:// or Chrome Web Store
      void chrome.runtime.lastError;
    }
  );
});

// Keep writes and vocabulary snapshots in order across tabs and popup lifetimes.
const orderedStorageMessages = new Set([
  'REMOVE_VOCAB', 'UPDATE_VOCAB', 'CLEAR_VOCAB', 'UNDO_REMOVE',
  'CREATE_FOLDER', 'RENAME_FOLDER', 'DELETE_FOLDER', 'UPDATE_SETTINGS',
  'GET_VOCAB', 'GET_FOLDERS', 'IMPORT_BACKUP'
]);
let storageQueue = Promise.resolve();

const activeSaves = new Set();

function inStorageOrder(task) {
  const result = storageQueue.then(task, task);
  storageQueue = result.catch(() => {});
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const local = !sender.tab?.incognito && !chrome.extension?.inIncognitoContext;
  // Claim the snapshot before waiting for any earlier write.
  const snapshot = message?.type === 'UNDO_REMOVE' ? pendingUndo.get(message.token) : null;
  if (snapshot) pendingUndo.delete(message.token);
  const dispatch = async () => {
    try {
      switch (message?.type) {
        case 'LOOKUP': {
          const result = await handleLookup(message.text, local);
          sendResponse(result);
          break;
        }
        case 'LOOKUP_FAST': {
          const client = sender.documentId;
          const controller = new AbortController();
          if (client) {
            activeTranslations.get(client)?.abort();
            activeTranslations.set(client, controller);
          }
          try {
            sendResponse(await handleLookupFast(message.text, local, controller.signal));
          } finally {
            if (activeTranslations.get(client) === controller) activeTranslations.delete(client);
          }
          break;
        }
        case 'LOOKUP_DICT': {
          const result = await handleLookupDict(message.word, Boolean(message.needLemmaViDict));
          sendResponse(result);
          break;
        }
        case 'TRANSLATE_TEXT': {
          const result = await handleTranslateSnippet(message.text);
          sendResponse(result);
          break;
        }
        case 'TRANSLATE_BATCH': {
          const texts = Array.isArray(message.texts) ? message.texts : [];
          const translations = await VocaSnapDict.translateBatchLines(texts, translateViaGoogle);
          sendResponse({ ok: true, translations });
          break;
        }
        case 'FETCH_AUDIO': {
          const result = await VocaSnapDict.fetchPronunciationAudio(message);
          sendResponse(result);
          break;
        }
        case 'SAVE_VOCAB': {
          let confirmed = false;
          const job = saveWithDetails(message.item, (initial) => {
            confirmed = true;
            sendResponse(initial);
          });
          activeSaves.add(job);
          try {
            const result = await job;
            if (!confirmed) sendResponse(result);
          } catch (error) {
            if (!confirmed) throw error;
            console.warn('Could not add optional lookup details.', error.message);
          } finally {
            activeSaves.delete(job);
          }
          break;
        }
        case 'REMOVE_VOCAB': {
          const result = await handleRemoveVocab(message.id);
          sendResponse(result);
          break;
        }
        case 'GET_VOCAB': {
          const [vocabList, folders] = await Promise.all([getVocabList(), getFolders()]);
          sendResponse({ ok: true, vocabList, folders });
          break;
        }
        case 'GET_FOLDERS': {
          const folders = await getFolders();
          sendResponse({ ok: true, folders });
          break;
        }
        case 'CREATE_FOLDER': {
          sendResponse(await handleCreateFolder(message.name));
          break;
        }
        case 'RENAME_FOLDER': {
          sendResponse(await handleRenameFolder(message.id, message.name));
          break;
        }
        case 'DELETE_FOLDER': {
          sendResponse(await handleDeleteFolder(message.id));
          break;
        }
        case 'UPDATE_VOCAB': {
          const result = await handleUpdateVocab(message.id, message.patch);
          sendResponse(result);
          break;
        }
        case 'CLEAR_VOCAB': {
          sendResponse(await handleRemoveVocab(null, true));
          break;
        }
        case 'UNDO_REMOVE': {
          sendResponse(await undoRemove(snapshot));
          break;
        }
        case 'EXPORT_BACKUP': {
          await Promise.allSettled([...activeSaves]);
          const { vocabList = [], folders = [] } = await inStorageOrder(() => getStorageData(['vocabList', 'folders']));
          sendResponse({ ok: true, backup: { format: 'VocaSnap', version: 1, vocabList, folders } });
          break;
        }
        case 'IMPORT_BACKUP': {
          sendResponse(await importBackup(message.backup));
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
  };

  if (orderedStorageMessages.has(message?.type)) {
    void inStorageOrder(dispatch);
  } else {
    void dispatch();
  }

  return true;
});
