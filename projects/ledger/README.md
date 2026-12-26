# Ledger

Ledger helps an accounts payable reviewer compare a supplier invoice against a purchase order. In the included example the vendor bills 48 pads at $32 each against 40 ordered. The invoice exceeds the order by $256, and the line comparison shows which SKU accounts for it.

Run `npm start` in the Fieldwork root and open Ledger. Try changing the quantity to 40 and the total to 1,568.00, then rerun. Correcting only the total leaves an arithmetic discrepancy.

## Input

Paste plain text or load a UTF-8 text file for each document. Use one labeled field per line. Here is a complete bill. For the corresponding order, remove the invoice line.

```text
Invoice: INV-201
Vendor: Lakeside Printing
PO: PO-200
Currency: USD
SKU | Qty | Unit price
BOOK | 20 | 10.25
Subtotal: 205.00
Tax: 10.25
Shipping: 5.00
Discount: 1.00
Total: 219.25
```

Both sides need a vendor, PO ID, total and currency. The invoice also needs an invoice ID. Optional item rows use distinct case-sensitive SKU codes, positive whole quantities up to 99,999 and nonnegative unit prices. Use decimal points with up to two places and optional comma thousands grouping. Supported currencies are USD, CAD, AUD, NZD, SGD, GBP, EUR, CHF and INR. An explicit code disambiguates a dollar sign. Credit notes and currency conversion are outside scope.

Limit each document to 24,000 characters, 400 lines and 1,000 characters per line. The parser supports ordinary English field aliases. Review unrecognized fields in the original documents.

## Integration

`await run({ invoice, po }, generate)` in `engine.js` returns a JSON-compatible result. Omit `generate` for local processing. A configured model receives both documents as line arrays. Use synthetic or approved data only. The model can propose missing header fields using source line numbers and verbatim values, never replace locally extracted fields. Source checks limit invented data but cannot establish semantic correctness. All suggestions require human review.

The engine checks seller names after whitespace and case normalization, exact PO IDs, currency, totals, SKU quantities and unit prices, plus subtotal arithmetic where supplied. Monetary values use integer hundredths. `delta` is the invoice total less the order total, or null when incomparable. `issues` lists review reasons. The status `matched` applies only to recognized fields. Without item rows the comparison is limited to document fields.

Run `node --test projects/ledger/engine.test.js` from the repository root.

## Deployment limits

Ledger never approves or pays a bill. Before using it for live procurement, add receipt matching, partial delivery rules, duplicate invoice checks across runs, verified vendor records, role-based approvals and an audit log. Measure extraction accuracy per field on representative documents and track false matches separately. PDF and image input require a separate OCR stage.
