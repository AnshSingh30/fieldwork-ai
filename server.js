import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { run as atlas } from './projects/atlas/engine.js'
import { run as relay } from './projects/relay/engine.js'
import { run as ledger } from './projects/ledger/engine.js'
import { run as bench } from './projects/bench/engine.js'
import { run as pulse } from './projects/pulse/engine.js'

const projects = { atlas, relay, ledger, bench, pulse }
const fields = {
  atlas: ['documents', 'question'],
  relay: ['message', 'subject', 'impact'],
  ledger: ['invoice', 'po', 'policy'],
  pulse: ['series', 'limit'],
  bench: ['cases', 'threshold'],
}
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
function staticFiles() {
  const files = new Map()
  function include(route, path) {
    files.set(route, {
      content: readFileSync(new URL('./' + path, import.meta.url)),
      type: types[path.split('.').pop()],
    })
  }
  include('/', 'public/index.html')
  for (const name of [
    'app.js',
    'art.js',
    'style.css',
    'helpers.js',
    'logo.svg',
    'report.js',
    'runtime.js',
    'scoring.js',
    'scores.js',
  ])
    include('/public/' + name, 'public/' + name)
  for (const id of Object.keys(projects))
    include('/projects/' + id + '/ui.js', 'projects/' + id + '/ui.js')
  include(
    '/sans.woff2',
    'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  )
  include(
    '/mono.woff2',
    'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
  )
  return files
}
export function provider(env, request = fetch) {
  if (!env.MODEL_API_KEY || !env.MODEL_NAME) return null
  const endpoint = new URL(env.MODEL_ENDPOINT || 'https://api.openai.com/v1/chat/completions')
  if (
    endpoint.protocol !== 'https:' &&
    !(endpoint.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname))
  )
    throw Error('Model endpoint requires HTTPS or loopback.')
  if (endpoint.username || endpoint.password || endpoint.hash)
    throw Error('Model URL cannot include credentials or a fragment.')
  return async (system, user, signal) => {
    const response = await request(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([AbortSignal.timeout(25000), ...(signal ? [signal] : [])]),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.MODEL_API_KEY },
      body: JSON.stringify({
        model: env.MODEL_NAME,
        max_completion_tokens: 1200,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw Error('Provider rejected request')
    }
    let size = 0
    const chunks = []
    for await (const part of response.body) {
      size += part.length
      if (size > 262144) throw Error('Provider response too large')
      chunks.push(part)
    }
    const choice = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
      .choices?.[0]
    if (choice?.finish_reason && choice.finish_reason !== 'stop')
      throw Error('Incomplete provider response')
    const answer = choice?.message?.content
    if (typeof answer !== 'string' || !answer.trim() || answer.length > 20000)
      throw Error('No usable response')
    return answer
  }
}

export function makeServer(env = process.env, generate = provider(env)) {
  const assets = staticFiles(),
    buckets = new Map()
  const token = env.FIELDWORK_TOKEN || ''
  const local = ['localhost', '127.0.0.1', '::1'].includes(env.HOST || '127.0.0.1')
  if ((!local || env.NODE_ENV === 'production' || token) && (token.length < 32 || /\s/.test(token)))
    throw Error('Set FIELDWORK_TOKEN to a random token of at least 32 characters without whitespace.')
  const modelQuota = Number(env.FIELDWORK_MODEL_RPM ?? 10)
  if (!Number.isInteger(modelQuota) || modelQuota < 1 || modelQuota > 60)
    throw Error('FIELDWORK_MODEL_RPM must be 1 to 60.')
  let concurrent = 0
  const server = createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
    const path = req.url.split('?')[0]
    const requestId = randomUUID()
    const cancelled = new AbortController()
    res.once('close', () => {
      if (!res.writableFinished) cancelled.abort()
    })
    res.setHeader('X-Request-ID', requestId)
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    res.setHeader('Cache-Control', 'no-store')
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const fail = (code, error) => send(code, { error })
    if (!token && !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.host || ''))
      return fail(403, 'Loopback host required.')
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (path === '/healthz') return send(200, { ok: true })
      if (path === '/api/config') return send(200, { locked: !!token, model: !!generate })
      if (!assets.has(path)) return fail(404, 'Not found.')
      const asset = assets.get(path)
      res.writeHead(200, { 'Content-Type': asset.type })
      return res.end(asset.content)
    }
    const id = path.split('/')[2]
    if (path !== '/api/' + id || !Object.hasOwn(projects, id)) return fail(404, 'Unknown project.')
    if (req.method !== 'POST') return fail(405, 'Use POST.')
    const received = performance.now()
    if (env.FIELDWORK_LOG === '1')
      res.once('finish', () =>
        console.info(
          JSON.stringify({
            requestId,
            project: id,
            status: res.statusCode,
            ms: Math.round(performance.now() - received),
          }),
        ),
      )
    if (
      req.headers['sec-fetch-site'] &&
      !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])
    )
      return fail(403, 'Cross-site request rejected.')
    const ip = req.socket.remoteAddress
    const now = Date.now()
    if (buckets.size >= 1000) {
      for (const [key, entry] of buckets) if (entry.until <= now) buckets.delete(key)
      if (!buckets.has(ip) && buckets.size >= 1000)
        return fail(429, 'Server busy. Try again in a minute.')
    }
    if (!buckets.has(ip) || buckets.get(ip).until <= now)
      buckets.set(ip, { until: now + 60000, count: 0, modelCalls: 0 })
    const bucket = buckets.get(ip)
    function rateLimited() {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.until - Date.now()) / 1000))))
      return fail(429, 'Rate limit reached. Try again shortly.')
    }
    if (++bucket.count > 60) return rateLimited()
    if (token) {
      const actual = Buffer.from(req.headers.authorization || ''),
        expected = Buffer.from('Bearer ' + token)
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
        return fail(401, 'Check your workspace access token.')
    }
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415, 'Send JSON.')
    if (Number(req.headers['content-length']) > 512000) return fail(413, 'Request exceeds 512 KB.')
    if (concurrent >= 12) return fail(503, 'Server busy. Try again soon.')
    concurrent++
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 512000) return fail(413, 'Request exceeds 512 KB.')
        chunks.push(chunk)
      }
      let data
      try {
        data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
      } catch {
        return fail(400, 'Invalid JSON.')
      }
      if (
        !data?.input ||
        typeof data.input !== 'object' ||
        Array.isArray(data.input) ||
        Object.values(data.input).some((v) => typeof v !== 'string')
      )
        return fail(400, 'Provide an input object with string fields.')
      if (
        Object.keys(data).some((k) => k !== 'model' && k !== 'input') ||
        Object.keys(data.input).some((k) => !fields[id].includes(k)) ||
        (Object.hasOwn(data, 'model') && typeof data.model !== 'boolean')
      )
        return fail(400, 'Check field names and use a boolean for model.')
      if (data.model === true && (!generate || id === 'pulse'))
        return fail(400, 'Model assistance unavailable.')
      if (data.model === true && ++bucket.modelCalls > modelQuota) return rateLimited()
      let usedModel = false
      const callModel =
        data.model === true
          ? async (...args) => {
              usedModel = true
              try {
                return await generate(...args, cancelled.signal)
              } catch {
                throw Error('MODEL_UNAVAILABLE')
              }
            }
          : null
      const start = performance.now()
      const result = await projects[id](data.input, callModel)
      if (cancelled.signal.aborted) return
      send(200, { result, usedModel, ms: Math.round((performance.now() - start) * 10) / 10 })
    } catch (error) {
      if (cancelled.signal.aborted) return
      if (error.message === 'MODEL_UNAVAILABLE') fail(502, 'Model unavailable. Try running locally.')
      else if (error instanceof TypeError) fail(422, error.message)
      else fail(500, 'The project could not finish the run.')
    } finally {
      concurrent--
    }
  })
  server.maxRequestsPerSocket = 250
  return server
}
if (import.meta.main) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 4317)
  const server = makeServer().listen(port, host, () =>
    console.log(`Fieldwork listening on http://${host}:${port}`),
  )
  for (const event of ['SIGINT', 'SIGTERM'])
    process.once(event, () => {
      server.close()
      setTimeout(() => server.closeAllConnections(), 30000).unref()
    })
}
