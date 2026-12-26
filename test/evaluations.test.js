import { test } from 'node:test'
import assert from 'node:assert/strict'
import saved from '../public/scores.js'
import { compare, totals } from '../public/scoring.js'

test('all project evaluations match the public scorecard, including misses', async () => {
  const reports = []
  for (const { id, checks, groups } of saved.projects) {
    const { evaluate } = await import('../projects/' + id + '/eval.js')
    const { run } = await import('../projects/' + id + '/engine.js')
    const baseline = {
      targets: Object.fromEntries(groups.map((g) => [g.name, g.target])),
      checks: checks.map((c) => ({ ...c, pass: c.oldPass, actual: c.oldActual })),
    }
    reports.push(compare(id, baseline, await evaluate(run)))
  }
  assert.deepEqual(reports, saved.projects)
  assert.deepEqual({ ...totals(reports), baseline: saved.baseline, projects: reports }, saved)
  assert.equal(saved.passed, true)
  assert.equal(saved.projects.length, 5)
})
const result = (arr) => ({
  targets: { grade: 0.5 },
  checks: arr.map((pass, i) => ({
    id: String(i),
    group: 'grade',
    expected: 'OK',
    actual: pass ? 'OK' : 'NO',
    pass,
  })),
})
test('a lost passing check blocks aggregate improvements', () => {
  const next = compare('test', result([true, false, false]), result([false, true, true]))
  assert.equal(next.regressions, 1)
  assert.equal(next.passed, false)
  assert.equal(totals([next]).passed, false)
})
test('a missed group target blocks an unchanged score', () => {
  assert.equal(compare('test', result([false]), result([false])).passed, false)
})
test('empty, repeated, changed and unlabeled fixtures fail closed', () => {
  const a = result([true, true])
  for (const next of [
    result([]),
    result([true]),
    result([true, true, true]),
    { ...a, targets: { grade: 0 } },
    { ...a, checks: [a.checks[0], a.checks[0]] },
    { ...a, checks: [{ ...a.checks[0], expected: 'changed' }, a.checks[1]] },
  ])
    assert.throws(() => compare('test', a, next))
})
