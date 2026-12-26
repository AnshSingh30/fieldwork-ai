# Relay

Triage a single English support request. Relay recommends a team, a priority, a next step and a reply. A human reviews and edits the draft before copying it. Relay has no mail or ticket-system credentials. It cannot message customers, assign staff or apply account changes.

## Run locally

From the repository root, start the site with `npm start` and choose **Relay**. Run this project's suite with `node --test projects/relay/engine.test.js`. The engine also works independently under Node 24.

```js
import { run } from './projects/relay/engine.js';

const suggestion = await run({
  subject: 'Can’t join the workspace',
  message: 'My invitation expired. How can I get a new link?',
  impact: 'blocked'
}, null);
console.log(suggestion.queue, suggestion.priority, suggestion.action);
```

The message must contain 1–6,000 characters. The optional subject accepts up to 180 characters. Impact is one of `unknown` (default), `blocked` (one person), `team` (multiple people), or `all` (organization blocked). Invalid fields throw a TypeError.

## How decisions work

1. On module load, the engine fits a nearest-centroid classifier to 90 synthetic examples covering account access, billing, reliability, privacy, and product help. Edit [training.js](training.js) and restart the process to retrain.
2. The engine normalizes variants, removes common words, applies binary term frequency and smoothed inverse document frequency, and measures cosine similarity to each team's normalized centroid. A result shows the two strongest nonzero matches and their most influential terms.
3. Scores below 0.105, top-two gaps below 0.06, coverage below 12%, or a lone ambiguous word trigger manual triage. These are initial heuristics. Similarity is **not** a calibrated probability.
4. Separate conservative rules flag possible exposure for trust review and elevate major disruptions to P1. P2 covers blocked individuals, multiple people affected or other urgency signals. Remaining tickets default to P3. Operators should verify the facts before taking action.
5. A fixed template supplies the draft. The optional async `generate(system, user)` function can adjust tone using only that template. It receives no ticket text. P1, privacy and uncertain cases skip generation. Malformed model replies revert to a template. Provider exceptions propagate to the host. The format checks cannot guarantee factual or policy correctness.
6. Editing the draft clears the review checkbox. The copy button requires a checked review and a nonblank draft. This is a UI affordance, not an authorization boundary. The API and original export always contain the unreviewed suggestion.

## Before deployment

Measure per-team precision, recall, abstention rate and missed urgent cases using a time-separated, de-identified sample from the intended business. Test varied languages, negation, misspellings and multiple requests. A phrase like “no data loss” can still trigger a P1. Replace the sample templates, priorities and escalation rules with approved procedures. Require authenticated human approval and recorded decisions in the ticket system. Minimize retention of customer data, review the hosting application's logging and export settings, and test any model provider before enabling rewrites.
