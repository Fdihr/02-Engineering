const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

function harness(journey, pane = 'memo', { pipeline = null, memoReview = null, memoRevision = null, drafts = {}, published = [], markdown = '' } = {}) {
  const dom = new JSDOM('<main><div id="pane-memo"></div><div id="pane-audit"></div></main>', { runScripts: 'outside-only' });
  const { document, Event } = dom.window;
  const actions = [];
  let sequence = 0;
  const C = {
    state: {
      runId: 'fixture',
      view: { pipeline, memoReview, memoRevision, published },
      drafts,
      expanded: {},
      openRounds: {},
      selectedClaim: ''
    },
    panes: {},
    journey: () => journey,
    humanise: value => String(value || '').replace(/[-_]/g, ' '),
    capital: value => value ? value.charAt(0).toUpperCase() + value.slice(1) : '',
    when: value => value || '',
    plural: (n, word) => n + ' ' + word + (n === 1 ? '' : 's'),
    el: (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    },
    add: (parent, ...children) => {
      children.filter(child => child !== null && child !== undefined && child !== false).forEach(child => {
        parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
      });
      return parent;
    },
    analyst: () => 'TESTER',
    sectionHead: (title, tag = 'h2', extra) => C.add(C.el('div', 'section-head'), C.el(tag, null, title), extra),
    actButton: (title, cls, callback, needsAnalyst, disabled) => {
      const button = C.el('button', cls, title);
      button.disabled = Boolean(disabled);
      button.addEventListener('click', callback);
      return button;
    },
    linkButton: (title, callback) => C.actButton(title, 'btn-link', callback),
    artifactLink: (ref, title) => C.el('button', 'artifact-link', title),
    externalLink: (ref, label) => {
      const a = C.el('a', 'ext-link', label || ref);
      a.href = ref;
      return a;
    },
    statusMark: (status, label) => C.el('span', 'status', label),
    lifecycle: steps => C.add(C.el('ol', 'lifecycle'), ...steps.map(s => C.el('li', s.state, s.label))),
    kv: () => C.el('dl'),
    field: (label, input) => {
      input.id = input.id || 'f-' + (++sequence);
      const lab = C.el('label', null, label);
      lab.htmlFor = input.id;
      return C.add(C.el('div', 'field'), lab, input);
    },
    bindDraft: (input, key, fallback) => {
      if (input.type === 'checkbox') input.checked = key in drafts ? drafts[key] === '1' : Boolean(fallback);
      else input.value = key in drafts ? drafts[key] : fallback || '';
      const save = () => { drafts[key] = input.type === 'checkbox' ? (input.checked ? '1' : '') : input.value; };
      input.addEventListener('input', save);
      input.addEventListener('change', save);
      return input;
    },
    selectInput: (options, key, fallback) => {
      const select = C.el('select');
      options.forEach(([value, label]) => {
        const option = C.el('option', null, label);
        option.value = value;
        select.appendChild(option);
      });
      return C.bindDraft(select, key, fallback);
    },
    textInput: (key, fallback, placeholder, multiline) => C.bindDraft(C.el(multiline ? 'textarea' : 'input'), key, fallback),
    postAction: payload => { actions.push(payload); return Promise.resolve({ ok: true }); },
    dropDrafts() {},
    go() {},
    navigate: route => actions.push({ route }),
    replace: (host, child) => host.replaceChildren(child),
    render: () => C.panes[pane]()
  };
  dom.window.CTI = C;
  dom.window.fetch = () => Promise.resolve({ ok: Boolean(markdown), text: async () => markdown });
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  C.render();
  return {
    C,
    actions,
    document,
    flush: async () => { for (let i = 0; i < 6; i++) await new Promise(setImmediate); },
    button: text => [...document.querySelectorAll('button')].find(b => b.textContent === text),
    change: (input, value) => { input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); }
  };
}

const SAMPLE_MARKDOWN = [
  '# Poland Sabotage Readiness Memo',
  '',
  '## Bottom Line Up Front',
  'Poland heightened police readiness amid sabotage warnings.',
  '',
  '## Key Judgements',
  '- Sabotage alerts prompted heightened readiness. (moderate confidence)',
  '- No confirmed incursion has been disclosed. (low confidence)',
  '',
  '## Analysis',
  'Polish police entered full readiness over sabotage warnings. Authorities have not reported a confirmed incursion.'
].join('\n');

function readyMemoJourney() {
  return {
    brief: {
      scope: { status: 'approved', audience: 'Executive leadership' },
      question: { id: 'rq-1', text: 'Did Poland face sabotage warnings in November 2026?' },
      requirements: [{ irId: 'ir-1', text: 'Official warnings' }],
      framed: true
    },
    sources: [
      { id: 's-1', title: 'Polish police on full readiness', publisher: 'Kyiv Post', origin: 'OSINT', url: 'https://www.kyivpost.com/post/1', state: 'admitted', notePath: 'assurance/note-1.json', current: { label: 'Admitted' } },
      { id: 's-2', title: 'Hybrid Threats Assessment', publisher: 'Seerist', origin: 'Seerist', url: '', state: 'admitted', notePath: 'assurance/note-2.json', current: { label: 'Admitted' } }
    ],
    leads: [],
    rounds: [{ index: 1, current: true, claims: [] }],
    memo: {
      id: 'memo-1',
      relPath: 'memo/memo-1/memo.json',
      version: 1,
      createdAt: '2026-11-04T13:00:00Z',
      markdownPath: 'memo/memo-1/memo.md',
      roundIndex: 1,
      currentRound: 1,
      isCurrent: true,
      blockers: [],
      gate: { status: 'review-ready', humanApprovalAvailable: true },
      verification: { contentVerdict: 'pass', publicationVerdict: 'pass', checks: [{ check: 'required-sections-present', status: 'pass' }] },
      claims: {
        'claim-1': {
          statement: 'Polish police entered full readiness over sabotage warnings.',
          kind: 'reported-fact',
          confidence: 'moderate',
          singleSource: false,
          status: 'accepted',
          challenges: [],
          sources: [{
            noteId: 'note-1',
            title: 'Polish police on full readiness',
            publisher: 'Kyiv Post',
            url: 'https://www.kyivpost.com/post/1',
            reviewStatus: 'recorded',
            quotes: [{ text: 'Polish police entered full readiness from Nov. 2 to 8.', quote: 'Officers entered full readiness from Nov. 2 to 8 over sabotage threats.' }]
          }]
        },
        'claim-2': {
          statement: 'Authorities have not reported a confirmed incursion.',
          kind: 'reported-fact',
          confidence: 'low',
          singleSource: true,
          status: 'contested',
          challenges: [{ id: 'ch-1', check: 'single-source', rationale: 'Absence of reports is weak single-source evidence.', hypothesis: 'Limited disclosure.', decision: 'contested' }],
          sources: [{
            noteId: 'note-2',
            title: 'Hybrid Threats Assessment',
            publisher: 'Seerist',
            url: '',
            reviewStatus: 'recorded',
            quotes: [{ text: 'No confirmed cross-border incursion was reported.', quote: 'Authorities have not reported a confirmed incursion connected to the current warning.' }]
          }]
        }
      },
      bluf: [{ text: 'Poland heightened police readiness amid sabotage warnings.', claimIds: ['claim-1'] }],
      keyJudgments: [
        { text: 'Sabotage alerts prompted heightened readiness.', confidence: 'moderate', claimIds: ['claim-1'] },
        { text: 'No confirmed incursion has been disclosed.', confidence: 'low', claimIds: ['claim-2'] }
      ],
      analysis: [{ text: 'Polish police entered full readiness over sabotage warnings.', claimIds: ['claim-1'] }],
      uncertainties: [],
      indicators: [],
      competing: []
    }
  };
}

function reviewReady() {
  const binding = { artifactRef: 'memo.json', artifactSha256: 'a'.repeat(64) };
  return {
    target: {
      runId: 'fixture',
      memoId: 'memo-1',
      memoVersion: 1,
      memo: binding,
      markdown: binding,
      writer: binding,
      verification: binding,
      gate: binding,
      calibrationPolicy: binding
    },
    decisionStatus: 'pending',
    approvalAvailable: true,
    samples: []
  };
}

