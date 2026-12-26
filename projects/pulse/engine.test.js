import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run } from './engine.js'
import { sample } from './ui.js'
test('detects injected spikes and drop', async () => {
  const { alerts, points } = await run(sample)
  assert.deepEqual(
    alerts.map((p) => points.indexOf(p)),
    [34, 55, 66],
  )
})
test('no future leakage', async () => {
  const shorter = await run({ ...sample, series: sample.series.split('\n').slice(0, 41).join('\n') })
  assert.deepEqual(shorter.points, (await run(sample)).points.slice(0, 40))
})
test('constant history works at zero variance', async () => {
  const data = sample.series.replace(/,\d+/g, ',0')
  assert.equal((await run({ ...sample, series: data })).alerts.length, 0)
})
test('rejects gaps, invalid dates, duplicate dates and nonnumeric values', async () => {
  for (const replacement of ['2026-02-30', '2026-09-03', '2026-09-01', 'NaN']) {
    await assert.rejects(
      run({ ...sample, series: sample.series.replace('2026-09-02', replacement) }),
      TypeError,
    )
  }
})

test('incident labels never affect model fit or alert timing', async () => {
  const { points, next, backtest } = await run(sample)
  const noLabels = await run({
    ...sample,
    series: sample.series
      .split('\n')
      .map((s) => s.slice(0, s.lastIndexOf(',')))
      .join('\n'),
  })
  assert.equal(noLabels.backtest.quality, null)
  assert.deepEqual(
    noLabels.points,
    points.map(({ label, ...p }) => p),
  )
  assert.deepEqual(next, noLabels.next)
  assert.deepEqual(backtest.quality, { tp: 3, fp: 0, fn: 0, tn: 46, precision: 1, recall: 1, f1: 1 })
  assert.ok(backtest.mae < backtest.naive)
  assert.ok(next.lower <= next.value && next.upper >= next.value)
})
test('backtest measures both missed incidents and false alarms on changed labels', async () => {
  const series = sample.series
    .split('\n')
    .map((line, i) => (i === 35 ? line.slice(0, -1) + '0' : i === 31 ? line.slice(0, -1) + '1' : line))
    .join('\n')
  const { backtest } = await run({ ...sample, series })
  assert.deepEqual(backtest.quality, {
    tp: 2,
    fp: 1,
    fn: 1,
    tn: 45,
    precision: 2 / 3,
    recall: 2 / 3,
    f1: 2 / 3,
  })
  const [high, medium, low] = backtest.sensitivity
  assert.ok(high.alerts >= medium.alerts && medium.alerts >= low.alerts)
})
test('weekly estimates extend an exact trend across leap day', async () => {
  const series = Array.from(
    { length: 29 },
    (_, i) => new Date(Date.UTC(2024, 1, 1 + i)).toISOString().slice(0, 10) + ',' + (i * 2 + (i % 7)),
  ).join('\n')
  const { backtest, next, alerts } = await run({ series, limit: '3' })
  assert.equal(next.date, '2024-03-01')
  assert.equal(next.value, 59)
  assert.equal(backtest.mae, 0)
  assert.equal(backtest.naive, 14)
  assert.equal(alerts.length, 0)
})
test('undefined ratios stay null and invalid labels are rejected', async () => {
  const flat = sample.series.replace(/,\d+,[01]$/gm, ',0,0')
  const { backtest } = await run({ ...sample, series: flat })
  assert.equal(backtest.quality.precision, null)
  assert.equal(backtest.quality.recall, null)
  assert.equal(backtest.quality.f1, null)
  assert.equal(backtest.skill, null)
  await assert.rejects(run({ ...sample, series: flat.replace(',0,0', ',0,5') }), /anomaly/)
})
test('API rejects excessively wide or malformed rows', async () => {
  await assert.rejects(run({ ...sample, limit: '2' }), TypeError)
  for (const str of [
    'date,requests,annotation',
    'date,requests,anomaly,extra',
    'date,requests,anomaly\n' + 'A'.repeat(121),
  ])
    await assert.rejects(
      run({ ...sample, series: sample.series.replace('date,requests,anomaly', str) }),
      TypeError,
    )
})
