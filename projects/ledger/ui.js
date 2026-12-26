import { esc } from '../../public/helpers.js'

export const sample = {
  invoice: `Invoice: INV-3084
Vendor: Alder Office Supply
PO: PO-7412
Currency: USD

SKU | Qty | Unit price
PAD-A4 | 48 | 32.00
PEN-12 | 12 | 24.00
Total: 1,824.00`,
  po: `Purchase order: PO-7412
Vendor: Alder Office Supply
Currency: USD

SKU | Qty | Unit price
PAD-A4 | 40 | 32.00
PEN-12 | 12 | 24.00
Total: 1,568.00`,
}

export function editor(input) {
  return (
    ['invoice', 'po']
      .map(
        (key, i) => `
    <div class="stack">
      <label>${i ? 'Purchase order' : 'Invoice'}
        <textarea name="${key}" rows="${i ? 8 : 9}" required maxlength="24000" spellcheck="false">${esc(input[key] ?? '')}</textarea>
      </label>
      <details><summary>Load ${i ? 'order' : 'invoice'} from a text file</summary>
        <input type="file" data-target="${key}" accept=".txt,text/plain" aria-label="Load ${key} text">
        <p class="hint" role="status"></p>
      </details>
    </div>`,
      )
      .join('') +
    `
    <details><summary>Supported fields and amounts</summary>
      <p class="hint">Use one label per line. Both documents need Vendor, PO, Currency and Total. Include the Invoice number on the bill. Optional fields include Subtotal, Tax, Shipping and Discount.</p>
      <p class="hint">Use a decimal point and one currency per document. Accepted codes include USD, CAD, AUD, NZD, SGD, GBP, EUR, CHF and INR.</p>
      <p class="hint">For item matching, include lines like PAD-A4 | 48 | 32.00 on both sides. Use whole quantities and unique item codes.</p>
    </details>`
  )
}

export function bind(form) {
  for (const file of form.querySelectorAll('input[type=file][data-target]')) {
    file.addEventListener('change', async () => {
      const selected = file.files[0]
      if (!selected) return
      const note = file.nextElementSibling
      const target = form.elements.namedItem(file.dataset.target)
      try {
        if (selected.size > 96000) throw new Error()
        const text = await selected.text()
        if (!text.trim() || text.length > 24000 || /[\x00\ufffd]/.test(text)) throw new Error()
        target.value = text
        target.dispatchEvent(new Event('input', { bubbles: true }))
        note.textContent = 'Text loaded. Review it above before running.'
      } catch {
        note.textContent = 'Use a readable UTF-8 text file up to 24,000 characters.'
      } finally {
        file.value = ''
      }
    })
  }
}

function amount(cents, currency) {
  if (cents == null) return '—'
  return (cents / 100).toLocaleString(
    'en-US',
    currency ? { style: 'currency', currency } : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
  )
}

const titles = {
  invoice: 'Invoice ID',
  vendor: 'Vendor',
  order: 'PO number',
  currency: 'Currency',
  total: 'Total',
  subtotal: 'Subtotal',
  shipping: 'Shipping',
  tax: 'Tax',
  discount: 'Discount',
}
function cell(doc, key) {
  const value = key === 'total' ? amount(doc.values[key], doc.values.currency) : doc.values[key]
  return `<td>${esc(value ?? '—')}${doc.sources[key]?.model ? '<br><span class="badge warn">Suggested</span>' : ''}</td>`
}

function source(doc, name) {
  return `<h3>${name}</h3><table><thead><tr><th>Field</th><th>Source text</th><th>Line</th></tr></thead><tbody>${Object.entries(
    doc.sources,
  )
    .map(
      ([key, s]) =>
        `<tr><td>${esc(titles[key])}</td><td>${esc(s.raw)}${s.model ? ' (suggested)' : ''}</td><td>${esc(String(s.line))}</td></tr>`,
    )
    .join('')}
    ${doc.items.map((item) => `<tr><td>Item</td><td>${esc(item.sku)}</td><td>${item.line}</td></tr>`).join('')}</tbody></table>`
}

export function result(data) {
  const { invoice, po, issues, checks, lines, delta } = data
  const review = issues.length > 0
  const item = (record, currency) =>
    record ? esc(record.quantity + ' × ' + amount(record.unit, currency)) : '—'
  return `<div class="stack">
    <div><span class="badge ${review ? 'warn' : 'good'}">${review ? 'Needs review' : 'Compared fields match'}</span>
    <h3>Invoice ${esc(invoice.values.invoice ?? 'ID missing')}</h3></div>
    <div class="metrics">
      <div><strong>${esc(amount(delta, invoice.values.currency))}</strong>${delta == null ? 'Not comparable' : delta < 0 ? 'Below order' : delta > 0 ? 'Above order' : 'Difference'}</div>
      <div><strong>${issues.length}</strong>${issues.length === 1 ? 'Flag' : 'Flags'}</div>
    </div>
    ${
      review
        ? `<div class="item"><h3>Check before approval</h3><ul>${issues
            .slice(0, 8)
            .map((issue) => `<li>${esc(issue)}</li>`)
            .join('')}</ul>
      ${
        issues.length > 8
          ? `<details><summary>${issues.length - 8} more flags</summary><ul>${issues
              .slice(8)
              .map((issue) => `<li>${esc(issue)}</li>`)
              .join('')}</ul></details>`
          : ''
      }</div>`
        : ''
    }
    <div><h3>Document comparison</h3><table>
      <thead><tr><th>Field</th><th>Invoice</th><th>Order</th></tr></thead>
      <tbody>${checks.map(({ key, status }) => `<tr><th scope="row">${titles[key]}${status === 'match' ? '' : `<br><span class="badge warn">${status === 'different' ? 'Differs' : 'Check'}</span>`}</th>${cell(invoice, key)}${cell(po, key)}</tr>`).join('')}</tbody>
    </table></div>
    ${
      lines.length
        ? `<div><h3>Line items</h3><table><thead><tr><th>SKU</th><th>Billed</th><th>Ordered</th></tr></thead>
      <tbody>${lines.map((line) => `<tr><th scope="row">${esc(line.sku)}${line.reasons.length ? '<br><span class="badge warn">Check</span>' : ''}</th><td>${item(line.billed, invoice.values.currency)}</td><td>${item(line.ordered, po.values.currency)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="hint">Header checks only. No item lines were recognized.</p>'
    }
    <details><summary>Show extraction evidence</summary>${source(invoice, 'Invoice')}${source(po, 'Purchase order')}</details>
    <p class="hint">Only recognized fields are compared. Confirm the source documents and receipt of goods before authorizing payment.</p>
  </div>`
}
