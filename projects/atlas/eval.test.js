import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from './eval.js'
import { run } from './engine.js'

test('Atlas evaluation uses unique labels and meets every release threshold', async () => {
  const { checks, targets } = await evaluate(run)
  assert.ok(checks.length >= 51)
  assert.equal(new Set(checks.map((check) => check.id)).size, checks.length)
  for (const [group, target] of Object.entries(targets)) {
    const rows = checks.filter((check) => check.group === group)
    const failed = rows.filter((check) => !check.pass)
    assert.ok(
      rows.length && (rows.length - failed.length) / rows.length >= target,
      JSON.stringify(failed),
    )
  }
})
