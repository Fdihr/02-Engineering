---
version: 1
slug: "app-dashboard-run-view-js"
primary_target: "app/dashboard/run_view.js"
related_targets: ["app/dashboard/run_view.css","app/dashboard/page.html","app/dashboard/scan.py"]
---

# CTI Workbench Landing Page (`#/home`)

- **Scope:** `#/home` document-overview landing surface inside the established CTI workbench web app (`app/dashboard/`).
- **Visitor mode:** Operate (desktop-only views; fast visual scannability + zero-friction opening into `#/review`).
- **Audiences & access model:** Designed from day one for role-based access levels via a single explicit capability contract (`analyst` vs `stakeholder`):
  - **Stakeholder view:** Executive intelligence briefing dashboard showing only published memos, a calm Coverage & Scope summary rail, and audience/region/search filtering — with authoring, pipeline runs, and workbench navigation hidden.
  - **Analyst view:** Adds the full workbench layer over the same briefing layout — `Ready for review` memos, `New analysis` CTA, the Workbench Queue right rail (published / in-review / incomplete counts + active/interrupted/failed runs with direct resume links), and full workbench navigation (`Audit`, `Settings`).
  - A clean header access-level switcher lets reviewers preview both views immediately and serves as the clean seam for future SSO / Entra ID role claims.
- **Constraints:** Preserve Vestas "weather window" visual system (`design_system.css`, light & `.dark` parity), keep `#nav-home`, `href="#/home"`, `/run_view.js`, keep `#process-bar` hidden on `#/home`, keep existing `#/new`, `#/review`, `#/audit`, `#/settings` workflows intact, avoid eyebrow kickers above headings and single-sided accent bars on rounded cards.

## Direction contract

- **THESIS:** Turns `#/home` into a role-ready executive intelligence desk ("The Desk & Archive") where the latest briefing sits open for immediate reading beside a role-adaptive right rail, above a searchable 3-column shelf of past memo folios — refusing the plain raw-run table and refusing cluttered dashboard widgets.
- **OWN-WORLD:** Established Vestas "weather window" (`app/dashboard/design_system.css`): Night Sky `#1f3144` top bar with white Vestas wordmark and active `#005aff` indicator, bright `#ffffff` canvas, quiet `#f8f9f9` sunken panels, crisp `1px solid #e3e5e8` full borders, Vestas Sans typography with tabular numerals, semantic `.mark` status badges (`#005aff` review, `#1e7b34` published, `#7a5a00` interrupted, `#c8102e` failed), and full `.dark` parity.
- **STORY:** A stakeholder lands, immediately reads the latest published memo's headline, bottom-line assessment, and lead key judgement, scans regional/relevance coverage in the right rail, or filters/searches past briefings below and clicks straight into the full memo. An analyst lands on the same calm hierarchy, immediately sees memos waiting for publication review alongside active or failed pipeline runs in the right-hand Workbench Queue, clicks any memo directly into `#/review`, resumes incomplete runs in `#/new`, or starts a new analysis from the single header CTA.
- **FIRST VIEWPORT:** Night Sky top bar (role-scoped nav + Analyst/Stakeholder view switcher + theme toggle); clean single-row page header with `Intelligence briefings` heading on the left and analyst-only `New analysis` primary button on the right (no eyebrow above heading); asymmetric two-column Desk spread (`~1.9fr : 1fr`) pairing the wide open Latest Briefing paper sheet on the left (headline first, deliverable/audience/status row below, BLUF prose, sunken key-judgement band, footer with scope, relevance, assured source count, and date) with the sunken role-adaptive right rail (`Workbench queue` for analysts, `Coverage summary` for stakeholders); clean 1px horizontal divider leading into the `Briefing library` toolbar (search, audience select, status segmented control) and 3-column archive of document folios.
- **FORM:** The Desk & Archive (structure 2 of 6 in ordered grounded candidates; dealt in surface round `seed:dd1cd79e5d9a1319`).
- **FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
