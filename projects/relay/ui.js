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
  <p class="hint">Remove personal details before submitting. If enabled, the model receives a standard reply to choose an approved greeting. P1, privacy and uncertain tickets stay local.</p>`
}

export function result(data) {
  const {
    priority,
    queue,
    reason,
    action,
    model,
    source,
    draft,
    routing,
    routingNote,
    protectedTicket,
  } = data
  const level = priority === 'P1' ? 'bad' : priority === 'P2' ? 'warn' : ''
  return `<div class="stack">
    <div class="item">
      <span class="badge ${level}">${esc(priority)} · ${{ P1: 'Immediate', P2: 'High', P3: 'Standard' }[priority]}</span>
      <span class="badge">${esc(routing)}</span>
      <h3>${esc(queue)}</h3>
      <p>${esc(reason)}</p>
      ${protectedTicket ? '<p><strong>Local handling</strong> · Confirm the owner and escalation path before replying.</p>' : ''}
      <p><strong>Next step</strong> · ${esc(action)}</p>
    </div>
    <details class="item">
      <summary>Routing evidence · ${esc(String(model.matched))} of ${esc(String(model.total))} terms recognized</summary>
      <p>${esc(routingNote || '')}</p>
      ${model.ranked.map((item) => `<p><strong>${esc(item.name)}</strong> · ${item.score.toFixed(3)}<br><span class="muted">${item.evidence.map((term) => esc(term)).join(' · ')}</span></p>`).join('')}
      <p class="hint">Cosine similarity to each team's training examples ranges from 0 to 1. It measures text overlap. It does not estimate accuracy. Safety rules take precedence.</p>
    </details>
    <div class="stack">
      <label>Draft reply
        <textarea data-reply rows="6" maxlength="2000">${esc(draft)}</textarea>
      </label>
      <p class="hint">${esc(source)} · Check facts and edit before copying. Nothing is sent. Exports contain the original suggestion.</p>
      ${protectedTicket ? '<label><span><input data-escalation type="checkbox"> I verified the owner and escalation path</span></label>' : ''}
      <label><span><input data-checked type="checkbox"> I reviewed this reply</span></label>
      <div><button class="secondary" type="button" data-copy disabled>Copy reviewed reply</button></div>
      <span class="hint" role="status" data-notice></span>
    </div>
  </div>`
}

// A copy guard for common mistakes in operator edits. This does not replace review.
export function editWarning(text) {
  const normalized = text
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[‘’]/g, "'")
  if (!normalized.trim()) return 'Enter a reply first.'
  if (normalized.length > 2000) return 'Shorten your reply to 2,000 characters.'
  if (/https?:|www\.|\b\S+@\S+\.\S+|\b(?:\d[ -]?){13,19}\b/i.test(normalized)) {
    return 'Remove links, email addresses and long payment or account numbers before copying.'
  }
  for (const clause of normalized.split(/[.!?;\n]|\b(?:but|instead|however)\b/i)) {
    const requests =
      /\b(?:send|give|share|show|enter|confirm|attach|provide|upload|tell|paste|type|need|forward|supply|include|reply with)\b/gi
    for (const request of clause.matchAll(requests)) {
      if (
        !/\b(?:do not|don't|never|must not|should not|mustn't|shouldn't)\s+$/i.test(
          clause.slice(0, request.index),
        ) &&
        /\b(?:passwords?|codes?|pin|cvv|cvc|passcodes?|credentials?|card (?:numbers?|details)|bank details|account numbers?|secret keys?|access tokens?)\b/i.test(
          clause.slice(request.index),
        )
      ) {
        return 'Remove requests for credentials, security codes or payment details before copying.'
      }
    }
  }
  return ''
}

export function bindResult(container) {
  const reply = container.querySelector('[data-reply]')
  const reviewed = container.querySelector('[data-checked]')
  const escalated = container.querySelector('[data-escalation]')
  const copy = container.querySelector('[data-copy]')
  const notice = container.querySelector('[data-notice]')
  function refresh() {
    const warning = editWarning(reply.value)
    copy.disabled = !reviewed.checked || (escalated && !escalated.checked) || Boolean(warning)
    notice.textContent =
      warning || (reply.value !== reply.defaultValue ? 'Edited draft · Review again after changes.' : '')
  }
  reply.addEventListener('input', () => {
    reviewed.checked = false
    refresh()
  })
  reviewed.addEventListener('change', refresh)
  escalated?.addEventListener('change', refresh)
  refresh()
  copy.addEventListener('click', async () => {
    refresh()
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
