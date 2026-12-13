(() => {
  if (window.VocaSnapSpeech) return;

  let activeAudio = null;
  let activeBtn = null;
  let playbackId = 0;

  function clearActiveState() {
    playbackId++;
    if (!activeAudio && !activeBtn) return;
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.src = '';
      } catch {
        // Ignore media cleanup errors
      }
      activeAudio = null;
    }
    if (activeBtn) {
      activeBtn.classList.remove('is-speaking');
      activeBtn = null;
    }
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore synthesis cancel errors
    }
  }

  function pickVoice(voices, accent) {
    if (!Array.isArray(voices) || voices.length === 0) return null;
    const isUk = accent === 'uk';
    const langRe = isUk ? /^en[-_]gb/i : /^en[-_]us/i;
    const nameRe = isUk ? /\b(uk|british|england)\b/i : /\b(us|american|united states)\b/i;
    const qualityRe = /google|microsoft|natural|online/i;

    const byLang = voices.filter((v) => langRe.test(v.lang || ''));
    if (byLang.length > 0) {
      return byLang.find((v) => qualityRe.test(v.name || '')) || byLang[0];
    }
    const byName = voices.filter((v) => /^en/i.test(v.lang || '') && nameRe.test(v.name || ''));
    if (byName.length > 0) {
      return byName[0];
    }
    // Let the engine resolve utter.lang if no matching voice is installed.
    return null;
  }

  function speakWithSynthesis(text, accent, onDone) {
    try {
      if (!('speechSynthesis' in window)) {
        onDone();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = accent === 'uk' ? 'en-GB' : 'en-US';
      utter.rate = 0.95;

      const voice = pickVoice(window.speechSynthesis.getVoices(), accent);
      if (voice) utter.voice = voice;

      utter.onend = onDone;
      utter.onerror = onDone;
      window.speechSynthesis.speak(utter);
    } catch {
      onDone();
    }
  }

  async function speak({ text, accent = 'us', audioUrl = '', sendMessage, buttonEl } = {}) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return;

    clearActiveState();

    const requestId = playbackId;
    const currentBtn = buttonEl || null;
    if (currentBtn) {
      currentBtn.classList.add('is-speaking');
      activeBtn = currentBtn;
    }

    const done = () => {
      if (requestId !== playbackId) return;
      if (activeBtn === currentBtn && currentBtn) {
        currentBtn.classList.remove('is-speaking');
        activeBtn = null;
      }
      activeAudio = null;
    };

    if (cleanText.length <= 200 && typeof sendMessage === 'function') {
      try {
        const resp = await sendMessage({
          type: 'FETCH_AUDIO',
          text: cleanText,
          accent: accent === 'uk' ? 'uk' : 'us',
          audioUrl: audioUrl || ''
        });

        // Repeated clicks on the same button still represent different requests.
        if (requestId !== playbackId) return;

        if (resp?.ok && resp.dataUrl) {
          const audio = new Audio(resp.dataUrl);
          activeAudio = audio;
          audio.addEventListener('ended', done, { once: true });
          audio.addEventListener(
            'error',
            () => {
              if (activeAudio !== audio) return;
              activeAudio = null;
              speakWithSynthesis(cleanText, accent, done);
            },
            { once: true }
          );
          try {
            await audio.play();
            return;
          } catch {
            if (activeAudio !== audio) return;
            activeAudio = null;
          }
        }
      } catch {
        // Fall through to Web Speech API
      }
    }

    if (requestId === playbackId) speakWithSynthesis(cleanText, accent, done);
  }

  function getPosClass(posEn, posVi) {
    const raw = `${posEn || ''} ${posVi || ''}`.toLowerCase();
    if (/\b(noun)\b|danh từ/.test(raw)) return 'pos-noun';
    if (/\b(verb|phrasal[_ ]verb)\b|động từ|cụm động từ/.test(raw)) return 'pos-verb';
    if (/\b(adjective|adj)\b|tính từ/.test(raw)) return 'pos-adj';
    if (/\b(adverb|adv)\b|trạng từ/.test(raw)) return 'pos-adv';
    return 'pos-other';
  }

  function resolveIpaDisplay({ phoneticUk, phoneticUs, phonetic } = {}) {
    const uk = String(phoneticUk || '').trim();
    const us = String(phoneticUs || '').trim();
    const base = String(phonetic || '').trim();
    if (uk && us && uk !== us) {
      return { uk, us, shared: '' };
    }
    return { uk: '', us: '', shared: us || uk || base || '' };
  }

  window.VocaSnapSpeech = {
    speak,
    stop: clearActiveState,
    getPosClass,
    resolveIpaDisplay
  };
})();
