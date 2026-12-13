// Shared identity rules keep lookups, vocabulary writes and backup imports consistent.
globalThis.VocaSnapMeanings = (() => {
  function key(text) {
    return (text || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function entries(items, word) {
    const target = key(word);
    return items.filter((item) => key(item.word) === target);
  }

  function matches(items, meaning) {
    return items.find((item) => key(item.viMeaning) === key(meaning));
  }

  function missingEntries(existing, incoming) {
    const identity = (v) => JSON.stringify([key(v.word), key(v.viMeaning)]);
    const ids = new Set(existing.map((v) => v.id));
    const meanings = new Set(existing.map(identity));
    return incoming.filter((item) => {
      const meaning = identity(item);
      if (ids.has(item.id) || meanings.has(meaning)) return false;
      ids.add(item.id);
      meanings.add(meaning);
      return true;
    });
  }

  function picker(items, activeId, change) {
    if (items.length < 2) return null;
    const select = document.createElement('select');
    select.className = 'folder-select vs-meanings';
    select.setAttribute('aria-label', 'Chọn nghĩa đã lưu');
    for (const item of items) {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = 'Đã lưu · ' + item.viMeaning;
      select.append(option);
    }
    select.value = activeId;
    select.addEventListener('change', () => change(select.value));
    return select;
  }

  function ask(container, current, next, save) {
    const label = document.createElement('div');
    label.textContent = 'Đã lưu “' + current.viMeaning + '”. Bạn muốn lưu “' + next + '” thế nào?';
    const actions = document.createElement('div');
    actions.className = 'meaning-actions';
    function button(text, action) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-btn vocasnap-btn';
      btn.textContent = text;
      btn.addEventListener('click', () => {
        container.replaceChildren();
        action?.();
      });
      actions.append(btn);
      return btn;
    }
    const add = button('Lưu nghĩa mới', () => save(null));
    add.classList.add('primary');
    button('Thay nghĩa cũ', () => save(current));
    button('Hủy');
    container.replaceChildren(label, actions);
    add.focus({ preventScroll: true });
    container.scrollIntoView({ block: 'nearest' });
  }

  return { key, entries, matches, missingEntries, picker, ask };
})();
