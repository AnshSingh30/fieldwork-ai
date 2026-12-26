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
