# Fieldwork · AI Engineering Lab

[![Fieldwork checks](https://github.com/AnshSingh30/fieldwork-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/AnshSingh30/fieldwork-ai/actions/workflows/ci.yml)

[**Open the live website**](https://anshsingh30.github.io/fieldwork-ai/)

Five working engineering projects share one website and a small HTTP API. Each project has a standalone Node.js engine, sample inputs, a browser workspace and tests. Run every example without an API key.

| Project | Problem | Method | Example result |
| --- | --- | --- | --- |
| [Atlas](projects/atlas) | Find policy answers in internal documents | BM25 search, cited extraction, optional synthesis | Retrieves a deadline and its approver from two sources |
| [Relay](projects/relay) | Triage incoming support tickets | TF-IDF nearest-centroid classifier and priority rules | Routes a duplicate charge to Billing as P2 |
| [Ledger](projects/ledger) | Spot discrepancies before paying a supplier | Text extraction, exact arithmetic and SKU matching | Flags eight excess units and a $256 difference |
| [Pulse](projects/pulse) | Investigate unexpected daily metrics | Robust trend and weekday forecasting | Finds three injected anomalies in 49 scored days |
| [Bench](projects/bench) | Catch AI regressions before release | Paired phrase checks, a CLI gate and optional failure summaries | Blocks a regression despite a 25-point pass-rate gain |

## Quick start

Use Node.js 24.2 or newer with npm.

```sh
git clone https://github.com/AnshSingh30/fieldwork-ai.git
cd fieldwork-ai
npm ci --ignore-scripts
npm test
npm start
```

Open [Fieldwork](http://127.0.0.1:4317). Select a project to run a fictional example. Replace its inputs, run again and export the result as JSON. Review all generated text and flagged decisions before taking action. The local version includes the Node API and optional model integration.

For development, use `npm run dev` for server changes. Restart the server after editing static files, which are read at startup. Use `npm run format` and `npm run check` to keep source formatting consistent.

## Why these five

The selection prioritizes repeatable work, inspectable results and practical ways to test quality. It is an editorial shortlist, not a market-share ranking.

- [LangChain’s agent engineering survey](https://www.langchain.com/2026-state-of-agent-engineering) identifies reliability and evaluation as deployment concerns. Bench makes regressions visible at release time.
- [OpenAI’s enterprise report](https://openai.com/business/guides-and-resources/the-state-of-enterprise-ai-2025-report/) describes the use of internal context, data analysis and repeatable workflows. Atlas and Relay target questions and requests that come up repeatedly.
- [Google Cloud’s back-office examples](https://cloud.google.com/resources/gen-ai-in-a-snap-back-office-of-the-future) describe invoice and purchase order matching. Ledger keeps arithmetic and field comparisons auditable.
- [Google Cloud’s comparison of predictive and generative methods](https://docs.cloud.google.com/docs/ai-ml/generative-ai/generative-ai-or-traditional-ai) informs the choice of a statistical model for Pulse. Its forecasts can be replayed in time order.

## Architecture and API

The browser loads public assets and one project UI module at a time. [server.js](server.js) serves an explicit list of assets, validates JSON requests and dispatches to each project's `run(input, generate)` function. Engines can also be imported from other Node services. No database or background worker is required.

```sh
curl -fsS http://127.0.0.1:4317/api/relay \
  -H 'Content-Type: application/json' \
  -d '{"input":{"subject":"Duplicate payment","message":"I was charged twice for my monthly plan.","impact":"unknown"}}'
```

Send `POST /api/{id}` with an `input` object of strings. The optional boolean `model` defaults to false. The server returns `result`, `usedModel` and processing time `ms`. Errors include a readable `error` field. Access-controlled servers require an `Authorization: Bearer <token>` header.

| ID | Input fields | Constraints |
| --- | --- | --- |
| `atlas` | `documents`, `question` | Plain text or Markdown, 60,000 and 400 characters respectively |
| `relay` | `message`, optional `subject` and `impact` | Up to 6,000 message characters. Impact accepts unknown, blocked, team or all |
| `ledger` | `invoice`, `po` | Two text documents, 24,000 characters each |
| `pulse` | `series`, `limit` | Daily CSV, limit of 3, 4 or 6 |
| `bench` | `cases`, `threshold` | Serialized JSON array or JSONL, pass rate from 0 to 100 |

`GET /healthz` reports liveness. `GET /api/config` exposes only whether authentication and model assistance are available. Requests are capped at 512,000 bytes, 60 posts per socket IP per minute and 12 concurrent submissions per process. Behind a proxy the server sees the proxy IP.

## Optional generation

Set `MODEL_NAME` and `MODEL_API_KEY` in the server environment. `MODEL_ENDPOINT` defaults to the [Chat Completions API](https://developers.openai.com/api/reference/resources/chat) and must be an HTTPS URL or an HTTP loopback URL. Compatible services must accept `max_completion_tokens` and return text in `choices[0].message.content`. The adapter uses a 25-second timeout and refuses redirects.

Model assistance requires explicit selection for each form. A provider may charge for requests and retain data. Atlas can send the question and shortlisted excerpts, Ledger can send both documents, Relay sends only a template, and Bench can send failed cases. Pulse never calls the provider. A configured model is optional and provider tests use simulated responses. Check provider compatibility and data handling before enabling this on sensitive inputs.

## Public website

[GitHub Pages](https://anshsingh30.github.io/fieldwork-ai/) runs all five local engines in the browser. Inputs stay on the visitor's device. The static build has no API access, external generation or provider credentials. Each project has a shareable link, for example [Atlas](https://anshsingh30.github.io/fieldwork-ai/#atlas).

Run `npm run build` to produce `dist/` and smoke-test each bundled example. Serve that directory over HTTP to preview the static site. After checks pass on main, GitHub Actions deploys this directory to Pages.

## Container deployment

Build the image, generate an access token and bind the container to loopback for a staging check. Keep the token in a secret manager when deploying. Enter the same token in the workspace to run projects.

```sh
docker build -t fieldwork:local .
export FIELDWORK_TOKEN="$(openssl rand -hex 32)"
docker run --rm --read-only --cap-drop ALL -p 127.0.0.1:4317:4317 \
  -e FIELDWORK_TOKEN fieldwork:local
```

The image runs as a non-root user. It sets `NODE_ENV=production`, `HOST=0.0.0.0` and `PORT=4317`. Production mode and non-loopback binds require a token with at least 32 non-whitespace characters. The shared token protects project execution. The static UI and health endpoints remain accessible. The [workflow](.github/workflows/ci.yml) checks formatting, runs tests, builds the container and exercises an authenticated API call. Only the static website is published. The workflow does not publish container images or deploy an API.

## Before a public or customer deployment

- Put the app behind TLS, per-user authentication and role-based authorization. Add distributed quotas, request timeouts, cost limits and a provider allowlist.
- Review the reverse proxy and vendor logging settings. The app processes input in memory. The browser keeps the last 50 manual runs as project and timing metadata. Exported reports can include source data.
- Validate the system on representative, approved data. Track retrieval accuracy, urgent-ticket recall, invoice false matches, false alerts and regression coverage. Each project README lists specific limitations.
- Add operational metrics, incident ownership and rollback procedures. Load test the intended workload and isolate CPU-heavy work if needed. Keep human review for customer communication and payments.
- Run a staging trial with the selected model provider before turning assistance on for other users. Verify retention, budget controls and fallback behavior.

The only runtime npm dependencies provide self-hosted DM Sans and IBM Plex Mono typefaces. Both are distributed under the SIL Open Font License.