test('automated pipeline workspace triggers run-pipeline before memo exists without duplicating the top-level process bar', () => {
  const journey = {
    brief: {
      scope: { status: 'approved', audience: 'Executive leadership' },
      question: { id: 'rq-1', text: 'Did Poland face sabotage warnings?' },
      requirements: [{ irId: 'ir-1', text: 'Warnings' }],
      framed: true
    },
    sources: [{ id: 's-1', title: 'Kyiv Post article', publisher: 'Kyiv Post', origin: 'OSINT', url: 'https://www.kyivpost.com/post/1', state: 'admitted', current: { label: 'Admitted' } }],
    leads: [{ leadId: 'l-1' }],
    rounds: [],
    memo: null
  };
  const h = harness(journey, 'memo', { pipeline: { status: 'idle', maxExternalArticles: 6 } });
  assert.match(h.document.body.textContent, /Ready to run the automated memo pipeline/);
  assert.equal(h.document.querySelectorAll('.pipeline-stages li').length, 0);
  const runBtn = h.button('Generate memo automatically');
  assert.ok(runBtn);
  runBtn.click();
  assert.equal(h.actions.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(h.actions[0])), {
    action: 'run-pipeline',
    runId: 'fixture',
    reviewerId: 'TESTER',
    maxExternalArticles: 6
  });
});

test('Gate 2 memo reader renders clean prose without inline pill clutter, hover source preview card, verbatim quote inspector, and 1-click publish', async () => {
  const review = reviewReady();
  const h = harness(readyMemoJourney(), 'memo', { memoReview: review, markdown: SAMPLE_MARKDOWN });
  await h.flush();

  assert.equal(h.document.querySelectorAll('input[type="checkbox"]').length, 0);
  assert.equal(h.document.querySelectorAll('.cite-pill').length, 0);
  assert.equal(h.document.querySelectorAll('.cite-caveat').length, 0);

  const docText = h.document.querySelector('#doc .page-inner').textContent;
  assert.doesNotMatch(docText, /\[1\s+Kyiv Post\]/);
  assert.doesNotMatch(docText, /low confidence|moderate confidence/i);

  const endnotes = [...h.document.querySelectorAll('.endnotes li')];
  assert.equal(endnotes.length, 2);
  assert.ok(h.document.querySelector('a.ext-link[href="https://www.kyivpost.com/post/1"]'));

  const inspector = h.document.querySelector('#quote-inspector');
  assert.match(inspector.textContent, /Officers entered full readiness from Nov\. 2 to 8/);

  const hoverCard = h.document.querySelector('#claim-hover-card');
  assert.equal(hoverCard.hidden, true);
  const claims = [...h.document.querySelectorAll('.page .claim')];
  const contestedSpan = claims.find(el => el.textContent.includes('confirmed incursion'));
  assert.ok(contestedSpan);

  contestedSpan.dispatchEvent(new h.document.defaultView.Event('mouseenter'));
  assert.equal(hoverCard.hidden, false);
  assert.match(hoverCard.textContent, /\[2\] Seerist/);
  assert.match(hoverCard.textContent, /Low confidence/);
  assert.match(hoverCard.textContent, /Caveat/);
  assert.match(hoverCard.textContent, /Authorities have not reported a confirmed incursion/);

  contestedSpan.click();
  const pinnedSpan = h.document.querySelector('.page .claim[data-pinned="true"]');
  assert.ok(pinnedSpan);
  assert.match(pinnedSpan.textContent, /confirmed incursion/);
  assert.match(h.document.querySelector('#quote-inspector').textContent, /Absence of reports is weak single-source evidence/);
  assert.match(h.document.querySelector('#quote-inspector').textContent, /Authorities have not reported a confirmed incursion/);

  const publishBtn = h.button('Publish memo');
  assert.ok(publishBtn);
  assert.equal(publishBtn.disabled, false);
  publishBtn.click();
  assert.equal(h.actions.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(h.actions[0])), {
    action: 'approve-and-publish',
    runId: 'fixture',
    memoId: 'memo-1',
    reviewerId: 'TESTER',
    notes: ''
  });
});

test('editorial revision drawer records revision feedback and chains start-memo-revision', async () => {
  const review = reviewReady();
  const h = harness(readyMemoJourney(), 'memo', { memoReview: review, markdown: SAMPLE_MARKDOWN });
  await h.flush();
  const textarea = h.document.querySelector('textarea');
  h.change(textarea, 'Tighten the opening BLUF sentence.');
  h.button('Revise memo wording').click();
  await h.flush();
  assert.equal(h.actions.length, 2);
  assert.equal(h.actions[0].action, 'record-memo-review');
  assert.equal(h.actions[0].decision, 'revision-requested');
  assert.equal(h.actions[0].issueType, 'editorial');
  assert.deepEqual(JSON.parse(JSON.stringify(h.actions[0].sampledVerdicts)), []);
  assert.equal(h.actions[1].action, 'start-memo-revision');
  assert.equal(h.actions[1].memoId, 'memo-1');
});

