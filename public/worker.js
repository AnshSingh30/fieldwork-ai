import { compare, totals } from './scoring.js'

const projects = ['atlas', 'relay', 'ledger', 'pulse', 'bench']
async function replay() {
  const { default: previous } = await import('./scores.js')
  const results = []
  for (const id of projects) {
    const { evaluate } = await import('../projects/' + id + '/eval.js')
    const { run } = await import('../projects/' + id + '/engine.js')
    const saved = previous.projects.find((p) => p.id === id)
    const next = await evaluate(run)
    const before = {
      targets: Object.fromEntries(saved.groups.map((g) => [g.name, g.target])),
      checks: saved.checks.map((c) => ({ ...c, pass: c.oldPass, actual: c.oldActual })),
    }
    results.push(compare(id, before, next))
  }
  return { baseline: previous.baseline, projects: results, ...totals(results) }
}
self.onmessage = async ({ data }) => {
  try {
    if (data.task === 'evaluate') return self.postMessage({ value: await replay() })
    if (!projects.includes(data.id)) throw new TypeError('Unknown project.')
    const { run } = await import('../projects/' + data.id + '/engine.js')
    const start = performance.now()
    const result = await run(data.input, null)
    self.postMessage({
      value: { result, usedModel: false, ms: Math.round((performance.now() - start) * 10) / 10 },
    })
  } catch (err) {
    self.postMessage({
      error:
        err instanceof TypeError && !/import|module/i.test(err.message)
          ? err.message
          : 'Run failed. Refresh to load the latest version.',
    })
  }
}
