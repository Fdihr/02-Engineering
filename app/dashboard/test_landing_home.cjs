const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

function sampleRuns() {
  return [
    {
      runId: 'seerist-2026-12-12',
      mtimeMs: Date.parse('2026-12-12T10:00:00Z'),
      updatedAt: '2026-12-12T10:00:00Z',
      status: 'ready-for-review',
      hasMemo: true,
      memoId: 'm-nordic',
      headline: 'Nordic offshore wind OT remote-access targeting in Q4 2026',
      question: 'Are state-aligned actors targeting Nordic offshore wind remote access?',
      bluf: 'State-aligned operators systematically probed vendor VPN gateways serving three North Sea turbine parks.',
      leadJudgement: {
        text: 'Reconnaissance reflects pre-positioning against energy telemetry rather than imminent disruption.',
        confidence: 'moderate'
      },
      deliverableType: 'memo',
      audience: 'Executive Leadership',
      geographies: ['Northern Europe', 'Denmark'],
      timeWindow: { from: '2026-10-01', to: '2026-12-12' },
      relevance: 'direct',
      sourceCount: 14
    },
    {
      runId: 'seerist-2026-12-03',
      mtimeMs: Date.parse('2026-12-03T12:00:00Z'),
      updatedAt: '2026-12-03T12:00:00Z',
      publishedAt: '2026-12-03T14:30:00Z',
      publishedBy: 'lead-analyst',
      status: 'published',
      hasMemo: true,
      memoId: 'm-baltic',
      headline: 'Baltic subsea cable surveillance and repair-vessel contention',
      question: 'Does commercial vessel loitering raise Baltic export-cable disruption risk?',
      bluf: 'Recurring unflagged commercial vessel loitering along export cable corridors increases physical inspection load.',
      leadJudgement: {
        text: 'Repair-vessel availability will tighten across winter maintenance windows.',
        confidence: 'high'
      },
      deliverableType: 'brief',
      audience: 'Offshore Operations',
      geographies: ['Baltic Sea'],
      timeWindow: { from: '2026-09-01', to: '2026-12-03' },
      relevance: 'direct',
      sourceCount: 18
    },
    {
      runId: 'seerist-2026-11-26',
      mtimeMs: Date.parse('2026-11-26T09:00:00Z'),
      updatedAt: '2026-11-26T09:00:00Z',
      publishedAt: '2026-11-26T16:00:00Z',
      publishedBy: 'lead-analyst',
      status: 'published',
      hasMemo: true,
      memoId: 'm-substation',
      headline: 'European substation contractor ransomware wave, Q4 outlook',
      question: 'How does contractor ransomware affect European commissioning?',
      bluf: 'Three tier-2 electrical contractors suffered double-extortion intrusions with indirect portal exposure.',
      deliverableType: 'assessment',
      audience: 'Executive Leadership',
      geographies: ['Germany', 'Northern Europe'],
      timeWindow: { from: '2026-09-15', to: '2026-11-26' },
      relevance: 'indirect',
      sourceCount: 11
    },
    {
      runId: 'seerist-2026-12-09-int',
      mtimeMs: Date.parse('2026-12-09T08:00:00Z'),
      updatedAt: '2026-12-09T08:00:00Z',
      status: 'interrupted',
      hasMemo: false,
      headline: 'Polish grid cyber disruption claims, Dec 2025',
      question: 'Did a cyber attack disrupt Polish infrastructure in Dec 2025?',
      pipelineStage: 'relevance',
      pipelineMessage: 'Interrupted during lead screening',
      sourceCount: 0
    },
    {
      runId: 'seerist-2026-12-08-fail',
      mtimeMs: Date.parse('2026-12-08T08:00:00Z'),
      updatedAt: '2026-12-08T08:00:00Z',
      status: 'failed',
      hasMemo: false,
      headline: 'Documented evidence of a cooling incident in Europe',
      question: 'Documented evidence of a cooling incident in Europe',
      pipelineStage: 'collection',
      pipelineMessage: 'Seerist API rate limit',
      sourceCount: 0
    }
  ];
}