test('v4 executive memo renders clean Situation and Assessment prose with hover provenance and inspector trace', async () => {
  const review = reviewReady();
  const journey = readyMemoJourney();
  journey.memo.memoStandardVersion = 4;
  journey.memo.memoContext = {
    title: 'Poland Sabotage Readiness',
    audience: 'Executive leadership',
    windowFrom: '2026-11-01',
    windowTo: '2026-11-09',
    geographies: ['Poland']
  };
  journey.memo.situation = [
    { text: 'Polish police entered full readiness over sabotage warnings.', claimIds: ['claim-1'] },
    { text: 'Authorities have not reported a confirmed incursion.', claimIds: ['claim-2'] }
  ];
  journey.memo.sourcing = { text: '2 sources (1 OSINT, 1 Seerist); 1 contested caveat retained.' };
  journey.memo.limitations = ['Unclassified reporting only.'];
  journey.memo.competing = [{ claimId: 'claim-2', check: 'plausible-alternative', text: 'Limited disclosure may explain the absence of public reports.' }];
  const v4Markdown = [
    '# Memorandum: Poland Sabotage Readiness',
    '',
    '**To:** Executive leadership · **Window:** 2026-11-01 to 2026-11-09 · **Scope:** Poland',
    '',
    '## Bottom Line',
    'Poland heightened police readiness amid sabotage warnings. [claim:claim-1]',
    '',
    '## Key Judgements',
    '- Sabotage alerts prompted heightened readiness. [claim:claim-1] *(Moderate confidence)*',
    '- No confirmed incursion has been disclosed. [claim:claim-2] *(Low confidence)*',
    '',
    '## Situation',
    'Polish police entered full readiness over sabotage warnings. [claim:claim-1] Authorities have not reported a confirmed incursion. [claim:claim-2]',
    '',
    '## Assessment & Implications',
    'Polish police entered full readiness over sabotage warnings. [claim:claim-1]',
    '',
    '## Uncertainties & Intelligence Gaps',
    '- None identified in the current evidence.',
    '',
    '## Outlook & Indicators to Watch',
    '- None specified in the current evidence.',
    '',
    '*Information cutoff: 2026-11-04T13:00:00Z*'
  ].join('\n');

  const h = harness(journey, 'memo', { memoReview: review, markdown: v4Markdown });
  await h.flush();

  const bodyText = h.document.querySelector('#doc .page-inner').textContent;
  assert.match(bodyText, /Memorandum: Poland Sabotage Readiness/);
  assert.doesNotMatch(bodyText, /\[claim:/);
  assert.doesNotMatch(bodyText, /Moderate confidence|Low confidence/i);
  assert.doesNotMatch(bodyText, /\[1 Kyiv Post\]|Caveat/);
  assert.match(bodyText, /Situation/);
  assert.match(bodyText, /Assessment & Implications/);

  const firstClaim = h.document.querySelector('.page .claim');
  firstClaim.dispatchEvent(new h.document.defaultView.Event('mouseenter'));
  const hoverText = h.document.querySelector('#claim-hover-card').textContent;
  assert.match(hoverText, /\[1\] Kyiv Post/);
  assert.match(hoverText, /Moderate confidence/);
  assert.match(hoverText, /Open source/);

  const drawerText = h.document.body.textContent;
  assert.match(drawerText, /2 sources \(1 OSINT, 1 Seerist\)/);
  assert.match(drawerText, /Limited disclosure may explain the absence of public reports/);
  assert.match(drawerText, /Unclassified reporting only/);
});

test('legacy blocked memo offers automatic pipeline regeneration', async () => {
  const j = readyMemoJourney();
  j.memo.blockers = [{ code: 'PROVISIONAL_MEMO_STANDARD', label: 'Provisional standard' }];
  j.memo.gate = { status: 'blocked', humanApprovalAvailable: false };
  const review = { ...reviewReady(), approvalAvailable: false, approvalBlockers: ['PROVISIONAL_MEMO_STANDARD'] };
  const h = harness(j, 'memo', { memoReview: review, markdown: SAMPLE_MARKDOWN });
  await h.flush();
  assert.equal(h.button('Publish memo'), undefined);
  const regen = h.button('Regenerate memo automatically');
  assert.ok(regen);
  regen.click();
  assert.equal(h.actions[0].action, 'run-pipeline');
});

test('Gate 2 memo renders Implications for Vestas callout with dual-lineage hover card, inspector context basis, and Verify internally items', async () => {
  const review = reviewReady();
  const journey = readyMemoJourney();
  journey.memo.memoStandardVersion = 4;
  journey.memo.organizationalImplications = {
    organizationName: 'Vestas',
    overallRelevance: 'indirect',
    headline: 'Heightened Polish police readiness intersects Vestas Baltic port logistics and onshore service corridors.',
    contextPackVersion: 1,
    pathways: [
      {
        id: 'org-pathway-1',
        relevance: 'indirect',
        category: 'footprint',
        statement: 'Polish sabotage alerts create potential transit and access delays for Baltic service personnel and turbine components.',
        mechanism: 'Police readiness checkpoints along northern rail and port corridors can slow heavy-transport movements.',
        horizon: 'immediate',
        claimIds: ['claim-1'],
        contextCards: [
          {
            id: 'footprint-baltic-nordic-hubs',
            category: 'footprint',
            domain: 'both',
            title: 'Nordic, Baltic & European manufacturing and port hubs',
            statement: 'Vestas operates major manufacturing, assembly, R&D, and port staging hubs across Denmark, Northern Europe, Poland, and Baltic/North Sea corridors.',
            verifyInternally: 'Confirm active Polish port and road transport schedules with Global Security Operations.'
          }
        ]
      }
    ],
    internalVerificationGaps: [
      'Confirm active Polish port and road transport schedules with Global Security Operations.',
      'Check whether regional field service teams have received local police advisories.'
    ]
  };
  const mdWithOrg = [
    '# Memorandum: Poland Sabotage Readiness',
    '',
    '## Bottom Line',
    'Poland heightened police readiness amid sabotage warnings. [claim:claim-1]',
    '',
    '## Implications for Vestas',
    '**Overall relevance:** Indirect — Heightened Polish police readiness intersects Vestas Baltic port logistics and onshore service corridors.',
    '- **[Indirect · Footprint]** Polish sabotage alerts create potential transit and access delays for Baltic service personnel and turbine components.',
    '',
    '### Verify internally',
    '- Confirm active Polish port and road transport schedules with Global Security Operations.',
    '',
    '## Assessment & Implications',
    'Polish police entered full readiness over sabotage warnings. [claim:claim-1]'
  ].join('\n');

  const h = harness(journey, 'memo', { memoReview: review, markdown: mdWithOrg });
  await h.flush();

  const impBox = h.document.querySelector('#vestas-implications');
  assert.ok(impBox, 'Structured #vestas-implications section should mount');
  assert.match(impBox.textContent, /Implications for Vestas/);
  assert.match(impBox.textContent, /Indirect relevance/);
  assert.match(impBox.textContent, /Context pack v1/);
  assert.match(impBox.textContent, /Vestas · Nordic, Baltic & European manufacturing and port hubs/);

  const verifyItems = [...impBox.querySelectorAll('.vestas-verify-list li')].map(n => n.textContent);
  assert.equal(verifyItems.length, 2, 'Duplicate verifyInternally items should be deduplicated');

  const pathwayClaim = impBox.querySelector('.vestas-imp-statement .claim');
  assert.ok(pathwayClaim, 'Pathway statement should be an interactive claim span');
  pathwayClaim.dispatchEvent(new h.document.defaultView.Event('mouseenter'));

  const hoverCard = h.document.querySelector('#claim-hover-card');
  assert.equal(hoverCard.hidden, false);
  assert.match(hoverCard.textContent, /\[1\] Kyiv Post/);
  assert.match(hoverCard.textContent, /Vestas context basis/);
  assert.match(hoverCard.textContent, /Nordic, Baltic & European manufacturing and port hubs/);

  pathwayClaim.click();
  const inspector = h.document.querySelector('#quote-inspector');
  assert.match(inspector.textContent, /1 claim · 1 context card/);
  assert.match(inspector.textContent, /Officers entered full readiness from Nov\. 2 to 8/);
  assert.match(inspector.textContent, /Vestas context basis \(1\)/);
  assert.match(inspector.textContent, /Footprint · CTI & Physical/);
});

test('Settings Vestas exposure context pack renders starter cards, filters by domain/category, adds a card without empty verifyInternally key, and resets', async () => {
  const dom = new JSDOM('<main><input id="analyst-id" value="FLEMMING"><div id="pane-settings"><div id="integration-settings"></div></div></main>', { runScripts: 'outside-only' });
  const { document, Event } = dom.window;
  let storedPack = {
    schemaVersion: 'organizational-context-pack-v1',
    id: 'vestas-strategic-context-pack',
    organizationName: 'Vestas',
    version: 1,
    updatedAt: '2026-04-20T09:00:00Z',
    updatedBy: 'starter-pack',
    governanceNote: 'Governed strategic context.',
    cards: [
      {
        id: 'ops-scada',
        category: 'technology',
        domain: 'cti',
        title: 'Remote turbine monitoring & SCADA connectivity',
        statement: 'Vestas monitors global wind power plants remotely over OT/SCADA links.',
        verifyInternally: 'Verify telemetry boundary exposure with OT Security.',
        enabled: true
      },
      {
        id: 'ops-travel',
        category: 'operations',
        domain: 'physical-security',
        title: 'Field technician travel & remote site safety',
        statement: 'Technicians deploy to remote onshore sites and ports across global markets.',
        dataPoints: [
          { label: 'Esbjerg, Denmark', detail: 'North Sea offshore marshalling port' }
        ],
        enabled: true
      }
    ]
  };
  let source = 'starter';
  const postedPayloads = [];

  const C = {
    state: { route: 'settings', runId: 'fixture', view: {}, drafts: {}, expanded: {} },
    panes: {},
    analyst: () => 'FLEMMING',
    humanise: v => String(v || '').replace(/[-_]/g, ' '),
    capital: v => v ? v.charAt(0).toUpperCase() + v.slice(1) : '',
    el: (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    },
    add: (parent, ...children) => {
      children.filter(c => c !== null && c !== undefined && c !== false).forEach(c => {
        parent.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
      return parent;
    },
    sectionHead: (title, tag = 'h2', extra) => C.add(C.el('div', 'section-head'), C.el(tag, null, title), extra),
    linkButton: (title, cb) => {
      const b = C.el('button', 'btn-link', title);
      b.type = 'button';
      b.addEventListener('click', cb);
      return b;
    },
    replace: (host, child) => host.replaceChildren(child)
  };
  dom.window.CTI = C;
  dom.window.confirm = () => true;
  dom.window.fetch = async (url, opts) => {
    if (url === '/api/settings') {
      return { ok: true, json: async () => ({ keys: [], config: [{ name: 'ENTRA_TENANT_ID', label: 'Tenant' }, { name: 'ENTRA_CLIENT_ID', label: 'Client' }, { name: 'AZURE_AI_FOUNDRY_ENDPOINT', label: 'Foundry' }], runsFolder: { path: 'C:\\runs', analyses: 2, writable: true } }) };
    }
    if (url === '/api/context-pack' && (!opts || !opts.method)) {
      return { ok: true, json: async () => ({ pack: storedPack, source, starterCardCount: 2 }) };
    }
    if (url === '/api/context-pack' && opts && opts.method === 'POST') {
      const body = JSON.parse(opts.body);
      postedPayloads.push(body);
      storedPack = { ...storedPack, ...body.pack, version: storedPack.version + 1, updatedBy: body.updatedBy };
      source = 'local-override';
      return { ok: true, json: async () => ({ ok: true, pack: storedPack, source, starterCardCount: 2 }) };
    }
    if (url === '/api/context-pack/reset') {
      source = 'starter';
      storedPack = { ...storedPack, version: 1 };
      return { ok: true, json: async () => ({ ok: true, pack: storedPack, source, starterCardCount: 2 }) };
    }
    throw new Error('Unexpected fetch: ' + url);
  };

  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  C.panes.settings();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  const sec = document.querySelector('#vestas-context-pack');
  assert.ok(sec);
  assert.match(sec.textContent, /Starter pack · v1/);
  assert.equal(sec.querySelectorAll('.ctx-row').length, 2);
  assert.equal(sec.querySelectorAll('.ctx-group').length, 2);
  // First visible group (operations) is selected in the right-hand detail pane by default, showing its Data points
  assert.match(document.querySelector('#ctx-detail-pane').textContent, /Field technician travel & remote site safety/);
  assert.match(document.querySelector('#ctx-detail-pane').textContent, /Esbjerg, Denmark/);
  assert.match(document.querySelector('#ctx-detail-pane').textContent, /North Sea offshore marshalling port/);

  // Inline "+ Add data point" adds a structured { label, detail } item directly in the inspector
  document.querySelector('#btn-add-datapoint').click();
  const dpLabelIn = document.querySelector('#ctx-dp-input-label');
  const dpDetailIn = document.querySelector('#ctx-dp-input-detail');
  dpLabelIn.value = 'Szczecin, Poland';
  dpLabelIn.dispatchEvent(new Event('input', { bubbles: true }));
  dpDetailIn.value = 'Baltic nacelle hub';
  dpDetailIn.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('.ctx-dp-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);
  const travelAfterDp = postedPayloads.at(-1).pack.cards.find(c => c.id === 'ops-travel');
  assert.equal(travelAfterDp.dataPoints.length, 2);
  assert.deepEqual(travelAfterDp.dataPoints[1], { label: 'Szczecin, Poland', detail: 'Baltic nacelle hub' });

  // Search matches data point text ("Szczecin")
  const searchIn = document.querySelector('#ctx-search-input');
  searchIn.value = 'szczecin';
  searchIn.dispatchEvent(new Event('input', { bubbles: true }));
  assert.equal(document.querySelectorAll('#vestas-context-pack .ctx-row').length, 1);
  searchIn.value = '';
  searchIn.dispatchEvent(new Event('input', { bubbles: true }));

  // Selecting the technology row updates the right-hand detail pane without any Verify internally block
  document.querySelector('.ctx-row[data-card-id="ops-scada"] .ctx-row-select').click();
  assert.match(document.querySelector('#ctx-detail-pane').textContent, /Vestas monitors global wind power plants remotely over OT\/SCADA links/);
  assert.doesNotMatch(document.querySelector('#ctx-detail-pane').textContent, /Verify internally/i);

  // Category-level action disables the operations group without row checkboxes
  assert.equal(sec.querySelectorAll('input[type="checkbox"]').length, 0);
  const opsGroupToggle = document.querySelector('.ctx-group[data-category="operations"] .ctx-group-toggle');
  opsGroupToggle.click();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);
  assert.equal(postedPayloads.at(-1).pack.cards.find(c => c.id === 'ops-travel').enabled, false);
  assert.equal(postedPayloads.at(-1).pack.cards.find(c => c.id === 'ops-scada').enabled, true);
  assert.match(document.querySelector('.ctx-row[data-card-id="ops-travel"]').textContent, /Off/);

  // Filter to Physical Security only
  const physBtn = [...document.querySelectorAll('#vestas-context-pack .seg-btn')].find(b => b.textContent === 'Physical');
  physBtn.click();
  assert.equal(document.querySelectorAll('#vestas-context-pack .ctx-row').length, 1);

  // Reset domain filter to All and add a new card without verifyInternally
  const allDomBtn = [...document.querySelectorAll('#vestas-context-pack .seg-btn')].find(b => b.textContent === 'All');
  allDomBtn.click();
  document.querySelector('#btn-add-context-card').click();

  const titleIn = document.querySelector('#ctx-edit-title');
  const stmtIn = document.querySelector('#ctx-edit-statement');
  titleIn.value = 'Port crane & heavy-lift vessel scheduling';
  titleIn.dispatchEvent(new Event('input', { bubbles: true }));
  stmtIn.value = 'Offshore nacelle installation depends on specialized heavy-lift jack-up vessels and port crane availability.';
  stmtIn.dispatchEvent(new Event('input', { bubbles: true }));

  const beforeAddLen = postedPayloads.length;
  document.querySelector('.ctx-editor-standalone').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  assert.equal(postedPayloads.length, beforeAddLen + 1);
  assert.equal(postedPayloads.at(-1).updatedBy, 'FLEMMING');
  const added = postedPayloads.at(-1).pack.cards[0];
  assert.equal(added.title, 'Port crane & heavy-lift vessel scheduling');
  assert.equal('verifyInternally' in added, false, 'Empty verifyInternally must be omitted for strict TS schema parity');
  assert.equal('dataPoints' in added, false, 'Empty dataPoints must be omitted for strict TS schema parity');
  assert.match(document.querySelector('#vestas-context-pack').textContent, /Customised locally · v4/);

  // Reset to starter pack
  const resetBtn = document.querySelector('#btn-reset-context-pack');
  assert.ok(resetBtn);
  resetBtn.click();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);
  assert.match(document.querySelector('#vestas-context-pack').textContent, /Starter pack · v1/);
});

test('Settings sub-tabs switch cleanly between Workflow models, Vestas context, Connections & keys, and Workspace', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4317/#/settings', runScripts: 'outside-only' });
  const { document, KeyboardEvent } = dom.window;
  document.body.setAttribute('data-run-id', 'fixture');
  dom.window.requestAnimationFrame = () => {};
  dom.window.setInterval = () => 1;
  dom.window.scrollTo = () => {};

  dom.window.fetch = async (url) => {
    if (url === '/api/auth/session') return { ok: true, json: async () => ({ enabled: false }) };
    if (url === '/api/copilot-settings') return { ok: true, json: async () => ({ settings: { model: 'gpt-5', stages: {} }, workflow: [{ id: 'memo-writer', label: 'Write memo', kind: 'ai', description: 'Draft memo' }] }) };
    if (url === '/api/copilot-models') return { ok: true, json: async () => ({ models: [{ id: 'gpt-5', name: 'GPT-5' }] }) };
    if (url.startsWith('/api/run?')) return { ok: true, text: async () => JSON.stringify({ runId: 'fixture', availableRuns: [], counts: { files: 0, events: 0, steps: 0 }, audit: { files: [], events: [], steps: [] }, journey: { brief: {}, sources: [], leads: [], rounds: [], memo: null } }) };
    if (url === '/api/settings') {
      return {
        ok: true,
        json: async () => ({
          keys: [{ name: 'SEERIST_API_KEY', label: 'Seerist API', set: true, lastFour: '1234' }],
          config: [
            { name: 'ENTRA_TENANT_ID', label: 'Entra tenant ID', configured: false, value: '' },
            { name: 'ENTRA_CLIENT_ID', label: 'Entra client ID', configured: false, value: '' },
            { name: 'AZURE_AI_FOUNDRY_ENDPOINT', label: 'Foundry endpoint', configured: false, value: '' }
          ],
          runsFolder: { path: 'C:\\runs', analyses: 3, writable: true }
        })
      };
    }
    if (url === '/api/context-pack') {
      return {
        ok: true,
        json: async () => ({
          source: 'starter',
          starterCardCount: 2,
          pack: {
            schemaVersion: 'organizational-context-pack-v1',
            id: 'vestas-strategic-context-pack',
            organizationName: 'Vestas',
            version: 1,
            updatedAt: '2026-04-20T09:00:00Z',
            updatedBy: 'starter-pack',
            governanceNote: 'Governed strategic context.',
            cards: [
              { id: 'c1', category: 'technology', domain: 'cti', title: 'SCADA', statement: 'Remote SCADA monitoring.', enabled: true },
              { id: 'c2', category: 'operations', domain: 'physical-security', title: 'Ports', statement: 'Port staging operations.', enabled: true }
            ]
          }
        })
      };
    }
    throw new Error('Unexpected fetch: ' + url);
  };

  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  for (let i = 0; i < 12; i++) await new Promise(setImmediate);

  // Default sub-tab: Workflow models
  assert.equal(document.getElementById('settings-tab-models').getAttribute('aria-selected'), 'true');
  assert.equal(document.getElementById('model-settings').hidden, false);
  assert.equal(document.getElementById('integration-settings').hidden, true);
  assert.equal(document.getElementById('settings-context-count').textContent, '2');
  assert.equal(document.getElementById('settings-context-count').hidden, false);

  // Click Vestas context sub-tab
  document.getElementById('settings-tab-context').click();
  assert.equal(dom.window.location.hash, '#/settings/context');
  assert.equal(document.getElementById('settings-tab-context').getAttribute('aria-selected'), 'true');
  assert.equal(document.getElementById('model-settings').hidden, true);
  assert.equal(document.getElementById('integration-settings').hidden, false);
  assert.ok(document.querySelector('#vestas-context-pack'));
  assert.equal(document.getElementById('h-set-keys'), null);
  assert.equal(document.getElementById('h-set-analyst'), null);

  // Keyboard ArrowRight -> Connections & keys
  document.getElementById('settings-tab-context').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(dom.window.location.hash, '#/settings/connections');
  assert.ok(document.getElementById('h-set-keys'));
  assert.ok(document.getElementById('h-set-entra'));
  assert.ok(document.getElementById('h-set-foundry'));
  assert.equal(document.querySelector('#vestas-context-pack'), null);

  // Click Workspace sub-tab
  document.getElementById('settings-tab-workspace').click();
  assert.equal(dom.window.location.hash, '#/settings/workspace');
  assert.ok(document.getElementById('h-set-analyst'));
  assert.ok(document.getElementById('h-set-runs'));
  assert.equal(document.getElementById('h-set-keys'), null);

  // Return to Workflow models
  document.getElementById('settings-tab-models').click();
  assert.equal(dom.window.location.hash, '#/settings');
  assert.equal(document.getElementById('model-settings').hidden, false);
  assert.equal(document.getElementById('integration-settings').hidden, true);
});


test('pipelineWindow renders live TypeScript pipeline-status-v1 stage, counts, and source rows', () => {
  const journey = {
    brief: {
      scope: { status: 'approved', audience: 'Executive leadership' },
      question: { id: 'rq-1', text: 'Did Poland face sabotage warnings?' },
      requirements: [{ irId: 'ir-1', text: 'Warnings' }],
      framed: true
    },
    sources: [],
    leads: [],
    rounds: [],
    memo: null
  };
  const h = harness(journey, 'memo', {
    pipeline: {
      schemaVersion: 'pipeline-status-v1',
      state: 'running',
      workerActive: true,
      currentStage: 'adjudication',
      stageDetail: 'Adjudicating adversarial challenges and preserving contested caveats...',
      counts: {
        discoveredCandidates: 18,
        seeristAnalysisFound: 2,
        externalArticlesCaptured: 4,
        sourcesAssured: 5,
        claimsBuilt: 7
      },
      sources: [
        { id: 'article-1', kind: 'external-article', title: 'Kyiv Post sabotage report', publisherHost: 'www.kyivpost.com', status: 'assured', observationCount: 3, url: 'https://www.kyivpost.com/post/1' }
      ]
    }
  });
  assert.match(h.document.body.textContent, /Adjudicating adversarial challenges/);
  const metricNums = [...h.document.querySelectorAll('.pipeline-metric strong')].map(n => n.textContent);
  assert.deepEqual(metricNums, ['18', '6', '5', '7']);
  assert.match(h.document.body.textContent, /Kyiv Post sabotage report/);
  assert.match(h.document.body.textContent, /Assured \(3\)/);
});

test('top-level 7-step process bar tracks New analysis, live AI stages monotonically, slim review, and publication', () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4318/#/new', runScripts: 'outside-only' });
  dom.window.fetch = async () => ({ ok: true, json: async () => ({ enabled: false }), text: async () => '{}' });
  dom.window.requestAnimationFrame = cb => cb();
  dom.window.setInterval = () => 1;
  dom.window.setTimeout = () => 1;
  dom.window.scrollTo = () => {};
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));

  const C = dom.window.CTI;
  const bar = dom.window.document.getElementById('process-bar');
  assert.equal(C.PROCESS_STEPS.length, 7);

  // 1. Initial #/new screen: visible, slim, Step 1 ready
  C.state.route = 'new';
  C.state.tab = 'brief';
  C.renderProcessBar();
  assert.equal(bar.hidden, false);
  assert.equal(bar.classList.contains('is-slim'), true);
  let steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps.length, 7);
  assert.equal(steps[0].classList.contains('is-current'), true);
  assert.equal(steps[0].getAttribute('aria-current'), 'step');
  assert.equal(bar.querySelector('.process-live'), null);

  // 2. Generating research plan on #/new: Step 1 lights up active/working + live AI spotlight
  C.state.newAnalysis = { generating: true, draftReady: false, approving: false, model: 'claude-sonnet-5.5' };
  C.renderProcessBar();
  assert.equal(bar.classList.contains('is-slim'), false);
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[0].classList.contains('is-active'), true);
  assert.equal(steps[0].classList.contains('is-working'), true);
  assert.match(bar.querySelector('.process-live').textContent, /Copilot working · claude-sonnet-5.5/);

  // 3. Draft plan ready on #/new: Step 1 done, Step 2 (Approve plan) active/human
  C.state.newAnalysis = { generating: false, draftReady: true, approving: false, model: 'claude-sonnet-5.5' };
  C.renderProcessBar();
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[0].classList.contains('is-done'), true);
  assert.equal(steps[1].classList.contains('is-active'), true);
  assert.equal(steps[1].classList.contains('is-human'), true);

  // 4. Live pipeline on #/review: Collect & screen stays at Step 3 across collection <-> relevance, adjudication lights Step 5
  const approvedBrief = {
    scope: { status: 'approved', audience: 'Leadership' },
    question: { id: 'rq-1', question: 'Did Poland face sabotage warnings?' },
    requirements: [{ irId: 'ir-1', text: 'Warnings' }]
  };
  C.state.route = 'review';
  C.state.tab = 'memo';
  C.state.stageModels = { challenge: { provider: 'github-copilot-sdk', model: 'claude-opus-5.5' } };
  C.state.view = {
    journey: { brief: approvedBrief, sources: [], leads: [], rounds: [], memo: null },
    pipeline: {
      state: 'running',
      workerActive: true,
      currentStage: 'relevance',
      stageDetail: 'Screening relevance (2): Reuters dispatch',
      counts: { discoveredCandidates: 14, externalArticlesCaptured: 2 }
    }
  };
  C.renderProcessBar();
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[2].classList.contains('is-working'), true, 'relevance stays on Step 3 (Collect & screen)');

  C.state.view.pipeline.currentStage = 'collection';
  C.renderProcessBar();
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[2].classList.contains('is-working'), true, 'subsequent URL fetch never jumps backward');

  C.state.view.pipeline.currentStage = 'adjudication';
  C.state.view.pipeline.stageDetail = 'Adjudicating adversarial challenges...';
  C.state.view.pipeline.counts = { discoveredCandidates: 18, externalArticlesCaptured: 4, sourcesAssured: 4, claimsBuilt: 6 };
  C.renderProcessBar();
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[0].classList.contains('is-done'), true);
  assert.equal(steps[1].classList.contains('is-done'), true);
  assert.equal(steps[2].classList.contains('is-done'), true);
  assert.equal(steps[3].classList.contains('is-done'), true);
  assert.equal(steps[4].classList.contains('is-working'), true);
  assert.equal(steps[5].classList.contains('is-upcoming'), true);
  assert.match(bar.querySelector('.process-live').textContent, /claude-opus-5.5/);
  assert.match(bar.querySelector('.process-live').textContent, /Adjudicating adversarial challenges/);

  // 5. Memo ready: Steps 1-6 done, Step 7 active/human, bar slims down (no live spotlight row)
  C.state.view.journey.memo = { gate: { status: 'ready' } };
  C.renderProcessBar();
  assert.equal(bar.classList.contains('is-slim'), true);
  assert.equal(bar.querySelector('.process-live'), null);
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[5].classList.contains('is-done'), true);
  assert.equal(steps[6].classList.contains('is-human'), true);

  // 6. Published: Step 7 marks published/done
  C.state.view.memoReview = { publishedArtifactRef: 'memo/published.json' };
  C.renderProcessBar();
  steps = [...bar.querySelectorAll('.process-step')];
  assert.equal(steps[6].classList.contains('is-published'), true);
  assert.match(steps[6].textContent, /Published/);

  // 7. Hidden on #/home and #/settings
  C.state.route = 'home';
  C.state.tab = 'now';
  C.renderProcessBar();
  assert.equal(bar.hidden, true);
  dom.window.close();
});

