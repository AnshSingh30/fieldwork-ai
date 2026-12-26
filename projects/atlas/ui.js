import { esc } from '../../public/helpers.js'

export const sample = {
  question: 'When are travel expense reports due and who approves them?',
  documents: `# Employee handbook · Travel
Travel expense reports are due within 14 calendar days of returning home. Attach an itemized receipt for each purchase over $25.

Book standard rail fares for trips of less than three hours. Airfare requires advance clearance from your department lead.

# Finance team · Review workflow
Your direct manager approves travel expense reports. Finance reviews any report over $1,000 after manager approval.

Approved reports enter the next Friday payment cycle. Contact payroll if a transfer has not arrived after three business days.`,
}

export function editor(input) {
  return `<label>Question
    <textarea required name="question" maxlength="400" rows="3" placeholder="Ask about the source material">${esc(input.question ?? '')}</textarea>
  </label>
  <label>Source material
    <textarea required name="documents" maxlength="60000" rows="13" placeholder="Paste text or Markdown here">${esc(input.documents ?? '')}</textarea>
  </label>
  <p class="hint">Use # headings for source names and blank lines between passages. Up to 60,000 characters.</p>
  <label>Append text files
    <input type="file" multiple accept=".txt,.md,text/plain,text/markdown" data-atlas-files>
  </label>
  <p class="hint" role="status" data-atlas-status>Choose .txt or .md files, or replace the sample above.</p>`
}

export function bind(form) {
  const picker = form.querySelector('[data-atlas-files]')
  const status = form.querySelector('[data-atlas-status]')
  const field = form.querySelector('[name="documents"]')
  picker.addEventListener('change', async () => {
    const files = Array.from(picker.files)
    if (!files.length) return
    picker.disabled = true
    try {
      if (
        files.length > 10 ||
        files.some((f) => !/\.(txt|md)$/i.test(f.name)) ||
        files.reduce((sum, f) => sum + f.size, 0) > 240000
      ) {
        throw new Error('Choose up to 10 small .txt or .md files at once.')
      }
      const chunks = await Promise.all(
        files.map(async (file) => {
          const body = await file.text()
          if (!body.trim() || /[\0\uFFFD]/.test(body)) throw new Error('Use nonempty UTF-8 text files.')
          return '# ' + file.name.replace(/[\r\n]/g, ' ') + '\n' + body.trim()
        }),
      )
      const combined = [field.value.trim(), ...chunks].filter(Boolean).join('\n\n')
      if (combined.length > 60000)
        throw new Error('The combined text exceeds 60,000 characters. Remove some text first.')
      field.value = combined
      field.dispatchEvent(new Event('input', { bubbles: true }))
      status.textContent =
        'Added ' +
        files.length +
        ' file(s). ' +
        field.value.length.toLocaleString() +
        ' characters total.'
    } catch (error) {
      status.textContent = error.message
    } finally {
      picker.disabled = false
      picker.value = ''
    }
  })
}

export function result(data) {
  const { mode, stats, answer, sources, fallback } = data
  const label =
    mode === 'abstained'
      ? 'Insufficient evidence'
      : mode === 'synthesis'
        ? 'Cited answer'
        : 'Matching excerpts'
  return `<div class="stack">
    <div class="metrics">
      <div><strong>${esc(String(stats.passages))}</strong>Passages</div>
      <div><strong>${esc(String(stats.matched))}/${esc(String(stats.terms))}</strong>Terms found</div>
      <div><strong>${sources.length}</strong>Sources</div>
    </div>
    <div>
      <h3>${label}</h3>
      <p>${esc(answer).replaceAll('\n', '<br>')}</p>
      ${fallback ? '<p class="hint">The model response failed citation checks. Showing the original text.</p>' : ''}
      ${mode === 'synthesis' ? '<p class="hint">Check each claim against its source before relying on it.</p>' : ''}
    </div>
    ${sources.length ? '<h3>Source passages</h3>' : ''}
    ${sources
      .map(
        (s) => `<details class="item" ${mode === 'synthesis' ? 'open' : ''}>
      <summary><strong>[${esc(String(s.id))}] ${esc(s.title)}</strong>
      <span class="muted">${s.start === s.end ? 'Line ' + esc(String(s.start)) : 'Lines ' + esc(String(s.start)) + '–' + esc(String(s.end))}</span></summary>
      <p>${esc(s.quote).replaceAll('\n', '<br>')}</p>
    </details>`,
      )
      .join('')}
  </div>`
}
