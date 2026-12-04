(() => {
  if (window.__VOCASNAP_LOADED__) return;
  window.__VOCASNAP_LOADED__ = true;

  const VIETNAMESE_DIACRITIC_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
  const VIETNAMESE_DIACRITIC_GLOBAL_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi;

  let settings = {
    enabled: true,
    triggerMode: 'auto',
    disabledDomains: []
  };

  let host = null;
  let shadow = null;
  let container = null;
  let currentRequestId = 0;
  let currentAnchorRect = null;
  let lastResult = null;
  let lastMousePos = { x: window.innerWidth / 2, y: 120 };
  let mouseUpTimer = null;

  const STYLES = `
    :host {
      all: initial;
      position: fixed;
      top: 0;
      left: 0;
      width: 0;
      height: 0;
      z-index: 2147483647;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    .vocasnap-layer {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
    }
    .vocasnap-trigger {
      position: fixed;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid #4338ca;
      background: linear-gradient(135deg, #4f46e5, #7c3aed);
      color: #ffffff;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(79, 70, 229, 0.35), 0 2px 6px rgba(15, 23, 42, 0.16);
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      user-select: none;
      font-family: inherit;
    }
    .vocasnap-trigger:hover {
      transform: translateY(-1px);
      box-shadow: 0 10px 24px rgba(79, 70, 229, 0.42), 0 3px 8px rgba(15, 23, 42, 0.2);
    }
    .vocasnap-trigger-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.22);
      font-size: 11px;
      font-weight: 700;
    }
    .vocasnap-card {
      position: fixed;
      pointer-events: auto;
      width: 380px;
      max-width: calc(100vw - 24px);
      max-height: 440px;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.18), 0 4px 12px rgba(15, 23, 42, 0.08);
      overflow: hidden;
      font-size: 13.5px;
      line-height: 1.5;
      animation: vocasnapFadeIn 0.14s ease-out;
    }
    @keyframes vocasnapFadeIn {
      from { opacity: 0; transform: translateY(4px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .vocasnap-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 14px 10px;
      background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
      border-bottom: 1px solid #e2e8f0;
      flex-shrink: 0;
    }
    .vocasnap-title-wrap {
      min-width: 0;
      flex: 1;
    }
    .vocasnap-word-row {
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: 8px;
    }
    .vocasnap-word {
      margin: 0;
      font-size: 17px;
      font-weight: 700;
      color: #0f172a;
      word-break: break-word;
    }
    .vocasnap-phonetic {
      font-size: 12.5px;
      color: #64748b;
      font-family: "Segoe UI", Arial, sans-serif;
    }
    .vocasnap-mode-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 9px;
      border-radius: 999px;
      background: #eef2ff;
      color: #4f46e5;
      font-size: 11.5px;
      font-weight: 600;
    }
    .vocasnap-actions {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }
    .vocasnap-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      height: 28px;
      padding: 0 9px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #334155;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.12s, border-color 0.12s, color 0.12s;
      font-family: inherit;
    }
    .vocasnap-btn:hover {
      background: #f1f5f9;
      border-color: #cbd5e1;
      color: #0f172a;
    }
    .vocasnap-btn-icon {
      width: 28px;
      padding: 0;
      font-size: 14px;
    }
    .vocasnap-btn-save.saved {
      background: #fef3c7;
      border-color: #f59e0b;
      color: #b45309;
    }
    .vocasnap-btn-save:not(.saved):hover {
      background: #eef2ff;
      border-color: #c7d2fe;
      color: #4f46e5;
    }
    .vocasnap-btn-close {
      width: 26px;
      height: 26px;
      padding: 0;
      border: none;
      background: transparent;
      color: #64748b;
      font-size: 17px;
      line-height: 1;
      border-radius: 6px;
      cursor: pointer;
    }
    .vocasnap-btn-close:hover {
      background: #f1f5f9;
      color: #0f172a;
    }
    .vocasnap-body {
      padding: 12px 14px 14px;
      overflow-y: auto;
      flex: 1;
    }
    .vocasnap-body::-webkit-scrollbar {
      width: 6px;
    }
    .vocasnap-body::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 999px;
    }
    .vocasnap-primary-box {
      padding: 10px 12px;
      border-radius: 10px;
      background: #eef2ff;
      border: 1px solid #e0e7ff;
      margin-bottom: 12px;
    }
    .vocasnap-primary-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #4f46e5;
      margin-bottom: 3px;
    }
    .vocasnap-primary-text {
      font-size: 15px;
      font-weight: 600;
      color: #1e1b4b;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .vocasnap-sentence-text {
      font-size: 14px;
      font-weight: 500;
      color: #1e1b4b;
      line-height: 1.58;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .vocasnap-section {
      margin-top: 11px;
    }
    .vocasnap-section-title {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #64748b;
      margin-bottom: 6px;
    }
    .vocasnap-vidict-row {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 6px;
      font-size: 13px;
    }
    .vocasnap-pos-tag {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 6px;
      background: #f1f5f9;
      color: #475569;
      font-size: 11px;
      font-weight: 600;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .vocasnap-vidict-terms {
      color: #1e293b;
      line-height: 1.45;
    }
    .vocasnap-meaning-block {
      padding-top: 8px;
      margin-top: 8px;
      border-top: 1px dashed #e2e8f0;
    }
    .vocasnap-meaning-block:first-child {
      border-top: none;
      margin-top: 0;
      padding-top: 0;
    }
    .vocasnap-def-list {
      margin: 5px 0 0 16px;
      padding: 0;
      color: #334155;
      font-size: 12.8px;
    }
    .vocasnap-def-list li {
      margin-bottom: 5px;
    }
    .vocasnap-example {
      margin-top: 2px;
      font-style: italic;
      color: #64748b;
      font-size: 12.2px;
    }
    .vocasnap-synonyms {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      margin-top: 6px;
    }
    .vocasnap-syn-label {
      font-size: 11.5px;
      color: #64748b;
      margin-right: 2px;
    }
    .vocasnap-syn-chip {
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      color: #4f46e5;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      font-family: inherit;
    }
    .vocasnap-syn-chip:hover {
      background: #eef2ff;
      border-color: #c7d2fe;
    }
    .vocasnap-details {
      margin-top: 10px;
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      background: #f8fafc;
      padding: 7px 10px;
    }
    .vocasnap-details summary {
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
      color: #475569;
      user-select: none;
    }
    .vocasnap-original-text {
      margin-top: 6px;
      font-size: 12.5px;
      color: #475569;
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 120px;
      overflow-y: auto;
    }
    .vocasnap-loading {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 18px 16px;
      color: #475569;
      font-size: 13.5px;
      font-weight: 500;
    }
    .vocasnap-spinner {
      width: 18px;
      height: 18px;
      border: 2.5px solid #e2e8f0;
      border-top-color: #4f46e5;
      border-radius: 50%;
      animation: vocasnapSpin 0.7s linear infinite;
      flex-shrink: 0;
    }
    @keyframes vocasnapSpin {
      to { transform: rotate(360deg); }
    }
    .vocasnap-error {
      padding: 14px;
      color: #b91c1c;
      font-size: 13px;
    }
    .vocasnap-error-actions {
      margin-top: 10px;
    }
    .vocasnap-footer-hint {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid #f1f5f9;
      font-size: 11.5px;
      color: #94a3b8;
    }
    .vocasnap-folder-row {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 14px;
      background: #fafbff;
      border-bottom: 1px solid #eef2ff;
      flex-shrink: 0;
      font-size: 12px;
    }
    .vocasnap-folder-label {
      color: #64748b;
      font-weight: 600;
      white-space: nowrap;
    }
    .vocasnap-folder-select {
      min-width: 0;
      max-width: 220px;
      height: 26px;
      padding: 0 6px;
      border-radius: 7px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      color: #334155;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      outline: none;
    }
    .vocasnap-folder-select:focus {
      border-color: #4f46e5;
    }
    .vocasnap-folder-status {
      color: #059669;
      font-size: 11.5px;
      font-weight: 600;
      opacity: 0;
      transition: opacity 0.2s;
    }
    .vocasnap-folder-status.show {
      opacity: 1;
    }
  `;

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
      styleEl.textContent = STYLES;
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
    lastResult = null;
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

  function speak(text, audioUrl) {
    const speakFallback = () => {
      try {
        if (!('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.95;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis failures
      }
    };

    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(speakFallback);
        }
        audio.addEventListener('error', speakFallback, { once: true });
        return;
      } catch {
        speakFallback();
        return;
      }
    }

    speakFallback();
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

  function showFloatingTrigger(text, anchorRect) {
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
            performLookup(text, anchorRect);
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

  function buildSavePayload(result) {
    const dict = result.dictionary;
    const firstMeaning = dict?.meanings?.[0];
    const firstDef = firstMeaning?.definitions?.[0];
    const viExtra = Array.isArray(result.viDict)
      ? result.viDict.flatMap((g) => g.terms.slice(0, 3)).slice(0, 8)
      : [];

    return {
      word: result.query,
      isWord: result.mode === 'word',
      phonetic: dict?.phonetic || '',
      partOfSpeech: firstMeaning?.partOfSpeechVi || result.viDict?.[0]?.pos || '',
      viMeaning: result.translation || '',
      viExtra,
      enDefinition: firstDef?.definition || '',
      example: firstDef?.example || '',
      audioUrl: dict?.audioUrl || '',
      sourceUrl: window.location.href,
      sourceTitle: document.title || '',
      folderId: typeof result.targetFolderId === 'string' ? result.targetFolderId : undefined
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
      }
    });

    updateLabel();
    fillOptions();

    return {
      row: el('div', { className: 'vocasnap-folder-row' }, label, select, status),
      updateLabel
    };
  }

  function renderResultCard(result, anchorRect) {
    const root = ensureShadowRoot();
    root.replaceChildren();
    lastResult = result;

    if (!result.ok) {
      const errorCard = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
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
                  if (result.retryQuery) performLookup(result.retryQuery, anchorRect);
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

    const saveBtn = el('button', {
      type: 'button',
      className: `vocasnap-btn vocasnap-btn-save${result.saved ? ' saved' : ''}`,
      title: isWord ? 'Lưu vào sổ từ vựng' : 'Lưu câu vào sổ từ vựng',
      text: saveLabel,
      on: {
        click: async () => {
          if (!lastResult) return;
          saveBtn.disabled = true;
          if (lastResult.saved) {
            const resp = await sendRuntimeMessage({
              type: 'REMOVE_VOCAB',
              id: lastResult.savedId
            });
            if (resp.ok) {
              lastResult.saved = false;
              saveBtn.classList.remove('saved');
              saveBtn.textContent = isWord ? '☆ Lưu từ' : '☆ Lưu câu';
              folderUi.updateLabel();
            }
          } else {
            const resp = await sendRuntimeMessage({
              type: 'SAVE_VOCAB',
              item: buildSavePayload(lastResult)
            });
            if (resp.ok) {
              lastResult.saved = true;
              lastResult.savedId = resp.item?.id || lastResult.savedId;
              saveBtn.classList.add('saved');
              saveBtn.textContent = '★ Đã lưu';
              folderUi.updateLabel();
            }
          }
          saveBtn.disabled = false;
        }
      }
    });

    const speakBtn = el('button', {
      type: 'button',
      className: 'vocasnap-btn vocasnap-btn-icon vocasnap-speak-btn',
      title: isWord ? 'Phát âm' : 'Đọc tiếng Anh',
      text: '🔊',
      on: {
        click: () => speak(result.query, dict?.audioUrl || '')
      }
    });

    const closeBtn = el('button', {
      type: 'button',
      className: 'vocasnap-btn-close',
      title: 'Đóng (Esc)',
      text: '×',
      on: { click: clearOverlay }
    });

    let card;

    if (isWord) {
      const viDictSection =
        Array.isArray(result.viDict) && result.viDict.length > 0
          ? el(
              'div',
              { className: 'vocasnap-section' },
              el('div', { className: 'vocasnap-section-title', text: 'Nghĩa chi tiết (Anh - Việt)' }),
              ...result.viDict.map((g) =>
                el(
                  'div',
                  { className: 'vocasnap-vidict-row' },
                  el('span', { className: 'vocasnap-pos-tag', text: g.pos || g.posEn }),
                  el('span', { className: 'vocasnap-vidict-terms', text: g.terms.join(', ') })
                )
              )
            )
          : null;

      const dictSection = dict?.meanings?.length
        ? el(
            'div',
            { className: 'vocasnap-section' },
            el('div', { className: 'vocasnap-section-title', text: 'Từ điển Anh - Anh' }),
            ...dict.meanings.map((m) =>
              el(
                'div',
                { className: 'vocasnap-meaning-block' },
                el('span', {
                  className: 'vocasnap-pos-tag',
                  text: `${m.partOfSpeechVi || m.partOfSpeech} · ${m.partOfSpeech}`
                }),
                el(
                  'ol',
                  { className: 'vocasnap-def-list' },
                  ...m.definitions.map((d) =>
                    el(
                      'li',
                      null,
                      el('div', { text: d.definition }),
                      d.example ? el('div', { className: 'vocasnap-example', text: `“${d.example}”` }) : null
                    )
                  )
                ),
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
              )
            )
          )
        : el('div', {
            className: 'vocasnap-footer-hint',
            text: 'Không tìm thấy định nghĩa Anh-Anh chi tiết cho từ này.'
          });

      card = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
          el(
            'div',
            { className: 'vocasnap-title-wrap' },
            el(
              'div',
              { className: 'vocasnap-word-row' },
              el('h3', { className: 'vocasnap-word', text: dict?.word || result.query }),
              dict?.phonetic ? el('span', { className: 'vocasnap-phonetic', text: dict.phonetic }) : null
            )
          ),
          el('div', { className: 'vocasnap-actions' }, speakBtn, saveBtn, closeBtn)
        ),
        folderUi.row,
        el(
          'div',
          { className: 'vocasnap-body' },
          el(
            'div',
            { className: 'vocasnap-primary-box' },
            el('div', { className: 'vocasnap-primary-label', text: 'Nghĩa tiếng Việt' }),
            el('div', {
              className: 'vocasnap-primary-text',
              text: result.translation || 'Chưa có bản dịch'
            })
          ),
          viDictSection,
          dictSection
        )
      );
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

      card = el(
        'div',
        { className: 'vocasnap-card' },
        el(
          'div',
          { className: 'vocasnap-header' },
          el(
            'div',
            { className: 'vocasnap-title-wrap' },
            el('span', { className: 'vocasnap-mode-badge', text: 'Dịch câu / đoạn văn' })
          ),
          el('div', { className: 'vocasnap-actions' }, speakBtn, copyBtn, saveBtn, closeBtn)
        ),
        folderUi.row,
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

  async function performLookup(text, anchorRect) {
    const requestId = ++currentRequestId;
    currentAnchorRect = anchorRect;
    showLoadingCard(text, anchorRect);

    const resp = await sendRuntimeMessage({ type: 'LOOKUP', text });
    if (requestId !== currentRequestId) return;

    if (!resp.ok) {
      renderResultCard({ ...resp, retryQuery: text }, anchorRect);
      return;
    }

    renderResultCard(resp, anchorRect);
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

        if (settings.triggerMode === 'icon') {
          showFloatingTrigger(text, anchorRect);
        } else {
          performLookup(text, anchorRect);
        }
      }, 150);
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
      const anchorRect = getSelectionRect(selection) || currentAnchorRect || {
        left: lastMousePos.x,
        right: lastMousePos.x,
        top: lastMousePos.y,
        bottom: lastMousePos.y,
        width: 0,
        height: 0
      };
      performLookup(message.text, anchorRect);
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
