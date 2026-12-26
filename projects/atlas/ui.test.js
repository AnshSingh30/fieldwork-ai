import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './engine.js'
import { sample, editor, result, bind } from './ui.js'

test('the sample exposes both relevant documents', async () => {
  const html = result(await run(sample))
  assert.match(html, /14 calendar days/)
  assert.match(html, /direct manager/)
  assert.match(html, /Line 7/)
  assert.doesNotMatch(html, /Friday payment cycle/)
})

test('markup in submitted and retrieved text is escaped', async () => {
  const input = {
    question: 'Travel policy </textarea><script>alert(1)</script>',
    documents: '# <img src=x onerror=alert(1)>\nTravel policy <script>alert(1)</script>',
  }
  const html = result(await run({ ...input, question: 'Travel policy' }))
  assert.doesNotMatch(html + editor(input), /<script|<img/)
  assert.match(html, /&lt;img/)
})

test('an invalid file leaves original content untouched and the picker usable', async () => {
  let onChange
  const picker = {
    addEventListener(name, handler) {
      if (name === 'change') onChange = handler
    },
    files: [new File(['Example'], 'valid.md'), new File([''], 'empty.txt')],
  }
  const field = { value: 'Original', dispatchEvent() {}, addEventListener() {}, setCustomValidity() {} }
  const status = {}
  bind({
    querySelector(selector) {
      if (selector.includes('files')) return picker
      if (selector.includes('status')) return status
      return field
    },
  })
  await onChange()
  assert.equal(field.value, 'Original')
  assert.match(status.textContent, /nonempty/)
  assert.equal(picker.disabled, false)
  picker.files.pop()
  await onChange()
  assert.equal(field.value, 'Original\n\n# valid.md\nExample')
})

test('file import replaces the untouched sample and preserves user text indentation', async () => {
  const field = new EventTarget()
  field.value = sample.documents
  field.setCustomValidity = (value) => {
    field.error = value
  }
  let onChange
  const picker = {
    files: [new File(['  Bring the invoice.\r\n  Include tax.'], 'invoice.md')],
    addEventListener(name, callback) {
      if (name === 'change') onChange = callback
    },
  }
  const count = {},
    status = {}
  const nodes = {
    '[name="documents"]': field,
    '[data-atlas-files]': picker,
    '[data-atlas-count]': count,
    '[data-atlas-status]': status,
  }
  bind({ querySelector: (selector) => nodes[selector] })
  await onChange()
  assert.equal(field.value, '# invoice.md\n  Bring the invoice.\n  Include tax.')
  assert.equal(field.error, '')
  assert.equal(count.textContent, field.value.length + ' / 60,000')
  const previous = field.value
  picker.files = [new File(['x'.repeat(1201)], 'huge.txt')]
  await onChange()
  assert.equal(field.value, previous)
  assert.match(status.textContent, /1,200/)
})

test('expands conflicting passages by default and shows missing search terms', async () => {
  const documents = 'Starter seats cost $9.\n\nBusiness seats cost $40.'
  const ambiguous = result(await run({ documents, question: 'seat cost' }))
  assert.match(ambiguous, /Compare these passages/)
  assert.equal(ambiguous.match(/<details[^>]* open>/g).length, 2)
  const missing = result(await run({ documents, question: 'enterprise seat cost' }))
  assert.match(missing, /Unmatched search terms · enterprise/)
})
