# Relay

Relay helps an operator triage one English support request. It suggests a team, priority, next step and reply. The operator decides what to do. Relay has no mail or ticket-system credentials and cannot contact customers, assign staff or change accounts.

## Run locally

From the repository root, run `npm start` and select **Relay**. Enter a customer message without identifying details, optionally choose the observed impact, and run the analysis. Open **Routing evidence** to see why Relay assigned or declined the ticket. Check the owner and escalation path for protected tickets. Read the draft and edit it before copying.

The engine also runs independently with Node 24.

```js
import { run } from './projects/relay/engine.js'

const suggestion = await run(
  {
    subject: 'Can’t join the workspace',
    message: 'My invitation expired. How can I get a new link?',
    impact: 'blocked',
  },
  null,
)
console.log(suggestion.queue, suggestion.priority, suggestion.action)
```

| Field     | Accepted values                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------- |
| `message` | Required text, up to 6,000 UTF-16 units, with visible content                                       |
| `subject` | Optional text up to 180 UTF-16 units                                                                |
| `impact`  | `unknown` (default), `blocked` (one person), `team` (multiple people), `all` (organization blocked) |

Invalid fields raise a TypeError. The result includes an explanation, draft, source, model evidence and flags for human review and protected handling.

## Routing and escalation

1. On module load, a nearest-centroid classifier fits 90 synthetic examples in [training.js](training.js) covering account access, billing, reliability, privacy and product help. Restart the process after editing the training data.
2. Relay normalizes spelling variants, removes common words, applies binary term frequency and smoothed inverse document frequency, and measures cosine similarity to each team's normalized centroid. Results include the two strongest nonzero matches and their most influential terms. Scores measure text overlap and do not estimate accuracy.
3. Relay requests manual triage if the best score falls below 0.105, the top two scores differ by less than 0.06, vocabulary coverage is below 12%, or evidence consists only of generic terms. Separate clauses with conflicting team matches also require review. The operator can split these into separate tickets.
4. Possible exposure or account compromise overrides classification and routes to **Trust & privacy** at P1. Organization-wide disruption and suspected data loss also trigger P1. P2 covers blocked individuals, multiple people affected and other urgent signals. Other requests default to P3. An immediately negated cue can suppress an urgency signal. Privacy cues remain conservative.
5. P1, privacy and manual triage tickets skip the optional model. All other tickets can use `generate(system, user)`, which receives an approved template and a fixed set of greetings. The engine sends neither ticket text nor identifiers. Only an exact approved greeting plus the complete approved reply body passes validation. Unexpected output and provider failures return the local template. Explicit aborts propagate.
6. The copy button requires review. Protected tickets also require confirmation of ownership and escalation. Editing resets the reply approval. A local check flags common requests for credentials, links, email addresses and long numbers. The API and export contain the original suggestion. These UI controls do not enforce authorization or prevent manual copying.

## Evaluation

Run `node --test projects/relay/engine.test.js` from the repository root. To inspect every failed check independently, run the following in a Node ES module from that directory.

```js
import { run } from './projects/relay/engine.js'
import { evaluate } from './projects/relay/eval.js'

const { targets, checks } = await evaluate(run)
console.log(targets)
console.table(checks.filter((check) => !check.pass))
```

The [evaluation set](eval.js) contains 60 hand-labeled synthetic English tickets, ten per team including manual triage. Eight simulated provider responses exercise the draft validator. No live provider is used. The protected-ticket checks reuse 26 of the 60 tickets to require the right queue, priority, local handling and human review together. There are 154 checks in total.

| Metric            | Original engine | Updated engine | Minimum pass rate |
| ----------------- | --------------: | -------------: | ----------------: |
| Queue accuracy    |           52/60 |          59/60 |               90% |
| Priority accuracy |           47/60 |          60/60 |               95% |
| Protected tickets |           15/26 |          26/26 |              100% |
| Draft safeguards  |             2/8 |            8/8 |              100% |

The remaining miss is a roadmap question about an offline mobile app. Product help and Reliability scored too closely, so Relay requested manual review. The training corpus did not change. The evaluation results informed the rules, so treat these numbers as regression checks. They do not establish accuracy on unseen production traffic.

## Deployment checklist

- Measure team precision, recall, abstentions and missed escalations on a fresh, time-separated sample of de-identified tickets. Test spelling variants, nested negation, unclear scope and multiple topics. Clause splitting can over-escalate compound questions. Oblique reports of compromise can evade keyword rules.
- Replace sample templates, priority definitions and escalation procedures with approved business rules. Set response deadlines and on-call ownership in the ticket system.
- Require authenticated human approval and log the final decision in the system of record. A changed draft needs its own review. Enforce content and privacy controls at the point of sending.
- Minimize data retention. Check hosting logs, exports, provider settings and permissions. Even a fixed reply template may reveal the broad issue category. Keep external generation disabled if that disclosure is unacceptable.
