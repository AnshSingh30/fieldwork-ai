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

test('structured comparisons keep types, array order, nested fields and nulls', async () => {
  const a = {
    prompt: 'Rank',
    baseline: 'null',
    candidate: '{"ok":true,"ids":[1,2]}',
    json: { ids: [1, 2], ok: true },
  }
  for (const [candidate, expected] of [
    [a.candidate, true],
    ['{"ids":[2,1],"ok":true}', false],
    ['{"ids":[1,2],"ok":1}', false],
    ['not JSON', false],
  ]) {
    const r = await run({ threshold: '100', cases: JSON.stringify({ ...a, candidate }) })
    assert.equal(r.passed, expected)
    assert.equal(r.fixes, Number(expected))
  }
})
test('critical failures override overall score even without regressions', async () => {
  const rows = [
    { prompt: 'Return', baseline: 'OK', candidate: 'OK', exact: 'ok' },
    {
      prompt: 'Route',
      baseline: 'a',
      candidate: 'b',
      any: ['c', 'd'],
      critical: true,
      category: 'Queue',
    },
  ]
  const r = await run({ threshold: '25', cases: JSON.stringify(rows) })
  assert.equal(r.passed, false)
  assert.equal(r.criticalFailures, 1)
  assert.equal(r.categories[1].criticalFailures, 1)
  assert.equal(r.regressions, 0)
})
test('only literal statements satisfy checks, without decimal substring hits', async () => {
  const row = { prompt: 'Price', baseline: 'n/a', must: ['$5'], candidate: '$5.95' }
  for (const candidate of ['$5.95', '$55', '$5,000']) {
    const r = await run({ threshold: '100', cases: JSON.stringify({ ...row, candidate }) })
    assert.equal(r.candidate, 0)
  }
})
test('reports escape untrusted prompts, metadata, responses and reviewer notes', async () => {
  const { result } = await import('./ui.js')
  const payload = '<img src=x onerror=alert(1)>'
  const row = { prompt: payload, baseline: 'a', candidate: payload, category: payload, exact: 'No' }
  const report = await run({ threshold: '100', cases: JSON.stringify(row) }, async () => payload)
  assert.doesNotMatch(result(report), /<img/i)
  assert.match(result(report), /&lt;img/)
})
test('malformed limits, duplicate IDs and invalid schemas cannot bypass a gate', async () => {
  const row = { prompt: 'State', baseline: 'a', candidate: 'b', id: 'Request', json: 'b' }
  for (const data of [
    [row, { ...row, id: 'REQUEST' }],
    [{ ...row, extra: 1 }],
    [{ ...row, exact: 'b' }],
    [{ ...row, json: 1e22 }],
    [{ ...row, json: JSON.parse('['.repeat(24) + '0' + ']'.repeat(24)) }],
  ])
    await assert.rejects(run({ threshold: '100', cases: JSON.stringify(data) }), TypeError)
})
