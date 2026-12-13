(() => {
  if (window.__VOCASNAP_LOADED__) return;
  window.__VOCASNAP_LOADED__ = true;

  const VIETNAMESE_DIACRITIC_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  const VIETNAMESE_DIACRITIC_GLOBAL_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi;

  let settings = {
    enabled: true,
    triggerMode: 'auto',
    disabledDomains: [],
    contextTranslation: true
  };

  let host = null;
  let shadow = null;
  let container = null;
  let currentRequestId = 0;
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
      shadow = host.attachShadow({ mode: 'open' });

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
    currentRequestId++;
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

  function buildSpeakPill(accent, text, audioUrl, ipaText = '', compact = false) {
    const label = accent === 'uk' ? 'UK' : 'US';
    const btn = el(
      'button',
      {
        type: 'button',
        className: `vocasnap-speak-pill ${accent}${compact ? ' compact' : ''}`,
        title: `Phát âm giọng ${accent === 'uk' ? 'Anh - Anh (UK)' : 'Anh - Mỹ (US)'}`,
        on: {
          click: () => playAccent(text, accent, audioUrl, btn)
        }
      },
      el('span', { text: `🔊 ${label}` }),
      ipaText ? el('span', { className: 'vocasnap-speak-ipa', text: ipaText }) : null
    );
    return btn;
  }

  function buildPronunciationRow(query, dict, isPending = false) {
    const ipa = window.VocaSnapSpeech
      ? window.VocaSnapSpeech.resolveIpaDisplay(dict || {})
      : { uk: '', us: '', shared: dict?.phonetic || '' };

    const ukBtn = buildSpeakPill('uk', query, dict?.audioUk || '', ipa.uk, false);
    const usBtn = buildSpeakPill('us', query, dict?.audioUs || '', ipa.us, false);
    const hasIpa = Boolean(ipa.uk || ipa.us || ipa.shared);

    return el(
      'div',
      { className: 'vocasnap-pron-row' },
      ukBtn,
      usBtn,
      ipa.shared ? el('span', { className: 'vocasnap-ipa-chip', text: ipa.shared }) : null,
      !hasIpa && isPending ? el('span', { className: 'vocasnap-ipa-loading', text: 'Đang tải IPA…' }) : null
    );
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

    // Measure after inserting into DOM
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

  function renderHighlightedText(sentence, word, markClass = 'vocasnap-ctx-mark') {
    const cleanWord = stripEdgePunctuation(word);
    if (!cleanWord) return [sentence];
    const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(\\b${escaped}\\b)`, 'gi');
    const parts = sentence.split(re);
    if (parts.length === 1) return [sentence];
    return parts.map((part, idx) =>
      idx % 2 === 1 ? el('mark', { className: markClass, text: part }) : part
    );
  }

  function showFloatingTrigger(text, anchorRect, contextSentence = '') {
    const root = ensureShadowRoot();
    root.replaceChildren();

    const btn = el(
      'button',
      {
        type: 'button',
        className: 'vocasnap-trigger',
        on: {
          click: (e) => {
            e.stopPropagation();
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

  function showLoadingCard(text, anchorRect) {
    const root = ensureShadowRoot();
    root.replaceChildren();

    const cleanWord = stripEdgePunctuation(text);
    const isWord = cleanWord.length > 0 && cleanWord.length <= 40 && /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*$/.test(cleanWord);
    const card = el(
      'div',
      { className: 'vocasnap-card' },
      el(
        'div',
        { className: 'vocasnap-header' },
        el(
          'div',
          { className: 'vocasnap-header-top' },
          el(
            'div',
            { className: 'vocasnap-title-wrap' },
            el('span', {
              className: 'vocasnap-mode-badge',
              text: isWord ? 'Từ điển Anh - Việt' : 'Dịch câu / đoạn văn'
            })
          ),
          el('button', {
            type: 'button',
            className: 'vocasnap-btn-close',
            title: 'Đóng (Esc)',
            text: '×',
            on: { click: clearOverlay }
          })
        )
      ),
      el(
        'div',
        { className: 'vocasnap-loading' },
        el('div', { className: 'vocasnap-spinner' }),
        el('span', { text: isWord ? 'Đang tra cứu...' : 'Đang dịch...' })
      )
    );

    root.appendChild(card);
    positionElement(card, anchorRect);
  }

  function buildSavePayload(result, term, pos) {
    return {
      fromLookup: true,
      word: result.query,
      isWord: result.mode === 'word',
      viMeaning: term || result.customViMeaning || result.translation,
      selectedPos: pos,
      viDict: result.viDict,
      dictionary: result.dictionary,
      dictPending: result.dictPending,
      sourceUrl: window.location.href,
      sourceTitle: document.title || '',
      contextSentence: result.contextSentence,
      contextTranslation: result.contextTranslation,
      contextPending: result.contextPending,
      folderId: result.targetFolderId
    };
  }

  function buildFolderRow(result) {
    if (!Array.isArray(result.folders)) result.folders = [];
    if (result.targetFolderId === undefined) {
      result.targetFolderId = result.saved ? result.savedFolderId || '' : result.defaultFolderId || '';
    }

    const label = el('span', { className: 'vocasnap-folder-label' });
    const status = el('span', { className: 'vocasnap-folder-status', text: 'Đã chuyển ✓' });
    const select = el('select', { className: 'vocasnap-folder-select', title: 'Chọn thư mục để lưu từ' });
    let statusTimer = null;

    const updateLabel = () => {
      label.textContent = result.saved ? '📁 Đã lưu trong:' : '📁 Lưu vào:';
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
        window.alert(resp.error || 'Could not move this entry.');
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

  function renderResultCard(result, anchorRect, contextOpts = {}) {
    const root = ensureShadowRoot();
    root.replaceChildren();

    if (!result.ok) {
      const errorCard = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
          el(
            'div',
            { className: 'vocasnap-header-top' },
            el(
              'div',
              { className: 'vocasnap-title-wrap' },
              el('span', { className: 'vocasnap-mode-badge', text: 'Thông báo' })
            ),
            el('button', {
              type: 'button',
              className: 'vocasnap-btn-close',
              title: 'Đóng (Esc)',
              text: '×',
              on: { click: clearOverlay }
            })
          )
        ),
        el(
          'div',
          { className: 'vocasnap-error' },
          el('div', { text: result.error || 'Không thể tra cứu lúc này.' }),
          el(
            'div',
            { className: 'vocasnap-error-actions' },
            el('button', {
              type: 'button',
              className: 'vocasnap-btn vocasnap-retry-btn',
              text: 'Thử lại',
              on: {
                click: () => {
                  if (result.retryQuery) performLookup(result.retryQuery, anchorRect, result.contextSentence);
                }
              }
            })
          )
        )
      );
      root.appendChild(errorCard);
      positionElement(errorCard, anchorRect);
      return;
    }

    const isWord = result.mode === 'word';
    const dict = result.dictionary;
    const saveLabel = result.saved
      ? '★ Đã lưu'
      : isWord
        ? '☆ Lưu từ'
        : '☆ Lưu câu';

    const folderUi = buildFolderRow(result);

    const feedback = el('div', { className: 'vocasnap-feedback', role: 'status' });
    const saveBtn = el('button', {
      type: 'button',
      className: `vocasnap-btn vocasnap-btn-save${result.saved ? ' saved' : ''}`,
      title: isWord ? 'Lưu vào sổ từ vựng' : 'Lưu câu vào sổ từ vựng',
      text: saveLabel,
      on: { click: () => saveEntry() }
    });

    function setSaved(saved) {
      result.saved = saved;
      saveBtn.classList.toggle('saved', saved);
      saveBtn.textContent = saved ? '★ Đã lưu' : isWord ? '☆ Lưu từ' : '☆ Lưu câu';
      folderUi.updateLabel();
    }

    let undoTimer;
    async function saveEntry(term, pos) {
      if (saveBtn.disabled) return;
      clearTimeout(undoTimer);
      const remove = result.saved && !term;
      saveBtn.disabled = folderUi.select.disabled = true;
      feedback.replaceChildren();
      saveBtn.textContent = '…';
      const resp = await sendRuntimeMessage(remove
        ? { type: 'REMOVE_VOCAB', id: result.savedId }
        : { type: 'SAVE_VOCAB', item: buildSavePayload(result, term, pos) });
      saveBtn.disabled = folderUi.select.disabled = false;
      setSaved(resp.ok ? !remove : result.saved);
      if (!resp.ok) {
        feedback.textContent = resp.error || 'Could not save changes.';
        return;
      }
      if (!remove) {
        result.savedId = resp.item.id;
        if (term) {
          result.customViMeaning = term;
          showSelectedMeaning();
        }
      } else if (resp.token) {
        const undo = el('button', { type: 'button', className: 'vocasnap-link-btn', text: 'Undo' });
        feedback.append('Removed. ', undo);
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
          const item = restored.vocabList.find((v) => v.id === result.savedId);
          feedback.replaceChildren();
          if (item) {
            setSaved(true);
            folderUi.select.value = result.targetFolderId = item.folderId;
            result.customViMeaning = item.viMeaning;
            showSelectedMeaning?.();
          }
        });
      }
    }

    let showSelectedMeaning;

    const closeBtn = el('button', {
      type: 'button',
      className: 'vocasnap-btn-close',
      title: 'Đóng (Esc)',
      text: '×',
      on: { click: clearOverlay }
    });

    let card;

    if (isWord) {
      result.customViMeaning =
        result.saved && typeof result.savedViMeaning === 'string' && result.savedViMeaning.trim()
          ? result.savedViMeaning.trim()
          : (result.translation || '');

      const primaryTextEl = el('div', {
        className: 'vocasnap-primary-text',
        text: result.customViMeaning || 'Chưa có bản dịch'
      });
      const editBtn = el('button', {
        type: 'button',
        className: 'vocasnap-link-btn',
        title: 'Sửa nghĩa tiếng Việt trước hoặc sau khi lưu',
        text: '✎ Sửa'
      });
      const primaryBody = el('div', null, primaryTextEl);

      const showMeaningView = () => {
        primaryTextEl.textContent = result.customViMeaning || 'Chưa có bản dịch';
        primaryBody.replaceChildren(primaryTextEl);
        editBtn.hidden = false;
      };
      showSelectedMeaning = showMeaningView;

      editBtn.addEventListener('click', () => {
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
          text: 'Lưu'
        });
        const cancelEditBtn = el('button', {
          type: 'button',
          className: 'vocasnap-btn',
          text: 'Hủy',
          on: { click: showMeaningView }
        });

        const commitEdit = async () => {
          const nextVal = input.value.trim();
          if (!nextVal) {
            showMeaningView();
            return;
          }
          if (saveBtn.disabled || saveEditBtn.disabled) return;
          if (result.saved) {
            saveBtn.disabled = saveEditBtn.disabled = true;
            const resp = await sendRuntimeMessage({
              type: 'UPDATE_VOCAB',
              id: result.savedId,
              patch: { viMeaning: nextVal }
            });
            saveBtn.disabled = saveEditBtn.disabled = false;
            if (!resp.ok) {
              feedback.textContent = resp.error || 'Could not update the meaning.';
              return;
            }
          }
          feedback.replaceChildren();
          result.customViMeaning = nextVal;
          showMeaningView();
        };

        saveEditBtn.addEventListener('click', commitEdit);
        input.addEventListener('keydown', (e) => {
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
        result.contextPending = Boolean(contextOpts.ctxPromise);
        const fillCtxTranslation = (resp) => {
          result.contextPending = false;
          if (resp?.ok && resp.translation) {
            result.contextTranslation = resp.translation;
            ctxViEl.classList.remove('vocasnap-context-muted');
            ctxViEl.textContent = resp.translation;
          } else {
            ctxViEl.classList.add('vocasnap-context-muted');
            ctxViEl.textContent = 'Không dịch được ngữ cảnh.';
          }
        };

        if (contextOpts.ctxPromise) {
          ctxViEl.classList.add('vocasnap-context-muted');
          ctxViEl.textContent = 'Đang dịch ngữ cảnh...';
          contextOpts.ctxPromise.then((ctxResp) => {
            if (contextOpts.requestId !== currentRequestId) return;
            fillCtxTranslation(ctxResp);
          });
        } else {
          const translateCtxBtn = el('button', {
            type: 'button',
            className: 'vocasnap-more-btn',
            text: 'Dịch câu này',
            on: {
              click: async () => {
                result.contextPending = true;
                translateCtxBtn.disabled = true;
                translateCtxBtn.textContent = 'Đang dịch...';
                const ctxResp = await sendRuntimeMessage({
                  type: 'TRANSLATE_TEXT',
                  text: result.contextSentence
                });
                if (contextOpts.requestId !== currentRequestId) return;
                fillCtxTranslation(ctxResp);
              }
            }
          });
          ctxViEl.appendChild(translateCtxBtn);
        }

        contextSection = el(
          'div',
          { className: 'vocasnap-context-box' },
          el('div', { className: 'vocasnap-context-label', text: 'Trong câu ngữ cảnh' }),
          el('div', { className: 'vocasnap-context-orig' }, ...renderHighlightedText(result.contextSentence, result.query)),
          ctxViEl
        );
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
                    title: 'Save this meaning',
                    text: term,
                    on: { click: () => saveEntry(term, g.pos) }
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

      const buildDefItem = (d, index) => {
        const exampleBox = d.example
          ? el(
              'div',
              { className: 'vocasnap-example-box' },
              el('div', { className: 'vocasnap-example-tag', text: 'Ví dụ' }),
              el(
                'div',
                { className: 'vocasnap-example-en' },
                ...renderHighlightedText(d.example, result.query, 'vocasnap-ex-mark')
              ),
              d.exampleVi
                ? el(
                    'div',
                    { className: 'vocasnap-example-vi' },
                    el('span', { className: 'vocasnap-ex-arrow', text: '→' }),
                    el('span', { text: d.exampleVi })
                  )
                : null
            )
          : null;

        return el(
          'div',
          { className: 'vocasnap-def-item' },
          el('span', { className: 'vocasnap-def-num', text: String(index + 1) }),
          el(
            'div',
            { className: 'vocasnap-def-body' },
            el('div', { className: 'vocasnap-def-text', text: d.definitionVi || d.definition }),
            exampleBox
          )
        );
      };

      const buildDictSection = (dictObj) => {
        const lemmas = dictObj?.lemmas?.join(', ') || dictObj?.lemma;
        const attribution = dictObj?.fromWiktionary
          ? el('div', { className: 'vocasnap-footer-hint' }, 'FreeDictionaryAPI.com · ',
              el('a', {
                href: 'https://en.wiktionary.org/wiki/' + encodeURIComponent(dictObj.fromWiktionary),
                target: '_blank', rel: 'noopener noreferrer', text: 'Wiktionary'
              }), ' · CC BY-SA 4.0')
          : null;
        return dictObj?.meanings?.length
          ? el(
              'div',
              { className: 'vocasnap-section-card' },
              el(
                'div',
                { className: 'vocasnap-section-title violet' },
                'Giải nghĩa & Ví dụ',
                lemmas ? el('span', { className: 'vocasnap-lemma-tag', text: `từ gốc: ${lemmas}` }) : null
              ),
              ...dictObj.meanings.map((m) => {
                const initialDefs = m.definitions.slice(0, 2);
                const extraDefs = m.definitions.slice(2);
                const defList = el(
                  'div',
                  { className: 'vocasnap-def-list' },
                  ...initialDefs.map((d, idx) => buildDefItem(d, idx))
                );
                const moreDefsBtn =
                  extraDefs.length > 0
                    ? el('button', {
                        type: 'button',
                        className: 'vocasnap-more-btn',
                        text: `Xem thêm ${extraDefs.length} nghĩa`,
                        on: {
                          click: async () => {
                            const needTranslate = extraDefs.filter((d) => !d.viLoaded);
                            if (needTranslate.length > 0) {
                              moreDefsBtn.disabled = true;
                              moreDefsBtn.textContent = 'Đang tải...';
                              const lines = [];
                              const slots = [];
                              for (const d of needTranslate) {
                                const defIdx = lines.length;
                                lines.push(d.definition || '');
                                const exIdx = d.example ? lines.length : -1;
                                if (d.example) lines.push(d.example);
                                slots.push({ d, defIdx, exIdx });
                              }
                              const resp = await sendRuntimeMessage({ type: 'TRANSLATE_BATCH', texts: lines });
                              if (resp?.ok && Array.isArray(resp.translations)) {
                                for (const { d, defIdx, exIdx } of slots) {
                                  if (resp.translations[defIdx]) d.definitionVi = resp.translations[defIdx];
                                  if (exIdx >= 0 && resp.translations[exIdx]) d.exampleVi = resp.translations[exIdx];
                                  d.viLoaded = true;
                                }
                              }
                            }
                            extraDefs.forEach((d, idx) => defList.appendChild(buildDefItem(d, initialDefs.length + idx)));
                            moreDefsBtn.remove();
                          }
                        }
                      })
                    : null;

                return el(
                  'div',
                  { className: 'vocasnap-meaning-block' },
                  el('span', {
                    className: `vocasnap-pos-tag ${posClassOf(m.partOfSpeech, m.partOfSpeechVi)}`,
                    text: m.partOfSpeechVi || m.partOfSpeech
                  }),
                  defList,
                  moreDefsBtn,
                  m.synonyms?.length
                    ? el(
                        'div',
                        { className: 'vocasnap-synonyms' },
                        el('span', { className: 'vocasnap-syn-label', text: 'Đồng nghĩa:' }),
                        ...m.synonyms.map((syn) =>
                          el('button', {
                            type: 'button',
                            className: 'vocasnap-syn-chip',
                            text: syn,
                            on: { click: () => performLookup(syn, anchorRect) }
                          })
                        )
                      )
                    : null
                );
              }),
              attribution
            )
          : el('div', {
              className: 'vocasnap-footer-hint',
              text: 'Chưa có ví dụ chi tiết cho từ này.'
            }, attribution);
      };

      const buildDictSkeleton = () =>
        el(
          'div',
          { className: 'vocasnap-section-card' },
          el('div', { className: 'vocasnap-section-title violet', text: 'Giải nghĩa & Ví dụ' }),
          el('div', { className: 'vocasnap-skeleton-line' }),
          el('div', { className: 'vocasnap-skeleton-line short' })
        );

      const wordHeadingEl = el('h3', { className: 'vocasnap-word', text: dict?.word || result.query });
      let pronNode = buildPronunciationRow(result.query, dict, Boolean(result.dictPending));
      const viDictSection = buildViDictSection(result.viDict);
      let dictNode = result.dictPending ? buildDictSkeleton() : buildDictSection(dict);

      card = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
          el(
            'div',
            { className: 'vocasnap-header-top' },
            el('div', { className: 'vocasnap-title-wrap' }, wordHeadingEl),
            el('div', { className: 'vocasnap-actions' }, saveBtn, closeBtn)
          ),
          pronNode
        ),
        folderUi.row,
        feedback,
        el(
          'div',
          { className: 'vocasnap-body' },
          el(
            'div',
            { className: 'vocasnap-primary-box' },
            el(
              'div',
              { className: 'vocasnap-primary-head' },
              el('div', { className: 'vocasnap-primary-label', text: 'Nghĩa chính' }),
              editBtn
            ),
            primaryBody
          ),
          contextSection,
          viDictSection,
          dictNode
        )
      );

      if (result.dictPending && contextOpts.dictPromise) {
        contextOpts.dictPromise.then((dictResp) => {
          if (contextOpts.requestId !== currentRequestId) return;
          result.dictPending = false;
          result.dictionary = dictResp?.ok ? dictResp.dictionary || null : null;

          if (result.dictionary?.word) {
            wordHeadingEl.textContent = result.dictionary.word;
          }

          const nextPron = buildPronunciationRow(result.query, result.dictionary, false);
          pronNode.replaceWith(nextPron);
          pronNode = nextPron;

          if ((!result.viDict || result.viDict.length === 0) && dictResp?.lemmaViDict?.length) {
            result.viDict = dictResp.lemmaViDict;
            const nextViDict = buildViDictSection(result.viDict);
            if (nextViDict) dictNode.before(nextViDict);
            if (!result.customViMeaning && dictResp.lemmaTranslation) {
              result.customViMeaning = dictResp.lemmaTranslation;
              primaryTextEl.textContent = dictResp.lemmaTranslation;
            }
          }

          const nextDict = buildDictSection(result.dictionary);
          dictNode.replaceWith(nextDict);
          dictNode = nextDict;

          // Gently clamp vertically only if card expansion overflows bottom viewport
          const rect = card.getBoundingClientRect();
          const maxBottom = window.innerHeight - 12;
          if (rect.bottom > maxBottom) {
            const nextTop = Math.max(12, Math.round(rect.top - (rect.bottom - maxBottom)));
            card.style.top = `${nextTop}px`;
          }
        });
      }
    } else {
      const copyBtn = el('button', {
        type: 'button',
        className: 'vocasnap-btn vocasnap-copy-btn',
        title: 'Sao chép bản dịch',
        text: 'Sao chép',
        on: {
          click: async () => {
            try {
              await navigator.clipboard.writeText(result.translation || '');
              copyBtn.textContent = 'Đã chép ✓';
              setTimeout(() => {
                copyBtn.textContent = 'Sao chép';
              }, 1500);
            } catch {
              copyBtn.textContent = 'Lỗi chép';
            }
          }
        }
      });

      const ukSentenceBtn = buildSpeakPill('uk', result.query, '', '', true);
      const usSentenceBtn = buildSpeakPill('us', result.query, '', '', true);

      card = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
          el(
            'div',
            { className: 'vocasnap-header-top' },
            el(
              'div',
              { className: 'vocasnap-title-wrap' },
              el('span', { className: 'vocasnap-mode-badge', text: 'Dịch câu / đoạn văn' })
            ),
            el('div', { className: 'vocasnap-actions' }, ukSentenceBtn, usSentenceBtn, copyBtn, saveBtn, closeBtn)
          )
        ),
        folderUi.row,
        feedback,
        el(
          'div',
          { className: 'vocasnap-body' },
          el(
            'div',
            { className: 'vocasnap-primary-box' },
            el('div', { className: 'vocasnap-primary-label', text: 'Bản dịch tiếng Việt' }),
            el('div', {
              className: 'vocasnap-sentence-text',
              text: result.translation || 'Chưa có bản dịch'
            })
          ),
          el(
            'details',
            { className: 'vocasnap-details' },
            el('summary', { text: 'Văn bản gốc' }),
            el('div', { className: 'vocasnap-original-text', text: result.query })
          )
        )
      );
    }

    root.appendChild(card);
    positionElement(card, anchorRect);
  }

  async function performLookup(text, anchorRect, contextSentence = '') {
    const requestId = ++currentRequestId;
    currentAnchorRect = anchorRect;
    showLoadingCard(text, anchorRect);

    const lookupPromise = sendRuntimeMessage({ type: 'LOOKUP_FAST', text });
    const shouldTranslateCtx =
      Boolean(contextSentence) &&
      settings.contextTranslation !== false &&
      isSingleWordLocal(text);
    const ctxPromise = shouldTranslateCtx
      ? sendRuntimeMessage({ type: 'TRANSLATE_TEXT', text: contextSentence })
      : null;

    const resp = await lookupPromise;
    if (requestId !== currentRequestId) return;

    if (!resp.ok) {
      renderResultCard({ ...resp, retryQuery: text, contextSentence }, anchorRect);
      return;
    }

    const dictPromise =
      resp.mode === 'word' && resp.dictPending
        ? sendRuntimeMessage({
            type: 'LOOKUP_DICT',
            word: resp.query,
            needLemmaViDict: !resp.viDict?.length
          })
        : null;

    resp.contextSentence = contextSentence || '';
    resp.contextTranslation = '';
    renderResultCard(resp, anchorRect, { ctxPromise, dictPromise, requestId });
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
      if (container && container.childElementCount > 0) {
        clearOverlay();
      }
    },
    true
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && container && container.childElementCount > 0) {
      clearOverlay();
    }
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
