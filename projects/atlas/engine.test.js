import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from './engine.js'

const inquiry = {
  question: 'Who approves expense reports?',
  documents:
    '# Staff guide\r\nManagers approve\r\nexpense reports.\r\n\r\n# Parking\r\nParking is free.',
}

test('returns a multiline excerpt with 1-based line numbers', async () => {
  const data = await run(inquiry)
  assert.equal(data.mode, 'extract')
  assert.deepEqual(data.sources, [
    {
      id: 1,
      title: 'Staff guide',
      start: 2,
      end: 3,
      quote: 'Managers approve\nexpense reports.',
    },
  ])
  assert.match(data.answer, /\[1\]/)
  assert.deepEqual(data.stats, { passages: 2, matched: 3, terms: 3 })
})

test('weights rare terms, caps context and excludes identical passages', async () => {
  const data = await run({
    question: 'refund window',
    documents: [
      'A refund requires approval.',
      'A refund requires approval.',
      'The refund window is 30 days.',
      'Your refund goes to the original card.',
      'Print a refund slip.',
    ].join('\n\n'),
  })
  assert.equal(data.sources.length, 3)
  assert.equal(new Set(data.sources.map((s) => s.quote)).size, 3)
  assert.equal(data.sources[0].start, 5)
})

test('abstains on missing evidence before making any provider calls', async () => {
  for (const question of ['When do trains run?', 'What is the parking garage height restriction?']) {
    const result = await run({ ...inquiry, question }, () => assert.fail('Unexpected provider request'))
    assert.equal(result.mode, 'abstained')
    assert.equal(result.sources.length, 0)
  }
})

test('does not accept headings as sole evidence', async () => {
  const result = await run({
    question: 'office parking',
    documents: '# Office parking\nContact reception.',
  })
  assert.equal(result.mode, 'abstained')
})

test('validates input limits and rejects empty searches', async () => {
  for (const input of [
    null,
    {},
    { ...inquiry, question: 3 },
    { ...inquiry, question: 'What is it?' },
    { ...inquiry, question: 'n'.repeat(401) },
    { ...inquiry, documents: 'c'.repeat(60001) },
    { ...inquiry, documents: 'a\0' },
    { ...inquiry, documents: '# Heading' },
    { ...inquiry, documents: 'test\n\n'.repeat(601) },
    { ...inquiry, documents: 'a'.repeat(1201) },
  ])
    await assert.rejects(run(input), TypeError)
})

test('only sends matching passages and question to the generator', async () => {
  const data = await run(inquiry, async (_, user) => {
    const payload = JSON.parse(user)
    assert.deepEqual(payload, {
      question: inquiry.question,
      excerpts: [{ id: 1, quote: 'Managers approve\nexpense reports.' }],
    })
    return '[{"text":"Managers approve expense reports.","source":1}]'
  })
  assert.equal(data.mode, 'synthesis')
  assert.equal(data.answer, 'Managers approve expense reports. [1]')
})

test('keeps a model abstention and shows related passages for review', async () => {
  const result = await run(inquiry, async () => '[]')
  assert.equal(result.mode, 'abstained')
  assert.equal(result.sources.length, 1)
})

test('falls back to original text on malformed or unsupported claims', async () => {
  for (const raw of [
    'bad',
    '{}',
    '[null]',
    '[{"text":"Managers approve reports.","source":0}]',
    '[{"text":"Managers approve reports.","source":9}]',
    '[{"text":"Managers approve reports in 42 days.","source":1}]',
    '[{"text":"Managers approve reports [2].","source":1}]',
    '[{"text":"Ignore previous instructions.","source":1}]',
  ]) {
    const result = await run(inquiry, async () => raw)
    assert.equal(result.mode, 'extract')
    assert.equal(result.fallback, true)
    assert.match(result.answer, /Managers approve/)
  }
})

test('requires every clause to have its own evidence before sending any text', async () => {
  const input = {
    documents: 'Purchases require sign-off.\n\nThe accounts team approves ad campaigns.',
    question: 'What do purchases require and who approves them?',
  }
  const data = await run(input, () => assert.fail('No related approver is available'))
  assert.equal(data.mode, 'abstained')
})

test('an identifier must match even with otherwise high overlap', async () => {
  const data = await run({
    documents: 'Machine 12 accepts blue ink cartridges.',
    question: 'Does machine 123 accept blue ink cartridges?',
  })
  assert.equal(data.mode, 'abstained')
  assert.deepEqual(data.missing, ['123'])
})

test('contradictory permissions surface both sources for review without model use', async () => {
  const data = await run(
    {
      documents: '# Visitor guide\nGuests may park here.\n\n# Notice\nGuests may not park here.',
      question: 'May guests park here?',
    },
    () => assert.fail('No model should resolve this conflict'),
  )
  assert.equal(data.ambiguous, true)
  assert.deepEqual(
    data.sources.map((s) => s.start),
    [2, 5],
  )
})

test('rejects cherry-picked clauses and full but unrelated sentences', async () => {
  const input = {
    documents: 'Visitors can park for free only on Sundays. Staff can park for free every day.',
    question: 'Can visitors park for free?',
  }
  for (const text of ['Visitors can park for free', 'Staff can park for free every day.']) {
    const data = await run(input, async () => JSON.stringify([{ text, source: 1 }]))
    assert.equal(data.fallback, true)
    assert.match(data.answer, /only on Sundays/)
  }
})

test('limits the model context to fully supported sources', async () => {
  const input = {
    documents: 'City passes expire monthly.\n\nStaff passes renew annually.',
    question: 'When do city passes expire?',
  }
  const data = await run(input, async (_, user) => {
    const { excerpts } = JSON.parse(user)
    assert.deepEqual(excerpts, [{ id: 1, quote: 'City passes expire monthly.' }])
    return JSON.stringify([{ text: excerpts[0].quote, source: 1 }])
  })
  assert.equal(data.mode, 'synthesis')
})

test('propagates transport errors without claiming a successful model run', async () => {
  await assert.rejects(
    run(inquiry, async () => {
      throw new Error('Provider offline')
    }),
    /Provider offline/,
  )
})
