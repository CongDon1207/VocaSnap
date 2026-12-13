// Preserve the selected tab while the second lookup phase fills in the dictionary.
window.createVocaSnapDetails = function ({ el, result, panel, english, terms, send, lookup, posClassOf }) {
  const labels = ['Giải nghĩa', 'Ví dụ', 'Đồng nghĩa'];
  const panes = labels.map(() => el('div', { className: 'vs-pane', role: 'tabpanel' }));
  const tabs = labels.map((text, i) => el('button', {
    type: 'button', role: 'tab', text,
    on: {
      click: () => select(i),
      keydown: (event) => {
        if (event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const next = (i + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
        tabs[next].focus();
        select(next);
      }
    }
  }));
  const source = el('div', { className: 'vs-source' });
  const root = el('div', { className: 'vs-dictionary' },
    el('div', { className: 'vs-tabs', role: 'tablist', 'aria-label': 'Từ điển' }, tabs), panes, source);
  let selected = 0;

  function select(index) {
    selected = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panes[i].hidden = i !== index;
    });
    if (index === 1) translateExamples();
  }

  function tag(m) {
    return el('span', {
      className: 'vocasnap-pos-tag ' + posClassOf(m.partOfSpeech, m.partOfSpeechVi),
      text: m.partOfSpeechVi || m.partOfSpeech
    });
  }

  function hint(text) {
    return el('div', { className: 'vs-hint', text });
  }

  function definition(d, index) {
    return el('div', { className: 'vs-definition' },
      el('span', { className: 'vs-number', text: index + 1 }),
      el('div', null,
        d.definitionVi ? el('div', { text: d.definitionVi }) : null,
        el('div', { className: d.definitionVi ? 'vs-english' : '' }, english(d.definition))));
  }

  function meanings(m) {
    const group = el('div', { className: 'vs-group' }, tag(m), m.definitions.slice(0, 2).map(definition));
    const rest = m.definitions.slice(2);
    if (rest.length) {
      const more = el('button', {
        type: 'button', className: 'vocasnap-more-btn', text: 'Xem thêm ' + rest.length + ' nghĩa',
        on: { click: async () => {
          more.disabled = true;
          more.textContent = 'Đang tải…';
          const missing = rest.filter((d) => !d.definitionVi);
          if (missing.length) {
            const response = await send({ type: 'TRANSLATE_BATCH', texts: missing.map((d) => d.definition) });
            missing.forEach((d, i) => { d.definitionVi = response.translations?.[i] || ''; });
          }
          more.replaceWith(...rest.map((d, i) => definition(d, i + 2)));
        } }
      });
      group.append(more);
    }
    return group;
  }

  // Translate extra examples only when their tab is first opened.
  let examples = [];
  async function translateExamples() {
    const missing = examples.filter(({ d }) => !d.exampleVi && !d.examplePending);
    if (!missing.length) return;
    for (const { d } of missing) d.examplePending = true;
    const response = await send({ type: 'TRANSLATE_BATCH', texts: missing.map(({ d }) => d.example) });
    missing.forEach(({ d, line }, i) => {
      d.examplePending = false;
      d.exampleVi = response.translations?.[i] || '';
      line.textContent = d.exampleVi;
    });
  }

  function update() {
    const [definitions, samples, synonyms] = panes;
    const dict = result.dictionary;
    definitions.replaceChildren();
    samples.replaceChildren();
    synonyms.replaceChildren();
    const termList = terms(result.viDict);
    if (termList) definitions.append(termList);
    if (result.dictPending) {
      for (const pane of panes) pane.append(hint('Đang tải từ điển…'));
      return;
    }
    const roots = dict?.lemmas?.join(', ') || dict?.lemma;
    if (roots) definitions.append(el('div', { className: 'vs-roots', text: 'Từ gốc · ' + roots }));
    examples = [];
    const seen = new Set();
    for (const m of dict?.meanings || []) {
      definitions.append(meanings(m));
      for (const d of m.definitions) {
        if (!d.example || seen.has(d.example)) continue;
        seen.add(d.example);
        const line = el('div', { className: 'vs-example-vi', text: d.exampleVi || '' });
        examples.push({ d, line });
        samples.append(el('div', { className: 'vs-example' },
          el('div', null, english(d.example), line), panel.copyButton(() => d.example, 'Sao chép ví dụ')));
      }
      if (m.synonyms?.length) {
        synonyms.append(el('div', { className: 'vs-group' }, tag(m),
          el('div', { className: 'vs-synonyms' }, m.synonyms.map((syn) => el('button', {
            type: 'button', className: 'vocasnap-syn-chip', text: syn,
            on: { click: () => lookup(syn) }
          })))));
      }
    }
    if (!definitions.childElementCount) definitions.append(hint('Chưa có giải nghĩa chi tiết.'));
    if (!examples.length) samples.append(hint('Chưa có ví dụ cho từ này.'));
    if (!synonyms.childElementCount) synonyms.append(hint('Chưa có từ đồng nghĩa.'));
    if (dict?.fromWiktionary) {
      source.replaceChildren('FreeDictionaryAPI.com · ', el('a', {
        href: 'https://en.wiktionary.org/wiki/' + encodeURIComponent(dict.fromWiktionary),
        target: '_blank', rel: 'noopener noreferrer', text: 'Wiktionary'
      }), ' · CC BY-SA 4.0');
    }
    if (selected === 1) translateExamples();
  }

  select(0);
  update();
  return { root, update };
};