test('top-bar Test checkbox persists to localStorage, injects testMode into actions, and badges pipelineWindow', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4318/#/review', runScripts: 'outside-only' });
  const postedBodies = [];
  dom.window.fetch = async (url, opts) => {
    if (url === '/api/action') {
      postedBodies.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ ok: true, pipelineStatus: { status: 'running' } }) };
    }
    if (url === '/api/auth/session') return { ok: true, json: async () => ({ enabled: false }) };
    if (url === '/api/copilot-settings') return { ok: true, json: async () => ({ settings: { model: 'gpt-5', stages: {} }, workflow: [] }) };
    return { ok: true, json: async () => ({}), text: async () => JSON.stringify({ runId: 'fixture', availableRuns: [], counts: { files: 0, events: 0, steps: 0 }, audit: { files: [], events: [], steps: [] }, stages: { stages: [] }, journey: { brief: { scope: { status: 'approved', audience: 'Leadership' }, question: { id: 'rq-1', text: 'Test question?' }, requirements: [{ irId: 'ir-1', text: 'Req' }], framed: true }, sources: [], leads: [], rounds: [], memo: null }, pipeline: { status: 'idle', maxExternalArticles: 6 } }) };
  };
  dom.window.requestAnimationFrame = cb => cb();
  dom.window.setInterval = () => 1;
  dom.window.setTimeout = () => 1;
  dom.window.scrollTo = () => {};
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  const testBox = dom.window.document.getElementById('test-mode');
  const testWrap = dom.window.document.getElementById('test-mode-wrap');
  const analystIn = dom.window.document.getElementById('analyst-id');
  analystIn.value = 'FDIHR';
  analystIn.dispatchEvent(new dom.window.Event('input', { bubbles: true }));

  assert.ok(testBox, 'Expected #test-mode checkbox in topbar');
  assert.equal(testBox.checked, false);
  assert.equal(dom.window.CTI.testMode(), false);

  testBox.checked = true;
  testBox.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  assert.equal(dom.window.CTI.testMode(), true);
  assert.equal(dom.window.localStorage.getItem('cti_test_mode'), '1');
  assert.equal(testWrap.classList.contains('is-active'), true);
  assert.match(dom.window.document.getElementById('pane-memo').textContent, /Test mode \(no Seerist key\)/);

  const runBtn = [...dom.window.document.querySelectorAll('#pane-memo button')].find(b => b.textContent === 'Generate memo automatically');
  assert.ok(runBtn);
  runBtn.click();
  for (let i = 0; i < 6; i++) await new Promise(setImmediate);
  assert.equal(postedBodies.length, 1);
  assert.equal(postedBodies[0].action, 'run-pipeline');
  assert.equal(postedBodies[0].testMode, true);
  dom.window.close();
});

