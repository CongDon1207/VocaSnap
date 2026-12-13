(() => {
  if (window.__VOCASNAP_LOADED__) return;
  window.__VOCASNAP_LOADED__ = true;

  const VIETNAMESE_DIACRITIC_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  const VIETNAMESE_DIACRITIC_GLOBAL_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi;

  let settings = {
    enabled: true,
    triggerMode: 'auto',
    disabledDomains: [],
    contextTranslation: true,
    cardMode: 'full'
  };

  let host = null;
  let shadow = null;
  let container = null;
  const panel = window.createVocaSnapPanel(el, ensureShadowRoot, positionElement, clearOverlay);
  let currentAnchorRect = null;
  let lastMousePos = { x: window.innerWidth / 2, y: 120 };
  let mouseUpTimer = null;

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs && typeof attrs === 'object') {
      for (const [key, val] of Object.entries(attrs)) {
        if (val === undefined || val === null || val === false) continue;
        if (key === 'className') {
          node.className = val;
        } else if (key === 'text') {
          node.textContent = String(val);
        } else if (key === 'on' && typeof val === 'object') {
          for (const [evt, fn] of Object.entries(val)) {
            if (typeof fn === 'function') node.addEventListener(evt, fn);
          }
        } else if (key === 'dataset' && typeof val === 'object') {
          for (const [dk, dv] of Object.entries(val)) {
            node.dataset[dk] = String(dv);
          }
        } else if (key === 'disabled') {
          node.disabled = Boolean(val);
        } else {
          node.setAttribute(key, String(val));
        }
      }
    }
    for (const child of children.flat(Infinity)) {
      if (child === undefined || child === null || child === false) continue;
      node.append(typeof child === 'string' || typeof child === 'number' ? String(child) : child);
    }
    return node;
  }

  function stripEdgePunctuation(text) {
    return (text || '')
      .trim()
      .replace(/^[\s"'“”‘’()\[\]{}<>,.;:!?]+|[\s"'“”‘’()\[\]{}<>,.;:!?]+$/g, '');
  }

  function ensureShadowRoot() {
    if (!host || !document.documentElement.contains(host)) {
      host = document.createElement('div');
      host.id = 'vocasnap-shadow-host';
      // The panel can contain private notes from the vocabulary list.
      shadow = host.attachShadow({ mode: 'closed' });

      const styleEl = document.createElement('style');
      styleEl.textContent = window.__VOCASNAP_STYLES__ || '';
      shadow.appendChild(styleEl);

      container = document.createElement('div');
      container.className = 'vocasnap-layer';
      shadow.appendChild(container);

      document.documentElement.appendChild(host);
    }
    return container;
  }

  function clearOverlay() {
    clearTimeout(mouseUpTimer);
    panel.reset();
    if (container) {
      container.replaceChildren();
    }
  }

  function isDomainDisabled() {
    const hostname = window.location.hostname;
    if (!hostname || !Array.isArray(settings.disabledDomains)) return false;
    return settings.disabledDomains.includes(hostname);
  }

  function isEditableTarget(target) {
    const node = target && target.nodeType === Node.TEXT_NODE ? target.parentElement : target;
    if (!node || !(node instanceof Element)) return false;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (node.isContentEditable) return true;
    return Boolean(node.closest('[contenteditable="true"], [contenteditable=""], [role="textbox"]'));
  }

  function shouldAutoLookup(rawText) {
    const text = (rawText || '').trim();
    if (!text || text.length > 5000) return false;
    if (!/[a-zA-Z]/.test(text)) return false;

    const isWord = /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/.test(text);
    if (isWord) return true;

    const words = text.split(/\s+/);
    if (words.length === 1 && VIETNAMESE_DIACRITIC_RE.test(text)) {
      return false;
    }

    const letters = text.match(/[a-zA-Z\u00C0-\u1EF9]/g) || [];
    if (letters.length === 0) return false;
    const viMatches = text.match(VIETNAMESE_DIACRITIC_GLOBAL_RE) || [];
    if (viMatches.length / letters.length > 0.15) {
      return false;
    }

    return true;
  }

  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id) {
          resolve({ ok: false, error: 'Tiện ích vừa được cập nhật. Hãy tải lại trang (F5).' });
          return;
        }
        chrome.runtime.sendMessage(payload, (response) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              error: 'Không thể kết nối với tiện ích. Hãy tải lại trang (F5).'
            });
            return;
          }
          resolve(response || { ok: false, error: 'Không nhận được phản hồi.' });
        });
      } catch {
        resolve({ ok: false, error: 'Ngữ cảnh tiện ích đã hết hạn. Hãy tải lại trang (F5).' });
      }
    });
  }

  function playAccent(text, accent, audioUrl, buttonEl) {
    if (window.VocaSnapSpeech) {
      window.VocaSnapSpeech.speak({
        text,
        accent,
        audioUrl,
        sendMessage: sendRuntimeMessage,
        buttonEl
      });
    }
  }

  function buildSpeakPill(accent, text, audioUrl) {
    const title = accent === 'uk' ? 'Phát âm Anh – Anh' : 'Phát âm Anh – Mỹ (Alt + P)';
    const btn = el('button', {
      type: 'button', className: 'vocasnap-speak-pill ' + accent, title,
      on: { click: () => playAccent(text, accent, audioUrl, btn) }
    }, panel.icon('sound'), accent.toUpperCase());
    return btn;
  }

  function buildPronunciationRow(result) {
    const dict = result.dictionary;
    const ipa = window.VocaSnapSpeech.resolveIpaDisplay(dict || {});
    const text = ipa.shared || [ipa.uk && 'UK ' + ipa.uk, ipa.us && 'US ' + ipa.us].filter(Boolean).join('  ·  ');
    const meaning = dict?.meanings?.[0];
    const pos = meaning?.partOfSpeechVi || result.viDict?.[0]?.pos;
    return el('div', { className: 'vocasnap-pron-row' },
      text || result.dictPending ? el('span', { text: text || 'Đang tải IPA…' }) : null,
      pos ? el('span', {
        className: 'vocasnap-pos-tag ' + window.VocaSnapSpeech.getPosClass(meaning?.partOfSpeech, pos),
        text: pos
      }) : null);
  }

  function positionElement(el, anchorRect) {
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = anchorRect || {
      left: lastMousePos.x,
      right: lastMousePos.x,
      top: lastMousePos.y,
      bottom: lastMousePos.y,
      width: 0,
      height: 0
    };

    // Keep the selection visible if either side has room for the card.
    if (el.classList.contains('vocasnap-card')) {
      const space = Math.floor(Math.max(rect.top, vh - rect.bottom) - pad - 8);
      if (space >= 280) el.style.setProperty('--vs-space', space + 'px');
      else el.style.removeProperty('--vs-space');
    }
    const elRect = el.getBoundingClientRect();
    const elW = elRect.width || 380;
    const elH = elRect.height || 180;

    let left = rect.left + rect.width / 2 - elW / 2;
    left = Math.max(pad, Math.min(left, vw - elW - pad));

    let top = rect.bottom + 8;
    if (top + elH > vh - pad) {
      const aboveTop = rect.top - elH - 8;
      if (aboveTop >= pad) {
        top = aboveTop;
      } else {
        top = Math.max(pad, vh - elH - pad);
      }
    }

    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function isSingleWordLocal(text) {
    const cleaned = stripEdgePunctuation(text);
    return cleaned.length > 0 && cleaned.length <= 40 && /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/.test(cleaned);
  }

  function extractContextSentence(selection, selectedText) {
    try {
      if (!selection || selection.rangeCount === 0) return '';
      if (!isSingleWordLocal(selectedText)) return '';

      const range = selection.getRangeAt(0);
      let node = range.startContainer;
      if (node && node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const blockTags = new Set(['P', 'LI', 'DIV', 'BLOCKQUOTE', 'TD', 'TH', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'ARTICLE', 'SECTION', 'FIGCAPTION', 'DD', 'DT']);
      let block = node;
      while (block && block !== document.body && !blockTags.has(block.tagName)) {
        block = block.parentElement;
      }

      let fullText = '';
      let startOffset = 0;

      if (block && (block.textContent || '').length <= 3000) {
        fullText = block.textContent || '';
        const preRange = document.createRange();
        preRange.selectNodeContents(block);
        preRange.setEnd(range.startContainer, range.startOffset);
        startOffset = preRange.toString().length;
      } else if (range.startContainer?.nodeType === Node.TEXT_NODE) {
        fullText = range.startContainer.textContent || '';
        startOffset = range.startOffset;
      } else {
        return '';
      }

      if (!fullText) return '';
      const target = stripEdgePunctuation(selectedText);
      const endOffset = Math.min(fullText.length, startOffset + selectedText.indexOf(target) + target.length);

      let sentStart = 0;
      for (let i = startOffset - 1; i >= 0; i--) {
        const ch = fullText[i];
        if (ch === '\n' || ch === '!' || ch === '?') {
          sentStart = i + 1;
          break;
        }
        if (ch === '.' && (i + 1 >= fullText.length || /\s/.test(fullText[i + 1]))) {
          sentStart = i + 1;
          break;
        }
      }

      let sentEnd = fullText.length;
      for (let i = endOffset; i < fullText.length; i++) {
        const ch = fullText[i];
        if (ch === '\n' || ch === '!' || ch === '?') {
          sentEnd = i + 1;
          break;
        }
        if (ch === '.' && (i + 1 >= fullText.length || /\s/.test(fullText[i + 1]))) {
          sentEnd = i + 1;
          break;
        }
      }

      const maxBefore = 160;
      const maxAfter = 180;
      let prefix = '';
      let suffix = '';
      if (startOffset - sentStart > maxBefore) {
        sentStart = Math.max(sentStart, startOffset - maxBefore);
        const space = fullText.indexOf(' ', sentStart);
        if (space !== -1 && space < startOffset) sentStart = space + 1;
        prefix = '…';
      }
      if (sentEnd - endOffset > maxAfter) {
        sentEnd = Math.min(sentEnd, endOffset + maxAfter);
        const space = fullText.lastIndexOf(' ', sentEnd);
        if (space > endOffset) sentEnd = space;
        suffix = '…';
      }

      const sentence = (prefix + fullText.slice(sentStart, sentEnd).replace(/\s+/g, ' ').trim() + suffix).trim();
      const cleanedTarget = stripEdgePunctuation(selectedText);
      if (sentence.length < cleanedTarget.length + 6) return '';
      if (sentence.toLowerCase() === cleanedTarget.toLowerCase()) return '';
      return sentence;
    } catch {
      return '';
    }
  }

  function englishText(sentence, query, anchor) {
    const current = stripEdgePunctuation(query).toLowerCase();
    return sentence.split(/([a-zA-Z]+(?:['’-][a-zA-Z]+)*)/g).map((part, index) => {
      if (index % 2 === 0 || part.length > 40) return part;
      if (part.toLowerCase() === current) return el('mark', { text: part });
      return el('button', {
        type: 'button', className: 'vs-inline', text: part, title: 'Tra từ “' + part + '”',
        on: { click: () => performLookup(part, anchor, sentence) }
      });
    });
  }

  function showFloatingTrigger(text, anchorRect, contextSentence = '') {
    const root = ensureShadowRoot();
    root.querySelector('.vocasnap-trigger')?.remove();

    const btn = el(
      'button',
      {
        type: 'button',
        className: 'vocasnap-trigger',
        on: {
          click: (e) => {
            e.stopPropagation();
            btn.remove();
            performLookup(text, anchorRect, contextSentence);
          }
        }
      },
      el('span', { className: 'vocasnap-trigger-badge', text: 'V' }),
      el('span', { text: 'Tra / Dịch' })
    );

    root.appendChild(btn);
    positionElement(btn, anchorRect);
  }

  function buildSavePayload(result, term, pos, replace) {
    return {
      fromLookup: true,
      word: result.query,
      isWord: result.mode === 'word',
      viMeaning: term || result.customViMeaning || result.translation,
      customMeaning: !pos && Boolean(term || result.customViMeaning !== result.translation),
      replaceId: replace?.id,
      previousMeaning: replace?.viMeaning,
      selectedPos: pos,
      viDict: result.viDict,
      dictionary: result.dictionary,
      dictPending: result.dictPending,
      sourceUrl: window.location.href,
      sourceTitle: document.title || '',
      contextSentence: result.contextSentence,
      contextTranslation: result.contextTranslation,
      contextPending: result.contextPending,
      folderId: result.targetFolderId,
      note: result.noteDraft
    };
  }

  function buildFolderRow(result) {
    if (!Array.isArray(result.folders)) result.folders = [];
    if (result.targetFolderId === undefined) {
      result.targetFolderId = result.saved ? result.savedFolderId || '' : result.defaultFolderId || '';
    }

    const label = panel.icon('folder');
    const status = el('span', { className: 'vocasnap-folder-status', role: 'status', text: '✓' });
    const select = el('select', { className: 'vocasnap-folder-select', title: 'Chọn thư mục để lưu từ' });
    let statusTimer = null;

    const updateLabel = () => {
      select.title = result.saved ? 'Chuyển thư mục' : 'Chọn thư mục để lưu';
      select.setAttribute('aria-label', select.title);
    };

    const fillOptions = () => {
      select.replaceChildren(
        el('option', { value: '', text: 'Chưa phân loại' }),
        ...result.folders.map((f) => el('option', { value: f.id, text: f.name })),
        el('option', { value: '__new__', text: '＋ Tạo thư mục mới…' })
      );
      if (!result.folders.some((f) => f.id === result.targetFolderId)) result.targetFolderId = '';
      select.value = result.targetFolderId;
    };

    select.addEventListener('change', async () => {
      const previous = result.targetFolderId;
      let value = select.value;

      if (value === '__new__') {
        let name = null;
        try {
          name = window.prompt('Tên thư mục mới (VD: IELTS, Công việc...):');
        } catch {
          name = null;
        }
        if (!name || !name.trim()) {
          select.value = result.targetFolderId;
          return;
        }
        const resp = await sendRuntimeMessage({ type: 'CREATE_FOLDER', name });
        if (!resp.ok) {
          try {
            window.alert(resp.error || 'Không thể tạo thư mục.');
          } catch {
            // Ignore dialogs blocked by the page
          }
          select.value = result.targetFolderId;
          return;
        }
        result.folders = resp.folders;
        value = resp.folder.id;
        result.targetFolderId = value;
        fillOptions();
      }

      result.targetFolderId = value;
      if (!result.saved) return;

      const resp = await sendRuntimeMessage({
        type: 'UPDATE_VOCAB',
        id: result.savedId,
        patch: { folderId: value }
      });
      if (resp.ok) {
        status.classList.add('show');
        clearTimeout(statusTimer);
        statusTimer = setTimeout(() => status.classList.remove('show'), 1400);
      } else {
        select.value = result.targetFolderId = previous;
        window.alert(resp.error || 'Không thể chuyển thư mục.');
      }
    });

    updateLabel();
    fillOptions();

    return {
      row: el('div', { className: 'vocasnap-folder-row' }, label, select, status),
      select,
      updateLabel
    };
  }

  function buildNote(result, saveBtn, feedback, saveNew) {
    const input = el('input', {
      type: 'text', className: 'vocasnap-edit-input', placeholder: 'Thêm ghi chú cá nhân…',
      'aria-label': 'Ghi chú cá nhân', value: result.savedNote || ''
    });
    const submit = el('button', { type: 'button', className: 'vocasnap-btn', text: 'Lưu' });
    const row = el('div', { className: 'vs-note-row', hidden: true }, input, submit);
    const toggle = panel.button('note', 'Ghi chú cá nhân', () => {
      row.hidden = !row.hidden;
      toggle.setAttribute('aria-expanded', String(!row.hidden));
      if (!row.hidden) {
        submit.title = result.saved ? 'Lưu ghi chú' : 'Lưu vào sổ kèm ghi chú';
        input.focus();
      }
    });
    toggle.classList.toggle('has-note', Boolean(result.savedNote));

    function accept(value) {
      if (input.matches(':focus')) toggle.focus({ preventScroll: true });
      input.value = result.savedNote = value || '';
      result.noteDraft = undefined;
      toggle.classList.toggle('has-note', Boolean(value));
      toggle.setAttribute('aria-expanded', 'false');
      row.hidden = true;
    }

    async function commit() {
      if (saveBtn.disabled || input.disabled) return;
      if (!result.saved) return saveNew();
      saveBtn.disabled = input.disabled = true;
      const resp = await sendRuntimeMessage({
        type: 'UPDATE_VOCAB', id: result.savedId, patch: { note: input.value.trim() }
      });
      saveBtn.disabled = input.disabled = false;
      if (resp.ok) {
        feedback.replaceChildren();
        accept(resp.item.note);
      } else {
        feedback.textContent = resp.error || 'Không thể lưu ghi chú.';
      }
    }

    input.addEventListener('input', () => { result.noteDraft = input.value.trim(); });
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape') accept(result.savedNote);
      else if (event.key === 'Enter') commit();
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
    submit.addEventListener('click', commit);
    return { input, row, toggle, accept };
  }

  function renderResultCard(result, anchorRect, page, ctxPromise, dictPromise) {
    const root = page.body;
    root.replaceChildren();
    const english = (sentence) => englishText(sentence, result.query, anchorRect);

    const isWord = result.mode === 'word';
    const dict = result.dictionary;
    const folderUi = buildFolderRow(result);

    const feedback = el('div', { className: 'vocasnap-feedback', role: 'status' });
    const meaningPicker = el('div');
    const choice = el('div', { className: 'meaning-choice' });
    let saved = result.savedMeanings || [];
    const saveBtn = el('button', {
      type: 'button',
      className: 'vocasnap-btn vocasnap-btn-save',
      on: { click: () => saveEntry() }
    });

    function setSaved(saved) {
      result.saved = saved;
      saveBtn.title = saved ? 'Bỏ lưu nghĩa đang chọn' : 'Lưu vào sổ từ vựng (Alt + S)';
      saveBtn.classList.toggle('saved', saved);
      saveBtn.textContent = saved ? '★ Đã lưu' : isWord ? '☆ Lưu từ' : '☆ Lưu câu';
      folderUi.updateLabel();
    }

    function selectMeaning(id) {
      const entry = saved.find((v) => v.id === id);
      if (!entry || saveBtn.disabled || primary.querySelector('input')) {
        renderPicker();
        return;
      }
      if (result.noteDraft !== undefined && id !== result.savedId) {
        feedback.textContent = 'Hãy lưu ghi chú hoặc nhấn Esc trong ô ghi chú trước khi chuyển nghĩa.';
        renderPicker();
        return;
      }
      choice.replaceChildren();
      result.savedId = entry.id;
      page.syncSaved(saved);
    }

    function renderPicker() {
      const select = VocaSnapMeanings.picker(saved, result.savedId, selectMeaning);
      meaningPicker.replaceChildren(...(select ? [select] : []));
    }

    function chooseMeaning(term, pos) {
      if (saveBtn.disabled) return;
      const known = VocaSnapMeanings.matches(saved, term);
      if (known) return selectMeaning(known.id);
      const current = saved.find((item) => item.id === result.savedId);
      if (!current) return saveEntry(term, pos);
      VocaSnapMeanings.ask(choice, current, term, (replace) => saveEntry(term, pos, false, replace));
    }

    let undoTimer;
    async function saveEntry(term, pos, keep = false, replace) {
      if (saveBtn.disabled) return;
      if (keep && result.saved) return;
      choice.replaceChildren();
      clearTimeout(undoTimer);
      const remove = result.saved && !term;
      const previousId = result.savedId;
      const picker = meaningPicker.querySelector('select');
      if (picker) picker.disabled = true;
      note.input.disabled = true;
      saveBtn.disabled = folderUi.select.disabled = true;
      feedback.replaceChildren();
      saveBtn.textContent = '…';
      const resp = await sendRuntimeMessage(remove
        ? { type: 'REMOVE_VOCAB', id: result.savedId }
        : { type: 'SAVE_VOCAB', item: buildSavePayload(result, term, pos, replace) });
      note.input.disabled = false;
      if (picker) picker.disabled = false;
      saveBtn.disabled = folderUi.select.disabled = false;
      setSaved(result.saved);
      if (!resp.ok) {
        feedback.textContent = resp.error || 'Không thể lưu thay đổi.';
        return;
      }
      if (!remove) {
        result.savedId = resp.item.id;
        note.accept(resp.item.note);
      }
      page.syncSaved(resp.vocabList);
      if (remove && resp.token) {
        const undo = el('button', { type: 'button', className: 'vocasnap-link-btn', text: 'Hoàn tác' });
        feedback.append('Đã bỏ lưu. ', undo);
        undoTimer = setTimeout(() => feedback.replaceChildren(), 5000);
        undo.addEventListener('click', async () => {
          clearTimeout(undoTimer);
          undo.disabled = saveBtn.disabled = true;
          const restored = await sendRuntimeMessage({ type: 'UNDO_REMOVE', token: resp.token });
          saveBtn.disabled = false;
          if (!restored.ok) {
            feedback.textContent = restored.error;
            return;
          }
          feedback.replaceChildren();
          result.savedId = previousId;
          page.syncSaved(restored.vocabList);
        });
      }
    }

    let showSelectedMeaning;

    setSaved(result.saved);
    const note = buildNote(result, saveBtn, feedback, () => saveEntry(null, null, true));
    folderUi.row.append(note.toggle);

    // The same word can be open in multiple history entries. Keep local drafts intact.
    page.syncSaved = (items) => {
      if (saveBtn.disabled) return;
      saved = VocaSnapMeanings.entries(items, result.query);
      const item = saved.find((entry) => entry.id === result.savedId) || saved[0];
      if (item) result.savedId = item.id;
      renderPicker();
      if (result.saved !== Boolean(item)) setSaved(Boolean(item));
      if (!item) {
        if (result.noteDraft === undefined && result.savedNote) note.accept('');
        return;
      }
      if (result.noteDraft === undefined && result.savedNote !== item.note) {
        note.accept(item.note);
      }
      if (isWord && item.viMeaning && item.viMeaning !== result.customViMeaning && !primary.querySelector('input')) {
        result.customViMeaning = item.viMeaning;
        showSelectedMeaning();
      }
      if (result.targetFolderId !== item.folderId) {
        folderUi.select.value = result.targetFolderId = item.folderId || '';
      }
    };
    const copyMeaning = panel.copyButton(() => result.customViMeaning || result.translation, 'Sao chép nghĩa (Alt + C)');
    page.save = () => saveEntry(null, null, true);
    page.play = () => root.querySelector('.vocasnap-speak-pill.us')?.click();
    page.copy = () => copyMeaning.click();
    const pronunciation = el('div', { className: 'vs-audio' },
      buildSpeakPill('uk', result.query, dict?.audioUk), buildSpeakPill('us', result.query, dict?.audioUs));
    const heading = el('div', { className: 'vs-heading' },
      el('h3', { className: 'vocasnap-word', text: isWord ? result.query : 'Bản dịch' }),
      panel.copyButton(() => result.query, isWord ? 'Sao chép từ' : 'Sao chép văn bản gốc'), pronunciation);
    const actions = el('div', { className: 'vs-actions' }, copyMeaning, saveBtn);
    const primary = el('div', { className: 'vocasnap-primary-box' });
    root.append(heading);

    if (isWord) {
      result.customViMeaning =
        result.saved && typeof result.savedViMeaning === 'string' && result.savedViMeaning.trim()
          ? result.savedViMeaning.trim()
          : (result.translation || '');

      const primaryTextEl = el('div', {
        className: 'vocasnap-primary-text',
        text: result.customViMeaning || 'Chưa có bản dịch'
      });
      const editBtn = panel.button('edit', 'Sửa nghĩa tiếng Việt');
      const primaryBody = el('div', { className: 'vs-meaning' }, primaryTextEl);

      const showMeaningView = () => {
        primaryTextEl.textContent = result.customViMeaning || 'Chưa có bản dịch';
        primaryBody.replaceChildren(primaryTextEl);
        editBtn.hidden = false;
      };
      showSelectedMeaning = showMeaningView;

      editBtn.addEventListener('click', () => {
        if (saveBtn.disabled) return;
        choice.replaceChildren();
        editBtn.hidden = true;
        const input = el('input', {
          type: 'text',
          className: 'vocasnap-edit-input',
          value: result.customViMeaning || '',
          placeholder: 'Nhập nghĩa tiếng Việt phù hợp...'
        });
        const saveEditBtn = el('button', {
          type: 'button',
          className: 'vocasnap-btn',
          text: result.saved ? 'Lưu' : 'Áp dụng'
        });
        const cancelEditBtn = el('button', {
          type: 'button',
          className: 'vocasnap-btn',
          text: 'Hủy',
          on: { click: showMeaningView }
        });

        const commitEdit = () => {
          const nextVal = input.value.trim();
          if (!nextVal) {
            showMeaningView();
            return;
          }
          if (saveBtn.disabled || saveEditBtn.disabled) return;
          if (result.saved) {
            showMeaningView();
            chooseMeaning(nextVal);
            return;
          }
          feedback.replaceChildren();
          result.customViMeaning = nextVal;
          showMeaningView();
        };

        saveEditBtn.addEventListener('click', commitEdit);
        input.addEventListener('keydown', (e) => {
          if (e.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            commitEdit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            showMeaningView();
          }
        });

        primaryBody.replaceChildren(
          el('div', { className: 'vocasnap-edit-row' }, input, saveEditBtn, cancelEditBtn)
        );
        input.focus();
        input.select();
      });

      let contextSection = null;
      if (result.contextSentence) {
        const ctxViEl = el('div', { className: 'vocasnap-context-vi' });
        result.contextPending = Boolean(ctxPromise);
        const translateCtxBtn = el('button', {
          type: 'button', className: 'vocasnap-more-btn', text: 'Dịch câu này',
          on: { click: async () => {
            if (result.contextPending) return;
            result.contextPending = true;
            ctxViEl.textContent = 'Đang dịch ngữ cảnh…';
            const response = await sendRuntimeMessage({ type: 'TRANSLATE_TEXT', text: result.contextSentence });
            fillCtxTranslation(response);
          } }
        });
        function fillCtxTranslation(resp) {
          result.contextPending = false;
          if (resp?.ok && resp.translation) {
            result.contextTranslation = resp.translation;
            ctxViEl.classList.remove('vocasnap-context-muted');
            ctxViEl.textContent = resp.translation;
          } else {
            translateCtxBtn.textContent = 'Thử lại';
            ctxViEl.replaceChildren('Không dịch được ngữ cảnh. ', translateCtxBtn);
          }
        }
        ctxViEl.classList.add('vocasnap-context-muted');
        if (ctxPromise) {
          ctxViEl.textContent = 'Đang dịch ngữ cảnh…';
          ctxPromise.then(fillCtxTranslation);
        } else {
          ctxViEl.append(translateCtxBtn);
        }

        const listen = panel.button('sound', 'Đọc câu ngữ cảnh', () =>
          playAccent(result.contextSentence, 'us', '', listen));
        contextSection = el('div', { className: 'vocasnap-context-box' },
          el('div', { className: 'vocasnap-context-label' }, panel.icon('book'), 'Trong ngữ cảnh',
            listen, panel.copyButton(() => result.contextSentence, 'Sao chép câu ngữ cảnh')),
          el('div', { className: 'vocasnap-context-orig' }, english(result.contextSentence)),
          ctxViEl);
      }

      const posClassOf = (posEn, posVi) =>
        window.VocaSnapSpeech ? window.VocaSnapSpeech.getPosClass(posEn, posVi) : 'pos-other';

      const buildViDictSection = (viDict) =>
        Array.isArray(viDict) && viDict.length > 0
          ? el(
              'div',
              { className: 'vocasnap-section-card' },
              el('div', { className: 'vocasnap-section-title teal', text: 'Nghĩa theo loại từ' }),
              ...viDict.map((g) => {
                const termsEl = el('span', { className: 'vocasnap-vidict-terms' });
                const addTerms = (terms) => terms.forEach((term) => {
                  termsEl.append(el('button', {
                    type: 'button',
                    className: 'vocasnap-term',
                    title: 'Lưu nghĩa này',
                    text: term,
                    on: { click: () => chooseMeaning(term, g.pos) }
                  }));
                });
                addTerms(g.terms.slice(0, 6));
                const moreBtn =
                  g.terms.length > 6
                    ? el('button', {
                        type: 'button',
                        className: 'vocasnap-more-btn',
                        text: `+${g.terms.length - 6} nghĩa`,
                        on: {
                          click: () => {
                            addTerms(g.terms.slice(6));
                            moreBtn.remove();
                          }
                        }
                      })
                    : null;

                return el(
                  'div',
                  { className: 'vocasnap-vidict-row' },
                  el('span', {
                    className: `vocasnap-pos-tag ${posClassOf(g.posEn, g.pos)}`,
                    text: g.pos || g.posEn
                  }),
                  el('div', null, termsEl, moreBtn ? el('div', null, moreBtn) : null)
                );
              })
            )
          : null;

      const details = window.createVocaSnapDetails({
        el, result, panel, english, terms: buildViDictSection, send: sendRuntimeMessage,
        lookup: (word) => performLookup(word, anchorRect), posClassOf
      });
      const extra = el('div', { className: 'vs-extra' }, contextSection, details.root);
      const expand = el('button', { type: 'button', className: 'vs-expand' });
      function setExpanded(open) {
        extra.hidden = !open;
        expand.setAttribute('aria-expanded', String(open));
        expand.replaceChildren(open ? 'Thu gọn' : 'Xem chi tiết', panel.icon('down'));
        panel.layout();
      }
      expand.addEventListener('click', () => setExpanded(extra.hidden));
      setExpanded(settings.cardMode !== 'compact');
      folderUi.row.append(expand);
      actions.prepend(editBtn);
      primary.append(primaryBody, actions);
      const pronNode = buildPronunciationRow(result);
      renderPicker();
      root.append(pronNode, primary, meaningPicker, choice, folderUi.row, note.row, feedback, extra);

      dictPromise?.then((response) => {
        result.dictPending = false;
        result.dictionary = response.ok ? response.dictionary : null;
        if (!result.viDict?.length && response.lemmaViDict?.length) {
          result.viDict = response.lemmaViDict;
          if (!result.customViMeaning && response.lemmaTranslation) {
            result.customViMeaning = response.lemmaTranslation;
            primaryTextEl.textContent = result.customViMeaning;
          }
        }
        pronunciation.replaceChildren(
          buildSpeakPill('uk', result.query, result.dictionary?.audioUk),
          buildSpeakPill('us', result.query, result.dictionary?.audioUs));
        pronNode.replaceWith(buildPronunciationRow(result));
        details.update();
      });
    } else {
      primary.classList.add('vs-sentence');
      primary.append(el('div', {
        className: 'vocasnap-sentence-text', text: result.translation || 'Chưa có bản dịch'
      }), actions);
      root.append(primary, folderUi.row, note.row, feedback,
        el('details', { className: 'vocasnap-details' },
          el('summary', { text: 'Văn bản gốc' }),
          el('div', { className: 'vocasnap-original-text', text: result.query })));
    }
    panel.layout();
  }

  async function performLookup(text, anchorRect, contextSentence = '', retry = false) {
    currentAnchorRect = anchorRect;
    const page = panel.open(anchorRect, retry);
    page.body.replaceChildren(el('div', { className: 'vocasnap-loading', role: 'status' },
      el('div', { className: 'vocasnap-spinner' }), 'Đang tra cứu…'));
    panel.layout();
    const lookupPromise = sendRuntimeMessage({ type: 'LOOKUP_FAST', text });
    const ctxPromise = contextSentence && settings.contextTranslation !== false && isSingleWordLocal(text)
      ? sendRuntimeMessage({ type: 'TRANSLATE_TEXT', text: contextSentence })
      : null;

    const resp = await lookupPromise;
    if (!page.body.isConnected) return;
    if (!resp.ok) {
      page.body.replaceChildren(el('div', { className: 'vocasnap-error' },
        el('div', { text: resp.error || 'Không thể tra cứu lúc này.' }),
        el('button', {
          type: 'button', className: 'vocasnap-btn vocasnap-retry-btn', text: 'Thử lại',
          on: { click: () => performLookup(text, anchorRect, contextSentence, true) }
        })));
      return;
    }

    const dictPromise = resp.mode === 'word' && resp.dictPending
      ? sendRuntimeMessage({ type: 'LOOKUP_DICT', word: resp.query, needLemmaViDict: !resp.viDict?.length })
      : null;
    resp.contextSentence = contextSentence;
    resp.contextTranslation = '';
    renderResultCard(resp, anchorRect, page, ctxPromise, dictPromise);
  }

  function getSelectionRect(selection) {
    if (!selection || selection.rangeCount === 0) return null;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    return {
      left: rect.left,
      right: rect.right,
      top: rect.top,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height
    };
  }

  function getActiveSelection(path) {
    const winSel = window.getSelection();
    if (winSel && winSel.toString().trim()) {
      return winSel;
    }
    if (Array.isArray(path)) {
      for (const node of path) {
        if (node instanceof ShadowRoot && typeof node.getSelection === 'function') {
          const shadowSel = node.getSelection();
          if (shadowSel && shadowSel.toString().trim()) {
            return shadowSel;
          }
        }
      }
    }
    return winSel;
  }

  window.addEventListener(
    'mouseup',
    (e) => {
      lastMousePos = { x: e.clientX, y: e.clientY };

      if (e.button !== 0) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (host && (e.target === host || path.includes(host))) return;

      const originTarget = path[0] || e.target;

      clearTimeout(mouseUpTimer);
      mouseUpTimer = setTimeout(() => {
        if (!settings.enabled || isDomainDisabled()) return;
        if (isEditableTarget(originTarget)) return;

        const selection = getActiveSelection(path);
        const text = selection ? selection.toString().trim() : '';
        if (!text) return;
        if (!shouldAutoLookup(text)) return;

        const anchorRect = getSelectionRect(selection) || {
          left: e.clientX,
          right: e.clientX,
          top: e.clientY,
          bottom: e.clientY,
          width: 0,
          height: 0
        };

        const contextSentence = extractContextSentence(selection, text);

        if (settings.triggerMode === 'icon') {
          showFloatingTrigger(text, anchorRect, contextSentence);
        } else {
          performLookup(text, anchorRect, contextSentence);
        }
      }, 70);
    },
    true
  );

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!host) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (e.target === host || path.includes(host)) return;
      container?.querySelector('.vocasnap-trigger')?.remove();
      if (!panel.pinned && container?.childElementCount) {
        clearOverlay();
      }
    },
    true
  );

  document.addEventListener('keydown', (e) => {
    if (!container?.childElementCount || e.defaultPrevented || e.isComposing) return;
    if (isEditableTarget(shadow.activeElement || e.target)) return;
    if (e.key === 'Escape') clearOverlay();
    else panel.shortcut(e);
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'CONTEXT_LOOKUP' && message.text) {
      const selection = getActiveSelection();
      const contextSentence = extractContextSentence(selection, message.text);
      const anchorRect = getSelectionRect(selection) || currentAnchorRect || {
        left: lastMousePos.x,
        right: lastMousePos.x,
        top: lastMousePos.y,
        bottom: lastMousePos.y,
        width: 0,
        height: 0
      };
      performLookup(message.text, anchorRect, contextSentence);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (Array.isArray(changes.vocabList?.newValue)) panel.syncVocabulary(changes.vocabList.newValue);
    if (changes.settings?.newValue) {
      settings = { ...settings, ...changes.settings.newValue };
      if (!settings.enabled || isDomainDisabled()) {
        clearOverlay();
      }
    }
  });

  sendRuntimeMessage({ type: 'GET_SETTINGS' }).then((resp) => {
    if (resp?.ok && resp.settings) {
      settings = { ...settings, ...resp.settings };
    }
  });
})();
