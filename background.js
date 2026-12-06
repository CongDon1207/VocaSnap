importScripts('background-ipa.js', 'background-dict.js');

const DEFAULT_SETTINGS = {
  enabled: true,
  triggerMode: 'auto',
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
let cacheLoaded = false;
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

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  if (cacheLoadPromise) return cacheLoadPromise;
  cacheLoadPromise = (async () => {
    try {
      if (chrome?.storage?.session) {
        const stored = await chrome.storage.session.get(['lookupCacheEntries']);
        const entries = stored?.lookupCacheEntries;
        if (Array.isArray(entries)) {
          for (const entry of entries) {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && !lookupCache.has(entry[0])) {
              lookupCache.set(entry[0], entry[1]);
            }
          }
        }
      }
    } catch {
      // Ignore unavailable session storage
    } finally {
      cacheLoaded = true;
    }
  })();
  return cacheLoadPromise;
}

function scheduleCachePersist() {
  if (!chrome?.storage?.session) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      chrome.storage.session
        .set({ lookupCacheEntries: Array.from(lookupCache.entries()).slice(-MAX_CACHE_SIZE) })
        .catch(() => {});
    } catch {
      // Ignore storage quota or shutdown errors
    }
  }, 150);
}

function setCache(key, value) {
  if (lookupCache.has(key)) {
    lookupCache.delete(key);
  } else if (lookupCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = lookupCache.keys().next().value;
    lookupCache.delete(oldestKey);
  }
  lookupCache.set(key, value);
  scheduleCachePersist();
}