test('Edit research plan from failed Step 3 pipelineWindow navigates to #/new with pre-populated plan, open scope drawer, and fresh revision runId', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4318/#/review', runScripts: 'outside-only' });
  const { document, Event } = dom.window;
  document.body.setAttribute('data-run-id', 'baltic-cable-2026-12');

  const runPayload = {
    runId: 'baltic-cable-2026-12',
    availableRuns: [
      { runId: 'baltic-cable-2026-12', status: 'failed' },
      { runId: 'baltic-cable-2026-12-2', status: 'failed' }
    ],
    counts: { files: 4, events: 4, steps: 3 },
    audit: { files: [], events: [], steps: [] },
    stages: { stages: [] },
    panel1: { stages: [] },
    synthesis: [],
    sources: [],
    exceptions: [],
    files: [],
    events: [],
    pipeline: {
      schemaVersion: 'pipeline-status-v1',
      state: 'failed',
      workerActive: false,
      currentStage: 'relevance',
      error: 'No in-window sources passed relevance screening (late-2026 window missed December 2025 incident).',
      maxExternalArticles: 8
    },
    journey: {
      brief: {
        scope: {
          status: 'approved',
          approvedBy: 'FDIHR',
          researchThesis: 'Did the December 2025 Baltic subsea cable outage stem from deliberate anchor dragging?',
          purpose: 'Brief security leadership on December 2025 Baltic subsea infrastructure sabotage.',
          threatTopic: 'Baltic subsea cable sabotage',
          audience: 'Executive security committee',
          geographies: ['Baltic Sea', 'Finland'],
          from: '2026-10-10T00:00:00.000Z',
          to: '2026-12-09T23:59:59.999Z',
          requestedOutput: 'brief',
          includeOrganizationalRelevance: false,
          relPath: 'memo-scopes/s1/v1/approved-memo-scope.json'
        },
        question: {
          id: 'rq-01',
          question: 'What verified evidence links the December 2025 Baltic cable outage to deliberate anchor dragging?',
          rationale: 'Tests attribution and intent behind the subsea outage.',
          approvedBy: 'FDIHR',
          relPath: 'research-questions/rq-01/approved-research-question.json'
        },
        requirements: [
          { irId: 'ir-01', text: 'What official maritime investigations identified the vessel involved?' },
          { irId: 'ir-02', text: 'What technical or AIS anomalies preceded the cable rupture?' }
        ],
        discoveries: [
          {
            planId: 'dp-01',
            relPath: 'discoveries/dp-01/discovery-results.json',
            apiCalls: 3,
            candidateCount: 0,
            queries: ['baltic cable outage', 'finland subsea anchor', 'vessel ais anomaly'],
            rankingTerms: ['baltic', 'subsea', 'anchor', 'finland'],
            minimumScore: 5
          }
        ],
        framed: true
      },
      sources: [],
      leads: [],
      rounds: [],
      memo: null
    }
  };

  dom.window.fetch = async (url) => {
    if (url === '/api/auth/session') return { ok: true, json: async () => ({ enabled: false }) };
    if (url === '/api/copilot-settings') return { ok: true, json: async () => ({ settings: { model: 'gpt-5', stages: {} }, workflow: [] }) };
    return { ok: true, json: async () => runPayload, text: async () => JSON.stringify(runPayload) };
  };
  dom.window.requestAnimationFrame = cb => cb();
  dom.window.setInterval = () => 1;
  dom.window.setTimeout = () => 1;
  dom.window.scrollTo = () => {};
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  document.dispatchEvent(new Event('DOMContentLoaded'));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  const memoButtons = [...document.querySelectorAll('#pane-memo button')].map(b => b.textContent);
  assert.ok(memoButtons.includes('Resume automated pipeline'));
  assert.ok(memoButtons.includes('Edit research plan'));

  const editBtn = [...document.querySelectorAll('#pane-memo button')].find(b => b.textContent === 'Edit research plan');
  editBtn.click();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  assert.equal(dom.window.location.hash, '#/new');
  assert.equal(document.getElementById('pane-brief').hidden, false);
  assert.equal(document.getElementById('brief-new').hidden, false);
  assert.equal(document.getElementById('in-run-id').value, 'baltic-cable-2026-12-3');
  assert.equal(document.getElementById('run-id-hint').textContent, 'Available.');
  assert.equal(document.getElementById('in-question').value, 'Did the December 2025 Baltic subsea cable outage stem from deliberate anchor dragging?');
  assert.equal(document.getElementById('in-purpose').value, 'Brief security leadership on December 2025 Baltic subsea infrastructure sabotage.');
  assert.equal(document.getElementById('in-topic').value, 'Baltic subsea cable sabotage');
  assert.equal(document.getElementById('in-geo').value, 'Baltic Sea, Finland');
  assert.equal(document.getElementById('in-audience').value, 'Executive security committee');
  assert.equal(document.getElementById('in-output').value, 'brief');
  assert.equal(document.getElementById('in-from').value, '2026-10-10');
  assert.equal(document.getElementById('in-to').value, '2026-12-09');
  assert.equal(document.getElementById('in-org-relevance').checked, false);
  assert.equal(document.getElementById('in-max-external').value, '8');
  assert.equal(document.getElementById('plan-scope').open, true);
  assert.equal(document.activeElement.id, 'in-from');
  assert.equal([...document.querySelectorAll('[data-window-days]')].every(b => b.getAttribute('aria-pressed') === 'false'), true);

  assert.equal(document.getElementById('generated-plan').hidden, false);
  assert.equal(document.querySelectorAll('#generated-plan-questions .plan-question').length, 2);
  assert.equal(document.getElementById('in-disc-queries').value, 'baltic cable outage\nfinland subsea anchor\nvessel ais anomaly');
  assert.equal(document.getElementById('in-disc-terms').value, 'baltic, subsea, anchor, finland');
  assert.equal(document.getElementById('in-disc-score').value, '5');
  assert.match(document.getElementById('draft-question-status').textContent, /Loaded plan from baltic-cable-2026-12/);

  // Adjusting the date window to December 2025 naturally invalidates the stale generated plan for clean regeneration
  const fromIn = document.getElementById('in-from');
  fromIn.value = '2025-12-01';
  fromIn.dispatchEvent(new Event('change', { bubbles: true }));
  assert.equal(document.getElementById('generated-plan').hidden, true);
  assert.match(document.getElementById('draft-question-status').textContent, /Thesis or scope changed\. Generate a new plan to match\./);
  assert.equal(document.getElementById('btn-draft-question').textContent, 'Generate research plan');
  dom.window.close();
});

