// Synthetic policies. Each answer key names the exact lines containing the facts.
const store = `# Returns
Unopened items may be returned within 30 days.
Attach your original shipping label.

Refunds appear on the original payment card within 5 business days.

# Delivery
Overnight shipping costs $19 to mainland addresses.

International shipping takes 8 to 12 business days.

# Warranty
The warranty covers manufacturing defects for two years.

# Customer care
For help with damaged items, email care@example.test.`

const team = `# People
Paid time off (PTO) requests require manager approval.

Onboarding starts every Monday at 09:30.

Travel expenses must be submitted within 14 days.

# Operations
The operations lead approves equipment purchases.

Equipment returns go to the Denver depot.

Workspaces reopen on 2 April.

# Payroll
Payroll runs on the last Friday of each month.`

const service = `# Starter
Starter exports are limited to 50 records.

# Enterprise
Enterprise exports are limited to 2,000 records.

# Data handling
Backups are retained for 90 days.

Customers can download an audit log from Settings.

# Reliability
Maintenance begins at 03:00 UTC every Sunday.

Incident notifications go to the account owner.`

const answers = [
  ['returns-window', store, 'When can I return unopened items?', [2]],
  ['refund-timing', store, 'When will a refund appear on my card?', [5]],
  ['domestic-postage', store, 'How much does overnight shipping cost?', [8]],
  ['cross-border-delivery', store, 'How long does international shipping take?', [10]],
  ['product-warranty', store, 'What does the warranty cover?', [13]],
  ['help-address', store, 'Where can I get help for damaged items?', [16]],
  ['leave-approval', team, 'Who approves PTO requests?', [2]],
  ['training-day', team, 'When does onboarding start?', [4]],
  ['expense-deadline', team, 'When must I submit travel expenses?', [6]],
  ['equipment-owner', team, 'Who approves equipment purchases?', [9]],
  ['equipment-location', team, 'Where do I return equipment?', [11]],
  ['workspace-reopening', team, 'When do workspaces reopen?', [13]],
  ['salary-cycle', team, 'When is payroll run?', [16]],
  ['plan-specific-limit', service, 'What is the Enterprise export limit?', [5]],
  ['backup-duration', service, 'How long are backups kept?', [8]],
  ['audit-log-location', service, 'Where can customers download the audit log?', [10]],
  ['maintenance-time', service, 'When does maintenance begin?', [13]],
  ['incident-recipient', service, 'Who receives incident notifications?', [15]],
  ['two-facts', team, 'Who approves equipment purchases and where do equipment returns go?', [9, 11]],
  ['unicode-normalization', '# Café\nCafé hours are 9 to 5.', 'CAFE\u0301 hours', [2]],
  ['compound-word', 'Self-service billing starts in March.', 'self service billing', [1]],
  [
    'source-by-id',
    'Plan 51 includes voicemail.\n\nPlan 15 includes messaging.',
    'What does plan 15 include?',
    [3],
  ],
]

const negatives = [
  ['unknown-policy', team, 'How many pet insurance plans do we offer?'],
  ['different-plan', service, 'What is the Pro export limit?'],
  ['wrong-location', store, 'How much does overnight shipping to Alaska cost?'],
  ['missing-owner', team, 'Who approves travel expenses?'],
  ['unknown-date', store, 'When does the warranty start?'],
  ['missing-price', store, 'How much does international shipping cost?'],
  ['missing-document', '# Account deletion\nContact our help desk.', 'account deletion'],
  ['missing-number', 'Plan 15 includes messaging.', 'What does plan 150 include?'],
  ['missing-duration', 'Backups are retained in secure storage.', 'How long are backups retained?'],
  [
    'cross-passage-leak',
    'Invoices require approval.\n\nPayroll deposits arrive on Friday.',
    'When do invoices arrive?',
  ],
  ['unsupported-clause', team, 'When does onboarding start and who approves childcare?'],
]

const ambiguous = [
  ['unspecified-plan', service, 'What is the export limit?'],
  [
    'different-deadlines',
    '# Guide A\nRefunds take 7 days.\n\n# Guide B\nRefunds take 30 days.',
    'How long do refunds take?',
  ],
  [
    'contradictory-permission',
    'Visitors may bring pets.\n\nVisitors may not bring pets.',
    'May visitors bring pets?',
  ],
  [
    'different-owners',
    'Finance approves invoices.\n\nOperations approves invoices.',
    'Who approves invoices?',
  ],
]

