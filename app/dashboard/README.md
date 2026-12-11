# CTI Bench Dashboard (`app/dashboard`)

Local web workspace for **CTI Bench**. All workflow logic, validation, and artifact recording remain in the TypeScript app (`app/src/`); this Python server projects run artifacts to the browser and delegates explicit analyst actions to the TypeScript CLI commands.

## Running the server

From `app/`:

```powershell
py -3 -u -m dashboard.server runs/live --host 127.0.0.1 --port 4317
```

Or use the npm script:

```powershell
npm run bench
```

CLI options:

- `run_dir` — path to a run root or single run directory (for example `runs/live`)
- `--run-id` — optional display name (defaults to the directory name)
- `--host` — bind address (default `127.0.0.1`; keep loopback when viewing provider content or using Entra SSO)
- `--port` — bind port (default `4317`)

`dashboard.server` checks `app/node_modules/@github/copilot-sdk` on startup and installs missing `app/package.json` dependencies if needed. No third-party Python packages are required unless optional Microsoft Entra SSO is enabled (`py -3 -m pip install -r dashboard/requirements.txt`).

### Synthetic demo run

```powershell
py -3 -m dashboard.make_demo_run
py -3 -m dashboard.server "$env:TEMP\cti-demo-runs\demo-run" --port 4317
```

## Architecture & key files

| File | Responsibility |
| --- | --- |
| `server.py` | Loopback HTTP server, static assets, `/api/*` read endpoints, and `POST /api/action` command bridge |
| `journey.py` / `model.py` / `scan.py` | Bounded run-folder scanner and JSON projection (memo claims, Seerist lead resolution, verification, and audit lineage) |
| `pipeline_runner.py` | Background runner for `npm run pipeline:run` with live stage status polling and optional `--test` fixture mode |
| `copilot.py` / `settings.py` | Local GitHub Copilot SDK model catalog, per-stage model settings (`<runs-root>/.copilot-settings.json`), and credential status |
| `context_pack.py` | Governed Vestas exposure context cards backing `Implications for Vestas` |
| `source_inspector.py` | Local read-only inspection for Seerist leads, captured articles, and assured source notes |
| `auth.py` / `login.*` | Optional loopback Microsoft Entra public-client authentication and server-assigned roles |
| `page.html` | Single-page application shell with Vestas Sans local fonts and logo assets |
| `design_system.css` | Shared Vestas Weather Window tokens, light/dark themes, and base typography |
| `run_view.css` | Layout and component styles (7-step process bar, Desk & Archive, sticky review bar, memo page, Evidence & Decision Pillar) |
| `run_view.js` | Hash router, role-aware shell, `#/home` Desk & Archive, compact `#/review` header, and Settings controller |
| `run_panes.js` | `#/new` plan drafting, live pipeline telemetry, Step 7 memo reader, hover provenance card, Evidence & Decision Pillar, and Audit pane |

## Routes & surfaces

- `#/home` — **Desk & Archive**: latest lead briefing, Analyst workbench queue (or Stakeholder coverage filters), and searchable archive.
- `#/new` — **New analysis (Gate 1)**: thesis input, AI-drafted research questions and Seerist queries, scope drawer, Vestas relevance toggle, and **Approve plan & generate memo**.
- `#/intent` — **Approved research plan**: read-only approved scope, questions, and revision launcher.
- `#/review` — **Memo review & publication (Gate 2)**:
  - Live pipeline progress while Steps 3–6 execute.
  - Full-width sticky review bar (`Claim X / N`, `Prev`/`Next`, `Next caveat`, section jump, `Read` vs `Evidence overlay`, `Copy Markdown`).
  - Clean `memo-standard-v4` prose with quiet numeric superscripts, keyboard-accessible `#claim-hover-card`, flattened `Implications for Vestas` disclosures, and interactive `Sources` endnotes (`Inspect source` and `Highlight N claims`).
  - Framed **Evidence & Decision Pillar**: scrollable verbatim quote inspector on top (caveats first, duplicate observation paraphrases suppressed or folded) + pinned Publication & Checks dock at the bottom (`Limited evidence base` notice, `Verification & provenance`, `Publish memo`, `Request revision`, and `Set analyst ID ↑`).
- `#/audit` — **Audit trail**: full stage lineage, artifact links, and recorded events.
- `#/settings` — **Settings**: `Workflow models`, `Vestas context`, `Connections & keys`, and `Workspace`.

### Review keyboard shortcuts

| Key | Action |
| --- | --- |
| `J` / `K` | Step forward / backward through every claim occurrence in document order |
| `Enter` / `Space` | Pin or unpin the focused claim in the Evidence Inspector |
| `ArrowDown` | Move keyboard focus from a focused claim into its open hover preview card |
| `Esc` | Dismiss open hover card (returning focus) → clear active source filter → clear active claim selection |

## HTTP API surface

- **Read**: `GET /api/runs`, `/api/run`, `/api/source`, `/api/lead`, `/api/artifact`, `/api/published-memo`, `/api/settings`, `/api/context-pack`, `/api/copilot-settings`, `/api/copilot-models`, `/api/stage-prompt`, `/api/relevance-prompt`, `/api/auth/session`, `/api/auth/poll`.
- **Write**: `POST /api/action` (same-origin JSON actions delegating to TypeScript CLI commands), `/api/settings/config`, `/api/settings/key`, `/api/settings/key/remove`, `/api/context-pack`, `/api/context-pack/reset`, `/api/auth/start`, `/api/auth/logout`.

## Security & authority boundaries

- Keep the default `127.0.0.1` loopback binding; the server refuses non-loopback bindings when Entra SSO is enabled.
- Artifact and source reads are confined to the active run root and reject path traversal.
- Model output never approves scope, admits evidence, adjudicates challenges, or publishes memos; all human gates write explicit, checksum-bound receipts under the TypeScript contracts in [`02-Contracts/`](../../02-Contracts/contract-index.md).

## Tests

Run from `app/`:

```powershell
# Frontend jsdom tests
node --test dashboard/test_workflow_review.cjs dashboard/test_landing_home.cjs

# Python server, projection, auth, settings & scanner tests
py -3 -m unittest discover -s dashboard -p "test_*.py" -v
```

