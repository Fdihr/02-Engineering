# Organizational Context Pack & Dual-Lineage Relevance Contract

Status: Active contract (M4 / E10).

## Purpose

Explain *why* supported external facts matter to the consuming organization (for example, Vestas across Cyber Threat Intelligence and Physical Security) **without letting internal context alter external factual claims, source assurance, or evidence admission**.

Organizational context is strictly **non-evidentiary**. Every organizational implication must carry explicit **dual lineage**:
1. At least one non-rejected adjudicated external synthesis claim (`claimIds[]`), backed by assured external source notes and verbatim quotes.
2. At least one enabled exposure card (`contextCardIds[]`) from the frozen organizational context pack snapshot bound to the run.

## 1. Organizational Context Pack (`organizational-context-pack-v1`)

Starter pack: `app/src/modules/context/packs/vestas-strategic-starter-v1.json`.
Local run-folder override (git-ignored): `<runs-root>/.vestas-context-pack.json`.
Immutable per-round snapshot: `runs/<run-id>/synthesis/round-<n>/org-relevance/context-pack-snapshot.json`.

### Top-level schema
- `schemaVersion`: `"organizational-context-pack-v1"`
- `id`: safe identifier (`"vestas-strategic-context-pack"`)
- `organizationName`: non-empty string (`<= 120` chars, e.g. `"Vestas"`)
- `version`: integer `>= 1` (incremented on each local save)
- `updatedAt`: ISO-8601 timestamp
- `updatedBy`: safe actor identifier (`<= 120` chars)
- `governanceNote`: non-empty governance boundary statement (`<= 600` chars)
- `cards`: array of `1..60` exposure cards; at least `1` card must have `enabled: true`

### Exposure card schema
- `id`: unique safe identifier (`<= 80` chars)
- `category`: `"footprint" | "operations" | "market" | "technology" | "supply-chain"`
- `domain`: `"cti" | "physical-security" | "both"`
- `title`: non-empty string (`<= 160` chars)
- `statement`: strategic exposure statement (`<= 600` chars)
- `verifyInternally` *(optional)*: internal verification prompt (`<= 400` chars; omitted when empty)
- `enabled`: boolean

## 2. Gate 1 Scope Toggle (`includeOrganizationalRelevance`)

`MemoScopeDefinition` (`memo-scope-definition-v1`) carries an optional human-originated or carried-forward field:
- `includeOrganizationalRelevance?: { value: boolean; origin: ScopeFieldOrigin }`

Behavior:
- On `#/new` (**"Include Vestas implications"**), the checkbox defaults to **checked (`true`)**.
- Legacy approved scopes without `includeOrganizationalRelevance` preserve historical behavior unless explicitly enabled.
- When `includeOrganizationalRelevance.value === true`, the automated post-adjudication pipeline runs the dedicated `org-relevance` stage before memo writing; when `false`, `org-relevance` is skipped and no organizational callout is rendered.

## 3. Dedicated Post-Adjudication Stage (`org-relevance`)

Stage artifacts under `runs/<run-id>/synthesis/round-<n>/org-relevance/`:
- `context-pack-snapshot.json` (`organizational-context-pack-v1`)
- `org-relevance-request.json` (`org-relevance-request-v1`, prompt version `org-relevance-prompt-v1`)
- `org-relevance-response.json` (`org-relevance-copilot-response-v1`)
- `org-relevance-record.json` (`org-relevance-record-v1`)

### Stage invariants
- Runs **after** synthesis `Build`, adversarial `Challenge`, and adjudication — never during collection, question-relevance (`relevance-v3`), extraction, or source assurance.
- Receives only `accepted` and `contested` adjudicated claims (`C1..CN` aliases) plus `enabled` context cards.
- `overallRelevance`: `"direct" | "indirect" | "watch" | "none"`.
  - When `"none"`, `pathways` must be empty (`[]`).
  - When `"direct" | "indirect" | "watch"`, `pathways` contains `1..5` pathways and the highest pathway relevance must equal `overallRelevance`.
- Every pathway (`id`, `relevance`, `category`, `statement`, `mechanism`, `horizon`, `claimIds`, `claimAliases`, `contextCardIds`) must:
  - Resolve every `claimAlias` to a valid non-rejected claim in the bound adjudication.
  - Resolve every `contextCardId` to an `enabled` card in `contextPackSnapshot`.
  - Match `pathway.category` to at least one referenced context card's `category`.
  - Contain no raw `[claim:...]` or `C1` alias tokens in `headline`, `statement`, `mechanism`, or `internalVerificationGaps`.
- Configurable per-stage model assignment in `#/settings` (`stageId: "org-relevance"`, label `"Assess Vestas implications"`).

## 4. Memo Integration, Verification & Gate 2 Rendering

- **Bounded authorization**: `MemoAuthorization` (`bounded-memo-authorization-v1`) optionally binds `orgRelevance: ArtifactBinding` (`org-relevance-record.json`) and verifies SHA-256 + upstream adjudication/question/scope bindings before writer preparation.
- **Executive prose + callout**:
  - When `overallRelevance` is `"direct"` or `"indirect"`, `writer.ts` instructs the executive memo writer (`memo-standard-v4`) to naturally reflect organizational exposure in `Bottom Line` and `Assessment & Implications` while grounding factual claims in `[claim:...]`.
  - `memo.json` embeds `organizationalImplications` (`MemoOrganizationalImplications`) and `memo.md` renders `## Implications for <Organization>` (plus `### Verify internally` when verification prompts exist).
- **Deterministic verification (`organizational-relevance-lineage`)**:
  - Added to `verifyMemoDraft` in `writer.ts`: verifies SHA-256 lineage to `org-relevance-record.json` and `context-pack-snapshot.json`, checks that every pathway references valid non-rejected claims and enabled context cards, and raises publication blocker `BROKEN_ORG_RELEVANCE_LINEAGE` on any mismatch.
- **Gate 2 (`#/review`) UI**:
  - Renders the `#vestas-implications` callout with overall relevance mark, context pack version, interactive pathway statements, external `[n] Publisher` chips alongside `Vestas · <Card Title>` chips, deduplicated **Verify internally** items, and dual-lineage hover card + right-hand inspector (`Vestas context basis`).
