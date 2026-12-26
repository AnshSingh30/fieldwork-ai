# Atlas

Find the section of a handbook, runbook, or product specification that answers a question. Each match includes its source heading and one-based line range. The default mode quotes text directly. With a connected language model, Atlas can draft an answer from the best passages.

## Try it

From the repository root, run `npm start` and open Atlas. The fictional travel policy example asks when to file expenses and who approves them. Open both cited sources to verify the deadline and approver. Change the question to “How many vacation days do interns receive?” to see an abstention.

For your own search, replace the sample with plain text or Markdown. Separate passages with blank lines. Add a heading such as `# Operations manual` above each document. The file picker appends up to ten UTF-8 text files at a time, with file names as headings. Clear the sample first to search just the new files. Line numbers refer to the combined text area. PDF, image and Word parsing are outside this release.

## Use the engine independently

From this directory, run `node --test` with Node.js 24. To invoke the engine directly from an ES module:

```js
import { run } from './engine.js';

const result = await run({
  question: 'Who approves expense reports?',
  documents: '# Handbook\nManagers approve expense reports.',
});
console.log(result.answer, result.sources);
```

The optional second argument is an async function accepting system and user strings and returning model output as text. Input validation raises `TypeError`. Provider transport errors propagate to the caller.

## Retrieval and review

1. Build a fresh index for each request. Limit the combined text to 60,000 characters, 600 passages, and lines of up to 1,200 characters. Limit the question to 400 characters.
2. Normalize Unicode and case, remove common English words, and simplify common plural forms. Rank with BM25 using k1 = 1.2 and b = 0.75. Heading hits contribute 0.45 to term frequency. Every candidate needs a body hit and at least 40% of distinct query terms.
3. Keep up to three distinct passages. If they collectively cover less than 66% of the query terms, abstain without contacting a model. These thresholds are heuristics. The counts measure lexical overlap, not answer accuracy.
4. In extract mode, quote up to two top matches and expose the complete shortlist. In synthesis mode, share only the question and shortlisted passage texts with the generator. An empty JSON array means the model abstained. Malformed output, invalid citation IDs, unsupported digit sequences or low lexical overlap trigger a fallback to exact extracts.

The web app sends the full input to its server even in extract mode. The engine keeps no durable index. For sensitive data, review the server and provider retention policies before use.

## Before deployment

Benchmark representative questions, paraphrases, conflicting policies and unanswerable queries. Track retrieval recall at three, unsupported-claim rate and false abstentions separately. A lexical match can miss synonyms or retrieve a related passage that omits the answer. Citation checks cannot verify entailment, resolve conflicts or prevent all prompt injection. Review high-impact decisions against the original documents. Add access control before introducing shared document storage.