function loadEnrichedDict(query) {
  const key = query.toLowerCase();
  const existing = inflightDict.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const dict = await VocaSnapDict.fetchDictionary(query, mapPosToVi);
    if (dict?.meanings?.length) {
      await VocaSnapDict.enrichDictionaryWithVi(dict, translateViaGoogle, 2);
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
  const existing = vocabList.find((item) => item.id === targetId);

  return {
    ...baseResult,
    saved: Boolean(existing),
    savedId: existing ? existing.id : targetId,
    savedViMeaning: existing ? existing.viMeaning : '',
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
  const cacheKey = `${single ? 'w' : 's'}:${single ? query.toLowerCase() : query}`;
  return { single, query, cacheKey };
}

async function handleLookup(rawText) {
  const parsed = parseQuery(rawText);
  if (!parsed) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const { single, query, cacheKey } = parsed;

  let baseResult = lookupCache.get(cacheKey);
  if (!baseResult) {
    const [transResult, dictResult] = await Promise.all([
      translateText(query),
      single ? loadEnrichedDict(query) : Promise.resolve(null)
    ]);

    if (single && transResult.viDict.length === 0 && dictResult?.lemma) {
      const lemmaTrans = await translateViaGoogle(dictResult.lemma, true).catch(() => null);
      if (lemmaTrans?.viDict?.length) {
        transResult.viDict = lemmaTrans.viDict;
        if (!transResult.translation) transResult.translation = lemmaTrans.translation;
      }
    }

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

  return attachVocabMeta(baseResult);
}

async function handleLookupFast(rawText) {
  const parsed = parseQuery(rawText);
  if (!parsed) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const { single, query, cacheKey } = parsed;

  const cached = lookupCache.get(cacheKey);
  if (cached) {
    const res = await attachVocabMeta(cached);
    return { ...res, dictPending: false };
  }

  // Fire dictionary + IPA + Vi-definition pipeline in parallel without awaiting it in Phase 1
  if (single) void loadEnrichedDict(query).catch(() => null);

  const [transResult, meta] = await Promise.all([
    translateText(query),
    attachVocabMeta({ query })
  ]);

  const baseResult = {
    ok: true,
    mode: single ? 'word' : 'sentence',
    query,
    translation: transResult.translation,
    detectedLang: transResult.detectedLang,
    viDict: transResult.viDict,
    dictionary: null
  };

  if (single) {
    pendingBaseMap.set(cacheKey, baseResult);
    return { ...meta, ...baseResult, dictPending: true };
  }

  setCache(cacheKey, baseResult);
  return { ...meta, ...baseResult, dictPending: false };
}

async function handleLookupDict(rawWord, needLemmaViDict = false) {
  const cleanWord = stripEdgePunctuation((rawWord || '').trim());
  if (!cleanWord) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const cacheKey = `w:${cleanWord.toLowerCase()}`;
  const cached = lookupCache.get(cacheKey);
  if (cached && cached.dictionary !== undefined) {
    return { ok: true, dictionary: cached.dictionary, lemmaViDict: null, lemmaTranslation: '' };
  }

  const dictResult = await loadEnrichedDict(cleanWord);
  let lemmaViDict = null;
  let lemmaTranslation = '';

  if (needLemmaViDict && dictResult?.lemma) {
    const lemmaTrans = await translateViaGoogle(dictResult.lemma, true).catch(() => null);
    if (lemmaTrans?.viDict?.length) {
      lemmaViDict = lemmaTrans.viDict;
      lemmaTranslation = lemmaTrans.translation || '';
    }
  }

  const pendingBase = pendingBaseMap.get(cacheKey);
  if (pendingBase) {
    pendingBaseMap.delete(cacheKey);
    const fullEntry = {
      ...pendingBase,
      dictionary: dictResult,
      ...(lemmaViDict && (!pendingBase.viDict || pendingBase.viDict.length === 0)
        ? { viDict: lemmaViDict, translation: pendingBase.translation || lemmaTranslation }
        : {})
    };
    setCache(cacheKey, fullEntry);
  }

  return { ok: true, dictionary: dictResult, lemmaViDict, lemmaTranslation };
}

async function handleTranslateSnippet(rawText) {
  const clean = (rawText || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { ok: false, error: 'Văn bản trống.' };

  await ensureCacheLoaded();
  const cacheKey = `ctx:${clean}`;
  const cached = lookupCache.get(cacheKey);
  if (typeof cached === 'string') {
    return { ok: true, translation: cached };
  }

  let res;
  try {
    res = await translateViaGoogle(clean, false);
  } catch (err) {
    if (clean.length <= 450) {
      res = await translateViaMyMemory(clean);
    } else {
      throw err;
    }
  }

  setCache(cacheKey, res.translation);
  return { ok: true, translation: res.translation };
}

async function handleSaveVocab(item) {
  const wordText = (item?.word || '').trim().replace(/\s+/g, ' ');
  if (!wordText) {
    return { ok: false, error: 'Thiếu nội dung từ vựng.' };
  }

  const id = normalizeVocabId(wordText);
  const [vocabList, folders, settings] = await Promise.all([getVocabList(), getFolders(), getSettings()]);
  const existingIndex = vocabList.findIndex((v) => v.id === id);
  const prev = existingIndex >= 0 ? vocabList[existingIndex] : null;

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
    partOfSpeech: item.partOfSpeech || prev?.partOfSpeech || '',
    viMeaning: (item.viMeaning || prev?.viMeaning || '').trim(),
    viExtra: Array.isArray(item.viExtra) ? item.viExtra : prev?.viExtra || [],
    enDefinition: item.enDefinition || prev?.enDefinition || '',
    viDefinition: item.viDefinition || prev?.viDefinition || '',
    example: item.example || prev?.example || '',
    exampleVi: item.exampleVi || prev?.exampleVi || '',
    audioUrl: item.audioUrl || prev?.audioUrl || '',
    audioUk: item.audioUk || prev?.audioUk || '',
    audioUs: item.audioUs || prev?.audioUs || '',
    sourceUrl: item.sourceUrl || prev?.sourceUrl || '',
    sourceTitle: item.sourceTitle || prev?.sourceTitle || '',
    contextSentence: (typeof item.contextSentence === 'string' ? item.contextSentence : prev?.contextSentence || '').trim(),
    contextTranslation: (typeof item.contextTranslation === 'string' ? item.contextTranslation : prev?.contextTranslation || '').trim(),
    note: typeof item.note === 'string' ? item.note : prev?.note || '',
    mastered: typeof item.mastered === 'boolean' ? item.mastered : prev?.mastered || false,
    folderId,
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
  const folders = typeof patch?.folderId === 'string' ? await getFolders() : null;
  let updatedItem = null;
  const updated = vocabList.map((v) => {
    if (v.id !== id) return v;
    updatedItem = {
      ...v,
      ...(typeof patch?.mastered === 'boolean' ? { mastered: patch.mastered } : {}),
      ...(typeof patch?.viMeaning === 'string' ? { viMeaning: patch.viMeaning.trim() } : {}),
      ...(typeof patch?.note === 'string' ? { note: patch.note } : {}),
      ...(folders ? { folderId: resolveFolderId(patch.folderId, folders) } : {})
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
        case 'LOOKUP_FAST': {
          const result = await handleLookupFast(message.text);
          sendResponse(result);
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
