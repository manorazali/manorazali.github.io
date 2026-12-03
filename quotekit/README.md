# QuoteKit

A simple quotation and invoice maker for small businesses and freelancers. Create a quote, send it, turn it into an invoice and track what has been paid. Everything runs in the browser, so there is no account, no server and no cost.

**Live demo:** https://manorazali.github.io/quotekit/

This is the free browser version. The same interface also runs as **QuoteKit Cloud** (accounts, data on a server, any device): https://quotekit-cloud.onrender.com/

## What it does

- Quotations and invoices with automatic numbering (`QUO-0001`, `INV-0001`)
- Convert an accepted quotation into an invoice in one click
- Status tracking: Draft, Sent, Accepted or Declined (quotes), Draft, Sent or Paid (invoices)
- One-click status buttons in the list ("Mark as sent", "Mark as paid") with Undo
- Overdue invoices and expired quotes are flagged automatically
- Dashboard cards: money waiting to be paid, money received, value of open quotations
- Search, filter by type and status (with counts), and sort the list
- Discount (percent or fixed amount) and tax, with live totals and a live preview
- Auto-save after every edit, with a "Saving… / All changes saved" indicator
- Delete with Undo, duplicate a document, move and copy item rows, client name suggestions
- Share: copy a message, email, or WhatsApp
- Print or save a clean A4 PDF; on an iPhone Home Screen app it builds a real PDF and opens the share sheet
- Light, dark or system theme
- Keyboard shortcuts: `/` search, `N` new invoice, `Q` new quotation, `Ctrl+S` save now
- Backup and restore as a JSON file (the same file works in QuoteKit Cloud)
- Install it to the Home Screen like an app (icons and manifest included)
- Works on phone and desktop

## Design decisions

- **Money is whole numbers.** Amounts are stored in sen (cents), quantities in thousandths and percentages in basis points. This avoids floating point errors like `0.1 + 0.2 = 0.30000000000000004`. Rounding is half away from zero, applied once per line and once for tax.
- **Safe limits.** Up to 100 items per document and RM 50 million per line keep every intermediate value below 2^53, so the maths stays exact. A test checks the worst case against big-integer arithmetic.
- **Bad input never overwrites good data.** A half-typed number is flagged and ignored until it becomes valid.
- **Imports are not trusted.** A backup file is rebuilt field by field. Unknown fields, bad dates, oversized values and duplicate ids are dropped, and all text is rendered as text, never as HTML.
- **One interface, two back ends.** The screens were written for QuoteKit Cloud and talk to an API. In this version `lib/localapi.js` answers the same requests from the browser's storage, with the same rules as the server (numbers only move forward, every field checked on the way in). That is why the demo has the full cloud interface without a login or a database.
- **Logic is separate from the screen.** `lib/calc.js` (maths) and `lib/localapi.js` (data) have no page code, so they are tested in Node. `app.js` only handles screens.
- **Earlier data is kept.** The storage key and format did not change, so documents made with the first version of this demo still open.

## Project structure

```
quotekit/
├─ index.html        page shell
├─ styles.css        layout, themes and print styles
├─ app.js            screens: list, editor, settings, backup
├─ lib/calc.js       money, totals, numbering, status, validation, import cleaning
├─ lib/localapi.js   the in-browser "server": documents, numbering, convert, import/export
├─ lib/pdf.js        dependency-free PDF builder (iPhone Home Screen app)
├─ icons/, manifest  logo and install icons
└─ test/             automated tests (Node's built-in test runner)
```

## Run the tests

Needs Node 18 or newer. No packages to install.

```bash
cd quotekit
node --test
```

## Known limits (and ideas for later)

- Data is stored in the browser (`localStorage`), so it is per device and per browser. Use the backup file to move it, or use QuoteKit Cloud.
- There is no login on purpose: anyone using the same browser profile sees the same documents.
- One currency per document, chosen from a short list.
- Tax is a single percentage. It does not handle tax registration rules or multiple tax rates.
- The iPhone PDF uses standard fonts (Latin letters only) and has not been checked on a real iPhone.
- Ideas: logo upload, client address book, recurring invoices.

QuoteKit is a demonstration project. Check your own tax and invoicing requirements before using it for official documents.
