// Run with:  node --test
// Checks the in-browser data layer (lib/localapi.js) that stands in for the QuoteKit Cloud server. No browser needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../lib/localapi.js');

const NOW = new Date(2026, 11, 3, 12, 0, 0).getTime(); // 3 Dec 2026
const TODAY = '2026-12-03';

function setup(storage) {
  const store = storage || L.memoryStorage();
  const api = L.create({ storage: store, now: () => NOW });
  return { api, store, call: (m, u, b) => api.handleSync(m, u, b) };
}
const input = (extra = {}) => Object.assign({
  type: 'invoice', status: 'draft', currency: 'MYR', issueDate: TODAY, dueDate: '2026-12-17',
  client: { name: 'Café Contoh', email: '', address: '' },
  items: [{ desc: 'Website', qtyMilli: 1000, unitMinor: 280000 }],
  discount: { kind: 'none', value: 0 }, taxBps: 0, notes: ''
}, extra);
const make = (call, extra) => call('POST', '/api/documents', input(extra)).data;

test('numbers start at 0001 per type and never go backwards, even after a delete', () => {
  const { call } = setup();
  const q1 = make(call, { type: 'quote', dueDate: '2027-01-02' }), i1 = make(call), i2 = make(call);
  assert.deepEqual([q1.number, i1.number, i2.number], ['QUO-0001', 'INV-0001', 'INV-0002']);
  assert.equal(call('DELETE', '/api/documents/' + i2.id).status, 204);
  assert.equal(make(call).number, 'INV-0003');
});

test('a new document comes back with totals and a derived status', () => {
  const { call } = setup();
  const d = make(call, { taxBps: 600, discount: { kind: 'percent', value: 1000 } });
  assert.equal(d.totals.subtotal, 280000);
  assert.equal(d.totals.discount, 28000);
  assert.equal(d.totals.tax, 15120);
  assert.equal(d.totals.total, 267120);
  assert.equal(d.derivedStatus, 'draft');
});

test('a sent invoice past its due date is overdue', () => {
  const { call } = setup();
  const d = make(call, { status: 'sent', issueDate: '2026-11-01', dueDate: '2026-11-15' });
  assert.equal(d.derivedStatus, 'overdue');
  const list = call('GET', '/api/documents').data;
  assert.equal(list[0].derivedStatus, 'overdue');
  assert.equal(list[0].clientName, 'Café Contoh');
  assert.equal(call('GET', '/api/summary').data.MYR.overdueCount, 1);
});

test('updates replace the document, keep its number and type, and move it to the top of the list', () => {
  const { call } = setup();
  const a = make(call), b = make(call);
  const r = call('PUT', '/api/documents/' + a.id, input({ type: 'invoice', status: 'sent', items: [{ desc: 'Logo', qtyMilli: 2000, unitMinor: 5000 }] }));
  assert.equal(r.status, 200);
  assert.equal(r.data.number, a.number);
  assert.equal(r.data.items.length, 1);
  assert.equal(r.data.totals.total, 10000);
  assert.equal(call('GET', '/api/documents').data[0].id, a.id);
  assert.notEqual(b.id, a.id);
});

test('bad input is refused with a clear message and changes nothing', () => {
  const { call } = setup();
  const d = make(call);
  const bad = (extra, text) => {
    const r = call('PUT', '/api/documents/' + d.id, input(extra));
    assert.equal(r.status, 400, text);
    assert.match(r.data.errors.join(' '), new RegExp(text));
  };
  bad({ issueDate: '2026-02-31' }, 'issue date');
  bad({ status: 'accepted' }, 'not allowed');
  bad({ status: 'nonsense' }, 'Unknown status');
  bad({ type: 'quote' }, 'cannot be changed');
  bad({ taxBps: 10001 }, 'Tax');
  bad({ discount: { kind: 'percent', value: 10001 } }, 'Discount');
  bad({ discount: { kind: 'weird', value: 1 } }, 'Unknown discount');
  bad({ currency: 'XYZ' }, 'currency');
  bad({ items: [{ desc: 'x', qtyMilli: 1000, unitMinor: -1 }] }, 'price cannot be negative');
  bad({ items: [{ desc: 'x', qtyMilli: 1.5, unitMinor: 100 }] }, 'invalid quantity');
  bad({ items: [{ desc: 'x', qtyMilli: 1e12, unitMinor: 1e12 }] }, 'invalid quantity|too large');
  bad({ items: Array.from({ length: 101 }, () => ({ desc: 'x', qtyMilli: 1000, unitMinor: 1 })) }, 'at most 100');
  bad({ notes: 'n'.repeat(2001) }, 'Notes are too long');
  assert.equal(call('GET', '/api/documents/' + d.id).data.items[0].desc, 'Website');
});

test('creating needs a valid type', () => {
  const { call } = setup();
  assert.equal(call('POST', '/api/documents', input({ type: 'receipt' })).status, 400);
  assert.equal(call('GET', '/api/documents').data.length, 0);
});

