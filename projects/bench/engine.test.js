import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './engine.js'
import { sample } from './ui.js'
test('improved aggregate still blocks regressions', async () => {
  const report = await run({ ...sample, threshold: '50' })
  assert.equal(report.passed, false)
  assert.equal(report.regressions, 1)
  assert.equal(report.candidate, 3)
})
test('checks word boundaries, escapes punctuation and normalizes whitespace', async () => {
  const item = {
    prompt: 'How?',
    baseline: '55 days',
    candidate: '5  DAYS (OK?)',
    must: ['5 days', '(ok?)'],
  }
  const report = await run({ threshold: '100', cases: JSON.stringify([item]) })
  assert.equal(report.baseline, 0)
  assert.equal(report.passed, true)
})
test('rejects broken fixtures', async () => {
  for (const cases of [
    '{}',
    'bad',
    '[]',
    'null',
    JSON.stringify([{ prompt: 'p', baseline: 'b', candidate: 'c', must: ['a b'], avoid: ['b'] }]),
  ])
    await assert.rejects(run({ ...sample, cases }), TypeError)
})
test('advisory model review cannot change the gate', async () => {
  const report = await run(sample, async () => 'Ship!')
  assert.equal(report.review, 'Ship!')
  assert.equal(report.passed, false)
})
