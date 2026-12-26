import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeServer, provider } from '../server.js'
import { once } from 'node:events'

async function serve(t, env = {}, generate = null) {
  const app = makeServer(env, generate)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  t.after(() => app.close())
  const url = 'http://127.0.0.1:' + app.address().port
  return (path, body, extra = {}) =>
    fetch(
      url + path,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...extra },
            body: JSON.stringify(body),
          },
    )
}

test('only intended files are reachable', async (t) => {
  const request = await serve(t)
  for (const path of [
    '/',
    '/public/app.js',
    '/public/style.css',
    '/mono.woff2',
    '/sans.woff2',
    '/healthz',
  ]) {
    const res = await request(path)
    assert.equal(res.status, 200)
    assert.ok((await res.arrayBuffer()).byteLength)
  }
  for (const path of ['/.env', '/server.js', '/projects/atlas/engine.js', '/.git/config'])
    assert.equal((await request(path)).status, 404)
})
test('all five UI examples run through the JSON API without a provider', async (t) => {
  const request = await serve(t)
  for (const id of ['atlas', 'relay', 'ledger', 'pulse', 'bench']) {
    const ui = await import('../projects/' + id + '/ui.js')
    const res = await request('/api/' + id, { input: ui.sample })
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.ok(ui.result(data.result).length > 100)
    assert.equal(data.usedModel, false)
    assert.equal((await request('/api/' + id, { input: {} })).status, 422)
  }
})
test('production and non-local binds require access control', async (t) => {
  assert.throws(() => makeServer({ HOST: '0.0.0.0' }), /FIELDWORK_TOKEN/)
  assert.throws(() => makeServer({ NODE_ENV: 'production' }), /FIELDWORK_TOKEN/)
  const token = 'X'.repeat(40)
  const request = await serve(t, { NODE_ENV: 'production', FIELDWORK_TOKEN: token })
  const body = { input: { message: 'My credit card was charged twice.' } }
  assert.equal((await request('/api/relay', body)).status, 401)
  assert.equal((await request('/api/relay', body, { Authorization: 'Bearer ' + token })).status, 200)
  assert.deepEqual(await (await request('/api/config')).json(), { locked: true, model: false })
})
test('rejects unknown routes, invalid content, oversized payloads and cross-site posts', async (t) => {
  const request = await serve(t)
  assert.equal((await request('/api/toString', {})).status, 404)
  assert.equal((await request('/api/atlas', { input: { documents: [] } })).status, 400)
  assert.equal((await request('/api/atlas', {}, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await request('/api/atlas', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await request('/api/atlas', { input: { documents: 'a'.repeat(520000) } })).status, 413)
})
test('provider is opt-in and errors do not expose provider details', async (t) => {
  let count = 0
  const request = await serve(t, {}, async () => {
    count++
    throw Error('private vendor error')
  })
  const { sample } = await import('../projects/bench/ui.js')
  await request('/api/bench', { input: sample })
  assert.equal(count, 0)
  const res = await request('/api/bench', { input: sample, model: true })
  assert.equal(count, 1)
  assert.equal(res.status, 502)
  assert.doesNotMatch(await res.text(), /private vendor/)
})
test('adapter sends server credentials only to configured endpoint and parses completion', async () => {
  const env = { MODEL_API_KEY: 'test', MODEL_NAME: 'fake' }
  assert.throws(() => provider({ ...env, MODEL_ENDPOINT: 'http://example.com' }))
  const generate = provider(env, async (url, options) => {
    assert.equal(url.hostname, 'api.openai.com')
    assert.equal(options.headers.Authorization, 'Bearer test')
    assert.equal(options.redirect, 'error')
    assert.equal(JSON.parse(options.body).messages[1].content, 'question')
    return Response.json({ choices: [{ message: { content: 'response' } }] })
  })
  assert.equal(await generate('system', 'question'), 'response')
})
