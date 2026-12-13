(() => {
  let vocabList = [];
  let settings = {
    enabled: true,
    triggerMode: 'auto',
    cardMode: 'full',
    disabledDomains: [],
    defaultFolderId: '',
    contextTranslation: true
  };
  let folders = [];
  let folderFilter = 'all'; // 'all' | 'none' | folderId
  let folderPanelMode = null; // null | 'create' | 'rename'
  let fcFolder = 'all';
  let vocabFilter = 'all';
  let searchQuery = '';
  let fcFilter = 'learning';
  let fcIndex = 0;
  let fcFlipped = false;
  let fcDeck = [];
  let currentHostname = '';
  let lastQuickResult = null;
  let quickRequestId = 0;

  const masterToggle = document.getElementById('masterToggle');
  const vocabCountBadge = document.getElementById('vocabCountBadge');
  const vocabSearch = document.getElementById('vocabSearch');
  const vocabListContainer = document.getElementById('vocabListContainer');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const exportTxtBtn = document.getElementById('exportTxtBtn');
  const clearAllBtn = document.getElementById('clearAllBtn');

  const quickInput = document.getElementById('quickInput');
  const quickLookupBtn = document.getElementById('quickLookupBtn');
  const quickResultContainer = document.getElementById('quickResultContainer');

  const fcCounter = document.getElementById('fcCounter');
  const fcShuffleBtn = document.getElementById('fcShuffleBtn');
  const flashcardStage = document.getElementById('flashcardStage');

  const settingEnabled = document.getElementById('settingEnabled');
  const settingCardMode = document.getElementById('settingCardMode');
  const currentDomainTitle = document.getElementById('currentDomainTitle');
  const currentDomainDesc = document.getElementById('currentDomainDesc');
  const toggleCurrentDomainBtn = document.getElementById('toggleCurrentDomainBtn');
  const disabledDomainsList = document.getElementById('disabledDomainsList');

  const folderBar = document.getElementById('folderBar');
  const folderPanel = document.getElementById('folderPanel');
  const fcFolderSelect = document.getElementById('fcFolderSelect');
  const settingDefaultFolder = document.getElementById('settingDefaultFolder');
  const settingContextTranslation = document.getElementById('settingContextTranslation');

  const UNCATEGORIZED_LABEL = 'Chưa phân loại';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function notify(text, token) {
    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.textContent = text;
    if (token) {
      const undo = document.createElement('button');
      undo.className = 'mini-btn';
      undo.textContent = 'Hoàn tác';
      undo.addEventListener('click', async () => {
        undo.disabled = true;
        const resp = await sendMessage({ type: 'UNDO_REMOVE', token });
        notice.remove();
        if (resp.ok) {
          vocabList = resp.vocabList;
          folders = resp.folders;
          refreshAll();
        }
      });
      notice.appendChild(undo);
    }
    document.getElementById('notifications').appendChild(notice);
    setTimeout(() => notice.remove(), 5000);
  }

  function sendMessage(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: false, error: 'Không có phản hồi.' });
      });
    }).then((resp) => {
      if (!resp.ok && !['FETCH_AUDIO', 'LOOKUP_FAST', 'LOOKUP_DICT', 'TRANSLATE_BATCH'].includes(payload.type)) {
        notify(resp.error || 'Không thể lưu thay đổi.');
      }
      return resp;
    });
  }

  function playAccent(text, accent, audioUrl, buttonEl) {
    if (window.VocaSnapSpeech) {
      window.VocaSnapSpeech.speak({
        text,
        accent,
        audioUrl,
        sendMessage,
        buttonEl
      });
    }
  }

  function posClassOf(posEn, posVi) {
    return window.VocaSnapSpeech ? window.VocaSnapSpeech.getPosClass(posEn, posVi) : 'pos-other';
  }

  function buildSpeakPillHtml(accent, ipaText = '', compact = false) {
    const label = accent === 'uk' ? 'UK' : 'US';
    const title = accent === 'uk' ? 'Phát âm giọng Anh - Anh (UK)' : 'Phát âm giọng Anh - Mỹ (US)';
    return `<button type="button" class="speak-pill ${accent}${compact ? ' compact' : ''}" data-accent="${accent}" title="${title}"><span>🔊 ${label}</span>${
      ipaText ? `<span class="speak-ipa">${escapeHtml(ipaText)}</span>` : ''
    }</button>`;
  }

  function buildPronRowHtml(info, { compact = false, loading = false } = {}) {
    const ipa = window.VocaSnapSpeech
      ? window.VocaSnapSpeech.resolveIpaDisplay(info || {})
      : { uk: '', us: '', shared: info?.phonetic || '' };
    const hasIpa = Boolean(ipa.uk || ipa.us || ipa.shared);
    return `
      <div class="pron-row">
        ${buildSpeakPillHtml('uk', ipa.uk, compact)}
        ${buildSpeakPillHtml('us', ipa.us, compact)}
        ${ipa.shared ? `<span class="ipa-chip">${escapeHtml(ipa.shared)}</span>` : ''}
        ${!hasIpa && loading ? '<span class="ipa-loading">Đang tải IPA…</span>' : ''}
      </div>
    `;
  }

  function bindSpeakButtons(root, text, audioUk = '', audioUs = '', stopProp = false) {
    root.querySelectorAll('.speak-pill[data-accent]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (stopProp) e.stopPropagation();
        const accent = btn.getAttribute('data-accent') === 'uk' ? 'uk' : 'us';
        const url = accent === 'uk' ? audioUk : audioUs;
        playAccent(text, accent, url || '', btn);
      });
    });
  }

  function buildExampleBoxHtml(example, exampleVi, word) {
    if (!example) return '';
    return `
      <div class="example-box">
        <div class="example-tag">Ví dụ</div>
        <div class="example-en">${highlightWordHtml(example, word, 'ex-mark')}</div>
        ${exampleVi ? `<div class="example-vi"><span class="ex-arrow">→</span>${escapeHtml(exampleVi)}</div>` : ''}
      </div>
    `;
  }

  function updateCountBadge() {
    vocabCountBadge.textContent = `${vocabList.length} từ`;
  }

  /* Folders */
  function folderIdOf(item) {
    const id = item?.folderId || '';
    return id && folders.some((f) => f.id === id) ? id : '';
  }

  function folderName(id) {
    if (!id) return UNCATEGORIZED_LABEL;
    return folders.find((f) => f.id === id)?.name || UNCATEGORIZED_LABEL;
  }

  function matchesFolder(item, filter) {
    if (filter === 'all') return true;
    if (filter === 'none') return folderIdOf(item) === '';
    return folderIdOf(item) === filter;
  }

  function isValidFolderFilter(filter) {
    if (filter === 'all') return true;
    if (filter === 'none') return folders.length > 0;
    return folders.some((f) => f.id === filter);
  }

  function folderEntries() {
    return [['', UNCATEGORIZED_LABEL], ...folders.map((f) => [f.id, f.name])];
  }

  function buildOptions(entries, selected) {
    return entries
      .map(
        ([value, label]) =>
          `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`
      )
      .join('');
  }

  function renderFolderBar(scrollToActive = false) {
    if (!isValidFolderFilter(folderFilter)) folderFilter = 'all';

    const counts = new Map();
    let noneCount = 0;
    vocabList.forEach((v) => {
      const id = folderIdOf(v);
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
      else noneCount++;
    });

    const chips = [{ key: 'all', label: 'Tất cả', count: vocabList.length }];
    if (folders.length > 0) {
      chips.push({ key: 'none', label: UNCATEGORIZED_LABEL, count: noneCount });
      folders.forEach((f) => chips.push({ key: f.id, label: f.name, count: counts.get(f.id) || 0, isFolder: true }));
    }

    folderBar.innerHTML =
      chips
        .map(
          (c) => `
            <button type="button" class="folder-chip ${folderFilter === c.key ? 'active' : ''}" data-folder="${escapeHtml(c.key)}" title="${escapeHtml(c.label)}">
              ${c.isFolder ? '<span class="folder-chip-icon">📁</span>' : ''}
              <span class="folder-chip-name">${escapeHtml(c.label)}</span>
              <span class="folder-chip-count">${c.count}</span>
            </button>
          `
        )
        .join('') +
      `<button type="button" class="folder-chip folder-chip-add" id="addFolderBtn" title="Tạo thư mục mới">＋ Thư mục</button>`;

    folderBar.querySelectorAll('.folder-chip[data-folder]').forEach((chip) => {
      chip.addEventListener('click', () => {
        folderFilter = chip.getAttribute('data-folder');
        folderPanelMode = null;
        renderVocabList();
      });
    });

    document.getElementById('addFolderBtn').addEventListener('click', () => {
      folderPanelMode = 'create';
      renderFolderPanel();
    });

    if (scrollToActive) {
      const active = folderBar.querySelector('.folder-chip.active');
      if (active) {
        folderBar.scrollLeft = active.offsetLeft - folderBar.clientWidth / 2 + active.offsetWidth / 2;
      }
    }
  }

  function renderFolderPanel(errorMsg = '', draftValue = null) {
    const activeFolder = folders.find((f) => f.id === folderFilter);
    if (folderPanelMode === 'rename' && !activeFolder) folderPanelMode = null;

    if (folderPanelMode) {
      const isRename = folderPanelMode === 'rename';
      const value = draftValue !== null ? draftValue : isRename ? activeFolder.name : '';
      folderPanel.hidden = false;
      folderPanel.innerHTML = `
        <form class="folder-form" id="folderForm">
          <input
            type="text"
            id="folderNameInput"
            class="folder-name-input"
            maxlength="40"
            placeholder="${isRename ? 'Tên mới cho thư mục' : 'Tên thư mục, VD: IELTS, Công việc...'}"
            value="${escapeHtml(value)}"
          />
          <button type="submit" class="mini-btn primary">${isRename ? 'Lưu' : 'Tạo'}</button>
          <button type="button" class="mini-btn" id="folderCancelBtn">Hủy</button>
        </form>
        ${errorMsg ? `<div class="folder-error">${escapeHtml(errorMsg)}</div>` : ''}
      `;

      const form = document.getElementById('folderForm');
      const input = document.getElementById('folderNameInput');
      const cancel = () => {
        folderPanelMode = null;
        renderFolderPanel();
      };

      input.focus();
      if (isRename && draftValue === null) input.select();
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          cancel();
        }
      });
      document.getElementById('folderCancelBtn').addEventListener('click', cancel);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) {
          renderFolderPanel('Vui lòng nhập tên thư mục.', input.value);
          return;
        }
        const resp = await sendMessage(
          isRename
            ? { type: 'RENAME_FOLDER', id: activeFolder.id, name }
            : { type: 'CREATE_FOLDER', name }
        );
        if (!resp.ok) {
          renderFolderPanel(resp.error || 'Không thể lưu thư mục.', input.value);
          return;
        }
        folders = resp.folders;
        if (!isRename && resp.folder) folderFilter = resp.folder.id;
        folderPanelMode = null;
        refreshAll();
        renderFolderBar(true);
      });
      return;
    }

    if (activeFolder) {
      const count = vocabList.filter((v) => folderIdOf(v) === activeFolder.id).length;
      folderPanel.hidden = false;
      folderPanel.innerHTML = `
        <div class="folder-info">
          <span class="folder-info-name" title="${escapeHtml(activeFolder.name)}">📁 ${escapeHtml(activeFolder.name)}</span>
          <span class="folder-info-count">${count} từ</span>
        </div>
        <div class="folder-actions">
          <button type="button" class="mini-btn" id="renameFolderBtn">Đổi tên</button>
          <button type="button" class="mini-btn danger" id="deleteFolderBtn">Xóa thư mục</button>
        </div>
      `;

      document.getElementById('renameFolderBtn').addEventListener('click', () => {
        folderPanelMode = 'rename';
        renderFolderPanel();
      });

      document.getElementById('deleteFolderBtn').addEventListener('click', async () => {
        const msg = count > 0
          ? `Xóa thư mục "${activeFolder.name}"?\n${count} từ bên trong sẽ được chuyển về "${UNCATEGORIZED_LABEL}" (không bị mất).`
          : `Xóa thư mục "${activeFolder.name}"?`;
        if (!window.confirm(msg)) return;
        const resp = await sendMessage({ type: 'DELETE_FOLDER', id: activeFolder.id });
        if (resp.ok) {
          folders = resp.folders;
          vocabList = resp.vocabList;
          if (resp.settings) settings = { ...settings, ...resp.settings };
          folderFilter = 'all';
          refreshAll();
        }
      });
      return;
    }

    folderPanel.hidden = true;
    folderPanel.innerHTML = '';
  }

  function renderFcFolderSelect() {
    if (!isValidFolderFilter(fcFolder)) fcFolder = 'all';
    const entries = [['all', 'Tất cả thư mục']];
    if (folders.length > 0) {
      entries.push(['none', UNCATEGORIZED_LABEL], ...folders.map((f) => [f.id, f.name]));
    }
    fcFolderSelect.innerHTML = buildOptions(entries, fcFolder);
    fcFolderSelect.parentElement.hidden = folders.length === 0;
  }

  function renderDefaultFolderSelect() {
    const current = folders.some((f) => f.id === settings.defaultFolderId) ? settings.defaultFolderId : '';
    settingDefaultFolder.innerHTML = buildOptions(folderEntries(), current);
    settingDefaultFolder.disabled = folders.length === 0;
    settingDefaultFolder.title = folders.length === 0 ? 'Hãy tạo thư mục ở tab Từ vựng trước' : '';
  }

  function refreshAll({ resetDeck = false } = {}) {
    renderVocabList();
    renderFcFolderSelect();
    rebuildFlashcardDeck(resetDeck);
    renderDefaultFolderSelect();
    if (lastQuickResult?.ok) renderQuickResult(lastQuickResult);
  }

  // A quick save can finish before its pronunciation or examples arrive.
  chrome.storage.onChanged.addListener((changes, area) => {
    const next = changes.vocabList?.newValue;
    if (area !== 'local' || !Array.isArray(next) || next.length !== vocabList.length) return;
    const details = ['phonetic', 'phoneticUk', 'phoneticUs', 'audioUk', 'audioUs',
      'partOfSpeech', 'enDefinition', 'viDefinition', 'example', 'exampleVi', 'contextTranslation'];
    let changed = false;
    for (let i = 0; i < next.length; i++) {
      const card = vocabList[i];
      if (next[i].id !== card.id || next[i].viMeaning !== card.viMeaning) continue;
      for (const field of details) {
        if (!card[field] && next[i][field]) {
          card[field] = next[i][field];
          changed = true;
        }
      }
    }
    if (!changed) return;
    if (!vocabListContainer.querySelector('input:focus, .vocab-vi-input')) renderVocabList();
    renderFlashcards();
  });

  function highlightWordHtml(sentence, word, markClass = 'ctx-mark') {
    const safeSentence = escapeHtml(sentence || '');
    const cleanWord = String(word || '').trim();
    if (!cleanWord) return safeSentence;
    const escapedWord = escapeHtml(cleanWord).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(\\b${escapedWord}\\b)`, 'gi');
    return safeSentence.replace(re, `<mark class="${markClass}">$1</mark>`);
  }

  function searchKey(text) {
    return (text || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0111/g, 'd');
  }

  function getFilteredVocab() {
    const q = searchKey(searchQuery.trim());
    return vocabList.filter((item) => {
      if (!matchesFolder(item, folderFilter)) return false;
      if (vocabFilter === 'learning' && item.mastered) return false;
      if (vocabFilter === 'mastered' && !item.mastered) return false;
      if (!q) return true;
      return [item.word, item.viMeaning, item.note, item.contextSentence, item.contextTranslation]
        .some((value) => searchKey(value).includes(q));
    });
  }

  function renderVocabList() {
    updateCountBadge();
    renderFolderBar();
    if (!folderPanelMode) renderFolderPanel();
    const items = getFilteredVocab();

    if (items.length === 0) {
      const folderItemsCount = vocabList.filter((v) => matchesFolder(v, folderFilter)).length;
      let title = 'Không tìm thấy kết quả phù hợp';
      let desc = 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.';
      if (vocabList.length === 0) {
        title = 'Chưa có từ vựng nào được lưu';
        desc = 'Bôi đen từ tiếng Anh trên trang web hoặc dùng tab Tra nhanh rồi bấm "Lưu từ".';
      } else if (folderItemsCount === 0 && folderFilter !== 'all') {
        title = 'Thư mục này chưa có từ nào';
        desc = 'Khi lưu từ, chọn thư mục ở mục "📁 Lưu vào", hoặc chuyển từ có sẵn bằng menu 📁 trên mỗi thẻ.';
      }
      vocabListContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-title">${escapeHtml(title)}</div>
          <div>${escapeHtml(desc)}</div>
        </div>
      `;
      return;
    }

    vocabListContainer.innerHTML = items
      .map((item) => {
        const posHtml = item.partOfSpeech
          ? `<span class="pos-badge ${posClassOf(item.partOfSpeech, item.partOfSpeech)}">${escapeHtml(item.partOfSpeech)}</span>`
          : '';
        const pronHtml = buildPronRowHtml(item, { compact: true });
        const defText = item.viDefinition || item.enDefinition;
        const defHtml = defText ? `<div class="vocab-en">${escapeHtml(defText)}</div>` : '';
        const exHtml = buildExampleBoxHtml(item.example, item.exampleVi, item.word);
        const ctxHtml = item.contextSentence
          ? `
            <div class="vocab-context">
              <div class="vocab-context-orig">${highlightWordHtml(item.contextSentence, item.word)}</div>
              ${item.contextTranslation ? `<div class="vocab-context-vi">→ ${escapeHtml(item.contextTranslation)}</div>` : ''}
            </div>
          `
          : '';
        const folderSelectHtml = folders.length
          ? `<select class="folder-select vocab-folder-select" title="Chuyển sang thư mục khác">${buildOptions(
              folderEntries().map(([v, l]) => [v, `📁 ${l}`]),
              folderIdOf(item)
            )}</select>`
          : '';

        return `
          <article class="vocab-card ${item.mastered ? 'mastered' : ''}" data-id="${escapeHtml(item.id)}">
            <div class="vocab-card-top">
              <div class="vocab-word-wrap">
                <div class="vocab-word">${escapeHtml(item.word)}</div>
                ${posHtml ? `<div class="vocab-sub">${posHtml}</div>` : ''}
                ${pronHtml}
              </div>
              <div class="vocab-card-actions">
                <button type="button" class="icon-btn btn-master ${item.mastered ? 'mastered-on' : ''}" title="${item.mastered ? 'Đánh dấu chưa thuộc' : 'Đánh dấu đã thuộc'}">✓</button>
                <button type="button" class="icon-btn delete btn-delete" title="Xóa từ này">🗑</button>
              </div>
            </div>
            <div class="vocab-vi-row">
              <div class="vocab-vi">${escapeHtml(item.viMeaning || '')}</div>
              <button type="button" class="icon-btn btn-edit-vi" title="Sửa nghĩa tiếng Việt">✎</button>
            </div>
            ${ctxHtml}
            ${defHtml}
            ${exHtml}
            <div class="vocab-note-row">
              <input
                type="text"
                class="vocab-note-input"
                placeholder="Thêm ghi chú cá nhân..."
                value="${escapeHtml(item.note || '')}"
              />
              ${folderSelectHtml}
            </div>
          </article>
        `;
      })
      .join('');

    const byId = new Map(items.map((item) => [item.id, item]));
    vocabListContainer.querySelectorAll('.vocab-card').forEach((card) => {
      const id = card.getAttribute('data-id');
      const item = byId.get(id);
      if (!item) return;

      bindSpeakButtons(card, item.word, item.audioUk || '', item.audioUs || '');

      card.querySelector('.btn-master').addEventListener('click', async () => {
        const resp = await sendMessage({
          type: 'UPDATE_VOCAB',
          id,
          patch: { mastered: !item.mastered }
        });
        if (resp.ok) {
          vocabList = resp.vocabList;
          renderVocabList();
          rebuildFlashcardDeck(false);
        }
      });

      card.querySelector('.btn-delete').addEventListener('click', async () => {
        const resp = await sendMessage({ type: 'REMOVE_VOCAB', id });
        if (resp.ok) {
          vocabList = resp.vocabList;
          refreshAll();
          if (resp.token) notify('Đã xóa “' + item.word.slice(0, 45) + '”.', resp.token);
        }
      });

      const editViBtn = card.querySelector('.btn-edit-vi');
      if (editViBtn) {
        editViBtn.addEventListener('click', () => {
          const viRow = card.querySelector('.vocab-vi-row');
          if (!viRow) return;
          viRow.innerHTML = `
            <input type="text" class="vocab-vi-input" value="${escapeHtml(item.viMeaning || '')}" placeholder="Nhập nghĩa tiếng Việt..." />
            <button type="button" class="mini-btn primary btn-save-vi">Lưu</button>
          `;
          const viInput = viRow.querySelector('.vocab-vi-input');
          const saveViBtn = viRow.querySelector('.btn-save-vi');

          const commitVi = async () => {
            if (saveViBtn.disabled) return;
            const nextVal = viInput.value.trim();
            if (!nextVal) {
              renderVocabList();
              return;
            }
            saveViBtn.disabled = true;
            const resp = await sendMessage({
              type: 'UPDATE_VOCAB',
              id,
              patch: { viMeaning: nextVal }
            });
            saveViBtn.disabled = false;
            if (resp.ok) {
              vocabList = resp.vocabList;
              refreshAll();
            }
          };

          saveViBtn.addEventListener('click', commitVi);
          viInput.addEventListener('keydown', (e) => {
            if (e.isComposing) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              commitVi();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              renderVocabList();
            }
          });
          viInput.focus();
          viInput.select();
        });
      }

      const noteInput = card.querySelector('.vocab-note-input');
      noteInput.addEventListener('change', async () => {
        const resp = await sendMessage({
          type: 'UPDATE_VOCAB',
          id,
          patch: { note: noteInput.value.trim() }
        });
        if (resp.ok) {
          vocabList = resp.vocabList;
        } else {
          noteInput.value = item.note || '';
        }
      });

      const folderSelect = card.querySelector('.vocab-folder-select');
      if (folderSelect) {
        folderSelect.addEventListener('change', async () => {
          const resp = await sendMessage({
            type: 'UPDATE_VOCAB',
            id,
            patch: { folderId: folderSelect.value }
          });
          if (resp.ok) {
            vocabList = resp.vocabList;
            refreshAll();
          } else {
            folderSelect.value = folderIdOf(item);
          }
        });
      }
    });
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvEscape(val) {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  }

  function getExportItems() {
    return vocabList.filter((v) => matchesFolder(v, folderFilter));
  }

  function getExportBaseName() {
    if (folderFilter === 'all') return 'vocasnap-vocabulary';
    const label = folderFilter === 'none' ? 'chua-phan-loai' : folderName(folderFilter);
    const safe = label.replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '-');
    return `vocasnap-${safe}`;
  }

  exportCsvBtn.addEventListener('click', () => {
    const items = getExportItems();
    if (items.length === 0) return;
    const headers = [
      'Word',
      'Phonetic',
      'PartOfSpeech',
      'Vietnamese',
      'VietnameseDefinition',
      'EnglishDefinition',
      'Example',
      'ExampleTranslation',
      'ContextSentence',
      'Note',
      'Folder',
      'Mastered',
      'SourceURL'
    ];
    const rows = items.map((v) =>
      [
        csvEscape(v.word),
        csvEscape(v.phonetic),
        csvEscape(v.partOfSpeech),
        csvEscape(v.viMeaning),
        csvEscape(v.viDefinition || ''),
        csvEscape(v.enDefinition),
        csvEscape(v.example),
        csvEscape(v.exampleVi || ''),
        csvEscape(v.contextSentence),
        csvEscape(v.note),
        csvEscape(folderName(folderIdOf(v))),
        csvEscape(v.mastered ? 'Yes' : 'No'),
        csvEscape(v.sourceUrl)
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    downloadFile(`${getExportBaseName()}.csv`, csv, 'text/csv;charset=utf-8;');
  });

  exportTxtBtn.addEventListener('click', () => {
    const items = getExportItems();
    if (items.length === 0) return;
    const lines = items.map((v) => {
      const normalize = (s) => String(s ?? '').replace(/\s*\r?\n\s*/g, ' ').trim();
      const word = normalize(v.word);
      const phonetic = (v.phonetic || '').trim();
      const pos = (v.partOfSpeech || '').trim();
      const meaning = normalize(v.viMeaning);
      const note = normalize(v.note);

      let left = word;
      if (phonetic) left += ` ${phonetic}`;
      if (pos) left += ` (${pos})`;

      const rightParts = [];
      if (meaning) rightParts.push(meaning);
      if (note) rightParts.push(`Ghi chú: ${note}`);
      const right = rightParts.join(' | ');

      return right ? `${left}: ${right}` : left;
    });
    const txt = '\uFEFF' + lines.join('\r\n');
    downloadFile(`${getExportBaseName()}.txt`, txt, 'text/plain;charset=utf-8;');
  });

  const backupFile = document.getElementById('backupFile');
  document.getElementById('backupBtn').addEventListener('click', async () => {
    const resp = await sendMessage({ type: 'EXPORT_BACKUP' });
    if (resp.ok) downloadFile('vocasnap-backup.json', JSON.stringify(resp.backup), 'application/json');
  });

  document.getElementById('restoreBtn').addEventListener('click', () => backupFile.click());
  backupFile.addEventListener('change', async () => {
    const file = backupFile.files[0];
    if (!file) return;
    backupFile.value = '';
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      notify('Không đọc được tệp JSON này.');
      return;
    }
    const resp = await sendMessage({ type: 'IMPORT_BACKUP', backup });
    if (!resp.ok) return;
    vocabList = resp.vocabList;
    folders = resp.folders;
    refreshAll();
    notify(`Đã thêm ${resp.added} mục. Bỏ qua ${backup.vocabList.length - resp.added} mục trùng.`);
  });

  clearAllBtn.addEventListener('click', async () => {
    if (vocabList.length === 0) return;
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ từ vựng đã lưu (ở mọi thư mục)?')) return;
    const resp = await sendMessage({ type: 'CLEAR_VOCAB' });
    if (resp.ok) {
      vocabList = [];
      refreshAll({ resetDeck: true });
      notify('Đã xóa toàn bộ từ vựng.', resp.token);
    }
  });

  /* Quick Lookup */
  function buildQuickSavePayload(res, term, pos, replace) {
    return {
      fromLookup: true,
      word: res.query,
      isWord: res.mode === 'word',
      viMeaning: term || res.translation,
      replaceId: replace?.id,
      previousMeaning: replace?.viMeaning,
      selectedPos: pos,
      viDict: res.viDict,
      dictionary: res.dictionary,
      dictPending: res.dictPending,
      sourceTitle: 'Tra nhanh trong tiện ích',
      folderId: res.targetFolderId || ''
    };
  }

  function renderQuickDefHtml(d, idx, targetWord) {
    return `
      <div class="def-item">
        <span class="def-num">${idx + 1}</span>
        <div class="def-body">
          <div class="def-text">${escapeHtml(d.definitionVi || d.definition)}</div>
          ${buildExampleBoxHtml(d.example, d.exampleVi, targetWord)}
        </div>
      </div>
    `;
  }

  function buildQuickViDictHtml(viDict) {
    if (!Array.isArray(viDict) || !viDict.length) return '';
    return `
      <div class="result-section-card">
        <div class="result-section-heading teal">Nghĩa theo loại từ</div>
        ${viDict
          .map(
            (g) => `
              <div class="vidict-row">
                <span class="pos-badge ${posClassOf(g.posEn, g.pos)}">${escapeHtml(g.pos || g.posEn)}</span>
                <span class="vidict-terms">${g.terms.map((term) =>
                  `<button type="button" class="mini-btn term-btn" title="Lưu nghĩa này" data-pos="${escapeHtml(g.pos)}">${escapeHtml(term)}</button>`
                ).join('')}</span>
              </div>
            `
          )
          .join('')}
      </div>
    `;
  }

  function buildQuickDictHtml(res) {
    if (res.dictPending) {
      return `
        <div class="result-section-card">
          <div class="result-section-heading violet">Giải nghĩa &amp; Ví dụ</div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line short"></div>
        </div>
      `;
    }
    const dict = res.dictionary;
    const attribution = dict?.fromWiktionary
      ? `<div class="hint-text">FreeDictionaryAPI.com · <a target="_blank" rel="noopener noreferrer" href="https://en.wiktionary.org/wiki/${encodeURIComponent(dict.fromWiktionary)}">Wiktionary</a> · CC BY-SA 4.0</div>`
      : '';
    if (!dict?.meanings?.length) return attribution;
    const lemmas = dict.lemmas?.join(', ') || dict.lemma;
    return `
      <div class="result-section-card">
        <div class="result-section-heading violet">
          <span>Giải nghĩa &amp; Ví dụ</span>
          ${lemmas ? `<span class="lemma-tag">từ gốc: ${escapeHtml(lemmas)}</span>` : ''}
        </div>
        ${dict.meanings
          .map((m, mIdx) => {
            const initialDefs = m.definitions.slice(0, 2);
            const extraCount = Math.max(0, m.definitions.length - 2);
            const synHtml = m.synonyms?.length
              ? `
                <div class="syn-list">
                  <span class="syn-label">Đồng nghĩa:</span>
                  ${m.synonyms.map((syn) => `<button type="button" class="syn-chip" data-syn="${escapeHtml(syn)}">${escapeHtml(syn)}</button>`).join('')}
                </div>
              `
              : '';

            return `
              <div class="meaning-block" data-meaning-idx="${mIdx}">
                <span class="pos-badge ${posClassOf(m.partOfSpeech, m.partOfSpeechVi)}">${escapeHtml(m.partOfSpeechVi || m.partOfSpeech)}</span>
                <div class="def-list">
                  ${initialDefs.map((d, dIdx) => renderQuickDefHtml(d, dIdx, res.query)).join('')}
                </div>
                ${extraCount > 0 ? `<button type="button" class="more-btn quick-more-defs" data-meaning-idx="${mIdx}">Xem thêm ${extraCount} nghĩa</button>` : ''}
                ${synHtml}
              </div>
            `;
          })
          .join('')}
        ${attribution}
      </div>
    `;
  }

  function bindQuickDictEvents(root, res) {
    const dict = res.dictionary;
    root.querySelectorAll('.syn-chip[data-syn]').forEach((chip) => {
      chip.addEventListener('click', () => {
        quickInput.value = chip.getAttribute('data-syn') || '';
        runQuickLookup();
      });
    });

    root.querySelectorAll('.quick-more-defs').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mIdx = Number(btn.getAttribute('data-meaning-idx'));
        const m = dict?.meanings?.[mIdx];
        if (!m) return;
        const extraDefs = m.definitions.slice(2);
        const needTranslate = extraDefs.filter((d) => !d.viLoaded);
        if (needTranslate.length > 0) {
          btn.disabled = true;
          btn.textContent = 'Đang tải...';
          const lines = [];
          const slots = [];
          for (const d of needTranslate) {
            const defIdx = lines.length;
            lines.push(d.definition || '');
            const exIdx = d.example ? lines.length : -1;
            if (d.example) lines.push(d.example);
            slots.push({ d, defIdx, exIdx });
          }
          const resp = await sendMessage({ type: 'TRANSLATE_BATCH', texts: lines });
          if (resp?.ok && Array.isArray(resp.translations)) {
            for (const { d, defIdx, exIdx } of slots) {
              if (resp.translations[defIdx]) d.definitionVi = resp.translations[defIdx];
              if (exIdx >= 0 && resp.translations[exIdx]) d.exampleVi = resp.translations[exIdx];
              d.viLoaded = true;
            }
          }
        }
        const defListEl = btn.closest('.meaning-block')?.querySelector('.def-list');
        if (defListEl) {
          defListEl.insertAdjacentHTML(
            'beforeend',
            extraDefs.map((d, i) => renderQuickDefHtml(d, 2 + i, res.query)).join('')
          );
        }
        btn.remove();
      });
    });
  }

  function renderQuickResult(res) {
    lastQuickResult = res;
    if (!res.ok) {
      quickResultContainer.innerHTML = `<div class="result-card">${escapeHtml(res.error || 'Không thể tra cứu.')}</div>`;
      return;
    }

    if (Array.isArray(res.folders)) {
      folders = res.folders;
      delete res.folders;
    }
    // Keep save state & folder in sync with the latest vocab list
    const saved = VocaSnapMeanings.entries(vocabList, res.query);
    const savedItem = saved.find((v) => v.id === res.savedId) || saved[0];
    if (savedItem) res.savedId = savedItem.id;
    res.saved = Boolean(savedItem);
    if (res.targetFolderId === undefined) res.targetFolderId = res.defaultFolderId || '';
    if (savedItem) res.targetFolderId = folderIdOf(savedItem);
    if (!folders.some((f) => f.id === res.targetFolderId)) res.targetFolderId = '';

    const isWord = res.mode === 'word';
    const dict = res.dictionary;
    const viDictHtml = buildQuickViDictHtml(res.viDict);
    const dictHtml = buildQuickDictHtml(res);

    quickResultContainer.innerHTML = `
      <div class="result-card">
        <div class="result-header">
          <div style="min-width:0;flex:1;">
            <div id="quickWordTitle" class="vocab-word" style="font-size:18px;">${escapeHtml(isWord ? (dict?.word || res.query) : 'Bản dịch tiếng Việt')}</div>
            <div id="quickPronSlot">${isWord ? buildPronRowHtml(dict || {}, { compact: false, loading: Boolean(res.dictPending) }) : ''}</div>
          </div>
          <div class="vocab-card-actions">
            ${!isWord ? `${buildSpeakPillHtml('uk', '', true)}${buildSpeakPillHtml('us', '', true)}` : ''}
            <button type="button" id="quickSaveBtn" class="mini-btn save-btn-inline ${res.saved ? 'saved' : ''}">
              ${res.saved ? '★ Đã lưu' : (isWord ? '☆ Lưu từ' : '☆ Lưu câu')}
            </button>
          </div>
        </div>
        ${
          folders.length
            ? `
              <div class="quick-folder-row">
                <span id="quickFolderLabel" class="quick-folder-label">${res.saved ? '📁 Đã lưu trong:' : '📁 Lưu vào:'}</span>
                <select id="quickFolderSelect" class="folder-select">${buildOptions(folderEntries(), res.targetFolderId)}</select>
              </div>
            `
            : ''
        }
        <div class="result-primary">
          <div class="result-primary-label">${isWord ? 'Nghĩa chính' : 'Bản dịch tiếng Việt'}</div>
          <div id="quickPrimaryText">${escapeHtml(savedItem?.viMeaning || res.translation || '')}</div>
        </div>
        <div id="quickMeanings"></div>
        <div id="quickChoice" class="meaning-choice"></div>
        <div id="quickViDictSlot">${viDictHtml}</div>
        <div id="quickDictSlot">${dictHtml}</div>
      </div>
    `;

    bindSpeakButtons(quickResultContainer, res.query, dict?.audioUk || '', dict?.audioUs || '');
    bindQuickDictEvents(quickResultContainer, res);

    const saveBtn = document.getElementById('quickSaveBtn');
    const quickFolderSelect = document.getElementById('quickFolderSelect');
    function selectMeaning(id) {
      res.savedId = id;
      renderQuickResult(res);
    }
    const picker = VocaSnapMeanings.picker(saved, res.savedId, selectMeaning);
    if (picker) document.getElementById('quickMeanings').append(picker);

    if (quickFolderSelect) {
      quickFolderSelect.addEventListener('change', async () => {
        const previous = res.targetFolderId;
        res.targetFolderId = quickFolderSelect.value;
        if (!res.saved) return;
        quickFolderSelect.disabled = true;
        const resp = await sendMessage({
          type: 'UPDATE_VOCAB',
          id: res.savedId,
          patch: { folderId: res.targetFolderId }
        });
        quickFolderSelect.disabled = false;
        if (resp.ok) {
          vocabList = resp.vocabList;
          renderVocabList();
          rebuildFlashcardDeck(false);
        } else {
          quickFolderSelect.value = res.targetFolderId = previous;
        }
      });
    }

    async function saveEntry(term, pos, replace) {
      if (saveBtn.disabled || res.saving) return;
      const remove = res.saved && !term;
      res.saving = saveBtn.disabled = true;
      if (picker) picker.disabled = true;
      if (quickFolderSelect) quickFolderSelect.disabled = true;
      const label = saveBtn.textContent;
      saveBtn.textContent = '…';
      const resp = await sendMessage(remove
        ? { type: 'REMOVE_VOCAB', id: res.savedId }
        : { type: 'SAVE_VOCAB', item: buildQuickSavePayload(res, term, pos, replace) });
      res.saving = saveBtn.disabled = false;
      if (picker) picker.disabled = false;
      if (quickFolderSelect) quickFolderSelect.disabled = false;
      saveBtn.textContent = label;
      if (!resp.ok) return;
      vocabList = resp.vocabList;
      if (resp.item) res.savedId = resp.item.id;
      refreshAll();
      if (resp.token) notify('Đã bỏ lưu “' + res.query.slice(0, 45) + '”.', resp.token);
    }

    saveBtn.addEventListener('click', () => saveEntry());
    document.getElementById('quickViDictSlot').addEventListener('click', (event) => {
      const term = event.target.closest('.term-btn');
      if (!term || res.saving) return;
      const known = VocaSnapMeanings.matches(saved, term.textContent);
      if (known) return selectMeaning(known.id);
      const save = (replace) => saveEntry(term.textContent, term.dataset.pos, replace);
      if (!savedItem) return save();
      VocaSnapMeanings.ask(document.getElementById('quickChoice'), savedItem, term.textContent, save);
    });
  }

  async function runQuickLookup() {
    const text = quickInput.value.trim();
    if (!text) return;
    lastQuickResult = null;
    const reqId = ++quickRequestId;
    quickLookupBtn.disabled = true;
    quickLookupBtn.textContent = 'Đang dịch...';
    quickResultContainer.innerHTML = `<div class="result-card">Đang tra cứu &amp; dịch...</div>`;

    const resp = await sendMessage({ type: 'LOOKUP_FAST', text });
    if (reqId !== quickRequestId) return;

    quickLookupBtn.disabled = false;
    quickLookupBtn.textContent = 'Tra / Dịch';
    renderQuickResult(resp);

    if (resp.ok && resp.mode === 'word' && resp.dictPending) {
      const dictResp = await sendMessage({
        type: 'LOOKUP_DICT',
        word: resp.query,
        needLemmaViDict: !resp.viDict?.length
      });
      if (reqId !== quickRequestId || lastQuickResult !== resp) return;

      resp.dictPending = false;
      resp.dictionary = dictResp?.ok ? dictResp.dictionary || null : null;

      const wordTitleEl = document.getElementById('quickWordTitle');
      if (wordTitleEl && resp.dictionary?.word) {
        wordTitleEl.textContent = resp.dictionary.word;
      }

      const pronSlot = document.getElementById('quickPronSlot');
      if (pronSlot) {
        pronSlot.innerHTML = buildPronRowHtml(resp.dictionary || {}, { compact: false, loading: false });
        bindSpeakButtons(pronSlot, resp.query, resp.dictionary?.audioUk || '', resp.dictionary?.audioUs || '');
      }

      if ((!resp.viDict || !resp.viDict.length) && dictResp?.lemmaViDict?.length) {
        resp.viDict = dictResp.lemmaViDict;
        const viSlot = document.getElementById('quickViDictSlot');
        if (viSlot) viSlot.innerHTML = buildQuickViDictHtml(resp.viDict);
        if (!resp.saved && !resp.translation && dictResp.lemmaTranslation) {
          resp.translation = dictResp.lemmaTranslation;
          const primaryEl = document.getElementById('quickPrimaryText');
          if (primaryEl) primaryEl.textContent = resp.translation;
        }
      }

      const dictSlot = document.getElementById('quickDictSlot');
      if (dictSlot) {
        dictSlot.innerHTML = buildQuickDictHtml(resp);
        bindQuickDictEvents(dictSlot, resp);
      }
    }
  }

  quickLookupBtn.addEventListener('click', runQuickLookup);
  quickInput.addEventListener('keydown', (e) => {
    if (!e.isComposing && e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      runQuickLookup();
    }
  });

  /* Flashcards */
  let ratingPending = false;

  function rebuildFlashcardDeck(resetIndex = true) {
    const currentId = fcDeck[fcIndex]?.id;
    fcDeck = vocabList.filter(
      (v) => matchesFolder(v, fcFolder) && (fcFilter === 'learning' ? !v.mastered : true)
    );
    if (resetIndex) {
      fcIndex = 0;
      fcFlipped = false;
    } else if (fcIndex >= fcDeck.length) {
      fcIndex = Math.max(0, fcDeck.length - 1);
      fcFlipped = false;
    }
    if (fcDeck[fcIndex]?.id !== currentId) fcFlipped = false;
    renderFlashcards();
  }

  function renderFlashcards() {
    if (fcDeck.length === 0) {
      fcCounter.textContent = '0 / 0';
      const poolCount = vocabList.filter((v) => matchesFolder(v, fcFolder)).length;
      let title = 'Tuyệt vời! Bạn đã thuộc hết các từ';
      let desc = 'Chuyển sang bộ lọc "Tất cả" để ôn lại toàn bộ.';
      if (vocabList.length === 0) {
        title = 'Chưa có từ để ôn tập';
        desc = 'Hãy lưu từ vựng khi đọc báo hoặc dùng tab Tra nhanh.';
      } else if (poolCount === 0) {
        title = 'Thư mục này chưa có từ nào';
        desc = 'Chọn thư mục khác hoặc "Tất cả thư mục".';
      }
      flashcardStage.innerHTML = `
        <div class="empty-state">
          <div class="empty-title">${escapeHtml(title)}</div>
          <div>${escapeHtml(desc)}</div>
        </div>
      `;
      return;
    }

    const card = fcDeck[fcIndex];
    fcCounter.textContent = `${fcIndex + 1} / ${fcDeck.length}`;

    const backDefText = card.viDefinition || card.enDefinition;
    const hint = !fcFlipped && card.isWord && VocaSnapMeanings.entries(vocabList, card.word).length > 1
      ? card.contextSentence || card.example
      : '';
    flashcardStage.innerHTML = `
      <div class="flashcard" id="fcCard">
        ${
          !fcFlipped
            ? `
              <div class="fc-word">${escapeHtml(card.word)}</div>
              ${buildPronRowHtml(card, { compact: false })}
              ${hint ? `<div class="fc-back-ctx">${highlightWordHtml(hint, card.word)}</div>` : ''}
              <div class="fc-tap-hint">Bấm vào thẻ để xem nghĩa tiếng Việt</div>
            `
            : `
              <div class="fc-back-vi">${escapeHtml(card.viMeaning || '')}</div>
              ${
                card.contextSentence
                  ? `
                    <div class="fc-back-ctx">
                      <div>${highlightWordHtml(card.contextSentence, card.word)}</div>
                      ${card.contextTranslation ? `<div class="fc-back-ctx-vi">→ ${escapeHtml(card.contextTranslation)}</div>` : ''}
                    </div>
                  `
                  : ''
              }
              ${backDefText ? `<div class="fc-back-en">${escapeHtml(backDefText)}</div>` : ''}
              ${buildExampleBoxHtml(card.example, card.exampleVi, card.word)}
              <div class="fc-tap-hint">Bấm để lật lại mặt trước</div>
            `
        }
      </div>
      <div class="fc-controls">
        <button type="button" id="fcAgainBtn" class="fc-btn fc-btn-again">Chưa thuộc</button>
        <button type="button" id="fcMasteredBtn" class="fc-btn fc-btn-good">Đã thuộc ✓</button>
      </div>
    `;

    const fcCardEl = document.getElementById('fcCard');
    fcCardEl.addEventListener('click', (e) => {
      if (e.target && e.target.closest('.speak-pill')) return;
      fcFlipped = !fcFlipped;
      renderFlashcards();
    });

    bindSpeakButtons(fcCardEl, card.word, card.audioUk || '', card.audioUs || '', true);

    document.getElementById('fcAgainBtn').addEventListener('click', () => rateCard(false));
    document.getElementById('fcMasteredBtn').addEventListener('click', () => rateCard(true));
  }

  async function rateCard(mastered) {
    const card = fcDeck[fcIndex];
    if (!card || ratingPending) return;
    const deck = fcDeck;
    if (card.mastered !== mastered) {
      ratingPending = true;
      const resp = await sendMessage({ type: 'UPDATE_VOCAB', id: card.id, patch: { mastered } });
      ratingPending = false;
      if (!resp.ok) return;
      vocabList = resp.vocabList;
      renderVocabList();
      if (deck !== fcDeck || card !== fcDeck[fcIndex]) {
        rebuildFlashcardDeck(false);
        return;
      }
      fcDeck[fcIndex] = resp.item;
    }

    fcFlipped = false;
    if (mastered && fcFilter === 'learning') {
      fcDeck.splice(fcIndex, 1);
      if (fcIndex >= fcDeck.length) fcIndex = 0;
    } else {
      fcIndex = (fcIndex + 1) % fcDeck.length;
    }
    renderFlashcards();
  }

  document.addEventListener('keydown', (event) => {
    if (!document.getElementById('tab-flashcards').classList.contains('active') || !fcDeck.length ||
        event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || event.isComposing ||
        event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (![' ', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    if (event.key === ' ' && event.target.closest?.('button')) return;
    event.preventDefault();
    if (event.repeat || ratingPending) return;
    if (event.key === ' ') {
      fcFlipped = !fcFlipped;
      renderFlashcards();
    } else {
      rateCard(event.key === 'ArrowRight');
    }
  });

  fcShuffleBtn.addEventListener('click', () => {
    for (let i = fcDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [fcDeck[i], fcDeck[j]] = [fcDeck[j], fcDeck[i]];
    }
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcards();
    flashcardStage.focus();
  });

  /* Settings */
  async function saveSettings(patch) {
    const resp = await sendMessage({ type: 'UPDATE_SETTINGS', settings: patch });
    if (resp.ok && resp.settings) {
      settings = resp.settings;
    }
    renderSettings();
    renderDefaultFolderSelect();
  }

  function renderSettings() {
    masterToggle.checked = Boolean(settings.enabled);
    settingEnabled.checked = Boolean(settings.enabled);
    settingCardMode.value = settings.cardMode === 'compact' ? 'compact' : 'full';
    if (settingContextTranslation) {
      settingContextTranslation.checked = settings.contextTranslation !== false;
    }

    document.querySelectorAll('input[name="triggerMode"]').forEach((radio) => {
      radio.checked = radio.value === settings.triggerMode;
    });

    const disabledList = Array.isArray(settings.disabledDomains) ? settings.disabledDomains : [];

    if (currentHostname) {
      const isOff = disabledList.includes(currentHostname);
      currentDomainTitle.textContent = currentHostname;
      currentDomainDesc.textContent = !settings.enabled
        ? 'Tiện ích đang tắt trên mọi trang'
        : isOff ? 'Tiện ích đang tắt trên trang này' : 'Tiện ích đang hoạt động trên trang này';
      toggleCurrentDomainBtn.disabled = false;
      toggleCurrentDomainBtn.textContent = isOff ? 'Bật lại trang này' : 'Tắt trên trang này';
    } else {
      currentDomainTitle.textContent = 'Trang hệ thống / không hỗ trợ';
      currentDomainDesc.textContent = 'Không áp dụng tắt theo tên miền trên tab này';
      toggleCurrentDomainBtn.disabled = true;
    }

    if (disabledList.length === 0) {
      disabledDomainsList.innerHTML = `<div class="setting-desc">Chưa có tên miền nào bị tắt.</div>`;
    } else {
      disabledDomainsList.innerHTML = disabledList
        .map(
          (domain) => `
            <div class="domain-item">
              <span>${escapeHtml(domain)}</span>
              <button type="button" class="mini-btn btn-enable-domain" data-domain="${escapeHtml(domain)}">Bỏ tắt</button>
            </div>
          `
        )
        .join('');

      disabledDomainsList.querySelectorAll('.btn-enable-domain').forEach((btn) => {
        btn.addEventListener('click', () => {
          const dom = btn.getAttribute('data-domain');
          saveSettings({
            disabledDomains: disabledList.filter((d) => d !== dom)
          });
        });
      });
    }
  }

  masterToggle.addEventListener('change', () => saveSettings({ enabled: masterToggle.checked }));
  settingEnabled.addEventListener('change', () => saveSettings({ enabled: settingEnabled.checked }));
  settingCardMode.addEventListener('change', () => saveSettings({ cardMode: settingCardMode.value }));
  if (settingContextTranslation) {
    settingContextTranslation.addEventListener('change', () =>
      saveSettings({ contextTranslation: settingContextTranslation.checked })
    );
  }
  settingDefaultFolder.addEventListener('change', () => saveSettings({ defaultFolderId: settingDefaultFolder.value }));

  fcFolderSelect.addEventListener('change', () => {
    fcFolder = fcFolderSelect.value;
    rebuildFlashcardDeck(true);
    flashcardStage.focus();
  });

  document.querySelectorAll('input[name="triggerMode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) saveSettings({ triggerMode: radio.value });
    });
  });

  toggleCurrentDomainBtn.addEventListener('click', () => {
    if (!currentHostname) return;
    const disabledList = Array.isArray(settings.disabledDomains) ? settings.disabledDomains : [];
    const exists = disabledList.includes(currentHostname);
    const updated = exists
      ? disabledList.filter((d) => d !== currentHostname)
      : [...disabledList, currentHostname];
    saveSettings({ disabledDomains: updated });
  });

  /* Navigation & Filters */
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('active', p.id === `tab-${target}`);
      });
      if (target === 'flashcards') flashcardStage.focus();
    });
  });

  document.querySelectorAll('.pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      vocabFilter = pill.getAttribute('data-filter');
      document.querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p === pill));
      renderVocabList();
    });
  });

  vocabSearch.addEventListener('input', () => {
    searchQuery = vocabSearch.value;
    renderVocabList();
  });

  document.querySelectorAll('.fc-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      fcFilter = pill.getAttribute('data-fc-filter');
      document.querySelectorAll('.fc-pill').forEach((p) => p.classList.toggle('active', p === pill));
      rebuildFlashcardDeck(true);
      flashcardStage.focus();
    });
  });

  /* Init */
  async function init() {
    const [vocabResp, settingsResp, tabs] = await Promise.all([
      sendMessage({ type: 'GET_VOCAB' }),
      sendMessage({ type: 'GET_SETTINGS' }),
      chrome.tabs.query({ active: true, currentWindow: true }).catch(() => [])
    ]);

    if (vocabResp.ok && Array.isArray(vocabResp.vocabList)) {
      vocabList = vocabResp.vocabList;
    }
    if (vocabResp.ok && Array.isArray(vocabResp.folders)) {
      folders = vocabResp.folders;
    }
    if (settingsResp.ok && settingsResp.settings) {
      settings = { ...settings, ...settingsResp.settings };
    }

    const activeUrl = tabs?.[0]?.url || '';
    try {
      const parsed = new URL(activeUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        currentHostname = parsed.hostname;
      }
    } catch {
      currentHostname = '';
    }

    renderSettings();
    refreshAll({ resetDeck: true });
  }

  init();
})();