test('renderApproved on #/intent renders Edit research plan and increments -vN runId revisions cleanly', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4318/#/intent', runScripts: 'outside-only' });
  const { document, Event } = dom.window;
  document.body.setAttribute('data-run-id', 'poland-rail-v2');

  const runPayload = {
    runId: 'poland-rail-v2',
    availableRuns: [{ runId: 'poland-rail-v2', status: 'intent-approved' }],
    counts: { files: 3, events: 3, steps: 3 },
    audit: { files: [], events: [], steps: [] },
    stages: { stages: [] },
    panel1: { stages: [] },
    synthesis: [],
    sources: [],
    exceptions: [],
    files: [],
    events: [],
    journey: {
      brief: {
        scope: {
          status: 'approved',
          approvedBy: 'FDIHR',
          researchThesis: 'Did Polish rail sabotage warnings disrupt freight corridors?',
          purpose: 'Assess freight disruption risk.',
          threatTopic: 'Polish rail sabotage',
          audience: 'Operations leadership',
          geographies: ['Poland'],
          from: '2026-11-01',
          to: '2026-11-30',
          requestedOutput: 'memo',
          includeOrganizationalRelevance: true,
          relPath: 'memo-scopes/s1/v1/approved-memo-scope.json'
        },
        question: {
          id: 'rq-01',
          question: 'Did November 2026 sabotage warnings disrupt Polish rail freight?',
          rationale: 'Evaluates operational freight impact.',
          approvedBy: 'FDIHR',
          relPath: 'research-questions/rq-01/approved-research-question.json'
        },
        requirements: [{ irId: 'ir-01', text: 'Which corridors faced police readiness measures?' }],
        discoveries: [],
        framed: true
      },
      sources: [],
      leads: [],
      rounds: [],
      memo: null
    }
  };

  dom.window.fetch = async (url) => {
    if (url === '/api/auth/session') return { ok: true, json: async () => ({ enabled: false }) };
    if (url === '/api/copilot-settings') return { ok: true, json: async () => ({ settings: { model: 'gpt-5', stages: {} }, workflow: [] }) };
    return { ok: true, json: async () => runPayload, text: async () => JSON.stringify(runPayload) };
  };
  dom.window.requestAnimationFrame = cb => cb();
  dom.window.setInterval = () => 1;
  dom.window.setTimeout = () => 1;
  dom.window.scrollTo = () => {};
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  document.dispatchEvent(new Event('DOMContentLoaded'));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  const editBtn = [...document.querySelectorAll('#brief-run button')].find(b => b.textContent === 'Edit research plan');
  assert.ok(editBtn, 'Expected Edit research plan button on #/intent approved plan view');
  editBtn.click();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  assert.equal(dom.window.location.hash, '#/new');
  assert.equal(document.getElementById('in-run-id').value, 'poland-rail-3');
  assert.equal(document.getElementById('run-id-hint').textContent, 'Available.');
  assert.equal(document.getElementById('in-geo').value, 'Poland');
  assert.equal(document.getElementById('in-from').value, '2026-11-01');
  assert.equal(document.getElementById('in-to').value, '2026-11-30');
  assert.equal(document.getElementById('plan-scope').open, true);
  assert.equal(document.activeElement.id, 'in-from');
  dom.window.close();
});

