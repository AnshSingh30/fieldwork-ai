import { classify } from './model.js'

const queues = {
  billing: {
    name: 'Billing',
    action:
      'Check the subscription and settled transactions. Verify authorization before changing charges.',
    reply:
      'Thanks for flagging this billing question. Could you share the invoice reference or approximate transaction date if you haven’t already? Please leave out full card numbers and bank details.',
  },
  access: {
    name: 'Account access',
    action:
      'Confirm identity through the approved channel. Check sign-in events, roles and invitation status.',
    reply:
      'Sorry you’re having trouble getting access. Could you tell us which step is failing and what message you see? Please don’t send passwords, recovery codes or sign-in links.',
  },
  reliability: {
    name: 'Reliability',
    action:
      'Check current incidents, affected components and scope. Record the first failure time before escalating.',
    reply:
      'Thanks for reporting the issue. If you haven’t already, please share when it started, including your time zone, and which part of the service is affected. Leave out any sensitive data.',
  },
  privacy: {
    name: 'Trust & privacy',
    action:
      'Limit ticket visibility and follow the privacy escalation procedure. Confirm identity before sharing or removing data.',
    reply:
      'Thank you for bringing this to our attention. To protect your privacy, please don’t send personal documents, passwords or other sensitive details in this thread.',
  },
  product: {
    name: 'Product help',
    action:
      'Check available features and approved documentation. Record unmet needs without promising release dates.',
    reply:
      'Thanks for reaching out. Could you describe the outcome you’re looking for and the steps you’ve tried so far? That will help us identify the most useful guidance.',
  },
  general: {
    name: 'Manual triage',
    action:
      'Read the complete ticket and confirm the category and impact with a support lead before assigning it.',
    reply:
      'Thanks for getting in touch. Could you share a little more about what you were trying to do and what happened instead? Please leave out private information.',
  },
}

