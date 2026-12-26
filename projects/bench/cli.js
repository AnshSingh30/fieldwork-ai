import { readFile } from 'node:fs/promises'
import { run } from './engine.js'
try {
  const [, , path, threshold = '90'] = process.argv
  if (!path) throw Error('Usage: node projects/bench/cli.js cases.jsonl [minimumPercent]')
  const report = await run({ cases: await readFile(path, 'utf8'), threshold })
  console.log(JSON.stringify(report, null, 2))
  process.exitCode = report.passed ? 0 : 1
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
