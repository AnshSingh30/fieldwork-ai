import original from './scores.js'
import { rate } from './scoring.js'
import { esc, saveJson } from './helpers.js'
import { background } from './runtime.js'
import { plate } from './art.js'
let report = original
const label = (s) => esc(s.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase()))
const gate = (r) => '<span class="badge ' + (r.passed ? 'good">Passed' : 'bad">Blocked') + '</span>'
const change = (r) =>
  (r.after - r.before >= 0 ? '+' : '') + (((r.after - r.before) * 100) / r.total).toFixed(1) + ' pp'
const score = (r, key) =>
  `<div class="score-value"><strong>${rate(r[key], r.total)}</strong><span>${r[key]} / ${r.total}</span></div>`
const bars = (
  r,
) => `<svg class="pair" viewBox="0 0 200 22" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 5H200 M0 17H200" stroke="#eeede8" stroke-width="7"/>
  <path d="M0 5H${(200 * r.before) / r.total}" stroke="#b3b5b1" stroke-width="7"/>
  <path d="M0 17H${(200 * r.after) / r.total}" stroke="#14765e" stroke-width="7"/></svg>`
const details = (r) => `<div class="eval-detail">
  <div class="bar"><h2>${label(r.id)} results</h2><a href="#${r.id}">Open project ↗</a></div>
  <p>${esc(r.description)}</p>
  <div class="scroll"><table><thead><tr><th>Metric</th><th>Before</th><th>After</th><th>Target</th><th>Gate</th></tr></thead>
  <tbody>${r.groups.map((g) => `<tr><th>${label(g.name)}</th><td>${g.before}/${g.total}</td><td>${g.after}/${g.total}</td><td>${Math.round(g.target * 100)}%</td><td>${gate(g)}</td></tr>`).join('')}</tbody></table></div>
  <div class="bar case-head"><h3>Check details</h3>
  <select aria-label="Filter evaluation checks" data-view><option value="all">All checks</option><option value="open">Remaining misses</option><option value="gains">Fixed</option><option value="losses">Regressions</option></select></div>
  <div data-cases></div>
  </div>`

export function show(root, selected, catalog, browserOnly, signal) {
  const r = report.projects.find((p) => p.id === selected)
  const failures = report.projects.flatMap((p) =>
    p.checks.filter((c) => !c.pass).map((c) => ({ ...c, project: p.id })),
  )
  root.innerHTML = `<section class="page evaluation">
  <a class="back" href="#projects">← All projects</a>
  <div class="bar eval-actions"><h1>Evaluations</h1><div class="tools">
  <button data-export>↓ Export JSON</button>${browserOnly ? '<button data-rerun class="primary">Run all checks</button>' : ''}</div></div>
  <p>Each engine is tested on the same synthetic cases as <a href="https://github.com/AnshSingh30/fieldwork-ai/commit/${report.baseline}">version ${report.baseline.slice(0, 7)}</a>. Pass rates measure these checks alone. Model replies are simulated.</p>
  <div role="status" class="run-note" data-run-status>${report === original ? 'Results from the release build.' : 'Rechecked in this browser against the saved baseline.'}</div>
  <div class="score-summary"><div><span>Checks passed</span><strong>${report.after} / ${report.total}</strong></div>
    <div><span>Before</span><strong>${rate(report.before, report.total)}</strong></div><div><span>After</span><strong>${rate(report.after, report.total)}</strong></div>
    <div><span>Regressions</span><strong>${report.regressions}</strong></div></div>
  <div class="score-list">
    <div class="score-row score-head"><span>Project</span><span>Before</span><span></span><span>After</span><span>Change</span><span>Gate</span><span></span></div>
    ${report.projects
      .map(
        (
          p,
        ) => `<a href="#evaluations${r === p ? '' : '/' + p.id}" class="score-row ${p.id} ${r === p ? 'chosen' : ''}" aria-expanded="${r === p}">
    <div class="score-name"><span class="tiny-art">${plate(p.id)}</span>${catalog.find((c) => c.id === p.id).name}</div>
    ${score(p, 'before')}${bars(p)}${score(p, 'after')}
    <strong class="change">${change(p)}</strong>${gate(p)}<span>${p === r ? '−' : '+'}</span></a>${r === p ? details(r) : ''}`,
      )
      .join('')}
  </div>
  <p class="hint">Select a row for individual checks. Changes are in percentage points (pp). A project must meet every target and keep all previously passing checks.</p>
  ${failures.length ? `<div class="item caveats"><h3>Remaining misses · ${failures.length}</h3>${failures.map((c) => `<p><a href="#evaluations/${c.project}">${label(c.project)} · ${label(c.id)}</a> — expected ${esc(c.expected)}, got ${esc(c.actual)}.</p>`).join('')}</div>` : ''}
  <p class="hint">These checks guided development. Bench includes new grading formats. Validate on independent data before making operational decisions.</p></section>`
  root.querySelector('[data-export]').onclick = () => saveJson('fieldwork-evaluations.json', report)
  if (browserOnly)
    root.querySelector('[data-rerun]').onclick = async (e) => {
      const button = e.currentTarget
      button.disabled = true
      const status = root.querySelector('[data-run-status]')
      status.textContent = 'Testing all five engines on this device…'
      try {
        const updated = await background({ task: 'evaluate' }, signal)
        if (signal.aborted) return
        report = updated
        show(root, selected, catalog, browserOnly, signal)
        root.querySelector('[data-run-status]').textContent =
          'Completed ' +
          report.total +
          ' checks in this browser. ' +
          (report.passed ? 'All release targets met.' : 'Release blocked.')
        root.querySelector('[data-rerun]').focus({ preventScroll: true })
      } catch (err) {
        if (!signal.aborted) status.textContent = err.message
        button.disabled = false
      }
    }
  if (r) {
    const filter = root.querySelector('[data-view]')
    function display() {
      const rows = r.checks
        .filter(
          (c) =>
            ({ all: true, gains: !c.oldPass && c.pass, losses: c.oldPass && !c.pass, open: !c.pass })[
              filter.value
            ],
        )
        .sort((a, b) => Number(a.pass) - Number(b.pass))
      root.querySelector('[data-cases]').innerHTML = rows.length
        ? `<div class="case-list scroll"><table><thead><tr><th>Check</th><th>Expected</th><th>Before</th><th>After</th></tr></thead><tbody>
      ${rows
        .map(
          (c) =>
            `<tr><th>${label(c.id)}<br><span class="muted">${label(c.group)}</span></th><td>${esc(c.expected)}</td>${[
              [c.oldPass, c.oldActual],
              [c.pass, c.actual],
            ]
              .map(
                ([ok, answer]) =>
                  `<td class="${ok ? 'good' : 'bad'}">${ok ? '✓' : '✕'} ${esc(answer || '(empty)')}</td>`,
              )
              .join('')}</tr>`,
        )
        .join('')}</tbody></table></div>`
        : '<p>No checks in this group.</p>'
    }
    filter.onchange = display
    display()
    root.querySelector('.chosen').scrollIntoView({ block: 'start' })
  }
}
