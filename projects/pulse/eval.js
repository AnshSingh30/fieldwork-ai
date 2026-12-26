// Synthetic daily measurements with known labels. Seeded noise makes each replay reproducible.
function fixture(seed, mode) {
  let s = seed
  const noise = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296 - 0.5
  const lines = ['date,value']
  const labels = new Set(mode === 'quiet' ? [] : [24, 41, 42, 43, 61, 76, 96, 97, 112])
  for (let i = 0; i < 126; i++) {
    const offset = mode === 'quiet' ? 0 : mode === 'negative' ? -100 : 500
    const pattern = [12, 38, 17, 10, -5, -45, -40][i % 7]
    const value =
      mode === 'flat'
        ? 0
        : offset + pattern + (mode === 'negative' ? -0.85 : 1.4) * i + (noise() + noise() + noise()) * 10
    const lift = labels.has(i)
      ? mode === 'flat'
        ? 50
        : (i % 2 ? -1 : 1) * (mode === 'subtle' ? 38 : 70)
      : 0
    lines.push(
      new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10) + ',' + (value + lift).toFixed(2),
    )
  }
  return { lines, labels }
}
export async function evaluate(run) {
  const description =
    '20 chronological replays of 126 days each with known anomalies, noisy trends, quiet weeks and zero baselines. Each check covers one series or input rule.'
  const targets = {
    'Event recall': 0.9,
    'False alarm control': 0.95,
    'Forecast quality': 0.95,
    'Time ordering': 1,
    'Input validation': 1,
  }
  const checks = []
  const add = (id, group, pass, expected, actual) => checks.push({ id, group, pass, expected, actual })
  for (const mode of ['flat', 'quiet', 'rising', 'negative', 'subtle']) {
    for (const seed of [11, 507, 3094, 9847]) {
      const { lines, labels } = fixture(seed, mode)
      const id = mode + ' series ' + seed
      const { points } = await run({ series: lines.join('\n'), limit: '4' })
      const rows = points.slice(21)
      const tp = rows.filter((p, i) => p.flag && labels.has(i + 21)).length
      const fp = rows.filter((p, i) => p.flag && !labels.has(i + 21)).length
      if (labels.size)
        add(
          id + ' detection',
          'Event recall',
          tp / labels.size >= 0.88,
          'At least 8 of 9 anomalies',
          tp + ' of ' + labels.size + ' found',
        )
      add(id + ' noise', 'False alarm control', fp <= 2, 'At most 2 false alarms', fp + ' false alarms')
      const clean = rows.filter((p, i) => !labels.has(i + 21))
      const mae = clean.reduce((n, p) => n + Math.abs(p.value - p.expected), 0) / clean.length
      add(
        id + ' error',
        'Forecast quality',
        mae <= 6.2,
        'Normal-day MAE ≤ 6.2',
        mae.toFixed(2) + ' units',
      )
      const cutoff = 64
      const partial = await run({ series: lines.slice(0, cutoff + 1).join('\n'), limit: '4' })
      const causal =
        partial.next.value === points[cutoff].expected &&
        JSON.stringify(partial.points) === JSON.stringify(points.slice(0, cutoff))
      add(
        id + ' replay',
        'Time ordering',
        causal,
        'Identical past estimates',
        causal ? 'Identical' : 'Changed with future data',
      )
    }
  }
  const { lines } = fixture(34, 'rising')
  for (const [name, series] of [
    ['Skipped day', lines.filter((_, i) => i !== 26)],
    ['Out of order', lines.slice().reverse()],
    ['Impossible date', lines.map((v, i) => (i === 1 ? '2024-02-31,1' : v))],
    ['Missing value', lines.map((v, i) => (i === 34 ? v.split(',')[0] + ',' : v))],
    ['Duplicate date', [...lines, lines.at(-1)]],
    ['Short history', lines.slice(0, 21)],
    ['Wrong header', ['date,value,unexpected', ...lines.slice(1)]],
    ['Overlong row', lines.map((v, i) => (i === 3 ? v + '0'.repeat(800) : v))],
  ]) {
    let rejected = false
    try {
      await run({ series: series.join('\n'), limit: '4' })
    } catch (err) {
      if (!(err instanceof TypeError)) throw err
      rejected = true
    }
    add(name, 'Input validation', rejected, 'Rejected', rejected ? 'Rejected' : 'Accepted')
  }
  return { description, targets, checks }
}
