/*
 * QuoteKit PDF builder: turns one quotation or invoice into a real A4 PDF file. No libraries, no DOM, no network.
 *
 * Why it exists: an iPhone "Home Screen" web app cannot open the print dialog, so the Print button does nothing there.
 * A PDF file can be shared instead (Print, Save to Files, WhatsApp, Mail) through the phone's own share sheet.
 *
 * It uses the standard PDF fonts Helvetica and Helvetica-Bold, so the file is tiny and the text can be selected.
 * Those fonts only cover Western European characters (WinAnsi). If a document contains anything else, for example
 * Chinese characters, build() reports them in `unsupported` and the caller must not use the file.
 *
 * Works in the browser (window.QuotePdf) and in Node (require) so it can be tested.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QuotePdf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PAGE_W = 595.28, PAGE_H = 841.89, M = 42, CW = PAGE_W - 2 * M;
  var LIMIT = PAGE_H - M - 26;            // lowest y (from the top) that content may reach; a footer lives below it

  var ACC = [0.145, 0.388, 0.922];        // blue, same as the on-screen document
  var INK = [0.106, 0.141, 0.220];
  var GREY = [0.290, 0.345, 0.451];
  var LIGHT = [0.420, 0.482, 0.592];
  var NOTE = [0.200, 0.251, 0.353];
  var RULE = [0.839, 0.878, 0.941];
  var FAINT = [0.902, 0.929, 0.973];
  var GREEN = [0.106, 0.498, 0.298];

  /* ---------- text metrics: Helvetica advance widths per 1000 em, characters 32..126 ---------- */
  var REG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  var BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  // accented letters (Latin-1) are as wide as their base letter
  var BASE_OF = {
    'À': 'A', 'Á': 'A', 'Â': 'A', 'Ã': 'A', 'Ä': 'A', 'Å': 'A', 'Ç': 'C', 'È': 'E', 'É': 'E', 'Ê': 'E', 'Ë': 'E',
    'Ì': 'I', 'Í': 'I', 'Î': 'I', 'Ï': 'I', 'Ð': 'D', 'Ñ': 'N', 'Ò': 'O', 'Ó': 'O', 'Ô': 'O', 'Õ': 'O', 'Ö': 'O', 'Ø': 'O',
    'Ù': 'U', 'Ú': 'U', 'Û': 'U', 'Ü': 'U', 'Ý': 'Y', 'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a',
    'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ð': 'o', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o',
    'ø': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i'
  };

  function charWidth(ch, bold) {
    var table = bold ? BOLD : REG, c = ch.charCodeAt(0);
    if (c >= 32 && c <= 126) return table[c - 32];
    if (c === 0xA0) return 278;
    if (BASE_OF[ch]) { var b = BASE_OF[ch].charCodeAt(0); return (/[ìíîï]/.test(ch) ? 278 : table[b - 32]); }
    return 556;
  }
  function width(s, size, bold) {
    var w = 0;
    for (var i = 0; i < s.length; i++) w += charWidth(s.charAt(i), bold);
    return w * size / 1000;
  }

  /* ---------- text encoding: Unicode -> WinAnsi (Windows-1252) bytes ---------- */
  var CP1252 = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88,
    0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93,
    0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B,
    0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
  };

  // Tidy characters that look different but mean the same thing.
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/\r\n?/g, '\n')
      .replace(/[\t   ]/g, ' ')
      .replace(/−/g, '-');
  }

  function build(doc, biz, opts) {
    opts = opts || {};
    var Q = opts.Q;
    var fmtDate = opts.fmtDate || function (s) { return s; };
    var now = opts.now || new Date();
    var cur = doc.currency, isInv = doc.type === 'invoice';
    var tot = Q.computeTotals(doc);
    var money = function (m) { return Q.formatMoney(m, cur, 'en-MY'); };
    biz = biz || { name: '', address: '', email: '', phone: '' };

    var unsupported = '';
    function noteBad(chars) { for (var i = 0; i < chars.length; i++) if (unsupported.indexOf(chars.charAt(i)) < 0) unsupported += chars.charAt(i); }

    // a PDF string literal, with every non-ASCII byte written as an octal escape
    function pdfStr(s, silent) {
      var o = '(';
      for (var i = 0; i < s.length; i++) {
        var c = s.charCodeAt(i), b;
        if (c >= 32 && c <= 126) b = c;
        else if (c >= 0xA0 && c <= 0xFF) b = c;
        else if (CP1252[c]) b = CP1252[c];
        else {
          if (!silent) {
            var chars = (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) ? s.charAt(i) + s.charAt(i + 1) : s.charAt(i);
            noteBad(chars);
            if (chars.length === 2) i++;
          }
          b = 63; // "?"
        }
        if (b === 40 || b === 41 || b === 92) o += '\\' + String.fromCharCode(b);
        else if (b < 32 || b > 126) o += '\\' + ('00' + b.toString(8)).slice(-3);
        else o += String.fromCharCode(b);
      }
      return o + ')';
    }

    /* ---------- page drawing primitives (y is measured from the top of the page) ---------- */
    var pages = [], y = M;
    function emit(s) { pages[pages.length - 1].push(s); }
    function py(v) { return (PAGE_H - v).toFixed(2); }
    function col(c, stroke) { return c[0].toFixed(3) + ' ' + c[1].toFixed(3) + ' ' + c[2].toFixed(3) + (stroke ? ' RG' : ' rg'); }
    function text(s, x, baseline, size, bold, color, align) {
      s = norm(s);
      var w = width(s, size, bold);
      if (align === 'r') x -= w; else if (align === 'c') x -= w / 2;
      emit('BT /' + (bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + col(color) + ' 1 0 0 1 ' + x.toFixed(2) + ' ' + py(baseline) + ' Tm ' + pdfStr(s) + ' Tj ET');
      return w;
    }
    function hline(x1, x2, at, lw, color) {
      emit(col(color, true) + ' ' + lw + ' w ' + x1.toFixed(2) + ' ' + py(at) + ' m ' + x2.toFixed(2) + ' ' + py(at) + ' l S');
    }
    function fill(x, top, w, h, color) {
      emit(col(color) + ' ' + x.toFixed(2) + ' ' + (PAGE_H - top - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f');
    }
    function frame(x, top, w, h, color, lw) {
      emit(col(color, true) + ' ' + lw + ' w ' + x.toFixed(2) + ' ' + (PAGE_H - top - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re S');
    }
    function newPage() { pages.push([]); y = M; fill(M, M - 16, CW, 3.5, ACC); }

    // split text into lines that fit maxW; keeps the writer's own line breaks and breaks over-long words
    function wrap(s, maxW, size, bold) {
      var out = [];
      norm(s).split('\n').forEach(function (para) {
        if (para === '') { out.push(''); return; }
        var line = '';
        para.split(' ').forEach(function (word) {
          var test = line ? line + ' ' + word : word;
          if (width(test, size, bold) <= maxW) { line = test; return; }
          if (line) { out.push(line); line = ''; }
          while (width(word, size, bold) > maxW && word.length > 1) {
            var k = word.length;
            while (k > 1 && width(word.slice(0, k), size, bold) > maxW) k--;
            out.push(word.slice(0, k)); word = word.slice(k);
          }
          line = word;
        });
        out.push(line);
      });
      return out;
    }

    /* ---------- layout ---------- */
    var R = M + CW;
    var amtR = R, priceR = R - 95, qtyR = R - 185, descW = qtyR - 60 - M - 8;
    newPage();
    y = M + 4;

    // top block: your business on the left, the document title on the right
    var left = y + 13;
    text(biz.name || 'Your business name', M, left, 15, true, INK);
    var addrLines = wrap(biz.address || '', 250, 9, false);
    addrLines.forEach(function (l) { left += 12; text(l, M, left, 9, false, GREY); });
    var contact = [biz.email, biz.phone].filter(Boolean).join('  |  ');
    if (contact) { left += 12; text(contact, M, left, 9, false, GREY); }

    var right = y + 17;
    text(isInv ? 'INVOICE' : 'QUOTATION', R, right, 19, true, ACC, 'r');
    right += 16;
    text(doc.number || '', R, right, 11, true, GREY, 'r');
    if (isInv && doc.status === 'paid') {
      right += 8;
      var pw = width('PAID', 12, true) + 16;
      frame(R - pw, right, pw, 20, GREEN, 1.5);
      text('PAID', R - pw / 2, right + 14.5, 12, true, GREEN, 'c');
      right += 20;
    }
    y = Math.max(left, right) + 26;

    // who it is for, and the dates
    var billTop = y;
    text(isInv ? 'BILL TO' : 'PREPARED FOR', M, y + 8, 7.5, true, LIGHT);
    var by = y + 23;
    text(doc.client.name || 'Client name', M, by, 11, true, INK);
    wrap(doc.client.address || '', 270, 9.5, false).forEach(function (l) { by += 12.5; text(l, M, by, 9.5, false, GREY); });
    if (doc.client.email) { by += 12.5; text(doc.client.email, M, by, 9.5, false, GREY); }
    var dy = y + 23;
    text('Issue date', R - 108, dy, 9.5, false, LIGHT, 'r'); text(fmtDate(doc.issueDate), R, dy, 9.5, true, INK, 'r');
    dy += 14;
    text(isInv ? 'Due date' : 'Valid until', R - 108, dy, 9.5, false, LIGHT, 'r'); text(fmtDate(doc.dueDate), R, dy, 9.5, true, INK, 'r');
    y = Math.max(by, dy) + 28;

    // items table
    function tableHeader() {
      text('DESCRIPTION', M + 4, y + 8, 7.5, true, LIGHT);
      text('QTY', qtyR, y + 8, 7.5, true, LIGHT, 'r');
      text('UNIT PRICE', priceR, y + 8, 7.5, true, LIGHT, 'r');
      text('AMOUNT', amtR, y + 8, 7.5, true, LIGHT, 'r');
      hline(M, R, y + 14, 1.2, RULE);
      y += 16;
    }
    tableHeader();
    var LH = 12.5;
    doc.items.forEach(function (it, i) {
      var lines = wrap(it.desc || '-', descW, 9.5, false);
      var rowH = lines.length * LH + 10;
      if (y + rowH > LIMIT) { newPage(); y = M + 4; tableHeader(); }
      var b = y + 12;
      lines.forEach(function (l, k) { text(l, M + 4, b + k * LH, 9.5, false, INK); });
      text(Q.milliToInput(it.qtyMilli), qtyR, b, 9.5, false, INK, 'r');
      text(money(it.unitMinor), priceR, b, 9.5, false, INK, 'r');
      text(money(tot.lines[i]), amtR, b, 9.5, true, INK, 'r');
      y += rowH;
      hline(M, R, y, 0.6, FAINT);
    });

    // totals
    var rows = [['Subtotal', money(tot.subtotal)]];
    if (tot.discount > 0) rows.push(['Discount' + (doc.discount.kind === 'percent' ? ' (' + Q.bpsToInput(doc.discount.value) + '%)' : ''), '-' + money(tot.discount)]);
    if (doc.taxBps > 0) rows.push(['Tax (' + Q.bpsToInput(doc.taxBps) + '%)', money(tot.tax)]);
    if (y + 20 + rows.length * 16 + 30 > LIMIT) { newPage(); y = M + 4; }
    y += 18;
    var tx = R - 230;
    rows.forEach(function (r) { text(r[0], tx, y, 9.5, false, GREY); text(r[1], R, y, 9.5, false, INK, 'r'); y += 16; });
    hline(tx, R, y - 6, 1.4, INK);
    y += 8;
    text('Total', tx, y, 12, true, INK); text(money(tot.total), R, y, 12, true, INK, 'r');
    y += 14;

    // notes
    if (doc.notes) {
      var nl = wrap(doc.notes, CW, 9.5, false);
      if (y + 40 > LIMIT) { newPage(); y = M + 4; }
      y += 22;
      text('NOTES', M, y, 7.5, true, LIGHT);
      y += 4;
      nl.forEach(function (l) {
        if (y + LH > LIMIT) { newPage(); y = M + 4; }
        y += LH + 1; text(l, M, y, 9.5, false, NOTE);
      });
    }

    // footer on every page
    var total = pages.length;
    pages.forEach(function (content, i) {
      var w1 = width('Prepared with QuoteKit', 8, false);
      content.push('BT /F1 8 Tf ' + col(LIGHT) + ' 1 0 0 1 ' + ((PAGE_W - w1) / 2).toFixed(2) + ' ' + py(PAGE_H - 28) + ' Tm ' + pdfStr('Prepared with QuoteKit') + ' Tj ET');
      if (total > 1) {
        var label = 'Page ' + (i + 1) + ' of ' + total;
        content.push('BT /F1 8 Tf ' + col(LIGHT) + ' 1 0 0 1 ' + (R - width(label, 8, false)).toFixed(2) + ' ' + py(PAGE_H - 28) + ' Tm ' + pdfStr(label) + ' Tj ET');
      }
    });

    /* ---------- assemble the file ---------- */
    var d = now;
    function two(n) { return ('0' + n).slice(-2); }
    var stamp = 'D:' + d.getUTCFullYear() + two(d.getUTCMonth() + 1) + two(d.getUTCDate()) + two(d.getUTCHours()) + two(d.getUTCMinutes()) + two(d.getUTCSeconds()) + 'Z';
    var title = (isInv ? 'Invoice ' : 'Quotation ') + String(doc.number || '').replace(/[^\x20-\x7E]/g, '');
    var objs = [];
    var kids = [];
    for (var p = 0; p < pages.length; p++) kids.push((6 + p * 2) + ' 0 R');
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Title ' + pdfStr(title, true) + ' /Producer (QuoteKit) /CreationDate (' + stamp + ') >>');
    pages.forEach(function (content, i) {
      var stream = content.join('\n');
      objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (7 + i * 2) + ' 0 R >>');
      objs.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
    });
    var file = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', offsets = [];
    objs.forEach(function (o, i) { offsets.push(file.length); file += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = file.length;
    file += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    offsets.forEach(function (o) { file += ('0000000000' + o).slice(-10) + ' 00000 n \n'; });
    file += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';

    var bytes = new Uint8Array(file.length);
    for (var k = 0; k < file.length; k++) bytes[k] = file.charCodeAt(k) & 255;
    return { bytes: bytes, pageCount: pages.length, unsupported: unsupported, title: title };
  }

  return { build: build, width: width };
});