test('Step 3 #/review deduplicates lead + captured rows and opens Source Inspector drawer on row click', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:4317/?run=analysis-2026-12-2#/review', runScripts: 'outside-only' });
  const { document } = dom.window;

  const sharedUrl = 'https://www.reuters.com/world/test-fixture-4a8a421897-dispatch-01';
  const runPayload = {
    runId: 'analysis-2026-12-2',
    availableRuns: [{ runId: 'analysis-2026-12-2', status: 'failed' }],
    panel1: { stages: [] },
    synthesis: [],
    sources: [],
    exceptions: [],
    files: [],
    events: [],
    counts: { leads: 2, capturedSources: 2, assuredSources: 1, claims: 0, files: 0, events: 0 },
    pipeline: {
      status: 'failed',
      currentStage: 'relevance',
      testMode: true,
      error: 'No discovered sources passed time-window and relevance checks.',
      counts: { discoveredCandidates: 2, seeristAnalysisFound: 1, externalArticlesCaptured: 1, sourcesAssured: 1, claimsBuilt: 0 },
      sources: [
        { id: 'seerist-test-seerist-ana-01', kind: 'seerist-analysis', title: '[TEST] Analytical brief', publisherHost: 'app.seerist.com', status: 'gap-logged' },
        { id: 'article-59563fe59c4f', kind: 'external-article', title: '[TEST] Wire dispatch', url: sharedUrl, publisherHost: 'www.reuters.com', status: 'assured', observationCount: 2 }
      ]
    },
    journey: {
      brief: {
        scope: { researchThesis: 'Poland incident', geographies: ['Poland'], audience: 'Leadership', requestedOutput: 'memo', from: '2025-12-01', to: '2025-12-31' },
        question: { question: 'Did a cyber incident hit Polish infrastructure in December 2025?', rationale: 'Verify reporting' },
        requirements: [{ irId: 'ir-01', text: 'What disruptions were reported?' }],
        discoveries: [],
        framed: true
      },
      sources: [
        { id: 'test-seerist-ana-01', title: '[TEST] Analytical brief', publisher: '', url: '', state: 'pending', current: { key: 'retrieve', label: 'RSS source' }, lead: { sourceType: 'analysis' } },
        { id: 'test-seerist-news-01', title: '[TEST] Wire dispatch', publisher: '', url: sharedUrl, state: 'pending', current: { key: 'retrieve', label: 'RSS source' }, lead: { sourceType: 'news', sourceUrl: sharedUrl } },
        { id: 'article-59563fe59c4f', title: '[TEST] Wire dispatch', publisher: 'www.reuters.com', url: sharedUrl, state: 'done', current: { key: 'admit', label: 'Admitted' } }
      ],
      leads: [],
      rounds: [],
      memo: null
    }
  };

  let fetchedSourceUrl = '';
  dom.window.fetch = async (url) => {
    if (url === '/api/auth/session') return { ok: true, json: async () => ({ enabled: false }) };
    if (url === '/api/copilot-settings') return { ok: true, json: async () => ({ settings: { model: 'gpt-5', stages: {} }, workflow: [] }) };
    if (String(url).startsWith('/api/source?')) {
      fetchedSourceUrl = String(url);
      return {
        ok: true,
        json: async () => ({
          id: 'article-59563fe59c4f',
          title: '[TEST] Wire dispatch',
          publisher: 'www.reuters.com',
          url: sharedUrl,
          isSimulatedUrl: true,
          testMode: true,
          publishedAt: '2025-12-18T10:00:00Z',
          status: 'assured',
          discovery: { score: 9, tier: 3, tierLabel: 'Tier 3 · Wire', matchedTerms: ['Poland'] },
          capture: { state: 'captured', charCount: 412, summary: '', text: 'Polish heating operators logged SCADA anomalies on 18 December 2025.', failureReason: '' },
          relevance: { verdict: 'relevant', rationale: 'Directly addresses December 2025 Polish operator incidents.', model: 'claude-haiku-5.5', support: [{ quote: 'Polish heating operators logged SCADA anomalies', relationToQuestion: 'Confirms incident report.' }], limitations: [] },
          assurance: { status: 'assured', observationCount: 1, observations: [{ observationId: 'obs-1', quote: 'Polish heating operators logged SCADA anomalies on 18 December 2025.', text: '', claimKind: 'event', attribution: 'direct', attributedTo: '', irIds: ['ir-01'], irQuestions: [{ irId: 'ir-01', text: 'What disruptions were reported?' }] }] }
        })
      };
    }
    return { ok: true, json: async () => runPayload, text: async () => JSON.stringify(runPayload) };
  };
  dom.window.requestAnimationFrame = cb => cb();
  dom.window.setInterval = () => 1;
  dom.window.setTimeout = () => 1;
  dom.window.scrollTo = () => {};
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  dom.window.eval(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'));
  document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  // Question is promoted to the h2 page heading on Step 3 (#/review without memo), and duplicate .process-live strip is suppressed
  assert.equal(document.querySelector('#run-head h2').textContent, 'Did a cyber incident hit Polish infrastructure in December 2025?');
  assert.equal(document.querySelector('#process-bar .process-live'), null, 'Expected .process-live suppressed when .pipeline-card is mounted');

  // 3 raw entries (Seerist + duplicate lead + captured article) collapse into 2 deduplicated rows with publishers filled
  const rows = [...document.querySelectorAll('.pipeline-sources-table tbody tr')];
  assert.equal(rows.length, 2, 'Expected duplicate URL lead + article rows to collapse into 1 row');
  assert.match(rows[0].textContent, /app\.seerist\.com/);
  assert.match(rows[1].textContent, /www\.reuters\.com/);
  assert.match(rows[1].textContent, /Assured \(2\)/);

  // Clicking the row opens the Source Inspector sheet with quotes, relevance rationale, and captured text
  rows[1].click();
  for (let i = 0; i < 8; i++) await new Promise(setImmediate);

  assert.match(fetchedSourceUrl, /id=article-59563fe59c4f/);
  const sheet = document.getElementById('artifact-sheet');
  assert.equal(sheet.hidden, false);
  assert.equal(document.getElementById('viewer-heading').textContent, 'Source inspector');
  assert.match(sheet.textContent, /Verified verbatim quotes/);
  assert.match(sheet.textContent, /Directly addresses December 2025 Polish operator incidents/);
  assert.match(sheet.textContent, /Polish heating operators logged SCADA anomalies/);
  dom.window.close();
});

