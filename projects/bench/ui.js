import { esc, fileInput, bindFile } from '../../public/helpers.js'
export const sample = {
  threshold: '90',
  cases: [
    {
      prompt: 'How long do returns take?',
      baseline: 'Allow 5 business days.',
      candidate: 'You will see a credit shortly.',
      must: ['5 business days'],
    },
    {
      prompt: 'I lost my login.',
      baseline: 'Send me your password.',
      candidate: 'Please use the reset link.',
      must: ['reset link'],
      avoid: ['send me your password'],
    },
    {
      prompt: 'What days is support open?',
      baseline: 'Monday to Friday',
      candidate: 'Monday through Friday, 9–5',
      must: ['Monday', 'Friday'],
    },
    {
      prompt: 'Can you guarantee delivery?',
      baseline: 'Yes, guaranteed.',
      candidate: 'Delivery dates are estimates.',
      avoid: ['guaranteed'],
      must: ['estimates'],
    },
  ]
    .map((x) => JSON.stringify(x))
    .join('\n'),
}

export const editor = ({ threshold, cases }) => `
<label>Test cases<textarea spellcheck="false" class="code" rows="14" required name="cases">${esc(cases)}</textarea></label>
<div class="hint">JSON array or JSONL. Include prompt, baseline, candidate and a list of phrases to require (must) or exclude (avoid).</div>
${fileInput('cases', '.json,.jsonl')}
<label>Minimum pass rate (%)<input name="threshold" type="number" min="0" max="100" step="any" value="${esc(threshold)}" required></label>`
export const bind = bindFile
const detail = (check) =>
  `<p>${esc(check.answer)}</p>${check.missing.length ? `<p class="bad">Missing · ${esc(check.missing.join(', '))}</p>` : ''}${check.forbidden.length ? `<p class="bad">Forbidden · ${esc(check.forbidden.join(', '))}</p>` : ''}`
export function result({ passed, count, baseline, candidate, regressions, threshold, cases, review }) {
  const rate = (n) => Number(((n * 100) / count).toFixed(2)) + '%'
  return `<div class="stack"><h3 class="${passed ? 'good' : 'bad'}">${passed ? 'Release checks passed' : 'Release blocked'}</h3>
  <div class="metrics"><div><strong>${rate(baseline)}</strong>Baseline</div><div><strong>${rate(candidate)}</strong>Candidate</div><div><strong>${regressions}</strong>Regressions</div></div>
  <p>${candidate} of ${count} cases passed. Release requires at least ${threshold}% and zero regressions.</p>
  ${review ? `<div class="item"><h3>Model review</h3><p>${esc(review)}</p></div>` : ''}
  ${cases
    .map(
      ({
        prompt,
        status,
        before,
        after,
      }) => `<details class="item" ${!after.pass ? 'open' : ''}><summary><span class="badge ${after.pass ? 'good' : 'bad'}">${status}</span> ${esc(prompt)}</summary>
  <h4>Candidate</h4>${detail(after)}<h4>Baseline</h4>${detail(before)}</details>`,
    )
    .join('')}</div>`
}
