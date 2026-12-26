const day = 86400000
const warmup = 21
const limits = [3, 4, 6]
function parse(text) {
  if (typeof text !== 'string' || text.length > 120000)
    throw new TypeError('Use a CSV file up to 120,000 characters.')
  const lines = text.trim().split(/\r?\n/)
  const header = lines[0].split(',').map((x) => x.trim().toLowerCase())
  const hasHeader = header[0] === 'date'
  const labeled = hasHeader && header.length === 3 && header[2] === 'anomaly'
  if (hasHeader) {
    if ((!labeled && header.length !== 2) || !header[1] || lines[0].length > 120)
      throw new TypeError('Use date,value or date,value,anomaly as the header.')
    lines.shift()
  }
  if (lines.length < warmup + 1 || lines.length > 2000)
    throw new TypeError('Include 22 to 2,000 consecutive days.')
  let last
  return lines.map((line, i) => {
    if (line.length > 120) throw new TypeError('Keep each observation under 121 characters.')
    const parts = line.split(',').map((s) => s.trim())
    const [date, x, label] = parts,
      time = Date.parse(date + 'T00:00:00Z')
    if (
      parts.length !== (labeled ? 3 : 2) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== date ||
      date === '9999-12-31' ||
      !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(x) ||
      Math.abs(+x) > 1e12
    )
      throw new TypeError(
        'Check row ' +
          (i + 1) +
          '. Use YYYY-MM-DD and a decimal value between −1 trillion and 1 trillion.',
      )
    if (i && time - last !== day)
      throw new TypeError(
        'Expected the day after ' +
          lines[i - 1].split(',')[0] +
          ' on row ' +
          (i + 1) +
          '. Check for gaps, duplicates or unsorted dates.',
      )
    last = time
    if (labeled && !/^[01]$/.test(label))
      throw new TypeError('Use 0 for a normal day or 1 for an anomaly on row ' + (i + 1) + '.')
    return labeled ? { date, value: +x, label: +label } : { date, value: +x }
  })
}
function median(array) {
  const sorted = array.sort((a, b) => a - b),
    mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

// A seasonal Theil–Sen slope: compare only like weekdays to remove weekly effects.
function fit(history) {
  const y = history.slice(-56),
    n = y.length,
    slopes = []
  for (let i = 7; i < n; i++) for (let j = i - 7; j >= 0; j -= 7) slopes.push((y[i] - y[j]) / (i - j))
  const drift = median(slopes)
  const byDay = Array.from({ length: 7 }, () => [])
  y.forEach((v, i) => byDay[i % 7].push(v + drift * (n - i)))
  const levels = byDay.map(median)
  const residuals = y.map((v, i) => v - levels[i % 7] - drift * (i - n))
  // Week-over-week differences counteract small in-sample residuals on short histories.
  const changes = residuals.slice(7).map((v, i) => Math.abs(v - residuals[i]))
  const weekly = median(changes)
  // If most changes tie at zero, the median can collapse on rounded series.
  const floor = weekly < 1e-8 ? changes[Math.floor(changes.length * 0.8)] : 0
  const expected = levels[n % 7]
  const scale = Math.max(
    floor,
    1.4826 * median(residuals.map(Math.abs)),
    (1.4826 * weekly) / Math.SQRT2,
    1e-8,
    Math.abs(expected) * 1e-10,
  )
  return { expected, scale }
}
function diagnostics(points, limit) {
  const scored = points.slice(warmup)
  const count = scored.length
  const mean = (fn) => scored.reduce((sum, p, i) => sum + fn(p, i), 0) / count
  const mae = mean((p) => Math.abs(p.delta))
  const naive = mean((p, i) => Math.abs(p.value - points[warmup + i - 7].value))
  const summary = {
    mae,
    naive,
    rmse: Math.sqrt(mean((p) => p.delta ** 2)),
    skill: naive === 0 ? null : 1 - mae / naive,
  }
  const sensitivity = limits.map((k) => {
    let alerts = 0,
      tp = 0,
      fp = 0,
      fn = 0
    for (const p of scored) {
      const flagged = Math.abs(p.delta) > k * p.scale
      if (flagged) alerts++
      if (p.label === 1) flagged ? tp++ : fn++
      else if (p.label === 0 && flagged) fp++
    }
    const quality =
      scored[0].label == null
        ? null
        : {
            tp,
            fp,
            fn,
            tn: count - tp - fp - fn,
            precision: tp + fp ? tp / (tp + fp) : null,
            recall: tp + fn ? tp / (tp + fn) : null,
            f1: 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null,
          }
    return { limit: k, alerts, quality }
  })
  return { ...summary, sensitivity, quality: sensitivity.find((s) => s.limit === limit).quality }
}
export async function run(input) {
  const points = parse(input?.series),
    limit = Number(input?.limit)
  if (!limits.includes(limit)) throw new TypeError('Select a supported sensitivity.')
  const training = []
  for (const p of points) {
    if (training.length >= warmup) {
      const { expected, scale } = fit(training)
      const delta = p.value - expected
      Object.assign(p, {
        expected,
        scale,
        lower: expected - limit * scale,
        upper: expected + limit * scale,
        delta,
        flag: Math.abs(delta) > limit * scale,
      })
    }
    training.push(p.value)
  }
  const alerts = points.filter((p) => p.flag)
  const { expected, scale } = fit(training)
  const next = {
    date: new Date(Date.parse(points.at(-1).date) + day).toISOString().slice(0, 10),
    value: expected,
    lower: expected - limit * scale,
    upper: expected + limit * scale,
  }
  return {
    points,
    limit,
    alerts,
    scored: points.length - warmup,
    next,
    backtest: diagnostics(points, limit),
  }
}