async function bootLanding({ availableRuns, authSession = { enabled: false, authenticated: false }, hash = '#/home', activeRunId } = {}) {
  const html = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8')
    .replaceAll('$run_id', activeRunId || (availableRuns[0] && availableRuns[0].runId) || 'empty-run')
    .replaceAll('$poll_ms', '60000')
    .replace(/<script src="\/run_view\.js" defer><\/script>/, '')
    .replace(/<script src="\/run_panes\.js" defer><\/script>/, '');

  const dom = new JSDOM(html, {
    url: 'http://127.0.0.1:4317/' + hash,
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.scrollTo = () => {};
  window.requestAnimationFrame = fn => fn();

  const viewPayload = {
    runId: activeRunId || (availableRuns[0] && availableRuns[0].runId) || 'empty-run',
    generatedAt: '2026-12-12T10:05:00Z',
    availableRuns,
    counts: { assuredSources: 14, events: 4 },
    journey: {
      brief: { question: { question: 'Sample question' }, requirements: [] },
      memo: null
    }
  };

  window.fetch = async url => {
    const u = String(url);
    if (u.startsWith('/api/auth/session')) {
      return { ok: true, json: async () => authSession, text: async () => JSON.stringify(authSession) };
    }
    if (u.startsWith('/api/copilot-settings')) {
      const payload = { ok: true, model: null, stages: {}, workflow: [] };
      return { ok: true, json: async () => payload, text: async () => JSON.stringify(payload) };
    }
    if (u.startsWith('/api/copilot-models')) {
      const payload = { ok: true, models: [] };
      return { ok: true, json: async () => payload, text: async () => JSON.stringify(payload) };
    }
    if (u.startsWith('/api/run')) {
      return { ok: true, json: async () => viewPayload, text: async () => JSON.stringify(viewPayload) };
    }
    return { ok: true, json: async () => ({}), text: async () => '{}' };
  };

  // Prevent dangling poll intervals from holding the Node event loop open
  window.setInterval = () => 0;

  window.eval(fs.readFileSync(path.join(__dirname, 'run_view.js'), 'utf8'));
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  await new Promise(resolve => setTimeout(resolve, 25));
  return { dom, window, document: window.document };
}

test('Analyst landing renders Desk & Archive with lead sheet, workbench queue, and live library filters', async () => {
  const { window, document } = await bootLanding({ availableRuns: sampleRuns() });
  const pane = document.getElementById('pane-now');

  assert.equal(document.getElementById('nav-home').textContent, 'Analyses');
  assert.equal(document.getElementById('nav-new'), null, 'redundant New analysis link is omitted from the top bar');
  assert.equal(document.getElementById('shell-run-wrap').hidden, true, 'raw run selector stays hidden on #/home');
  assert.equal(document.getElementById('test-mode-wrap').hidden, false, 'Analyst view exposes Test mode toggle');
  assert.equal(document.getElementById('analyst-id').classList.contains('missing'), false, 'analyst ID has no unprompted error state on landing');
  assert.ok(document.getElementById('btn-home-new'), 'Analyst view exposes single New analysis CTA');

  // Featured lead sheet leads with newest memo headline (no eyebrow above heading)
  assert.equal(pane.querySelector('.desk-lead-title').textContent, 'Nordic offshore wind OT remote-access targeting in Q4 2026');
  assert.ok(pane.querySelector('.desk-lead .mark.ready'), 'Ready for review uses Blue Sky ready mark');
  assert.match(pane.querySelector('.desk-judgement-text').textContent, /pre-positioning against energy telemetry/);

  // Right rail shows Workbench queue with accurate counts, excludes open lead memo, and surfaces incomplete runs
  assert.equal(pane.querySelector('.desk-rail-head h3').textContent, 'Workbench queue');
  const statNums = Array.from(pane.querySelectorAll('.desk-stat-num')).map(n => n.textContent);
  assert.deepEqual(statNums, ['2', '1', '2']);
  const queueTitles = Array.from(pane.querySelectorAll('.desk-queue-title')).map(n => n.textContent);
  assert.ok(!queueTitles.some(t => /Nordic offshore wind/.test(t)), 'open lead memo is not duplicated in Workbench queue');
  assert.ok(queueTitles.some(t => /Polish grid/.test(t)));
  assert.ok(queueTitles.some(t => /cooling incident/.test(t)));
  assert.ok(pane.querySelector('.desk-rail .mark.attention'), 'Interrupted run uses amber attention mark');
  assert.ok(pane.querySelector('.desk-rail .mark.failed'), 'Failed run uses red failed mark');

  // Unfiltered Briefing library shows the 2 earlier memos (not duplicating the lead sheet)
  assert.equal(pane.querySelectorAll('.folio-card').length, 2);

  // Live search searches across ALL memos (including the lead sheet) without replacing the search input
  const search = document.getElementById('home-search');
  search.value = 'Nordic';
  search.dispatchEvent(new window.Event('input'));
  assert.equal(document.getElementById('home-search'), search, 'search input element stays mounted while typing');
  const filteredTitles = Array.from(pane.querySelectorAll('.folio-title')).map(n => n.textContent);
  assert.deepEqual(filteredTitles, ['Nordic offshore wind OT remote-access targeting in Q4 2026']);

  // Clear search and test status segmented filter ("Published")
  search.value = '';
  search.dispatchEvent(new window.Event('input'));
  const pubBtn = Array.from(pane.querySelectorAll('.desk-seg .seg-btn')).find(b => b.textContent === 'Published');
  pubBtn.click();
  const pubTitles = Array.from(pane.querySelectorAll('.folio-title')).map(n => n.textContent);
  assert.equal(pubTitles.length, 2);
  assert.ok(pubTitles.every(t => !/Nordic/.test(t)));
});

test('Stakeholder view hides analyst chrome, restricts to published briefings, exposes coverage filters, and guards analyst routes', async () => {
  const { window, document } = await bootLanding({ availableRuns: sampleRuns() });
  const pane = document.getElementById('pane-now');

  document.getElementById('role-btn-stakeholder').click();

  assert.equal(document.getElementById('nav-home').textContent, 'Briefings');
  assert.equal(document.getElementById('nav-new'), null);
  assert.equal(document.getElementById('nav-audit').hidden, true);
  assert.equal(document.getElementById('nav-settings').hidden, true);
  assert.equal(document.getElementById('shell-run-wrap').hidden, true);
  assert.equal(document.getElementById('shell-analyst-wrap').hidden, true);
  assert.equal(document.getElementById('test-mode-wrap').hidden, true, 'Stakeholder view hides Test mode toggle');
  assert.equal(document.getElementById('btn-home-new'), null);

  // Lead briefing switches to newest PUBLISHED memo (never shows review-ready or failed runs)
  assert.equal(pane.querySelector('.desk-lead-title').textContent, 'Baltic subsea cable surveillance and repair-vessel contention');
  assert.doesNotMatch(pane.textContent, /Polish grid cyber disruption/);
  assert.doesNotMatch(pane.textContent, /cooling incident/);

  // Right rail adapts to Coverage snapshot with clickable region filter
  assert.equal(pane.querySelector('.desk-rail-head h3').textContent, 'Coverage snapshot');
  const statNums = Array.from(pane.querySelectorAll('.desk-stat-num')).map(n => n.textContent);
  assert.deepEqual(statNums, ['2', '1', '3']); // 2 published, 1 direct, 3 unique regions

  const germanyRow = Array.from(pane.querySelectorAll('.desk-coverage-row')).find(b => b.textContent.includes('Germany'));
  assert.ok(germanyRow);
  germanyRow.click();
  const regionFiltered = Array.from(pane.querySelectorAll('.folio-title')).map(n => n.textContent);
  assert.deepEqual(regionFiltered, ['European substation contractor ransomware wave, Q4 outlook']);

  // Direct navigation to analyst-only route redirects back to #/home
  window.location.hash = '#/settings';
  window.dispatchEvent(new window.Event('hashchange'));
  assert.equal(window.CTI.state.route, 'home');
});

test('Zero-memo workspace handles incomplete-runs-only gracefully in both Analyst and Stakeholder views', async () => {
  const onlyIncomplete = sampleRuns().filter(r => !r.hasMemo);
  const { document } = await bootLanding({ availableRuns: onlyIncomplete });
  const pane = document.getElementById('pane-now');

  // Analyst sees empty desk prompt beside the populated Workbench queue with only the single header CTA
  assert.equal(pane.querySelector('.desk-lead-title').textContent, 'No finished briefings yet');
  assert.equal(pane.querySelector('.desk-lead.is-empty button'), null, 'empty desk does not duplicate New analysis CTA');
  assert.equal(pane.querySelectorAll('.desk-queue-item').length, 2);

  // Stakeholder sees calm published-briefings empty state with zero failed-run leakage
  document.getElementById('role-btn-stakeholder').click();
  assert.equal(pane.querySelector('.desk-empty-panel h3').textContent, 'No published briefings yet');
  assert.doesNotMatch(pane.textContent, /Polish grid/);
});

test('Server-assigned SSO role locks access capabilities and hides preview switcher', async () => {
  const { window, document } = await bootLanding({
    availableRuns: sampleRuns(),
    authSession: {
      enabled: true,
      authenticated: true,
      user: { username: 'exec-reader', displayName: 'Executive Reader', role: 'stakeholder' }
    }
  });

  assert.equal(window.CTI.access().id, 'stakeholder');
  assert.equal(document.getElementById('access-role-switch').hidden, true);
  // Attempting manual elevation via JS is ignored while SSO role is enforced
  window.CTI.setAccessRole('analyst');
  assert.equal(window.CTI.access().id, 'stakeholder');
});
