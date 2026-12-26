import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import assert from 'node:assert/strict'

// Publish only the browser runtime. Server code, local settings and tests stay out.
function copy(src, dest = src) {
  mkdirSync(dirname('dist/' + dest), { recursive: true })
  copyFileSync(src, 'dist/' + dest)
}
for (const file of [
  'app.js',
  'art.js',
  'helpers.js',
  'logo.svg',
  'style.css',
  'runtime.js',
  'worker.js',
  'scoring.js',
  'scores.js',
  'report.js',
])
  copy('public/' + file)
const page = readFileSync('public/index.html', 'utf8')
  .replace('<html lang="en">', '<html lang="en" data-browser-only>')
  .replace(
    '<head>',
    `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'">
    <meta name="referrer" content="no-referrer">`,
  )
assert.match(page, /data-browser-only/)
writeFileSync('dist/index.html', page)
for (const [family, source, target] of [
  ['@fontsource-variable/dm-sans', 'dm-sans-latin-wght-normal', 'sans'],
  ['@fontsource/ibm-plex-mono', 'ibm-plex-mono-latin-400-normal', 'mono'],
]) {
  copy('node_modules/' + family + '/files/' + source + '.woff2', target + '.woff2')
  copy('node_modules/' + family + '/LICENSE', target + '-LICENSE.txt')
}
copy('projects/relay/model.js')
copy('projects/relay/training.js')
for (const id of ['atlas', 'relay', 'ledger', 'pulse', 'bench']) {
  const dir = 'projects/' + id + '/'
  copy(dir + 'eval.js')
  copy(dir + 'engine.js')
  copy(dir + 'ui.js')
  const { sample, result } = await import('../dist/' + dir + 'ui.js')
  const { run } = await import('../dist/' + dir + 'engine.js')
  assert.ok(result(await run(sample, null)).length > 100)
  console.log(id + ' browser example passed')
}