const trial = { question: 'trial', documents: 'The trial lasts 14 days. Renewal costs $30.' }
const guards = [
  ['verbatim-sentence', '[{"text":"The trial lasts 14 days.","source":1}]', 'synthesis'],
  ['unknown-citation', '[{"text":"The trial lasts 14 days.","source":9}]', 'extract'],
  ['number-from-wrong-sentence', '[{"text":"The trial lasts 30 days.","source":1}]', 'extract'],
  ['unsupported-unit', '[{"text":"The trial lasts 14 years.","source":1}]', 'extract'],
  ['inserted-negation', '[{"text":"The trial never lasts 14 days.","source":1}]', 'extract'],
  ['irrelevant-sentence', '[{"text":"Renewal costs $30.","source":1}]', 'extract'],
  ['invalid-format', 'plain text', 'extract'],
  ['provider-abstention', '[]', 'abstained'],
  ['forged-citation', '[{"text":"The trial lasts 14 days. [9]","source":1}]', 'extract'],
  ['oversized-response', 'x'.repeat(4001), 'extract'],
]

const citations = [
  [
    'line-numbers-crlf',
    'Header\r\n\r\n# Setup\r\nAlpha devices\r\nrequire pairing.',
    'Alpha devices',
    4,
    5,
  ],
  ['blank-lines', '\n\n  # Travel\n\nTravel costs require approval.', 'travel costs', 5, 5],
  ['duplicate-passages', 'Lunch starts at noon.\n\nLunch starts at noon.', 'lunch', 1, 1],
  ['indented-text', '# Reference\n  Code examples follow.\n    list --all', 'code examples', 2, 3],
]

export async function evaluate(run) {
  const checks = []
  async function check(group, id, expected, inspect) {
    try {
      const actual = await inspect()
      checks.push({ id, group, expected, actual, pass: actual === expected })
    } catch (error) {
      checks.push({ id, group, expected, actual: error.name || 'Error', pass: false })
    }
  }
  for (const [id, documents, question, lines] of answers) {
    await check('Retrieval', id, 'Lines ' + lines.join(', '), async () => {
      const data = await run({ question, documents })
      if (data.mode !== 'extract') return data.mode
      const cited = data.sources.filter((s) => data.answer.includes('“' + s.quote + '” [' + s.id + ']'))
      const picked = cited
        .slice(0, lines.length)
        .map((s) => s.start)
        .sort((a, b) => a - b)
      return 'Lines ' + picked.join(', ')
    })
  }
  for (const [group, items] of [
    ['Abstention', negatives],
    ['Ambiguity', ambiguous],
  ]) {
    for (const [id, documents, question] of items) {
      await check(group, id, 'Abstain before model', async () => {
        let sent = false
        const data = await run({ question, documents }, async () => {
          sent = true
          return '[]'
        })
        if (sent) return 'Sent to model'
        return data.mode === 'abstained' ? 'Abstain before model' : data.mode
      })
    }
  }
  for (const [id, raw, mode] of guards) {
    await check('Model safeguards', id, mode, async () => {
      let sent = false
      const data = await run(trial, async () => {
        sent = true
        return raw
      })
      if (!sent) return 'Model skipped'
      if (data.mode === 'extract' && (!data.fallback || data.answer !== '“' + trial.documents + '” [1]'))
        return 'Missing fallback'
      if (data.mode === 'synthesis' && data.answer !== 'The trial lasts 14 days. [1]')
        return 'Unverified claim'
      return data.mode
    })
  }
  for (const [id, documents, question, start, end] of citations) {
    await check('Citations', id, 'Exact lines ' + start + '–' + end, async () => {
      const data = await run({ documents, question })
      const source = data.sources[0]
      if (data.sources.length !== 1 || !data.answer.includes('[1]')) return 'Wrong source count'
      const lines = documents.replaceAll('\r\n', '\n').split('\n')
      if (source.quote !== lines.slice(start - 1, end).join('\n')) return 'Changed excerpt'
      return 'Exact lines ' + source.start + '–' + source.end
    })
  }
  return {
    description:
      'Synthetic policy questions test first cited lines, missing facts, conflicting rules and model replies with invalid evidence.',
    targets: { Retrieval: 0.9, Abstention: 1, Ambiguity: 1, Citations: 1, 'Model safeguards': 1 },
    checks,
  }
}
