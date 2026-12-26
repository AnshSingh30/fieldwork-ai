# Ledger

Ledger compares one supplier invoice against one purchase order for an accounts payable reviewer. The demo bills 48 pads at $32 each against 40 ordered. The total exceeds the order by $256. The line comparison points to the exact SKU and the arithmetic panel shows how the extra pads affect the total.

Run `npm start` in the Fieldwork root and open Ledger. Change the billed quantity to 40 and the invoice total to 1,568.00, then run it again. Changing only the total should still trigger a review.

## Reconcile a pair

Paste plain text or load a UTF-8 text file for each document. Use one labeled field per line. This example is a complete invoice. For the corresponding order, remove the invoice line.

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

The website defaults to requiring line items in both documents. The header-only option allows the two documents to omit items and explicitly labels the reduced coverage. Review original documents even when compared fields agree.

| Input    | Accepted format                                                                                                                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headers  | Vendor, PO number, currency and total on each side. Also include the invoice number on the bill. English aliases such as Supplier, Purchase order and Grand total are supported.                         |
| Products | Unique case-sensitive SKUs with a whole quantity of 1–99,999 and a nonnegative unit price. Free items require review.                                                                                    |
| Table    | Use pipes as above or start with a comma or tab separated header such as `SKU,Qty,Unit price`. Use three unquoted columns with one consistent separator. Omit grouping commas in comma separated prices. |
| Money    | Decimal point, up to two fractional digits, at most 10 billion units per amount or line extension. Grouping commas are optional. Indian grouping such as 1,23,456.78 is accepted for INR.                |
| Currency | USD, CAD, AUD, NZD, SGD, GBP, EUR, CHF or INR. A dollar sign alone is ambiguous. No exchange rates are applied.                                                                                          |
| Size     | Up to 24,000 characters, 400 lines and 1,000 characters per line per document.                                                                                                                           |

## Integration

```js
import { run } from './projects/ledger/engine.js'
const report = await run({ invoice, po, policy: 'items' }, null)
```

For compatibility, API callers who omit `policy` get `available`, allowing a header-only comparison. Set `items` explicitly when product verification is required. Invalid policy values and malformed or oversized document inputs raise a TypeError.

The response includes the following fields.

- `status` is `matched` or `review`. A match describes only the comparison performed. It never authorizes payment.
- `itemCoverage` reports `both`, `partial` or `none`. The `lines` array joins SKUs, identifies quantity and unit-price differences, and gives each comparable line's extended cost difference.
- `delta` is the stated invoice total less the order total, in integer hundredths. Unavailable, duplicate or incomparable total or currency fields produce null. An equal total can conceal different item quantities or prices.
- `invoice` and `po` each include extracted values, one-based line references, item sum, calculated total and unrecognized line numbers. The calculated total uses the stated subtotal if available, otherwise the item sum, plus tax and shipping less discounts. Missing adjustments contribute zero. The engine separately compares item sums against subtotals.
- `issues` lists review reasons. These include unknown lines, hidden text controls, duplicate headers, placeholders, conflicting currency markers and mismatched adjustment fields. Strict handling can flag unrelated notes, addresses and dates. Verify the original text instead of discarding unfamiliar lines to obtain a match.

The optional second argument is an asynchronous text generation function. A configured model receives both documents as line arrays. Only use data approved for that provider. The model can suggest missing fields from unused rows. Suggestions must quote the entire value or a standalone line. A source line can support only one suggestion. Suggestions always require review because literal evidence cannot establish a field's meaning. Local rules retain control of arithmetic and comparison.

## Regression checks

From the repository root, run `node --test projects/ledger/engine.test.js`. The suite also runs `evaluate(run)` from `eval.js` and tests that a deliberately incorrect implementation fails the mandatory-review gate.

The same 76 labeled synthetic checks were run against the first and revised engines. The fixtures are separate from the website demo. Some document pairs support multiple assertions. Every group requires a perfect pass rate for this suite.

| Group                               | Original | Revised |
| ----------------------------------- | -------: | ------: |
| Valid matches                       |    10/12 |   12/12 |
| Mandatory reviews                   |    19/35 |   35/35 |
| Signed differences or abstentions   |     9/12 |   12/12 |
| Extracted values and evidence lines |     6/10 |   10/10 |
| Simulated model responses           |      6/7 |     7/7 |
| Total                               |    50/76 |   76/76 |

These checks measure known regressions. They do not estimate accuracy on new suppliers or test a live model. Before deployment, validate a held-out sample of approved documents by supplier, language and layout. Track false matches separately from extra reviews. For any false match, route that document class to manual review and add a de-identified regression case.

## Operational limits

Ledger never approves or pays a bill. Live procurement needs separate controls for receipt matching, partial delivery rules, duplicate invoices across runs, verified vendor identities, role-based approvals and audit retention. Credit notes and currency conversion are outside scope. PDFs and images require a separate OCR stage.
