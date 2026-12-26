import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './engine.js'

const po =
  'Purchase order: PO-7412\nVendor: Alder Office Supply\nCurrency: USD\nSKU | Qty | Unit price\nPAD-A4 | 40 | 32.00\nPEN-12 | 12 | 24.00\nTotal: 1,568.00'
const invoice =
  'Invoice #INV-3084\n' +
  po.replace('Purchase order:', 'PO:').replace('Alder Office Supply', 'ALDER  OFFICE SUPPLY')
const compare = (bill) => run({ invoice: bill, po }, null)

test('Ledger matches identifiers, exact cents, names and items with source lines', async () => {
  const data = await compare(invoice)
  assert.equal(data.status, 'matched')
  assert.equal(data.invoice.itemSum, 156800)
  assert.equal(data.invoice.sources.order.line, 2)
  assert.equal(data.invoice.values.invoice, 'INV-3084')
  assert.equal(data.lines.length, 2)
  assert.equal(data.delta, 0)
})

test('Ledger identifies quantity overbilling in the example', async () => {
  const data = await compare(invoice.replace('40 |', '48 |').replace('1,568', '1,824'))
  assert.equal(data.status, 'review')
  assert.deepEqual(data.lines[0].reasons, ['quantity differs'])
  assert.equal(data.delta, 25600)
  assert.equal(data.issues.length, 2)
})

test('Ledger distinguishes offsetting changes and duplicate or absent items', async () => {
  const data = await compare(
    invoice.replace('40 | 32', '32 | 40').replace('PEN-12', 'PEN-X') + '\nPAD-A4 | 1 | 10',
  )
  assert.deepEqual(data.lines[0].reasons, ['quantity differs', 'unit price differs'])
  assert.equal(data.lines.length, 3)
  assert.match(data.issues.join(' '), /Duplicate item/)
})

test('Ledger checks exact arithmetic and detects one cent mismatches', async () => {
  const doc =
    'Vendor: ABC\nPO: P1\nSubtotal: 0.30\nTax: 0.02\nShipping: 0.10\nDiscount: 0.01\nGrand total: €0.41'
  const input = { invoice: 'Invoice: IN1\n' + doc, po: doc }
  assert.equal((await run(input)).status, 'matched')
  const data = await run({ ...input, invoice: input.invoice.replace('0.41', '0.42') })
  assert.equal(data.delta, 1)
  assert.match(data.issues.join(' '), /subtotal/i)
})

test('Ledger never compares two currencies or infers USD from a dollar sign', async () => {
  for (const symbol of ['EUR', '$', 'JPY']) {
    const data = await compare(invoice.replace('Currency: USD\n', '').replace('1,568', symbol + '1,568'))
    assert.equal(data.status, 'review')
    assert.equal(data.delta, null)
  }
})

test('Ledger flags malformed, missing, conflicting or unknown data', async () => {
  const invalid = ['', '1,56,8', '-2', '1.234', '1.2.3', '2e5', '9'.repeat(32)]
  for (const amount of invalid) {
    assert.equal((await compare(invoice.replace('1,568.00', amount))).delta, null)
  }
  for (const bill of [
    invoice + '\nTotal: 100',
    invoice.replace('USD', 'XXX'),
    invoice.replace('PO-7412', 'PO-7413'),
    'invoice',
    invoice.replace('40 |', '0 |'),
  ]) {
    assert.equal((await compare(bill)).status, 'review')
  }
})

test('Ledger accepts evidence-backed suggestions only with review, rejects invented data', async () => {
  const input = { invoice: invoice.replace('Vendor:', 'Sold by:'), po }
  const model = (raw) => async () => JSON.stringify({ invoice: { vendor: { line: 3, raw } }, po: {} })
  const data = await run(input, model('ALDER  OFFICE SUPPLY'))
  assert.equal(data.status, 'review')
  assert.equal(data.invoice.sources.vendor.model, true)
  assert.equal((await run(input, model('Unknown'))).invoice.values.vendor, undefined)
  assert.equal((await run({ invoice, po }, async () => 'bad output')).status, 'review')
})

test('Ledger rejects empty, oversized, and non-text documents', async () => {
  for (const bill of ['', '   ', null, 123, 'x'.repeat(24001), 'a\n'.repeat(410)]) {
    await assert.rejects(compare(bill), TypeError)
  }
})
