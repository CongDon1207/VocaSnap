// Keep navigation and drag state local to the current overlay.
window.createVocaSnapPanel = function (el, getRoot, position, close) {
  const paths = {
    back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7',
    close: 'M6 6l12 12M6 18L18 6',
    pin: 'M15 3l6 6-3 1-4 5v4l-9-9h4l5-4zM9.5 14.5L3 21',
    copy: 'M9 8h11v13H9zM5 16H4V3h11v1',
    check: 'M4 12l5 5L20 6', edit: 'M4 16L16 4l4 4L8 20H4zM13 7l4 4',
    note: 'M4 3h16v13l-5 5H4zM15 21v-6h5M8 8h8M8 12h5',
    folder: 'M3 6a2 2 0 012-2h5l2 3h7a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z',
    sound: 'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 010 8M19 5a10 10 0 010 14',
    down: 'M5 9l7 7 7-7', book: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14'
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }

  function button(name, title, click) {
    return el('button', {
      type: 'button', className: 'vs-icon vs-' + name, title, 'aria-label': title, on: { click }
    }, icon(name));
  }

  function copyButton(read, title) {
    let timer;
    const btn = button('copy', title, async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(read());
        btn.replaceChildren(icon('check'));
        btn.title = 'Đã sao chép';
      } catch {
        btn.textContent = '!';
        btn.title = 'Không thể sao chép';
      }
      btn.setAttribute('aria-label', btn.title);
      timer = setTimeout(() => {
        btn.replaceChildren(icon('copy'));
        btn.title = title;
        btn.setAttribute('aria-label', title);
      }, 1500);
    });
    return btn;
  }

  const pages = [];
  let index = -1;
  let pinned = false;
  let manual = null;
  let drag = null;
  const back = button('back', 'Quay lại (Alt + ←)', () => navigate(-1));
  const forward = button('forward', 'Tiến tới (Alt + →)', () => navigate(1));
  const pin = button('pin', 'Ghim khung', () => {
    pinned = !pinned;
    if (pinned) manual = { left: card.offsetLeft, top: card.offsetTop };
    pin.title = pinned ? 'Bỏ ghim' : 'Ghim khung';
    pin.setAttribute('aria-label', pin.title);
    pin.setAttribute('aria-pressed', String(pinned));
  });
  const bar = el('div', { className: 'vs-toolbar' },
    back, forward, el('div', { className: 'vs-grip', title: 'Kéo để di chuyển' }),
    pin, button('close', 'Đóng (Esc)', close));
  const card = el('div', { className: 'vocasnap-card', role: 'dialog', 'aria-label': 'VocaSnap' }, bar);

  function layout() {
    if (!card.isConnected || index < 0) return;
    if (!manual) return position(card, pages[index].anchor);
    card.style.removeProperty('--vs-space');
    card.style.left = Math.max(8, Math.min(manual.left, innerWidth - card.offsetWidth - 8)) + 'px';
    card.style.top = Math.max(8, Math.min(manual.top, innerHeight - card.offsetHeight - 8)) + 'px';
  }

  const observer = new ResizeObserver(layout);
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX - card.offsetLeft, y: event.clientY - card.offsetTop };
    bar.setPointerCapture(event.pointerId);
  });
  bar.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    manual = { left: event.clientX - drag.x, top: event.clientY - drag.y };
    layout();
  });
  bar.addEventListener('lostpointercapture', () => { drag = null; });

  function navigate(delta) {
    const target = pages[index + delta];
    if (!target) return;
    if (index >= 0) {
      pages[index].scroll = pages[index].body.scrollTop;
      window.VocaSnapSpeech?.stop();
    }
    index += delta;
    pages.forEach((page) => { page.body.hidden = page !== target; });
    back.disabled = index === 0;
    forward.disabled = index === pages.length - 1;
    layout();
    target.body.scrollTop = target.scroll || 0;
  }

  function open(anchor, retry) {
    if (!card.isConnected) {
      getRoot().replaceChildren(card);
      observer.observe(card);
      window.addEventListener('resize', layout);
    }
    if (retry && index >= 0) return pages[index];
    for (const old of pages.splice(index + 1)) old.body.remove();
    if (pages.length === 15) {
      pages.shift().body.remove();
      index--;
    }
    const page = { anchor, body: el('div', { className: 'vocasnap-body', hidden: true }) };
    pages.push(page);
    card.append(page.body);
    navigate(1);
    return page;
  }

  function reset() {
    observer.disconnect();
    window.removeEventListener('resize', layout);
    if (index >= 0) window.VocaSnapSpeech?.stop();
    for (const page of pages) page.body.remove();
    pages.length = 0;
    index = -1;
    drag = manual = null;
    pinned = false;
    pin.title = 'Ghim khung';
    pin.setAttribute('aria-label', pin.title);
    pin.setAttribute('aria-pressed', 'false');
  }

  function shortcut(event) {
    if (index < 0 || event.repeat || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const page = pages[index];
    const actions = {
      KeyS: page.save, KeyP: page.play, KeyC: page.copy,
      ArrowLeft: !back.disabled && (() => navigate(-1)),
      ArrowRight: !forward.disabled && (() => navigate(1))
    };
    const action = actions[event.code];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }

  function syncVocabulary(items) {
    for (const page of pages) page.syncSaved?.(items);
  }

  return { open, reset, layout, icon, button, copyButton, shortcut, syncVocabulary, get pinned() { return pinned; } };
};
