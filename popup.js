(() => {
  let vocabList = [];
  let settings = {
    enabled: true,
    triggerMode: 'auto',
    disabledDomains: []
  };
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
  const exportJsonBtn = document.getElementById('exportJsonBtn');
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

  function getFilteredVocab() {
    const q = searchQuery.trim().toLowerCase();
    return vocabList.filter((item) => {
      if (vocabFilter === 'learning' && item.mastered) return false;
      if (vocabFilter === 'mastered' && !item.mastered) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        (item.viMeaning || '').toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q)
      );
    });
  }

  function renderVocabList() {
    updateCountBadge();
    const items = getFilteredVocab();

    if (items.length === 0) {
      vocabListContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-title">${vocabList.length === 0 ? 'Chưa có từ vựng nào được lưu' : 'Không tìm thấy kết quả phù hợp'}</div>
          <div>${vocabList.length === 0 ? 'Bôi đen từ tiếng Anh trên trang web hoặc dùng tab Tra nhanh rồi bấm "Lưu từ".' : 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.'}</div>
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
            <div class="vocab-vi">${escapeHtml(item.viMeaning || '')}</div>
            ${enHtml}
            ${exHtml}
            <div class="vocab-note-row">
              <input
                type="text"
                class="vocab-note-input"
                placeholder="Thêm ghi chú cá nhân..."
                value="${escapeHtml(item.note || '')}"
              />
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

  exportCsvBtn.addEventListener('click', () => {
    if (vocabList.length === 0) return;
    const headers = ['Word', 'Phonetic', 'PartOfSpeech', 'Vietnamese', 'EnglishDefinition', 'Example', 'Note', 'Mastered', 'SourceURL'];
    const rows = vocabList.map((v) =>
      [
        csvEscape(v.word),
        csvEscape(v.phonetic),
        csvEscape(v.partOfSpeech),
        csvEscape(v.viMeaning),
        csvEscape(v.enDefinition),
        csvEscape(v.example),
        csvEscape(v.note),
        csvEscape(v.mastered ? 'Yes' : 'No'),
        csvEscape(v.sourceUrl)
      ].join(',')
    );
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    downloadFile('vocasnap-vocabulary.csv', csv, 'text/csv;charset=utf-8;');
  });

  exportJsonBtn.addEventListener('click', () => {
    if (vocabList.length === 0) return;
    downloadFile('vocasnap-vocabulary.json', JSON.stringify(vocabList, null, 2), 'application/json;charset=utf-8;');
  });

  clearAllBtn.addEventListener('click', async () => {
    if (vocabList.length === 0) return;
    if (!window.confirm('Bạn có chắc muốn xóa toàn bộ từ vựng đã lưu?')) return;
    const resp = await sendMessage({ type: 'CLEAR_VOCAB' });
    if (resp.ok) {
      vocabList = [];
      renderVocabList();
      rebuildFlashcardDeck(true);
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
      sourceTitle: 'Tra nhanh trong tiện ích'
    };
  }

  function renderQuickResult(res) {
    lastQuickResult = res;
    if (!res.ok) {
      quickResultContainer.innerHTML = `<div class="result-card">${escapeHtml(res.error || 'Không thể tra cứu.')}</div>`;
      return;
    }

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
          <div class="result-section-title">Định nghĩa tiếng Anh</div>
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
        <div class="result-primary">${escapeHtml(res.translation || '')}</div>
        ${viDictHtml}
        ${dictHtml}
      </div>
    `;

    document.getElementById('quickSpeakBtn').addEventListener('click', () => {
      speak(res.query, dict?.audioUrl || '');
    });

    const saveBtn = document.getElementById('quickSaveBtn');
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
    fcDeck = vocabList.filter((v) => (fcFilter === 'learning' ? !v.mastered : true));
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
      flashcardStage.innerHTML = `
        <div class="empty-state">
          <div class="empty-title">${vocabList.length === 0 ? 'Chưa có từ để ôn tập' : 'Tuyệt vời! Bạn đã thuộc hết các từ'}</div>
          <div>${vocabList.length === 0 ? 'Hãy lưu từ vựng khi đọc báo hoặc dùng tab Tra nhanh.' : 'Chuyển sang bộ lọc "Tất cả" để ôn lại toàn bộ.'}</div>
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
    }
  }

  function renderSettings() {
    masterToggle.checked = Boolean(settings.enabled);
    settingEnabled.checked = Boolean(settings.enabled);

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

    renderVocabList();
    rebuildFlashcardDeck(true);
    renderSettings();
  }

  init();
})();
