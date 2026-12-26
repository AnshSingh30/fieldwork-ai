# Atlas

Atlas helps a reviewer locate the exact lines in English policy documents, handbooks and operating procedures that support an answer. The default mode returns quoted passages. An optional language model can select shorter sentences, each checked against its cited source.

## Try a review

Start Fieldwork with `npm start` from the repository root and open Atlas. The sample asks when travel expenses are due and who approves them. Expand both source passages to verify the deadline and approver. Ask “How many vacation days do interns receive?” to see an abstention.

Paste plain text or Markdown, separating passages with blank lines. Use headings such as `# Operations manual` to identify sources. Import up to ten UTF-8 text or Markdown files at once. Import replaces the untouched example and appends to edited content. File names become headings. Line numbers count from one in the combined text area, including headings and blank lines. PDF, image and Word parsing are outside this release.

If Atlas highlights conflicting evidence, compare the passages and specify a plan, region or team in the next question. If it reports missing terms, try the vocabulary used in the document. Unmatched terms can appear in their normalized form.

## Run independently

From this directory, use Node.js 24 and run `node --test`. An ES module can call the engine directly.

```js
import { run } from './engine.js'

const result = await run({
  question: 'Who approves expense reports?',
  documents: '# Handbook\nManagers approve expense reports.',
})
console.log(result.answer, result.sources)
```

An optional second argument accepts an async function taking system and user strings and returning model output as text. Input validation raises `TypeError`. Transport errors propagate so callers can report a failed provider request accurately.

## How evidence is selected

1. Build a separate index per request. Bound the input to 60,000 characters, 600 passages, lines up to 1,200 characters and a 400-character question. Split up to four related question clauses.
2. Normalize Unicode, case and common English word variants. Rank each clause with BM25 using k1 = 1.2 and b = 0.75. Heading hits contribute 0.45 to term frequency. Adjacent terms and shared context add weight.
3. Require a body hit and evidence for each clause within its own passage. Preserve identifiers and qualifiers. A recipient can be implied by “goes to” or similar language. Look for expected time, duration or price information when applicable.
4. Abstain before contacting the model if a clause lacks support. If plausible matches differ in numbers, polarity or approver, surface both for comparison. These checks are conservative heuristics. Term overlap measures retrieval, not confidence in the answer.
5. In local mode, quote the first supported match for each clause and show related passages for review. In model mode, send the question and only supported excerpts. An empty JSON array indicates abstention. Reject invalid citation IDs, incomplete or edited sentences, irrelevant claims and missing answers to any clause. On rejection, fall back to the original extracts. Exact sentence comparison normalizes whitespace.

## Evaluation

The 51 fixed synthetic cases in [eval.js](./eval.js) cover fictional retail, workplace and service policies. Model checks use controlled replies. The answer key identifies the expected line starts, including both lines for a two-part question. Missing evidence and conflicts must prevent a model call. Citation checks compare line ranges and exact text, including indentation. The test suite enforces every group target.

| Group | Original engine | Revised engine | Minimum |
| --- | ---: | ---: | ---: |
| Retrieval | 21/22 | 22/22 | 90% |
| Abstention | 6/11 | 11/11 | 100% |
| Ambiguity | 1/4 | 4/4 | 100% |
| Citations | 3/4 | 4/4 | 100% |
| Model safeguards | 6/10 | 10/10 | 100% |
| Total | 37/51 | 51/51 | Per group |

These are development regression checks. They do not estimate accuracy on unseen documents. Before rollout, test held-out questions from the target organization and instrument missed answers, incorrect citations, unsupported claims and unnecessary abstentions. Test the actual configured model separately. Paraphrases, uncommon variants and source-specific date formats can trigger false abstentions. Textual agreement cannot ensure a source is trustworthy, current or complete. A selected sentence can omit an exception elsewhere. Review the original document before decisions with material consequences.

The engine keeps no durable index. In server mode the full input reaches the application server. With a provider configured, relevant excerpts and the question may also leave that server. Review host and provider retention settings, restrict access to authorized reviewers, and keep private material out of sample data and evaluation fixtures.
