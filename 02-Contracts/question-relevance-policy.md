# Question relevance policy

Status: Prompt policy v3; source-level contribution is distinct from memo coverage, and direct technical/exploitation evidence on an explicitly named vulnerability, software component, platform or threat actor is distinguished from place-bound physical read-across.

## Reason for the change

Prompt v1 described a source that answers a bounded part of a question as
`partially-relevant`. RSS and local-article controller policies admit only
exact `relevant`. Combined, these rules could penalize direct but narrow
evidence merely because one article did not complete a broad memo question.
The live Polish sabotage article's rationale cited missing supply-chain,
operational and severity coverage as reasons for partial relevance.

Prompt v2 resolved narrow coverage for location-bound physical threats, but
required every `relevant` verdict to establish an explicit country-level
geography match. In the live `php2shell-incident-2026-11` run (`PHP2Shell` /
`CVE-2026-109618` / `CVE-2026-109619`), five direct technical advisories and
exploitation reports (Check Point gateway ESXi wiper attacks, Palo Alto PAN-OS
`Fragnesia` exploit chains, and multi-vendor exposure advisories) were graded
`partially-relevant` solely because they described worldwide software/appliance
exposure rather than enumerating each country in `geographies`.

V3 refines the prompt definitions while keeping the exact-`relevant` controller
admission allowlist intact:
- Location-bound physical, facility and country-risk questions still require an
  explicit subject, geography and time connection (preventing regional
  read-across such as inferring Polish factory risk from European supermarket
  incidents).
- When a question asks about the technical scope, affected products, patches,
  exploitation mechanics or campaign activity of an explicitly named
  vulnerability/CVE, software component, technical platform or threat actor
  within the time window, in-window reporting directly addressing that exact
  named subject is `relevant` to that facet even when exposure is global rather
  than country-enumerated; missing country-specific victim or local-impact
  evidence must be recorded in `limitations`.
- Sources primarily about a different vulnerability, product or incident that
  mention the named subject only in passing or as follow-on background remain
  `partially-relevant` or `not-relevant`.

V3 does not reclassify historical evidence or assert a preferred verdict for
any live source. Exact anchors, explicit approvals, budgets and source
assurance remain required.

## Intended distinctions

| Case | Intended verdict | Policy consequence |
| --- | --- | --- |
| In-window reporting explicitly describing an alleged arson plot against a Polish factory (under a Polish manufacturing threat question) | Relevant to one material part; unanswered categories are limitations | Eligible for existing exact-relevant-only admission after validation |
| In-window technical advisory or exploitation report directly on `CVE-2026-109618` (`PHP2Shell`) describing worldwide appliance exploitation (under a PHP2Shell technical-scope & risk question with operating countries in `geographies`) | Relevant to technical-scope / exploitation facet; missing country-specific victim confirmation is a limitation | Eligible for existing exact-relevant-only admission after validation |
| European supermarket OT incidents with no explicit Polish manufacturing connection (under a Polish manufacturing question) | Partially relevant indirect context; applying it locally requires inference | Exception, not automatic admission |
| Separate vulnerability report (`Java4Shell` or follow-on bug) mentioning the named CVE only in passing | Partially relevant or not relevant | Exception or audited exclusion, not automatic admission |
| Generic global OT vendor announcement without a material question-specific connection | Not relevant; shared keywords are insufficient | Audited exclusion |
| Missing content prevents a reliable source-question relationship assessment | Uncertain | Exception |

Neither direct relevance nor exact quoting establishes factual truth,
independent corroboration, event severity or completed support review.
Publication date alone does not establish that the reported event is in scope.
Sources reporting allegations must retain attribution and uncertainty.
Coverage and gaps are assessed across admitted, assured sources; a narrow
source need not supply all threat categories or a complete likelihood estimate.

## Versioning and validation

New requests use `question-relevance-prompt-v3`. The complete fixed policy and
version participate in request reconstruction and identity. V1 and v2 requests
and model provenance remain readable and reconstruct using their unchanged v1
and v2 definitions. Relabelling an old request or substituting its policy fails
validation. Assessment and request schemas otherwise remain unchanged.

Both positive verdicts still route to an evidence-candidate proposal, not
approval. RSS/article controller admission still accepts only exact
`relevant`; partial results remain exceptions. Compatibility human review is
unchanged. A prompt change is not authorization for another invocation:
consumed source-call budgets and existing exceptions stay in force.

Tests cover fixed policy text, version separation, reconstruction, grounded
fixture proposals and existing end-to-end admission/exclusion behavior. These
are deterministic contract tests, not evidence that a model will classify
every case correctly. Live v2 calibration needs a separately approved bounded
call and must retain the actual verdict rather than force a positive outcome.

## Bounded live calibration

On 2026-11-03 the user authorized one additional diagnostic relevance call
using the saved Kyiv Post article, with zero fetches and no authority to admit
evidence or supersede the original assessment. The Settings-selected Copilot
model returned `relevant` with three validated exact anchors. Its rationale
recognized the alleged factory plot as a direct narrow contribution while
retaining missing coverage, attribution and corroboration caveats.

Write-once authorization, request, rendered prompt, reserved attempt,
invocation, response and deterministic validation are retained in the
non-committed run folder
`app/runs/_relevance-calibrations/poland-article-v2-20261103-01/`.
Checksums confirmed that the original request, response, assessment, captures,
raw HTML, consumed attempt and admission result were unchanged. No recorder
or admission command was invoked; the diagnostic routing output was not applied
to the workflow. The original exception remains open. This proves one live
classification and anchor-validation case, not general model accuracy,
positive production admission, source assurance or publication readiness.
