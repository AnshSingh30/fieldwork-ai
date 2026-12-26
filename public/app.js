import { plate, landscape } from './art.js'
import { esc, saveJson } from './helpers.js'
import { background } from './runtime.js'
let pageController
const catalog = [
  [
    'atlas',
    'Atlas',
    'Document Q&A',
    'Ask questions across documents and trace each answer to its source.',
    'Ask question',
    'BM25 retrieval',
    'Add a policy or handbook and ask a specific question. Atlas ranks passages by keyword relevance and checks how many question terms the passages cover. It returns quoted passages and line numbers or declines to answer.',
    'The model receives your question and selected excerpts to select complete source sentences. Review the surrounding text for exceptions.',
  ],
  [
    'relay',
    'Relay',
    'Support triage',
    'Route support tickets, flag urgent issues and draft replies for review.',
    'Triage ticket',
    'Text classification',
    'Relay compares a ticket with examples in each support queue using TF-IDF and cosine similarity. Impact rules take priority. Review low-confidence routes manually. Its training set consists of synthetic tickets.',
    'Only a standard reply template is sent to choose an approved greeting. Urgent P1, privacy and uncertain cases skip the model.',
  ],
  [
    'ledger',
    'Ledger',
    'Invoice matching',
    'Compare invoices with purchase orders and catch billing discrepancies.',
    'Compare documents',
    'Field extraction',
    'Paste the text of an invoice and its order. Ledger compares recognized fields, checks line items by SKU and calculates differences in cents. Review any missing fields and check the originals. It cannot approve payments.',
    'Document text may be sent for missing fields. Model suggestions are flagged for review.',
  ],
  [
    'pulse',
    'Pulse',
    'Anomaly detection',
    'Spot unexpected shifts in daily metrics and forecast the next day.',
    'Analyze series',
    'Time series',
    'Import a daily CSV for a metric like orders or service traffic. Pulse learns weekday patterns and a trend from up to eight prior weeks. It scores each new value against a robust range and compares error with a weekly baseline. Optional labels are used only in the backtest. Seasonality changes and holidays may trigger false alerts.',
    'Pulse runs entirely on the Fieldwork server.',
  ],
  [
    'bench',
    'Bench',
    'LLM evaluation',
    'Compare two sets of AI responses and catch regressions before release.',
    'Evaluate responses',
    'Regression testing',
    'Give each example a prompt, two responses and a grading rule. Bench checks phrase lists, exact text or structured JSON. A release needs the selected pass rate with no regressions or critical failures. These checks cannot establish factual correctness.',
    'The model can summarize up to five failed cases. Its advice never changes the release decision.',
  ],
].map(([id, name, category, description, action, method, how, privacy], i) => ({
  id,
  name,
  category,
  description,
  action,
  method,
  how,
  privacy,
  num: '0' + (i + 1),
}))
const $ = (selector) => document.querySelector(selector)
const root = $('#main')
const icon = (d) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const arrow = icon('M5 19 19 5M5 5h14v14')
const repo = 'https://github.com/AnshSingh30/fieldwork-ai'
const get = (id) => catalog.find((p) => p.id === id)
const historyKey = 'fieldwork.activity.v1'
let layout = 'grid',
  key = '',
  epoch = 0
const browserOnly = document.documentElement.hasAttribute('data-browser-only')
const privacyNote = (p) =>
  browserOnly ? 'All processing stays in this browser. No data is sent to a model provider.' : p.privacy
let config = {}
if (!browserOnly)
  try {
    config = await (await fetch('/api/config')).json()
  } catch {
    config = {}
  }
