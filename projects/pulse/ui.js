import { esc, fileInput, bindFile } from '../../public/helpers.js'
export const sample = {
  limit: '4',
  series:
    'date,requests\n' +
    Array.from({ length: 70 }, (_, i) => {
      const date = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10)
      const y =
        720 +
        i * 3 +
        [90, 16, 20, 34, -150, -190, 45][i % 7] +
        Math.round(Math.sin(i * 1.8) * 15) +
        ({ 34: 348, 55: -435, 66: 320 }[i] || 0)
      return date + ',' + y
    }).join('\n'),
}
export const editor = ({
  series,
  limit,
}) => `<label>Daily observations<textarea class="code" spellcheck="false" name="series" rows="12" required>${esc(series)}</textarea></label>
<p class="hint">CSV with a date and a value. Use 22–2,000 consecutive days in ascending order. The first 21 days train the model.</p>
${fileInput('series', '.csv,.txt')}
<label>Sensitivity<select name="limit">${[
  [3, 'High'],
  [4, 'Balanced'],
  [6, 'Low'],
]
  .map(
    ([k, v]) =>
      `<option value="${k}" ${+limit === k ? 'selected' : ''}>${v} · ${k}× robust scale</option>`,
  )
  .join('')}</select></label>`
export const bind = bindFile
const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 3 })
function chart(points) {
  const scored = points.filter((p) => p.expected != null)
  const values = points.flatMap((p) => [p.value, p.lower ?? p.value, p.upper ?? p.value])
  const min = Math.min(...values),
    max = Math.max(...values)
  const x = (i) => +(8 + (484 * i) / (points.length - 1)).toFixed(2)
  const y = (v) => +(max === min ? 90 : 164 - (148 * (v - min)) / (max - min)).toFixed(2)
  const line = (arr, key) => arr.map((p, i) => x(i + points.length - arr.length) + ',' + y(p[key]))
  return `<figure><svg viewBox="0 0 500 180" role="img" aria-label="Observed series, expected range and flagged anomalies">
  ${[25, 90, 155].map((a) => `<path d="M8 ${a}h484" stroke="#ddd" stroke-dasharray="4 4"/>`).join('')}
  <polygon fill="#c6e6de" points="${line(scored, 'upper').concat(line(scored, 'lower').reverse()).join(' ')}"/>
  <polyline fill="none" stroke="#15675b" stroke-width="1.8" points="${line(points, 'value').join(' ')}"/>
  ${points.map((p, i) => (p.flag ? `<circle fill="#dc4b1d" cx="${x(i)}" cy="${y(p.value)}" r="4"><title>${esc(p.date)} · ${fmt(p.value)}</title></circle>` : '')).join('')}</svg>
  <figcaption class="hint">${esc(points[0].date)} — ${esc(points.at(-1).date)} · Shading shows the expected range. Orange dots mark alerts.</figcaption></figure>`
}
export function result({ points, alerts, next, scored }) {
  return `<div class="stack"><div class="metrics"><div><strong>${alerts.length}</strong>Alerts</div><div><strong>${scored}</strong>Days scored</div><div><strong>${fmt(next.value)}</strong>Forecast · ${esc(next.date)}</div></div>
  ${chart(points)}
  <h3>${alerts.length ? 'Flagged observations' : 'No unusual values found'}</h3>
  ${
    alerts.length
      ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Actual</th><th>Expected</th><th>Change</th></tr></thead><tbody>
  ${alerts
    .slice()
    .reverse()
    .map(
      (p) =>
        `<tr><td>${esc(p.date)}</td><td>${fmt(p.value)}</td><td>${fmt(p.expected)}</td><td class="bad">${p.delta > 0 ? '+' : ''}${fmt(p.delta)}</td></tr>`,
    )
    .join('')}</tbody></table></div>`
      : ''
  }
  <p class="hint">Each estimate uses up to eight prior weeks. Check flagged changes against releases, holidays and data gaps before taking action.</p></div>`
}
