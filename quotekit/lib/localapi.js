/* QuoteKit (browser version): a tiny "server" that lives inside the page.

   The interface was written for QuoteKit Cloud, where it talks to a real server. This file answers the same requests
   (GET /api/documents, PUT /api/documents/:id, POST /api/documents/:id/convert, ...) from the browser's own storage,
   so the free demo gets every screen and convenience of the cloud version without an account or a database.
   Same rules as the server: numbers come from counters that only move forward, every field is checked on the way in,
   an imported backup is never trusted. Nothing here touches the page, so it can be tested in Node.

   Storage format and key are unchanged from the earlier demo, so documents made before keep working. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.QuoteLocal = factory(root.QuoteCalc, root);
})(typeof self !== 'undefined' ? self : this, function (Q, root) {
  'use strict';

  var KEY = 'quotekit-v1';
  var MAX_DOCS = 20000, MAX_TEXT = 2000, MAX_NAME = 200, MAX_DESC = 300;
  var ALL_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'paid'];
  var STORAGE_FAILED = 'Could not save: browser storage is blocked or full. Download a backup so you do not lose your work.';

  function memoryStorage() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function pad(n) { return ('0' + n).slice(-2); }
  function str(v) { return typeof v === 'string' ? v : ''; }
  function ok(data, status) { return { status: status || 200, ok: true, data: data }; }
  function fail(status, errors) { return { status: status, ok: false, data: { errors: Array.isArray(errors) ? errors : [errors] } }; }
  function notFound() { return fail(404, 'Not found.'); }
  function parseQuery(s) {
    var out = {};
    String(s || '').split('&').forEach(function (p) {
      if (!p) return;
      var i = p.indexOf('=');
      var k = decodeURIComponent(i < 0 ? p : p.slice(0, i)), v = i < 0 ? '' : decodeURIComponent(p.slice(i + 1).replace(/\+/g, ' '));
      out[k] = v;
    });
    return out;
  }

  /* options: storage (localStorage-like), now (function returning milliseconds) */
  function create(options) {
    var opts = options || {};
    var storage = opts.storage || memoryStorage();
    var clock = opts.now || function () { return Date.now(); };
    var idSeq = 0;
    var cache = { raw: null, state: null };
    var degraded = false, mem = null; // after a storage failure the session carries on from memory

    function today() {
      var d = new Date(clock());
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    function uid() { idSeq += 1; return clock().toString(36) + Math.random().toString(36).slice(2, 8) + idSeq.toString(36); }
    function emptyState() { return { settings: Q.defaultSettings(), docs: [] }; }

    /* ---------- storage ---------- */
    function load() {
      if (degraded) return mem;
      var raw;
      try { raw = storage.getItem(KEY); } catch (e) { degraded = true; mem = mem || emptyState(); return mem; }
      if (raw === cache.raw && cache.state) return cache.state; // unchanged since last time
      var st = emptyState();
      if (raw) {
        try { var r = Q.sanitizeBackup(JSON.parse(raw)); if (r.ok) st = r.data; } catch (e) { /* unreadable: start empty */ }
      }
      cache = { raw: raw, state: st };
      return st;
    }
    // Returns true when the data reached storage.
    function persist(st) {
      if (!degraded) {
        var json = JSON.stringify({ app: 'quotekit', version: 1, settings: st.settings, docs: st.docs });
        try { storage.setItem(KEY, json); cache = { raw: json, state: st }; return true; } catch (e) { degraded = true; }
      }
      mem = st;
      return false;
    }
    function saved(st, response) { return persist(st) ? response : fail(507, STORAGE_FAILED); }

    /* ---------- shapes the interface expects ---------- */
    function docDto(d, todayISO) {
      var t = Q.computeTotals(d), out = clone(d);
      out.derivedStatus = Q.derivedStatus(d, todayISO);
      out.totals = { subtotal: t.subtotal, discount: t.discount, taxable: t.taxable, tax: t.tax, total: t.total };
      return out;
    }
    function summaryDto(d, todayISO) {
      return {
        id: d.id, type: d.type, number: d.number, status: d.status, derivedStatus: Q.derivedStatus(d, todayISO), currency: d.currency,
        issueDate: d.issueDate, dueDate: d.dueDate, clientName: d.client.name, total: Q.computeTotals(d).total, updatedAt: d.updatedAt
      };
    }
    function find(st, id) { for (var i = 0; i < st.docs.length; i++) if (st.docs[i].id === id) return st.docs[i]; return null; }

    /* ---------- checking what comes in (same rules as the server) ---------- */
    function fromInput(input, defaultCurrency, fixedType) {
      var errors = [], inp = input && typeof input === 'object' ? input : {};
      var typeText = typeof inp.type === 'string' ? inp.type.trim().toLowerCase() : null, type;
      if (fixedType) {
        if (typeText !== null && typeText !== fixedType) errors.push("A document's type cannot be changed.");
        type = fixedType;
      } else if (typeText === 'quote' || typeText === 'invoice') type = typeText;
      else { errors.push('Choose quotation or invoice.'); type = 'quote'; }

      var status = 'draft';
      if (inp.status != null) {
        status = String(inp.status).trim().toLowerCase();
        if (ALL_STATUSES.indexOf(status) < 0) { errors.push('Unknown status.'); status = 'draft'; }
        else if (Q.STATUSES[type].indexOf(status) < 0) errors.push('That status is not allowed for this document.');
      }
      var cur = typeof inp.currency === 'string' ? inp.currency.trim().toUpperCase() : defaultCurrency;
      if (Q.CURRENCIES.indexOf(cur) < 0) errors.push('Choose a supported currency.');
      if (!Q.isISODate(inp.issueDate)) errors.push('Choose an issue date.');
      if (!Q.isISODate(inp.dueDate)) errors.push(type === 'invoice' ? 'Choose a due date.' : 'Choose a valid-until date.');

      var dk = inp.discount && inp.discount.kind != null ? String(inp.discount.kind).trim().toLowerCase() : 'none';
      if (dk === '') dk = 'none';
      if (['none', 'percent', 'amount'].indexOf(dk) < 0) { errors.push('Unknown discount type.'); dk = 'none'; }
      var dv = dk === 'none' ? 0 : (inp.discount && inp.discount.value != null ? inp.discount.value : 0);
      if (!Number.isSafeInteger(dv)) { errors.push('Enter a valid discount.'); dv = 0; }
      else if (dv < 0) errors.push('Discount cannot be negative.');
      else if (dk === 'percent' && dv > 10000) errors.push('Discount must be between 0% and 100%.');
      else if (dk === 'amount' && dv > Q.MAX_ITEMS * Q.MAX_LINE_MINOR) errors.push('Discount is too large.');

      var tax = inp.taxBps == null ? 0 : inp.taxBps;
      if (!Number.isSafeInteger(tax) || tax < 0 || tax > 10000) { errors.push('Tax must be between 0% and 100%.'); tax = 0; }

      var cl = inp.client && typeof inp.client === 'object' ? inp.client : {};
      var client = { name: str(cl.name), email: str(cl.email), address: str(cl.address) };
      if (client.name.length > MAX_NAME) errors.push('Client name is too long.');
      if (client.email.length > MAX_NAME) errors.push('Client email is too long.');
      if (client.address.length > MAX_TEXT) errors.push('Client address is too long.');
      var notes = str(inp.notes);
      if (notes.length > MAX_TEXT) errors.push('Notes are too long.');

      var rawItems = Array.isArray(inp.items) ? inp.items : [], items = [];
      if (rawItems.length > Q.MAX_ITEMS) errors.push('Use at most ' + Q.MAX_ITEMS + ' items.');
      else rawItems.forEach(function (it, i) {
        var label = 'Item ' + (i + 1);
        if (!it || !Number.isSafeInteger(it.qtyMilli) || !Number.isSafeInteger(it.unitMinor)) { errors.push(label + ' has an invalid quantity or price.'); return; }
        if (it.qtyMilli < 0) errors.push(label + ' quantity cannot be negative.');
        if (it.unitMinor < 0) errors.push(label + ' price cannot be negative.');
        if (it.qtyMilli * it.unitMinor > Q.MAX_LINE_MINOR * 1000) errors.push(label + ' total is too large.');
        if (str(it.desc).length > MAX_DESC) errors.push(label + ' description is too long.');
        items.push({ id: uid(), desc: str(it.desc), qtyMilli: it.qtyMilli, unitMinor: it.unitMinor });
      });
      if (errors.length) return { errors: errors };
      return { errors: [], doc: {
        type: type, status: status, currency: cur, issueDate: inp.issueDate, dueDate: inp.dueDate, client: client, items: items,
        discount: { kind: dk, value: dk === 'none' ? 0 : dv }, taxBps: tax, notes: notes
      } };
    }

    function checkSettings(input) {
      var errors = [], inp = input && typeof input === 'object' ? input : {}, b = inp.business && typeof inp.business === 'object' ? inp.business : {};
      if (str(b.name).length > MAX_NAME) errors.push('Business name is too long.');
      if (str(b.address).length > MAX_TEXT) errors.push('Address is too long.');
      if (str(b.email).length > MAX_NAME) errors.push('Email is too long.');
      if (str(b.phone).length > 60) errors.push('Phone is too long.');
      var cur = typeof inp.currency === 'string' ? inp.currency.trim().toUpperCase() : '';
      if (Q.CURRENCIES.indexOf(cur) < 0) errors.push('Choose a supported currency.');
      if (!Number.isSafeInteger(inp.taxBps) || inp.taxBps < 0 || inp.taxBps > 10000) errors.push('Tax must be between 0% and 100%.');
      if (!Number.isSafeInteger(inp.termsDays) || inp.termsDays < 0 || inp.termsDays > 365) errors.push('Payment terms must be between 0 and 365 days.');
      if (!Number.isSafeInteger(inp.validDays) || inp.validDays < 0 || inp.validDays > 365) errors.push('Quote validity must be between 0 and 365 days.');
      if (str(inp.quoteNotes).length > MAX_TEXT || str(inp.invoiceNotes).length > MAX_TEXT) errors.push('Notes are too long.');
      return { errors: errors, currency: cur, business: { name: str(b.name), address: str(b.address), email: str(b.email), phone: str(b.phone) } };
    }

    function takeNumber(st, doc) {
      var n = Q.nextNumber(doc.type, st.settings.counters);
      st.settings.counters = n.counters;
      doc.number = n.number;
    }

    /* ---------- the requests ---------- */
    function core(method, url, body) {
      var parts = String(url).split('?'), path = parts[0], query = parseQuery(parts[1]), m, st = load(), t = today();

      if (path === '/api/me' && method === 'GET') return ok({ user: { email: '', role: 'owner' }, settings: clone(st.settings) });

      if (path === '/api/settings' && method === 'PUT') {
        var chk = checkSettings(body);
        if (chk.errors.length) return fail(400, chk.errors);
        var s = st.settings;
        s.business = chk.business; s.currency = chk.currency; s.taxBps = body.taxBps; s.termsDays = body.termsDays; s.validDays = body.validDays;
        s.quoteNotes = str(body.quoteNotes); s.invoiceNotes = str(body.invoiceNotes); // counters are not editable
        return saved(st, ok(clone(s)));
      }

      if (path === '/api/summary' && method === 'GET') return ok(Q.summarize(st.docs, t));

      if (path === '/api/documents' && method === 'GET') {
        var rows = st.docs.slice().sort(function (a, b) { return b.updatedAt - a.updatedAt; }).map(function (d) { return summaryDto(d, t); });
        if (query.type) rows = rows.filter(function (r) { return r.type === query.type.trim().toLowerCase(); });
        if (query.status) rows = rows.filter(function (r) { return r.derivedStatus === query.status.trim().toLowerCase(); });
        if (query.q && query.q.trim()) {
          var needle = query.q.trim().toLowerCase();
          rows = rows.filter(function (r) { return r.number.toLowerCase().indexOf(needle) >= 0 || r.clientName.toLowerCase().indexOf(needle) >= 0; });
        }
        return ok(rows);
      }

      if (path === '/api/documents' && method === 'POST') {
        var made = fromInput(body, st.settings.currency, null);
        if (made.errors.length) return fail(400, made.errors);
        if (st.docs.length >= MAX_DOCS) return fail(400, 'You can keep at most ' + MAX_DOCS + ' documents.');
        var doc = made.doc, now = clock();
        doc.id = uid(); doc.convertedFrom = ''; doc.createdAt = now; doc.updatedAt = now;
        takeNumber(st, doc);
        st.docs.push(doc);
        return saved(st, ok(docDto(doc, t), 201));
      }

      if ((m = path.match(/^\/api\/documents\/([\w-]+)$/))) {
        var cur = find(st, m[1]);
        if (!cur) return notFound();
        if (method === 'GET') return ok(docDto(cur, t));
        if (method === 'PUT') {
          var edited = fromInput(body, cur.currency, cur.type);
          if (edited.errors.length) return fail(400, edited.errors);
          var e = edited.doc;
          cur.status = e.status; cur.currency = e.currency; cur.issueDate = e.issueDate; cur.dueDate = e.dueDate; cur.client = e.client;
          cur.items = e.items; cur.discount = e.discount; cur.taxBps = e.taxBps; cur.notes = e.notes; cur.updatedAt = clock();
          return saved(st, ok(docDto(cur, t)));
        }
        if (method === 'DELETE') {
          st.docs.splice(st.docs.indexOf(cur), 1);
          return saved(st, { status: 204, ok: true, data: null });
        }
      }

      if ((m = path.match(/^\/api\/documents\/([\w-]+)\/duplicate$/)) && method === 'POST') {
        var src = find(st, m[1]);
        if (!src) return notFound();
        if (st.docs.length >= MAX_DOCS) return fail(400, 'You can keep at most ' + MAX_DOCS + ' documents.');
        var copy = clone(src), at = clock();
        copy.id = uid(); copy.status = 'draft'; copy.convertedFrom = '';
        copy.issueDate = t; copy.dueDate = Q.addDays(t, src.type === 'quote' ? st.settings.validDays : st.settings.termsDays);
        copy.items.forEach(function (it) { it.id = uid(); });
        copy.createdAt = at; copy.updatedAt = at;
        takeNumber(st, copy);
        st.docs.push(copy);
        return saved(st, ok(docDto(copy, t), 201));
      }

      if ((m = path.match(/^\/api\/documents\/([\w-]+)\/convert$/)) && method === 'POST') {
        var quote = find(st, m[1]);
        if (!quote) return notFound();
        if (quote.type !== 'quote') return fail(400, 'Only a quotation can be converted to an invoice.');
        var problems = Q.validateDoc(quote);
        if (problems.length) return fail(400, problems);
        if (st.docs.length >= MAX_DOCS) return fail(400, 'You can keep at most ' + MAX_DOCS + ' documents.');
        var r = Q.quoteToInvoice(quote, st.settings.counters, { id: uid(), today: t, termsDays: st.settings.termsDays, now: clock(), notes: st.settings.invoiceNotes || undefined });
        st.settings.counters = r.counters;
        if (quote.status !== 'accepted') { quote.status = 'accepted'; quote.updatedAt = clock(); }
        st.docs.push(r.invoice);
        return saved(st, ok(docDto(r.invoice, t), 201));
      }

      if (path === '/api/export' && method === 'GET') {
        return ok({ app: 'quotekit', version: 1, exportedAt: new Date(clock()).toISOString(), settings: clone(st.settings), docs: clone(st.docs) });
      }

      if (path === '/api/import' && method === 'POST') {
        var res = Q.sanitizeBackup(body);
        if (!res.ok) return fail(400, res.error);
        if (st.docs.length + res.data.docs.length > MAX_DOCS) return fail(400, 'You can keep at most ' + MAX_DOCS + ' documents.');
        var fs = res.data.settings;
        if (st.docs.length === 0) { // business details come from the file only while nothing has been made yet
          var cs = st.settings;
          cs.business = { name: fs.business.name || cs.business.name, address: fs.business.address, email: fs.business.email || cs.business.email, phone: fs.business.phone };
          cs.currency = fs.currency; cs.taxBps = fs.taxBps; cs.termsDays = fs.termsDays; cs.validDays = fs.validDays;
          cs.quoteNotes = fs.quoteNotes; cs.invoiceNotes = fs.invoiceNotes;
        }
        // counters only move forward, so a number is never reused
        st.settings.counters = {
          quote: Math.max(st.settings.counters.quote, fs.counters.quote), invoice: Math.max(st.settings.counters.invoice, fs.counters.invoice)
        };
        var taken = {}, renumbered = 0;
        st.docs.forEach(function (d) { taken[d.type + '|' + d.number] = true; });
        res.data.docs.forEach(function (d) {
          d.id = uid(); // always a fresh id, so importing the same file twice never clashes
          if (taken[d.type + '|' + d.number]) {
            do { takeNumber(st, d); } while (taken[d.type + '|' + d.number]);
            renumbered += 1;
          }
          taken[d.type + '|' + d.number] = true;
          st.docs.push(d);
        });
        return saved(st, ok({ imported: res.data.docs.length, dropped: res.dropped, renumbered: renumbered }));
      }

      if (path === '/api/all' && method === 'DELETE') {
        var fresh = emptyState();
        cache = { raw: null, state: null };
        return saved(fresh, ok(clone(fresh.settings)));
      }

      return fail(404, 'Not found.');
    }

    // Same shape as the cloud interface: always a promise of { status, ok, data }. The work itself happens straight away,
    // so a change made just before the page closes is still stored.
    function handleSync(method, url, body) {
      try { return core(method, url, body); }
      catch (e) { return fail(500, 'Something went wrong. Please try again.'); }
    }
    function handle(method, url, body) { return Promise.resolve(handleSync(method, url, body)); }

    return { handle: handle, handleSync: handleSync, KEY: KEY };
  }

  var api = { create: create, memoryStorage: memoryStorage, KEY: KEY };
  if (root && typeof root.document !== 'undefined') {
    var store = null;
    try { store = root.localStorage; store.getItem(KEY); } catch (e) { store = null; } // blocked storage: the demo still works for this visit
    var local = create({ storage: store || memoryStorage() });
    api.handle = local.handle; api.handleSync = local.handleSync;
  }
  return api;
});
