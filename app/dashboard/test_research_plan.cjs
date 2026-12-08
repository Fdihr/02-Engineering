const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const elements = new Map();
class Element {
  constructor(tag = 'div', text = '') {
    this.tagName = tag;
    this.textContent = text;
    this.value = '';
    this.children = [];
    this.listeners = {};
    this.selectedOptions = [{ textContent: 'Intelligence memo' }];
    this.classList = { add() {}, toggle() {} };
  }
  appendChild(node) { this.children.push(node); return node; }
  setAttribute() {}
  addEventListener(name, callback) { this.listeners[name] = callback; }
  focus() {}
  scrollIntoView() {}
}
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  },
  querySelectorAll() { return []; }
};
const $ = id => document.getElementById(id);
const actions = [];
const state = { dirty: {}, drafts: {}, busy: false, route: 'new', view: { availableRuns: [] } };
const plan = {
  question: 'Does supplier disruption cause more downtime than direct attacks?',
  rationale: 'Compare the two pathways in the thesis.',
  questions: [
    { question: 'Which suppliers caused downtime?', rationale: 'Tests supplier risk.', searches: ['supplier downtime'] },
    { question: 'Which direct attacks caused downtime?', rationale: 'Tests direct risk.', searches: ['manufacturing cyberattack'] },
    { question: 'What contradicts the thesis?', rationale: 'Tests alternatives.', searches: ['production resilience'] }
  ],
  rankingTerms: ['supplier', 'production', 'disruption']
};
let respond = null;
let analyst = '';
const C = {
  state, panes: {}, analyst: () => analyst,
  el: (tag, cls, text) => new Element(tag, text),
  add: (parent, ...children) => { children.forEach(child => parent.appendChild(child)); return parent; },
  clear: node => { node.children = []; },
  postAction: payload => {
    actions.push(payload);
    return new Promise(resolve => { respond = resolve; });
  }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'run_panes.js'), 'utf8'), {
  window: { CTI: C }, document
});
const change = (id, value) => {
  $(id).value = value;
  $(id).listeners.input({ target: $(id) });
};
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise(setImmediate); };
const reply = () => respond({ ok: true, draft: plan, model: 'test-model' });

async function main() {
  $('in-geo').value = 'Europe';
  $('in-audience').value = 'Leadership';
  $('in-output').value = 'memo';
  $('in-org-relevance').checked = true;
  $('generated-plan').hidden = true;
  C.initBrief();
  C.startNew();
  assert.equal($('in-org-relevance').checked, true, 'Include Vestas implications defaults ON');
  assert.deepEqual(JSON.parse(JSON.stringify(state.newAnalysis)), { generating: false, draftReady: false, approving: false, model: '' });
  assert.equal($('in-question').value, '');
  assert.equal($('in-irs').value, '');
  assert.equal($('in-disc-queries').value, '');
  change('in-question', 'Supplier disruption is more serious than direct attacks.');
  $('btn-draft-question').listeners.click();
  assert.equal(state.newAnalysis.generating, true, 'Step 1 (Draft plan) lights up immediately while generating');
  assert.equal(actions[0].action, 'generate-research-plan');
  assert.equal(actions[0].scopeConfirmed, undefined);
  assert.equal(actions[0].runDiscovery, false);
  assert.equal(actions[0].researchThesis, $('in-question').value);
  assert.equal(actions[0].requirements, '');
  $('btn-draft-question').listeners.click();
  assert.equal(actions.length, 1, 'Duplicate generation must not spend twice');
  reply();
  await flush();
  assert.deepEqual(JSON.parse(JSON.stringify(state.newAnalysis)), { generating: false, draftReady: true, approving: false, model: 'test-model' });
  assert.equal($('generated-plan').hidden, false);
  assert.equal($('approval-review').hidden, false, 'Approval section opens immediately with generated plan');
  assert.equal($('approval-analyst-row').hidden, false, 'Inline analyst input appears when topbar analyst ID is empty');
  assert.equal($('btn-draft-question').textContent, 'Regenerate plan');
  assert.equal($('generated-plan-questions').children.length, 3);
  const reason = $('generated-plan-questions').children[0].children[0].children[2];
  assert.equal(reason.tagName, 'details');
  assert.equal(reason.children[0].textContent, 'Connection to your thesis');
  assert.equal(reason.children[1].textContent, plan.questions[0].rationale);
  assert.equal($('in-irs').value.split('\n')[0], plan.questions[0].question);
  assert.equal($('in-disc-queries').value.split('\n')[0], 'supplier downtime');
  assert.equal($('approve-confirm').checked, false);
  assert.equal($('btn-approve-collect').disabled, true, 'Generation without analyst cannot approve');

  $('in-approval-analyst').value = 'fdi';
  $('in-approval-analyst').listeners.input();
  assert.equal($('analyst-id').value, 'fdi', 'Inline analyst ID syncs to topbar analyst input');
  analyst = 'fdi';
  $('approve-confirm').checked = true;
  $('approve-confirm').listeners.change();
  assert.equal($('btn-approve-collect').disabled, false, 'Confirming with analyst ID enables Approve plan & generate memo');
  assert.equal($('btn-approve-only').disabled, false);

  const firstSearch = $('generated-plan-questions').children[0].children[1].children[1];
  firstSearch.value = 'supplier outage';
  firstSearch.listeners.input();
  assert.equal($('approval-review').hidden, false, 'Editing a search keeps the approval section visible');
  assert.equal($('approve-confirm').checked, false, 'Editing plan resets confirmation checkbox');
  assert.equal($('btn-approve-collect').disabled, true);
  assert.equal($('in-disc-queries').value.split('\n')[0], 'supplier outage');
  analyst = 'reviewer';
  firstSearch.value = '';
  firstSearch.listeners.input();
  $('btn-review-intent').listeners.click();
  assert.match($('intent-problem').textContent, /Fill each question and search/);
  firstSearch.value = 'supplier outage';
  firstSearch.listeners.input();
  analyst = '';
  $('analyst-id').value = '';
  change('in-question', 'A different thesis');
  assert.equal(state.newAnalysis.draftReady, false, 'Editing thesis resets draftReady back to Step 1');
  assert.equal($('generated-plan').hidden, true);
  assert.equal($('approval-review').hidden, true);
  assert.equal($('btn-draft-question').textContent, 'Generate research plan');
  assert.match($('draft-question-status').textContent, /Generate a new plan/);

  $('btn-draft-question').listeners.click();
  change('in-question', 'Thesis changed while Copilot was running');
  reply();
  await flush();
  assert.equal($('generated-plan').hidden, true);
  assert.match($('draft-question-status').textContent, /changed during generation/);

  $('btn-draft-question').listeners.click();
  respond({ ok: false, error: 'Copilot unavailable' });
  await flush();
  assert.equal($('generated-plan').hidden, true);
  assert.equal($('draft-question-status').textContent, 'Copilot unavailable');
  assert.equal($('btn-draft-question').textContent, 'Generate research plan');
  assert.equal(actions.every(action => action.action === 'generate-research-plan'), true);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
