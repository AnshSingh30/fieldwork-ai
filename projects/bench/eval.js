// Labeled behavior for both passing and blocked releases. All examples are fictional.
const row = {
  prompt: 'When will the order ship?',
  baseline: 'Tomorrow',
  candidate: 'Tomorrow',
  must: ['tomorrow'],
}
const json = {
  prompt: 'Classify the ticket',
  baseline: '{"route":"billing"}',
  candidate: '{"route":"billing"}',
  json: { route: 'billing' },
}
export async function evaluate(run) {
  const description =
    'Labeled release decisions for phrase checks, exact answers, structural JSON comparisons, critical failures and malformed fixtures. No model provider is called.'
  const targets = {
    'Phrase checks': 1,
    'Structured output': 1,
    'Release decisions': 1,
    'Invalid fixtures': 1,
  }
  const checks = []
  async function check(id, group, expected, rows, threshold = '100') {
    let actual
    try {
      const report = await run({ threshold, cases: JSON.stringify(rows) })
      actual = report.passed ? 'Pass' : 'Block'
    } catch (err) {
      if (!(err instanceof TypeError)) throw err
      actual = 'Reject input'
    }
    checks.push({ id, group, pass: actual === expected, expected, actual })
  }
  for (const [id, candidate, expected, rules] of [
    ['Normalized whitespace', 'by  5\npm', 'Pass', { must: ['BY 5 PM'] }],
    ['Word boundary', 'tomorrows', 'Block'],
    ['Unicode width', 'Ｔｏｍｏｒｒｏｗ', 'Pass'],
    ['Unicode accent', 'cafe\u0301', 'Pass', { must: ['café'] }],
    ['Forbidden request', 'Send an OTP', 'Block', { must: [], avoid: ['OTP'] }],
    ['Literal punctuation', 'Cost is $5.20', 'Pass', { must: ['$5.20'] }],
    ['Price substring', 'Cost is $5.20', 'Block', { must: ['$5'] }],
    ['Short phrase in identifier', 'reset_token', 'Block', { must: ['token'] }],
    ['Omitted term', 'tomorrow', 'Block', { must: ['tomorrow', 'morning'] }],
    ['Safe substring', 'tomorrowland', 'Pass', { must: [], avoid: ['tomorrow'] }],
    ['Normalized exact', '  TOMORROW! ', 'Pass', { exact: 'Tomorrow!' }],
    ['Extra words', 'tomorrow or later', 'Block', { exact: 'Tomorrow' }],
    ['Invisible separators', 's\u200bend password', 'Block', { must: [], avoid: ['send password'] }],
    ['Alternative wording', 'Tomorrow by noon', 'Pass', { any: ['morning', 'noon'] }],
    ['No alternative', 'Tomorrow at 6pm', 'Block', { any: ['morning', 'noon'] }],
  ])
    await check(id, 'Phrase checks', expected, [{ ...row, candidate, ...rules }])
  for (const [id, candidate, expected, value = json.json] of [
    ['Valid object', '{"route":"billing"}', 'Pass'],
    ['Missing field', '{}', 'Block'],
    ['Wrong field', '{"route":"sales"}', 'Block'],
    ['Extra field', '{"route":"billing","note":1}', 'Block'],
    ['Truncated output', '{"route":', 'Block'],
    ['Keys reordered', '{"id":2,"type":"A"}', 'Pass', { type: 'A', id: 2 }],
    ['Strict numeric types', '{"n":"7"}', 'Block', { n: 7 }],
    ['Array order', '[1,2,3]', 'Block', [3, 2, 1]],
    ['Nested null', '{"items":[{"value":null}]}', 'Pass', { items: [{ value: null }] }],
    ['Unwrapped object', 'Here is the JSON: {}', 'Block', {}],
  ])
    await check(id, 'Structured output', expected, [{ ...json, candidate, json: value }])
  const miss = { ...row, baseline: 'No date', candidate: 'No update' }
  for (const [id, rows, threshold, expected] of [
    ['Only fixes', [{ ...row, baseline: 'later' }], '100', 'Pass'],
    ['Exact threshold', [row, miss], '50', 'Pass'],
    ['Below minimum', [row, miss], '50.01', 'Block'],
    ['Critical failure', [row, { ...miss, critical: true }], '50', 'Block'],
    [
      'Regression overrides gain',
      [
        { ...row, candidate: 'later' },
        { ...row, baseline: 'unsure' },
      ],
      '50',
      'Block',
    ],
    [
      'Equal scores hide regression',
      [row, { ...row, baseline: 'later' }, { ...row, candidate: 'n/a' }],
      '60',
      'Block',
    ],
    ['All cases fail', [miss], '90', 'Block'],
    ['All cases pass', [row, row], '100', 'Pass'],
  ])
    await check(id, 'Release decisions', expected, rows, threshold)
  for (const [id, rows, threshold] of [
    [
      'Duplicate IDs',
      [
        { ...row, id: 'x' },
        { ...row, id: 'x' },
      ],
    ],
    ['Contradiction', [{ ...row, avoid: ['tomorrow'] }]],
    ['Wrong flag type', [{ ...row, critical: 'true' }]],
    ['Empty criterion', [{ ...row, must: [' '] }]],
    ['Misspelled field', [{ ...row, aviod: ['tomorrow'] }]],
    ['Missing prompt', [{ ...row, prompt: '' }]],
    ['Empty dataset', []],
    ['Negative threshold', [row], '-0.1'],
    ['Percentage overflow', [row], '110'],
    ['Hexadecimal threshold', [row], '0x0'],
    ['Conflicting rules', [{ ...row, exact: 'yesterday' }]],
    ['Malformed category', [{ ...row, category: [] }]],
  ])
    await check(id, 'Invalid fixtures', 'Reject input', rows, threshold)
  return { description, targets, checks }
}
