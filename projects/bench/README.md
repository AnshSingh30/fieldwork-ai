# Bench

Compare two sets of AI responses before promoting a model or prompt. Bench scores recorded outputs so it can run in CI without access to a model. The included example improves from 50% to 75% yet loses a previously correct answer.

## Run

Start Fieldwork from the repository root with `npm start` and choose Bench, or use the CLI directly.

```sh
node projects/bench/cli.js projects/bench/example.jsonl 90 > report.json
```

The example intentionally exits with status 1. A passing evaluation exits with 0 and input or file errors exit with 2. Run `node --test projects/bench/engine.test.js` for the engine suite.

## Input

Provide a JSON array or one object per line in UTF-8 JSONL. Each case needs a prompt and two nonempty responses, plus at least one grading rule.

```json
{"prompt":"What is the refund window?","baseline":"30 days","candidate":"You can return it within 30 days.","must":["30 days"],"avoid":["guaranteed"]}
```

The limits are 100 cases, 150,000 characters overall, 3,000 characters per response or prompt and 12 phrases of up to 120 characters per list. The release threshold defaults to 90% in the CLI. Send it as a string in the API.

## Additional grading rules

Use `any` to require one of a list of alternate phrases. Use `exact` for full normalized text. To grade structured responses use `json` alone with the expected parsed JSON value. JSON checks use JavaScript parsing and require exact key sets, value types and array order. Object key order is ignored. Keep JSON values within 20 nesting levels and the safe numeric range. Quote identifiers that need exact decimal fidelity. Duplicate JSON keys follow JavaScript last-key behavior.

Optional case fields include a unique text `id`, a text `category` for grouping, and a boolean `critical`. Any failed critical case blocks release even if both versions failed it. Unknown keys, conflicting rules and duplicate case IDs are rejected.

```json
{"id":"route-1","category":"Routing","critical":true,"prompt":"Route a duplicate charge","baseline":"{}","candidate":"{\"team\":\"Billing\"}","json":{"team":"Billing"}}
```

## Scoring

Text passes through NFKC normalization, lowercasing and whitespace collapse. The matcher checks Unicode letter and digit boundaries around literal phrases. Every required phrase must appear, and no forbidden phrase may appear. A release requires the threshold, zero regressions and zero critical failures. The results show changes by category and allow filtering by outcome. The optional assistant sees up to five failing examples, capped at 12,000 characters, to suggest follow-up checks. Only the deterministic checks decide whether to pass.

## Limits

A response that negates a required statement can still pass. Paraphrases can fail. Add representative examples from real failures, expert review for subjective criteria and separate latency and cost budgets. Keep fixtures and exported reports free of private data. The CLI report includes both response sets.
