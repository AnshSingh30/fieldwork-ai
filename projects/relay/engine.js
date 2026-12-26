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

const exposureSignals = [
  /\b(?:data breach|unauthori[sz]ed access|suspicious login)\b/i,
  /\b(?:account|credentials?) (?:was |is |has been )?(?:compromised|hacked)\b/i,
  /\b(?:private|personal|sensitive|customer) (?:data|files?|records?|information) (?:was |is |were |are )?(?:visible|exposed|leaked)\b/i,
  /\b(?:see|view|access) (?:another|other|someone else['’]s) (?:customers?['’]?s? |users?['’]?s? )?(?:data|files?|invoices?|records?|accounts?)\b/i,
]

const outageSignals = [
  /\b(?:data loss|lost all (?:our |my )?data|major outage|(?:production|site|service) (?:is |went )?down)\b/i,
  /\b(?:all users|everyone|entire (?:team|company|organization)) .{0,35}(?:locked out|blocked|cannot|can['’]t|unable)\b/i,
]

const doubleCharge =
  /\b(?:duplicate (?:charges?|payments?)|(?:charged|billed|debited|same amount appeared) twice)\b/i
const urgencySignals = [
  doubleCharge,
  /\b(?:locked out|blocked|urgent|outage|unavailable|billing error|app is down)\b/i,
  /\b(?:cannot|can['’]t) (?:log|sign) in\b/i,
]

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
  if (outageSignals.some((pattern) => pattern.test(text))) {
    return {
      priority: 'P1',
      reason: 'The ticket suggests a major disruption or data loss. Verify scope immediately.',
    }
  }
  if (impact === 'team' || impact === 'blocked')
    return { priority: 'P2', reason: 'The operator reported blocked work or multiple people affected.' }
  if (urgencySignals.some((pattern) => pattern.test(text))) {
    return { priority: 'P2', reason: 'The ticket suggests a time-sensitive issue. Confirm the impact.' }
  }
  return { priority: 'P3', reason: 'No urgent signal detected. Confirm impact during review.' }
}

function chooseTemplate(label, text) {
  if (label === 'billing' && doubleCharge.test(text)) {
    return 'I’m sorry the charge appears twice. Could you confirm whether both entries have posted or one is still pending? If available, please include the invoice reference. Leave out card numbers and bank details.'
  }
  return queues[label].reply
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
  const text = [subject, message].join(' ').replace(/\s+/g, ' ')
  const { priority, reason, override } = prioritize(text, impact)
  const model = classify(text)
  const label = override || (model.accepted ? model.ranked[0].label : 'general')
  const queue = queues[label]
  const routing = override ? 'Safety rule' : model.accepted ? 'Text classifier' : 'Insufficient evidence'
  let draft = chooseTemplate(label, text)
  let source = 'Local template'
  if (generate && !['privacy', 'general'].includes(label) && priority !== 'P1') {
    // Only send fixed, trusted copy for tone refinement. No customer text leaves this engine.
    const candidate = await generate(
      'Rewrite this support reply in a warm, concise tone. Keep every warning. Never add URLs, promises, actions, deadlines, requests for sensitive information or new facts. Output only the plain text reply.',
      draft,
    )
    if (
      typeof candidate === 'string' &&
      candidate.trim().length >= 30 &&
      candidate.length <= 650 &&
      !/[<>]|https?:|www\./i.test(candidate)
    ) {
      draft = candidate.trim()
      source = 'Model rewrite'
    } else source = 'Local template · rewrite rejected'
  }
  return {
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
