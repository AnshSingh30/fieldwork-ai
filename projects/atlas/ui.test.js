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
  const field = { value: 'Original', dispatchEvent() {} }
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
