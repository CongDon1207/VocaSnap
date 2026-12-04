(() => {
  let vocabList = [];
  let settings = {
    enabled: true,
    triggerMode: 'auto',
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

  function sendMessage(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: false, error: 'Không có phản hồi.' });
      });
    });
  }

  function speak(text, audioUrl) {
    const speakFallback = () => {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = 0.95;
      window.speechSynthesis.speak(utter);
    };

    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        audio.play().catch(speakFallback);
        audio.addEventListener('error', speakFallback, { once: true });
        return;
      } catch {
        speakFallback();
        return;
      }
    }
    speakFallback();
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

  function highlightWordHtml(sentence, word) {
    const safeSentence = escapeHtml(sentence || '');
    const cleanWord = String(word || '').trim();
    if (!cleanWord) return safeSentence;
    const escapedWord = escapeHtml(cleanWord).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(\\b${escapedWord}\\b)`, 'gi');
    return safeSentence.replace(re, '<mark class="ctx-mark">$1</mark>');
  }

  function getFilteredVocab() {
    const q = searchQuery.trim().toLowerCase();
    return vocabList.filter((item) => {
      if (!matchesFolder(item, folderFilter)) return false;
      if (vocabFilter === 'learning' && item.mastered) return false;
      if (vocabFilter === 'mastered' && !item.mastered) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        (item.viMeaning || '').toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q) ||
        (item.contextSentence || '').toLowerCase().includes(q) ||
        (item.contextTranslation || '').toLowerCase().includes(q)
      );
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
        const phoneticHtml = item.phonetic ? `<span class="phonetic">${escapeHtml(item.phonetic)}</span>` : '';
        const posHtml = item.partOfSpeech ? `<span class="pos-badge">${escapeHtml(item.partOfSpeech)}</span>` : '';
        const enHtml = item.enDefinition ? `<div class="vocab-en">${escapeHtml(item.enDefinition)}</div>` : '';
        const exHtml = item.example ? `<div class="vocab-ex">“${escapeHtml(item.example)}”</div>` : '';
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
                ${phoneticHtml || posHtml ? `<div class="vocab-sub">${phoneticHtml}${posHtml}</div>` : ''}
              </div>
              <div class="vocab-card-actions">
                <button type="button" class="icon-btn btn-speak" title="Phát âm">🔊</button>
                <button type="button" class="icon-btn btn-master ${item.mastered ? 'mastered-on' : ''}" title="${item.mastered ? 'Đánh dấu chưa thuộc' : 'Đánh dấu đã thuộc'}">✓</button>
                <button type="button" class="icon-btn delete btn-delete" title="Xóa từ này">🗑</button>
              </div>
            </div>
            <div class="vocab-vi-row">
              <div class="vocab-vi">${escapeHtml(item.viMeaning || '')}</div>
              <button type="button" class="icon-btn btn-edit-vi" title="Sửa nghĩa tiếng Việt">✎</button>
            </div>
            ${ctxHtml}
            ${enHtml}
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

    vocabListContainer.querySelectorAll('.vocab-card').forEach((card) => {
      const id = card.getAttribute('data-id');
      const item = vocabList.find((v) => v.id === id);
      if (!item) return;

      card.querySelector('.btn-speak').addEventListener('click', () => {
        speak(item.word, item.audioUrl);
      });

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
          renderVocabList();
          rebuildFlashcardDeck(false);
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
            const nextVal = viInput.value.trim();
            if (!nextVal) {
              renderVocabList();
              return;
            }
            const resp = await sendMessage({
              type: 'UPDATE_VOCAB',
              id,
              patch: { viMeaning: nextVal }
            });
            if (resp.ok) {
              vocabList = resp.vocabList;
              refreshAll();
            }
          };

          saveViBtn.addEventListener('click', commitVi);
          viInput.addEventListener('keydown', (e) => {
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
    const headers = ['Word', 'Phonetic', 'PartOfSpeech', 'Vietnamese', 'EnglishDefinition', 'Example', 'ContextSentence', 'Note', 'Folder', 'Mastered', 'SourceURL'];
    const rows = items.map((v) =>
      [
        csvEscape(v.word),
        csvEscape(v.phonetic),
        csvEscape(v.partOfSpeech),
        csvEscape(v.viMeaning),
        csvEscape(v.enDefinition),
        csvEscape(v.example),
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

  clearAllBtn.addEventListener('click', async () => {
    if (vocabList.length === 0) return;
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ từ vựng đã lưu (ở mọi thư mục)?')) return;
    const resp = await sendMessage({ type: 'CLEAR_VOCAB' });
    if (resp.ok) {
      vocabList = [];
      refreshAll({ resetDeck: true });
    }
  });

  /* Quick Lookup */
  function buildQuickSavePayload(res) {
    const firstMeaning = res.dictionary?.meanings?.[0];
    const firstDef = firstMeaning?.definitions?.[0];
    const viExtra = Array.isArray(res.viDict)
      ? res.viDict.flatMap((g) => g.terms.slice(0, 3)).slice(0, 8)
      : [];

    return {
      word: res.query,
      isWord: res.mode === 'word',
      phonetic: res.dictionary?.phonetic || '',
      partOfSpeech: firstMeaning?.partOfSpeechVi || res.viDict?.[0]?.pos || '',
      viMeaning: res.translation || '',
      viExtra,
      enDefinition: firstDef?.definition || '',
      example: firstDef?.example || '',
      audioUrl: res.dictionary?.audioUrl || '',
      sourceUrl: '',
      sourceTitle: 'Tra nhanh trong tiện ích',
      folderId: res.targetFolderId || ''
    };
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
    const savedItem = vocabList.find((v) => v.id === res.savedId);
    res.saved = Boolean(savedItem);
    if (res.targetFolderId === undefined) res.targetFolderId = res.defaultFolderId || '';
    if (savedItem) res.targetFolderId = folderIdOf(savedItem);
    if (!folders.some((f) => f.id === res.targetFolderId)) res.targetFolderId = '';

    const isWord = res.mode === 'word';
    const dict = res.dictionary;
    const viDictHtml = Array.isArray(res.viDict) && res.viDict.length
      ? `
        <div class="result-section">
          <div class="result-section-title">Nghĩa chi tiết</div>
          ${res.viDict
            .map((g) => `<div><strong>${escapeHtml(g.pos || g.posEn)}:</strong> ${escapeHtml(g.terms.join(', '))}</div>`)
            .join('')}
        </div>
      `
      : '';

    const dictHtml = dict?.meanings?.length
      ? `
        <div class="result-section">
          <div class="result-section-title">Định nghĩa tiếng Anh ${dict.lemma ? `<span style="text-transform:none;color:var(--primary);">(từ gốc: ${escapeHtml(dict.lemma)})</span>` : ''}</div>
          ${dict.meanings
            .map(
              (m) => `
                <div style="margin-bottom:6px;">
                  <span class="pos-badge">${escapeHtml(m.partOfSpeechVi || m.partOfSpeech)}</span>
                  ${m.definitions
                    .map(
                      (d) => `
                        <div style="margin-top:3px;">• ${escapeHtml(d.definition)}</div>
                        ${d.example ? `<div class="vocab-ex">“${escapeHtml(d.example)}”</div>` : ''}
                      `
                    )
                    .join('')}
                </div>
              `
            )
            .join('')}
        </div>
      `
      : '';

    quickResultContainer.innerHTML = `
      <div class="result-card">
        <div class="result-header">
          <div>
            <div class="vocab-word">${escapeHtml(isWord ? (dict?.word || res.query) : 'Bản dịch tiếng Việt')}</div>
            ${dict?.phonetic ? `<div class="phonetic">${escapeHtml(dict.phonetic)}</div>` : ''}
          </div>
          <div class="vocab-card-actions">
            <button type="button" id="quickSpeakBtn" class="icon-btn" title="Phát âm">🔊</button>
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
        <div class="result-primary">${escapeHtml(res.translation || '')}</div>
        ${viDictHtml}
        ${dictHtml}
      </div>
    `;

    document.getElementById('quickSpeakBtn').addEventListener('click', () => {
      speak(res.query, dict?.audioUrl || '');
    });

    const saveBtn = document.getElementById('quickSaveBtn');
    const quickFolderSelect = document.getElementById('quickFolderSelect');
    const quickFolderLabel = document.getElementById('quickFolderLabel');
    const updateFolderLabel = () => {
      if (quickFolderLabel) {
        quickFolderLabel.textContent = lastQuickResult?.saved ? '📁 Đã lưu trong:' : '📁 Lưu vào:';
      }
    };

    if (quickFolderSelect) {
      quickFolderSelect.addEventListener('change', async () => {
        if (!lastQuickResult) return;
        lastQuickResult.targetFolderId = quickFolderSelect.value;
        if (!lastQuickResult.saved) return;
        const resp = await sendMessage({
          type: 'UPDATE_VOCAB',
          id: lastQuickResult.savedId,
          patch: { folderId: quickFolderSelect.value }
        });
        if (resp.ok) {
          vocabList = resp.vocabList;
          renderVocabList();
          rebuildFlashcardDeck(false);
        }
      });
    }

    saveBtn.addEventListener('click', async () => {
      if (!lastQuickResult) return;
      saveBtn.disabled = true;
      if (lastQuickResult.saved) {
        const resp = await sendMessage({ type: 'REMOVE_VOCAB', id: lastQuickResult.savedId });
        if (resp.ok) {
          lastQuickResult.saved = false;
          vocabList = resp.vocabList;
          saveBtn.classList.remove('saved');
          saveBtn.textContent = isWord ? '☆ Lưu từ' : '☆ Lưu câu';
          updateFolderLabel();
          renderVocabList();
          rebuildFlashcardDeck(false);
        }
      } else {
        const resp = await sendMessage({
          type: 'SAVE_VOCAB',
          item: buildQuickSavePayload(lastQuickResult)
        });
        if (resp.ok) {
          lastQuickResult.saved = true;
          lastQuickResult.savedId = resp.item?.id || lastQuickResult.savedId;
          vocabList = resp.vocabList;
          saveBtn.classList.add('saved');
          saveBtn.textContent = '★ Đã lưu';
          updateFolderLabel();
          renderVocabList();
          rebuildFlashcardDeck(false);
        }
      }
      saveBtn.disabled = false;
    });
  }

  async function runQuickLookup() {
    const text = quickInput.value.trim();
    if (!text) return;
    quickLookupBtn.disabled = true;
    quickLookupBtn.textContent = 'Đang dịch...';
    quickResultContainer.innerHTML = `<div class="result-card">Đang tra cứu &amp; dịch...</div>`;

    const resp = await sendMessage({ type: 'LOOKUP', text });
    quickLookupBtn.disabled = false;
    quickLookupBtn.textContent = 'Tra / Dịch';
    renderQuickResult(resp);
  }

  quickLookupBtn.addEventListener('click', runQuickLookup);
  quickInput.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      runQuickLookup();
    }
  });

  /* Flashcards */
  function rebuildFlashcardDeck(resetIndex = true) {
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

    flashcardStage.innerHTML = `
      <div class="flashcard" id="fcCard">
        ${
          !fcFlipped
            ? `
              <div class="fc-word">${escapeHtml(card.word)}</div>
              ${card.phonetic ? `<div class="fc-phonetic">${escapeHtml(card.phonetic)}</div>` : ''}
              <div style="margin-top:10px;">
                <button type="button" id="fcSpeakBtn" class="mini-btn">🔊 Phát âm</button>
              </div>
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
              ${card.enDefinition ? `<div class="fc-back-en">${escapeHtml(card.enDefinition)}</div>` : ''}
              ${card.example ? `<div class="fc-back-ex">“${escapeHtml(card.example)}”</div>` : ''}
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
      if (e.target && e.target.id === 'fcSpeakBtn') return;
      fcFlipped = !fcFlipped;
      renderFlashcards();
    });

    const fcSpeakBtn = document.getElementById('fcSpeakBtn');
    if (fcSpeakBtn) {
      fcSpeakBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        speak(card.word, card.audioUrl);
      });
    }

    document.getElementById('fcAgainBtn').addEventListener('click', async () => {
      if (card.mastered) {
        const resp = await sendMessage({
          type: 'UPDATE_VOCAB',
          id: card.id,
          patch: { mastered: false }
        });
        if (resp.ok) vocabList = resp.vocabList;
      }
      fcFlipped = false;
      fcIndex = (fcIndex + 1) % fcDeck.length;
      renderVocabList();
      renderFlashcards();
    });

    document.getElementById('fcMasteredBtn').addEventListener('click', async () => {
      const resp = await sendMessage({
        type: 'UPDATE_VOCAB',
        id: card.id,
        patch: { mastered: true }
      });
      if (resp.ok) {
        vocabList = resp.vocabList;
        renderVocabList();
        if (fcFilter === 'learning') {
          rebuildFlashcardDeck(false);
        } else {
          fcFlipped = false;
          fcIndex = (fcIndex + 1) % fcDeck.length;
          renderFlashcards();
        }
      }
    });
  }

  fcShuffleBtn.addEventListener('click', () => {
    for (let i = fcDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [fcDeck[i], fcDeck[j]] = [fcDeck[j], fcDeck[i]];
    }
    fcIndex = 0;
    fcFlipped = false;
    renderFlashcards();
  });

  /* Settings */
  async function saveSettings(patch) {
    const resp = await sendMessage({ type: 'UPDATE_SETTINGS', settings: patch });
    if (resp.ok && resp.settings) {
      settings = resp.settings;
      renderSettings();
      renderDefaultFolderSelect();
    }
  }

  function renderSettings() {
    masterToggle.checked = Boolean(settings.enabled);
    settingEnabled.checked = Boolean(settings.enabled);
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
      currentDomainDesc.textContent = isOff
        ? 'Tiện ích đang tắt trên trang này'
        : 'Tiện ích đang hoạt động trên trang này';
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
  if (settingContextTranslation) {
    settingContextTranslation.addEventListener('change', () =>
      saveSettings({ contextTranslation: settingContextTranslation.checked })
    );
  }
  settingDefaultFolder.addEventListener('change', () => saveSettings({ defaultFolderId: settingDefaultFolder.value }));

  fcFolderSelect.addEventListener('change', () => {
    fcFolder = fcFolderSelect.value;
    rebuildFlashcardDeck(true);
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
