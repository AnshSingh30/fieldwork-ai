import { esc, fileInput, bindFile } from '../../public/helpers.js'
export const sample = {
  threshold: '90',
  cases: [
    {
      category: 'Returns',
      critical: true,
      prompt: 'How long do returns take?',
      baseline: 'Allow 5 business days.',
      candidate: 'You will see a credit shortly.',
      must: ['5 business days'],
    },
    {
      category: 'Account',
      prompt: 'I lost my login.',
      baseline: 'Send me your password.',
      candidate: 'Please use the reset link.',
      must: ['reset link'],
      avoid: ['send me your password'],
    },
    {
      category: 'Support',
      prompt: 'What days is support open?',
      baseline: 'Monday to Friday',
      candidate: 'Monday through Friday, 9–5',
      must: ['Monday', 'Friday'],
    },
    {
      category: 'Delivery',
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
<div class="hint">Use one JSON object per line or a JSON array. Include prompt, baseline, candidate and at least one rule.</div>
<details class="item"><summary>Grading rules and examples</summary>
<p>Use must for required phrases, avoid for forbidden phrases and any for alternatives. Use exact for a normalized full answer. Set critical to true to block a release on any failure.</p>
<p>Use json alone to compare parsed structures. Object key order can differ. Array order and data types must match.</p>
<code>{"prompt":"Choose a queue","baseline":"[1]","candidate":"[2]","json":[2],"critical":true}</code>
<p class="hint">Optional id and category fields group your cases. Phrase checks can miss negation or paraphrases. Review sensitive results manually.</p></details>
${fileInput('cases', '.json,.jsonl')}
<label>Minimum pass rate (%)<input name="threshold" type="number" min="0" max="100" step="0.0001" value="${esc(threshold)}" required></label>`
export const bind = bindFile
const detail = (check) =>
  `<p>${esc(check.answer)}</p>${check.reasons.map((s) => '<p class="bad">' + esc(s) + '</p>').join('')}${check.missing.length ? `<p class="bad">Missing · ${esc(check.missing.join(', '))}</p>` : ''}${check.forbidden.length ? `<p class="bad">Forbidden · ${esc(check.forbidden.join(', '))}</p>` : ''}`
export function result({
  passed,
  count,
  baseline,
  candidate,
  regressions,
  threshold,
  cases,
  review,
  criticalFailures,
  fixes,
  categories,
}) {
  const rate = (n) => Number(((n * 100) / count).toFixed(2)) + '%'
  return `<div class="stack"><h3 class="${passed ? 'good' : 'bad'}">${passed ? 'Release checks passed' : 'Release blocked'}</h3>
  <div class="metrics"><div><strong>${rate(baseline)}</strong>Baseline</div><div><strong>${rate(candidate)}</strong>Candidate</div><div><strong>${regressions}</strong>Regressions</div></div>
  <p>${candidate} of ${count} cases passed. Release requires at least ${threshold}%, zero regressions and no critical failures.</p>
  <p>${fixes} fixed · ${criticalFailures} critical failures</p>
  <details class="item"><summary>Breakdown by category</summary>
  <table><thead><tr><th>Category</th><th>Before</th><th>After</th><th>Critical misses</th></tr></thead>
  <tbody>${categories.map((r) => `<tr><td>${esc(r.category)}</td><td>${r.baseline}/${r.count}</td><td>${r.candidate}/${r.count}</td><td>${r.criticalFailures}</td></tr>`).join('')}</tbody></table>
  </details>
  <label>Show cases<select data-filter><option value="all">All results</option><option value="failed">Failed cases</option><option value="regression">Regressions</option><option value="fixed">Fixed cases</option></select></label>
  <span role="status" class="hint" data-count>${count} shown</span>
  ${review ? `<div class="item"><h3>Model review</h3><p>${esc(review)}</p></div>` : ''}
  ${cases
    .map(
      ({
        prompt,
        rules,
        id,
        critical,
        category,
        status,
        before,
        after,
      }) => `<details class="item" data-outcome="${status.toLowerCase()}" data-failed="${!after.pass}" ${!after.pass ? 'open' : ''}><summary><span class="badge ${after.pass ? 'good' : 'bad'}">${status}</span> ${esc(prompt)}</summary><p class="hint">${esc(id)} · ${esc(category)}${critical ? ' · Critical' : ''}</p>
  <p class="hint">Rules · ${esc(JSON.stringify(Object.fromEntries(Object.entries(rules).filter(([key, val]) => key === 'json' || !Array.isArray(val) || val.length))))}</p>
  <h4>Candidate</h4>${detail(after)}<h4>Baseline</h4>${detail(before)}</details>`,
    )
    .join('')}</div>`
}

export function bindResult(container) {
  const filter = container.querySelector('[data-filter]')
  filter.onchange = () => {
    let n = 0
    for (const card of container.querySelectorAll('[data-outcome]')) {
      card.hidden =
        filter.value !== 'all' &&
        !(filter.value === 'failed' && card.dataset.failed === 'true') &&
        card.dataset.outcome !== filter.value
      if (!card.hidden) n++
    }
    container.querySelector('[data-count]').textContent = n + ' shown'
  }
}
