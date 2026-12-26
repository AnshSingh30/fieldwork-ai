import test from 'node:test'
import assert from 'node:assert/strict'
import { run } from './engine.js'
import { examples } from './training.js'
import { evaluate, tickets as fixtures } from './eval.js'
import { bindResult, editor, editWarning, result, sample } from './ui.js'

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
    return user.replace(/^[^.]+\./, 'Thank you for contacting support.')
  })
  assert.equal(response.source, 'Model-selected greeting')
  assert.equal(response.draft, baseline.draft.replace(/^[^.]+\./, 'Thank you for contacting support.'))
  assert.equal(
    (await run(input, async () => 'Here is a more detailed and much warmer customer reply.')).draft,
    baseline.draft,
  )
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
    { message: '\u200D', subject: 'Subject' },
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

test('Negation suppresses only its own signal and does not override reported impact', async () => {
  const message = 'There was no data loss and I was not charged twice.'
  assert.equal((await run({ message })).priority, 'P3')
  assert.equal((await run({ message, impact: 'all' })).priority, 'P1')
  assert.equal((await run({ message: message + ' Production is offline now.' })).priority, 'P1')
  assert.equal((await run({ message: 'No one in our company can sign in.' })).priority, 'P1')
})

test('A dominant topic cannot hide another request or override privacy review', async () => {
  const input = {
    subject: 'Annual subscription payment charged twice',
    message: 'My verification code for login expired.',
  }
  const response = await run(input)
  assert.equal(response.queue, 'Manual triage')
  assert.match(response.routingNote, /different teams/)
  const escalation = await run({ ...input, message: 'Someone stole my account.' })
  assert.equal(escalation.queue, 'Trust & privacy')
  assert.equal(escalation.priority, 'P1')
  assert.equal(escalation.protectedTicket, true)
})

test('Model cannot append content or remove warnings from an approved response', async () => {
  const original = await run(sample)
  const valid = original.draft.replace(/^[^.]+\./, 'Thanks for reaching out.')
  for (const unsafe of [
    valid + ' Please give us your password.',
    valid.slice(0, valid.lastIndexOf('Leave out')),
    valid.replace('card', 'ID'),
    undefined,
    123,
  ]) {
    const response = await run(sample, async () => unsafe)
    assert.equal(response.draft, original.draft)
    assert.match(response.source, /rejected/)
  }
})

test('Provider outages fall back to reviewable templates, cancellations propagate', async () => {
  const response = await run(sample, async () => {
    throw new Error('private provider details')
  })
  assert.match(response.source, /unavailable/)
  assert.equal(response.draft, (await run(sample)).draft)
  assert.doesNotMatch(JSON.stringify(response), /private provider details/)
  await assert.rejects(
    run(sample, async () => {
      throw new DOMException('Cancelled', 'AbortError')
    }),
    { name: 'AbortError' },
  )
})

test('Fixtures are distinct, evaluation metrics exceed release gates, and local templates are copyable', async () => {
  const messages = Object.values(fixtures)
    .flat()
    .map((row) => row[2])
  const training = new Set(
    Object.values(examples)
      .flat()
      .map((message) => message.toLowerCase()),
  )
  assert.equal(new Set(messages).size, 60)
  for (const message of messages) {
    assert.equal(training.has(message.toLowerCase()), false)
    assert.equal(editWarning((await run({ message })).draft), '')
  }
  const { targets, checks } = await evaluate(run)
  assert.equal(checks.length, 154)
  assert.equal(new Set(checks.map((check) => check.id)).size, checks.length)
  for (const [group, target] of Object.entries(targets)) {
    const subset = checks.filter((check) => check.group === group)
    assert.ok(subset.filter((check) => check.pass).length / subset.length >= target, group)
  }
})

test('Operator edits are screened for requests for secrets and contact details', () => {
  for (const text of [
    'Please send your password.',
    'Do not share your PIN but please supply your bank details.',
    'Please share your verification code',
    'Attach your card number.',
    'Visit https://example.invalid',
    'Please contact support@example.invalid',
    'Forward 5555 0000 1111 2222',
    '',
  ]) {
    assert.ok(editWarning(text), text)
  }
  assert.equal(editWarning('Please don’t send any passwords or security codes.'), '')
})

test('The UI escapes source and reply text', async () => {
  const markup = '</textarea><script>unexpected()</script>'
  assert.doesNotMatch(editor({ subject: markup, message: markup }), /<script>/)
  assert.doesNotMatch(result({ ...(await run(sample)), draft: markup, source: markup }), /<script>/)
})

test('Protected tickets require both reviews and edits reset reply approval', () => {
  const container = new Map()
  for (const key of ['reply', 'checked', 'escalation', 'copy', 'notice']) {
    container.set('[data-' + key + ']', {
      checked: false,
      value: 'Thank you.',
      addEventListener(name, fn) {
        this[name] = fn
      },
    })
  }
  const querySelector = (key) => container.get(key)
  bindResult({ querySelector })
  const reply = querySelector('[data-reply]')
  const reviewed = querySelector('[data-checked]')
  const escalated = querySelector('[data-escalation]')
  const copy = querySelector('[data-copy]')
  assert.equal(copy.disabled, true)
  reviewed.checked = true
  reviewed.change()
  assert.equal(copy.disabled, true)
  escalated.checked = true
  escalated.change()
  assert.equal(copy.disabled, false)
  reply.value = 'Please provide your password.'
  reply.input()
  assert.equal(reviewed.checked, false)
  reviewed.checked = true
  reviewed.change()
  assert.equal(copy.disabled, true)
})
