window.__VOCASNAP_STYLES__ = `
  :host {
    all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0;
    z-index: 2147483647; pointer-events: none; color-scheme: light dark;
    font: 13px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
    --paper: #fff; --ink: #19213a; --muted: #5f6b81; --line: #e6e9f2; --wash: #f3f5fa;
    --accent: #5341cf; --tint: #f1efff; --strong: #382990; --edge: #d9d5ff;
    --gold: #92520e; --cream: #fff8e9; --mark: #ffe08a; --green: #08715d; --mint: #e1f7ee;
    --rose: #b63757; --pink: #fff0f4; --blue: #235ea9; --sky: #edf5ff;
  }
  @media (prefers-color-scheme: dark) {
    :host {
      --paper: #1c2030; --ink: #f0f2fa; --muted: #b1bbd3; --line: #363c51; --wash: #292e41;
      --accent: #b8abff; --tint: #322f53; --strong: #ded8ff; --edge: #514a82;
      --gold: #ffcf82; --cream: #342d24; --mark: #704e14; --green: #8ce3c4; --mint: #173b36;
      --rose: #ffacbd; --pink: #462a39; --blue: #a5ccff; --sky: #233655;
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  .vocasnap-layer { position: fixed; inset: 0; pointer-events: none; color: var(--ink); direction: ltr; }
  button, select, input { color: inherit; font: inherit; }
  button, select, summary { cursor: pointer; }
  button {
    display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    padding: 0; border: none; background: transparent; border-radius: 7px; font-weight: 600;
  }
  button:hover:not(:disabled) { background: var(--wash); color: var(--accent); }
  button:disabled { cursor: default; opacity: .35; }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .vocasnap-trigger {
    position: fixed; pointer-events: auto; height: 32px; padding: 0 12px 0 7px; border-radius: 16px;
    background: #5842d6; color: white; font-size: 12px; box-shadow: 0 4px 14px #17133630;
  }
  .vocasnap-trigger-badge { background: #ffffff30; padding: 1px 6px; border-radius: 10px; }
  .vocasnap-card {
    pointer-events: auto; position: fixed; width: min(392px, 100vw - 24px);
    max-height: min(528px, 100vh - 24px, var(--vs-space, 100vh));
    display: flex; flex-direction: column; overflow: hidden; overflow-wrap: anywhere; text-align: left;
    background: var(--paper); border: 1px solid var(--line); border-radius: 17px;
    box-shadow: 0 16px 48px #1114312b, 0 3px 10px #11143115;
  }
  .vs-toolbar, .vs-heading, .vs-actions, .vs-audio, .vocasnap-pron-row,
  .vocasnap-folder-row, .vs-note-row, .vocasnap-context-label, .vocasnap-edit-row {
    display: flex; align-items: center; gap: 5px;
  }
  .vs-toolbar {
    flex: none; gap: 2px; padding: 5px 9px; border-bottom: 1px solid var(--line);
    cursor: grab; user-select: none; touch-action: none;
  }
  .vs-toolbar:active { cursor: grabbing; }
  .vs-grip { flex: 1; display: grid; height: 28px; place-content: center; }
  .vs-grip::before {
    content: ""; width: 32px; height: 10px; opacity: .5;
    background: radial-gradient(circle, var(--muted) 1px, transparent 1.5px) center / 6px 5px;
  }
  .vs-icon { flex: none; height: 28px; width: 28px; color: var(--muted); }
  .vs-icon[aria-pressed=true], .vs-note[aria-expanded=true], .vs-note.has-note { background: var(--tint); color: var(--accent); }
  .vs-toolbar .vs-close:hover { color: var(--rose); background: var(--pink); }
  .vocasnap-body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 12px 15px 10px; scrollbar-width: thin; scrollbar-color: var(--edge) transparent; }
  .vocasnap-word { margin: 0; font-size: 23px; letter-spacing: -.6px; font-weight: 750; line-height: 1.24; }
  .vs-audio { margin-left: auto; }
  .vocasnap-speak-pill { padding: 4px 8px; border-radius: 14px; font-size: 11px; font-weight: 700; }
  .vocasnap-speak-pill svg { width: 14px; height: 14px; }
  .uk { background: var(--sky); color: var(--blue); }
  .us { background: var(--pink); color: var(--rose); }
  .is-speaking { box-shadow: 0 0 0 2px currentColor; }
  .vocasnap-pron-row { flex-wrap: wrap; color: var(--muted); margin-top: 4px; gap: 8px; }
  .vocasnap-pron-row:empty { display: none; }
  .vocasnap-pos-tag { display: inline-block; padding: 2px 7px; font-size: 11px; line-height: 16px; font-weight: 650; border-radius: 6px; color: var(--accent); background: var(--tint); }
  .pos-verb { background: var(--mint); color: var(--green); }
  .pos-noun { background: var(--sky); color: var(--blue); }
  .pos-adj { background: var(--cream); color: var(--gold); }
  .pos-adv { background: var(--pink); color: var(--rose); }
  .vocasnap-primary-box {
    display: flex; align-items: center; flex-wrap: wrap; gap: 6px; border-radius: 11px;
    margin: 10px 0 6px; padding: 10px 9px 10px 12px; background: var(--tint); color: var(--strong);
  }
  .vs-meaning { min-width: 0; flex: 1 1 100px; }
  .vocasnap-primary-text { font-size: 18px; line-height: 1.35; font-weight: 700; white-space: pre-wrap; }
  .vs-actions { gap: 1px; margin-left: auto; }
  .vs-actions .vs-icon { color: var(--accent); }
  .vocasnap-btn { padding: 5px 9px; background: var(--paper); color: var(--accent); font-size: 12px; }
  .vocasnap-btn-save, .vs-note-row .vocasnap-btn, .vocasnap-retry-btn { background: #5944d7; color: white; padding: 6px 10px; margin-left: 4px; }
  .vocasnap-btn-save:hover:not(:disabled), .vs-note-row .vocasnap-btn:hover:not(:disabled) { background: #4430b6; color: white; }
  .vocasnap-btn-save.saved { color: var(--gold); background: var(--cream); }
  .vocasnap-primary-box:has(.vocasnap-edit-row) .vs-actions { display: none; }
  .vocasnap-edit-input { flex: 1; min-width: 0; background: var(--paper); color: var(--ink); border: 1px solid var(--edge); border-radius: 7px; padding: 5px 8px; }
  .vocasnap-folder-row { flex-wrap: wrap; font-size: 12px; color: var(--muted); }
  .vocasnap-folder-select { border: none; background: var(--paper); color: var(--muted); padding: 3px 0; max-width: 45%; min-width: 0; }
  .vocasnap-folder-status { display: none; color: var(--green); }
  .vocasnap-folder-status.show { display: inline; }
  .vs-expand { margin-left: auto; color: var(--accent); flex: none; padding: 5px 2px 5px 6px; }
  .vs-expand[aria-expanded=true] svg { transform: rotate(180deg); }
  .vs-note-row { margin: 7px 0; }
  .vs-meanings { width: 100%; padding: 5px; color: var(--ink); background: var(--paper); border: 1px solid var(--edge); border-radius: 7px; }
  .meaning-choice:not(:empty) { background: var(--wash); padding: 10px; border-radius: 9px; margin: 6px 0; }
  .meaning-actions { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
  .meaning-actions .primary { background: #5944d7; color: white; }
  .vocasnap-feedback:not(:empty) { color: var(--gold); padding: 6px; }
  .vocasnap-feedback button, a { color: var(--accent); }
  .vocasnap-context-box { margin-top: 8px; background: var(--cream); border-radius: 11px; padding: 7px 12px 10px; }
  .vocasnap-context-label { font-size: 12px; font-weight: 700; color: var(--gold); }
  .vocasnap-context-label .vs-sound { margin-left: auto; }
  .vocasnap-context-label .vs-icon { color: var(--gold); width: 24px; height: 24px; }
  .vocasnap-context-orig { margin-top: 4px; font-size: 13.5px; }
  .vocasnap-context-vi { margin-top: 6px; font-weight: 600; }
  .vocasnap-context-muted { font-weight: 400; color: var(--muted); }
  mark { background: var(--mark); color: inherit; font-weight: 700; border-radius: 3px; padding: 0 2px; }
  .vs-inline { display: inline; font: inherit; border-radius: 3px; user-select: text; }
  .vs-inline:hover:not(:disabled) { color: var(--accent); text-decoration: underline; background: var(--tint); }
  .vs-tabs { display: flex; gap: 16px; border-bottom: 1px solid var(--line); margin: 6px 0 10px; }
  .vs-tabs button { padding: 9px 0 7px; border-radius: 0; color: var(--muted); border-bottom: 2px solid transparent; }
  .vs-tabs button[aria-selected=true] { border-color: var(--accent); color: var(--accent); }
  .vs-tabs button:hover:not(:disabled) { background: transparent; }
  .vs-roots, .vocasnap-section-title { font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 6px; }
  .vs-group { padding: 9px 0; border-top: 1px solid var(--line); }
  .vs-group:first-child { border: none; padding-top: 0; }
  .vs-definition { display: flex; gap: 8px; margin-top: 7px; }
  .vs-number { flex: none; width: 19px; height: 19px; background: var(--tint); color: var(--accent); border-radius: 50%; text-align: center; font-size: 11px; line-height: 19px; font-weight: 700; }
  .vs-english, .vs-example-vi { margin-top: 3px; color: var(--muted); font-size: 12.5px; }
  .vs-example { display: flex; gap: 4px; justify-content: space-between; padding: 8px 0; }
  .vs-example + .vs-example { border-top: 1px solid var(--line); }
  .vs-synonyms { margin-top: 7px; }
  .vocasnap-vidict-row { display: flex; align-items: flex-start; gap: 7px; margin-bottom: 6px; }
  .vocasnap-vidict-row .vocasnap-pos-tag { flex: none; }
  .vocasnap-term, .vocasnap-syn-chip { margin: 0 4px 4px 0; font-size: 12px; padding: 2px 7px; background: var(--wash); color: var(--ink); }
  .vocasnap-term:hover:not(:disabled), .vocasnap-syn-chip:hover:not(:disabled) { background: var(--tint); }
  .vocasnap-more-btn { margin-top: 4px; font-size: 12px; color: var(--accent); }
  .vs-hint, .vs-source { color: var(--muted); text-align: center; padding: 8px 0; font-size: 12px; }
  .vs-source { font-size: 11px; padding: 6px 0 0; }
  .vs-source:empty { display: none; }
  .vs-sentence { display: block; }
  .vs-sentence .vs-actions { justify-content: flex-end; margin-top: 6px; }
  .vocasnap-sentence-text, .vocasnap-original-text { white-space: pre-wrap; line-height: 1.6; }
  .vocasnap-sentence-text { font-size: 14.5px; font-weight: 550; }
  .vocasnap-details { margin-top: 6px; color: var(--muted); }
  .vocasnap-details summary { color: var(--accent); font-weight: 600; }
  .vocasnap-loading, .vocasnap-error { display: flex; align-items: center; gap: 10px; padding: 12px 0; }
  .vocasnap-error { color: var(--rose); justify-content: space-between; }
  .vocasnap-spinner { width: 17px; height: 17px; border: 2px solid var(--edge); border-top-color: var(--accent); border-radius: 50%; animation: vs-spin .8s linear infinite; }
  @keyframes vs-spin { to { transform: rotate(360deg); } }
  @media (max-width: 350px) {
    .vocasnap-body { padding: 10px; }
    .vocasnap-folder-row { gap: 2px; }
    .vocasnap-folder-select { flex: 1; max-width: 115px; }
    .vs-expand { padding-left: 2px; }
    .vocasnap-word { font-size: 19px; }
    .vs-tabs { gap: 9px; font-size: 12px; }
  }
`;
