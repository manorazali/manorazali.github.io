// Run with:  node --test
// Checks the PDF builder that the iPhone Home Screen app uses (no browser needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../lib/calc.js');
const P = require('../lib/pdf.js');

const fmtDate = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const biz = { name: 'Aiman Web Studio', address: '12 Jalan Contoh\n50000 Kuala Lumpur', email: 'hello@example.com', phone: '012-345 6789' };
const doc = (extra = {}) => Object.assign({
  id: 'd1', type: 'invoice', number: 'INV-0001', status: 'draft', currency: 'MYR', issueDate: '2026-12-03', dueDate: '2026-12-17',
  client: { name: 'Café Contoh Sdn Bhd', email: 'a@b.example', address: 'Lot 5\nShah Alam' },
  items: [{ id: 'i', desc: 'Website design', qtyMilli: 1000, unitMinor: 280000 }],
  discount: { kind: 'none', value: 0 }, taxBps: 0, notes: ''
}, extra);
const build = (d) => P.build(d, biz, { Q, fmtDate, now: new Date('2026-12-03T10:00:00Z') });
const asText = (bytes) => Buffer.from(bytes).toString('latin1');

// The file must be a well-formed PDF: right header and trailer, every xref offset lands on its object, every stream length is exact.
function problems(bytes) {
  const s = asText(bytes), out = [];
  if (!s.startsWith('%PDF-1.4\n')) out.push('header');
  if (!s.endsWith('%%EOF\n')) out.push('trailer');
  const sx = s.match(/startxref\n(\d+)\n%%EOF/);
  if (!sx || s.substr(+sx[1], 4) !== 'xref') out.push('startxref');
  else {
    const xr = s.slice(+sx[1]).match(/xref\n0 (\d+)\n([\s\S]*?)trailer/);
    const lines = xr[2].split('\n').filter(Boolean);
    if (lines.length !== +xr[1]) out.push('xref count');
    lines.slice(1).forEach((l, i) => { if (s.substr(+l.slice(0, 10), String(i + 1).length + 6) !== (i + 1) + ' 0 obj') out.push('offset of object ' + (i + 1)); });
  }
  [...s.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)].forEach((m, i) => { if (+m[1] !== m[2].length) out.push('stream length ' + i); });
  if ((s.match(/\/Type \/Page /g) || []).length !== +(s.match(/\/Count (\d+)/) || [])[1]) out.push('page count');
  return out;
}

test('a normal invoice makes a valid one-page PDF with the right figures', () => {
  const r = build(doc({ discount: { kind: 'percent', value: 1000 }, taxBps: 600, status: 'paid', notes: 'Pay within 14 days.' }));
  assert.deepEqual(problems(r.bytes), []);
  assert.equal(r.pageCount, 1);
  assert.equal(r.unsupported, '');
  assert.equal(r.title, 'Invoice INV-0001');
  const s = asText(r.bytes);
  // money uses a non-breaking space after "RM", which a PDF string writes as the octal escape \240
  assert.ok(s.includes('(RM\\2402,800.00)'), 'subtotal RM 2,800.00');
  assert.ok(s.includes('(Discount \\(10%\\))') && s.includes('(-RM\\240280.00)'), '10% discount = RM 280.00');
  assert.ok(s.includes('(Tax \\(6%\\))') && s.includes('(RM\\240151.20)'), '6% of RM 2,520.00 = RM 151.20');
  assert.ok(s.includes('(RM\\2402,671.20)'), 'total RM 2,671.20');
  assert.ok(s.includes('(PAID)'), 'paid invoices get the PAID stamp');
  assert.ok(s.includes('(INVOICE)') && s.includes('(INV-0001)'));
});

test('accented letters are encoded for the PDF, not lost', () => {
  const s = asText(build(doc()).bytes);
  assert.ok(s.includes('Caf\\351 Contoh'), 'e-acute must be written as octal 351 (Windows-1252 byte E9)');
});

test('brackets and backslashes in text cannot break the PDF', () => {
  const r = build(doc({ client: { name: 'A (Test) \\ Co', email: '', address: '' } }));
  assert.deepEqual(problems(r.bytes), []);
  assert.ok(asText(r.bytes).includes('A \\(Test\\) \\\\ Co'));
});

test('a quotation says QUOTATION and Valid until', () => {
  const s = asText(build(doc({ type: 'quote', number: 'QUO-0001' })).bytes);
  assert.ok(s.includes('(QUOTATION)') && s.includes('(Valid until)') && s.includes('(PREPARED FOR)'));
});

test('many items flow onto more pages, with the table header and a page number on each', () => {
  const items = Array.from({ length: 70 }, (_, i) => ({ id: 'i' + i, desc: 'Line item ' + (i + 1), qtyMilli: 1000, unitMinor: 100 + i }));
  const r = build(doc({ items }));
  assert.deepEqual(problems(r.bytes), []);
  assert.ok(r.pageCount >= 3, 'got ' + r.pageCount + ' pages');
  const s = asText(r.bytes);
  assert.equal((s.match(/\(DESCRIPTION\)/g) || []).length, r.pageCount, 'table header repeats on every page');
  for (let p = 1; p <= r.pageCount; p++) assert.ok(s.includes('(Page ' + p + ' of ' + r.pageCount + ')'));
  for (const n of [1, 35, 70]) assert.ok(s.includes('(Line item ' + n + ')'), 'item ' + n + ' present');
});

test('very long words and descriptions wrap instead of running off the page', () => {
  const r = build(doc({ items: [{ id: 'i', desc: 'x'.repeat(400) + ' ' + 'word '.repeat(80), qtyMilli: 1000, unitMinor: 100 }] }));
  assert.deepEqual(problems(r.bytes), []);
  assert.ok(r.pageCount >= 1);
});

test('characters a standard PDF font cannot show are reported, never silently dropped', () => {
  const r = build(doc({ client: { name: '陈氏企业 Sdn Bhd', email: '', address: '' } }));
  assert.equal(r.unsupported, '陈氏企业');
  assert.equal(build(doc({ notes: 'Great job \u{1F600}' })).unsupported.length > 0, true, 'emoji are reported too');
  assert.equal(build(doc({ notes: 'Smart “quotes” – and € £ ñ' })).unsupported, '', 'Windows-1252 punctuation and currency signs are fine');
});

test('text widths match Helvetica (spot checks)', () => {
  assert.equal(P.width('A', 1000, false), 667);
  assert.equal(P.width('i', 1000, false), 222);
  assert.equal(P.width('W', 1000, true), 944);
  assert.equal(P.width('é', 1000, false), 556);
});
