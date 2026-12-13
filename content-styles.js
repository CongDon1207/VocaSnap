window.__VOCASNAP_STYLES__ = `
  :host {
    all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0;
    z-index: 2147483647; pointer-events: none;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  }
  *, *::before, *::after { box-sizing: border-box; }
  .vocasnap-layer { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; }
  .vocasnap-trigger {
    position: fixed; pointer-events: auto; display: inline-flex; align-items: center; gap: 6px;
    height: 32px; padding: 0 11px; border-radius: 999px; border: 1px solid #4338ca;
    background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #ffffff;
    font-size: 12.5px; font-weight: 600; cursor: pointer; font-family: inherit; user-select: none;
    box-shadow: 0 8px 20px rgba(79, 70, 229, 0.35), 0 2px 6px rgba(15, 23, 42, 0.16);
    transition: transform 0.12s ease, box-shadow 0.12s ease;
  }
  .vocasnap-trigger:hover { transform: translateY(-1px); }
  .vocasnap-trigger-badge {
    display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px;
    border-radius: 50%; background: rgba(255, 255, 255, 0.22); font-size: 11px; font-weight: 700;
  }
  .vocasnap-card {
    position: fixed; pointer-events: auto; width: 420px; max-width: calc(100vw - 24px); max-height: 510px;
    display: flex; flex-direction: column; background: #f8fafc; color: #0f172a;
    border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; font-size: 13.5px; line-height: 1.5;
    box-shadow: 0 20px 44px rgba(15, 23, 42, 0.2), 0 4px 14px rgba(15, 23, 42, 0.08);
    animation: vocasnapFadeIn 0.14s ease-out;
  }
  @keyframes vocasnapFadeIn {
    from { opacity: 0; transform: translateY(4px) scale(0.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .vocasnap-header { padding: 13px 14px 11px; background: #ffffff; border-bottom: 1px solid #e2e8f0; flex-shrink: 0; }
  .vocasnap-header-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .vocasnap-title-wrap { min-width: 0; flex: 1; }
  .vocasnap-word {
    margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.015em;
    color: #0f172a; line-height: 1.25; word-break: break-word;
  }
  .vocasnap-pron-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .vocasnap-speak-pill {
    display: inline-flex; align-items: center; gap: 5px; height: 27px; padding: 0 9px;
    border-radius: 999px; font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit;
    transition: background 0.12s, box-shadow 0.12s, transform 0.1s;
  }
  .vocasnap-speak-pill.compact { height: 25px; padding: 0 8px; font-size: 11.5px; }
  .vocasnap-speak-pill.uk { background: #eff6ff; border: 1px solid #bfdbfe; color: #1d4ed8; }
  .vocasnap-speak-pill.uk:hover { background: #dbeafe; }
  .vocasnap-speak-pill.us { background: #fff1f2; border: 1px solid #fecdd3; color: #be123c; }
  .vocasnap-speak-pill.us:hover { background: #ffe4e6; }
  .vocasnap-speak-pill.is-speaking { box-shadow: 0 0 0 2px currentColor; }
  .vocasnap-speak-ipa { font-weight: 500; font-size: 12.5px; opacity: 0.92; font-family: "Segoe UI", Arial, sans-serif; }
  .vocasnap-ipa-chip {
    display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px;
    background: #f1f5f9; border: 1px solid #e2e8f0; color: #334155;
    font-size: 13px; font-weight: 600; font-family: "Segoe UI", Arial, sans-serif;
  }
  .vocasnap-mode-badge {
    display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 999px;
    background: #eef2ff; color: #4338ca; font-size: 12px; font-weight: 700;
  }
  .vocasnap-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
  .vocasnap-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 4px;
    height: 28px; padding: 0 9px; border-radius: 8px; border: 1px solid #e2e8f0;
    background: #ffffff; color: #334155; font-size: 12px; font-weight: 600;
    cursor: pointer; font-family: inherit; transition: background 0.12s, border-color 0.12s, color 0.12s;
  }
  .vocasnap-btn:hover { background: #f1f5f9; border-color: #cbd5e1; color: #0f172a; }
  .vocasnap-btn-save.saved { background: #fef3c7; border-color: #f59e0b; color: #b45309; }
  .vocasnap-btn-save:not(.saved):hover { background: #eef2ff; border-color: #c7d2fe; color: #4f46e5; }
  .vocasnap-btn-close {
    width: 26px; height: 26px; padding: 0; border: none; background: transparent;
    color: #64748b; font-size: 18px; line-height: 1; border-radius: 6px; cursor: pointer;
  }
  .vocasnap-btn-close:hover { background: #f1f5f9; color: #0f172a; }
  .vocasnap-folder-row {
    display: flex; align-items: center; gap: 7px; padding: 6px 14px;
    background: #f8fafc; border-bottom: 1px solid #e2e8f0; flex-shrink: 0; font-size: 12px;
  }
  .vocasnap-folder-label { color: #475569; font-weight: 600; white-space: nowrap; }
  .vocasnap-folder-select {
    min-width: 0; max-width: 220px; height: 26px; padding: 0 6px; border-radius: 7px;
    border: 1px solid #cbd5e1; background: #ffffff; color: #334155;
    font-size: 12px; font-family: inherit; cursor: pointer; outline: none;
  }
  .vocasnap-folder-select:focus { border-color: #4f46e5; }
  .vocasnap-folder-status { color: #059669; font-size: 11.5px; font-weight: 600; opacity: 0; transition: opacity 0.2s; }
  .vocasnap-folder-status.show { opacity: 1; }
  .vocasnap-body { padding: 12px 14px 14px; overflow-y: auto; flex: 1; }
  .vocasnap-body::-webkit-scrollbar { width: 6px; }
  .vocasnap-body::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
  .vocasnap-primary-box {
    padding: 11px 13px; border-radius: 11px; margin-bottom: 11px;
    background: linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%);
    border: 1px solid #c7d2fe; border-left: 4px solid #4f46e5;
  }
  .vocasnap-primary-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
  .vocasnap-primary-label {
    font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #4338ca;
  }
  .vocasnap-primary-text { font-size: 17px; font-weight: 700; color: #1e1b4b; white-space: pre-wrap; word-break: break-word; }
  .vocasnap-sentence-text { font-size: 14.5px; font-weight: 600; color: #1e1b4b; line-height: 1.58; white-space: pre-wrap; word-break: break-word; }
  .vocasnap-link-btn {
    border: none; background: transparent; color: #4338ca; font-size: 11.5px; font-weight: 700;
    cursor: pointer; padding: 1px 5px; border-radius: 5px; font-family: inherit;
  }
  .vocasnap-link-btn:hover { background: rgba(79, 70, 229, 0.12); }
  .vocasnap-edit-row { display: flex; align-items: center; gap: 5px; margin-top: 4px; }
  .vocasnap-edit-input {
    flex: 1; min-width: 0; height: 29px; padding: 0 8px; border-radius: 7px;
    border: 1px solid #a5b4fc; background: #ffffff; color: #0f172a; font-size: 13.5px; font-family: inherit; outline: none;
  }
  .vocasnap-edit-input:focus { border-color: #4f46e5; }
  .vocasnap-context-box {
    padding: 10px 12px; border-radius: 11px; background: #fffbeb;
    border: 1px solid #fde68a; border-left: 4px solid #d97706; margin-bottom: 11px;
  }
  .vocasnap-context-label {
    font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #b45309; margin-bottom: 4px;
  }
  .vocasnap-context-orig { font-size: 12.8px; color: #475569; line-height: 1.5; word-break: break-word; }
  .vocasnap-ctx-mark { background: #fde047; color: #78350f; padding: 0 3px; border-radius: 3px; font-weight: 700; }
  .vocasnap-context-vi {
    margin-top: 6px; padding-top: 6px; border-top: 1px dashed #fcd34d;
    font-size: 13.5px; font-weight: 700; color: #0f172a; line-height: 1.48; word-break: break-word;
  }
  .vocasnap-context-muted { color: #78716c; font-weight: 400; font-style: italic; font-size: 12px; }
  .vocasnap-section-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 11px; padding: 11px 12px; margin-top: 11px; }
  .vocasnap-section-title {
    display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
    font-size: 12.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em;
    padding-left: 8px; margin-bottom: 9px;
  }
  .vocasnap-section-title.teal { color: #0f766e; border-left: 3.5px solid #0d9488; }
  .vocasnap-section-title.violet { color: #4338ca; border-left: 3.5px solid #6366f1; }
  .vocasnap-lemma-tag {
    font-size: 11px; font-weight: 700; text-transform: none; letter-spacing: 0;
    padding: 1px 7px; border-radius: 999px; background: #eef2ff; color: #4f46e5;
  }
  .vocasnap-vidict-row { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 7px; font-size: 13.2px; }
  .vocasnap-vidict-row:last-child { margin-bottom: 0; }
  .vocasnap-pos-tag { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11.5px; font-weight: 700; flex-shrink: 0; }
  .vocasnap-pos-tag.pos-noun { background: #dbeafe; color: #1d4ed8; }
  .vocasnap-pos-tag.pos-verb { background: #d1fae5; color: #047857; }
  .vocasnap-pos-tag.pos-adj { background: #fef3c7; color: #b45309; }
  .vocasnap-pos-tag.pos-adv { background: #f3e8ff; color: #7e22ce; }
  .vocasnap-pos-tag.pos-other { background: #f1f5f9; color: #475569; }
  .vocasnap-vidict-terms { color: #1e293b; font-weight: 500; line-height: 1.48; }
  .vocasnap-term {
    font: inherit; cursor: pointer; border: 1px solid #e0e7ff; border-radius: 6px;
    color: #3730a3; background: #f5f7ff; padding: 2px 6px; margin: 0 4px 4px 0;
  }
  .vocasnap-term:hover { background: #e0e7ff; border-color: #818cf8; }
  .vocasnap-feedback { padding: 5px 14px; color: #92400e; background: #fffbeb; overflow-wrap: anywhere; }
  .vocasnap-feedback:empty { display: none; }
  .vocasnap-meaning-block { padding-top: 10px; margin-top: 10px; border-top: 1px solid #f1f5f9; }
  .vocasnap-meaning-block:first-of-type { border-top: none; margin-top: 0; padding-top: 0; }
  .vocasnap-def-list { display: flex; flex-direction: column; gap: 9px; margin-top: 8px; }
  .vocasnap-def-item { display: flex; align-items: flex-start; gap: 8px; }
  .vocasnap-def-num {
    flex-shrink: 0; width: 20px; height: 20px; margin-top: 1px; border-radius: 50%;
    background: #eef2ff; color: #4f46e5; font-size: 11px; font-weight: 800;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .vocasnap-def-body { flex: 1; min-width: 0; }
  .vocasnap-def-text { font-size: 13.5px; font-weight: 600; color: #0f172a; line-height: 1.5; }
  .vocasnap-example-box {
    margin-top: 6px; padding: 8px 10px; border-radius: 8px;
    background: #f0f9ff; border: 1px solid #bae6fd; border-left: 3.5px solid #0284c7;
  }
  .vocasnap-example-tag { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #0369a1; margin-bottom: 3px; }
  .vocasnap-example-en { font-size: 13px; font-weight: 600; color: #0c4a6e; line-height: 1.48; }
  .vocasnap-ex-mark { background: #bae6fd; color: #082f49; padding: 0 2px; border-radius: 3px; font-weight: 700; }
  .vocasnap-example-vi { margin-top: 4px; font-size: 12.8px; font-weight: 500; color: #334155; line-height: 1.45; }
  .vocasnap-ex-arrow { color: #0284c7; font-weight: 700; margin-right: 4px; }
  .vocasnap-synonyms { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 9px; }
  .vocasnap-syn-label { font-size: 11.5px; font-weight: 700; color: #475569; margin-right: 2px; }
  .vocasnap-syn-chip {
    padding: 2px 9px; border-radius: 999px; border: 1px solid #e2e8f0; background: #f8fafc;
    color: #4f46e5; font-size: 11.8px; font-weight: 600; cursor: pointer; font-family: inherit;
  }
  .vocasnap-syn-chip:hover { background: #eef2ff; border-color: #c7d2fe; }
  .vocasnap-more-btn {
    margin-top: 7px; border: 1px solid #c7d2fe; background: #eef2ff; color: #4338ca;
    font-size: 11.5px; font-weight: 700; padding: 3px 10px; border-radius: 999px; cursor: pointer; font-family: inherit;
  }
  .vocasnap-more-btn:hover:not(:disabled) { background: #e0e7ff; }
  .vocasnap-more-btn:disabled { opacity: 0.65; cursor: wait; }
  .vocasnap-details { margin-top: 10px; border: 1px solid #e2e8f0; border-radius: 9px; background: #ffffff; padding: 8px 10px; }
  .vocasnap-details summary { cursor: pointer; font-size: 12px; font-weight: 700; color: #475569; user-select: none; }
  .vocasnap-original-text { margin-top: 6px; font-size: 12.5px; color: #475569; white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow-y: auto; }
  .vocasnap-loading { display: flex; align-items: center; gap: 10px; padding: 18px 16px; color: #475569; font-size: 13.5px; font-weight: 500; background: #ffffff; }
  .vocasnap-spinner {
    width: 18px; height: 18px; border: 2.5px solid #e2e8f0; border-top-color: #4f46e5;
    border-radius: 50%; animation: vocasnapSpin 0.7s linear infinite; flex-shrink: 0;
  }
  @keyframes vocasnapSpin { to { transform: rotate(360deg); } }
  .vocasnap-error { padding: 14px; color: #b91c1c; font-size: 13px; background: #ffffff; }
  .vocasnap-error-actions { margin-top: 10px; }
  .vocasnap-footer-hint { margin-top: 10px; font-size: 12px; color: #64748b; text-align: center; }
  .vocasnap-ipa-loading {
    display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 999px;
    background: #f1f5f9; color: #64748b; font-size: 11.5px; font-weight: 500;
  }
  .vocasnap-skeleton-line {
    height: 12px; border-radius: 6px; background: #e2e8f0; margin-top: 8px;
    animation: vocasnapPulse 1.2s ease-in-out infinite;
  }
  .vocasnap-skeleton-line.short { width: 65%; }
  @keyframes vocasnapPulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.9; } }
`;
