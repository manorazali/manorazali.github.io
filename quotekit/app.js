/* QuoteKit interface (free browser version). All maths lives in lib/calc.js; lib/localapi.js keeps the documents in this
   browser; this file handles the screens. It is the same interface as QuoteKit Cloud, without the account and the server.
   Documents are saved a moment after every edit. */
(function () {
  'use strict';
  var Q = window.QuoteCalc;
  var app = document.getElementById('app');

  /* ---------- small DOM helper (text always goes in as text, never as HTML) ---------- */
  function h(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
  function select(options, value, onchange, attrs) {
    var s = h('select', attrs || {});
    options.forEach(function (o) { s.appendChild(h('option', { value: o[0] }, o[1])); });
    s.value = value;
    s.addEventListener('change', onchange);
    return s;
  }

  /* ---------- formatting ---------- */
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function fmtDate(iso) {
    return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  var STATUS_LABEL = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined', paid: 'Paid', overdue: 'Overdue', expired: 'Expired' };
  var TYPE_LABEL = { quote: 'Quotation', invoice: 'Invoice' };
  function badge(status) { return h('span', { class: 'badge s-' + status }, STATUS_LABEL[status] || status); }

  /* ---------- icons (inline SVG, stroke style, 24x24) ---------- */
  var ICONS = {
    plus: ['M12 5v14', 'M5 12h14'],
    quote: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h4'],
    invoice: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6', 'M9 16h3'],
    print: ['M7 9V3h10v6', 'M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2', 'M7 14h10v7H7z'],
    convert: ['M5 12h14', 'M13 6l6 6-6 6'],
    copy: ['M10 9h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
    trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13', 'M9 7V4h6v3'],
    back: ['M19 12H5', 'M11 18l-6-6 6-6'],
    search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
    sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'M4.9 4.9l1.4 1.4', 'M17.7 17.7l1.4 1.4', 'M2 12h2', 'M20 12h2', 'M4.9 19.1l1.4-1.4', 'M17.7 6.3l1.4-1.4'],
    moon: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'],
    system: ['M3 4h18v12H3z', 'M8 20h8', 'M12 16v4'],
    alert: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 8v5', 'M12 16h.01'],
    wallet: ['M3 7a2 2 0 0 1 2-2h13v4', 'M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z', 'M16 14h.01'],
    paid: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8 12l3 3 5-6'],
    send: ['M22 2L11 13', 'M22 2l-7 20-4-9-9-4z'],
    close: ['M6 6l12 12', 'M18 6L6 18'],
    inbox: ['M3 13h5l2 3h4l2-3h5', 'M5.5 5h13L21 13v6H3v-6z'],
    up: ['M18 15l-6-6-6 6'],
    down: ['M6 9l6 6 6-6'],
    check: ['M5 12l5 5L20 7'],
    share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
    mail: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z', 'M3 6l9 7 9-7'],
    chat: ['M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z']
  };
  function icon(name) {
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
    ICONS[name].forEach(function (d) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); });
    return svg;
  }
  // A button/link with an icon and a label. The label can be hidden on small screens (see .actions .lbl in CSS).
  function ibtn(tag, cls, name, label, props) {
    return h(tag, Object.assign({ class: cls }, props || {}, tag === 'button' ? { type: 'button' } : {}), icon(name), h('span', { class: 'lbl' }, label));
  }
  function setLabel(btn, text) { var l = btn.querySelector('.lbl'); if (l) l.textContent = text; }

  /* ---------- loading placeholder, shown only if a screen takes a moment ---------- */
  function skeletonSoon(seq, kind) {
    return setTimeout(function () {
      if (seq !== routeSeq) return;
      app.textContent = '';
      var sk = h('div', { class: 'skeleton', role: 'status', 'aria-label': 'Loading' }, h('div', { class: 'sk sk-title' }));
      if (kind === 'editor') sk.appendChild(h('div', { class: 'sk-split' }, h('div', { class: 'sk sk-tall' }), h('div', { class: 'sk sk-tall' })));
      else sk.appendChild(h('div', null, h('div', { class: 'sk-grid' }, h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' })),
        h('div', { class: 'skeleton' }, h('div', { class: 'sk sk-row' }), h('div', { class: 'sk sk-row' }), h('div', { class: 'sk sk-row' }))));
      app.appendChild(sk);
    }, 180);
  }

  /* ---------- light / dark theme (a UI preference, kept in this browser) ---------- */
  var themeBtn = document.getElementById('theme-toggle');
  var THEME_NEXT = { system: 'light', light: 'dark', dark: 'system' };
  var THEME_ICON = { system: 'system', light: 'sun', dark: 'moon' };
  function currentTheme() { return document.documentElement.getAttribute('data-theme') || 'system'; }
  function drawTheme() {
    var t = currentTheme();
    themeBtn.textContent = ''; themeBtn.appendChild(icon(THEME_ICON[t]));
    var label = 'Theme: ' + t.charAt(0).toUpperCase() + t.slice(1) + ' (click to change)';
    themeBtn.setAttribute('aria-label', label); themeBtn.title = label;
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
  }
  themeBtn.addEventListener('click', function () {
    var t = THEME_NEXT[currentTheme()];
    if (t === 'system') { document.documentElement.removeAttribute('data-theme'); try { localStorage.removeItem('qk-theme'); } catch (e) { /* not saved */ } }
    else { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem('qk-theme', t); } catch (e) { /* not saved */ } }
    drawTheme();
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', drawTheme);
  }
  drawTheme();

  // A hairline under the header once the page scrolls.
  var appBar = document.querySelector('.app-bar');
  window.addEventListener('scroll', function () { appBar.classList.toggle('scrolled', window.scrollY > 4); }, { passive: true });

  var toastEl = document.getElementById('toast'), toastTimer;
  // toast(message) or toast(message, { label: 'Undo', run: fn }) for a message with one action button.
  function toast(msg, action) {
    toastEl.textContent = msg;
    toastEl.classList.toggle('has-action', !!action);
    if (action) {
      toastEl.appendChild(h('button', { type: 'button', class: 'toast-act', onclick: function () {
        hideToast(); action.run();
      } }, action.label));
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, action ? 6500 : 4500);
  }
  function hideToast() { clearTimeout(toastTimer); toastEl.classList.remove('show'); }

  /* ============================== DATA ============================== */
  // Every request is answered by lib/localapi.js from this browser's storage. It always resolves to { status, ok, data }.
  function api(method, url, body) { return window.QuoteLocal.handle(method, url, body); }
  function errMsg(res) {
    var e = res && res.data && res.data.errors;
    if (e && e.length) return e.join(' ');
    return 'Something went wrong. Please try again.';
  }

  /* ============================== STATE ============================== */
  var state = { user: null, settings: Q.defaultSettings(), list: [], sums: {} };
  var routeSeq = 0; // lets a slow screen notice that the user has already moved on

  /* ============================== AUTO-SAVE ============================== */
  // One entry per thing being edited ("doc:<id>" or "settings"). An edit marks it dirty and starts a short timer;
  // when the timer fires the latest version is stored. Edits made while a save is running are stored right after it.
  var entries = {}, everSaved = false;
  var saveEl = document.getElementById('save-state');

  function indicator() {
    var busy = false, dirty = false, failed = '';
    Object.keys(entries).forEach(function (k) {
      var e = entries[k];
      if (e.busy) busy = true;
      if (e.dirty) dirty = true;
      if (e.failed) failed = e.failed;
    });
    if (failed) { saveEl.textContent = 'Not saved: ' + failed; saveEl.className = 'save-state bad'; }
    else if (busy || dirty) { saveEl.textContent = 'Saving…'; saveEl.className = 'save-state is-saving'; }
    else { saveEl.textContent = everSaved ? 'All changes saved' : ''; saveEl.className = 'save-state'; }
    saveEl.title = saveEl.textContent;
  }
  function unsaved() {
    return Object.keys(entries).some(function (k) { var e = entries[k]; return e.dirty || e.busy; });
  }

  function queue(key, send) {
    var e = entries[key] || (entries[key] = { dirty: false, busy: null, failed: '', timer: null, send: null });
    e.send = send; e.dirty = true; e.failed = '';
    clearTimeout(e.timer);
    e.timer = setTimeout(function () { flush(key); }, 700);
    indicator();
  }
  function flush(key) {
    var e = entries[key];
    if (!e || !e.dirty) return Promise.resolve(true);
    if (e.busy) return e.busy.then(function () { return flush(key); });
    clearTimeout(e.timer); e.timer = null; e.dirty = false;
    indicator();
    e.busy = e.send().then(function (res) {
      e.busy = null;
      if (res.ok) { e.failed = ''; everSaved = true; }
      else if (res.status === 404) { e.failed = ''; toast('This document no longer exists. It may have been deleted in another tab.'); }
      else { e.dirty = true; e.failed = errMsg(res); } // keep it dirty so the next edit or navigation tries again
      indicator();
      return res.ok;
    });
    return e.busy;
  }
  function flushAll() {
    return Promise.all(Object.keys(entries).map(flush));
  }
  function dropEntry(key) {
    if (entries[key]) { clearTimeout(entries[key].timer); delete entries[key]; }
    indicator();
  }

  function docPayload(doc) {
    return {
      type: doc.type, status: doc.status, currency: doc.currency, issueDate: doc.issueDate, dueDate: doc.dueDate,
      client: doc.client, items: doc.items.map(function (i) { return { desc: i.desc, qtyMilli: i.qtyMilli, unitMinor: i.unitMinor }; }),
      discount: doc.discount, taxBps: doc.taxBps, notes: doc.notes
    };
  }
  function saveDoc(doc) {
    queue('doc:' + doc.id, function () { return api('PUT', '/api/documents/' + doc.id, docPayload(doc)); });
  }
  function saveSettings() {
    var s = state.settings;
    queue('settings', function () {
      return api('PUT', '/api/settings', {
        business: s.business, currency: s.currency, taxBps: s.taxBps, termsDays: s.termsDays, validDays: s.validDays,
        quoteNotes: s.quoteNotes, invoiceNotes: s.invoiceNotes
      });
    });
  }

  // Do not lose edits when the tab is closed or hidden (phones often freeze background tabs).
  window.addEventListener('beforeunload', function (e) { if (unsaved()) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('pagehide', function () { flushAll(); commitAllDeletes(true); });

  /* ============================== DELETE WITH UNDO ============================== */
  // A deleted document cannot be brought back (its number is gone), so a delete waits a few seconds first.
  // The document is hidden at once; "Undo" cancels it. Leaving the page makes it final straight away.
  var pendingDeletes = {}; // id -> { number, timer }
  var DELETE_DELAY = 8000; // longer than the toast stays up, so a visible "Undo" always still works

  function scheduleDelete(id, number) {
    var p = pendingDeletes[id] = { number: number, timer: setTimeout(function () { commitDelete(id, false); }, DELETE_DELAY) };
    toast(number + ' deleted.', { label: 'Undo', run: function () {
      if (pendingDeletes[id] !== p) return; // already sent
      clearTimeout(p.timer); delete pendingDeletes[id];
      toast(number + ' restored.');
      if (onListScreen()) route(true);
    } });
  }
  function commitDelete(id, leaving) {
    var p = pendingDeletes[id];
    if (!p) return Promise.resolve();
    clearTimeout(p.timer); delete pendingDeletes[id];
    return api('DELETE', '/api/documents/' + id).then(function (res) {
      if (leaving) return;
      if (!res.ok && res.status !== 404) { toast(p.number + ' could not be deleted. ' + errMsg(res)); if (onListScreen()) route(true); return; }
      // The totals at the top still included it: refresh them, unless the user is typing in the search box.
      if (onListScreen() && !(document.activeElement && document.activeElement.matches('input,select,textarea'))) route(true);
    });
  }
  function commitAllDeletes(leaving) {
    return Promise.all(Object.keys(pendingDeletes).map(function (id) { return commitDelete(id, leaving); }));
  }
  function onListScreen() { var hsh = location.hash || '#/'; return hsh === '#/' || hsh === '#'; }

  /* ============================== QUICK STATUS CHANGE ============================== */
  // An update replaces a whole document, so load it, change the status and store it again.
  function changeStatus(id, status) {
    return flush('doc:' + id).then(function () { return api('GET', '/api/documents/' + id); }).then(function (res) {
      if (!res.ok) return res;
      var d = res.data, before = d.status;
      d.status = status;
      return api('PUT', '/api/documents/' + id, docPayload(d)).then(function (r) { r.before = before; return r; });
    });
  }
  // What the one-click button in the list does for a document, if anything.
  function quickAction(d) {
    if (d.status === 'draft') return { status: 'sent', label: 'Mark as sent', icon: 'send' };
    if (d.type === 'invoice' && d.status === 'sent') return { status: 'paid', label: 'Mark as paid', icon: 'paid' };
    if (d.type === 'quote' && d.status === 'sent') return { status: 'accepted', label: 'Mark as accepted', icon: 'check' };
    return null;
  }
  function runQuickAction(d, qa, btn) {
    btn.disabled = true;
    changeStatus(d.id, qa.status).then(function (res) {
      if (!res.ok) { btn.disabled = false; toast(errMsg(res)); return; }
      var before = res.before;
      toast(d.number + ' marked as ' + STATUS_LABEL[qa.status].toLowerCase() + '.', { label: 'Undo', run: function () {
        changeStatus(d.id, before).then(function (r) {
          if (r.ok) toast(d.number + ' is ' + STATUS_LABEL[before].toLowerCase() + ' again.'); else toast(errMsg(r));
          if (onListScreen()) route(true);
        });
      } });
      route(true);
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushAll(); });

  /* ============================== START ============================== */
  var navEl = document.getElementById('main-nav');
  function setHeader(show) { navEl.hidden = !show; saveEl.hidden = !show; }

  function boot() {
    api('GET', '/api/me').then(function (res) {
      if (!res.ok) { viewProblem('QuoteKit could not start. ' + errMsg(res), boot); return; }
      state.user = res.data.user;
      state.settings = res.data.settings;
      setHeader(true);
      route();
    });
  }

  function viewProblem(message, retry) {
    setHeader(false);
    app.textContent = '';
    app.appendChild(h('div', { class: 'card empty' }, h('h1', null, 'Something went wrong'), h('p', null, message),
      h('button', { class: 'btn primary', type: 'button', onclick: retry }, 'Try again')));
  }

  /* ============================== ROUTING ============================== */
  function setNav(hash) {
    document.getElementById('nav-docs').setAttribute('aria-current', hash === '#/settings' ? 'false' : 'page');
    document.getElementById('nav-settings').setAttribute('aria-current', hash === '#/settings' ? 'page' : 'false');
  }
  // route(true) redraws the current screen in place (no scroll to top, no loading placeholder), e.g. after a quick action.
  function route(quiet) {
    if (!state.user) return;
    quiet = quiet === true; // hashchange passes an event
    var seq = ++routeSeq, hash = location.hash || '#/', m;
    setNav(hash);
    flushAll().then(function () { // finish saving before the next screen reads the documents
      if (seq !== routeSeq) return;
      if (hash === '#/settings') viewSettings();
      else if ((m = hash.match(/^#\/new\/(quote|invoice)$/))) createDoc(m[1], seq);
      else if ((m = hash.match(/^#\/doc\/([\w-]+)$/))) viewEditor(m[1], seq);
      else viewList(seq, quiet);
      if (!quiet) window.scrollTo(0, 0);
    });
  }
  window.addEventListener('hashchange', route);

  /* ============================== KEYBOARD SHORTCUTS ============================== */
  // / search, N new invoice, Q new quotation (not while typing), Ctrl/Cmd+S save now (anywhere).
  document.addEventListener('keydown', function (e) {
    if (!state.user) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault(); // instead of the browser's "Save page"
      if (!unsaved()) { toast('All changes are saved.'); return; }
      flushAll().then(function (oks) { if (oks.every(Boolean)) toast('Saved.'); });
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.key === '/') {
      e.preventDefault();
      var s = document.getElementById('doc-search');
      if (s) s.focus(); else { ui.focusSearch = true; location.hash = '#/'; } // the list focuses it once drawn
    } else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); location.hash = '#/new/invoice'; }
    else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); location.hash = '#/new/quote'; }
  });

  function createDoc(type, seq) {
    var s = state.settings, t = today();
    api('POST', '/api/documents', {
      type: type, status: 'draft', currency: s.currency, issueDate: t, dueDate: Q.addDays(t, type === 'quote' ? s.validDays : s.termsDays),
      client: { name: '', email: '', address: '' }, items: [{ desc: '', qtyMilli: 1000, unitMinor: 0 }],
      discount: { kind: 'none', value: 0 }, taxBps: s.taxBps, notes: type === 'quote' ? s.quoteNotes : s.invoiceNotes
    }).then(function (res) {
      if (seq !== routeSeq) return;
      if (res.ok) location.replace('#/doc/' + res.data.id);
      else { toast(errMsg(res)); location.replace('#/'); }
    });
  }

  /* ============================== LIST ============================== */
  var ui = { q: '', type: 'all', status: 'all', sort: 'updated' };

  function viewList(seq, quiet) {
    var sk = quiet ? null : skeletonSoon(seq, 'list');
    Promise.all([api('GET', '/api/documents'), api('GET', '/api/summary')]).then(function (rs) {
      clearTimeout(sk);
      if (seq !== routeSeq) return;
      if (!rs[0].ok || !rs[1].ok) { viewProblem(errMsg(rs[0].ok ? rs[1] : rs[0]), function () { route(); }); setHeader(true); return; }
      state.list = rs[0].data.filter(function (d) { return !pendingDeletes[d.id]; }); state.sums = rs[1].data;
      renderList();
    });
  }

  function loadSample() {
    // Sample documents go in through the normal import, so they get proper numbers like any other document.
    var s = state.settings, counters = { quote: 0, invoice: 0 }, docs = [], k = 0, now = Date.now();
    function mk(type, status, client, items, o) {
      var n = Q.nextNumber(type, counters); counters = n.counters;
      var issue = Q.addDays(today(), o.offset); k += 1;
      docs.push({
        id: 'sample-' + k, type: type, number: n.number, status: status, currency: s.currency,
        issueDate: issue, dueDate: Q.addDays(issue, o.days),
        client: { name: client[0], email: client[1], address: client[2] },
        items: items.map(function (it, i) { return { id: 'sample-' + k + '-' + i, desc: it[0], qtyMilli: Q.parseQty(it[1]), unitMinor: Q.parseMoney(it[2]) }; }),
        discount: o.discount || { kind: 'none', value: 0 }, taxBps: o.tax || 0,
        notes: 'Sample data for demonstration.', convertedFrom: '', createdAt: now - k * 1000, updatedAt: now - k * 1000
      });
    }
    mk('quote', 'accepted', ['Sample Café Sdn Bhd', 'hello@samplecafe.example', '12 Jalan Contoh\n50000 Kuala Lumpur'],
      [['Website design (5 pages)', '1', '2800'], ['Mobile-friendly setup and testing', '1', '600'], ['Contact form', '1', '250']],
      { offset: -12, days: 30, discount: { kind: 'percent', value: 500 } });
    mk('invoice', 'paid', ['Sample Café Sdn Bhd', 'hello@samplecafe.example', '12 Jalan Contoh\n50000 Kuala Lumpur'],
      [['Deposit for website project', '1', '1500']], { offset: -10, days: 14 });
    mk('invoice', 'sent', ['Warung Contoh', '', 'Lot 5, Jalan Sampel\n40000 Shah Alam'],
      [['Menu page update (hours)', '3', '80'], ['Logo clean-up', '1', '150']], { offset: -30, days: 14, tax: 600 });
    mk('invoice', 'sent', ['Studio Bunga (sample)', 'studio@bunga.example', ''],
      [['Booking form', '1', '900']], { offset: -3, days: 14 });
    mk('quote', 'sent', ['Sample Fitness Club', 'admin@samplefit.example', ''],
      [['Member sign-up page', '1', '1800'], ['Monthly content updates', '3', '200']],
      { offset: -2, days: 30, discount: { kind: 'amount', value: 10000 } });
    mk('quote', 'draft', ['Sample Bakery', '', ''], [['Online order form', '1', '1200']], { offset: 0, days: 30 });
    return api('POST', '/api/import', { app: 'quotekit', version: 1, settings: s, docs: docs });
  }

  function renderList() {
    var cur = state.settings.currency, sum = state.sums;
    var s0 = sum[cur] || { outstanding: 0, paid: 0, openQuotes: 0, overdueCount: 0 };
    var others = Object.keys(sum).filter(function (c) { return c !== cur; });
    app.textContent = '';

    var bizName = state.settings.business && state.settings.business.name;
    app.appendChild(h('div', { class: 'page-head' },
      h('div', null, h('h1', null, 'Documents'),
        state.list.length ? h('div', { class: 'sub' }, (bizName ? bizName + ' · ' : '') + state.list.length + ' document' + (state.list.length === 1 ? '' : 's')) : null),
      h('div', { class: 'btn-row' },
        ibtn('a', 'btn', 'quote', 'New quotation', { href: '#/new/quote' }),
        ibtn('a', 'btn primary', 'plus', 'New invoice', { href: '#/new/invoice' }))));

    if (!state.list.length) {
      app.appendChild(h('div', { class: 'card empty' },
        h('div', { class: 'big-ico' }, icon('inbox')),
        h('h1', null, 'No documents yet'),
        h('p', null, 'Create your first quotation or invoice. Your documents are saved in this browser, and nothing is sent anywhere. Want to look around first? Load a few sample documents.'),
        h('div', { class: 'btn-row' },
          h('a', { class: 'btn primary', href: '#/new/quote' }, 'Create a quotation'),
          h('button', { class: 'btn', type: 'button', onclick: function () {
            loadSample().then(function (res) {
              if (res.ok) { toast('Sample documents added.'); route(); } else toast(errMsg(res));
            });
          } }, 'Load sample data'))));
      return;
    }

    function stat(tone, ic, label, value, note, noteBad) {
      return h('div', { class: 'stat ' + tone }, h('div', { class: 'si' }, icon(ic)), h('div', { class: 'l' }, label),
        h('div', { class: 'v' }, value), h('div', { class: 'n' + (noteBad ? ' bad' : '') }, note));
    }
    app.appendChild(h('div', { class: 'summary' },
      stat(s0.overdueCount ? 'alert' : '', s0.overdueCount ? 'alert' : 'wallet', 'Waiting to be paid', Q.formatMoney(s0.outstanding, cur),
        s0.overdueCount ? s0.overdueCount + ' overdue' : 'Nothing overdue', s0.overdueCount > 0),
      stat('t-ok', 'paid', 'Paid', Q.formatMoney(s0.paid, cur), 'Invoices marked paid'),
      stat('t-violet', 'send', 'Open quotations', Q.formatMoney(s0.openQuotes, cur), 'Sent, waiting for an answer')));
    if (others.length) {
      app.appendChild(h('p', { class: 'hint', style: 'margin:-10px 0 16px' }, 'Totals above are in ' + cur + '. You also have documents in ' + others.join(', ') + '.'));
    }

    var rowsBox = h('div', { class: 'rows', 'aria-live': 'polite' }), chipsBox = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by status' });
    function redraw() { drawChips(chipsBox, redraw); drawRows(rowsBox); }

    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter by type' });
    [['all', 'All'], ['quote', 'Quotations'], ['invoice', 'Invoices']].forEach(function (o) {
      seg.appendChild(h('button', { type: 'button', 'aria-pressed': String(ui.type === o[0]), onclick: function (e) {
        var me = e.currentTarget;
        ui.type = o[0];
        Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', String(b === me)); });
        redraw();
      } }, o[1]));
    });
    app.appendChild(h('div', { class: 'toolbar' },
      h('label', { class: 'search' }, icon('search'),
        h('input', { type: 'search', id: 'doc-search', placeholder: 'Search by client or number…  ( / )', 'aria-label': 'Search documents', 'aria-keyshortcuts': '/', value: ui.q,
          oninput: function (e) { ui.q = e.target.value; redraw(); },
          onkeydown: function (e) { if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; ui.q = ''; redraw(); } } })),
      seg,
      select(Object.keys(SORTS).map(function (k) { return [k, 'Sort: ' + SORTS[k][0]]; }), ui.sort, function (e) { ui.sort = e.target.value; drawRows(rowsBox); },
        { 'aria-label': 'Sort documents', class: 'sort-sel' })));
    app.appendChild(chipsBox);
    app.appendChild(rowsBox);
    app.appendChild(h('p', { class: 'shortcuts hint' }, 'Shortcuts: ', h('kbd', null, '/'), ' search · ', h('kbd', null, 'N'), ' new invoice · ',
      h('kbd', null, 'Q'), ' new quotation · ', h('kbd', null, 'Ctrl'), '+', h('kbd', null, 'S'), ' save now'));
    redraw();
    if (ui.focusSearch) { ui.focusSearch = false; document.getElementById('doc-search').focus(); }
  }

  function matches(d, ignoreStatus) {
    var q = ui.q.trim().toLowerCase();
    if (ui.type !== 'all' && d.type !== ui.type) return false;
    if (!ignoreStatus && ui.status !== 'all' && d.derivedStatus !== ui.status) return false;
    if (q && (d.clientName + ' ' + d.number).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }

  // Status chips with counts. Counts follow the type filter and search; empty statuses are hidden unless selected.
  function drawChips(box, redraw) {
    var counts = { all: 0 };
    state.list.forEach(function (d) { if (matches(d, true)) { counts.all++; counts[d.derivedStatus] = (counts[d.derivedStatus] || 0) + 1; } });
    box.textContent = '';
    ['all'].concat(Object.keys(STATUS_LABEL)).forEach(function (k) {
      var n = counts[k] || 0;
      if (k !== 'all' && !n && ui.status !== k) return;
      box.appendChild(h('button', { type: 'button', class: 'chip c-' + k, 'aria-pressed': String(ui.status === k),
        onclick: function () { ui.status = ui.status === k ? 'all' : k; redraw(); } },
        k === 'all' ? 'All' : STATUS_LABEL[k], h('span', { class: 'cnt' }, String(n))));
    });
  }

  function drawRows(box) {
    var list = state.list.filter(function (d) { return matches(d, false); }).sort((SORTS[ui.sort] || SORTS.updated)[1]);
    box.textContent = '';
    if (!list.length) { box.appendChild(h('div', { class: 'card empty' }, h('div', { class: 'big-ico' }, icon('search')), h('p', null, 'No documents match your search.'))); return; }
    list.forEach(function (d) {
      var qa = quickAction(d), qb = null;
      if (qa) {
        qb = h('button', { type: 'button', class: 'quick', title: qa.label + ' (' + d.number + ')', 'aria-label': qa.label + ': ' + d.number,
          onclick: function () { runQuickAction(d, qa, qb); } }, icon(qa.icon), h('span', { class: 'lbl' }, qa.label));
      }
      var dateLabel = ui.sort === 'due' ? (d.type === 'invoice' ? 'Due ' : 'Valid to ') + fmtDate(d.dueDate) : fmtDate(d.issueDate);
      box.appendChild(h('div', { class: 'row-wrap' },
        h('a', { class: 'row', href: '#/doc/' + d.id },
          h('div', { class: 'c-num' }, h('span', { class: 'ti ' + d.type }, icon(d.type)), h('div', null, h('b', null, d.number), h('small', null, TYPE_LABEL[d.type]))),
          h('div', { class: 'c-client' }, d.clientName || h('span', { class: 'muted' }, '(no client yet)')),
          h('div', { class: 'c-date' }, dateLabel),
          h('div', { class: 'c-total' }, Q.formatMoney(d.total, d.currency)),
          h('div', { class: 'c-status' }, badge(d.derivedStatus))),
        qb));
    });
  }

  var SORTS = {
    updated: ['Recently edited', function (a, b) { return b.updatedAt - a.updatedAt; }],
    issued: ['Newest first', function (a, b) { return cmp(b.issueDate, a.issueDate) || cmp(b.number, a.number); }],
    due: ['Due date', function (a, b) { return cmp(a.dueDate, b.dueDate); }],
    total: ['Highest total', function (a, b) { return b.total - a.total; }],
    client: ['Client A–Z', function (a, b) { return (a.clientName || '￿').localeCompare(b.clientName || '￿', undefined, { sensitivity: 'base' }); }]
  };
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  /* ============================== PDF (iPhone home-screen app) ============================== */
  // An iPhone or iPad "Home Screen" web app cannot open the print dialog, so window.print() does nothing there.
  // In that mode the button builds a real PDF file and hands it to the phone's share sheet instead
  // (Print, Save to Files, WhatsApp, Mail). Everywhere else the normal print dialog is used.
  function isIosHomeScreenApp() {
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    return !!(ios && standalone);
  }

  function downloadPdf(bytes, name) {
    var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    var a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }

  function sharePdf(doc) {
    var r;
    try { r = window.QuotePdf.build(doc, state.settings.business, { Q: Q, fmtDate: fmtDate }); }
    catch (e) { toast('Could not make the PDF. Open QuoteKit in Safari and use Share, then Print.'); return; }
    if (r.unsupported) {
      toast('This document has characters (' + r.unsupported.slice(0, 6) + ') that the PDF cannot show. Open QuoteKit in Safari to print it instead.');
      return;
    }
    var name = String(doc.number || 'document').replace(/[^A-Za-z0-9._-]/g, '_') + '.pdf';
    var file = null;
    try { file = new File([r.bytes], name, { type: 'application/pdf' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      // share() must be called straight from the tap, so the PDF is built first and nothing is awaited before it
      navigator.share({ files: [file], title: name }).catch(function (e) {
        if (e && e.name === 'AbortError') return; // the person closed the share sheet
        downloadPdf(r.bytes, name);
      });
      return;
    }
    downloadPdf(r.bytes, name);
  }

  /* ============================== EDITOR ============================== */
  function viewEditor(id, seq) {
    if (pendingDeletes[id]) { // came back to it (e.g. browser Back) before the delete was sent: keep it
      clearTimeout(pendingDeletes[id].timer); toast(pendingDeletes[id].number + ' was not deleted.'); delete pendingDeletes[id];
    }
    var sk = skeletonSoon(seq, 'editor');
    api('GET', '/api/documents/' + id).then(function (res) {
      clearTimeout(sk);
      if (seq !== routeSeq) return;
      app.textContent = '';
      if (res.status === 404) {
        app.appendChild(h('div', { class: 'card empty' }, h('h1', null, 'Document not found'), h('p', null, 'It may have been deleted.'), h('a', { class: 'btn primary', href: '#/' }, 'Back to documents')));
        return;
      }
      if (!res.ok) { viewProblem(errMsg(res), function () { route(); }); setHeader(true); return; }
      buildEditor(res.data);
    });
  }

  function buildEditor(doc) {
    var isInv = doc.type === 'invoice';
    function canonRaw(it) { return { qty: Q.milliToInput(it.qtyMilli), price: Q.minorToInput(it.unitMinor) }; }
    function blankItem() { return { id: uid(), desc: '', qtyMilli: 1000, unitMinor: 0 }; }
    var raw = {
      items: doc.items.map(canonRaw),
      discount: doc.discount.kind === 'percent' ? Q.bpsToInput(doc.discount.value) : doc.discount.kind === 'amount' ? Q.minorToInput(doc.discount.value) : '',
      tax: Q.bpsToInput(doc.taxBps)
    };
    var bad = {};
    var amtEls = [], problemsBox = h('div', { 'aria-live': 'polite' }), paperBox = h('div'), printBtn, convertBtn, titleBadge = h('span'), discountVal, discWrap;
    var totalEl = h('b');

    function anyBad() { return Object.keys(bad).some(function (k) { return bad[k]; }); }
    function mark(input, isBad) { if (input) { if (isBad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); } }

    function refresh() {
      doc.items.forEach(function (it, i) { if (amtEls[i]) amtEls[i].textContent = Q.formatMoney(Q.lineTotal(it), doc.currency); });
      paperBox.textContent = ''; paperBox.appendChild(renderPaper(doc));
      var errs = Q.validateDoc(doc);
      if (anyBad()) errs.unshift('Some numbers are not valid. Use digits only, like 1,250.50.');
      problemsBox.textContent = '';
      if (errs.length) problemsBox.appendChild(h('div', { class: 'problems' }, icon('alert'), h('div', null, h('b', null, 'Before you print or convert:'), h('ul', null, errs.map(function (e) { return h('li', null, e); })))));
      totalEl.textContent = Q.formatMoney(Q.computeTotals(doc).total, doc.currency);
      if (printBtn) printBtn.disabled = errs.length > 0;
      if (convertBtn) convertBtn.disabled = errs.length > 0;
      titleBadge.textContent = ''; titleBadge.appendChild(badge(Q.derivedStatus(doc, today())));
    }
    function persist() { saveDoc(doc); refresh(); }

    /* field setters: a value is only stored when it is valid, so a half-typed number never overwrites good data */
    function setItemNumber(i, key, value) {
      var it = doc.items[i], isQty = key === 'qty';
      raw.items[i][key] = value;
      var v = value.trim() === '' ? (isQty ? NaN : 0) : (isQty ? Q.parseQty(value) : Q.parseMoney(value));
      var qty = isQty ? v : it.qtyMilli, price = isQty ? it.unitMinor : v;
      var ok = !isNaN(v) && v >= 0 && qty * price <= Q.MAX_LINE_MINOR * 1000 && (isQty ? v <= 1e9 : v <= Q.MAX_LINE_MINOR);
      bad['i' + i + key] = !ok;
      if (ok) { if (isQty) it.qtyMilli = v; else it.unitMinor = v; }
      return ok;
    }
    function setDate(key, input) {
      var ok = Q.isISODate(input.value);
      bad[key] = !ok; mark(input, !ok);
      if (ok) doc[key] = input.value;
      persist();
    }

    /* ----- header ----- */
    var statusSel = select(Q.STATUSES[doc.type].map(function (s) { return [s, STATUS_LABEL[s]]; }), doc.status, function (e) { doc.status = e.target.value; persist(); }, { 'aria-label': 'Status' });
    var pdfMode = isIosHomeScreenApp(); // iPhone Home Screen app: no print dialog, so share a PDF file instead
    printBtn = ibtn('button', 'btn primary', 'print', pdfMode ? 'Save PDF' : 'Print / PDF', {
      title: pdfMode ? 'Share or save as PDF' : 'Print or save as PDF',
      onclick: function () { if (pdfMode) sharePdf(doc); else window.print(); }
    });

    // Convert and duplicate work on the saved copy, so finish saving first.
    function afterSaving(action) {
      return flush('doc:' + doc.id).then(function (ok) {
        if (!ok) { toast('Your latest changes are not saved yet, so this was not done. Check the message at the top and try again.'); return null; }
        return action();
      });
    }
    convertBtn = isInv ? null : ibtn('button', 'btn', 'convert', 'Convert to invoice', { title: 'Convert to invoice', onclick: function () {
      convertBtn.disabled = true;
      afterSaving(function () { return api('POST', '/api/documents/' + doc.id + '/convert'); }).then(function (res) {
        refresh();
        if (!res) return;
        if (res.ok) { location.hash = '#/doc/' + res.data.id; toast('Invoice ' + res.data.number + ' created from ' + doc.number + '.'); }
        else toast(errMsg(res));
      });
    } });
    var delBtn = ibtn('button', 'btn danger', 'trash', 'Delete', { title: 'Delete', onclick: function () {
      delBtn.disabled = true;
      // Save first, so "Undo" brings back the latest version. Then hide it and delete after a few seconds.
      flush('doc:' + doc.id).then(function () {
        dropEntry('doc:' + doc.id);
        scheduleDelete(doc.id, doc.number);
        location.hash = '#/';
      });
    } });
    /* share: a ready-to-send message (copy, email, WhatsApp). The PDF itself still comes from Print / PDF. */
    var shareMenu = h('div', { class: 'menu', role: 'menu', hidden: true });
    var shareBtn = ibtn('button', 'btn', 'share', 'Share', { title: 'Share', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: function () {
      if (shareMenu.hidden) openShare(); else closeShare(true);
    } });
    function outsideShare(e) { if (!shareWrap.contains(e.target)) closeShare(false); }
    function keyShare(e) { if (e.key === 'Escape') { e.preventDefault(); closeShare(true); } }
    function openShare() {
      shareMenu.hidden = false; shareBtn.setAttribute('aria-expanded', 'true');
      document.addEventListener('mousedown', outsideShare); document.addEventListener('keydown', keyShare);
      var first = shareMenu.querySelector('button'); if (first) first.focus();
    }
    function closeShare(refocus) {
      shareMenu.hidden = true; shareBtn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('mousedown', outsideShare); document.removeEventListener('keydown', keyShare);
      if (refocus) shareBtn.focus();
    }
    function shareText() {
      var b = state.settings.business, t = Q.computeTotals(doc), cur = doc.currency, kind = isInv ? 'invoice' : 'quotation', lines = [];
      lines.push(doc.client.name.trim() ? 'Hi ' + doc.client.name.trim() + ',' : 'Hello,', '');
      lines.push('Here is ' + kind + ' ' + doc.number + (b.name ? ' from ' + b.name : '') + '.', '');
      doc.items.forEach(function (it) {
        if (!it.desc.trim() && !it.unitMinor) return;
        lines.push('• ' + (it.desc.trim() || 'Item') + ': ' + Q.milliToInput(it.qtyMilli) + ' × ' + Q.formatMoney(it.unitMinor, cur) + ' = ' + Q.formatMoney(Q.lineTotal(it), cur));
      });
      if (t.discount > 0 || doc.taxBps > 0) lines.push('', 'Subtotal: ' + Q.formatMoney(t.subtotal, cur));
      if (t.discount > 0) lines.push('Discount: −' + Q.formatMoney(t.discount, cur));
      if (doc.taxBps > 0) lines.push('Tax (' + Q.bpsToInput(doc.taxBps) + '%): ' + Q.formatMoney(t.tax, cur));
      lines.push((t.discount > 0 || doc.taxBps > 0 ? '' : '\n') + 'Total: ' + Q.formatMoney(t.total, cur));
      lines.push((isInv ? 'Please pay by ' : 'Valid until ') + fmtDate(doc.dueDate) + '.');
      if (doc.notes.trim()) lines.push('', doc.notes.trim());
      lines.push('', 'Thank you' + (b.name ? ',\n' + b.name : '.'));
      return lines.join('\n');
    }
    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
      return new Promise(function (ok, fail) { // older browsers, or plain http
        var ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy') ? ok() : fail(); } catch (e) { fail(); } finally { ta.remove(); }
      });
    }
    function menuItem(ic, label, sub, run) {
      return h('button', { type: 'button', role: 'menuitem', onclick: function () { closeShare(false); run(); } },
        icon(ic), h('span', null, h('b', null, label), sub ? h('small', null, sub) : null));
    }
    shareMenu.appendChild(menuItem('copy', 'Copy message', 'Paste it anywhere', function () {
      copyText(shareText()).then(function () { toast('Message copied. Paste it into your email or chat.'); }, function () { toast('Copying is not allowed in this browser.'); });
    }));
    shareMenu.appendChild(menuItem('mail', 'Email', 'Opens your email app', function () {
      var subject = (isInv ? 'Invoice ' : 'Quotation ') + doc.number + (state.settings.business.name ? ' from ' + state.settings.business.name : '');
      location.href = 'mailto:' + encodeURIComponent(doc.client.email.trim()).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(shareText());
    }));
    shareMenu.appendChild(menuItem('chat', 'WhatsApp', 'Choose the chat in WhatsApp', function () {
      window.open('https://wa.me/?text=' + encodeURIComponent(shareText()), '_blank', 'noopener');
    }));
    shareMenu.appendChild(h('p', { class: 'menu-hint' }, 'To attach the PDF, use Print / PDF and save it first.'));
    var shareWrap = h('div', { class: 'share-wrap' }, shareBtn, shareMenu);

    var dupBtn = ibtn('button', 'btn', 'copy', 'Duplicate', { title: 'Duplicate', onclick: function () {
      dupBtn.disabled = true;
      afterSaving(function () { return api('POST', '/api/documents/' + doc.id + '/duplicate'); }).then(function (res) {
        dupBtn.disabled = false;
        if (!res) return;
        if (res.ok) { location.hash = '#/doc/' + res.data.id; toast('Copied as ' + res.data.number + '.'); }
        else toast(errMsg(res));
      });
    } });

    app.appendChild(h('div', { class: 'editor-head no-print' },
      h('div', { class: 'title' },
        h('a', { class: 'back-btn', href: '#/', 'aria-label': 'All documents', title: 'All documents' }, icon('back')),
        h('div', null,
          h('h1', null, TYPE_LABEL[doc.type] + ' ' + doc.number),
          h('div', { class: 'sub' }, doc.convertedFrom ? 'Created from ' + doc.convertedFrom + ' · ' : '', 'Currency: ' + doc.currency)),
        h('div', { class: 'meta' }, titleBadge, statusSel)),
      h('div', { class: 'actions' },
        h('div', { class: 'mob-total', 'aria-hidden': 'true' }, h('small', null, 'Total'), totalEl),
        printBtn, shareWrap, convertBtn, dupBtn, delBtn)));

    /* ----- form ----- */
    var form = h('div', { class: 'form' });

    var dueInput = h('input', { type: 'date', value: doc.dueDate, 'aria-label': isInv ? 'Due date' : 'Valid until', oninput: function (e) { setDate('dueDate', e.target); } });
    var issueInput = h('input', { type: 'date', value: doc.issueDate, 'aria-label': 'Issue date', oninput: function (e) { setDate('issueDate', e.target); } });
    form.appendChild(h('div', { class: 'card' }, h('h2', null, 'Dates'),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, h('span', null, 'Issue date'), issueInput),
        h('label', { class: 'field' }, h('span', null, isInv ? 'Due date' : 'Valid until'), dueInput))));

    var clientInputs = {};
    function textField(label, key, attrs, parent) {
      var input = h(attrs.area ? 'textarea' : 'input', Object.assign({ value: parent[key], maxlength: attrs.max, placeholder: attrs.ph || null, autocomplete: 'off',
        list: attrs.list || null,
        oninput: function (e) { parent[key] = e.target.value; if (attrs.after) attrs.after(e.target.value); persist(); } }, attrs.area ? { rows: 3 } : { type: attrs.type || 'text' }));
      if (parent === doc.client) clientInputs[key] = input;
      return h('label', { class: 'field' }, h('span', null, label), input);
    }

    /* client suggestions: names from earlier documents; picking one fills in email and address if they are empty */
    var clientList = h('datalist', { id: 'client-names' });
    function fillClientNames(list) {
      var seen = {};
      clientList.textContent = '';
      list.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; }).forEach(function (d) {
        var n = (d.clientName || '').trim(), k = n.toLowerCase();
        if (n && !seen[k] && d.id !== doc.id) { seen[k] = true; clientList.appendChild(h('option', { value: n })); }
      });
    }
    if (state.list.length) fillClientNames(state.list);
    else api('GET', '/api/documents', undefined, { quiet: true }).then(function (r) { if (r.ok) { state.list = r.data; fillClientNames(r.data); } });
    var lookupSeq = 0;
    function suggestClient(name) {
      var k = name.trim().toLowerCase(), my = ++lookupSeq;
      if (!k || doc.client.email || doc.client.address) return;
      var match = state.list.filter(function (d) { return d.id !== doc.id && (d.clientName || '').trim().toLowerCase() === k; })
        .sort(function (a, b) { return b.updatedAt - a.updatedAt; })[0];
      if (!match) return;
      api('GET', '/api/documents/' + match.id, undefined, { quiet: true }).then(function (r) {
        if (!r.ok || my !== lookupSeq || doc.client.email || doc.client.address) return; // the user typed on meanwhile
        var c = r.data.client, filled = [];
        if (c.email) { doc.client.email = c.email; clientInputs.email.value = c.email; filled.push('email'); }
        if (c.address) { doc.client.address = c.address; clientInputs.address.value = c.address; filled.push('address'); }
        if (filled.length) { persist(); toast('Filled in ' + filled.join(' and ') + ' from ' + match.number + '.'); }
      });
    }

    form.appendChild(h('div', { class: 'card' }, h('h2', null, 'Client'),
      textField('Name', 'name', { max: 200, ph: 'Client or company name', list: 'client-names', after: suggestClient }, doc.client), clientList,
      h('div', { class: 'grid2' }, textField('Email', 'email', { max: 200, type: 'email', ph: 'Optional' }, doc.client)),
      textField('Address', 'address', { max: 2000, area: true, ph: 'Optional' }, doc.client)));

    /* items */
    var itemsBox = h('div', { class: 'form', style: 'gap:8px' });
    function addItem() {
      if (doc.items.length >= Q.MAX_ITEMS) { toast('You can add up to ' + Q.MAX_ITEMS + ' items.'); return; }
      doc.items.push(blankItem()); raw.items.push(canonRaw(doc.items[doc.items.length - 1]));
      drawItems(); persist();
      var rows = itemsBox.querySelectorAll('.i-desc'); rows[rows.length - 1].focus();
    }
    var addBtn = ibtn('button', 'btn sm', 'plus', 'Add item', { onclick: addItem });

    // Rebuild the item list in a new order. order[n] = old index of the item that goes to position n (null = new copy of order's source).
    // Half-typed numbers and their error marks move with their item.
    function reorderItems(order) {
      var items = [], raws = [], marks = {};
      order.forEach(function (o, n) {
        if (typeof o === 'number') {
          items.push(doc.items[o]); raws.push(raw.items[o]);
          ['qty', 'price'].forEach(function (k) { if (bad['i' + o + k]) marks['i' + n + k] = true; });
        } else { items.push(o); raws.push(canonRaw(o)); } // a brand-new item object
      });
      Object.keys(bad).forEach(function (k) { if (/^i\d/.test(k)) delete bad[k]; });
      Object.keys(marks).forEach(function (k) { bad[k] = true; });
      doc.items = items; raw.items = raws;
      drawItems(); persist();
    }
    function focusTool(i, cls) {
      var row = itemsBox.querySelectorAll('.item-row')[i], b = row && row.querySelector(cls);
      if (b && !b.disabled) b.focus(); else if (row) row.querySelector('.i-desc').focus();
    }
    // Enter in a row's fields: go to the next row, or add one after the last.
    function enterKey(i) {
      return function (e) {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        if (i === doc.items.length - 1) addItem();
        else itemsBox.querySelectorAll('.i-desc')[i + 1].focus();
      };
    }

    function drawItems() {
      itemsBox.textContent = ''; amtEls = [];
      var last = doc.items.length - 1;
      doc.items.forEach(function (it, i) {
        var n = i + 1;
        var qty = h('input', { inputmode: 'decimal', 'aria-label': 'Item ' + n + ' quantity', value: raw.items[i].qty, autocomplete: 'off', onkeydown: enterKey(i),
          oninput: function (e) { mark(e.target, !setItemNumber(i, 'qty', e.target.value)); persist(); } });
        var price = h('input', { inputmode: 'decimal', 'aria-label': 'Item ' + n + ' unit price', value: raw.items[i].price, autocomplete: 'off', onkeydown: enterKey(i),
          oninput: function (e) { mark(e.target, !setItemNumber(i, 'price', e.target.value)); persist(); } });
        mark(qty, bad['i' + i + 'qty']); mark(price, bad['i' + i + 'price']);
        var out = h('output', { 'aria-label': 'Item ' + n + ' amount' }, Q.formatMoney(Q.lineTotal(it), doc.currency));
        amtEls.push(out);
        var order = doc.items.map(function (_, k) { return k; });
        function tool(cls, ic, label, disabled, run) {
          return h('button', { class: 'icon-btn plain ' + cls, type: 'button', 'aria-label': label + ' (item ' + n + ')', title: label, disabled: disabled, onclick: run }, icon(ic));
        }
        itemsBox.appendChild(h('div', { class: 'item-row' },
          h('input', { class: 'i-desc', maxlength: 300, placeholder: 'What are you charging for?', 'aria-label': 'Item ' + n + ' description', value: it.desc, autocomplete: 'off',
            onkeydown: enterKey(i), oninput: function (e) { it.desc = e.target.value; persist(); } }),
          h('div', { class: 'i-tools' },
            tool('t-up', 'up', 'Move up', i === 0, function () { var o = order.slice(); o[i - 1] = i; o[i] = i - 1; reorderItems(o); focusTool(i - 1, '.t-up'); }),
            tool('t-down', 'down', 'Move down', i === last, function () { var o = order.slice(); o[i + 1] = i; o[i] = i + 1; reorderItems(o); focusTool(i + 1, '.t-down'); }),
            tool('t-copy', 'copy', 'Duplicate line', false, function () {
              if (doc.items.length >= Q.MAX_ITEMS) { toast('You can add up to ' + Q.MAX_ITEMS + ' items.'); return; }
              var o = order.slice(); o.splice(i + 1, 0, { id: uid(), desc: it.desc, qtyMilli: it.qtyMilli, unitMinor: it.unitMinor });
              reorderItems(o); itemsBox.querySelectorAll('.i-desc')[i + 1].focus();
            })),
          h('label', { class: 'mini i-qty' }, h('span', null, 'Qty'), qty),
          h('label', { class: 'mini i-price' }, h('span', null, 'Unit price'), price),
          h('div', { class: 'mini amt' }, h('span', null, 'Amount'), out),
          h('button', { class: 'icon-btn i-remove', type: 'button', 'aria-label': 'Remove item ' + n, title: 'Remove item', onclick: function () {
            if (doc.items.length > 1) { var o = order.slice(); o.splice(i, 1); reorderItems(o); }
            else { doc.items[0] = blankItem(); raw.items = [canonRaw(doc.items[0])]; Object.keys(bad).forEach(function (k) { if (/^i\d/.test(k)) delete bad[k]; }); drawItems(); persist(); }
            var rows = itemsBox.querySelectorAll('.i-desc'); rows[Math.min(i, rows.length - 1)].focus();
          } }, icon('close'))));
      });
    }
    drawItems();
    form.appendChild(h('div', { class: 'card' }, h('h2', null, 'Items'), itemsBox, h('div', null, addBtn)));

    /* discount + tax */
    discountVal = h('input', { inputmode: 'decimal', value: raw.discount, 'aria-label': 'Discount value', autocomplete: 'off',
      oninput: function (e) {
        raw.discount = e.target.value;
        var kind = doc.discount.kind;
        var v = e.target.value.trim() === '' ? 0 : (kind === 'percent' ? Q.parsePercent(e.target.value) : Q.parseMoney(e.target.value));
        var ok = !isNaN(v) && v >= 0 && (kind === 'percent' ? v <= 10000 : v <= Q.MAX_ITEMS * Q.MAX_LINE_MINOR);
        bad.discount = !ok; mark(e.target, !ok);
        if (ok) doc.discount.value = v;
        persist();
      } });
    discWrap = h('div', { style: doc.discount.kind === 'none' ? 'display:none' : '' }, discountVal);
    var discSel = select([['none', 'No discount'], ['percent', 'Percent (%)'], ['amount', 'Fixed amount']], doc.discount.kind, function (e) {
      doc.discount = { kind: e.target.value, value: 0 }; raw.discount = ''; discountVal.value = ''; bad.discount = false; mark(discountVal, false);
      discWrap.style.display = e.target.value === 'none' ? 'none' : '';
      discountVal.placeholder = e.target.value === 'percent' ? 'e.g. 10' : 'e.g. 50.00';
      persist();
    }, { 'aria-label': 'Discount type' });
    discountVal.placeholder = doc.discount.kind === 'percent' ? 'e.g. 10' : 'e.g. 50.00';
    var taxInput = h('input', { inputmode: 'decimal', value: raw.tax, 'aria-label': 'Tax percent', autocomplete: 'off', oninput: function (e) {
      raw.tax = e.target.value;
      var v = e.target.value.trim() === '' ? 0 : Q.parsePercent(e.target.value);
      var ok = !isNaN(v) && v >= 0 && v <= 10000;
      bad.tax = !ok; mark(e.target, !ok);
      if (ok) doc.taxBps = v;
      persist();
    } });
    form.appendChild(h('div', { class: 'card' }, h('h2', null, 'Discount and tax'),
      h('div', { class: 'disc-row' }, discSel, discWrap),
      h('label', { class: 'field' }, h('span', null, 'Tax (%) — leave at 0 if you do not charge tax'), taxInput)));

    form.appendChild(h('div', { class: 'card' }, h('h2', null, 'Notes and terms'),
      h('label', { class: 'field' }, h('span', null, 'Shown at the bottom of the document'),
        h('textarea', { rows: 4, maxlength: 2000, placeholder: isInv ? 'Payment details, bank account, thank-you note…' : 'What is included, delivery time, how to accept…', value: doc.notes,
          oninput: function (e) { doc.notes = e.target.value; persist(); } }))));

    form.appendChild(problemsBox);

    app.appendChild(h('div', { class: 'editor-grid' }, form, h('div', { class: 'preview-wrap' }, h('h2', { class: 'no-print' }, 'Preview'), paperBox)));
    refresh();
  }

  /* the document that is shown in the preview and sent to the printer */
  function renderPaper(doc) {
    var b = state.settings.business, t = Q.computeTotals(doc), cur = doc.currency, isInv = doc.type === 'invoice';
    var disc = doc.discount;
    var rows = doc.items.map(function (it) {
      return h('tr', null, h('td', null, it.desc || h('span', { class: 'ph' }, '—')), h('td', { class: 'n' }, Q.milliToInput(it.qtyMilli)),
        h('td', { class: 'n' }, Q.formatMoney(it.unitMinor, cur)), h('td', { class: 'n' }, Q.formatMoney(Q.lineTotal(it), cur)));
    });
    var totals = [h('div', null, h('span', null, 'Subtotal'), h('span', null, Q.formatMoney(t.subtotal, cur)))];
    if (t.discount > 0) totals.push(h('div', null, h('span', null, 'Discount' + (disc.kind === 'percent' ? ' (' + Q.bpsToInput(disc.value) + '%)' : '')), h('span', null, '−' + Q.formatMoney(t.discount, cur))));
    if (doc.taxBps > 0) totals.push(h('div', null, h('span', null, 'Tax (' + Q.bpsToInput(doc.taxBps) + '%)'), h('span', null, Q.formatMoney(t.tax, cur))));
    totals.push(h('div', { class: 'grand' }, h('span', null, 'Total'), h('span', null, Q.formatMoney(t.total, cur))));

    return h('article', { class: 'paper', 'aria-label': TYPE_LABEL[doc.type] + ' preview' },
      h('div', { class: 'p-top' },
        h('div', null, h('div', { class: 'p-name' }, b.name || h('span', { class: 'ph' }, 'Your business name')),
          b.address ? h('div', { class: 'p-line' }, b.address) : null,
          (b.email || b.phone) ? h('div', { class: 'p-line' }, [b.email, b.phone].filter(Boolean).join(' · ')) : null),
        h('div', { class: 'p-title' }, h('div', { class: 'p-doc' }, isInv ? 'INVOICE' : 'QUOTATION'), h('div', { class: 'p-num' }, doc.number),
          isInv && doc.status === 'paid' ? h('div', { class: 'p-stamp' }, 'PAID') : null)),
      h('div', { class: 'p-cols' },
        h('div', { class: 'p-bill' }, h('div', { class: 'p-label' }, isInv ? 'Bill to' : 'Prepared for'),
          h('b', null, doc.client.name || h('span', { class: 'ph' }, 'Client name')),
          doc.client.address ? h('div', { class: 'p-line' }, doc.client.address) : null,
          doc.client.email ? h('div', { class: 'p-line' }, doc.client.email) : null),
        h('dl', { class: 'p-meta' }, h('dt', null, 'Issue date'), h('dd', null, fmtDate(doc.issueDate)),
          h('dt', null, isInv ? 'Due date' : 'Valid until'), h('dd', null, fmtDate(doc.dueDate)))),
      h('table', null, h('thead', null, h('tr', null, h('th', null, 'Description'), h('th', { class: 'n' }, 'Qty'), h('th', { class: 'n' }, 'Unit price'), h('th', { class: 'n' }, 'Amount'))), h('tbody', null, rows)),
      h('div', { class: 'p-totals' }, totals),
      doc.notes ? h('div', { class: 'p-notes' }, h('div', { class: 'p-label' }, 'Notes'), doc.notes) : null,
      h('div', { class: 'p-foot' }, 'Prepared with QuoteKit'));
  }

  /* ============================== SETTINGS ============================== */
  function viewSettings() {
    var s = state.settings;
    app.textContent = '';
    function biz(label, key, attrs) {
      return h('label', { class: 'field' }, h('span', null, label),
        h(attrs.area ? 'textarea' : 'input', Object.assign({ value: s.business[key], maxlength: attrs.max, placeholder: attrs.ph || null, autocomplete: 'off',
          oninput: function (e) { s.business[key] = e.target.value; saveSettings(); } }, attrs.area ? { rows: 3 } : { type: attrs.type || 'text' })));
    }
    function num(label, key, min, max, hint) {
      var input = h('input', { inputmode: 'numeric', value: String(s[key]), autocomplete: 'off', oninput: function (e) {
        var v = /^\d{1,3}$/.test(e.target.value.trim()) ? Number(e.target.value) : NaN;
        var ok = !isNaN(v) && v >= min && v <= max;
        if (ok) { s[key] = v; saveSettings(); }
        if (ok) e.target.removeAttribute('aria-invalid'); else e.target.setAttribute('aria-invalid', 'true');
      } });
      return h('label', { class: 'field' }, h('span', null, label), input, h('span', { class: 'hint' }, hint));
    }
    var taxInput = h('input', { inputmode: 'decimal', value: Q.bpsToInput(s.taxBps), autocomplete: 'off', oninput: function (e) {
      var v = e.target.value.trim() === '' ? 0 : Q.parsePercent(e.target.value);
      var ok = !isNaN(v) && v >= 0 && v <= 10000;
      if (ok) { s.taxBps = v; saveSettings(); e.target.removeAttribute('aria-invalid'); } else e.target.setAttribute('aria-invalid', 'true');
    } });
    var curSel = select(Q.CURRENCIES.map(function (c) { return [c, c]; }), s.currency, function (e) { s.currency = e.target.value; saveSettings(); });

    var importSlot = h('div');
    var fileInput = h('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Choose a backup file', onchange: function (e) {
      var f = e.target.files[0]; if (!f) return;
      importSlot.textContent = '';
      if (f.size > 5 * 1024 * 1024) { toast('That file is too large to be a QuoteKit backup.'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var parsed;
        try { parsed = JSON.parse(String(rd.result)); } catch (err) { toast('That file is not valid JSON.'); return; }
        var r = Q.sanitizeBackup(parsed); // a quick look so the user sees what is in the file; it is checked again when added
        if (!r.ok) { toast(r.error); return; }
        var n = r.data.docs.length;
        importSlot.appendChild(h('div', { class: 'import-box' },
          h('div', null, 'This backup has ' + n + ' document' + (n === 1 ? '' : 's') + (r.dropped ? ' (' + r.dropped + ' unusable ' + (r.dropped === 1 ? 'entry was' : 'entries were') + ' skipped)' : '') +
            '. They will be added to the documents already here; nothing is removed. If a number is already used, the imported document gets a new one. Your business details are only taken from the file when you have no documents yet.'),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn primary', type: 'button', onclick: function (ev) {
              ev.currentTarget.disabled = true;
              flushAll().then(function () { return api('POST', '/api/import', parsed); }).then(function (res) {
                if (!res.ok) { ev.target.disabled = false; toast(errMsg(res)); return; }
                var d = res.data;
                toast('Imported ' + d.imported + ' document' + (d.imported === 1 ? '' : 's') + (d.renumbered ? ', ' + d.renumbered + ' renumbered' : '') + (d.dropped ? ', ' + d.dropped + ' skipped' : '') + '.');
                return api('GET', '/api/me').then(function (me) { if (me.ok) { state.settings = me.data.settings; viewSettings(); } });
              });
            } }, 'Add to my documents'),
            h('button', { class: 'btn', type: 'button', onclick: function () { importSlot.textContent = ''; fileInput.value = ''; } }, 'Cancel'))));
      };
      rd.readAsText(f);
    } });

    var wipeBtn, wipeTimer;
    wipeBtn = h('button', { class: 'btn danger', type: 'button', onclick: function () {
      if (!wipeBtn.classList.contains('sure')) { // first click only asks; a second click within a few seconds erases
        wipeBtn.classList.add('sure'); wipeBtn.textContent = 'Click again to erase everything';
        wipeTimer = setTimeout(function () { wipeBtn.classList.remove('sure'); wipeBtn.textContent = 'Delete all data'; }, 3500);
        return;
      }
      clearTimeout(wipeTimer);
      Object.keys(entries).forEach(dropEntry); // nothing waiting to be saved may bring a document back
      Object.keys(pendingDeletes).forEach(function (id) { clearTimeout(pendingDeletes[id].timer); delete pendingDeletes[id]; });
      api('DELETE', '/api/all').then(function (res) {
        if (!res.ok) { toast(errMsg(res)); return; }
        state.settings = res.data; state.list = []; state.sums = {};
        toast('All data deleted.'); viewSettings();
      });
    } }, 'Delete all data');

    app.appendChild(h('div', { class: 'page-head' }, h('h1', null, 'Settings')));
    app.appendChild(h('div', { class: 'settings' },
      h('div', { class: 'card' }, h('h2', null, 'Your business'),
        h('p', { class: 'hint' }, 'Shown at the top of every quotation and invoice.'),
        biz('Business name', 'name', { max: 200, ph: 'e.g. Aiman Web Studio' }),
        biz('Address', 'address', { max: 2000, area: true }),
        h('div', { class: 'grid2' }, biz('Email', 'email', { max: 200, type: 'email' }), biz('Phone', 'phone', { max: 60 }))),
      h('div', { class: 'card' }, h('h2', null, 'Defaults for new documents'),
        h('div', { class: 'grid2' }, h('label', { class: 'field' }, h('span', null, 'Currency'), curSel),
          h('label', { class: 'field' }, h('span', null, 'Tax (%)'), taxInput, h('span', { class: 'hint' }, 'Leave at 0 if you do not charge tax.'))),
        h('div', { class: 'grid2' }, num('Invoice due after (days)', 'termsDays', 0, 365, 'Used to set the due date.'), num('Quotation valid for (days)', 'validDays', 0, 365, 'Used to set the valid-until date.')),
        h('label', { class: 'field' }, h('span', null, 'Default quotation notes'), h('textarea', { rows: 3, maxlength: 2000, value: s.quoteNotes, oninput: function (e) { s.quoteNotes = e.target.value; saveSettings(); } })),
        h('label', { class: 'field' }, h('span', null, 'Default invoice notes'), h('textarea', { rows: 3, maxlength: 2000, placeholder: 'e.g. bank details and payment instructions', value: s.invoiceNotes, oninput: function (e) { s.invoiceNotes = e.target.value; saveSettings(); } }))),
      h('div', { class: 'card' }, h('h2', null, 'Backup'),
        h('p', { class: 'hint' }, 'Your documents live only in this browser. There is no account and no server. Download a backup now and then, and use it to move to another device (or to bring your documents into QuoteKit Cloud).'),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn primary', type: 'button', onclick: exportBackup }, 'Download backup (.json)')),
        h('label', { class: 'field' }, h('span', null, 'Add documents from a backup file'), fileInput),
        importSlot),
      h('div', { class: 'card' }, h('h2', null, 'Danger zone'),
        h('p', { class: 'hint' }, 'Erases every document and setting stored in this browser. Download a backup first if you may need them again.'),
        h('div', { class: 'btn-row' }, wipeBtn))));
  }

  function exportBackup() {
    flushAll().then(function () { return api('GET', '/api/export'); }).then(function (res) {
      if (!res.ok) { toast(errMsg(res)); return; }
      try {
        var json = JSON.stringify(res.data, null, 2);
        var url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        var a = h('a', { href: url, download: 'quotekit-backup-' + today() + '.json' });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        toast('Backup downloaded.');
      } catch (e) { toast('Downloads are not available in this browser.'); }
    });
  }

  boot();
})();