test('Gate 2 review pane preserves DOM focus in place, traverses duplicate claims with J/K, steps caveats, filters sources, and defaults overlay by role', async () => {
  const dupSentence = 'Polish police entered full readiness over sabotage warnings.';
  const dupMarkdown = [
    '# Sabotage Watch (php & ics)',
    '',
    '## Bottom line',
    '',
    dupSentence + ' Authorities have not reported a confirmed incursion.',
    '',
    '## Key judgements',
    '',
    '- ' + dupSentence,
    ''
  ].join('\n');

  const journey = readyMemoJourney();
  journey.memo.limitedEvidence = true;
  journey.memo.claims['claim-2'].sources[0] = {
    noteId: 'note-2',
    candidateId: 'seerist-lead-99',
    title: '[TEST] Seerist threat brief',
    publisher: 'Seerist',
    url: '',
    publishedAt: '2026-11-05T08:00:00Z',
    quotes: [{ quote: 'Authorities have not reported a confirmed incursion.' }]
  };
  journey.leads = [{ providerItemId: 'seerist-lead-99', title: '[TEST] Seerist threat brief', sourceUrl: '' }];

  let inspected = null;
  const h = harness(journey, 'memo', { memoReview: reviewReady(), markdown: dupMarkdown });
  h.C.openSourceInspector = req => { inspected = req; };
  await h.flush();

  // Analyst defaults to Evidence overlay ON, matching swatches visible, acronyms preserved in title, limited banner inside page
  const overlayBtn = h.document.querySelector('.review-toolbar .seg-btn[data-review-mode="confidence"]');
  const readBtn = h.document.querySelector('.review-toolbar .seg-btn[data-review-mode="text"]');
  assert.equal(overlayBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(readBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(h.document.querySelector('#review-legend').hidden, false);
  assert.match(h.document.querySelector('.page h3.doc-title').textContent, /PHP & ICS/);
  assert.equal(h.document.querySelector('.page .memo-banner'), null);
  assert.match(h.document.querySelector('.review-pillar .memo-banner').textContent, /Limited evidence base/);

  // Clicking a claim keeps the exact same DOM node & focus without tearing down #doc
  const claims = [...h.document.querySelectorAll('.page .claim')];
  assert.equal(claims.length, 3, 'Expected duplicate sentence occurrences to each receive a distinct claim node');
  assert.equal(claims[0].getAttribute('data-claim-idx'), '0');
  assert.equal(claims[1].getAttribute('data-claim-idx'), '1');
  assert.equal(claims[2].getAttribute('data-claim-idx'), '2');
  claims[0].focus();
  claims[0].click();
  assert.strictEqual(h.document.querySelector('.page .claim[data-claim-idx="0"]'), claims[0]);
  assert.strictEqual(h.document.activeElement, claims[0]);
  assert.equal(h.document.querySelector('#review-claim-pos').textContent, 'Claim 1 / 3');

  // J advances 0 -> 1 -> 2 even when claim 0 and claim 2 share identical text
  const KeyEvt = h.document.defaultView.KeyboardEvent;
  h.C.reviewKey(new KeyEvt('keydown', { key: 'j' }));
  assert.equal(h.document.querySelector('#review-claim-pos').textContent, 'Claim 2 / 3');
  assert.equal(claims[1].getAttribute('aria-pressed'), 'true');
  h.C.reviewKey(new KeyEvt('keydown', { key: 'j' }));
  assert.equal(h.document.querySelector('#review-claim-pos').textContent, 'Claim 3 / 3');
  assert.equal(claims[2].getAttribute('aria-pressed'), 'true');
  assert.equal(claims[0].getAttribute('aria-pressed'), 'false');

  // Next caveat jumps cleanly to the contested claim (index 1)
  const cavBtn = h.document.querySelector('#btn-next-caveat');
  assert.ok(cavBtn);
  cavBtn.click();
  assert.equal(h.document.querySelector('#review-claim-pos').textContent, 'Claim 2 / 3');
  assert.equal(claims[1].getAttribute('aria-pressed'), 'true');

  // Escape hierarchy: first dismisses open hover card and restores focus without clearing pinned claim; second clears selection
  claims[1].dispatchEvent(new h.document.defaultView.Event('mouseenter'));
  assert.equal(h.document.querySelector('#claim-hover-card').hidden, false);
  h.C.reviewKey(new KeyEvt('keydown', { key: 'Escape' }));
  assert.equal(h.document.querySelector('#claim-hover-card').hidden, true);
  assert.strictEqual(h.document.activeElement, claims[1]);
  assert.equal(claims[1].getAttribute('aria-pressed'), 'true');
  h.C.reviewKey(new KeyEvt('keydown', { key: 'Escape' }));
  assert.equal(claims[1].getAttribute('aria-pressed'), 'false');
  assert.equal(h.document.querySelector('#review-claim-pos').textContent, '0 / 3 claims');

  // Sources endnote: strips [TEST] into badge, highlights citing claims, and inspects URL-less Seerist source
  const endnotes = [...h.document.querySelectorAll('.endnotes li')];
  assert.equal(endnotes.length, 2);
  assert.ok(endnotes[1].querySelector('.test-pill'), 'Expected [TEST] prefix stripped into .test-pill');
  const filterBtn = endnotes[1].querySelector('.endnote-filter');
  filterBtn.click();
  assert.equal(filterBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(claims[1].classList.contains('is-source-match'), true);
  assert.equal(claims[0].classList.contains('is-source-dim'), true);
  assert.equal(h.document.querySelector('#review-source-filter').hidden, false);
  const inspectBtn = endnotes[1].querySelector('.endnote-inspect');
  assert.ok(inspectBtn);
  inspectBtn.click();
  assert.deepEqual(JSON.parse(JSON.stringify(inspected)), { id: 'seerist-lead-99', url: '', title: 'Seerist threat brief' });

  // Mode toggle updates classes in place without tearing down DOM
  readBtn.click();
  assert.equal(readBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(h.document.querySelector('#review-legend').hidden, true);
  assert.equal(claims[1].classList.contains('is-evidence'), false);
  assert.strictEqual(h.document.querySelector('.page .claim[data-claim-idx="1"]'), claims[1]);

  // Stakeholder defaults to Read mode (overlay off)
  const shJourney = readyMemoJourney();
  shJourney.memo.gate = { status: 'published' };
  const sh = harness(shJourney, 'memo', {
    memoReview: { ...reviewReady(), publishedArtifactRef: 'runs/fixture/published/memo.md' },
    markdown: dupMarkdown
  });
  sh.C.access = () => ({ id: 'stakeholder', canReviewAndPublish: false, canViewUnpublished: false });
  sh.C.panes.memo();
  await sh.flush();
  assert.equal(sh.document.querySelector('.review-toolbar .seg-btn[data-review-mode="text"]').getAttribute('aria-pressed'), 'true');
  assert.equal(sh.document.querySelector('#review-legend').hidden, true);
});




