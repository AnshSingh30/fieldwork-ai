import { examples } from './training.js'

const stop = new Set(
  'a about after all am an and any are as at be before by can cannot could did do does for from get had has have help here how i if in into is it its just like me my need not now of on or our please so some still that the their there this to us very was we what when where why will with would you your'.split(
    ' ',
  ),
)
const aliases = new Map(
  Object.entries({
    invoices: 'invoice',
    charged: 'charge',
    charges: 'charge',
    charging: 'charge',
    payments: 'payment',
    billed: 'billing',
    bill: 'billing',
    refunds: 'refund',
    cancelled: 'cancel',
    canceled: 'cancel',
    cancellation: 'cancel',
    users: 'user',
    permissions: 'permission',
    invitation: 'invite',
    accounts: 'account',
    requests: 'request',
    reports: 'report',
    errors: 'error',
    crashing: 'crash',
    crashed: 'crash',
    crashes: 'crash',
    fails: 'fail',
    failed: 'fail',
    failing: 'fail',
    passwords: 'password',
    signin: 'login',
    '2fa': 'mfa',
    syncing: 'sync',
    exports: 'export',
    uploads: 'upload',
    downloads: 'download',
    workflows: 'workflow',
    integrations: 'integration',
    timeouts: 'timeout',
    requested: 'request',
    improvements: 'improvement',
    memberships: 'membership',
    invites: 'invite',
    documents: 'files',
    loading: 'load',
    erase: 'delete',
    erased: 'delete',
    deleted: 'delete',
    slowest: 'slow',
    slower: 'slow',
    hacked: 'compromised',
    unavailable: 'down',
  }),
)

function terms(text) {
  const words =
    text
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\b(?:log(?:ging)?|sign)(?: |-)in\b/g, 'login')
      .replace(/\blog into\b/g, 'login')
      .replace(/\btim(?:es?|ed|ing)[ -]out\b/g, 'timeout')
      .match(/[a-z0-9]+/g) ?? []
  return [...new Set(words.filter((w) => w.length > 1 && !stop.has(w)).map((w) => aliases.get(w) || w))]
}

function unit(vector) {
  let sum = 0
  for (const value of vector.values()) sum += value ** 2
  const length = Math.sqrt(sum) || 1
  return new Map(Array.from(vector, ([term, weight]) => [term, weight / length]))
}

// Rocchio classifier. Learn one normalized centroid per team using binary TF-IDF.
function train(corpus) {
  const docs = Object.entries(corpus).flatMap(([label, rows]) =>
    rows.map((row) => ({ label, tokens: terms(row) })),
  )
  const frequency = new Map()
  for (const { tokens } of docs) {
    for (const term of tokens) frequency.set(term, (frequency.get(term) || 0) + 1)
  }
  const idf = new Map(
    Array.from(frequency, ([term, n]) => [term, 1 + Math.log((docs.length + 1) / (n + 1))]),
  )
  const encode = (tokens) => unit(new Map(tokens.filter((t) => idf.has(t)).map((t) => [t, idf.get(t)])))
  const sums = new Map()
  for (const { label, tokens } of docs) {
    if (!sums.has(label)) sums.set(label, new Map())
    const sum = sums.get(label)
    for (const [term, weight] of encode(tokens)) sum.set(term, (sum.get(term) || 0) + weight)
  }
  const centroids = Array.from(sums, ([label, sum]) => [label, unit(sum)])
  return (text) => {
    const tokens = terms(text)
    const query = encode(tokens)
    const ranked = centroids
      .map(([label, centroid]) => {
        const contributions = Array.from(query, ([term, value]) => [
          term,
          value * (centroid.get(term) || 0),
        ])
          .filter(([, score]) => score > 0)
          .sort((a, b) => b[1] - a[1])
        return {
          label,
          score: contributions.reduce((sum, [, value]) => sum + value, 0),
          evidence: contributions.slice(0, 5).map(([term]) => term),
        }
      })
      .sort((a, b) => b.score - a.score)
    const [first, second] = ranked
    // Similarity is not a probability. Reject weak, poorly covered and tied predictions.
    let rejection = ''
    if (query.size === 0 || first.evidence.every((term) => generic.has(term))) {
      rejection = 'No specific support topic was recognized.'
    } else if (query.size / Math.max(tokens.length, 1) < 0.12) {
      rejection = 'Too little of the message overlaps with the training vocabulary.'
    } else if (first.score < 0.105) {
      rejection = 'The closest team match is weak.'
    } else if (first.score - second.score < 0.06) {
      rejection = 'Two teams have similar matching scores.'
    }
    return {
      accepted: !rejection,
      rejection,
      ranked: ranked.slice(0, 2),
      matched: query.size,
      total: tokens.length,
    }
  }
}

const generic = new Set([
  'account',
  'user',
  'team',
  'data',
  'request',
  'error',
  'report',
  'app',
  'access',
  'workspace',
  'email',
  'question',
  'available',
  'new',
  'change',
  'status',
  'project',
  'projects',
  'time',
  'customer',
  'link',
  'page',
  'last',
  'back',
  'need',
  'support',
  'use',
  'someone',
  'people',
  'work',
  'getting',
  'received',
  'service',
])

const score = train(examples)

// Detect separate intents before assigning a queue, including when one dominates the full ticket.
export function classify(text) {
  const model = score(text)
  const topics = new Set()
  for (const part of text.split(/[.!?;]+\s*|\b(?:and|also|plus|separately)\b/i)) {
    if (!part.trim()) continue
    const clause = score(part)
    if (clause.accepted) topics.add(clause.ranked[0].label)
    if (topics.size > 1) {
      model.accepted = false
      model.rejection =
        'Separate requests point to different teams. Split the ticket before assigning it.'
      break
    }
  }
  return model
}