function history() {
  try {
    return JSON.parse(localStorage.getItem(historyKey) || '[]').filter((row) => get(row.id))
  } catch {
    return []
  }
}
function record(row) {
  try {
    localStorage.setItem(historyKey, JSON.stringify([row, ...history()].slice(0, 50)))
  } catch {}
}
function cards() {
  root.innerHTML = `<div class="hero">
    <div class="intro"><div class="eyebrow"><i></i> Applied AI collection</div>
    <h1>AI Engineering Lab<span>.</span></h1>
    <p>Five working AI projects for everyday problems. Try the examples or run them on your own data.</p></div>
    ${landscape()}</div>
    <div class="toolbar"><h2>All projects <small id="number">5</small></h2>
    <div class="tools"><label class="search">${icon('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6')}<input type="search" placeholder="Search projects" aria-label="Search projects"></label>
    <div class="toggle"><button aria-label="Grid view" title="Grid view" data-layout="grid">${icon('M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z')}</button><button aria-label="List view" title="List view" data-layout="list">${icon('M3 5h2M9 5h12M3 12h2M9 12h12M3 19h2M9 19h12')}</button></div></div></div>
    <div class="cards">${catalog
      .map(
        (p) => `<a href="#${p.id}" class="card ${p.id}">
    <div class="art"><span class="serial">${p.num}</span>${plate(p.id)}<span class="cross">+</span></div>
    <div class="copy"><div class="category">${p.category}</div><h2>${p.name} ${arrow}</h2>
    <p>${p.description}</p></div></a>`,
      )
      .join('')}</div>
    <p id="empty" hidden>No matching projects. Try a different search.</p>`
  function change(view) {
    layout = view
    $('.cards').classList.toggle('list', view === 'list')
    for (const b of root.querySelectorAll('[data-layout]'))
      b.setAttribute('aria-pressed', b.dataset.layout === view)
  }
  change(layout)
  root.querySelectorAll('[data-layout]').forEach((b) => (b.onclick = () => change(b.dataset.layout)))
  $('input[type=search]').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase()
    let n = 0
    catalog.forEach((p) => {
      const found = [p.name, p.category, p.description, p.method].join(' ').toLowerCase().includes(q)
      $('.card.' + p.id).hidden = !found
      if (found) n++
    })
    $('#number').textContent = n
    $('#empty').hidden = n !== 0
  }
}
const back = `<a class="back" href="#projects">${icon('M20 12H4M11 5l-7 7 7 7')} All projects</a>`
function activity() {
  const rows = history()
  root.innerHTML = `<section class="page">${back}<h1>Run history</h1>
  <p>Up to 50 manual runs on this browser. Only project names, time, engine and duration are saved.</p>
  ${
    rows.length
      ? `<div class="panel scroll"><table><thead><tr><th>Project</th><th>Time</th><th>Engine</th><th>Runtime</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td><a href="#${r.id}">${get(r.id).name} ↗</a></td><td>${esc(new Date(r.time).toLocaleString())}</td><td>${r.model ? 'Model-assisted' : 'Local'}</td><td>${esc(r.ms)} ms</td></tr>`).join('')}</tbody></table></div><button id="clear">Clear history</button>`
      : `<div class="panel"><h3>No runs saved yet</h3><p>Open a project and run an example to see it here.</p><a class="primary" href="#projects">Browse projects →</a></div>`
  }</section>`
  if ($('#clear'))
    $('#clear').onclick = () => {
      if (confirm('Clear run history on this browser?')) {
        localStorage.removeItem(historyKey)
        activity()
      }
    }
}
function guide() {
  root.innerHTML = `<section class="page guide">${back}<h1>Field guide</h1>
  <p>Each project starts with a real run on fictional data. Change the inputs and run it again. Download the JSON report before leaving the page.</p>
  <div class="panel stack"><h2>Choose a project</h2>${catalog.map((p) => `<details class="item"><summary>${p.name} · ${p.category}</summary><p>${p.how}</p><p>${privacyNote(p)}</p><a href="#${p.id}">Open ${p.name} ↗</a></details>`).join('')}</div>
  <div class="panel stack"><h2>Data and models</h2><p>${browserOnly ? 'This public demo runs in your browser. Your input stays on this device.' : 'Local runs use the Fieldwork server. It processes submissions in memory.'} Run history saves timing metadata in this browser. Exports may contain your source text.</p>
  <p>${config.model ? 'Optional model assistance is enabled on this server. Select it for a run only if you can share the indicated data with the configured provider.' : 'No external model is configured. All five projects work without API keys.'} Remove confidential details before testing and verify all outputs.</p>
  <a href="${repo}#readme" target="_blank" rel="noopener">Setup and deployment guide ↗</a></div>
  <div class="panel"><h2>Why these five?</h2><p>We chose recurring tasks with results that a person can check. The selection draws on <a href="https://www.langchain.com/2026-state-of-agent-engineering">LangChain’s engineering survey</a>, <a href="https://cloud.google.com/resources/gen-ai-in-a-snap-back-office-of-the-future">Google Cloud’s back-office use cases</a> and <a href="https://openai.com/business/guides-and-resources/the-state-of-enterprise-ai-2025-report/">OpenAI’s enterprise report</a>.</p></div></section>`
}
async function workspace(p, rev, signal) {
  const ui = await import('../projects/' + p.id + '/ui.js')
  if (rev !== epoch) return
  root.innerHTML = `<section class="page ${p.id}">${back}
  <div class="project-head"><div><div class="category">${p.num} / ${p.category}</div><h1>${p.name}</h1><p>${p.description}</p><a class="test-link" href="#evaluations/${p.id}">View evaluation results ↗</a></div><div class="mini">${plate(p.id)}</div></div>
  <details class="more"><summary>How it works · ${p.method}</summary><p>${p.how}</p><p>${privacyNote(p)}</p><a target="_blank" rel="noopener" href="${repo}/tree/main/projects/${p.id}">View source ↗</a></details>
  <div class="workspace"><div class="panel"><div class="bar"><h2>Input</h2><button id="reset" class="plain">Reset example</button></div><form></form></div>
  <div class="panel output"><div class="bar"><h2>Results</h2><button id="download" class="plain" hidden>↓ Export JSON</button></div>
  <div id="state" role="status"></div><div id="results"></div></div></div></section>`
  const form = $('form'),
    out = $('#results'),
    state = $('#state'),
    download = $('#download')
  let seq = 0,
    task
  signal.addEventListener('abort', () => task?.abort(), { once: true })
  function setup() {
    form.innerHTML = `<div class="stack">${browserOnly ? '<p class="hint">Runs in your browser. Your data stays on this device.</p>' : ''}${ui.editor(ui.sample)}
    ${config.locked ? `<label>Workspace access token<input id="key" type="password" autocomplete="off" value="${esc(key)}" required></label>` : ''}
    ${config.model && p.id !== 'pulse' ? `<label><span><input type="checkbox" id="model"> Use model assistance</span></label><p class="hint">${privacyNote(p)}</p>` : ''}
    <button class="primary" type="submit">${p.action} →</button><div role="alert" class="bad" id="error"></div></div>`
    ui.bind?.(form)
    if (config.locked && !key) state.textContent = 'Enter an access token to run this project.'
    else execute(true)
  }
  form.oninput = () => {
    task?.abort()
    seq++
    form.querySelector('[type=submit]').disabled = false
    $('#error').textContent = ''
    state.textContent = 'Inputs changed. Run again to refresh results.'
    download.hidden = true
    out.replaceChildren()
  }
  async function execute(auto) {
    task?.abort()
    task = new AbortController()
    const active = AbortSignal.any([task.signal, AbortSignal.timeout(32000)])
    const n = ++seq
    const current = () => n === seq && epoch === rev && !signal.aborted
    const submit = form.querySelector('[type=submit]')
    const input = Object.fromEntries(new FormData(form))
    const model = $('#model')?.checked === true
    if (config.locked) key = $('#key').value
    const headers = { 'Content-Type': 'application/json' }
    if (key) headers.Authorization = 'Bearer ' + key
    $('#error').textContent = ''
    download.hidden = true
    submit.disabled = true
    state.textContent = 'Running…'
    out.replaceChildren()
    try {
      let data
      if (browserOnly) {
        data = await background({ id: p.id, input }, active)
      } else {
        const response = await fetch('/api/' + p.id, {
          method: 'POST',
          signal: active,
          headers,
          body: JSON.stringify({ input, model }),
        })
        data = await response.json()
        if (!response.ok) throw Error(data.error)
      }
      if (!current()) return
      const time = Date.now()
      if (!auto) record({ id: p.id, time, model: data.usedModel, ms: data.ms })
      state.textContent = [
        auto ? 'Example' : 'Complete',
        data.usedModel ? 'Model-assisted' : browserOnly ? 'In browser' : 'Local',
        data.ms + ' ms',
      ].join(' · ')
      out.innerHTML = ui.result(data.result)
      ui.bindResult?.(out)
      download.hidden = false
      download.onclick = () => saveJson(p.id + '-' + time + '.json', { project: p.id, time, ...data })
      if (!auto && innerWidth < 800) $('.output').scrollIntoView({ block: 'start' })
    } catch (err) {
      if (current()) {
        state.textContent = 'Run failed.'
        $('#error').textContent = err.message
      }
    } finally {
      if (current()) submit.disabled = false
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    execute(false)
  }
  $('#reset').onclick = setup
  setup()
}
async function render() {
  pageController?.abort()
  pageController = new AbortController()
  const signal = pageController.signal
  const rev = ++epoch
  const id = location.hash.slice(1),
    p = get(id)
  const tab = /^evaluations(?:\/\w+)?$/.test(id)
    ? 'evaluations'
    : ['history', 'guide'].includes(id)
      ? id
      : 'projects'
  document.title =
    (p?.name ||
      {
        projects: 'AI Engineering Lab',
        evaluations: 'Evaluations',
        history: 'Run history',
        guide: 'Guide',
      }[tab]) + ' · Fieldwork'
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.hash === '#' + tab))
  window.scrollTo(0, 0)
  if (tab === 'evaluations') {
    const { show } = await import('./report.js')
    if (!signal.aborted) show(root, id.split('/')[1], catalog, browserOnly, signal)
  } else if (p) await workspace(p, rev, signal)
  else if (tab === 'history') activity()
  else if (tab === 'guide') guide()
  else cards()
}
function navigate() {
  const route = location.hash
  render().catch(() => {
    if (route !== location.hash) return
    root.innerHTML =
      '<section class="page"><h2>Could not load this page</h2><p>Check your connection and try again.</p><button>Reload</button></section>'
    root.querySelector('button').onclick = () => location.reload()
  })
}
window.addEventListener('hashchange', navigate)
navigate()
