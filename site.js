// Vinayak Furnico showroom, public booking request. The page is plain HTML; this script adds the dates, the quantities, the larger photos
// and the request, which leaves the page as a WhatsApp message to the team.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const KEY = 'vf-request-1';
  const MAX_DAYS = 90;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FIELDS = [['f-name', 'name'], ['f-phone', 'phone'], ['f-event', 'event'], ['f-venue', 'venue'], ['f-notes', 'notes']];
  const state = { from: '', to: '', qty: {}, name: '', phone: '', event: '', venue: '', notes: '' };
  let touched = false;      // set once the visitor has tried to send: what is missing then shows, and clears as it is fixed
  let requestInView = false;

  const el = {};
  for (const id of ['from-a', 'to-a', 'from-b', 'to-b', 'when-a', 'when-b', 'chosen', 'chosen-total', 'chosen-empty', 'pieces-help', 'form-msg', 'wa', 'copy',
    'request-form', 'sent', 'sent-text', 'sent-wa', 'sent-copy', 'sent-msg', 'sent-new', 'bar', 'bar-sum', 'switch', 'collection', 'nav',
    'step-dates', 'step-dates-state', 'step-pieces', 'step-pieces-state', 'zoom', 'zoom-photo', 'zoom-title', 'zoom-label', 'zoom-close']) el[id] = document.getElementById(id);
  for (const [id] of FIELDS) el[id] = document.getElementById(id);
  if (!el['request-form'] || !el.wa) return;
  const WA = (el.wa.getAttribute('href') || '').split('?')[0];
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name) {
    const s = document.createElementNS(SVG, 'svg');
    s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    const u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '#i-' + name);
    s.append(u);
    return s;
  }

  const pieces = $$('.piece').map((node) => ({
    id: node.dataset.id, name: node.dataset.name, max: parseInt(node.dataset.max, 10) || 0, unit: node.dataset.unit === 'sets' ? 'sets' : 'pcs',
    node, input: $('.stepper__input', node), less: $('[data-act="less"]', node), more: $('[data-act="more"]', node), note: $('.piece__note', node),
    photo: $('.piece__photo', node), img: $('.piece__photo img', node), label: $('.piece__label', node),
  }));
  const byId = new Map(pieces.map((p) => [p.id, p]));

  // ---- days
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
  };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const dayCount = (a, b) => Math.round((b - a) / 86400000) + 1;
  const fmt = (d) => d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  const rangeText = (a, b) => {
    if (+a === +b) return fmt(a);
    if (a.getFullYear() !== b.getFullYear()) return fmt(a) + ' to ' + fmt(b);
    if (a.getMonth() !== b.getMonth()) return a.getDate() + ' ' + MONTHS[a.getMonth()] + ' to ' + fmt(b);
    return a.getDate() + ' to ' + fmt(b);
  };
  const daysWord = (n) => (n === 1 ? '1 day' : n + ' days');
  const num = (n) => Number(n).toLocaleString('en-IN');
  // '' when the days are fine, otherwise what is wrong with them
  function datesProblem() {
    const a = parse(state.from), b = parse(state.to);
    if (!a || !b) return 'Choose the first and last day you need the furniture.';
    if (a < today()) return 'The first day has already passed. Choose a day from today on.';
    if (b < a) return 'The last day is before the first day.';
    if (dayCount(a, b) > MAX_DAYS) return 'A request covers up to ' + MAX_DAYS + ' days. For longer, call us.';
    return '';
  }

  // ---- what is chosen
  const chosen = () => pieces.filter((p) => state.qty[p.id] > 0).map((p) => ({ id: p.id, name: p.name, qty: state.qty[p.id], unit: p.unit }));
  const setsWord = (n) => (n === 1 ? ' set' : ' sets');
  function totalText(list) {
    const n = list.reduce((s, l) => s + l.qty, 0);
    return list.length + (list.length === 1 ? ' design, ' : ' designs, ') + num(n) + (n === 1 ? ' piece' : ' pieces');
  }
  const digits = (s) => String(s || '').replace(/\D+/g, '');
  const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

  // The request as plain text: what the team receives.
  function requestText() {
    const list = chosen();
    const out = ['Booking request for Vinayak Furnico'];
    if (!datesProblem()) { const a = parse(state.from), b = parse(state.to); out.push('Dates: ' + rangeText(a, b) + ' (' + daysWord(dayCount(a, b)) + ')'); }
    if (list.length) {
      out.push('Furniture:');
      list.forEach((l, i) => out.push((i + 1) + '. ' + l.name + ' x ' + num(l.qty) + (l.unit === 'sets' ? setsWord(l.qty) : '')));
      out.push('Total: ' + totalText(list));
    }
    const add = (label, v, max) => { const t = clean(v, max); if (t) out.push(label + ': ' + t); };
    add('Name', state.name, 80); add('Phone', state.phone, 20); add('Event', state.event, 40); add('Venue', state.venue, 160);
    const notes = String(state.notes || '').trim().slice(0, 600);
    if (notes) out.push('Notes: ' + notes);
    return out.join('\n');
  }

  // ---- keeping the request on this device
  function keep() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* the request still works without it */ }
  }
  function take(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const k of ['from', 'to', 'name', 'phone', 'event', 'venue', 'notes']) if (typeof saved[k] === 'string') state[k] = saved[k].slice(0, 600);
    if (saved.qty && typeof saved.qty === 'object') {
      state.qty = {};
      for (const [id, n] of Object.entries(saved.qty)) {
        const p = byId.get(id);
        if (p && Number.isInteger(n) && n > 0) state.qty[id] = Math.min(n, p.max);
      }
    }
    const a = parse(state.from), b = parse(state.to);
    if (!a || a < today()) { state.from = ''; state.to = ''; } else if (!b || b < a) state.to = state.from;
  }

  // ---- drawing
  const typing = (node) => document.activeElement === node;
  const setText = (node, t) => { if (node.textContent !== t) node.textContent = t; };
  function say(node, t, bad) { setText(node, t); node.classList.toggle('is-error', !!bad && !!t); }

  function drawDates() {
    const min = ymd(today());
    for (const k of ['from-a', 'from-b']) { if (!typing(el[k])) el[k].value = state.from; el[k].min = min; }
    for (const k of ['to-a', 'to-b']) { if (!typing(el[k])) el[k].value = state.to; el[k].min = state.from || min; }
    const problem = datesProblem(), blank = !state.from && !state.to;
    const line = problem ? '' : daysWord(dayCount(parse(state.from), parse(state.to))) + ', ' + rangeText(parse(state.from), parse(state.to)) + '.';
    say(el['when-a'], blank ? 'Pick the first and last day you need the furniture.' : problem || line, !blank && !!problem);
    const showB = blank ? (touched ? problem : '') : problem || line;
    const badB = !!problem && (!blank || touched);
    say(el['when-b'], showB, badB);
    for (const k of ['from-b', 'to-b']) { if (badB) el[k].setAttribute('aria-invalid', 'true'); else el[k].removeAttribute('aria-invalid'); }
    for (const k of ['from-a', 'to-a']) { if (problem && !blank) el[k].setAttribute('aria-invalid', 'true'); else el[k].removeAttribute('aria-invalid'); }
  }
  function drawPieces() {
    for (const p of pieces) {
      const n = state.qty[p.id] || 0;
      if (!typing(p.input)) p.input.value = n ? String(n) : '';
      p.less.disabled = n === 0;
      p.more.disabled = n >= p.max;
      p.node.classList.toggle('piece--chosen', n > 0);
    }
  }
  function drawChosen() {
    const list = chosen();
    const ul = el.chosen;
    // rebuild only when the rows change, so a focused Remove button is not lost while typing elsewhere
    const sig = list.map((l) => l.id + ':' + l.qty).join('|');
    if (ul.dataset.sig !== sig) {
      ul.dataset.sig = sig;
      ul.textContent = '';
      for (const l of list) {
        const p = byId.get(l.id);
        const li = document.createElement('li');
        const thumb = document.createElement('img'); thumb.className = 'chosen__thumb'; thumb.alt = ''; thumb.width = 48; thumb.height = 48; thumb.decoding = 'async';
        thumb.src = p.img ? (p.img.currentSrc || p.img.getAttribute('src')) : '';
        const name = document.createElement('span'); name.className = 'chosen__name'; name.textContent = l.name;
        const qty = document.createElement('span'); qty.className = 'chosen__qty'; qty.textContent = num(l.qty) + (l.unit === 'sets' ? setsWord(l.qty) : '');
        const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'textbtn'; rm.dataset.remove = l.id; rm.textContent = 'Remove';
        rm.setAttribute('aria-label', 'Remove ' + l.name);
        li.append(thumb, name, qty, rm); ul.append(li);
      }
    }
    ul.hidden = !list.length;
    el['chosen-total'].hidden = !list.length;
    setText(el['chosen-total'], list.length ? 'Total: ' + totalText(list) + '.' : '');
    el['chosen-empty'].hidden = list.length > 0;
    say(el['pieces-help'], touched && !list.length ? 'Add at least one piece from the collection.' : '', true);
    const show = list.length > 0 && !requestInView && el.sent.hidden;
    el.bar.hidden = !show;
    root.classList.toggle('has-bar', show);
    setText(el['bar-sum'], list.length ? totalText(list) : '');
  }
  // the three steps say what is already done
  function drawSteps() {
    const ok = !datesProblem();
    el['step-dates'].classList.toggle('is-done', ok);
    setText(el['step-dates-state'], ok ? rangeText(parse(state.from), parse(state.to)) + ' (' + daysWord(dayCount(parse(state.from), parse(state.to))) + ')' : '');
    const list = chosen();
    el['step-pieces'].classList.toggle('is-done', list.length > 0);
    setText(el['step-pieces-state'], list.length ? totalText(list) + ' chosen' : '');
  }
  function drawLink() { el.wa.setAttribute('href', WA + '?text=' + encodeURIComponent(requestText())); }
  function draw() { drawDates(); drawPieces(); drawChosen(); drawSteps(); drawLink(); }

  // ---- checks before sending
  function fieldProblem(key) {
    if (key === 'name') return clean(state.name, 80).length < 2 ? 'Add your name.' : '';
    if (key === 'phone') { const d = digits(state.phone); return d.length && (d.length < 10 || d.length > 13) ? 'That number looks incomplete. Use 10 digits.' : ''; }
    return '';
  }
  function markField(id, key) {
    const help = document.getElementById(id + '-help');
    if (!help) return '';
    const problem = touched ? fieldProblem(key) : '';
    say(help, problem, true);
    if (problem) el[id].setAttribute('aria-invalid', 'true'); else el[id].removeAttribute('aria-invalid');
    return problem;
  }
  // The first thing to fix, or null when the request can go.
  function firstProblem() {
    touched = true;
    draw();
    const found = [];
    if (datesProblem()) found.push(el['from-b']);
    for (const [id, key] of FIELDS) if (markField(id, key)) found.push(el[id]);
    if (!chosen().length) found.push(el['chosen-empty']);
    return found[0] || null;
  }
  function pointAt(node) {
    say(el['form-msg'], 'One or two things are still missing.', true);
    (node.closest('.group') || node).scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    if (node.matches('input, select, textarea')) node.focus({ preventScroll: true });
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* try the older way */ }
    try {
      const t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.append(t); t.select();
      const ok = document.execCommand('copy'); t.remove(); return ok;
    } catch { return false; }
  }

  // ---- events: days
  function onFrom(v) {
    state.from = v;
    if (state.from && (!state.to || state.to < state.from)) state.to = state.from;
    keep(); draw();
  }
  function onTo(v) { state.to = v; keep(); draw(); }
  for (const k of ['from-a', 'from-b']) el[k].addEventListener('change', () => onFrom(el[k].value));
  for (const k of ['to-a', 'to-b']) el[k].addEventListener('change', () => onTo(el[k].value));

  // ---- events: quantities
  function setQty(p, n) {
    const v = Math.max(0, Math.min(p.max, n | 0));
    if (v > 0) state.qty[p.id] = v; else delete state.qty[p.id];
    say(el['form-msg'], '', false);
    keep(); draw();
  }
  for (const p of pieces) {
    p.less.addEventListener('click', () => { setText(p.note, ''); setQty(p, (state.qty[p.id] || 0) - 1); });
    p.more.addEventListener('click', () => { setText(p.note, ''); setQty(p, (state.qty[p.id] || 0) + 1); });
    p.input.addEventListener('input', () => {
      const v = digits(p.input.value).slice(0, 5);
      if (v !== p.input.value) p.input.value = v;
      const n = v ? parseInt(v, 10) : 0;
      setText(p.note, n > p.max ? 'We have ' + num(p.max) + '.' : '');
      setQty(p, n);
    });
    p.input.addEventListener('blur', () => { p.input.value = state.qty[p.id] ? String(state.qty[p.id]) : ''; });
    p.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); p.input.blur(); } });
  }
  el.chosen.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    const p = byId.get(b.dataset.remove);
    if (!p) return;
    setText(p.note, ''); setQty(p, 0);
    // the row is gone: keep the keyboard somewhere sensible
    const next = $('[data-remove]', el.chosen) || $('.link', el['chosen-empty']);
    if (next) next.focus({ preventScroll: true });
  });

  // ---- events: the three kinds. The tabs stay in reach while the list scrolls; a change of kind starts the new list at its top.
  const tabs = $$('[role="tab"]', el.switch);
  function showTab(tab, focus, rewind) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus({ preventScroll: true });
    if (rewind && el.switch.getBoundingClientRect().top < el.nav.offsetHeight - 1) el.switch.scrollIntoView({ behavior: 'instant' });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => showTab(tab, false, true));
    tab.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowRight' ? tabs[(i + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(i + tabs.length - 1) % tabs.length] : e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : null;
      if (to) { e.preventDefault(); showTab(to, true, true); }
    });
  });
  showTab(tabs[0], false, false);
  el.switch.dataset.ready = '';

  // ---- links inside the page: scroll there without touching the address, and open the right kind first
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const target = document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    const tab = a.dataset.kind && document.getElementById('tab-' + a.dataset.kind);
    if (tab) showTab(tab, false, false);
    const to = tab ? el.collection : target;
    to.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
    if (a.classList.contains('skip')) { to.setAttribute('tabindex', '-1'); to.focus({ preventScroll: true }); }
    // a link to the dates lands on the first date box, ready to fill in
    if (target.id === 'book' && !a.closest('#book')) el['from-a'].focus({ preventScroll: true });
  });

  // ---- events: the visitor's details
  for (const [id, key] of FIELDS) {
    const f = el[id];
    const change = () => { state[key] = f.value; keep(); markField(id, key); say(el['form-msg'], '', false); drawLink(); };
    f.addEventListener('input', change);
    f.addEventListener('change', change);
  }

  // ---- sending. WhatsApp opens from a plain link, so the check runs on its click and holds the link back when something is missing.
  function showSent(text) {
    setText(el['sent-text'], text);
    el['sent-wa'].setAttribute('href', WA + '?text=' + encodeURIComponent(text));
    el['request-form'].hidden = true;
    el.sent.hidden = false;
    say(el['sent-msg'], '', false);
    drawChosen();
    el.sent.scrollIntoView({ block: 'center' });
    el.sent.focus({ preventScroll: true });
  }
  el.wa.addEventListener('click', (e) => {
    const bad = firstProblem();
    if (bad) { e.preventDefault(); pointAt(bad); return; }
    const text = requestText();
    el.wa.setAttribute('href', WA + '?text=' + encodeURIComponent(text));
    // the link opens WhatsApp; this page then says what to do next
    setTimeout(() => showSent(text), 400);
  });
  el.copy.addEventListener('click', async () => {
    const bad = firstProblem();
    if (bad) { pointAt(bad); return; }
    const ok = await copyText(requestText());
    say(el['form-msg'], ok ? 'Copied. Paste it in a message to us.' : 'Copying is blocked here. Use the WhatsApp button instead.', !ok);
  });
  // Enter in a field checks the request and moves to the WhatsApp button; nothing is sent from the form itself.
  el['request-form'].addEventListener('submit', (e) => e.preventDefault());
  el['request-form'].addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    if (e.isComposing || e.keyCode === 229) return;
    const bad = firstProblem();
    if (bad) pointAt(bad); else el.wa.focus();
  });
  el['sent-copy'].addEventListener('click', async () => {
    const ok = await copyText(el['sent-text'].textContent);
    say(el['sent-msg'], ok ? 'Copied.' : 'Copying is blocked here. Select the text above and copy it.', !ok);
  });
  el['sent-new'].addEventListener('click', () => {
    state.qty = {}; state.notes = ''; state.from = ''; state.to = '';
    touched = false;
    keep();
    for (const p of pieces) setText(p.note, '');
    el['f-notes'].value = '';
    el.sent.hidden = true;
    el['request-form'].hidden = false;
    say(el['form-msg'], '', false);
    draw();
    for (const [id, key] of FIELDS) markField(id, key);
    el.collection.scrollIntoView();
  });

  // ---- a photo, larger. Each photo gets a button; the dialog closes on its button, on Escape and on a tap outside it.
  const zoom = el.zoom;
  if (zoom && typeof zoom.showModal === 'function') {
    let opener = null;
    const close = () => { if (zoom.open) zoom.close(); };
    for (const p of pieces) {
      if (!p.photo || !p.img) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'piece__zoom'; b.setAttribute('aria-label', 'See ' + p.name + ' larger');
      const dot = document.createElement('span'); dot.append(icon('magnifying-glass-plus'));
      b.append(dot);
      b.addEventListener('click', () => {
        opener = b;
        const big = document.createElement('img');
        big.alt = p.img.alt; big.width = 480; big.height = 480; big.decoding = 'async';
        big.src = p.img.getAttribute('src');
        el['zoom-photo'].replaceChildren(big);
        setText(el['zoom-title'], p.name);
        setText(el['zoom-label'], p.label ? p.label.textContent : '');
        // hold the page still behind the dialog, without the page shifting sideways as its scrollbar goes
        const gap = window.innerWidth - root.clientWidth;
        if (gap > 0) document.body.style.paddingRight = gap + 'px';
        root.classList.add('zoom-open');
        zoom.showModal();
      });
      p.photo.append(b);
    }
    el['zoom-close'].addEventListener('click', close);
    zoom.addEventListener('click', (e) => { if (e.target === zoom) close(); });
    zoom.addEventListener('close', () => {
      root.classList.remove('zoom-open');
      document.body.style.paddingRight = '';
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
      opener = null;
    });
  }

  if ('IntersectionObserver' in window) {
    // ---- the bar steps aside while the request itself is on screen
    new IntersectionObserver((entries) => { requestInView = entries[0].isIntersecting; drawChosen(); }, { rootMargin: '0px 0px -30% 0px' }).observe(el['request-form']);

    // ---- the nav marks the part of the page on screen
    const links = new Map($$('.nav__links a').map((a) => [a.getAttribute('href').slice(1), a]));
    const seen = new Set();
    const spy = new IntersectionObserver((entries) => {
      for (const en of entries) { if (en.isIntersecting) seen.add(en.target.id); else seen.delete(en.target.id); }
      let current = '';
      for (const id of links.keys()) if (seen.has(id)) current = id;
      for (const [id, a] of links) { if (id === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (const id of links.keys()) { const s = document.getElementById(id); if (s) spy.observe(s); }

    // ---- one gentle rise as a block scrolls in. Blocks are visible at rest; only those below the first screen get the rise, as they arrive.
    if (!calm()) {
      const rise = new IntersectionObserver((entries) => {
        for (const en of entries) { if (en.isIntersecting) { en.target.classList.add('rise'); rise.unobserve(en.target); } }
      });
      for (const node of $$('[data-rise]')) { if (node.getBoundingClientRect().top > window.innerHeight) rise.observe(node); }
    }
  }

  // ---- start: pick up what was being filled in, from a reload of the page by its host or from this device
  let started = false;
  function start(handed) {
    if (started) return;
    started = true;
    let saved = handed && typeof handed === 'object' && handed.qty ? handed : null;
    if (!saved) { try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { saved = null; } }
    take(saved);
    for (const [id, key] of FIELDS) el[id].value = state[key] || '';
    draw();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => state);
  if (hot && typeof hot.ready === 'function') { hot.ready(start); setTimeout(() => start(null), 2500); } else start(hot && hot.data);
})();