test('a quote is converted to an invoice once it is complete, and becomes accepted', () => {
  const { call } = setup();
  const incomplete = make(call, { type: 'quote', client: { name: '', email: '', address: '' }, dueDate: '2027-01-02' });
  const refused = call('POST', `/api/documents/${incomplete.id}/convert`);
  assert.equal(refused.status, 400);
  assert.match(refused.data.errors.join(' '), /client name/);

  const quote = make(call, { type: 'quote', status: 'sent', dueDate: '2027-01-02', discount: { kind: 'amount', value: 10000 } });
  const r = call('POST', `/api/documents/${quote.id}/convert`);
  assert.equal(r.status, 201);
  assert.equal(r.data.type, 'invoice');
  assert.match(r.data.number, /^INV-0001$/);
  assert.equal(r.data.convertedFrom, quote.number);
  assert.equal(r.data.status, 'draft');
  assert.equal(r.data.totals.total, quote.totals.total);
  assert.equal(call('GET', '/api/documents/' + quote.id).data.status, 'accepted');
  assert.equal(call('POST', `/api/documents/${r.data.id}/convert`).status, 400, 'an invoice cannot be converted');
});

test('duplicate makes a fresh draft with a new number and today’s dates', () => {
  const { call } = setup();
  const d = make(call, { status: 'paid', issueDate: '2026-01-01', dueDate: '2026-01-15' });
  const r = call('POST', `/api/documents/${d.id}/duplicate`);
  assert.equal(r.status, 201);
  assert.equal(r.data.status, 'draft');
  assert.equal(r.data.number, 'INV-0002');
  assert.equal(r.data.issueDate, TODAY);
  assert.equal(r.data.dueDate, '2026-12-17'); // default 14 days
  assert.equal(r.data.items[0].desc, 'Website');
  assert.notEqual(r.data.items[0].id, d.items[0].id);
  assert.equal(call('POST', '/api/documents/missing/duplicate').status, 404);
});

test('unknown ids are 404 and deleting twice is 404', () => {
  const { call } = setup();
  const d = make(call);
  assert.equal(call('GET', '/api/documents/nope').status, 404);
  assert.equal(call('DELETE', '/api/documents/' + d.id).status, 204);
  assert.equal(call('DELETE', '/api/documents/' + d.id).status, 404);
  assert.equal(call('GET', '/api/nothing-here').status, 404);
});

