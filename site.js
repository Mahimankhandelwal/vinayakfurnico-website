// Vinayak Furnico showroom, public booking request. The page is plain HTML; this script adds the dates, the quantities, the larger photos
// and the request, which leaves the page as a WhatsApp message to the team. When the page has the back office's settings it also
// shows what is free on the chosen days and hands the team's desk a copy of each request.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const KEY = 'vf-request-1';
  const MAX_DAYS = 90;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FIELDS = [['f-name', 'name'], ['f-phone', 'phone'], ['f-event', 'event'], ['f-venue', 'venue'], ['f-notes', 'notes']];
  const state = { from: '', to: '', qty: {}, name: '', phone: '', event: '', venue: '', notes: '', req: { chain: '', seq: 0, id: '', sig: '', done: false } };
  let touched = false;      // set once the visitor has tried to send: what is missing then shows, and clears as it is fixed
  let requestInView = false;

  const el = {};
  for (const id of ['from-a', 'to-a', 'from-b', 'to-b', 'when-a', 'when-b', 'chosen', 'chosen-total', 'chosen-empty', 'pieces-help', 'form-msg', 'wa', 'copy', 'call', 'call-msg',
    'request-form', 'sent', 'sent-text', 'sent-wa', 'sent-copy', 'sent-msg', 'sent-new', 'bar', 'bar-sum', 'switch', 'collection', 'nav',
    'step-dates', 'step-dates-state', 'step-pieces', 'step-pieces-state', 'zoom', 'zoom-photo', 'zoom-title', 'zoom-label', 'zoom-close', 'sent-saved', 'team-link']) el[id] = document.getElementById(id);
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

  // A piece as the page holds it. pic is the mark of a photo uploaded at the desk, shown the mark of the one on screen,
  // own the photo the page was printed with (none for a piece the desk added later).
  function adopt(node) {
    const img = $('.piece__photo img', node);
    return {
      id: node.dataset.id, name: node.dataset.name, max: parseInt(node.dataset.max, 10) || 0, unit: node.dataset.unit === 'sets' ? 'sets' : 'pcs',
      about: node.dataset.note || '', kind: ((node.closest('[role="tabpanel"]') || {}).id || '').replace('panel-', ''),
      node, input: $('.stepper__input', node), less: $('[data-act="less"]', node), more: $('[data-act="more"]', node), note: $('.piece__note', node),
      photo: $('.piece__photo', node), img, label: $('.piece__label', node), title: $('.piece__name', node), blank: $('.piece__blank', node), zoom: null,
      pic: '', shown: '', own: img && img.getAttribute('src') ? { src: img.getAttribute('src'), srcset: img.getAttribute('srcset') || '', sizes: img.getAttribute('sizes') || '' } : null,
    };
  }
  const pieces = $$('.piece').map(adopt);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  let waiting = {}; // quantities kept on this device for pieces the page has not been told about yet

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

  // ---- the back office. One small public document says how many of each piece are owned and which are held on which days.
  // Without the settings, or when it cannot be reached, the page works as it always did: up to what we own, request by WhatsApp.
  const BE = (() => { const c = window.VF_BACKEND; return c && typeof c === 'object' && c.projectId && c.apiKey ? c : null; })();
  const DOCS = BE ? 'projects/' + BE.projectId + '/databases/(default)/documents' : '';
  const API = BE ? 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(BE.projectId) + '/databases/(default)/documents' : '';
  const KEYQ = BE ? '?key=' + encodeURIComponent(BE.apiKey) : '';
  const stock = { ready: false, at: 0, busy: false, owned: new Map(), holds: [], key: '', free: new Map() };
  const whole = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  function readStock(fields) {
    const a = JSON.parse(fields.items.stringValue), b = JSON.parse(fields.holds.stringValue);
    if (!a || typeof a !== 'object' || Array.isArray(a) || !Array.isArray(b)) throw new Error('stock');
    const owned = new Map(), holds = [];
    for (const [id, q] of Object.entries(a)) if (id && typeof q === 'number' && Number.isFinite(q)) owned.set(id, whole(q));
    for (const row of b) {
      if (!Array.isArray(row) || !parse(row[1]) || !parse(row[2]) || row[2] < row[1] || !row[3] || typeof row[3] !== 'object') continue;
      const lines = Object.entries(row[3]).filter(([id, q]) => id && whole(q) > 0).map(([id, q]) => [id, whole(q)]);
      if (lines.length) holds.push({ from: row[1], to: row[2], lines });
    }
    return { owned, holds };
  }
  async function loadStock() {
    if (!BE || stock.busy) return;
    stock.busy = true;
    const stop = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => { if (stop) stop.abort(); }, 8000);
    try {
      // one call brings the ledger (counts and held days) and the catalogue (what the desk says about each piece)
      const res = await fetch(API + ':batchGet' + KEYQ, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, cache: 'no-store', signal: stop ? stop.signal : undefined,
        body: JSON.stringify({ documents: [DOCS + '/public/stock', DOCS + '/public/catalog'] }),
      });
      if (!res.ok) throw new Error('stock ' + res.status);
      const rows = await res.json();
      let ledger = null, cat = null;
      for (const r of Array.isArray(rows) ? rows : []) {
        const d = r && r.found;
        if (!d || typeof d.name !== 'string') continue;
        if (d.name.endsWith('/public/stock')) ledger = d.fields || {}; else if (d.name.endsWith('/public/catalog')) cat = d.fields || {};
      }
      if (!ledger) throw new Error('no ledger');
      const got = readStock(ledger);
      stock.owned = got.owned; stock.holds = got.holds; stock.ready = true; stock.at = Date.now();
      try { applyCatalog(cat ? readCatalog(cat) : new Map()); } catch { /* the pieces the page was printed with still work */ }
      waiting = {};
      fit(); draw();
    } catch { /* the page carries on with what it has */ }
    clearTimeout(timer);
    stock.busy = false;
  }
  const refreshStock = (olderThan) => { if (BE && Date.now() - stock.at > olderThan) loadStock(); };

  // ---- the catalogue. One entry per piece on offer: [name, kind, unit, note, place in the list, photo mark]. A piece the
  // page was not printed with is added to its list; a printed piece takes the name, note and photo the desk gives it.
  const KINDS = ['chair', 'sofa', 'table'];
  const isMark = (v) => typeof v === 'string' && /^[a-z0-9]{4,16}$/.test(v);
  function readCatalog(fields) {
    const out = new Map();
    const a = JSON.parse(fields.items.stringValue);
    if (!a || typeof a !== 'object' || Array.isArray(a)) return out;
    for (const [id, e] of Object.entries(a)) {
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) || !Array.isArray(e)) continue;
      const name = typeof e[0] === 'string' ? clean(e[0], 80) : '';
      if (!name || !KINDS.includes(e[1])) continue;
      out.set(id, { name, kind: e[1], unit: e[2] === 'sets' ? 'sets' : 'pcs', about: typeof e[3] === 'string' ? clean(e[3], 120) : '', sort: typeof e[4] === 'number' && Number.isFinite(e[4]) ? e[4] : 9999, pic: isMark(e[5]) ? e[5] : '' });
    }
    return out;
  }
  const gridOf = (kind) => $('#panel-' + kind + ' .pieces');
  function rename(p, name) {
    if (p.name === name) return;
    p.name = name; p.node.dataset.name = name;
    if (p.title) setText(p.title, name);
    if (p.img) p.img.alt = name;
    if (p.blank) setText(p.blank, name.slice(0, 1).toUpperCase());
    p.less.setAttribute('aria-label', 'One less ' + name);
    p.more.setAttribute('aria-label', 'One more ' + name);
    p.input.setAttribute('aria-label', 'How many ' + name);
    if (p.zoom) p.zoom.setAttribute('aria-label', 'See ' + name + ' larger');
  }
  function build(id, c) {
    const mk = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
    const node = mk('article', 'piece');
    node.dataset.id = id; node.dataset.name = c.name; node.dataset.max = String(stock.owned.get(id) || 0); node.dataset.unit = c.unit; node.dataset.note = c.about;
    const photo = mk('div', 'piece__photo');
    const img = mk('img'); img.alt = c.name; img.width = 480; img.height = 480; img.decoding = 'async'; img.hidden = true;
    const blank = mk('span', 'piece__blank'); blank.setAttribute('aria-hidden', 'true'); blank.textContent = c.name.slice(0, 1).toUpperCase();
    const flag = mk('span', 'piece__flag'); flag.setAttribute('aria-hidden', 'true'); flag.append(icon('check'), 'Added');
    photo.append(img, blank, flag);
    const body = mk('div', 'piece__body');
    const title = mk('h4', 'piece__name'); title.textContent = c.name;
    const label = mk('p', 'piece__label');
    const stepper = mk('div', 'stepper');
    const less = mk('button', 'stepper__btn'); less.type = 'button'; less.dataset.act = 'less'; less.setAttribute('aria-label', 'One less ' + c.name); less.append(icon('minus'));
    const input = mk('input', 'stepper__input'); input.type = 'text'; input.id = 'qty-' + id; input.inputMode = 'numeric'; input.autocomplete = 'off'; input.placeholder = '0';
    input.setAttribute('aria-label', 'How many ' + c.name); input.setAttribute('aria-describedby', 'note-' + id);
    const more = mk('button', 'stepper__btn'); more.type = 'button'; more.dataset.act = 'more'; more.setAttribute('aria-label', 'One more ' + c.name); more.append(icon('plus'));
    stepper.append(less, input, more);
    const note = mk('p', 'piece__note'); note.id = 'note-' + id; note.setAttribute('aria-live', 'polite');
    body.append(title, label, stepper, note);
    node.append(photo, body);
    return node;
  }
  function applyCatalog(cat) {
    // new pieces go in at the end of their kind, in the order the desk keeps them
    const fresh = Array.from(cat).filter(([id]) => !byId.has(id) && stock.owned.has(id)).sort((x, y) => x[1].sort - y[1].sort || x[1].name.localeCompare(y[1].name));
    for (const [id, c] of fresh) {
      const grid = gridOf(c.kind);
      if (!grid || document.getElementById('qty-' + id)) continue;
      const node = build(id, c);
      grid.append(node);
      const p = adopt(node);
      pieces.push(p); byId.set(id, p);
      bind(p);
      const n = waiting[id];
      if (Number.isInteger(n) && n > 0) state.qty[id] = n; // fitted to what is free straight after
    }
    for (const [id, c] of cat) {
      const p = byId.get(id);
      if (!p) continue;
      rename(p, c.name);
      p.unit = c.unit; p.about = c.about; p.max = stock.owned.get(id) || p.max;
      if (p.kind !== c.kind) { const grid = gridOf(c.kind); if (grid) { grid.append(p.node); p.kind = c.kind; } }
      if (p.pic !== c.pic) { p.pic = c.pic; if (!c.pic) ownPhoto(p); }
      if (p.pic && p.shown !== p.pic) wantPhoto(p);
    }
    for (const p of pieces) if (p.pic && !(cat.get(p.id) || {}).pic) { p.pic = ''; ownPhoto(p); }
    tidyPhotos();
  }

  // ---- photos uploaded at the desk. Each sits in a small document of its own; it is fetched when the piece comes near
  // the screen and kept by the browser, so it is fetched once per photo and not on every visit.
  const okPhoto = (v) => typeof v === 'string' && v.length <= 300000 && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
  const picKey = (p) => location.origin + '/__photo/' + p.id + '/' + p.pic;
  const shelf = () => ('caches' in window ? caches.open('vf-photos-1') : Promise.reject(new Error('no shelf')));
  const busyPics = new Set();
  let picSpy = null;
  function ownPhoto(p) {
    p.shown = '';
    p.photo.classList.remove('piece__photo--whole');
    if (!p.img) return;
    if (p.own) {
      p.img.src = p.own.src;
      if (p.own.srcset) p.img.setAttribute('srcset', p.own.srcset);
      if (p.own.sizes) p.img.setAttribute('sizes', p.own.sizes);
      p.img.hidden = false;
    } else {
      p.img.hidden = true; p.img.removeAttribute('src');
      if (p.blank) p.blank.hidden = false;
      if (p.zoom) p.zoom.hidden = true;
    }
  }
  function showPhoto(p, data, mark) {
    if (p.pic !== mark || !p.img) return;
    p.img.removeAttribute('srcset'); p.img.removeAttribute('sizes');
    p.img.src = data; p.img.hidden = false;
    p.photo.classList.add('piece__photo--whole');
    if (p.blank) p.blank.hidden = true;
    p.shown = mark;
    addZoom(p);
    if (p.zoom) p.zoom.hidden = false;
    if (state.qty[p.id]) { el.chosen.dataset.sig = ''; drawChosen(); }
  }
  async function fetchPhoto(p) {
    const mark = p.pic, key = p.id + ':' + mark;
    if (!mark || p.shown === mark || busyPics.has(key)) return;
    busyPics.add(key);
    let data = '';
    try { const hit = await (await shelf()).match(picKey(p)); if (hit) data = await hit.text(); } catch { /* fetched afresh instead */ }
    if (!okPhoto(data)) {
      data = '';
      try {
        const res = await fetch(API + '/public/pic-' + encodeURIComponent(p.id) + KEYQ, { cache: 'no-store' });
        if (res.ok) {
          const f = (await res.json()).fields || {};
          const got = f.data && f.data.stringValue;
          if (okPhoto(got)) {
            data = got;
            try { await (await shelf()).put(picKey(p), new Response(data, { headers: { 'Content-Type': 'text/plain' } })); } catch { /* shown all the same */ }
          }
        }
      } catch { /* tried again the next time the stock is read */ }
    }
    busyPics.delete(key);
    if (data) showPhoto(p, data, mark);
  }
  function wantPhoto(p) {
    if (!('IntersectionObserver' in window)) { fetchPhoto(p); return; }
    if (!picSpy) {
      picSpy = new IntersectionObserver((entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          picSpy.unobserve(en.target);
          const q = byId.get(en.target.dataset.id);
          if (q) fetchPhoto(q);
        }
      }, { rootMargin: '400px 0px' });
    }
    picSpy.unobserve(p.node); picSpy.observe(p.node);
  }
  // Photos that were replaced or removed at the desk are dropped from the browser's shelf.
  async function tidyPhotos() {
    try {
      const keep = new Set(pieces.filter((p) => p.pic).map(picKey));
      const c = await shelf();
      for (const req of await c.keys()) if (!keep.has(req.url)) c.delete(req);
    } catch { /* nothing kept, nothing to tidy */ }
  }
  const offered = (p) => !stock.ready || stock.owned.has(p.id);
  const owned = (p) => (stock.ready ? stock.owned.get(p.id) || 0 : p.max);
  // What is free of each piece across the chosen days: the busiest single day in the range decides. Worked out once per change.
  function freeMap() {
    const key = stock.at + '|' + state.from + '|' + state.to;
    if (stock.key === key) return stock.free;
    const out = new Map();
    if (stock.ready && !datesProblem()) {
      const use = new Map();
      for (const h of stock.holds) {
        if (h.from > state.to || h.to < state.from) continue;
        const a = h.from > state.from ? h.from : state.from, z = h.to < state.to ? h.to : state.to;
        for (let d = parse(a), k = ymd(d); k <= z; d.setDate(d.getDate() + 1), k = ymd(d)) {
          for (const [id, q] of h.lines) {
            let days = use.get(id);
            if (!days) use.set(id, (days = new Map()));
            days.set(k, (days.get(k) || 0) + q);
          }
        }
      }
      for (const p of pieces) {
        let peak = 0;
        const days = use.get(p.id);
        if (days) for (const q of days.values()) if (q > peak) peak = q;
        out.set(p.id, Math.max(0, owned(p) - peak));
      }
    }
    stock.key = key; stock.free = out;
    return out;
  }
  // The most of a piece that can be asked for right now.
  function limit(p) {
    if (!offered(p)) return 0;
    const f = freeMap();
    return f.has(p.id) ? f.get(p.id) : owned(p);
  }
  // When the days change or fresh stock arrives, a quantity that no longer fits comes down to what is free, and says so.
  function fit() {
    let changed = false;
    for (const p of pieces) {
      const n = state.qty[p.id] || 0;
      if (!n) continue;
      const top = limit(p);
      if (n <= top) continue;
      if (top > 0) state.qty[p.id] = top; else delete state.qty[p.id];
      setText(p.note, !offered(p) ? '' : freeMap().has(p.id) ? (top > 0 ? 'Only ' + num(top) + ' free on these days.' : 'Booked on these days.') : 'We have ' + num(top) + '.');
      changed = true;
    }
    if (changed) keep();
  }
  // A request gets an id of its own when it is handed over. Changed afterwards, it becomes the next version of the same request.
  const ID_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newId() {
    const a = new Uint8Array(20);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < 20; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.from(a, (x) => ID_ABC[x % 32]).join('');
  }
  const contentSig = () => JSON.stringify([state.from, state.to, chosen().map((l) => [l.id, l.qty]), clean(state.name, 80), clean(state.phone, 24), clean(state.event, 40), clean(state.venue, 160), String(state.notes || '').trim().slice(0, 600)]);
  function stampRequest() {
    if (!BE) return '';
    const r = state.req, sig = contentSig();
    if (!r.id || r.sig !== sig) {
      if (!r.chain || r.seq >= 99) { r.chain = newId(); r.seq = 0; }
      r.id = r.seq === 0 ? r.chain : newId();
      r.seq += 1; r.sig = sig; r.done = false;
      keep();
    }
    return 'R-' + r.id.slice(0, 6);
  }
  // Hands the team's desk a copy of the request. WhatsApp carries the request either way, so a failure here stays quiet.
  async function saveRequest() {
    const r = state.req;
    if (!BE || !r.id || r.done) { if (BE && r.done) noteSaved(r.id); return; }
    const id = r.id, text = (v) => ({ stringValue: v });
    const write = {
      update: {
        name: 'projects/' + BE.projectId + '/databases/(default)/documents/requests/' + id,
        fields: {
          v: { integerValue: '1' }, status: text('new'), name: text(clean(state.name, 80)), phone: text(clean(state.phone, 24)), event: text(clean(state.event, 40)),
          venue: text(clean(state.venue, 160)), notes: text(String(state.notes || '').trim().slice(0, 600)), from: text(state.from), to: text(state.to),
          items: text(JSON.stringify(chosen().map((l) => [l.id, l.qty]))), chain: text(r.chain), seq: { integerValue: String(r.seq) },
        },
      },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: { exists: false },
    };
    try {
      const res = await fetch(API + ':commit' + KEYQ, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ writes: [write] }), keepalive: true });
      // 409: this very version is already there, from an earlier press of the button
      if (res.ok || res.status === 409) {
        if (state.req.id === id) { state.req.done = true; keep(); }
        noteSaved(id);
      }
    } catch { /* stays quiet */ }
  }
  let callFor = '';  // the version of the request Call now was pressed on: its reference is then shown by that button
  function noteSaved(id) {
    if (state.req.id !== id) return;
    if (el['sent-saved']) setText(el['sent-saved'], 'Our team has a copy of this request too. Your reference is R-' + id.slice(0, 6) + '.');
    if (el['call-msg'] && callFor === id) setText(el['call-msg'], 'Our team has a copy of this request. Your reference for the call is R-' + id.slice(0, 6) + '.');
  }
  function dropCallNote() { callFor = ''; if (el['call-msg']) setText(el['call-msg'], ''); }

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
  function requestText(ref) {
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
    if (ref) out.push('Ref: ' + ref);
    return out.join('\n');
  }

  // ---- keeping the request on this device
  function keep() {
    try { localStorage.setItem(KEY, JSON.stringify(Object.keys(waiting).length ? { ...state, qty: { ...waiting, ...state.qty } } : state)); } catch { /* the request still works without it */ }
  }
  function take(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const k of ['from', 'to', 'name', 'phone', 'event', 'venue', 'notes']) if (typeof saved[k] === 'string') state[k] = saved[k].slice(0, 600);
    if (saved.qty && typeof saved.qty === 'object') {
      state.qty = {}; waiting = {};
      for (const [id, n] of Object.entries(saved.qty)) {
        const p = byId.get(id);
        if (p && Number.isInteger(n) && n > 0) state.qty[id] = Math.min(n, p.max);
        // a piece the desk added is not in the page until the catalogue has been read: its quantity waits for it
        else if (!p && BE && Number.isInteger(n) && n > 0 && n < 100000 && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) && Object.keys(waiting).length < 60) waiting[id] = n;
      }
    }
    const a = parse(state.from), b = parse(state.to);
    if (!a || a < today()) { state.from = ''; state.to = ''; } else if (!b || b < a) state.to = state.from;
    const r = saved.req;
    if (r && typeof r === 'object' && /^[A-Z0-9]{20}$/.test(r.chain) && /^[A-Z0-9]{20}$/.test(r.id) && Number.isInteger(r.seq) && r.seq > 0 && r.seq < 100 && typeof r.sig === 'string') {
      state.req = { chain: r.chain, seq: r.seq, id: r.id, sig: r.sig.slice(0, 6000), done: r.done === true };
    }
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
  const unitWord = (p, n) => (p.unit === 'sets' ? (n === 1 ? 'set' : 'sets') : n === 1 ? 'piece' : 'pieces');
  function labelText(p, free) {
    let t;
    if (free.has(p.id)) { const f = free.get(p.id); t = f === 0 ? 'Booked on your dates' : num(f) + ' free on your dates'; }
    else { const own = owned(p); t = own === 1 ? '1 ' + unitWord(p, 1) : 'Up to ' + num(own) + ' ' + unitWord(p, own); }
    return t + (p.about ? '. ' + p.about + '.' : '');
  }
  function drawPieces() {
    const free = freeMap();
    for (const p of pieces) {
      const n = state.qty[p.id] || 0, top = limit(p);
      if (!typing(p.input)) p.input.value = n ? String(n) : '';
      p.less.disabled = n === 0;
      p.more.disabled = n >= top;
      p.input.disabled = top === 0 && n === 0;
      p.node.classList.toggle('piece--chosen', n > 0);
      p.node.classList.toggle('piece--full', free.has(p.id) && free.get(p.id) === 0);
      if (stock.ready) { p.node.hidden = !offered(p); setText(p.label, labelText(p, free)); }
    }
    if (stock.ready) drawCounts();
  }
  // A piece the team has taken off the list leaves the page, and the counts follow.
  function drawCounts() {
    const n = { chair: 0, sofa: 0, table: 0 };
    for (const p of pieces) if (offered(p) && p.kind in n) n[p.kind]++;
    for (const k of Object.keys(n)) {
      const tab = $('#tab-' + k + ' .seg__n'), hero = $('.kinds a[data-kind="' + k + '"] .kinds__n');
      if (tab) setText(tab, String(n[k]));
      if (hero) setText(hero, String(n[k]));
    }
    for (const node of $$('[data-n-all]')) setText(node, String(n.chair + n.sofa + n.table));
  }
  function drawChosen() {
    const list = chosen();
    const ul = el.chosen;
    // rebuild only when the rows change, so a focused Remove button is not lost while typing elsewhere
    const sig = list.map((l) => l.id + ':' + l.qty + ':' + l.name + ':' + (byId.get(l.id) || {}).shown).join('|');
    if (ul.dataset.sig !== sig) {
      ul.dataset.sig = sig;
      ul.textContent = '';
      for (const l of list) {
        const p = byId.get(l.id);
        const li = document.createElement('li');
        const src = p.img && !p.img.hidden ? (p.img.currentSrc || p.img.getAttribute('src') || '') : '';
        let thumb;
        if (src) { thumb = document.createElement('img'); thumb.alt = ''; thumb.width = 48; thumb.height = 48; thumb.decoding = 'async'; thumb.src = src; thumb.className = 'chosen__thumb' + (p.shown ? ' chosen__thumb--whole' : ''); }
        else { thumb = document.createElement('span'); thumb.className = 'chosen__thumb chosen__thumb--blank'; thumb.setAttribute('aria-hidden', 'true'); thumb.textContent = l.name.slice(0, 1).toUpperCase(); }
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
  function drawLink() {
    el.wa.setAttribute('href', WA + '?text=' + encodeURIComponent(requestText()));
    if (callFor && state.req.sig !== contentSig()) dropCallNote();
  }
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
    fit(); keep(); draw();
    refreshStock(30000);
  }
  function onTo(v) { state.to = v; fit(); keep(); draw(); refreshStock(30000); }
  for (const k of ['from-a', 'from-b']) el[k].addEventListener('change', () => onFrom(el[k].value));
  for (const k of ['to-a', 'to-b']) el[k].addEventListener('change', () => onTo(el[k].value));

  // ---- events: quantities
  function setQty(p, n) {
    const v = Math.max(0, Math.min(limit(p), n | 0));
    if (v > 0) state.qty[p.id] = v; else delete state.qty[p.id];
    say(el['form-msg'], '', false);
    keep(); draw();
  }
  function bind(p) {
    p.less.addEventListener('click', () => { setText(p.note, ''); setQty(p, (state.qty[p.id] || 0) - 1); });
    p.more.addEventListener('click', () => { setText(p.note, ''); setQty(p, (state.qty[p.id] || 0) + 1); });
    p.input.addEventListener('input', () => {
      const v = digits(p.input.value).slice(0, 5);
      if (v !== p.input.value) p.input.value = v;
      const n = v ? parseInt(v, 10) : 0;
      const top = limit(p);
      setText(p.note, n <= top ? '' : freeMap().has(p.id) ? (top > 0 ? 'Only ' + num(top) + ' free on these days.' : 'Booked on these days.') : 'We have ' + num(top) + '.');
      setQty(p, n);
    });
    p.input.addEventListener('blur', () => { p.input.value = state.qty[p.id] ? String(state.qty[p.id]) : ''; });
    p.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); p.input.blur(); } });
  }
  pieces.forEach(bind);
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
    if (el['sent-saved']) setText(el['sent-saved'], '');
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
    const text = requestText(stampRequest());
    el.wa.setAttribute('href', WA + '?text=' + encodeURIComponent(text));
    // the link opens WhatsApp; this page then says what to do next, and the team's desk gets its copy
    setTimeout(() => { showSent(text); saveRequest(); }, 400);
  });
  el.copy.addEventListener('click', async () => {
    const bad = firstProblem();
    if (bad) { pointAt(bad); return; }
    const ok = await copyText(requestText(stampRequest()));
    say(el['form-msg'], ok ? 'Copied. Paste it in a message to us.' : 'Copying is blocked here. Use the WhatsApp button instead.', !ok);
    if (ok) saveRequest();
  });
  // Calling. The call goes out from a plain link whatever the form holds, and nothing is marked as missing. When the request
  // is complete the team's desk gets its copy as the call starts, so whoever picks up can see the dates and the furniture.
  const complete = () => !datesProblem() && chosen().length > 0 && !FIELDS.some(([, key]) => fieldProblem(key));
  if (el.call) el.call.addEventListener('click', () => {
    if (!BE || !complete()) { dropCallNote(); return; }
    stampRequest();
    callFor = state.req.id;
    saveRequest();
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
    state.req = { chain: '', seq: 0, id: '', sig: '', done: false };
    touched = false;
    dropCallNote();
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
  let addZoom = () => {};
  if (zoom && typeof zoom.showModal === 'function') {
    let opener = null;
    const close = () => { if (zoom.open) zoom.close(); };
    addZoom = (p) => {
      if (!p.photo || !p.img || p.zoom) return;
      const b = document.createElement('button');
      p.zoom = b;
      b.type = 'button'; b.className = 'piece__zoom'; b.setAttribute('aria-label', 'See ' + p.name + ' larger');
      const dot = document.createElement('span'); dot.append(icon('magnifying-glass-plus'));
      b.append(dot);
      b.addEventListener('click', () => {
        opener = b;
        const big = document.createElement('img');
        big.alt = p.img.alt; big.width = 480; big.height = 480; big.decoding = 'async';
        big.src = p.img.getAttribute('src');
        el['zoom-photo'].classList.toggle('zoom__photo--whole', !!p.shown);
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
    };
    for (const p of pieces) if (p.own) addZoom(p);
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
    if (BE) {
      loadStock();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshStock(120000); });
      // the team's way in
      if (el['team-link'] && typeof BE.desk === 'string' && /^(https:\/\/|\/)[^\s]*$/.test(BE.desk)) { el['team-link'].setAttribute('href', BE.desk); el['team-link'].hidden = false; }
    }
  }
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') hot.snapshot(() => state);
  if (hot && typeof hot.ready === 'function') { hot.ready(start); setTimeout(() => start(null), 2500); } else start(hot && hot.data);
})();