// These high-cost incidents deliberately favor review over suppression.
const exposureSignals = [
  /\b(?:data breach|unauthori[sz]ed (?:access|login|sign[ -]?in)|suspicious (?:login|sign[ -]?in)|account takeover)\b/i,
  /\b(?:accounts?|credentials?|passwords?) (?:was |is |has been |got |have been )?(?:compromised|hacked|stolen|leaked)\b/i,
  /\b(?:took over|taken over|hacked|broke into|accessed|stole) (?:my|our) accounts?\b/i,
  /\b(?:private|personal|sensitive|customer|client) (?:data|files?|records?|information|documents?) (?:was |is |were |are |has been |have been )?(?:visible|exposed|leaked|published|stolen)\b/i,
  /\b(?:another|other|someone else's) (?:(?:customer|user|client|company|person)s?'?s? )?(?:(?:private|sensitive|personal) )?(?:data|files?|invoices?|records?|accounts?|documents?|details)\b/i,
  /\b(?:login|sign[ -]?in|device|session)\b[^.!?;]{0,75}\b(?:do not|don't|did not|didn't|cannot|can't) (?:recogni[sz]e|authori[sz]e|initiate)\b/i,
  /\b(?:unrecogni[sz]ed|unfamiliar|unknown) (?:device|login|sign[ -]?in|session)\b/i,
]

const outageSignals = [
  /\b(?:data loss|lost all (?:our |my )?data|(?:major|complete|global|total|widespread) outage)\b/i,
  /\b(?:production|site|service|platform|api) (?:is |has been |went |remains )?(?:completely |fully )?(?:down|offline|unreachable|unavailable)\b/i,
  /\b(?:all users|everyone|entire (?:team|company|organization)|whole (?:team|company|organization)) [^.!?;]{0,40}\b(?:locked out|blocked|cannot|can't|unable)\b/i,
  /\b(?:nobody|no one)\b[^.!?;]{0,45}\bcan (?:log[ -]?in|sign[ -]?in|access|use|connect)\b/i,
  /\b(?:unavailable|down|offline|blocked) for (?:everyone|all users)\b/i,
]

const doubleCharge =
  /\b(?:duplicate (?:charges?|payments?)|double[ -](?:billed|charged)|(?:charged|billed|debited)(?: me| us| my card| our card)? twice|same amount appeared twice)\b/i
const urgencySignals = [
  doubleCharge,
  /\b(?:locked out|blocked|urgent|outage|unavailable|billing error|app is down)\b/i,
  /\b(?:cannot|can't|unable to) (?:log[ -]?in|sign[ -]?in)\b/i,
]

// Suppress only an immediately negated priority cue. Keep independent clauses intact.
function hasSignal(text, pattern) {
  for (const match of text.matchAll(new RegExp(pattern.source, 'gi'))) {
    const before = text.slice(Math.max(0, match.index - 45), match.index)
    if (
      !/\b(?:not|no|never|isn't|wasn't|aren't|weren't|without|didn't)(?: (?:a|an|any|longer|signs of|evidence of))? $/i.test(
        before,
      )
    )
      return true
  }
  return false
}

function prioritize(text, impact) {
  if (exposureSignals.some((pattern) => pattern.test(text))) {
    return {
      priority: 'P1',
      reason: 'Possible exposure or account compromise. Escalate for immediate verification.',
      override: 'privacy',
    }
  }
  if (impact === 'all')
    return { priority: 'P1', reason: 'The operator marked the whole organization as blocked.' }
  if (outageSignals.some((pattern) => hasSignal(text, pattern))) {
    return {
      priority: 'P1',
      reason: 'The ticket suggests a major disruption or data loss. Verify scope immediately.',
    }
  }
  if (impact === 'team' || impact === 'blocked')
    return { priority: 'P2', reason: 'The operator reported blocked work or multiple people affected.' }
  if (urgencySignals.some((pattern) => hasSignal(text, pattern))) {
    return { priority: 'P2', reason: 'The ticket suggests a time-sensitive issue. Confirm the impact.' }
  }
  return { priority: 'P3', reason: 'No urgent signal detected. Confirm impact during review.' }
}

function chooseTemplate(label, text) {
  if (label === 'billing' && hasSignal(text, doubleCharge)) {
    return 'I’m sorry the charge appears twice. Could you confirm whether both entries have posted or one is still pending? If available, please include the invoice reference. Leave out card numbers and bank details.'
  }
  return queues[label].reply
}

// Approve the complete reply, not just a set of prohibited phrases. The provider can
// vary the greeting, but cannot introduce a new request, alter warnings or echo user input.
const openings = [
  'Thanks for reaching out.',
  'Thank you for contacting support.',
  'Thanks for bringing this to our attention.',
  'Thanks for getting in touch.',
]

async function refine(draft, generate) {
  const body = draft.slice(draft.indexOf('. ') + 2)
  const options = openings.map((greeting) => greeting + ' ' + body)
  const fallback = { draft, source: 'Local template · rewrite rejected' }
  try {
    const candidate = await generate(
      'Choose the most suitable approved greeting for this support message. Replace only the first sentence with exactly one of these greetings and copy the rest unchanged. Return the entire reply as plain text. Approved greetings: ' +
        openings.join(' | '),
      draft,
    )
    if (typeof candidate !== 'string' || candidate.length > 650 || !options.includes(candidate.trim()))
      return fallback
    return { draft: candidate.trim(), source: 'Model-selected greeting' }
  } catch (error) {
    // Preserve explicit cancellations. A provider failure should not disable triage.
    if (error?.name === 'AbortError') throw error
    return { draft, source: 'Local template · provider unavailable' }
  }
}

export async function run(input, generate) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new TypeError('Provide a ticket.')
  const { subject = '', message, impact = 'unknown' } = input
  if (typeof message !== 'string' || !message.trim() || message.length > 6000)
    throw new TypeError('Enter a message of 1–6,000 characters.')
  if (typeof subject !== 'string' || subject.length > 180)
    throw new TypeError('Keep the subject within 180 characters.')
  if (!['unknown', 'blocked', 'team', 'all'].includes(impact))
    throw new TypeError('Select an impact level.')
  const text = [subject, message]
    .filter(Boolean)
    .join('. ')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
  if (!text || !message.replace(/[\s\u200B-\u200F\u2060\uFEFF]/g, ''))
    throw new TypeError('Enter a visible customer message.')
  const { priority, reason, override } = prioritize(text, impact)
  const model = classify(text)
  const label = override || (model.accepted ? model.ranked[0].label : 'general')
  const queue = queues[label]
  const routing = override ? 'Safety rule' : model.accepted ? 'Text classifier' : 'Insufficient evidence'
  const local = chooseTemplate(label, text)
  const protectedTicket = ['privacy', 'general'].includes(label) || priority === 'P1'
  const { draft, source } =
    generate && !protectedTicket
      ? await refine(local, generate)
      : { draft: local, source: 'Local template' }
  return {
    protectedTicket,
    routingNote: override
      ? 'Potential exposure takes precedence over the classifier.'
      : model.rejection || 'The nearest team met the minimum score, margin and vocabulary coverage.',
    queue: queue.name,
    priority,
    reason,
    routing,
    action: queue.action,
    draft,
    source,
    requiresReview: true,
    model: {
      matched: model.matched,
      total: model.total,
      ranked: model.ranked
        .filter((item) => item.score > 0)
        .map(({ label, score, evidence }) => ({
          name: queues[label].name,
          score: Number(score.toFixed(3)),
          evidence,
        })),
    },
  }
}
