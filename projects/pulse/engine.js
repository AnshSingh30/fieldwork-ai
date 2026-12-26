const day = 86400000
function parse(text) {
  if (typeof text !== 'string' || text.length > 120000)
    throw new TypeError('Use a CSV file up to 120,000 characters.')
  const lines = text.trim().split(/\r?\n/)
  if (/^date\s*,/i.test(lines[0])) lines.shift()
  if (lines.length < 22 || lines.length > 2000)
    throw new TypeError('Include 22 to 2,000 consecutive days.')
  let last
  return lines.map((line, i) => {
    const parts = line.split(',').map((s) => s.trim())
    const [date, x] = parts,
      time = Date.parse(date + 'T00:00:00Z')
    if (
      parts.length !== 2 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== date ||
      !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(x) ||
      Math.abs(+x) > 1e12
    )
      throw new TypeError(`Check row ${i + 1}. Use YYYY-MM-DD,number with a value between ±1 trillion.`)
    if (i && time - last !== day)
      throw new TypeError(
        `Expected the day after ${lines[i - 1].split(',')[0]} on row ${i + 1}. Check for gaps, duplicates or unsorted dates.`,
      )
    last = time
    return { date, value: Number(x) }
  })
}
function median(array) {
  const sorted = array.sort((a, b) => a - b),
    mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

// Fit the weekly drift using lag differences. Estimate one intercept per weekday
// after detrending, then scale errors with the median absolute deviation.
function fit(history) {
  const y = history.slice(-56),
    n = y.length
  const drift = median(y.slice(7).map((v, i) => v - y[i])) / 7
  const levels = Array.from({ length: 7 }, (_, d) =>
    median(y.flatMap((v, i) => (i % 7 === d ? [v - drift * (i - n)] : []))),
  )
  const mad = median(y.map((v, i) => Math.abs(v - levels[i % 7] - drift * (i - n))))
  const changes = y
    .slice(7)
    .map((v, i) => Math.abs(v - y[i] - drift * 7))
    .sort((a, b) => a - b)
  const scale = Math.max(
    1.4826 * mad,
    changes[Math.floor(changes.length * 0.8)],
    1e-8,
    Math.abs(levels[n % 7]) * 1e-10,
  )
  return { expected: levels[n % 7], scale }
}
export async function run(input) {
  const points = parse(input.series),
    limit = Number(input.limit)
  if (![3, 4, 6].includes(limit)) throw new TypeError('Select a supported sensitivity.')
  const training = []
  for (const p of points) {
    if (training.length < 21) {
      training.push(p.value)
      continue
    }
    const { expected, scale } = fit(training)
    const delta = p.value - expected
    Object.assign(p, {
      expected,
      lower: expected - limit * scale,
      upper: expected + limit * scale,
      delta,
      flag: Math.abs(delta) > limit * scale,
    })
    training.push(p.value)
  }
  const alerts = points.filter((p) => p.flag)
  const latest = points.at(-1)
  const next = {
    date: new Date(Date.parse(latest.date) + day).toISOString().split('T')[0],
    value: fit(training).expected,
  }
  return { points, limit, alerts, scored: points.length - 21, next }
}
