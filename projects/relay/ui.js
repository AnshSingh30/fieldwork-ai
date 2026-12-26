import { esc } from '../../public/helpers.js'

export const sample = {
  subject: 'Duplicate charge on annual plan',
  message:
    'We renewed our team subscription on Friday. The same amount appeared twice on our card. Can someone check the invoice and refund the extra payment?',
  impact: 'unknown',
}

const options = {
  unknown: 'Not established',
  blocked: 'One person blocked',
  team: 'Multiple people affected',
  all: 'Whole organization blocked',
}

export function editor(input) {
  return `<label>Subject
    <input name="subject" maxlength="180" value="${esc(input.subject || '')}" placeholder="Short summary">
  </label>
  <label>Customer message
    <textarea name="message" rows="8" required maxlength="6000" placeholder="Paste one English support request">${esc(input.message || '')}</textarea>
  </label>
  <label>Reported impact
    <select name="impact">${Object.entries(options)
      .map(
        ([value, label]) =>
          `<option value="${value}" ${input.impact === value ? 'selected' : ''}>${label}</option>`,
      )
      .join('')}</select>
  </label>
  <p class="hint">Remove personal details before submitting. A model rewrite uses only a standard reply template. Urgent P1, privacy and uncertain cases always use local copy.</p>`
}

export function result(data) {
  const { priority, queue, reason, action, model, source, draft, routing } = data
  const level = priority === 'P1' ? 'bad' : priority === 'P2' ? 'warn' : ''
  return `<div class="stack">
    <div class="item">
      <span class="badge ${level}">${esc(priority)} · ${{ P1: 'Immediate', P2: 'High', P3: 'Standard' }[priority]}</span>
      <span class="badge">${esc(routing)}</span>
      <h3>${esc(queue)}</h3>
      <p>${esc(reason)}</p>
      <p><strong>Next step</strong> · ${esc(action)}</p>
    </div>
    <details class="item">
      <summary>Routing evidence · ${esc(String(model.matched))} of ${esc(String(model.total))} terms recognized</summary>
      ${model.ranked.map((item) => `<p><strong>${esc(item.name)}</strong> · ${item.score.toFixed(3)}<br><span class="muted">${item.evidence.map((term) => esc(term)).join(' · ')}</span></p>`).join('')}
      <p class="hint">Cosine similarity to each team's training examples ranges from 0 to 1. It measures text overlap. It does not estimate accuracy. Safety rules take precedence.</p>
    </details>
    <div class="stack">
      <label>Draft reply
        <textarea data-reply rows="6" maxlength="2000">${esc(draft)}</textarea>
      </label>
      <p class="hint">${esc(source)} · Check facts and edit before copying. Nothing is sent. Exports contain the original suggestion.</p>
      <label><span><input data-checked type="checkbox"> I reviewed this reply</span></label>
      <div><button class="secondary" type="button" data-copy disabled>Copy reviewed reply</button></div>
      <span class="hint" role="status" data-notice></span>
    </div>
  </div>`
}

export function bindResult(container) {
  const reply = container.querySelector('[data-reply]')
  const reviewed = container.querySelector('[data-checked]')
  const copy = container.querySelector('[data-copy]')
  const notice = container.querySelector('[data-notice]')
  function refresh() {
    copy.disabled = !reviewed.checked || !reply.value.trim()
    notice.textContent = ''
  }
  reply.addEventListener('input', () => {
    reviewed.checked = false
    refresh()
  })
  reviewed.addEventListener('change', refresh)
  copy.addEventListener('click', async () => {
    if (copy.disabled) return
    const text = reply.value
    try {
      await navigator.clipboard.writeText(text)
      if (reply.value === text) notice.textContent = 'Copied to clipboard.'
    } catch {
      reply.select()
      notice.textContent = 'Clipboard unavailable. Copy the selected text with your keyboard.'
    }
  })
}