test('settings are checked, and the counters cannot be edited from outside', () => {
  const { call } = setup();
  make(call);
  const ok = call('PUT', '/api/settings', {
    business: { name: 'Aiman Web Studio', address: '', email: '', phone: '' }, currency: 'sgd', taxBps: 600, termsDays: 30, validDays: 14,
    quoteNotes: 'q', invoiceNotes: 'i', counters: { quote: 99, invoice: 99 }
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.currency, 'SGD');
  assert.deepEqual(ok.data.counters, { quote: 0, invoice: 1 });
  assert.equal(call('PUT', '/api/settings', { business: {}, currency: 'MYR', taxBps: 0, termsDays: 400, validDays: 30 }).status, 400);
  assert.equal(call('GET', '/api/me').data.settings.business.name, 'Aiman Web Studio');
});

test('settings given to the page are copies, so editing them does not change what is stored', () => {
  const { call } = setup();
  const me = call('GET', '/api/me').data;
  me.settings.business.name = 'Changed in the page only';
  assert.equal(call('GET', '/api/me').data.settings.business.name, '');
});

test('list can be filtered by type, status and text', () => {
  const { call } = setup();
  make(call, { client: { name: 'Alpha', email: '', address: '' } });
  make(call, { type: 'quote', dueDate: '2027-01-02', client: { name: 'Beta', email: '', address: '' } });
  assert.equal(call('GET', '/api/documents?type=quote').data.length, 1);
  assert.equal(call('GET', '/api/documents?status=draft').data.length, 2);
  assert.equal(call('GET', '/api/documents?q=alp').data.length, 1);
  assert.equal(call('GET', '/api/documents?q=QUO-0001').data.length, 1);
});

test('export then import round-trips; importing twice never clashes and renumbers when needed', () => {
  const a = setup();
  make(a.call, { client: { name: 'One', email: '', address: '' } });
  make(a.call, { client: { name: 'Two', email: '', address: '' } });
  const file = a.call('GET', '/api/export').data;
  assert.equal(file.app, 'quotekit');
  assert.equal(file.docs.length, 2);

  const b = setup();
  const r1 = b.call('POST', '/api/import', file);
  assert.deepEqual(r1.data, { imported: 2, dropped: 0, renumbered: 0 });
  const r2 = b.call('POST', '/api/import', file);
  assert.deepEqual(r2.data, { imported: 2, dropped: 0, renumbered: 2 });
  const list = b.call('GET', '/api/documents').data;
  assert.equal(list.length, 4);
  assert.equal(new Set(list.map(d => d.id)).size, 4);
  assert.equal(new Set(list.map(d => d.number)).size, 4);
  assert.equal(make(b.call).number, 'INV-0005');
});

test('an import is never trusted: wrong files are refused, bad entries are dropped', () => {
  const { call } = setup();
  assert.equal(call('POST', '/api/import', { hello: 'world' }).status, 400);
  assert.equal(call('POST', '/api/import', { app: 'quotekit', version: 2, docs: [] }).status, 400);
  const r = call('POST', '/api/import', { app: 'quotekit', version: 1, settings: {}, docs: [
    { id: 'ok', type: 'invoice', number: 'INV-0007', status: 'draft', issueDate: TODAY, dueDate: TODAY, items: [], client: { name: '<script>alert(1)</script>' } },
    { id: 'bad', type: 'invoice', issueDate: 'not a date', dueDate: TODAY, items: [] }
  ] });
  assert.deepEqual([r.data.imported, r.data.dropped], [1, 1]);
  assert.equal(make(call).number, 'INV-0008', 'the counter moves past the imported number');
});

test('business details come from an import only while there are no documents', () => {
  const file = (name) => ({ app: 'quotekit', version: 1, settings: { business: { name }, currency: 'SGD' }, docs: [] });
  const fresh = setup();
  fresh.call('POST', '/api/import', file('From file'));
  assert.equal(fresh.call('GET', '/api/me').data.settings.business.name, 'From file');
  assert.equal(fresh.call('GET', '/api/me').data.settings.currency, 'SGD');

  const used = setup();
  make(used.call);
  used.call('POST', '/api/import', file('From file'));
  assert.equal(used.call('GET', '/api/me').data.settings.business.name, '');
  assert.equal(used.call('GET', '/api/me').data.settings.currency, 'MYR');
});

test('delete all clears documents, settings and counters', () => {
  const { call } = setup();
  make(call);
  call('PUT', '/api/settings', { business: { name: 'X' }, currency: 'MYR', taxBps: 0, termsDays: 14, validDays: 30 });
  const r = call('DELETE', '/api/all');
  assert.equal(r.status, 200);
  assert.equal(call('GET', '/api/documents').data.length, 0);
  assert.equal(call('GET', '/api/me').data.settings.business.name, '');
  assert.equal(make(call).number, 'INV-0001');
});

test('data is written to storage in the same format as the earlier demo, and read back from it', () => {
  const a = setup();
  const d = make(a.call, { client: { name: 'Stored', email: '', address: '' } });
  const raw = JSON.parse(a.store.getItem('quotekit-v1'));
  assert.equal(raw.app, 'quotekit');
  assert.equal(raw.version, 1);
  assert.equal(raw.docs[0].number, d.number);
  assert.equal(raw.settings.counters.invoice, 1);

  const b = setup(a.store); // a second page load over the same storage
  assert.equal(b.call('GET', '/api/documents/' + d.id).data.client.name, 'Stored');
});

test('documents saved by the earlier demo still open', () => {
  const store = L.memoryStorage();
  store.setItem('quotekit-v1', JSON.stringify({ app: 'quotekit', version: 1,
    settings: { business: { name: 'Old', address: '', email: '', phone: '' }, currency: 'MYR', taxBps: 0, termsDays: 14, validDays: 30, quoteNotes: '', invoiceNotes: '', counters: { quote: 0, invoice: 3 } },
    docs: [{ id: 'abc123', type: 'invoice', number: 'INV-0003', status: 'sent', currency: 'MYR', issueDate: '2026-11-20', dueDate: '2026-12-04',
      client: { name: 'Old client', email: '', address: '' }, items: [{ id: 'i1', desc: 'Work', qtyMilli: 1000, unitMinor: 5000 }],
      discount: { kind: 'none', value: 0 }, taxBps: 0, notes: '', convertedFrom: '', createdAt: 1, updatedAt: 2 }] }));
  const { call } = setup(store);
  assert.equal(call('GET', '/api/documents/abc123').data.totals.total, 5000);
  assert.equal(make(call).number, 'INV-0004');
});

test('damaged stored data starts a clean slate instead of crashing', () => {
  const store = L.memoryStorage();
  store.setItem('quotekit-v1', '{not json');
  const { call } = setup(store);
  assert.equal(call('GET', '/api/documents').data.length, 0);
  assert.equal(make(call).number, 'INV-0001');
});

test('when storage is blocked or full, the page is told, and the visit carries on from memory', () => {
  const blocked = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} };
  const { call } = setup(blocked);
  const r = call('POST', '/api/documents', input());
  assert.equal(r.status, 507);
  assert.match(r.data.errors[0], /storage is blocked or full/);
  const list = call('GET', '/api/documents').data;
  assert.equal(list.length, 1, 'the document is still there for this visit');
});

test('changes made just before the page closes are already stored', () => {
  const { call, store } = setup();
  const d = make(call);
  call('PUT', '/api/documents/' + d.id, input({ notes: 'last words' })); // returns a promise in the page, but has already happened
  assert.equal(JSON.parse(store.getItem('quotekit-v1')).docs[0].notes, 'last words');
});

test('handle() returns a promise of the same answer', async () => {
  const { api } = setup();
  const r = await api.handle('GET', '/api/me');
  assert.equal(r.ok, true);
  assert.equal(r.data.user.role, 'owner');
});
