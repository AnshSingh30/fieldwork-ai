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
      .replace(/\btimes? out\b/g, 'timeout')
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
    const ambiguous =
      first.evidence.length === 1 &&
      [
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
      ].includes(first.evidence[0])
    const accepted =
      !ambiguous &&
      first.score >= 0.105 &&
      first.score - second.score >= 0.06 &&
      query.size / Math.max(tokens.length, 1) >= 0.12
    return { accepted, ranked: ranked.slice(0, 2), matched: query.size, total: tokens.length }
  }
}

export const classify = train(examples)
