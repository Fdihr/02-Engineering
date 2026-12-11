# CTI Bench (`02-Engineering`)

An evidence-grounded intelligence memo workbench combining the Seerist API and OSINT retrieval with deterministic quote verification, human approval gates, and a local web workspace.

Cyber threat intelligence (CTI) is the first validated memo profile; the underlying TypeScript workflow core is domain-neutral and designed to support additional risk profiles without weakening evidence, review, or citation controls.

---

## Quick start

### Prerequisites

- **Node.js** `22.22.2+`, `24.15.0+`, or `26+`
- **Python 3** (standard library only for local use; optional `app/dashboard/requirements.txt` for Entra SSO)
- **GitHub Copilot CLI** signed in locally (used by `@github/copilot-sdk` for AI stages — no separate model API key required)
- **Seerist API key** (`SEERIST_API_KEY`) for live collection — optional if using **Test** mode

### Install & launch

```powershell
cd app
npm install
npm run bench
```

`npm run bench` runs:

```powershell
py -3 -u -m dashboard.server runs/live --host 127.0.0.1 --port 4317
```

Open **`http://127.0.0.1:4317/#/home`** in a desktop browser.

> **In GitHub Copilot:** run `/startcti` to reuse an active CTI Bench server or start one from this workspace and open it in the integrated browser.

### Synthetic demo run (no Seerist or model calls)

```powershell
cd app
py -3 -m dashboard.make_demo_run
py -3 -m dashboard.server "$env:TEMP\cti-demo-runs\demo-run" --port 4317
```

---

## Workflow overview

CTI Bench uses a **7-step, two-gate human operating model** where AI output never advances approval state on its own:

```mermaid
flowchart LR
  G1["1–2. Draft & Approve Plan<br/>(Gate 1 · Human)"] --> P1["3. Collect & Screen<br/>(Seerist + OSINT)"]
  P1 --> P2["4. Extract & Verify<br/>(Verbatim Quotes)"]
  P2 --> P3["5. Synthesise & Challenge<br/>(Build + Adjudicate)"]
  P3 --> P4["6. Write Memo<br/>(memo-standard-v4)"]
  P4 --> G2["7. Review & Publish<br/>(Gate 2 · Human)"]
```

1. **Gate 1 — Draft & approve plan (`#/new`)**
   - Enter a thesis and generate thesis-linked research questions and bounded Seerist searches.
   - Refine geographies, time window, audience, external article budget (default `6`), and whether to include **Implications for Vestas**.
   - Approve under your analyst ID to lock immutable scope, question, and requirement receipts and launch the automated pipeline.
2. **Automated pipeline (Steps 3–6)**
   - Runs collection, publisher retrieval, relevance screening, deterministic verbatim-quote assurance, synthesis, challenge adjudication, and executive memo writing in the background while `#/review` streams live progress.
   - Check **Test** in the top bar (`--test`) to run every downstream Copilot and deterministic verification stage against clearly labeled `[TEST]` Seerist and publisher fixtures without a `SEERIST_API_KEY`.
3. **Gate 2 — Review & publish (`#/review`)**
   - **Full-width sticky command bar**: step claims with `J` / `K` or `Prev` / `Next`, jump straight to contested sentences via **Next caveat**, jump to sections, switch **Read** vs **Evidence overlay**, or **Copy Markdown**.
   - **Clean executive memo**: uninterrupted prose with quiet numeric superscripts, keyboard-accessible hover source previews, collapsible `Implications for Vestas` rationales and internal verification checklists, and interactive **Sources** endnotes (`Inspect source` and `Highlight N claims`).
   - **Evidence & Decision Pillar**: framed right rail pairing a scrollable verbatim quote inspector (surfacing analytical caveats first and suppressing duplicate paraphrases) with a pinned bottom dock for `Limited evidence base` warnings, `Verification & provenance` checks, **Publish memo**, and **Request revision**.

---

## Views & access roles

- **Analyst view**: full access to `#/home` (*Desk & Archive* with workbench queue), `#/new`, `#/intent`, `#/review`, `#/audit`, and `#/settings`. Defaults `#/review` to **Evidence overlay** on.
- **Stakeholder view**: hides analyst chrome, restricts `#/home` and `#/review` to published briefings, exposes coverage filters, and defaults `#/review` to clean **Read** mode.
- **Optional Microsoft Entra SSO**: when `ENTRA_TENANT_ID` and `ENTRA_CLIENT_ID` are configured, the loopback server enforces tenant-restricted sign-in and server-assigned roles (`pip install -r app/dashboard/requirements.txt`).

---

## Configuration

Copy `.env.example` to `.env` in the repository root (never commit credentials; git worktrees do not share an ignored `.env` from another checkout):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SEERIST_API_KEY` | Live runs only | Authenticates bounded Seerist collection and discovery |
| `SEERIST_RUN_DIR` | Optional | Default run root for Seerist commands (`runs`) |
| `QUESTION_RELEVANCE_RUN_DIR` | Optional | Default run root for relevance commands (`runs`) |
| `ENTRA_TENANT_ID` | Optional | Enables Microsoft Entra loopback SSO when paired with client ID |
| `ENTRA_CLIENT_ID` | Optional | Public-client Entra app ID (`http://localhost`, delegated `User.Read`) |
| `AZURE_AI_FOUNDRY_ENDPOINT` | Optional | Stored endpoint setting (model transport not yet connected) |

Additional workspace configuration lives inside **Settings (`#/settings`)**:

- **Workflow models**: choose the default GitHub Copilot model and optional per-stage overrides (saved per run root in `<runs-root>/.copilot-settings.json`).
- **Vestas context**: manage governed organizational exposure cards used by the `Implications for Vestas` assessment.
- **Connections & keys**: inspect or store local credentials and environment status.

---

## Repository structure

| Path | Role |
| --- | --- |
| `app/src/` | Strict TypeScript ESM workflow engine (`core/`, `modules/`, `workflow/`, `commands/`) |
| `app/dashboard/` | CTI Bench local Python HTTP server, run projection, and vanilla-JS/CSS UI — see [`app/dashboard/README.md`](app/dashboard/README.md) |
| `HANDOFF.md` | Current engineering status and next accepted actions |
| `01-Architecture/` | Script architecture and dependency boundaries |
| `02-Contracts/` | Cross-module contracts (`contract-index.md`) |
| `03-Workflow/` | Implemented baseline (`first-slice.md`), target architecture (`memo-workflow.md`), and provider findings |
| `00-PoC-Reference/` | Historical reference material only (governed intake required before porting) |

---

## Testing & verification

Run all commands from `app/`:

```powershell
# Dashboard UI & review workflow tests (Node + jsdom)
node --test dashboard/test_workflow_review.cjs dashboard/test_landing_home.cjs

# Dashboard Python server, projection & model tests
py -3 -m unittest discover -s dashboard -p "test_*.py" -v

# TypeScript workflow tests, typecheck & build
npm test
npm run typecheck
npm run build
```

