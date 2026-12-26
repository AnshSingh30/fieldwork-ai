import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './engine.js'
import { examples } from './training.js'

for (const [queue, tickets] of Object.entries({
  'Account access': ['Cannot reset my password', 'Login verification code is missing'],
  Billing: ['I need a refund', 'My invoice shows a duplicate charge'],
  'Product help': ['Is dark mode on your roadmap?', 'Can you add custom notifications?'],
  Reliability: ['CSV export times out', 'Our app crashes on startup'],
  'Trust & privacy': ['Please erase my account', 'GDPR deletion request for my personal data'],
  'Manual triage': ['Oceans, mountains and stars', 'Password reset and payment refund', 'My account'],
})) {
  test('Routes to ' + queue, async () => {
    for (const message of tickets) {
      assert.ok(!Object.values(examples).flat().includes(message))
      const result = await run({ message })
      assert.equal(result.queue, queue, message)
      assert.equal(result.requiresReview, true)
      assert.ok(result.model.ranked.every((x) => x.score >= 0 && x.score <= 1))
    }
  })
}

test('Safety override bypasses a billing match and never invokes the model', async () => {
  const out = await run(
    { message: "I can see another customer's invoices, including duplicate charges and receipts." },
    () => assert.fail(),
  )
  assert.equal(out.priority, 'P1')
  assert.equal(out.queue, 'Trust & privacy')
  assert.equal(out.routing, 'Safety rule')
})

test('Text and reported impact can increase urgency', async () => {
  const message = 'Help with a password reset'
  for (const [impact, expected] of Object.entries({
    all: 'P1',
    team: 'P2',
    blocked: 'P2',
    unknown: 'P3',
  })) {
    assert.equal((await run({ message, impact })).priority, expected)
  }
  assert.equal((await run({ message, subject: 'Entire team locked out' })).priority, 'P1')
  assert.equal((await run({ message: 'We were charged twice' })).priority, 'P2')
})

test('Only the fixed template reaches the model, malformed output falls back', async () => {
  const input = { subject: 'Order abc9456', message: 'Refund payment for account private4321' }
  const baseline = await run(input)
  const response = await run(input, async (system, user) => {
    assert.doesNotMatch(system + user, /private4321|abc9456/)
    assert.equal(user, baseline.draft)
    return 'Here is a more detailed and much warmer customer reply.'
  })
  assert.equal(response.source, 'Model rewrite')
  assert.equal(
    (await run(input, async () => 'https://example.com/this-should-be-rejected')).draft,
    baseline.draft,
  )
})

test('Reject malformed inputs', async () => {
  for (const input of [
    undefined,
    null,
    [],
    {},
    { message: 3 },
    { message: '  ' },
    { message: 'a'.repeat(6001) },
    { message: 'x', subject: 4 },
    { message: 'x', impact: 'arbitrary' },
  ])
    await assert.rejects(run(input), TypeError)
})

test('Duplicate payments receive an actionable review draft', async () => {
  const out = await run({ message: 'Billed twice for the same subscription' })
  assert.equal(out.priority, 'P2')
  assert.match(out.draft, /pending/)
  assert.doesNotMatch(out.draft, /refunded/)
})
