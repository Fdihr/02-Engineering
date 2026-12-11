(function () {
  'use strict';

  var C = window.CTI;
  var state = C.state;
  var el = C.el;
  var add = C.add;
  var humanise = C.humanise;
  var capital = C.capital;
  var when = C.when;
  var plural = C.plural || function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };

  function step(title, children) {
    var panel = el('div', 'step-panel');
    add(panel, el('h4', null, title));
    children.forEach(function (child) { add(panel, child); });
    return panel;
  }
  function quoteList(items) {
    var list = el('ul', 'quote-list');
    items.forEach(function (item) {
      var li = el('li');
      add(li, el('blockquote', 'quote', item.quote), item.note ? el('div', 'meta', item.note) : null);
      list.appendChild(li);
    });
    return list;
  }
  function bullets(items) {
    var list = el('ul', 'bullets');
    items.forEach(function (text) { list.appendChild(el('li', null, text)); });
    return list;
  }
  var COVERAGE = { covered: ['committed', 'Covered'], partial: ['provisional', 'Partial'], silent: ['pending', 'No evidence'], contradicted: ['failed', 'Contradicted'] };
  function coverageMark(disposition) {
    var entry = COVERAGE[disposition] || ['pending', 'Not assessed yet'];
    return C.statusMark(entry[0], entry[1]);
  }
  var RQ_MARK = { covered: ['covered', 'Covered'], partial: ['partial', 'Partial'], gap: ['gap', 'Gap'], silent: ['', 'No evidence'], contradicted: ['failed', 'Contradicted'] };
  function rqMark(disposition) {
    var entry = RQ_MARK[disposition] || ['unclear', 'Not assessed yet'];
    return el('span', ('mark ' + entry[0]).trim(), entry[1]);
  }
  function requirementText(irId) {
    var j = C.journey();
    var req = j ? j.brief.requirements.filter(function (r) { return r.irId === irId; })[0] : null;
    return req ? req.text : '';
  }

  /* ================= Gate 1: Research Plan (Brief) ================= */
  var SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
  var GENERATED = ['in-irs', 'in-disc-queries', 'in-disc-terms', 'in-purpose', 'in-topic', 'in-rationale'];
  var scopedRunId = '';
  var planQuestions = [];
  var planSignature = '';
  var planGenerating = false;
  var planApproving = false;
  var lastPlanModel = '';
  var showInlineAnalyst = false;
  var restoringPlan = false;
  function syncDraftButtonStyle() {
    var ready = Boolean(planQuestions.length && !$('generated-plan').hidden && !planGenerating);
    var btn = $('btn-draft-question');
    btn.textContent = planGenerating ? 'Generating plan...' : (ready ? 'Regenerate plan' : 'Generate research plan');
    btn.classList.toggle('btn-primary', !ready);
    btn.classList.toggle('btn-secondary', ready);
  }
  function syncNewProcessState() {
    state.newAnalysis = {
      generating: Boolean(planGenerating),
      draftReady: Boolean(planQuestions.length && !$('generated-plan').hidden),
      approving: Boolean(planApproving),
      model: lastPlanModel
    };
    syncDraftButtonStyle();
    if (C.renderProcessBar) C.renderProcessBar();
  }
  function $(id) { return document.getElementById(id); }
  function isoDate(date) {
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }
  function setWindow(days) {
    var end = new Date();
    $('in-to').value = isoDate(end);
    $('in-from').value = isoDate(new Date(end.getTime() - days * 86400000));
    document.querySelectorAll('[data-window-days]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-window-days')) === days ? 'true' : 'false');
    });
  }
  function existingRuns() {
    return ((state.view && state.view.availableRuns) || []).map(function (r) { return r.runId; });
  }
  function suggestRunId(slug) {
    var base = slug + '-' + isoDate(new Date()).slice(0, 7);
    var runs = existingRuns();
    var candidate = base;
    for (var i = 2; runs.indexOf(candidate) >= 0; i++) candidate = base + '-' + i;
    $('in-run-id').value = candidate;
    validateRunId();
  }
  function nextRevisionRunId(prevId) {
    var raw = String(prevId || '').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[^A-Za-z0-9]+|[-_.]+$/g, '');
    if (!raw) raw = 'analysis-' + isoDate(new Date()).slice(0, 7);
    var base = raw;
    var start = 2;
    var vMatch = /^(.*)-v(\d+)$/i.exec(raw);
    if (vMatch && vMatch[1]) {
      base = vMatch[1];
      start = Math.max(2, Number(vMatch[2]) + 1);
    } else if (!/-\d{4}-\d{2}(?:-\d{2})?$/.test(raw)) {
      var nMatch = /^(.*)-(\d+)$/.exec(raw);
      if (nMatch && nMatch[1]) {
        base = nMatch[1];
        start = Math.max(2, Number(nMatch[2]) + 1);
      }
    }
    var runs = existingRuns().slice();
    if (prevId && runs.indexOf(prevId) < 0) runs.push(prevId);
    for (var i = start; ; i++) {
      var suffix = '-' + i;
      var stem = base.slice(0, Math.max(1, 80 - suffix.length)).replace(/[-_.]+$/g, '');
      if (!stem || !/^[A-Za-z0-9]/.test(stem)) stem = 'analysis';
      var candidate = stem + suffix;
      if (SAFE_ID.test(candidate) && runs.indexOf(candidate) < 0) return candidate;
    }
  }
  function validateRunId() {
    var value = $('in-run-id').value.trim();
    var hint = $('run-id-hint');
    var problem = !SAFE_ID.test(value) ? 'Use letters, digits, dots and dashes (start with a letter or digit).'
      : existingRuns().indexOf(value) >= 0 && value !== scopedRunId ? 'An analysis with this ID already exists.' : '';
    hint.textContent = problem || 'Available.';
    hint.className = 'hint' + (problem ? ' fail' : '');
    $('in-run-id').classList.toggle('invalid', Boolean(problem));
    return !problem;
  }
  function includeOrgRelevanceValue() {
    var box = $('in-org-relevance');
    return box ? Boolean(box.checked) : true;
  }
  function syncDerivations() {
    var thesis = $('in-question').value.trim();
    if (!scopedRunId) {
      if (!state.dirty['in-purpose']) $('in-purpose').value = thesis;
      if (!state.dirty['in-topic']) $('in-topic').value = thesis.slice(0, 400);
    }
    $('plan-scope-summary').textContent = [
      $('in-geo').value,
      $('in-from').value + ' to ' + $('in-to').value,
      $('in-output').selectedOptions[0].textContent,
      includeOrgRelevanceValue() ? 'Vestas implications on' : 'External only'
    ].join(' · ');
  }
  function scopeSignature() {
    var p = intentPayload(false);
    return JSON.stringify([p.researchThesis.trim(), p.audience, p.geographies, p.from, p.to, p.requestedOutput]);
  }
  function invalidateGeneratedPlan() {
    syncDerivations();
    if (planSignature && scopeSignature() !== planSignature) {
      $('generated-plan').hidden = true;
      $('draft-question-status').textContent = 'Thesis or scope changed. Generate a new plan to match.';
      hideApprovalReview();
    } else if (planSignature) {
      $('generated-plan').hidden = false;
      openApprovalReview(false);
    } else {
      hideApprovalReview();
    }
    syncNewProcessState();
  }
  function syncPlanFields() {
    $('in-irs').value = planQuestions.map(function (item) { return item.question; }).join('\n');
    $('in-disc-queries').value = planQuestions.reduce(function (all, item) { return all.concat(item.searches); }, []).join('\n');
    invalidateReview();
  }
  function renderPlanQuestions() {
    var host = $('generated-plan-questions');
    C.clear(host);
    planQuestions.forEach(function (item, index) {
      var row = el('li', 'plan-question');
      var question = el('div', 'field');
      var questionId = 'plan-question-' + index;
      var label = el('label', null, 'Research question ' + (index + 1));
      label.htmlFor = questionId;
      var input = el('textarea');
      input.id = questionId;
      input.rows = 2;
      input.maxLength = 400;
      input.value = item.question;
      input.addEventListener('input', function () { item.question = input.value; syncPlanFields(); });
      var why = el('details', 'plan-reason');
      add(why, el('summary', null, 'Connection to your thesis'), el('p', 'meta plan-connection', item.rationale));
      add(question, label, input, why);
      var searches = el('div', 'field plan-searches');
      searches.appendChild(el('span', 'label', 'Proposed Seerist searches'));
      item.searches.forEach(function (search, searchIndex) {
        var searchInput = el('input');
        searchInput.type = 'text';
        searchInput.maxLength = 120;
        searchInput.value = search;
        searchInput.setAttribute('aria-label', 'Research question ' + (index + 1) + ', Seerist search ' + (searchIndex + 1));
        searchInput.addEventListener('input', function () { item.searches[searchIndex] = searchInput.value; syncPlanFields(); });
        searches.appendChild(searchInput);
      });
      add(row, question, searches);
      host.appendChild(row);
    });
  }
  function maxExternalBudget() {
    var elIn = $('in-max-external');
    var n = Number((elIn && elIn.value) || 6);
    if (!isFinite(n) || n < 1) return 6;
    return Math.min(20, Math.round(n));
  }
  function isTestMode() {
    return Boolean(C.testMode && C.testMode());
  }
  function pipelinePayload() {
    var out = { action: 'run-pipeline', runId: state.runId, reviewerId: C.analyst(), maxExternalArticles: maxExternalBudget() };
    if (isTestMode()) out.testMode = true;
    return out;
  }
  function intentPayload(runDiscovery) {
    var out = {
      action: 'approve-intent',
      runDiscovery: Boolean(runDiscovery),
      runPipeline: Boolean(runDiscovery),
      maxExternalArticles: maxExternalBudget(),
      runId: $('in-run-id').value.trim(),
      reviewerId: C.analyst(),
      audience: $('in-audience').value,
      requestedOutput: $('in-output').value,
      geographies: $('in-geo').value,
      from: $('in-from').value,
      to: $('in-to').value,
      purpose: $('in-purpose').value,
      threatTopic: $('in-topic').value,
      researchThesis: $('in-question').value,
      question: $('in-generated-question').value,
      rationale: $('in-rationale').value,
      requirements: $('in-irs').value,
      minimumScore: Number($('in-disc-score').value || 4),
      queries: $('in-disc-queries').value,
      rankingTerms: $('in-disc-terms').value,
      includeOrganizationalRelevance: includeOrgRelevanceValue()
    };
    if (isTestMode()) out.testMode = true;
    return out;
  }
  function lines(text) { return String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean); }
  function hideApprovalReview() {
    state.drafts['intent:confirm'] = '';
    showInlineAnalyst = false;
    $('approval-review').hidden = true;
    $('approve-confirm').checked = false;
    $('intent-problem').textContent = '';
    $('intent-problem').hidden = true;
    syncApproveButtons();
  }
  function invalidateReview() {
    state.drafts['intent:confirm'] = '';
    $('approve-confirm').checked = false;
    if (!$('approval-review').hidden && !$('generated-plan').hidden) {
      updateApprovalReview(false);
    } else {
      syncApproveButtons();
    }
  }
  function syncApproveButtons() {
    var enabled = $('approve-confirm').checked && !state.busy && !planGenerating && Boolean(C.analyst()) &&
      (!planSignature || scopeSignature() === planSignature) && !planEditProblems().length;
    $('btn-approve-collect').disabled = !enabled;
    $('btn-approve-only').disabled = !enabled;
  }
  function structuralProblems() {
    var p = intentPayload(true);
    var irs = lines(p.requirements);
    var problems = [];
    if (planSignature && scopeSignature() !== planSignature) problems.push('The thesis or scope changed. Generate a new research plan.');
    problems = problems.concat(planEditProblems());
    if (!p.researchThesis.trim() && state.route === 'new') problems.push('Write the research thesis.');
    if (!p.question.trim()) problems.push('Write the question.');
    if (!validateRunId()) problems.push('Fix the analysis ID.');
    if (!p.from || !p.to || p.from > p.to) problems.push('Set a valid time window.');
    if (!irs.length || irs.length > 24 || irs.some(function (l) { return l.length > 400; })) problems.push('Give 1–24 research questions of at most 400 characters.');
    if (!p.purpose.trim() || !p.threatTopic.trim() || !p.rationale.trim()) problems.push('Complete the purpose, threat topic and why it matters.');
    return problems;
  }
  function intentProblems() {
    var problems = [];
    if (!C.analyst()) problems.push('Enter your analyst ID in the top bar.');
    return problems.concat(structuralProblems());
  }
  function planEditProblems() {
    if (!planQuestions.length) return [];
    var searches = planQuestions.reduce(function (all, item) { return all.concat(item.searches); }, []);
    var invalid = planQuestions.some(function (item) { return !item.question.trim() || /[\r\n]/.test(item.question); }) ||
      searches.some(function (search) { return !search.trim() || /[\r\n"“”|():=]|\b(?:AND|OR|NOT)\b/.test(search) || search.trim().split(/\s+/).length > 6; });
    if (invalid) return ['Fill each question and search. Use short search terms without Boolean operators or filters.'];
    if (searches.length > 10 || new Set(searches.map(function (search) { return search.trim().toLowerCase(); })).size !== searches.length) return ['Use at most 10 distinct Seerist searches.'];
    return [];
  }
  function irList() { var text = $('in-irs').value; return text ? text.split(/\r?\n/) : []; }
  function setIrs(list) { $('in-irs').value = list.join('\n'); state.dirty['in-irs'] = true; invalidateReview(); }

  function updateApprovalReview(requireAnalystMessage) {
    var p = intentPayload(true);
    var irs = lines(p.requirements);
    var queries = lines(p.queries);
    var problems = structuralProblems();
    if (requireAnalystMessage && !C.analyst()) problems.unshift('Enter your analyst ID below or in the top bar.');
    $('intent-problem').textContent = problems.join(' ');
    $('intent-problem').hidden = !problems.length;
    if (!C.analyst()) showInlineAnalyst = true;
    var analystRow = $('approval-analyst-row');
    analystRow.hidden = !showInlineAnalyst;
    var inlineInput = $('in-approval-analyst');
    if (document.activeElement !== inlineInput) inlineInput.value = C.analyst();
    var outEl = $('in-output');
    var deliverable = (outEl.selectedOptions && outEl.selectedOptions[0] && outEl.selectedOptions[0].textContent) || outEl.value || 'Intelligence memo';
    var summaryHost = $('approval-summary');
    if (add && summaryHost && summaryHost.appendChild) {
      if (C.clear) C.clear(summaryHost);
      var facts = el('dl', 'facts');
      [
        ['Analysis ID', p.runId],
        ['Approver', C.analyst() || 'Enter your analyst ID below'],
        ['Scope', [p.geographies, p.from + ' → ' + p.to, deliverable + ' for ' + p.audience].filter(Boolean).join(' · ')],
        ['Vestas implications', p.includeOrganizationalRelevance ? 'Included (governed Vestas context pack)' : 'Off (external intelligence only)'],
        ['Research plan', plural(irs.length, 'research question') + ' · ' + plural(queries.length, 'Seerist search', 'Seerist searches')],
        ['Source budget', isTestMode()
          ? 'Test mode — simulated [TEST] Seerist + publisher fixtures (no Seerist API key required)'
          : p.maxExternalArticles + ' external publisher articles + Seerist analytical reports']
      ].forEach(function (pair) {
        add(facts, el('dt', null, pair[0]), el('dd', null, pair[1]));
      });
      summaryHost.appendChild(facts);
    }
    $('approve-confirm-text').textContent = (C.analyst() ? 'I, ' + C.analyst() + ', approve' : 'I approve') +
      ' this scope, question and ' + plural(irs.length, 'research question') + '.';
    syncApproveButtons();
    return problems;
  }
  function openApprovalReview(scroll) {
    $('approval-review').hidden = false;
    $('approve-confirm').checked = false;
    if (!C.analyst()) showInlineAnalyst = true;
    updateApprovalReview(false);
    if (scroll) $('approval-review').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function reviewIntent() {
    $('approval-review').hidden = false;
    var problems = updateApprovalReview(true);
    $('approval-review').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!problems.length) {
      ($('approve-confirm').disabled ? $('in-approval-analyst') : $('approve-confirm')).focus();
    } else if (!C.analyst()) {
      $('in-approval-analyst').focus();
    }
  }
  function approve(runDiscovery) {
    if (state.busy || planGenerating || intentProblems().length ||
        !(state.route === 'new' ? $('approve-confirm').checked : state.drafts['intent:confirm'])) return;
    var payload = intentPayload(runDiscovery);
    planApproving = true;
    syncNewProcessState();
    C.postAction(payload, runDiscovery ? 'Approving plan and starting automated pipeline' : 'Approving the research plan').then(function (data) {
      if (!data || !data.ok) return;
      state.newMode = false;
      state.dirty = {};
      hideApprovalReview();
      $('in-question').value = '';
      $('in-generated-question').value = '';
      scopedRunId = '';
      planSignature = '';
      planQuestions = [];
      lastPlanModel = '';
      $('generated-plan').hidden = true;
      planApproving = false;
      syncNewProcessState();
      C.switchRun(data.runId || payload.runId);
      C.navigate(runDiscovery ? 'review' : 'intent');
    }).finally(function () {
      planApproving = false;
      syncNewProcessState();
    });
  }
  function editResearchPlan(j) {
    var b = (j && j.brief) || {};
    var s = b.scope || {};
    var q = b.question || b.draftQuestion || null;
    var qText = (q && (q.question || q.text)) || '';
    var qRationale = (q && q.rationale) || '';
    var prevRunId = state.runId || '';
    if (!$('brief-new')) {
      C.navigate('new');
      return;
    }
    scopedRunId = '';
    $('in-run-id').value = nextRevisionRunId(prevRunId);
    $('in-question').value = s.researchThesis || qText || '';
    $('in-purpose').value = s.purpose || '';
    $('in-topic').value = s.threatTopic || '';
    $('in-geo').value = (s.geographies || []).join(', ');
    $('in-audience').value = s.audience || '';
    var outVal = s.requestedOutput || 'memo';
    $('in-output').value = (outVal === 'brief' || outVal === 'assessment' || outVal === 'memo') ? outVal : 'memo';
    $('in-from').value = (s.from || '').slice(0, 10);
    $('in-to').value = (s.to || '').slice(0, 10);
    document.querySelectorAll('[data-window-days]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', 'false');
    });
    if ($('in-org-relevance')) {
      $('in-org-relevance').checked = s.includeOrganizationalRelevance !== false;
    }
    var pipe = state.view && state.view.pipeline;
    if ($('in-max-external') && pipe && typeof pipe.maxExternalArticles === 'number' && pipe.maxExternalArticles >= 1 && pipe.maxExternalArticles <= 20) {
      $('in-max-external').value = String(Math.round(pipe.maxExternalArticles));
    }
    $('in-generated-question').value = qText;
    $('in-rationale').value = qRationale;
    var discoveries = Array.isArray(b.discoveries) ? b.discoveries : [];
    var latestDisc = discoveries.length ? discoveries[discoveries.length - 1] : null;
    var discQueries = (latestDisc && Array.isArray(latestDisc.queries)) ? latestDisc.queries.filter(Boolean) : [];
    var discTerms = (latestDisc && Array.isArray(latestDisc.rankingTerms)) ? latestDisc.rankingTerms.filter(Boolean) : [];
    var discScore = (latestDisc && typeof latestDisc.minimumScore === 'number' && latestDisc.minimumScore >= 1) ? latestDisc.minimumScore : 4;
    $('in-disc-terms').value = discTerms.join(', ');
    $('in-disc-score').value = String(discScore);
    state.dirty = {};
    ['in-purpose', 'in-topic', 'in-rationale'].forEach(function (id) {
      if ($(id).value) state.dirty[id] = true;
    });
    validateRunId();
    syncDerivations();

    var reqs = Array.isArray(b.requirements) ? b.requirements : [];
    var reqCount = reqs.length;
    var queryCount = discQueries.length;
    planQuestions = reqs.map(function (r, idx) {
      var text = String((r && (r.text || r.question)) || '').trim();
      var searches;
      if (queryCount >= reqCount && reqCount > 0) {
        searches = discQueries.slice(Math.floor(idx * queryCount / reqCount), Math.floor((idx + 1) * queryCount / reqCount));
      } else if (queryCount > 0 && idx < queryCount) {
        searches = [discQueries[idx]];
      } else {
        searches = [''];
      }
      return {
        question: text,
        rationale: qRationale || ('Approved requirement ' + (r.irId || (idx + 1)) + '.'),
        searches: searches
      };
    }).filter(function (item) { return Boolean(item.question); });

    lastPlanModel = '';
    planSignature = planQuestions.length ? scopeSignature() : '';
    $('generated-plan').hidden = !planQuestions.length;
    syncPlanFields();
    renderPlanQuestions();
    if (planQuestions.length) {
      var searchCount = lines($('in-disc-queries').value).length;
      $('generated-plan-meta').textContent = plural(planQuestions.length, 'question') + ' · ' + plural(searchCount, 'search', 'searches') + (prevRunId ? ' · Restored from ' + prevRunId : '');
      if (!planEditProblems().length) openApprovalReview(false);
      else hideApprovalReview();
    } else {
      $('generated-plan-meta').textContent = '';
      hideApprovalReview();
    }
    $('draft-question-status').textContent = prevRunId
      ? ('Loaded plan from ' + prevRunId + '. Adjust the time window or scope below, then regenerate and approve.')
      : 'Loaded research plan. Adjust the time window or scope below, then regenerate and approve.';

    $('brief-new').hidden = false;
    if ($('plan-scope')) $('plan-scope').open = true;
    state.newMode = true;
    state.draft = false;
    syncNewProcessState();
    restoringPlan = true;
    C.navigate('new');
    if ($('in-from')) $('in-from').focus();
  }
  C.editResearchPlan = editResearchPlan;
  C.startNew = function () {
    if (restoringPlan) {
      restoringPlan = false;
      $('brief-new').hidden = false;
      if ($('plan-scope')) $('plan-scope').open = true;
      validateRunId();
      syncDerivations();
      syncNewProcessState();
      if ($('in-from')) $('in-from').focus();
      return;
    }
    if (!$('in-to').value) setWindow(60);
    if (!$('in-run-id').value.trim()) suggestRunId('analysis');
    validateRunId();
    syncDerivations();
    if (!planSignature) hideApprovalReview();
    syncNewProcessState();
    $('in-question').focus();
  };
  C.initBrief = function () {
    setWindow(60);
    document.querySelectorAll('[data-window-days]').forEach(function (b) { b.addEventListener('click', function () { setWindow(Number(b.getAttribute('data-window-days'))); invalidateGeneratedPlan(); }); });
    GENERATED.forEach(function (id) { $(id).addEventListener('input', function () { state.dirty[id] = true; }); });
    ['in-question', 'in-geo', 'in-audience', 'in-from', 'in-to', 'in-output'].forEach(function (id) {
      $(id).addEventListener('input', invalidateGeneratedPlan);
      $(id).addEventListener('change', invalidateGeneratedPlan);
    });
    if ($('in-org-relevance')) {
      $('in-org-relevance').addEventListener('change', function () {
        syncDerivations();
        invalidateReview();
      });
    }
    $('in-run-id').addEventListener('input', validateRunId);
    $('brief-new').addEventListener('input', function (e) {
      if (e.target.id !== 'approve-confirm' && e.target.id !== 'in-approval-analyst') invalidateReview();
    });
    $('brief-new').addEventListener('change', function (e) {
      if (e.target.id !== 'approve-confirm' && e.target.id !== 'in-approval-analyst') invalidateReview();
    });
    $('in-approval-analyst').addEventListener('input', function () {
      var val = $('in-approval-analyst').value;
      var topAnalyst = $('analyst-id');
      topAnalyst.value = val;
      topAnalyst.classList.toggle('missing', !val.trim());
      try { if (window.localStorage) window.localStorage.setItem('cti_reviewer_id', val.trim()); } catch (e) { /* storage unavailable */ }
      updateApprovalReview(false);
    });
    $('btn-review-intent').addEventListener('click', reviewIntent);
    $('btn-draft-question').classList.add('act');
    $('btn-draft-question').addEventListener('click', function () {
      if (planGenerating || state.busy) return;
      syncDerivations();
      var payload = intentPayload(false);
      if (!validateRunId()) return;
      if (!payload.researchThesis.trim() || !payload.geographies.trim() || !payload.audience.trim() || !payload.from || !payload.to || payload.from > payload.to) {
        $('draft-question-status').textContent = 'Enter a thesis and check the geography, audience and dates under Refine scope.';
        $('in-question').focus();
        return;
      }
      var signature = scopeSignature();
      payload.action = 'generate-research-plan';
      planGenerating = true;
      hideApprovalReview();
      syncNewProcessState();
      $('generated-plan').setAttribute('aria-busy', 'true');
      $('draft-question-status').textContent = 'Turning your thesis into research questions and searches...';
      C.postAction(payload, 'Generating the research plan').then(function (data) {
        if (!data || !data.ok) {
          $('draft-question-status').textContent = data && data.error || 'Generation failed. Check Settings and retry. Nothing was approved or collected.';
          return;
        }
        if (signature !== scopeSignature()) {
          $('draft-question-status').textContent = 'Your thesis or scope changed during generation. Generate again for the current text.';
          return;
        }
        $('in-generated-question').value = data.draft.question;
        $('in-rationale').value = data.draft.rationale;
        state.dirty['in-rationale'] = true;
        $('in-disc-terms').value = data.draft.rankingTerms.join(', ');
        planQuestions = data.draft.questions;
        planSignature = signature;
        lastPlanModel = data.model || '';
        syncPlanFields();
        renderPlanQuestions();
        $('generated-plan-meta').textContent = planQuestions.length + ' questions · ' + lines($('in-disc-queries').value).length + ' searches · Drafted with ' + data.model;
        $('generated-plan').hidden = false;
        openApprovalReview(false);
        $('draft-question-status').textContent = 'Plan ready. Review the questions below, then confirm and approve at the bottom.';
        $('generated-plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).finally(function () {
        planGenerating = false;
        syncApproveButtons();
        syncNewProcessState();
        $('generated-plan').setAttribute('aria-busy', 'false');
      });
    });
    $('btn-edit-intent').addEventListener('click', function () { hideApprovalReview(); $('in-question').focus(); });
    $('approve-confirm').addEventListener('change', function () {
      if ($('approve-confirm').checked && !C.analyst()) updateApprovalReview(true);
      syncApproveButtons();
    });
    $('btn-approve-collect').addEventListener('click', function () { approve(true); });
    $('btn-approve-only').addEventListener('click', function () { approve(false); });
    $('btn-cancel-new').addEventListener('click', function () { C.navigate('intent'); });
  };

  /* ---------- Intent review: draft plan before approval ---------- */
  var draftEdit = { row: '', ir: -1, plan: false };
  var SCOPE_ROWS = [
    { key: 'run', label: 'Analysis ID', ids: ['in-run-id'], kind: 'text' },
    { key: 'purpose', label: 'Purpose', ids: ['in-purpose'], kind: 'text', why: 'Drafted from your question.' },
    { key: 'audience', label: 'Audience', ids: ['in-audience'], kind: 'text' },
    { key: 'geo', label: 'Geography', ids: ['in-geo'], kind: 'text' },
    { key: 'window', label: 'Time window', ids: ['in-from', 'in-to'], kind: 'dates' },
    { key: 'output', label: 'Deliverable', ids: ['in-output'], kind: 'output' },
    { key: 'orgRelevance', label: 'Vestas implications', ids: ['in-org-relevance'], kind: 'toggle' },
    { key: 'topic', label: 'Research topic', ids: ['in-topic'], kind: 'text', why: 'Derived from your thesis.' },
    { key: 'rationale', label: 'Thesis connection', ids: ['in-rationale'], kind: 'text', why: 'Proposed by Copilot for your review.' }
  ];
  function isAssumed(row) { return Boolean(row.why) && !row.ids.some(function (id) { return state.dirty[id]; }); }
  function rowValue(row) {
    if (row.kind === 'dates') return $('in-from').value + ' → ' + $('in-to').value;
    if (row.kind === 'output') return $('in-output').selectedOptions[0].textContent;
    if (row.kind === 'toggle') return includeOrgRelevanceValue() ? 'Included (governed Vestas context pack)' : 'Off (external intelligence only)';
    return $(row.ids[0]).value;
  }
  function liveInput(source, cls) {
    var input = el('input', cls);
    input.type = source.type === 'date' ? 'date' : 'text';
    input.value = source.value;
    input.addEventListener('input', function () {
      source.value = input.value;
      state.dirty[source.id] = true;
      invalidateReview();
      if (source.id === 'in-run-id') validateRunId();
    });
    return input;
  }
  function scopeEditor(row) {
    var wrap = el('div', 'row-edit');
    if (row.kind === 'dates') {
      var a = liveInput($('in-from'));
      var b = liveInput($('in-to'));
      a.setAttribute('aria-label', 'From');
      b.setAttribute('aria-label', 'To');
      add(wrap, a, el('span', 'meta', 'to'), b);
    } else if (row.kind === 'output') {
      var sel = el('select');
      Array.prototype.forEach.call($('in-output').options, function (o) {
        var opt = el('option', null, o.textContent);
        opt.value = o.value;
        opt.selected = o.value === $('in-output').value;
        sel.appendChild(opt);
      });
      sel.setAttribute('aria-label', row.label);
      sel.addEventListener('change', function () { $('in-output').value = sel.value; invalidateReview(); });
      wrap.appendChild(sel);
    } else if (row.kind === 'toggle') {
      var chkLabel = el('label', 'check');
      var chk = el('input');
      chk.type = 'checkbox';
      chk.checked = includeOrgRelevanceValue();
      chk.addEventListener('change', function () {
        if ($('in-org-relevance')) $('in-org-relevance').checked = chk.checked;
        syncDerivations();
        invalidateReview();
      });
      add(chkLabel, chk, el('span', null, 'Include Vestas implications'));
      wrap.appendChild(chkLabel);
    } else {
      var input = liveInput($(row.ids[0]));
      input.setAttribute('aria-label', row.label);
      wrap.appendChild(input);
    }
    return wrap;
  }
  function toggleLink(label, onClick) { return C.linkButton(label, onClick); }
  function focusEditor() {
    window.requestAnimationFrame(function () {
      var node = $('brief-draft').querySelector('.row-edit input, .row-edit select, .row-edit textarea');
      if (node) node.focus();
    });
  }
  function scopeSection() {
    var sec = el('section');
    sec.setAttribute('aria-labelledby', 'h-scope');
    var assumed = SCOPE_ROWS.filter(isAssumed).length;
    var head = el('div', 'section-head');
    var title = el('h3', null, 'Scope');
    title.id = 'h-scope';
    add(head, title, el('span', 'meta', assumed ? plural(assumed, 'row') + ' of ' + SCOPE_ROWS.length + (assumed === 1 ? ' is assumed' : ' are assumed') + '. Check ' + (assumed === 1 ? 'it' : 'them') + ' before you approve.' : 'Every row comes from you.'));
    sec.appendChild(head);
    var table = el('table', 'scope-table');
    var thead = el('thead');
    var hr = el('tr');
    ['Field', 'Value', 'Origin', 'Action'].forEach(function (h) { hr.appendChild(el('th', null, h)); });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = el('tbody');
    SCOPE_ROWS.forEach(function (row) {
      var tr = el('tr');
      var editing = draftEdit.row === row.key;
      var th = el('th', null, row.label);
      th.scope = 'row';
      var value = el('td');
      if (editing) {
        value.appendChild(scopeEditor(row));
      } else {
        add(value, rowValue(row));
        if (isAssumed(row)) add(value, el('p', 'meta', row.why));
      }
      var origin = el('td');
      origin.appendChild(isAssumed(row) ? el('span', 'mark attention', 'Assumed') : el('span', 'mark covered', 'Stated by you'));
      var act = el('td');
      act.appendChild(toggleLink(editing ? 'Done' : 'Edit', function () {
        draftEdit.row = editing ? '' : row.key;
        renderDraft();
        if (!editing) focusEditor();
      }));
      add(tr, th, value, origin, act);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    add(sec, add(el('div', 'table-wrap'), table));
    return sec;
  }
  function questionsSection() {
    var irs = irList();
    var sec = el('section');
    sec.setAttribute('aria-labelledby', 'h-rq');
    var head = el('div', 'section-head');
    var title = el('h3', null, 'Research questions');
    title.id = 'h-rq';
    add(head, title, add(el('span', 'meta'), add(el('span', 'figures'), String(lines(irs.join('\n')).length)), ' questions'));
    sec.appendChild(head);
    var list = el('ul', 'rows rq-list');
    irs.forEach(function (text, i) {
      var li = el('li');
      var editing = draftEdit.ir === i;
      var main = el('div');
      if (editing) {
        var wrap = el('div', 'row-edit');
        var input = el('textarea');
        input.rows = 2;
        input.value = text;
        input.setAttribute('aria-label', 'Research question ' + (i + 1));
        input.addEventListener('input', function () { var next = irList(); next[i] = input.value; setIrs(next); });
        wrap.appendChild(input);
        main.appendChild(wrap);
      } else {
        main.appendChild(el('strong', null, text || 'Empty question'));
      }
      var actions = el('span', 'rq-actions');
      add(actions, toggleLink(editing ? 'Done' : 'Edit', function () {
        draftEdit.ir = editing ? -1 : i;
        renderDraft();
        if (!editing) focusEditor();
      }), toggleLink('Remove', function () {
        var next = irList();
        next.splice(i, 1);
        setIrs(next);
        draftEdit.ir = -1;
        renderDraft();
      }));
      add(li, main, actions);
      list.appendChild(li);
    });
    sec.appendChild(list);
    var addBtn = el('button', 'btn-secondary', 'Add a question');
    addBtn.type = 'button';
    addBtn.addEventListener('click', function () {
      var next = irList();
      next.push('');
      setIrs(next);
      draftEdit.ir = next.length - 1;
      renderDraft();
      focusEditor();
    });
    add(sec, add(el('p', 'rq-note'), addBtn), el('p', 'meta rq-note', 'Each question is one information requirement. Collection and evidence checks are scored against them.'));
    return sec;
  }
  function searchesSection() {
    var sec = el('section');
    sec.setAttribute('aria-labelledby', 'h-search');
    var head = el('div', 'section-head');
    var title = el('h3', null, 'Seerist searches');
    title.id = 'h-search';
    var editing = draftEdit.plan;
    add(head, title, toggleLink(editing ? 'Done' : 'Edit', function () { draftEdit.plan = !editing; renderDraft(); if (!editing) focusEditor(); }));
    sec.appendChild(head);
    var facts = el('dl', 'facts');
    function fact(label, content) { add(facts, el('dt', null, label), add(el('dd'), content)); }
    if (editing) {
      var queries = el('textarea');
      queries.rows = 4;
      queries.value = $('in-disc-queries').value;
      queries.setAttribute('aria-label', 'Seerist searches, one per line');
      var terms = liveInput($('in-disc-terms'));
      terms.setAttribute('aria-label', 'Ranking terms');
      var score = el('input');
      score.type = 'number';
      score.min = '1';
      score.max = '20';
      score.value = $('in-disc-score').value;
      score.setAttribute('aria-label', 'Minimum lead score');
      queries.addEventListener('input', function () { $('in-disc-queries').value = queries.value; invalidateReview(); });
      score.addEventListener('input', function () { $('in-disc-score').value = score.value; invalidateReview(); });
      fact('Searches', add(el('div', 'row-edit'), queries, el('p', 'meta', 'One per line. Two or three words work best; Seerist treats words as AND.')));
      fact('Ranking terms', add(el('div', 'row-edit'), terms));
      fact('Minimum lead score', add(el('div', 'row-edit'), score));
    } else {
      var searches = el('ul', 'bullets');
      lines($('in-disc-queries').value).forEach(function (q) { searches.appendChild(el('li', null, q)); });
      fact('Searches', searches);
      fact('Ranking terms', $('in-disc-terms').value);
      fact('Minimum lead score', $('in-disc-score').value);
    }
    sec.appendChild(facts);
    add(sec, el('p', 'meta rq-note', 'Runs only if you choose “Approve and collect leads”. Raw responses stay in the run folder and are not committed.'));
    return sec;
  }
  function decisionPlate() {
    var p = intentPayload(true);
    var irs = lines(p.requirements);
    var problems = intentProblems();
    var plate = el('section', 'plate');
    plate.setAttribute('aria-labelledby', 'h-decision');
    var kicker = el('div', 'plate-kicker');
    add(kicker, el('span', 'mark attention', 'Waiting for you'),     el('span', null, '· Intent decision'));
    var title = el('h3', 'plate-title', 'Approve the research plan');
    title.id = 'h-decision';
    add(plate, kicker, title, el('div', 'plate-meta', irs.length + ' research questions · ' + lines(p.queries).length + ' Seerist searches'));
    add(plate, el('p', 'plate-confirm', 'Approving records the scope, question and research questions under your analyst ID. Nothing is collected unless you choose to collect leads.'));
    if (problems.length) {
      var list = el('ul', 'plate-problems');
      problems.forEach(function (text) { list.appendChild(el('li', null, text)); });
      plate.appendChild(list);
    }
    var confirm = el('input');
    confirm.type = 'checkbox';
    C.bindDraft(confirm, 'intent:confirm', false);
    var label = el('label', 'check');
    add(label, confirm, el('span', null, (C.analyst() ? 'I, ' + C.analyst() + ', approve' : 'I approve') + ' this scope, question and ' + plural(irs.length, 'research question') + '.'));
    plate.appendChild(label);
    var collect = C.actButton('Approve and collect leads', 'btn-primary', function () { approve(true); }, true, problems.length || !confirm.checked);
    var only = C.actButton('Approve without collecting', 'btn-inverse', function () { approve(false); }, true, problems.length || !confirm.checked);
    confirm.addEventListener('change', function () {
      var blocked = intentProblems().length || !confirm.checked;
      C.setBlocked(collect, blocked);
      C.setBlocked(only, blocked);
    });
    add(plate, add(el('div', 'btn-row'), collect, only));
    return plate;
  }
  function renderDraft() {
    var host = $('brief-draft');
    var frag = document.createDocumentFragment();
    var layout = el('div', 'review');
    var main = el('div', 'intent-main');
    add(main, scopeSection(), questionsSection(), searchesSection());
    var aside = el('aside', 'trace-pane plate-pane');
    aside.setAttribute('aria-label', 'Intent decision');
    aside.appendChild(decisionPlate());
    add(layout, main, aside);
    frag.appendChild(layout);
    C.replace(host, frag);
  }

  /* ---------- Intent review: approved brief of an existing analysis ---------- */
  function renderApproved() {
    var j = C.journey();
    var host = $('brief-run');
    var frag = document.createDocumentFragment();
    if (!j || !j.brief.scope) {
      var none = el('section');
      add(none, C.sectionHead('This analysis has no approved scope'), el('p', 'meta prose', 'Start a new analysis to frame a question, set the scope and approve the research questions.'));
      var start = el('button', 'btn-primary', 'Start a new analysis');
      start.type = 'button';
      start.addEventListener('click', function () { C.navigate('new'); });
      add(none, add(el('div', 'btn-row'), start));
      frag.appendChild(none);
      return C.replace(host, frag);
    }
    var b = j.brief;
    var s = b.scope;
    var layout = el('div', 'review');
    var main = el('div', 'intent-main');

    var q = el('section');
    add(q, C.sectionHead('Research question', 'h2', b.question ? C.artifactLink(b.question.relPath, 'Approved record', true) : null));
    if (b.question) {
      add(q, el('p', 'prose', b.question.question), el('p', 'meta prose', b.question.rationale), el('div', 'meta', 'Approved by ' + (b.question.approvedBy || 'analyst')));
    } else {
      add(q, el('p', 'meta', 'Scope approved. Review or draft the question before collection.'));
      var resume = C.linkButton('Continue question drafting', function () {
        scopedRunId = state.runId;
        var values = {
          'in-run-id': state.runId, 'in-question': s.researchThesis, 'in-purpose': s.purpose,
          'in-topic': s.threatTopic, 'in-geo': s.geographies.join(', '), 'in-audience': s.audience,
          'in-output': s.requestedOutput, 'in-from': s.from.slice(0, 10), 'in-to': s.to.slice(0, 10),
          'in-generated-question': b.draftQuestion ? b.draftQuestion.question : '',
          'in-rationale': b.draftQuestion ? b.draftQuestion.rationale : ''
        };
        Object.keys(values).forEach(function (id) { $(id).value = values[id] || ''; });
        ['in-purpose', 'in-topic', 'in-rationale'].forEach(function (id) { state.dirty[id] = true; });
        syncDerivations();
        planSignature = '';
        planQuestions = [];
        $('generated-plan').hidden = true;
        $('draft-question-status').textContent = 'Existing scope restored. Generate a plan to draft its questions and searches.';
        state.newMode = true;
        invalidateReview();
        C.navigate('new');
        $('in-question').focus();
      });
      add(q, resume);
    }
    main.appendChild(q);
    add(main, C.kv([['Research thesis', s.researchThesis]]));

    var scope = el('section');
    add(scope, C.sectionHead('Approved scope', 'h3', C.artifactLink(s.relPath, 'Approved record', true)));
    add(scope, C.kv([
      ['Purpose', s.purpose], ['Threat topic', s.threatTopic], ['Audience', s.audience], ['Geographies', (s.geographies || []).join(', ')],
      ['Time window', (s.from || '').slice(0, 10) + ' → ' + (s.to || '').slice(0, 10)], ['Deliverable', capital(s.requestedOutput)],
      s.includeOrganizationalRelevance === null || s.includeOrganizationalRelevance === undefined
        ? null
        : ['Vestas implications', s.includeOrganizationalRelevance ? 'Included (governed Vestas context pack)' : 'Off (external intelligence only)'],
      ['Why it matters', b.question ? b.question.rationale : ''],
      ['Approved', (s.approvedBy || '') + (s.approvedAt ? ' · ' + when(s.approvedAt) : '')]
    ].filter(Boolean)));
    scope.lastChild.className = 'facts';
    main.appendChild(scope);

    var reqs = el('section');
    var latest = j.rounds.length ? j.rounds[j.rounds.length - 1].index : 0;
    add(reqs, C.sectionHead('Research questions', 'h3', el('span', 'meta', latest ? 'Coverage from synthesis round ' + latest : 'Coverage appears after the first synthesis round')));
    var list = el('ul', 'rows rq-list');
    b.requirements.forEach(function (r) {
      var li = el('li', 'rq-row');
      add(li, el('strong', 'rq-text', r.text), rqMark(r.coverage), el('span', 'meta rq-id', r.irId));
      list.appendChild(li);
    });
    reqs.appendChild(list);
    if (!b.requirements.length) add(reqs, el('p', 'meta prose', 'No approved research questions. Extraction cannot be prepared until they are recorded (npm run approve:requirements).'));
    main.appendChild(reqs);

    var aside = el('aside', 'trace-pane plate-pane');
    aside.setAttribute('aria-label', 'Research plan approval');
    var plate = el('div', 'plate');
    var kicker = el('div', 'plate-kicker');
    add(kicker, el('span', 'mark done', 'Approved'), el('span', null, '· Research plan'));
    var open = el('a', 'btn-primary', j.memo ? 'Open Memo' : 'Open automated pipeline');
    open.href = '#/review';
    var actions = el('div', 'btn-row');
    actions.appendChild(open);
    if (!j.memo && b.question && b.requirements.length) {
      actions.appendChild(C.actButton('Generate memo now', 'btn-secondary', function () {
        C.postAction(pipelinePayload(), 'Starting automated pipeline')
          .then(function (res) { if (res && res.ok) C.navigate('review'); });
      }, true));
    }
    var editBtn = el('button', 'btn-secondary', 'Edit research plan');
    editBtn.type = 'button';
    editBtn.addEventListener('click', function () { editResearchPlan(j); });
    actions.appendChild(editBtn);
    add(plate, kicker, el('p', 'plate-confirm plate-lead', (b.question ? 'Approved by ' + (b.question.approvedBy || 'analyst') + '. ' : '') + 'This research plan is locked for auditability.'), actions);
    aside.appendChild(plate);
    if (b.question) add(aside, add(el('p', 'meta'), 'Question record: ', C.artifactLink(b.question.relPath, 'Approved record', true)));

    if (b.discoveries.length) {
      var collect = el('section');
      collect.id = 'focus-collect';
      add(collect, C.sectionHead('Recorded Seerist discovery runs', 'h3'));
      var t = el('table', 'collect-table');
      var head = el('tr');
      [['Searches', ''], ['Leads', 'num'], ['API calls', 'num']].forEach(function (h) { head.appendChild(el('th', h[1], h[0])); });
      t.appendChild(head);
      b.discoveries.forEach(function (d) {
        var tr = el('tr');
        var cell = el('td');
        add(cell, el('div', null, d.queries.join(' · ') || d.planId), C.artifactLink(d.relPath, 'Results'));
        add(tr, cell, el('td', 'num', d.candidateCount), el('td', 'num', d.apiCalls));
        t.appendChild(tr);
      });
      add(collect, add(el('div', 'table-wrap'), t));
      aside.appendChild(collect);
    }

    add(layout, main, aside);
    frag.appendChild(layout);
    C.replace(host, frag);
  }

  C.panes.brief = function () {
    var route = state.route;
    if (route !== 'new' && route !== 'intent') return;
    var drafting = route === 'intent' && Boolean(state.draft);
    $('brief-new').hidden = route !== 'new';
    $('brief-draft').hidden = !drafting;
    $('brief-run').hidden = route === 'new' || drafting;
    if (route === 'new') {
      validateRunId();
      if (!$('approval-review').hidden) updateApprovalReview(false);
      return;
    }
    if (drafting) return renderDraft();
    renderApproved();
  };

  /* ================= Evidence projection helpers ================= */
  var EXPLORER_LABEL = { admitted: 'Admitted', 'metadata-only': 'Metadata only', 'pending-admission': 'Pending admission', closed: 'Closed', 'in-progress': 'In progress' };
  var BLOCKER_TEXT = 'Seerist leads wait for the RSS-connected source list before their publisher pages are fetched.';
  function category(row) {
    if (row.state === 'action') return 'action';
    if (row.state === 'pending') return 'pending';
    if (row.state === 'done') return 'done';
    if (row.state === 'closed') return 'closed';
    return 'progress';
  }
  function isProjected(ew) {
    return Boolean(ew && ew.schemaVersion === 1 && ew.pipeline && Array.isArray(ew.questions) && ew.exceptions && Array.isArray(ew.exceptions.items) && Array.isArray(ew.sourceExplorer));
  }
  function rowMapOf(j) {
    var map = {};
    j.sources.forEach(function (r) { map[r.id] = r; });
    return map;
  }
  function fallbackDisposition(row) {
    if (row.candidate && row.candidate.decision && row.candidate.decision.outcome === 'approved') return 'admitted';
    if (row.state === 'closed') return 'closed';
    if (row.state === 'pending') return 'metadata-only';
    if (row.action && row.action.kind === 'admit') return 'pending-admission';
    return 'in-progress';
  }
  function fallbackModel(j) {
    var pending = j.leads.filter(function (l) { return l.pendingRss; }).length;
    var explorer = j.sources.map(function (row) {
      var disposition = fallbackDisposition(row);
      return { entry: { rowId: row.id, title: row.title, disposition: disposition, snapshotId: null, countsAsEvidence: disposition === 'admitted' }, row: row };
    });
    var questions = j.brief.requirements.map(function (req) {
      var observationIds = [];
      var sourceNoteIds = [];
      j.sources.forEach(function (row) {
        if (!row.review || !row.review.observations) return;
        row.review.observations.forEach(function (o) {
          if (!o.irIds || o.irIds.indexOf(req.irId) < 0) return;
          observationIds.push(o.observationId);
          if (sourceNoteIds.indexOf(row.id) < 0) sourceNoteIds.push(row.id);
        });
      });
      return { id: req.irId, text: req.text, coverage: 'unassessed', sourceNoteIds: sourceNoteIds, observationIds: observationIds };
    });
    var items = [];
    j.sources.forEach(function (row) {
      var kind = category(row) === 'action' ? 'needs_you' : row.state === 'failed' ? 'failed' : row.review && row.review.status === 'provisional' ? 'provisional_review' : '';
      if (!kind) return;
      items.push({ id: row.id, kind: kind, status: row.current ? row.current.label : row.state, relPath: row.artifacts && row.artifacts[0] ? row.artifacts[0].relPath : null });
    });
    return {
      pipeline: {
        leads: { count: j.leads.length, basis: 'Seerist leads listed for this run' },
        captured: null,
        blocker: pending ? { kind: 'pending_rss', leadCount: pending, explanation: BLOCKER_TEXT } : null,
        stages: [
          { key: 'admitted', label: 'Admitted as evidence', count: explorer.filter(function (e) { return e.entry.countsAsEvidence; }).length, basis: 'Source rows whose admission decision is approved' },
          { key: 'reviewed', label: 'Source reviews recorded', count: j.sources.filter(function (r) { return r.review && r.review.status === 'recorded'; }).length, basis: 'Source rows with a recorded source review' }
        ]
      },
      questions: questions,
      exceptions: { open: items.length, items: items },
      explorer: explorer,
      projected: false
    };
  }
  function projectedModel(j, ew) {
    var rows = rowMapOf(j);
    var explorer = [];
    ew.sourceExplorer.forEach(function (e) { if (rows[e.rowId]) explorer.push({ entry: e, row: rows[e.rowId] }); });
    return {
      pipeline: {
        leads: ew.pipeline.leads || null,
        captured: ew.pipeline.capturedSources || null,
        blocker: ew.pipeline.acquisitionBlocker || null,
        stages: Array.isArray(ew.pipeline.stages) ? ew.pipeline.stages : []
      },
      questions: ew.questions.map(function (q) {
        return { id: q.id, text: q.text, coverage: q.coverage || 'unassessed', sourceNoteIds: Array.isArray(q.sourceNoteIds) ? q.sourceNoteIds : null, observationIds: Array.isArray(q.observationIds) ? q.observationIds : null };
      }),
      exceptions: { open: ew.exceptions.open, items: ew.exceptions.items },
      explorer: explorer,
      projected: true
    };
  }
  function evidenceModel(j) {
    return isProjected(j.evidenceWorkspace) ? projectedModel(j, j.evidenceWorkspace) : fallbackModel(j);
  }
  function coverageLabel(coverage) {
    return coverage === 'unassessed' || !coverage ? 'Unassessed' : capital(humanise(coverage));
  }
  function filterExplorer(entries, filter, query) {
    var q = (query || '').trim().toLowerCase();
    return entries.filter(function (e) {
      if (filter !== 'all' && category(e.row) !== filter) return false;
      if (!q) return true;
      var hay = [e.entry.title, e.row.publisher, EXPLORER_LABEL[e.entry.disposition] || e.entry.disposition].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  C.evidence = { model: evidenceModel, filterExplorer: filterExplorer, coverageLabel: coverageLabel };

  /* ================= Automated Pipeline & Memo Review ================= */
  var MD_CACHE = {};
  function pipeStatus(pipe) {
    if (!pipe) return '';
    if (pipe.status) return pipe.status;
    if (pipe.state === 'memo-review') return 'ready-for-review';
    return pipe.state || '';
  }
  function pipeMessage(pipe) {
    return (pipe && (pipe.message || pipe.stageDetail || pipe.detail)) || '';
  }

  function openSeeristLead(lead, fallbackTitle) {
    var title = (lead && lead.title) || fallbackTitle || 'Seerist report';
    C.openSheet(title, 'Loading…');
    fetch('/api/lead?run=' + encodeURIComponent(state.runId) + '&path=' + encodeURIComponent(lead.rawArtifactRef) + '&id=' + encodeURIComponent(lead.providerItemId)).then(function (res) {
      if (!res.ok) throw new Error('Report text not available (' + res.status + ')');
      return res.json();
    }).then(function (d) {
      var head = [
        (lead.tierLabel || humanise(d.sourceType)) + (d.published ? ' · ' + d.published.slice(0, 10) : ''),
        d.countries && d.countries.length ? 'Countries: ' + d.countries.join(', ') : '',
        d.link ? 'Link: ' + d.link : 'Delivered directly by Seerist'
      ].filter(Boolean).join('\n');
      var parts = [head];
      if (d.summary) parts.push('SUMMARY\n' + d.summary);
      parts.push(d.body ? 'FULL TEXT\n' + d.body : 'Only summary text is recorded for this item.');
      C.openSheet(d.title || title, parts.join('\n\n'), true);
    }).catch(function (err) { C.openSheet(title, err.message); });
  }
  function findLeadForUrl(j, url) {
    if (!url || !j || !j.leads) return null;
    var prefix = 'seerist://wod/';
    if (url.indexOf(prefix) === 0) {
      var itemId = url.slice(prefix.length);
      return j.leads.filter(function (l) { return l.providerItemId === itemId; })[0] || null;
    }
    return j.leads.filter(function (l) { return l.url === url; })[0] || null;
  }
  function sourceAccessLink(j, url, label) {
    if (url && /^https?:\/\//i.test(url)) return C.externalLink(url, label || url);
    var lead = findLeadForUrl(j, url);
    if (lead && lead.rawArtifactRef) {
      return C.linkButton(label || 'Read Seerist report', function () { openSeeristLead(lead, label); });
    }
    return url ? el('span', 'meta mono', url) : null;
  }

  function hostFromUrl(rawUrl) {
    var m = /^https?:\/\/([^/?#]+)/i.exec(String(rawUrl || '').trim());
    return m ? m[1] : '';
  }

  function canonicalSourceKey(id, url) {
    var cleanUrl = String(url || '').trim();
    if (/^https?:\/\//i.test(cleanUrl)) return 'url:' + cleanUrl.toLowerCase();
    var cleanId = String(id || '').trim()
      .replace(/^seerist:\/\/wod\//i, '')
      .replace(/^seerist-cand-/i, '')
      .replace(/^seerist-/i, '');
    return 'id:' + cleanId.toLowerCase();
  }

  function mapPipeStatusBadge(st, obsCount) {
    var s = String(st || '').toLowerCase();
    if (s === 'assured') return ['mark done', 'Assured' + (obsCount ? ' (' + obsCount + ')' : '')];
    if (s === 'admitted') return ['mark covered', 'Admitted'];
    if (s === 'gap-logged') return ['mark partial', 'Gap logged'];
    if (s === 'not-relevant') return ['mark closed', 'Not relevant'];
    if (s === 'extract-failed' || s === 'fetch-skipped' || s === 'fetch-failed') return ['mark failed', capital(humanise(s))];
    if (s === 'relevance' || s === 'extract' || s === 'screening') return ['mark running', capital(humanise(s))];
    return ['mark', capital(humanise(s || 'captured'))];
  }

  function mapJourneyStatusBadge(row) {
    if (row.review && row.review.status === 'recorded') {
      var n = row.review.observations ? row.review.observations.length : 0;
      return ['mark done', 'Assured' + (n ? ' (' + n + ')' : '')];
    }
    var curLabel = row.current && row.current.label ? row.current.label : '';
    var curKey = row.current && row.current.key ? row.current.key : '';
    if (row.state === 'failed') return ['mark failed', curLabel || 'Failed'];
    if (row.state === 'closed') return ['mark closed', curLabel || 'Excluded'];
    if (curKey === 'retrieve' && row.state === 'pending') {
      var isNative = row.lead && (row.lead.sourceType === 'analysis' || row.lead.sourceType === 'breaking-event');
      return ['mark', isNative ? 'Seerist report' : 'Queued lead'];
    }
    if (row.state === 'progress' || row.state === 'action') return ['mark running', curLabel || 'Screening'];
    return ['mark covered', curLabel || capital(row.state || 'Admitted')];
  }

  function buildLiveSourceRows(j, pipe) {
    var byKey = {};
    var order = [];
    function upsert(key, patch) {
      if (!byKey[key]) {
        byKey[key] = { id: '', title: '', publisher: '', statusCls: 'mark', statusText: 'Queued', url: '', rank: 0 };
        order.push(key);
      }
      var cur = byKey[key];
      if (patch.id && (!cur.id || /^article-/i.test(patch.id))) cur.id = patch.id;
      if (patch.title && (!cur.title || patch.rank >= cur.rank)) cur.title = patch.title;
      if (patch.url && !cur.url) cur.url = patch.url;
      if (patch.publisher && (!cur.publisher || patch.rank >= cur.rank)) cur.publisher = patch.publisher;
      if (patch.rank >= cur.rank && patch.statusText) {
        cur.statusCls = patch.statusCls;
        cur.statusText = patch.statusText;
        cur.rank = patch.rank;
      }
    }

    ((j && j.sources) || []).forEach(function (row) {
      var url = row.url || (row.lead && row.lead.sourceUrl) || '';
      var key = canonicalSourceKey(row.id, url);
      var badge = mapJourneyStatusBadge(row);
      var isArticle = /^article-/i.test(row.id || '');
      var pub = row.publisher || hostFromUrl(url) || ((row.lead || !/^https?:\/\//i.test(url)) ? 'app.seerist.com' : '');
      upsert(key, {
        id: row.id,
        title: row.title || row.id,
        publisher: pub,
        statusCls: badge[0],
        statusText: badge[1],
        url: url,
        rank: (row.review && row.review.status === 'recorded') ? 4 : isArticle ? 2 : 1
      });
    });

    ((pipe && pipe.sources) || []).forEach(function (row) {
      var url = row.url || '';
      var key = canonicalSourceKey(row.id, url);
      var badge = mapPipeStatusBadge(row.status, row.observationCount);
      var pub = row.publisherHost || hostFromUrl(url) || 'app.seerist.com';
      upsert(key, {
        id: row.id,
        title: row.title || row.id,
        publisher: pub,
        statusCls: badge[0],
        statusText: badge[1],
        url: url,
        rank: 3
      });
    });

    return order.map(function (k) { return byKey[k]; });
  }

  function pipelineWindow(j) {
    var frag = document.createDocumentFragment();
    var v = state.view || {};
    var pipe = v.pipeline || null;
    var pStat = pipeStatus(pipe);
    var pMsg = pipeMessage(pipe);
    var counts = (pipe && pipe.counts) || v.counts || {};
    var hasPlan = Boolean(j.brief && j.brief.scope && j.brief.question && j.brief.requirements && j.brief.requirements.length);
    var running = Boolean(pipe && (pipe.workerActive || pStat === 'running'));
    var failed = Boolean(pipe && (pStat === 'failed' || pStat === 'interrupted'));

    var card = el('section', 'pipeline-card');
    var head = el('div', 'pipeline-head');
    var left = el('div');
    var testActive = Boolean((pipe && pipe.testMode) || isTestMode());
    var badge = running ? el('span', 'ai-mark', 'Running pipeline')
      : failed ? el('span', 'mark failed', pStat === 'interrupted' ? 'Interrupted' : 'Paused')
      : hasPlan ? el('span', 'mark attention', 'Ready to generate')
      : el('span', 'mark', 'No plan yet');
    var badges = el('div', 'btn-row');
    badges.style.marginTop = '0';
    badges.appendChild(badge);
    if (testActive) badges.appendChild(C.statusMark('synthetic', 'Test mode (no Seerist key)'));
    var headingText = !hasPlan ? 'Approve a research plan first'
      : running ? 'Generating your evidence-grounded memo'
      : failed ? 'Automated pipeline paused before memo completion'
      : 'Ready to run the automated memo pipeline';
    add(left, badges, el('h3', null, headingText),
      el('p', 'meta prose', !hasPlan
        ? 'Start at New analysis to turn your thesis into approved research questions and Seerist searches.'
        : running ? (pMsg || 'Sources appear below as they are captured and screened. Click any row to read captured text, relevance rationale, and verified quotes live.')
        : failed ? ((pipe && pipe.error) || pMsg || 'Edit the research plan to adjust your time window or search scope, or resume from the checkpoint on disk.')
        : testActive
          ? 'Test mode enabled: generates simulated [TEST] Seerist and publisher fixtures without a Seerist API key, then runs real relevance screening, verbatim quote assurance, synthesis, challenge adjudication, and memo writing end to end.'
          : 'Runs Seerist collection, article capture, relevance screening, verbatim quote assurance, synthesis, challenge adjudication, and memo writing end to end.'));

    var actions = el('div', 'btn-row');
    if (!hasPlan) {
      var createBtn = el('button', 'btn-primary', 'Create research plan');
      createBtn.type = 'button';
      createBtn.addEventListener('click', function () { C.navigate('new'); });
      actions.appendChild(createBtn);
    } else if (running) {
      var waitBtn = el('button', 'btn-secondary', 'Running automatically…');
      waitBtn.type = 'button';
      waitBtn.disabled = true;
      actions.appendChild(waitBtn);
    } else {
      actions.appendChild(C.actButton(failed ? 'Resume automated pipeline' : 'Generate memo automatically', 'btn-primary', function () {
        C.postAction(pipelinePayload(), 'Starting automated memo pipeline');
      }, true));
    }
    if (hasPlan) {
      var editPlanBtn = el('button', 'btn-secondary', 'Edit research plan');
      editPlanBtn.type = 'button';
      editPlanBtn.addEventListener('click', function () { editResearchPlan(j); });
      actions.appendChild(editPlanBtn);
    }
    add(head, left, actions);
    card.appendChild(head);

    var leadCount = counts.leads !== undefined ? counts.leads
      : counts.discoveredCandidates !== undefined ? counts.discoveredCandidates
      : (j.leads ? j.leads.length : 0);
    var capturedCount = counts.capturedSources !== undefined ? counts.capturedSources
      : (counts.seeristAnalysisFound !== undefined || counts.externalArticlesCaptured !== undefined)
        ? ((counts.seeristAnalysisFound || 0) + (counts.externalArticlesCaptured || 0))
      : (j.sources ? j.sources.length : 0);
    var assuredCount = counts.assuredSources !== undefined ? counts.assuredSources
      : counts.sourcesAssured !== undefined ? counts.sourcesAssured
      : ((v.counts && v.counts.assuredSources) || 0);
    var claimCount = counts.claims !== undefined && counts.claims > 0 ? counts.claims
      : counts.claimsBuilt !== undefined && counts.claimsBuilt > 0 ? counts.claimsBuilt
      : (j.rounds && j.rounds.length ? j.rounds[j.rounds.length - 1].claims.length : 0);

    var metrics = el('div', 'pipeline-metrics');
    [
      [leadCount, 'Seerist leads'],
      [capturedCount, 'Captured sources'],
      [assuredCount, 'Assured sources'],
      [claimCount, 'Synthesis claims']
    ].forEach(function (m) {
      add(metrics, add(el('div', 'pipeline-metric'), el('strong', null, String(m[0])), el('span', null, m[1])));
    });
    card.appendChild(metrics);
    frag.appendChild(card);

    var liveRows = buildLiveSourceRows(j, pipe);

    if (liveRows.length) {
      var srcSec = el('section', 'analysis-block');
      add(srcSec, C.sectionHead('Sources in pipeline', 'h3', el('span', 'meta', plural(liveRows.length, 'source'))));
      var table = el('table', 'analyses-table pipeline-sources-table');
      var colgroup = el('colgroup');
      ['col-source', 'col-publisher', 'col-status', 'col-action'].forEach(function (cls) {
        colgroup.appendChild(el('col', cls));
      });
      table.appendChild(colgroup);
      var thead = el('thead');
      var hr = el('tr');
      ['Source', 'Publisher', 'Status', 'Details'].forEach(function (col) {
        var th = el('th', null, col);
        th.setAttribute('scope', 'col');
        hr.appendChild(th);
      });
      thead.appendChild(hr);
      table.appendChild(thead);
      var tbody = el('tbody');
      liveRows.forEach(function (row) {
        var tr = el('tr', 'source-row-clickable');
        var openInspector = function () {
          if (C.openSourceInspector) C.openSourceInspector({ id: row.id, url: row.url, title: row.title });
        };
        tr.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('a, button')) return;
          openInspector();
        });
        var actTd = el('td');
        var inspectBtn = C.linkButton('Inspect', openInspector);
        actTd.appendChild(inspectBtn);
        add(tr, el('td', null, row.title), el('td', 'meta', row.publisher), add(el('td'), el('span', row.statusCls, row.statusText)), actTd);
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      add(srcSec, add(el('div', 'table-wrap'), table));
      frag.appendChild(srcSec);
    }
    return frag;
  }

  function loadMarkdown(memo) {
    var key = state.runId + '|' + memo.markdownPath + '|' + memo.createdAt;
    if (MD_CACHE[key]) return MD_CACHE[key];
    var entry = MD_CACHE[key] = { state: 'loading', text: '' };
    fetch('/api/artifact?run=' + encodeURIComponent(state.runId) + '&path=' + encodeURIComponent(memo.markdownPath)).then(function (res) {
      if (!res.ok) throw new Error('Markdown not available');
      return res.text();
    }).then(function (text) { entry.state = 'ready'; entry.text = text; }, function () { entry.state = 'failed'; }).then(function () { C.render(false); });
    return entry;
  }
  function inlineMarkdown(parent, text) {
    var re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
    var last = 0;
    var m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      var tok = m[0];
      if (tok.charAt(0) === '`') add(parent, el('code', null, tok.slice(1, -1)));
      else if (tok.slice(0, 2) === '**') add(parent, el('strong', null, tok.slice(2, -2)));
      else add(parent, el('em', null, tok.slice(1, -1)));
      last = m.index + tok.length;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }
  var ORG_DOMAIN_LABEL = { 'both': 'CTI & Physical', 'cti': 'CTI', 'physical-security': 'Physical Security' };
  var ORG_CATEGORY_LABEL = { 'footprint': 'Footprint', 'operations': 'Operations', 'market': 'Market', 'technology': 'Technology', 'supply-chain': 'Supply chain' };
  var ORG_RELEVANCE_PILL = {
    'direct': ['is-direct', 'Direct relevance'],
    'indirect': ['is-indirect', 'Indirect relevance'],
    'watch': ['is-watch', 'Situational watch'],
    'none': ['is-none', 'No Vestas exposure identified']
  };
  function domainLabel(domain) { return ORG_DOMAIN_LABEL[domain] || capital(humanise(domain || 'both')); }
  function categoryLabel(cat) { return ORG_CATEGORY_LABEL[cat] || capital(humanise(cat || '')); }
  function orgRelevancePill(level) {
    var pair = ORG_RELEVANCE_PILL[level] || ['is-watch', capital(humanise(level || 'watch'))];
    return el('span', 'desk-rel ' + pair[0], pair[1]);
  }
  function formatDocTitle(raw) {
    return String(raw || '').replace(/\b(php|ics|scada|cve|dns|bgp|ddos|vpn|sql|api|cti|nato|tls|ssh|rdp|rce|siem|soc)\b/g, function (tok) {
      return tok === 'ddos' ? 'DDoS' : tok.toUpperCase();
    });
  }
  function splitTestPrefix(text) {
    var raw = String(text || '').trim();
    var m = /^\[TEST\]\s*/i.exec(raw);
    return m ? { isTest: true, clean: raw.slice(m[0].length).trim() || raw } : { isTest: false, clean: raw };
  }
  function slugifyHeading(text, usedSlugs) {
    var base = String(text || 'section').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
    var slug = base;
    var n = 2;
    while (usedSlugs && usedSlugs[slug]) { slug = base + '-' + n; n += 1; }
    if (usedSlugs) usedSlugs[slug] = true;
    return slug;
  }

  function memoAnchors(m) {
    var list = [];
    var byText = {};
    function push(text, claimIds, source, contextCards, pathway) {
      if (!text || text.length <= 12 || !claimIds || !claimIds.length) return;
      if (byText[text]) {
        if (contextCards && contextCards.length && (!byText[text].contextCards || !byText[text].contextCards.length)) {
          byText[text].contextCards = contextCards;
          byText[text].pathway = pathway || null;
        }
        return;
      }
      var item = { text: text, claimIds: claimIds, source: source, contextCards: contextCards || [], pathway: pathway || null };
      byText[text] = item;
      list.push(item);
    }
    if (m.organizationalImplications && Array.isArray(m.organizationalImplications.pathways)) {
      m.organizationalImplications.pathways.forEach(function (p) {
        if (p && p.statement) push(p.statement, p.claimIds, p, p.contextCards || [], p);
      });
    }
    ['bluf', 'keyJudgments', 'situation', 'analysis', 'uncertainties', 'indicators'].forEach(function (k) {
      (m[k] || []).forEach(function (s) { push(s.text, s.claimIds, s); });
    });
    (m.competing || []).forEach(function (c) { push(c.text, c.claimId ? [c.claimId] : [], c); });
    Object.keys(m.claims || {}).forEach(function (id) { push(m.claims[id].statement, [id], null); });
    return list.sort(function (a, b) { return b.text.length - a.text.length; });
  }
  function splitByAnchors(text, anchors) {
    var out = [];
    var pos = 0;
    for (;;) {
      var best = null;
      var bestAt = -1;
      anchors.forEach(function (a) {
        var at = text.indexOf(a.text, pos);
        if (at >= 0 && (best === null || at < bestAt)) { best = a; bestAt = at; }
      });
      if (!best) break;
      if (bestAt > pos) out.push({ text: text.slice(pos, bestAt) });
      out.push({ text: best.text, anchor: best });
      pos = bestAt + best.text.length;
    }
    if (pos < text.length) out.push({ text: text.slice(pos) });
    return out;
  }
  var CLAIM_RANK = { accepted: 0, contested: 2, rejected: 3 };
  function anchorShade(anchor, m) {
    var worst = 0;
    anchor.claimIds.forEach(function (id) {
      var status = (m.claims[id] || {}).status;
      var rank = status in CLAIM_RANK ? CLAIM_RANK[status] : 1;
      if (rank > worst) worst = rank;
    });
    return worst === 3 ? 'shade-gap' : worst === 2 ? 'shade-partial' : worst === 1 ? 'shade-unclear' : '';
  }
  function anchorHasCaveat(anchor, m) {
    return anchor.claimIds.some(function (id) {
      var cl = m.claims[id];
      return cl && cl.status === 'contested';
    });
  }
  function anchorIsSingleOrLow(anchor, m) {
    return anchor.claimIds.some(function (id) {
      var cl = m.claims[id];
      return cl && (Boolean(cl.singleSource) || String(cl.confidence || '').toLowerCase() === 'low');
    });
  }
  function claimClassList(anchor, m, mode) {
    var cls = ['claim'];
    if (anchorHasCaveat(anchor, m)) cls.push('has-caveat');
    if (mode === 'confidence') {
      cls.push('is-evidence');
      var shade = anchorShade(anchor, m);
      if (shade) cls.push(shade);
      if (anchorIsSingleOrLow(anchor, m)) cls.push('is-single-source');
    }
    return cls.join(' ');
  }
  function shortPublisher(src) {
    var raw = (src && src.publisher) || '';
    if (!raw && src && src.url) {
      var hit = /^https?:\/\/([^/]+)/i.exec(src.url);
      raw = hit ? hit[1] : '';
    }
    raw = raw.replace(/^www\./i, '').trim();
    if (!raw) return 'Source';
    return raw.length > 22 ? raw.slice(0, 20) + '…' : raw;
  }
  function resolveSourceRecord(j, s) {
    var row = null;
    var lead = null;
    var sources = (j && Array.isArray(j.sources)) ? j.sources : [];
    var leads = (j && Array.isArray(j.leads)) ? j.leads : [];
    for (var i = 0; i < sources.length; i++) {
      var candidate = sources[i];
      if (!candidate) continue;
      if ((s.noteId && candidate.noteId === s.noteId) ||
          (s.candidateId && candidate.id === s.candidateId) ||
          (s.url && candidate.url && candidate.url === s.url)) {
        row = candidate;
        break;
      }
    }
    if (!row && s.publisher === 'app.seerist.com' && !s.url) {
      for (var k = 0; k < sources.length; k++) {
        if (sources[k] && sources[k].lead && !sources[k].url) { row = sources[k]; break; }
      }
    }
    if (row && row.lead) lead = row.lead;
    if (!lead) {
      for (var l = 0; l < leads.length; l++) {
        var ld = leads[l];
        if (!ld) continue;
        if ((s.candidateId && ld.providerItemId === s.candidateId) ||
            (row && row.id && ld.providerItemId === row.id) ||
            (s.url && ld.sourceUrl && ld.sourceUrl === s.url)) {
          lead = ld;
          break;
        }
      }
    }
    var rawTitle = s.title || '';
    var titleIsHostOnly = !rawTitle || rawTitle === 'app.seerist.com' || rawTitle === s.noteId;
    var title = (!titleIsHostOnly ? rawTitle : '') || (row && row.title) || (lead && lead.title) || rawTitle || 'Source';
    var url = s.url || (row && row.url) || (lead && lead.sourceUrl) || '';
    var publisher = s.publisher || (row && row.publisher) || '';
    if (publisher === 'app.seerist.com' && (lead || (row && row.lead))) publisher = 'Seerist';
    var publishedAt = s.publishedAt || (lead && lead.providerTimestamp) || '';
    var id = s.candidateId || (row && row.id) || (lead && lead.providerItemId) || '';
    var canInspect = Boolean((C.openSourceInspector && (id || url)) || (lead && lead.rawArtifactRef));
    return { id: id, title: title, url: url, publisher: publisher, publishedAt: publishedAt, lead: lead, canInspect: canInspect };
  }
  function openMemoSourceInspector(j, s, label) {
    var rec = resolveSourceRecord(j, s);
    if (C.openSourceInspector && (rec.id || rec.url)) {
      C.openSourceInspector({ id: rec.id, url: rec.url, title: splitTestPrefix(rec.title).clean || label || 'Source' });
      return true;
    }
    if (rec.lead && rec.lead.rawArtifactRef) {
      openSeeristLead(rec.lead, label || rec.title);
      return true;
    }
    return false;
  }
  function memoRefs(m) {
    var refs = {};
    var byNum = {};
    var list = [];
    Object.keys(m.claims || {}).forEach(function (id) {
      (m.claims[id].sources || []).forEach(function (s) {
        if (refs[s.noteId]) return;
        var num = list.length + 1;
        refs[s.noteId] = num;
        byNum[num] = s;
        list.push(s);
      });
    });
    return { refs: refs, byNum: byNum, list: list };
  }
  function sourceRefs(anchor, ctx) {
    var nums = [];
    anchor.claimIds.forEach(function (id) {
      ((ctx.memo.claims[id] || {}).sources || []).forEach(function (s) {
        var n = ctx.refs[s.noteId];
        if (n && nums.indexOf(n) < 0) nums.push(n);
      });
    });
    nums.sort(function (a, b) { return a - b; });
    return nums;
  }
  function claimStatusMark(status) {
    var kind = status === 'accepted' ? 'covered' : status === 'rejected' ? 'failed' : status === 'contested' ? 'partial' : 'unclear';
    return el('span', 'mark ' + kind, status ? capital(status) : 'Recorded');
  }
  function memoSubtitle(m, j) {
    var scope = j.brief.scope || {};
    var mr = state.view && state.view.memoReview;
    var published = Boolean((mr && mr.publishedArtifactRef) || (m.gate && m.gate.status === 'published'));
    var srcCount = memoRefs(m).list.length;
    return [
      scope.audience || 'Executive leadership',
      'Memo v' + (m.version || m.versions || 1),
      published ? 'Published' : 'Draft ready for Gate 2 review',
      plural(srcCount, 'assured source'),
      'Written ' + when(m.createdAt)
    ].filter(Boolean).join(' · ');
  }

  var review = {
    modeByRole: { analyst: null, stakeholder: null },
    runId: '',
    memoId: '',
    selectedIndex: -1,
    selected: null,
    pinned: false,
    cleared: false,
    focusSourceNum: 0,
    filterSourceNum: 0,
    order: [],
    sections: [],
    activeContext: null,
    hoverTrigger: null
  };
  var hoverHideTimer = null;
  var suppressFocusHover = false;

  function reviewRoleKey() {
    return (!C.access || C.access().canReviewAndPublish) ? 'analyst' : 'stakeholder';
  }
  function activeReviewMode() {
    var role = reviewRoleKey();
    if (review.modeByRole[role]) return review.modeByRole[role];
    return role === 'analyst' ? 'confidence' : 'text';
  }
  function setActiveReviewMode(mode) {
    review.modeByRole[reviewRoleKey()] = mode;
  }
  function hideHoverCard(restoreFocus) {
    if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = null; }
    var hc = document.getElementById('claim-hover-card');
    if (hc) hc.hidden = true;
    var trigger = review.hoverTrigger;
    review.hoverTrigger = null;
    if (trigger) {
      trigger.removeAttribute('aria-controls');
      if (restoreFocus && document.contains(trigger)) {
        suppressFocusHover = true;
        try { trigger.focus(); } finally { suppressFocusHover = false; }
      }
    }
  }
  function scheduleHoverHide(delay) {
    if (hoverHideTimer) clearTimeout(hoverHideTimer);
    hoverHideTimer = setTimeout(function () {
      var hc = document.getElementById('claim-hover-card');
      if (hc && document.activeElement && hc.contains(document.activeElement)) return;
      hideHoverCard(false);
    }, delay || 140);
  }

  function stripReaderNoise(raw) {
    return String(raw || '')
      .replace(/^\s*\*{0,2}(?:low|moderate|high)\s+confidence:\*{0,2}\s+/i, '')
      .replace(/\s*\[claim:[^\]]+\]/g, '')
      .replace(/\s*\*{0,2}\(\s*(?:low|moderate|high|[a-z-]+)\s+confidence\s*\)\*{0,2}(?=\s|[.,;:]|$)/gi, '')
      .replace(/\s*\*{0,2}(?:Status:\s*[^.*\n]+\.|Contested:\s*\d+\s+open challenges?\.)\*{0,2}/gi, '')
      .replace(/\s*\*{0,2}Confidence:\s*[^.*\n]+\.\*{0,2}/gi, '')
      .replace(/\s*\*{2,}\s*$/g, '')
      .trim();
  }

  var CONF_RANK = { low: 3, moderate: 2, high: 1 };
  function anchorConfidence(anchor, m) {
    var worst = '';
    var worstRank = 0;
    anchor.claimIds.forEach(function (id) {
      var level = ((m.claims[id] || {}).confidence || '').toLowerCase();
      var rank = CONF_RANK[level] || 0;
      if (rank > worstRank) { worstRank = rank; worst = level; }
    });
    return worst ? capital(worst) + ' confidence' : '';
  }

  function anchorLeadQuote(anchor, m) {
    for (var i = 0; i < anchor.claimIds.length; i++) {
      var cl = m.claims[anchor.claimIds[i]];
      var sources = (cl && cl.sources) || [];
      for (var s = 0; s < sources.length; s++) {
        var quotes = sources[s].quotes || [];
        for (var q = 0; q < quotes.length; q++) {
          var raw = (quotes[q].quote || quotes[q].text || '').trim();
          if (raw) return raw.length > 175 ? raw.slice(0, 172).trim() + '…' : raw;
        }
      }
    }
    return '';
  }

  function anchorLeadCaveat(anchor, m) {
    for (var i = 0; i < anchor.claimIds.length; i++) {
      var cl = m.claims[anchor.claimIds[i]];
      var chs = (cl && cl.challenges) || [];
      if (cl && cl.status === 'contested' && chs.length) {
        var ch = chs[0];
        var label = capital(humanise(ch.check || ch.challengeType || 'Caveat'));
        var rat = (ch.rationale || ch.description || '').trim();
        var full = rat ? (label + ': ' + rat) : label;
        return full.length > 155 ? full.slice(0, 152).trim() + '…' : full;
      }
    }
    return '';
  }

  function populateHoverCard(card, anchor, idx, ctx) {
    card.replaceChildren();
    var m = ctx.memo;
    var nums = ctx.refs ? sourceRefs(anchor, ctx) : [];
    var hasCaveat = anchorHasCaveat(anchor, m);
    var confText = anchorConfidence(anchor, m);

    var head = el('div', 'claim-hover-head');
    var srcWrap = el('div', 'claim-hover-sources');
    var firstExternalUrl = '';
    var firstInspectable = null;
    nums.forEach(function (n) {
      var src = ctx.byNum[n];
      var rec = resolveSourceRecord(ctx.journey, src);
      if (!firstExternalUrl && /^https?:\/\//i.test(rec.url || '')) firstExternalUrl = rec.url;
      if (!firstInspectable && rec.canInspect) firstInspectable = src;
      var chip = el('button', 'claim-hover-src', '[' + n + '] ' + shortPublisher({ publisher: rec.publisher, url: rec.url }));
      chip.type = 'button';
      chip.title = 'Pin quote from ' + (splitTestPrefix(rec.title).clean || ('Source ' + n));
      chip.addEventListener('click', function (e) {
        e.stopPropagation();
        ctx.select(idx, n);
      });
      srcWrap.appendChild(chip);
    });
    if (!nums.length) {
      add(srcWrap, el('span', 'meta', plural(anchor.claimIds.length, 'claim')));
    }

    var badges = el('div', 'claim-hover-badges');
    if (confText) add(badges, el('span', 'meta', confText));
    if (hasCaveat) add(badges, el('span', 'mark partial', 'Caveat'));
    add(head, srcWrap, badges);
    card.appendChild(head);

    var quote = anchorLeadQuote(anchor, m);
    if (quote) {
      add(card, el('blockquote', 'claim-hover-quote', '“' + quote + '”'));
    }

    if (anchor.contextCards && anchor.contextCards.length) {
      var primaryCard = anchor.contextCards[0];
      var ctxBox = el('div', 'claim-hover-context');
      var ctxHead = el('div', 'claim-hover-context-head');
      add(ctxHead,
        el('span', null, 'Vestas context basis' + (anchor.contextCards.length > 1 ? ' (+' + (anchor.contextCards.length - 1) + ')' : '')),
        el('span', null, categoryLabel(primaryCard.category) + ' · ' + domainLabel(primaryCard.domain)));
      var stmt = String(primaryCard.statement || '').trim();
      add(ctxBox,
        ctxHead,
        el('strong', null, primaryCard.title || primaryCard.id),
        stmt ? el('span', 'meta', stmt.length > 150 ? stmt.slice(0, 147).trim() + '…' : stmt) : null);
      card.appendChild(ctxBox);
    }

    var caveatLine = hasCaveat ? anchorLeadCaveat(anchor, m) : '';
    if (caveatLine) {
      add(card, el('p', 'claim-hover-caveat', caveatLine));
    }

    var foot = el('div', 'claim-hover-foot');
    add(foot, el('span', 'meta', anchor.contextCards && anchor.contextCards.length
      ? 'Click to pin quotes & Vestas context'
      : 'Click to pin verbatim quotes'));
    if (firstExternalUrl && ctx.journey) {
      var ext = sourceAccessLink(ctx.journey, firstExternalUrl, 'Open source');
      if (ext) foot.appendChild(ext);
    } else if (firstInspectable && ctx.journey) {
      var inspectBtn = C.linkButton('Inspect source', function () {
        hideHoverCard(false);
        openMemoSourceInspector(ctx.journey, firstInspectable);
      });
      foot.appendChild(inspectBtn);
    }
    card.appendChild(foot);
  }

  function makeClaimSpan(anchor, text, ctx) {
    ctx.used[anchor.claimIds.join(',')] = true;
    var idx = ctx.order.length;
    ctx.order.push(anchor);
    var nums = ctx.refs ? sourceRefs(anchor, ctx) : [];
    var btn = el('span', claimClassList(anchor, ctx.memo, ctx.mode));
    btn.setAttribute('role', 'button');
    btn.setAttribute('data-claim-idx', String(idx));
    if (nums.length) btn.setAttribute('data-src-nums', nums.join(','));
    btn.tabIndex = 0;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () { ctx.select(idx, 0); });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        ctx.select(idx, 0);
      } else if (e.key === 'ArrowDown') {
        var hc = document.getElementById('claim-hover-card');
        if (hc && !hc.hidden && review.hoverTrigger === btn) {
          var first = hc.querySelector('button, a[href]');
          if (first) { e.preventDefault(); first.focus(); }
        }
      }
    });
    if (ctx.hover) {
      btn.addEventListener('mouseenter', function () { ctx.hover(anchor, idx, btn); });
      btn.addEventListener('focus', function () { ctx.hover(anchor, idx, btn); });
      btn.addEventListener('mouseleave', function () { ctx.unhover(); });
      btn.addEventListener('blur', function (e) {
        var hc = document.getElementById('claim-hover-card');
        if (hc && e.relatedTarget && hc.contains(e.relatedTarget)) return;
        ctx.unhover();
      });
    }
    inlineMarkdown(btn, text);
    if (nums.length) {
      var sup = el('sup', 'claim-ref' + (anchorHasCaveat(anchor, ctx.memo) ? ' is-caveat' : ''), nums.join(','));
      sup.setAttribute('aria-hidden', 'true');
      btn.appendChild(sup);
    }
    return btn;
  }

  var ORG_HORIZON_LABEL = { 'immediate': 'Immediate', 'near-term': 'Near-term', 'medium-term': 'Medium-term' };
  function horizonLabel(h) { return ORG_HORIZON_LABEL[h] || capital(humanise(h || 'near-term')); }

  function renderOrganizationalImplicationsBox(org, ctx) {
    var orgName = org.organizationName || 'Vestas';
    var box = el('section', 'vestas-implications');
    box.id = 'vestas-implications';
    box.setAttribute('aria-labelledby', 'h-vestas-implications');
    if (ctx.sections) ctx.sections.push({ id: box.id, title: 'Implications for ' + orgName });

    var head = el('div', 'vestas-imp-head');
    var h4 = el('h4', null, 'Implications for ' + orgName);
    h4.id = 'h-vestas-implications';
    var badges = el('div', 'vestas-imp-badges');
    add(badges, orgRelevancePill(org.overallRelevance));
    if (org.contextPackVersion) {
      add(badges, el('span', 'meta figures', 'Context pack v' + org.contextPackVersion));
    }
    add(head, h4, badges);
    box.appendChild(head);

    if (org.headline) {
      add(box, el('p', 'vestas-imp-headline', org.headline));
    }

    var pathways = Array.isArray(org.pathways) ? org.pathways : [];
    if (pathways.length) {
      var ul = el('ul', 'vestas-imp-list');
      pathways.forEach(function (p) {
        if (!p || !p.statement) return;
        var li = el('li', 'vestas-imp-item');
        var metaRow = el('div', 'vestas-imp-meta');
        add(metaRow,
          orgRelevancePill(p.relevance),
          el('span', null, categoryLabel(p.category)),
          p.horizon ? el('span', null, '· ' + horizonLabel(p.horizon) + ' horizon') : null);
        li.appendChild(metaRow);

        var anchor = (ctx.anchors || []).filter(function (a) { return a.text === p.statement; })[0] || {
          text: p.statement,
          claimIds: p.claimIds || [],
          source: p,
          contextCards: p.contextCards || [],
          pathway: p
        };

        var stmtP = el('p', 'vestas-imp-statement');
        var claimIdx = -1;
        if (anchor.claimIds && anchor.claimIds.length && ctx.select) {
          var claimEl = makeClaimSpan(anchor, p.statement, ctx);
          claimIdx = Number(claimEl.getAttribute('data-claim-idx'));
          stmtP.appendChild(claimEl);
        } else {
          inlineMarkdown(stmtP, p.statement);
        }
        li.appendChild(stmtP);

        var ctxCards = Array.isArray(p.contextCards) ? p.contextCards : [];
        if (p.mechanism || ctxCards.length) {
          var det = el('details', 'vestas-pathway-details');
          var sumLabel = p.mechanism && ctxCards.length
            ? ('Rationale & ' + orgName + ' context (' + ctxCards.length + ')')
            : ctxCards.length
            ? (orgName + ' context (' + ctxCards.length + ')')
            : 'Pathway rationale';
          add(det, el('summary', null, sumLabel));
          var detBody = el('div', 'vestas-pathway-body');
          if (p.mechanism) add(detBody, el('p', 'vestas-imp-mechanism', p.mechanism));
          if (ctxCards.length) {
            var lineage = el('div', 'vestas-imp-lineage');
            ctxCards.forEach(function (cc) {
              var ctxChip = el('button', 'vestas-ctx-chip', orgName + ' · ' + (cc.title || cc.id));
              ctxChip.type = 'button';
              ctxChip.title = categoryLabel(cc.category) + ' (' + domainLabel(cc.domain) + '): ' + (cc.statement || '');
              if (ctx.select && claimIdx >= 0) {
                ctxChip.addEventListener('click', function () { ctx.select(claimIdx, 0); });
              }
              lineage.appendChild(ctxChip);
            });
            detBody.appendChild(lineage);
          }
          det.appendChild(detBody);
          li.appendChild(det);
        }
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }

    var verifyItems = [];
    var seenVerify = {};
    function pushVerify(v) {
      var clean = String(v || '').trim();
      var key = clean.toLowerCase();
      if (!clean || seenVerify[key]) return;
      seenVerify[key] = true;
      verifyItems.push(clean);
    }
    pathways.forEach(function (p) {
      ((p && p.contextCards) || []).forEach(function (cc) { if (cc && cc.verifyInternally) pushVerify(cc.verifyInternally); });
    });
    (org.internalVerificationGaps || []).forEach(pushVerify);
    if (verifyItems.length) {
      var verDet = el('details', 'vestas-imp-verify');
      add(verDet, el('summary', null, 'Verify internally (' + verifyItems.length + ')'));
      var verList = el('ul', 'vestas-verify-list');
      verifyItems.forEach(function (item) {
        add(verList, el('li', null, item));
      });
      verDet.appendChild(verList);
      box.appendChild(verDet);
    }
    return box;
  }

  function renderMarkdown(text, ctx) {
    var root = el('div', 'page-inner');
    var container = root;
    var para = [];
    var list = null;
    var section = '';
    var skipOrgSection = false;
    var orgMounted = false;
    var usedSlugs = {};
    function matchJudgement(item, m) {
      var bare = stripReaderNoise(item).replace(/\s*\(\s*[a-z-]+ confidence\s*\)\s*$/i, '').trim();
      return (m.keyJudgments || []).filter(function (k) { return k.text === bare; })[0] || null;
    }
    function fill(node, raw) {
      var clean = ctx.anchors ? stripReaderNoise(raw) : raw;
      (ctx.anchors ? splitByAnchors(clean, ctx.anchors) : [{ text: clean }]).forEach(function (seg) {
        if (!seg.anchor) return inlineMarkdown(node, seg.text);
        node.appendChild(makeClaimSpan(seg.anchor, seg.text, ctx));
      });
    }
    var isV4 = Boolean(ctx.memo && Number(ctx.memo.memoStandardVersion || 0) >= 4);
    function flush() {
      if (para.length) {
        var joined = para.join(' ');
        var isMetaLine = isV4 && container === root && /^\*\*(?:To|Window|Scope|Information cutoff):/i.test(joined);
        var p = el('p', isMetaLine ? 'doc-meta' : null);
        fill(p, joined);
        container.appendChild(p);
      }
      para = [];
      if (list) {
        var l = el(list.tag);
        list.items.forEach(function (item) {
          var li = el('li');
          var judgement = !isV4 && ctx.judgements && section === 'key judgements' ? matchJudgement(item, ctx.memo) : null;
          fill(li, judgement ? judgement.text : item);
          l.appendChild(li);
        });
        container.appendChild(l);
      }
      list = null;
    }
    text.replace(/\r\n?/g, '\n').split('\n').forEach(function (line) {
      if (ctx.anchors && /^\s*>\s*\*{0,2}(?:NOT FOR PUBLICATION|Blockers:|Caveats:)/i.test(line)) return;
      var h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
      var li = /^\s*(?:([-*+])|\d+[.)])\s+(.*)$/.exec(line);
      if (h) {
        if (skipOrgSection && h[1].length > 2) return;
        flush();
        if (h[1].length === 1) {
          skipOrgSection = false;
          var h3 = el('h3', 'doc-title', formatDocTitle(h[2]));
          h3.id = 'memo-doc-title';
          root.appendChild(h3);
          if (!isV4 && ctx.subtitle) {
            add(root, el('p', 'doc-meta', ctx.subtitle));
          }
        } else if (h[1].length === 2) {
          if (ctx.memo && ctx.memo.organizationalImplications && /^implications for /i.test(h[2])) {
            skipOrgSection = true;
            if (!orgMounted) {
              root.appendChild(renderOrganizationalImplicationsBox(ctx.memo.organizationalImplications, ctx));
              orgMounted = true;
            }
            return;
          }
          skipOrgSection = false;
          section = h[2].toLowerCase();
          var slug = slugifyHeading(h[2], usedSlugs);
          var secId = 'memo-sec-' + slug;
          var headId = 'h-memo-sec-' + slug;
          container = el('section');
          container.id = secId;
          container.setAttribute('aria-labelledby', headId);
          var h4 = el('h4', null, h[2]);
          h4.id = headId;
          container.appendChild(h4);
          root.appendChild(container);
          if (ctx.sections) ctx.sections.push({ id: secId, title: h[2] });
        } else {
          add(container, el('h5', null, h[2]));
        }
      } else if (skipOrgSection) {
        return;
      } else if (li) {
        var tag = li[1] ? 'ul' : 'ol';
        if (para.length || (list && list.tag !== tag)) flush();
        if (!list) list = { tag: tag, items: [] };
        list.items.push(li[2]);
      } else if (!line.trim()) {
        flush();
      } else if (list && /^\s+\S/.test(line)) {
        list.items[list.items.length - 1] += ' ' + line.trim();
      } else {
        if (list) flush();
        para.push(line.trim());
      }
    });
    flush();
    if (ctx.memo && ctx.memo.organizationalImplications && !orgMounted) {
      root.appendChild(renderOrganizationalImplicationsBox(ctx.memo.organizationalImplications, ctx));
    }
    return root;
  }

  function copyMarkdownButton(m, cls) {
    var wrap = el('span', 'copy-md-wrap');
    var status = el('span', 'meta copy-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    var copy = el('button', cls || 'btn-secondary', 'Copy Markdown');
    copy.type = 'button';
    copy.addEventListener('click', function () {
      fetch('/api/artifact?run=' + encodeURIComponent(state.runId) + '&path=' + encodeURIComponent(m.markdownPath)).then(function (res) {
        if (!res.ok) throw new Error('Markdown not available');
        return res.text();
      }).then(function (text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          return navigator.clipboard.writeText(text).then(function () { status.textContent = 'Copied.'; }, function () { C.openSheet('memo.md', text); });
        }
        C.openSheet('memo.md', text);
      }).catch(function (err) { status.textContent = err.message; });
    });
    add(wrap, copy, status);
    return wrap;
  }

  function editorialRevisionDrawer(m, mr) {
    if (!mr || !mr.target || mr.target.memoId !== m.id) return null;
    var det = el('details', 'rail-revision');
    det.id = 'editorial-revision-drawer';
    var sum = el('summary', 'rail-revision-summary', 'Request revision');
    add(det, sum);
    var body = el('div', 'rail-revision-body form-grid');
    var key = 'editorial-rev:' + state.runId + ':' + m.id;
    var feedback = C.textInput(key, '', 'Describe the tone, structure, or wording refinement you want…', true, 3);
    feedback.maxLength = 2000;
    var err = el('p', 'meta fail');
    var submit = C.actButton('Revise memo wording', 'btn-secondary btn-sm', function () {
      var text = feedback.value.trim();
      if (text.length < 3) { err.textContent = 'Enter at least a short editorial note first.'; feedback.focus(); return; }
      if (!C.analyst()) { err.textContent = 'Enter your analyst ID in the top bar first.'; return; }
      err.textContent = '';
      C.postAction({
        action: 'record-memo-review',
        runId: state.runId,
        memoId: m.id,
        reviewerId: C.analyst(),
        target: mr.target,
        decision: 'revision-requested',
        issueType: 'editorial',
        feedback: text,
        sampledVerdicts: [],
        drillDownVerdicts: []
      }, 'Recording editorial revision request').then(function (res) {
        if (!res || !res.ok) return;
        C.dropDrafts(key);
        return C.postAction({
          action: 'start-memo-revision',
          runId: state.runId,
          memoId: m.id,
          reviewerId: C.analyst()
        }, 'Revising memo draft');
      });
    }, true);
    add(body, C.field('Editorial instructions', feedback, true), err, add(el('div', 'btn-row'), submit));
    det.appendChild(body);
    return det;
  }

  function isNearDuplicateQuote(quote, noteText) {
    if (!quote || !noteText) return false;
    var norm = function (s) {
      return String(s || '').toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    };
    var qNorm = norm(quote);
    var tNorm = norm(noteText);
    if (!tNorm || qNorm === tNorm || qNorm.indexOf(tNorm) >= 0 || tNorm.indexOf(qNorm) >= 0) return true;
    var stop = { the: 1, and: 1, for: 1, that: 1, with: 1, from: 1, this: 1, were: 1, have: 1, has: 1, are: 1, was: 1 };
    var words = function (s) {
      var map = {};
      s.split(' ').forEach(function (w) { if (w.length >= 3 && !stop[w]) map[w] = true; });
      return map;
    };
    var qW = words(qNorm);
    var tW = words(tNorm);
    var tKeys = Object.keys(tW);
    if (!tKeys.length) return true;
    var shared = 0;
    tKeys.forEach(function (k) { if (qW[k]) shared += 1; });
    return (shared / tKeys.length) >= 0.55;
  }

  function publishBox(m) {
    var box = el('div', 'publish-box');
    var mr = state.view && state.view.memoReview;
    var rev = state.view && state.view.memoRevision;
    if (rev && rev.parentMemoId && rev.parentMemoId !== m.id) rev = null;
    var canReview = !C.access || C.access().canReviewAndPublish;

    var published = Boolean((mr && mr.publishedArtifactRef) || (m.gate && m.gate.status === 'published'));
    if (published) {
      var headPub = el('div', 'pillar-dock-head');
      add(headPub, el('h3', null, canReview ? 'Gate 2 · Published' : 'Published briefing'), el('span', 'mark done', 'Published'));
      add(box, headPub,
        el('p', 'meta', 'Published by ' + ((mr && mr.publishedBy) || C.analyst() || 'CTI team') + ((mr && mr.publishedAt) ? ' · ' + when(mr.publishedAt) : '') + '.'));
      var dlRow = el('div', 'pillar-actions');
      var dl = el('a', 'btn-primary btn-sm', 'Download published package');
      dl.href = '/api/published-memo?run=' + encodeURIComponent(state.runId) + '&memo=' + encodeURIComponent(m.id);
      add(dlRow, dl);
      box.appendChild(dlRow);
      return box;
    }

    if (!canReview) {
      var headRo = el('div', 'pillar-dock-head');
      add(headRo, el('h3', null, 'Read-only view'), el('span', 'mark', 'Unpublished'));
      add(box, headRo, el('p', 'meta', 'Publication and revision controls are available in Analyst view.'));
      return box;
    }

    if (mr && mr.decision && mr.decision.decision === 'revision-requested') {
      var runningRev = Boolean(rev && (rev.workerActive || rev.status === 'starting' || rev.status === 'running'));
      var authorizedRev = Boolean(rev && rev.authorized);
      var headRev = el('div', 'pillar-dock-head');
      add(headRev, el('h3', null, 'Editorial revision'), runningRev ? el('span', 'ai-mark', 'Revising') : el('span', 'mark attention', 'Requested'));
      add(box, headRev, el('p', 'meta', mr.decision.feedback || 'Editorial revision requested.'));
      if (rev && (rev.error || rev.launcherError)) {
        add(box, el('p', 'meta fail', rev.error || rev.launcherError));
      }
      var revBtn = C.actButton(runningRev ? 'Revision running…' : authorizedRev ? 'Resume editorial revision' : 'Run editorial revision',
        'btn-primary btn-sm', function () {
          C.postAction({
            action: authorizedRev ? 'resume-memo-revision' : 'start-memo-revision',
            runId: state.runId,
            memoId: m.id,
            reviewerId: C.analyst()
          }, 'Running editorial revision');
        }, true, runningRev);
      add(box, add(el('div', 'pillar-actions'), revBtn));
      return box;
    }

    if (mr && mr.decision && mr.decision.decision === 'approved' && !mr.publishedArtifactRef) {
      var headApp = el('div', 'pillar-dock-head');
      add(headApp, el('h3', null, 'Gate 2 · Approved'), el('span', 'mark covered', 'Approved'));
      add(box, headApp, el('p', 'meta', 'Approved by ' + mr.decision.reviewerId + '. Create the immutable publication package to finish.'));
      var pkgBtn = C.actButton('Publish memo', 'btn-primary btn-sm', function () {
        C.postAction({ action: 'publish-memo', runId: state.runId, memoId: m.id, publisherId: C.analyst() }, 'Publishing memo');
      }, true);
      pkgBtn.id = 'btn-publish-memo';
      add(box, add(el('div', 'pillar-actions'), pkgBtn));
      return box;
    }

    var canOneClickPublish = Boolean(mr && !mr.error && mr.target && mr.target.memoId === m.id && mr.approvalAvailable);
    if (canOneClickPublish) {
      var headReady = el('div', 'pillar-dock-head');
      add(headReady, el('h3', null, 'Publication'), el('span', 'mark covered', 'Ready'));
      box.appendChild(headReady);

      var revDrawer = editorialRevisionDrawer(m, mr);
      var actionRow = el('div', 'pillar-actions');
      var pubBtn = C.actButton('Publish memo', 'btn-primary btn-sm', function () {
        C.postAction({
          action: 'approve-and-publish',
          runId: state.runId,
          memoId: m.id,
          reviewerId: C.analyst(),
          notes: ''
        }, 'Approving and publishing memo');
      }, true);
      pubBtn.id = 'btn-publish-memo';
      actionRow.appendChild(pubBtn);

      if (revDrawer) {
        var revToggle = el('button', 'btn-ghost btn-sm', 'Request revision');
        revToggle.type = 'button';
        revToggle.setAttribute('aria-expanded', 'false');
        revToggle.setAttribute('aria-controls', 'editorial-revision-drawer');
        revToggle.addEventListener('click', function () {
          revDrawer.open = !revDrawer.open;
          revToggle.setAttribute('aria-expanded', revDrawer.open ? 'true' : 'false');
          if (revDrawer.open) {
            var ta = revDrawer.querySelector('textarea');
            if (ta && ta.focus) ta.focus();
          }
        });
        actionRow.appendChild(revToggle);
      }
      box.appendChild(actionRow);

      if (!C.analyst()) {
        var idRow = el('div', 'pillar-analyst-hint');
        var focusBtn = el('button', 'btn-link', 'Set analyst ID ↑');
        focusBtn.type = 'button';
        focusBtn.addEventListener('click', function () {
          var inp = document.getElementById('analyst-input') || document.querySelector('.shell-input');
          if (inp && inp.focus) { inp.focus(); if (inp.select) inp.select(); }
        });
        add(idRow, el('span', 'meta', 'Required to publish: '), focusBtn);
        box.appendChild(idRow);
      }
      if (revDrawer) box.appendChild(revDrawer);
      return box;
    }

    var headRefresh = el('div', 'pillar-dock-head');
    add(headRefresh, el('h3', null, 'Draft status'), el('span', 'mark attention', 'Needs refresh'));
    var rawErr = (mr && mr.error) ? String(mr.error) : '';
    var reasonText = (mr && mr.approvalBlockers && mr.approvalBlockers.length)
      ? 'Recorded under an earlier draft state (' + mr.approvalBlockers.map(humanise).join(', ') + '). Run the automated pipeline to produce a publication-ready v2 memo.'
      : /checksum|lineage/i.test(rawErr)
      ? 'This draft predates a policy or outlet-table update. Regenerate the memo automatically to prepare 1-click publication.'
      : rawErr ? rawErr
      : 'Run the automated pipeline to verify quotes and prepare 1-click publication.';
    var reasonEl = el('p', 'meta', reasonText);
    if (rawErr && reasonText !== rawErr) reasonEl.title = rawErr;
    add(box, headRefresh, reasonEl);
    var regen = C.actButton('Regenerate memo automatically', 'btn-primary btn-sm', function () {
      C.postAction(pipelinePayload(), 'Running automated pipeline');
    }, true);
    add(box, add(el('div', 'pillar-actions'), regen));
    return box;
  }

  function quoteInspector(m, j, sel, refInfo) {
    var sec = el('div', 'inspector-panel');
    sec.id = 'quote-inspector';
    var countBits = [];
    if (sel) {
      countBits.push(plural(sel.claimIds.length, 'claim'));
      if (sel.contextCards && sel.contextCards.length) countBits.push(plural(sel.contextCards.length, 'context card'));
    }
    var head = el('div', 'inspector-head');
    add(head, el('h3', null, 'Evidence'), el('span', 'meta figures', countBits.join(' · ')));
    sec.appendChild(head);

    if (!sel) {
      add(sec, el('p', 'meta inspector-empty', 'Select any sentence in the memo (or step with J / K) to inspect its supporting sources and verbatim quotes here.'));
      return sec;
    }

    var anchorEl = el('p', 'panel-claim', sel.text);
    anchorEl.title = sel.text;
    sec.appendChild(anchorEl);
    var round = (j.rounds || []).filter(function (r) { return r.index === m.roundIndex; })[0];

    sel.claimIds.forEach(function (id) {
      var claim = m.claims[id];
      if (!claim) return;
      var roundClaim = round ? (round.claims || []).filter(function (c) { return c.claimId === id; })[0] : null;
      var challenges = (claim.challenges && claim.challenges.length ? claim.challenges : (roundClaim && roundClaim.challenges)) || [];

      var marks = el('div', 'panel-marks');
      add(marks,
        claimStatusMark(claim.status),
        el('span', 'meta', [
          claim.confidence ? capital(claim.confidence) + ' confidence' : '',
          claim.singleSource ? 'Single-source' : ''
        ].filter(Boolean).join(' · ')));
      sec.appendChild(marks);

      if (challenges.length) {
        var cavBox = el('div', 'inspector-caveats');
        add(cavBox, el('div', 'inspector-caveats-head', challenges.length === 1 ? 'Analytical caveat' : 'Analytical caveats (' + challenges.length + ')'));
        challenges.forEach(function (ch) {
          add(cavBox, el('p', 'inspector-caveat-item', capital(humanise(ch.check || ch.challengeType || 'caveat')) + ': ' + (ch.rationale || ch.description || '')));
        });
        sec.appendChild(cavBox);
      }

      var srcs = claim.sources || [];
      srcs.forEach(function (src) {
        var num = refInfo.refs[src.noteId];
        var rec = resolveSourceRecord(j, src);
        var titleInfo = splitTestPrefix(rec.title);
        var card = el('div', 'inspector-source');
        if (review.focusSourceNum && review.focusSourceNum === num) card.setAttribute('data-focused', 'true');

        var srcHead = el('div', 'inspector-source-head');
        var idWrap = el('span', 'inspector-source-id');
        if (num) add(idWrap, el('span', 'inspector-src-num figures', String(num)));
        add(idWrap, el('strong', null, rec.publisher || shortPublisher(rec)));
        if (titleInfo.isTest) add(idWrap, el('span', 'test-pill', 'Test'));

        var actionNode = null;
        if (/^https?:\/\//i.test(rec.url || '')) {
          actionNode = sourceAccessLink(j, rec.url, 'Open source');
        } else if (rec.canInspect) {
          actionNode = C.linkButton('Inspect source', function () {
            openMemoSourceInspector(j, src, titleInfo.clean);
          });
        }
        add(srcHead, idWrap, actionNode);
        card.appendChild(srcHead);

        var metaBits = [titleInfo.clean];
        if (rec.publishedAt) metaBits.push(rec.publishedAt.slice(0, 10));
        if (src.credibility) metaBits.push(humanise(src.credibility));
        var metaText = metaBits.filter(Boolean).join(' · ');
        if (metaText) {
          var metaRow = el('div', 'meta inspector-source-meta', metaText);
          metaRow.title = metaText;
          card.appendChild(metaRow);
        }

        if (src.quotes && src.quotes.length) {
          src.quotes.forEach(function (q) {
            if (q.quote) add(card, el('blockquote', 'inspector-quote', '“' + q.quote + '”'));
            if (q.text && !isNearDuplicateQuote(q.quote, q.text)) {
              var obsDet = el('details', 'inspector-obs-note');
              add(obsDet, el('summary', null, 'Observation note'), el('p', 'meta', q.text));
              card.appendChild(obsDet);
            }
          });
        } else {
          add(card, el('div', 'meta', 'Supporting source note recorded without an extracted quote excerpt.'));
        }
        sec.appendChild(card);
      });
    });

    if (sel.contextCards && sel.contextCards.length) {
      var ctxSec = el('div', 'inspector-context');
      add(ctxSec, el('div', 'inspector-subhead', 'Vestas context basis (' + sel.contextCards.length + ')'));
      sel.contextCards.forEach(function (cc) {
        var item = el('div', 'inspector-context-item');
        var cHead = el('div', 'inspector-context-head');
        add(cHead,
          el('strong', null, cc.title || cc.id),
          el('span', 'meta', categoryLabel(cc.category) + ' · ' + domainLabel(cc.domain)));
        add(item, cHead, el('p', 'inspector-context-copy', cc.statement || ''));
        if (Array.isArray(cc.dataPoints) && cc.dataPoints.length) {
          var dpSummary = cc.dataPoints.map(function (dp) { return dp.label; }).filter(Boolean).join(' · ');
          if (dpSummary) item.appendChild(el('p', 'meta inspector-datapoints', dpSummary));
        }
        ctxSec.appendChild(item);
      });
      sec.appendChild(ctxSec);
    }
    return sec;
  }

  function verificationDrawer(m) {
    var checks = (m.verification && m.verification.checks) || [];
    var passed = checks.filter(function (c) { return c.status === 'pass'; }).length;
    var det = el('details', 'pillar-checks');
    var sum = el('summary', 'pillar-checks-summary');
    var left = el('span', 'pillar-checks-label', 'Verification & provenance');
    var right = el('span', 'pillar-checks-count figures' + (checks.length && passed === checks.length ? ' is-ok' : ''),
      checks.length ? (passed + '/' + checks.length + ' checks passed') : 'Details');
    add(sum, left, right);
    det.appendChild(sum);

    var body = el('div', 'pillar-checks-body');
    if (m.sourcing && m.sourcing.text) {
      add(body, el('p', 'panel-head', 'Sourcing summary'), el('p', 'meta', m.sourcing.text));
    }
    if ((m.competing || []).length) {
      add(body, el('p', 'panel-head', 'Competing hypotheses (' + m.competing.length + ')'));
      var cl = el('ul', 'rows-list');
      m.competing.forEach(function (c) {
        add(cl, add(el('li'), el('span', 'meta', c.text)));
      });
      body.appendChild(cl);
    }
    if ((m.limitations || []).length) {
      add(body, el('p', 'panel-head', 'Provenance & limitations'));
      var ll = el('ul', 'rows-list');
      m.limitations.forEach(function (lim) {
        add(ll, add(el('li'), el('span', 'meta', lim)));
      });
      body.appendChild(ll);
    }
    if (checks.length) {
      add(body, el('p', 'panel-head', 'Verification checks'));
      var vl = el('ul', 'rows-list');
      checks.forEach(function (c) {
        var status = c.status || (c.passed ? 'pass' : 'fail');
        var kind = status === 'pass' ? 'covered' : status === 'fail' ? 'failed' : 'unclear';
        add(vl, add(el('li'), add(el('div', 'resolved-row'), el('span', 'mark ' + kind, capital(status)), el('span', null, capital(humanise(c.check || c.checkId || 'check'))))));
      });
      body.appendChild(vl);
    }
    var links = el('div', 'file-links');
    add(links,
      C.artifactLink(m.markdownPath, 'View memo.md', true),
      C.artifactLink(m.relPath, 'Memo record', true),
      C.linkButton('Open Audit trail', function () { C.navigate('audit'); }));
    body.appendChild(links);
    det.appendChild(body);
    return det;
  }

  function syncToolbarSubVisibility(root) {
    var scope = root || document;
    var sub = scope.querySelector('.review-toolbar-sub');
    if (!sub) return;
    var flt = scope.querySelector('#review-source-filter');
    sub.hidden = Boolean(!flt || flt.hidden);
  }

  function syncReviewModeInPlace(newMode, root) {
    var scope = root || document;
    var ctx = review.activeContext;
    if (!ctx) return;
    setActiveReviewMode(newMode);
    var m = ctx.memo;
    var claims = scope.querySelectorAll('.page .claim[data-claim-idx]');
    for (var i = 0; i < claims.length; i++) {
      var node = claims[i];
      var idx = Number(node.getAttribute('data-claim-idx'));
      var anchor = review.order[idx];
      if (!anchor) continue;
      var wasMatch = node.classList.contains('is-source-match');
      var wasDim = node.classList.contains('is-source-dim');
      node.className = claimClassList(anchor, m, newMode);
      if (wasMatch) node.classList.add('is-source-match');
      if (wasDim) node.classList.add('is-source-dim');
    }
    var segBtns = scope.querySelectorAll('.review-toolbar .seg-btn[data-review-mode]');
    for (var b = 0; b < segBtns.length; b++) {
      segBtns[b].setAttribute('aria-pressed', segBtns[b].getAttribute('data-review-mode') === newMode ? 'true' : 'false');
    }
    var leg = scope.querySelector('#review-legend');
    if (leg) leg.hidden = newMode !== 'confidence';
    syncToolbarSubVisibility(scope);
  }

  function syncMemoReviewInPlace(opts) {
    opts = opts || {};
    var scope = opts.root || document;
    var ctx = review.activeContext;
    if (!ctx) return;
    var order = review.order || [];
    var idx = review.cleared ? -1 : review.selectedIndex;
    var sel = (idx >= 0 && idx < order.length) ? order[idx] : null;
    review.selected = sel;
    var filterNum = review.filterSourceNum || 0;

    var activeNode = null;
    var nodes = scope.querySelectorAll('.page .claim[data-claim-idx]');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var nIdx = Number(node.getAttribute('data-claim-idx'));
      var isSel = !review.cleared && idx === nIdx;
      node.setAttribute('aria-pressed', isSel ? 'true' : 'false');
      if (isSel && review.pinned) node.setAttribute('data-pinned', 'true');
      else node.removeAttribute('data-pinned');
      if (isSel) activeNode = node;

      if (filterNum > 0) {
        var rawNums = (node.getAttribute('data-src-nums') || '').split(',');
        var matches = rawNums.indexOf(String(filterNum)) >= 0;
        node.classList.toggle('is-source-match', matches);
        node.classList.toggle('is-source-dim', !matches);
      } else {
        node.classList.remove('is-source-match', 'is-source-dim');
      }
    }

    var posEl = scope.querySelector('#review-claim-pos');
    if (posEl) {
      if (!order.length) posEl.textContent = 'No claims';
      else if (idx >= 0) posEl.textContent = 'Claim ' + (idx + 1) + ' / ' + order.length;
      else posEl.textContent = '0 / ' + order.length + ' claims';
    }
    var prevBtn = scope.querySelector('#btn-prev-claim');
    var nextBtn = scope.querySelector('#btn-next-claim');
    if (prevBtn) prevBtn.disabled = !order.length || idx <= 0;
    if (nextBtn) nextBtn.disabled = !order.length || (idx >= 0 && idx >= order.length - 1);

    var fltEl = scope.querySelector('#review-source-filter');
    if (fltEl) {
      fltEl.replaceChildren();
      if (filterNum > 0 && ctx.refInfo && ctx.refInfo.byNum[filterNum]) {
        var src = ctx.refInfo.byNum[filterNum];
        var rec = resolveSourceRecord(ctx.journey, src);
        var count = (ctx.sourceClaimCounts && ctx.sourceClaimCounts[filterNum]) || 0;
        add(fltEl,
          el('span', 'meta', 'Showing ' + plural(count, 'claim') + ' citing [' + filterNum + '] ' + (rec.publisher || shortPublisher(rec))));
        var clr = el('button', 'btn-link', 'Clear filter');
        clr.type = 'button';
        clr.addEventListener('click', function () {
          review.filterSourceNum = 0;
          syncMemoReviewInPlace({});
        });
        fltEl.appendChild(clr);
        fltEl.hidden = false;
      } else {
        fltEl.hidden = true;
      }
    }
    syncToolbarSubVisibility(scope);

    var endBtns = scope.querySelectorAll('.endnote-filter[data-source-num]');
    for (var eIdx = 0; eIdx < endBtns.length; eIdx++) {
      var eb = endBtns[eIdx];
      var sNum = Number(eb.getAttribute('data-source-num'));
      eb.setAttribute('aria-pressed', filterNum === sNum ? 'true' : 'false');
    }

    if (!opts.skipInspector) {
      var curInsp = scope.querySelector('#quote-inspector');
      if (curInsp && curInsp.parentNode) {
        curInsp.parentNode.replaceChild(quoteInspector(ctx.memo, ctx.journey, sel, ctx.refInfo), curInsp);
      }
    }

    if (activeNode) {
      if (opts.scroll && activeNode.scrollIntoView) {
        activeNode.scrollIntoView({ block: 'nearest' });
      }
      if (opts.focusClaim && activeNode.focus) {
        suppressFocusHover = true;
        try { activeNode.focus({ preventScroll: true }); } catch (_) { activeNode.focus(); }
        suppressFocusHover = false;
      }
    }
  }

  function selectClaimByIndex(idx, sourceNum, opts) {
    opts = opts || {};
    var order = review.order || [];
    if (idx < 0 || idx >= order.length) return;
    var forceSelect = Boolean(opts.forceSelect || sourceNum);
    var same = !forceSelect && review.pinned && review.selectedIndex === idx && (!sourceNum || review.focusSourceNum === sourceNum);
    review.cleared = Boolean(same);
    review.pinned = !same;
    review.selectedIndex = same ? -1 : idx;
    review.selected = same ? null : order[idx];
    review.focusSourceNum = same ? 0 : (sourceNum || 0);
    if (opts.hideHover) hideHoverCard(false);
    syncMemoReviewInPlace({ scroll: Boolean(opts.scroll), focusClaim: Boolean(opts.focusClaim) });
  }

  function stepClaim(dir, opts) {
    var order = review.order || [];
    if (!order.length) return;
    var at = review.cleared ? -1 : review.selectedIndex;
    var next = at < 0 ? (dir > 0 ? 0 : order.length - 1) : Math.max(0, Math.min(order.length - 1, at + dir));
    selectClaimByIndex(next, 0, {
      forceSelect: true,
      scroll: true,
      focusClaim: Boolean(opts && opts.focusClaim),
      hideHover: true
    });
  }

  function jumpNextCaveat() {
    var ctx = review.activeContext;
    var list = (ctx && ctx.caveatIndices) || [];
    if (!list.length) return;
    var at = review.cleared ? -1 : review.selectedIndex;
    var target = list[0];
    for (var i = 0; i < list.length; i++) {
      if (list[i] > at) { target = list[i]; break; }
    }
    selectClaimByIndex(target, 0, { forceSelect: true, scroll: true, hideHover: true });
  }

  function toggleSourceFilter(sourceNum) {
    var next = review.filterSourceNum === sourceNum ? 0 : sourceNum;
    review.filterSourceNum = next;
    if (next > 0 && review.activeContext) {
      var ctx = review.activeContext;
      var curAnchor = review.selectedIndex >= 0 ? review.order[review.selectedIndex] : null;
      var curNums = curAnchor ? sourceRefs(curAnchor, { memo: ctx.memo, refs: ctx.refInfo.refs }) : [];
      if (curNums.indexOf(next) < 0) {
        for (var i = 0; i < review.order.length; i++) {
          var nums = sourceRefs(review.order[i], { memo: ctx.memo, refs: ctx.refInfo.refs });
          if (nums.indexOf(next) >= 0) {
            review.cleared = false;
            review.pinned = true;
            review.selectedIndex = i;
            review.selected = review.order[i];
            review.focusSourceNum = next;
            break;
          }
        }
      }
    }
    syncMemoReviewInPlace({ scroll: next > 0 });
  }

  function reviewWindow(m, j) {
    if (review.runId !== state.runId || review.memoId !== m.id) {
      review.runId = state.runId;
      review.memoId = m.id;
      review.selectedIndex = -1;
      review.selected = null;
      review.pinned = false;
      review.cleared = false;
      review.focusSourceNum = 0;
      review.filterSourceNum = 0;
    }
    var mode = activeReviewMode();
    var frag = document.createDocumentFragment();
    var pipe = state.view && state.view.pipeline;
    var layout = el('div', 'doc-layout');
    var leftCol = el('div', 'doc-col');
    var anchors = memoAnchors(m);
    var md = loadMarkdown(m);
    var refInfo = memoRefs(m);

    var canvas = el('div', 'doc-canvas');
    canvas.id = 'doc';
    var page = el('article', 'page');
    page.setAttribute('aria-labelledby', 'memo-doc-title');
    var hoverCard = el('div', 'claim-hover-card');
    hoverCard.id = 'claim-hover-card';
    hoverCard.setAttribute('role', 'region');
    hoverCard.setAttribute('aria-label', 'Claim source preview');
    hoverCard.hidden = true;
    hoverCard.addEventListener('mouseenter', function () {
      if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = null; }
    });
    hoverCard.addEventListener('mouseleave', function () {
      scheduleHoverHide(120);
    });
    hoverCard.addEventListener('focusin', function () {
      if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = null; }
    });
    hoverCard.addEventListener('focusout', function (e) {
      if (e.relatedTarget && (hoverCard.contains(e.relatedTarget) || e.relatedTarget === review.hoverTrigger)) return;
      scheduleHoverHide(120);
    });

    var used = {};
    review.order = [];
    review.sections = [];
    review.hoverTrigger = null;

    var caveatIndices = [];
    var singleCount = 0;
    var gapCount = 0;
    var sourceClaimCounts = {};

    if (md.state === 'ready') {
      var renderCtx = {
        memo: m,
        journey: j,
        anchors: anchors,
        used: used,
        mode: mode,
        order: review.order,
        sections: review.sections,
        refs: refInfo.refs,
        byNum: refInfo.byNum,
        sourceCount: refInfo.list.length,
        subtitle: memoSubtitle(m, j),
        judgements: true,
        select: function (idx, sourceNum) {
          selectClaimByIndex(idx, sourceNum, { forceSelect: Boolean(sourceNum) });
        },
        hover: function (anchor, idx, targetEl) {
          if (suppressFocusHover) return;
          if (hoverHideTimer) { clearTimeout(hoverHideTimer); hoverHideTimer = null; }
          if (review.hoverTrigger && review.hoverTrigger !== targetEl) {
            review.hoverTrigger.removeAttribute('aria-controls');
          }
          review.hoverTrigger = targetEl;
          targetEl.setAttribute('aria-controls', 'claim-hover-card');
          populateHoverCard(hoverCard, anchor, idx, renderCtx);
          hoverCard.hidden = false;
          var pageRect = page.getBoundingClientRect();
          var spanRect = targetEl.getBoundingClientRect();
          if (pageRect.width > 0 && spanRect.height > 0) {
            var cardHeight = hoverCard.offsetHeight || 168;
            var viewH = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 900;
            var spaceBelow = viewH - spanRect.bottom - 16;
            var belowTop = (spanRect.bottom - pageRect.top) + 8;
            var aboveTop = (spanRect.top - pageRect.top) - cardHeight - 8;
            var top = (spaceBelow < cardHeight && aboveTop >= 12) ? aboveTop : belowTop;
            var maxLeft = Math.max(24, pageRect.width - 384);
            var left = Math.max(24, Math.min(spanRect.left - pageRect.left, maxLeft));
            hoverCard.style.top = Math.round(top) + 'px';
            hoverCard.style.left = Math.round(left) + 'px';
          }
        },
        unhover: function () {
          scheduleHoverHide(160);
        }
      };

      var rendered = renderMarkdown(md.text, renderCtx);

      review.order.forEach(function (anchor, idx) {
        if (anchorHasCaveat(anchor, m)) caveatIndices.push(idx);
        if (anchorIsSingleOrLow(anchor, m)) singleCount += 1;
        if (anchorShade(anchor, m) === 'shade-gap') gapCount += 1;
        sourceRefs(anchor, renderCtx).forEach(function (n) {
          sourceClaimCounts[n] = (sourceClaimCounts[n] || 0) + 1;
        });
      });

      if (review.cleared) {
        review.selectedIndex = -1;
        review.selected = null;
      } else if (review.selectedIndex >= 0 && review.selectedIndex < review.order.length) {
        review.selected = review.order[review.selectedIndex];
      } else if (review.selected) {
        var foundIdx = -1;
        for (var oi = 0; oi < review.order.length; oi++) {
          if (review.order[oi].text === review.selected.text) { foundIdx = oi; break; }
        }
        review.selectedIndex = foundIdx >= 0 ? foundIdx : (review.order.length ? 0 : -1);
        review.selected = review.selectedIndex >= 0 ? review.order[review.selectedIndex] : null;
      } else if (review.order.length) {
        review.selectedIndex = 0;
        review.selected = review.order[0];
      }

      if (refInfo.list.length) {
        var notes = el('section', 'memo-sources');
        notes.id = 'memo-sec-sources';
        notes.setAttribute('aria-labelledby', 'h-memo-sec-sources');
        var notesH = el('h4', null, 'Sources');
        notesH.id = 'h-memo-sec-sources';
        var ol = el('ol', 'endnotes');
        refInfo.list.forEach(function (s, i) {
          var num = i + 1;
          var rec = resolveSourceRecord(j, s);
          var titleInfo = splitTestPrefix(rec.title);
          var li = el('li', 'endnote-item');
          li.id = 'src-' + num;

          var main = el('span', 'endnote-main');
          if (titleInfo.isTest) add(main, el('span', 'test-pill', 'Test'));
          var titleNode = null;
          if (/^https?:\/\//i.test(rec.url || '')) {
            titleNode = sourceAccessLink(j, rec.url, titleInfo.clean);
          } else if (rec.canInspect) {
            titleNode = C.linkButton(titleInfo.clean, function () {
              openMemoSourceInspector(j, s, titleInfo.clean);
            });
          } else {
            titleNode = el('span', null, titleInfo.clean);
          }
          main.appendChild(titleNode);

          var pubNorm = String(rec.publisher || '').replace(/^www\./i, '').toLowerCase();
          var titleNorm = String(titleInfo.clean || '').replace(/^www\./i, '').toLowerCase();
          var pubLabel = (pubNorm && pubNorm !== titleNorm) ? rec.publisher : '';
          var dateLabel = rec.publishedAt ? rec.publishedAt.slice(0, 10) : '';
          if (pubLabel || dateLabel) {
            var metaSpan = el('span', 'meta endnote-meta');
            var pieces = [pubLabel, dateLabel].filter(Boolean).join(' · ');
            metaSpan.textContent = ' — ' + pieces;
            main.appendChild(metaSpan);
          }

          var actions = el('span', 'endnote-actions');
          if (!/^https?:\/\//i.test(rec.url || '') && rec.canInspect) {
            var inspBtn = el('button', 'btn-link endnote-inspect', 'Inspect source');
            inspBtn.type = 'button';
            inspBtn.addEventListener('click', function () {
              openMemoSourceInspector(j, s, titleInfo.clean);
            });
            actions.appendChild(inspBtn);
          }
          var claimCount = sourceClaimCounts[num] || 0;
          if (claimCount > 0) {
            var fltBtn = el('button', 'endnote-filter', 'Highlight ' + plural(claimCount, 'claim'));
            fltBtn.type = 'button';
            fltBtn.setAttribute('data-source-num', String(num));
            fltBtn.setAttribute('aria-pressed', review.filterSourceNum === num ? 'true' : 'false');
            fltBtn.addEventListener('click', function () { toggleSourceFilter(num); });
            actions.appendChild(fltBtn);
          }
          add(li, main, actions.childNodes.length ? actions : null);
          ol.appendChild(li);
        });
        add(notes, notesH, ol);
        rendered.appendChild(notes);
        review.sections.push({ id: notes.id, title: 'Sources' });
      }
      page.appendChild(rendered);
      page.appendChild(hoverCard);
    } else if (md.state === 'loading') {
      review.selectedIndex = -1;
      review.selected = null;
      add(page, add(el('div', 'doc-empty'), el('p', null, 'Loading memo text…')));
    } else {
      review.selectedIndex = -1;
      review.selected = null;
      add(page, add(el('div', 'doc-empty'), el('p', null, 'Memo Markdown could not be loaded. Open the memo record from Verification & provenance.')));
    }

    review.activeContext = {
      memo: m,
      journey: j,
      refInfo: refInfo,
      caveatIndices: caveatIndices,
      sourceClaimCounts: sourceClaimCounts
    };

    var toolbar = el('div', 'review-toolbar');
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'Memo review controls');

    var rowMain = el('div', 'review-toolbar-main');
    var navGroup = el('div', 'review-nav-group');
    var posEl = el('span', 'meta figures review-claim-pos');
    posEl.id = 'review-claim-pos';

    var prevBtn = el('button', 'btn-ghost btn-sm', 'Prev');
    prevBtn.id = 'btn-prev-claim';
    prevBtn.type = 'button';
    prevBtn.title = 'Previous claim (K)';
    prevBtn.addEventListener('click', function () { stepClaim(-1); });

    var nextBtn = el('button', 'btn-ghost btn-sm', 'Next');
    nextBtn.id = 'btn-next-claim';
    nextBtn.type = 'button';
    nextBtn.title = 'Next claim (J)';
    nextBtn.addEventListener('click', function () { stepClaim(1); });

    add(navGroup, posEl, prevBtn, nextBtn);

    if (caveatIndices.length) {
      var cavBtn = el('button', 'btn-ghost btn-sm review-caveat-btn', 'Next caveat (' + caveatIndices.length + ')');
      cavBtn.id = 'btn-next-caveat';
      cavBtn.type = 'button';
      cavBtn.addEventListener('click', jumpNextCaveat);
      navGroup.appendChild(cavBtn);
    }

    if (review.sections.length > 1) {
      var secSel = el('select', 'review-section-jump');
      secSel.id = 'review-section-jump';
      secSel.setAttribute('aria-label', 'Jump to section');
      add(secSel, el('option', null, 'Jump to section…'));
      secSel.firstChild.value = '';
      review.sections.forEach(function (sec) {
        var opt = el('option', null, sec.title);
        opt.value = sec.id;
        secSel.appendChild(opt);
      });
      secSel.addEventListener('change', function () {
        var targetId = secSel.value;
        if (!targetId) return;
        var target = document.getElementById(targetId);
        if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        secSel.selectedIndex = 0;
      });
      navGroup.appendChild(secSel);
    }

    var legend = el('div', 'review-legend');
    legend.id = 'review-legend';
    legend.hidden = mode !== 'confidence';

    var cavItem = el('span', 'review-legend-item');
    var cavSw = el('span', 'ev-swatch ev-swatch-caveat');
    cavSw.setAttribute('aria-hidden', 'true');
    add(cavItem, cavSw, document.createTextNode('Caveat (' + caveatIndices.length + ')'));

    var singleItem = el('span', 'review-legend-item');
    var singleSw = el('span', 'ev-swatch ev-swatch-single');
    singleSw.setAttribute('aria-hidden', 'true');
    add(singleItem, singleSw, document.createTextNode('Single / low (' + singleCount + ')'));
    add(legend, cavItem, singleItem);

    if (gapCount > 0) {
      var gapItem = el('span', 'review-legend-item');
      var gapSw = el('span', 'ev-swatch ev-swatch-gap');
      gapSw.setAttribute('aria-hidden', 'true');
      add(gapItem, gapSw, document.createTextNode('Gap (' + gapCount + ')'));
      legend.appendChild(gapItem);
    }

    var actionsGroup = el('div', 'review-actions-group');
    if (pipe && (pipe.workerActive || pipe.status === 'running')) {
      add(actionsGroup, el('span', 'ai-mark', 'Pipeline updating…'));
    }
    var modes = el('div', 'modes');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', 'Reading mode');
    var seg = el('div', 'segmented');
    [['text', 'Read'], ['confidence', 'Evidence overlay']].forEach(function (def) {
      var b = el('button', 'seg-btn', def[1]);
      b.type = 'button';
      b.setAttribute('data-review-mode', def[0]);
      b.setAttribute('aria-pressed', mode === def[0] ? 'true' : 'false');
      b.addEventListener('click', function () { syncReviewModeInPlace(def[0]); });
      seg.appendChild(b);
    });
    add(modes, seg);
    add(actionsGroup, legend, modes, copyMarkdownButton(m, 'btn-secondary btn-sm'));
    add(rowMain, navGroup, actionsGroup);
    toolbar.appendChild(rowMain);

    var rowSub = el('div', 'review-toolbar-sub');
    rowSub.hidden = true;
    var filterRow = el('div', 'review-source-filter');
    filterRow.id = 'review-source-filter';
    filterRow.hidden = true;
    rowSub.appendChild(filterRow);
    toolbar.appendChild(rowSub);

    canvas.appendChild(page);
    leftCol.appendChild(canvas);

    var side = el('aside', 'side review-pillar');
    side.setAttribute('aria-label', 'Evidence inspector and publication controls');
    var pillarBody = el('div', 'pillar-body');
    pillarBody.appendChild(quoteInspector(m, j, review.selected, refInfo));
    var pillarDock = el('div', 'pillar-dock');
    if (m.limitedEvidence) {
      var limBanner = el('div', 'memo-banner');
      limBanner.setAttribute('role', 'note');
      var srcCount = refInfo.list.length;
      var limDetail = srcCount
        ? ('Based on ' + plural(srcCount, 'assured source') + '; inspect flagged and single-source claims before publishing.')
        : 'Based on a narrow source set; inspect flagged and single-source claims before publishing.';
      add(limBanner, el('strong', null, 'Limited evidence base'), el('span', null, limDetail));
      pillarDock.appendChild(limBanner);
    }
    add(pillarDock, verificationDrawer(m), publishBox(m));
    add(side, pillarBody, pillarDock);
    add(layout, leftCol, side);
    add(frag, toolbar, layout);

    syncMemoReviewInPlace({ root: frag, skipInspector: true });
    return frag;
  }

  C.reviewKey = function (e) {
    var order = review.order || [];
    if (e.key === 'Escape') {
      var hc = document.getElementById('claim-hover-card');
      if (hc && !hc.hidden) {
        e.preventDefault();
        hideHoverCard(true);
        return;
      }
      if (review.filterSourceNum) {
        e.preventDefault();
        review.filterSourceNum = 0;
        syncMemoReviewInPlace({});
        return;
      }
      if (review.selected || !review.cleared) {
        e.preventDefault();
        review.selectedIndex = -1;
        review.selected = null;
        review.pinned = false;
        review.cleared = true;
        review.focusSourceNum = 0;
        syncMemoReviewInPlace({});
      }
      return;
    }
    var stepDir = e.key === 'j' || e.key === 'J' ? 1 : e.key === 'k' || e.key === 'K' ? -1 : 0;
    if (!stepDir || !order.length) return;
    e.preventDefault();
    stepClaim(stepDir, { focusClaim: true });
  };

  var EVENT_LABELS = {
    'scope.approved': 'Research plan approved',
    'discovery.completed': 'Seerist collection finished',
    'evidence.admission.approved': 'Source admitted as evidence',
    'evidence.admission.rejected': 'Source excluded',
    'synthesis.build.recorded': 'Synthesis built',
    'org.relevance.recorded': 'Vestas implications assessed',
    'memo.recorded': 'Memo written'
  };
  function eventLabel(type) {
    return EVENT_LABELS[type] || capital(String(type || '').replace(/\./g, ' ').replace(/[_-]+/g, ' ').trim());
  }

  C.panes.memo = function () {
    var j = C.journey();
    var host = $('pane-memo');
    if (!j) return;
    var canViewUnpublished = !C.access || C.access().canViewUnpublished;
    var mr = state.view && state.view.memoReview;
    var isPublished = Boolean(
      (mr && mr.publishedArtifactRef) ||
      (j.memo && j.memo.gate && j.memo.gate.status === 'published')
    );
    if (!canViewUnpublished && (!j.memo || !isPublished)) {
      var notice = el('div', 'empty-state');
      var backBtn = el('button', 'btn-secondary', 'Back to briefings');
      backBtn.type = 'button';
      backBtn.addEventListener('click', function () { C.navigate('home'); });
      add(notice,
        el('h3', null, 'Briefing not published for stakeholder access'),
        el('p', null, 'This analysis is still in progress or awaiting editorial approval. Published briefings are available on the Briefings overview.'),
        add(el('div', 'btn-row'), backBtn));
      return C.replace(host, notice);
    }
    if (!j.memo) return C.replace(host, pipelineWindow(j));
    C.replace(host, reviewWindow(j.memo, j));
  };

  /* ================= Audit ================= */
  var STEP_NAMES = {
    'human intent gate': 'Intent',
    'bounded seerist collection': 'Seerist collection',
    'classify provider item': 'Source classification',
    'resolve + canonicalize source': 'Duplicate sources merged',
    'ai question-relevance': 'Question relevance',
    'policy admission': 'Evidence admission',
    'build': 'Synthesis',
    'challenge': 'Challenge',
    'adjudicate': 'Adjudication',
    'org relevance': 'Vestas implications',
    'key judgements': 'Key judgements',
    'memo': 'Memo',
    'verification': 'Verification',
    'publication': 'Publication'
  };
  var STEP_STATUS = {
    reviewed: ['done', 'Approved'],
    committed: ['covered', 'Recorded'],
    'in-progress': ['running', 'Running'],
    pending: ['', 'Waiting'],
    provisional: ['attention', 'Provisional'],
    failed: ['failed', 'Failed'],
    synthetic: ['attention', 'Synthetic']
  };
  var EVENT_KIND_LABEL = { human: 'Decision by a person', exception: 'Exception', model: 'Model step', machine: 'System step' };
  var EVENT_FILTERS = [['all', 'All'], ['human', 'People'], ['exception', 'Exceptions'], ['model', 'Model'], ['machine', 'System']];
  var auditFilter = 'all';
  var auditOpen = null;
  var auditStepOpen = null;

  function stepName(stage) { return STEP_NAMES[String(stage.name || '').toLowerCase()] || capital(humanise(stage.name)); }
  function stepStatus(status) { return STEP_STATUS[status] || STEP_STATUS.pending; }
  function statusDot(status, withText) {
    var s = stepStatus(status);
    var m = el('span', 'mark' + (s[0] ? ' ' + s[0] : ''), withText ? s[1] : '');
    if (!withText) { m.setAttribute('role', 'img'); m.setAttribute('aria-label', s[1]); m.title = s[1]; }
    return m;
  }
  function auditEvents(v) {
    var list = (v.events || []).map(function (e) {
      var kind = e.actor === 'human' ? 'human' : (e.actor === 'ai' || e.actor === 'model') ? 'model' : 'machine';
      var who = kind === 'human' ? (e.actorId || 'A person') : kind === 'model' ? 'Model' : 'System';
      return { at: e.at || '', kind: kind, who: who, text: eventLabel(e.type), stage: e.stage, status: e.status, attempt: e.attempt, file: e.source };
    });
    (v.exceptions || []).forEach(function (x) {
      list.push({ at: x.raisedAt || '', kind: 'exception', who: '', text: 'Exception: ' + humanise(x.kind), status: x.status, file: x.relPath });
    });
    list.sort(function (a, b) {
      if (a.at === b.at) return 0;
      if (!a.at) return 1;
      if (!b.at) return -1;
      return a.at < b.at ? 1 : -1;
    });
    return list;
  }
  function dayOf(at) {
    var d = at ? new Date(at) : null;
    if (!d || isNaN(d.getTime())) return 'Date not recorded';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function timeOf(at) {
    var d = at ? new Date(at) : null;
    if (!d || isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  function renderTimeline(box, all) {
    var counts = {};
    EVENT_FILTERS.forEach(function (f) { counts[f[0]] = f[0] === 'all' ? all.length : all.filter(function (e) { return e.kind === f[0]; }).length; });
    var frag = document.createDocumentFragment();
    var filters = el('div', 'filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Show events');
    EVENT_FILTERS.forEach(function (f) {
      var b = el('button', 'chip-btn', f[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(auditFilter === f[0]));
      add(b, el('span', 'n', String(counts[f[0]])));
      b.addEventListener('click', function () { auditFilter = f[0]; auditOpen = null; renderTimeline(box, all); });
      filters.appendChild(b);
    });
    frag.appendChild(filters);
    var list = all.filter(function (e) { return auditFilter === 'all' || e.kind === auditFilter; });
    if (!all.length) add(frag, add(el('div', 'empty-state'), el('h3', null, 'No events recorded yet')));
    else if (!list.length) {
      var empty = el('div', 'empty-state');
      add(empty, el('h3', null, 'No events of this kind'), add(el('p'), C.linkButton('Show all events', function () { auditFilter = 'all'; auditOpen = null; renderTimeline(box, all); })));
      frag.appendChild(empty);
    }
    var groups = [];
    list.forEach(function (e, i) {
      e.id = i;
      var day = dayOf(e.at);
      var g = groups[groups.length - 1];
      if (!g || g.day !== day) { g = { day: day, items: [] }; groups.push(g); }
      g.items.push(e);
    });
    groups.forEach(function (g) {
      add(frag, add(el('h3', 'day-head', g.day), el('span', 'meta', plural(g.items.length, 'event'))));
      var ol = el('ol', 'events');
      g.items.forEach(function (e) {
        var li = el('li', 'event ' + e.kind);
        var detailId = 'audit-ev-' + e.id;
        var row = el('button', 'event-row');
        row.type = 'button';
        row.setAttribute('aria-expanded', String(auditOpen === e.id));
        row.setAttribute('aria-controls', detailId);
        var dot = el('span', 'ev-kind ' + e.kind);
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', EVENT_KIND_LABEL[e.kind]);
        dot.title = EVENT_KIND_LABEL[e.kind];
        add(row, el('span', 'ev-time', timeOf(e.at)), dot, el('span', 'ev-text', e.text), el('span', 'ev-who', e.who));
        if (e.kind === 'exception' && e.status) add(row, el('span', 'ev-reason', 'Status: ' + capital(e.status)));
        row.addEventListener('click', function () { auditOpen = auditOpen === e.id ? null : e.id; renderTimeline(box, all); });
        var detail = el('div', 'ev-detail');
        detail.id = detailId;
        var facts = el('dl', 'facts');
        function fact(k, val) { add(facts, el('dt', null, k)); var dd = el('dd'); add(dd, val); facts.appendChild(dd); }
        if (e.kind !== 'exception') fact('Step', e.stage ? capital(humanise(e.stage)) : 'Not recorded');
        if (e.who) fact('Done by', e.who);
        if (e.status) fact('Status', capital(humanise(e.status)));
        if (e.attempt) fact('Attempt', String(e.attempt));
        if (e.file) fact('Record', C.artifactLink(e.file));
        add(detail, add(el('div'), add(el('div', 'ev-detail-body'), facts)));
        add(li, row, detail);
        ol.appendChild(li);
      });
      frag.appendChild(ol);
    });
    C.replace(box, frag);
  }
  function stepRows(tbody, stages, title, colspan) {
    add(tbody, add(el('tr', 'stage-row'), (function () { var th = el('th', null, title); th.setAttribute('scope', 'rowgroup'); th.colSpan = colspan; return th; })()));
    stages.forEach(function (stage) {
      var key = title + '/' + stage.name;
      var records = stage.artifacts || [];
      var open = auditStepOpen === key && records.length > 0;
      var tr = el('tr', 'step');
      var btn = el('button', 'step-btn', stepName(stage));
      btn.type = 'button';
      btn.setAttribute('aria-expanded', String(open));
      btn.disabled = !records.length;
      var td = el('td');
      td.appendChild(btn);
      var st = el('td', 'st');
      st.appendChild(statusDot(stage.status, true));
      add(tr, td, st, el('td', 'n', String(records.length)));
      tbody.appendChild(tr);
      var extra = el('tr', 'step-records');
      extra.hidden = !open;
      var cell = el('td');
      cell.colSpan = colspan;
      records.forEach(function (a) { add(cell, add(el('div'), C.artifactLink(a.relPath))); });
      if (stage.attempts > 0) add(cell, el('div', 'meta figures', 'Attempts: ' + stage.attempts));
      var failures = Object.keys(stage.failures || {});
      if (failures.length) add(cell, el('div', 'meta fail', 'Failures: ' + failures.map(function (k) { return k + ' ×' + stage.failures[k]; }).join(', ')));
      extra.appendChild(cell);
      tbody.appendChild(extra);
      btn.addEventListener('click', function () {
        auditStepOpen = auditStepOpen === key ? null : key;
        C.panes.audit();
      });
    });
  }
  C.panes.audit = function () {
    var v = state.view;
    var host = $('pane-audit');
    if (!v) return;
    var frag = document.createDocumentFragment();
    var layout = el('div', 'audit-layout');

    var main = el('section', 'audit-main');
    var timeline = el('div');
    add(main, C.sectionHead('What happened', 'h2', el('span', 'meta', 'Newest first. Select an event to see the record behind it.')), timeline);
    renderTimeline(timeline, auditEvents(v));
    add(main, el('p', 'meta', v.counts.files + ' records on disk' + (v.truncated ? ' · scan truncated' : '')));

    var aside = el('aside', 'audit-aside');
    aside.setAttribute('aria-label', 'Step status, sources and automatic steps');

    var steps = el('div');
    add(steps, C.sectionHead('Where each step stands', 'h3'));
    var table = el('table', 'steps');
    var head = el('tr');
    [['Step', ''], ['Status', ''], ['Records', 'n']].forEach(function (h) { var th = el('th', h[1] || null, h[0]); th.setAttribute('scope', 'col'); head.appendChild(th); });
    add(table, add(el('thead'), head));
    var tbody = el('tbody');
    stepRows(tbody, v.panel1.stages, 'Intent and evidence', 3);
    stepRows(tbody, v.synthesis, 'Findings and writing', 3);
    table.appendChild(tbody);
    var anyFailed = v.panel1.stages.concat(v.synthesis).some(function (s) { return s.status === 'failed'; });
    var legend = el('ul', 'legend');
    legend.setAttribute('aria-label', 'Status key');
    [['done', 'Approved', ' by a person'], ['covered', 'Recorded', ' by the system'], ['running', 'Running', ' not finished'], ['', 'Waiting', ' not started'], ['attention', 'Provisional', ' needs a decision']]
      .concat(anyFailed ? [['failed', 'Failed', ' a step failed']] : []).forEach(function (l) {
        add(legend, add(el('li'), el('span', 'mark' + (l[0] ? ' ' + l[0] : ''), l[1]), l[2]));
      });
    add(steps, table, legend);

    var sources = el('div');
    add(sources, C.sectionHead('Sources', 'h3', el('span', 'meta', plural(v.sources.length, 'source'))));
    if (!v.sources.length) add(sources, el('p', 'meta', 'No sources reviewed yet.'));
    else {
      var note = (C.journey() && C.journey().notes) || {};
      var grid = el('table', 'src-grid');
      var gh = el('tr');
      var first = el('th', null, 'Source');
      first.setAttribute('scope', 'col');
      gh.appendChild(first);
      var cols = v.sources[0].stages.map(function (s) { return s.name; });
      cols.forEach(function (name) { var th = el('th', 'c', capital(humanise(name))); th.setAttribute('scope', 'col'); gh.appendChild(th); });
      add(grid, add(el('thead'), gh));
      var gb = el('tbody');
      v.sources.forEach(function (s) {
        var title = Object.keys(note).map(function (k) { return note[k]; }).filter(function (n) { return n.snapshotId === s.snapshotId; })[0];
        var tr = el('tr');
        add(tr, el('td', 'src-name', title ? title.title : s.snapshotId));
        cols.forEach(function (name) {
          var stage = s.stages.filter(function (x) { return x.name === name; })[0];
          add(tr, add(el('td', 'c'), stage ? statusDot(stage.status, false) : ''));
        });
        gb.appendChild(tr);
      });
      grid.appendChild(gb);
      add(sources, grid, add(el('p'), C.linkButton('Open Memo', function () { C.navigate('review'); })));
    }

    var auto = el('div', 'next-auto');
    add(auto, C.sectionHead('Automated pipeline', 'h3'),
      el('p', null, 'Runs or resumes the automated evidence-to-memo pipeline under the approved research plan.'),
      C.actButton('Run automated pipeline', 'btn-secondary', function () {
        C.postAction(pipelinePayload())
          .then(function (res) { if (res && res.ok) C.navigate('review'); });
      }, true));

    add(aside, steps, sources, auto);
    add(layout, main, aside);
    frag.appendChild(layout);
    C.replace(host, frag);
  };

  /* ================= Settings ================= */
  var settingsState = {
    data: null,
    contextPack: null,
    ctxFilter: { category: 'all', domain: 'all', search: '' },
    ctxSelectedId: '',
    ctxEditingId: '',
    ctxDraft: null,
    ctxDpEdit: null,
    ctxDpError: '',
    ctxSaving: false,
    ctxError: '',
    ctxNote: '',
    loading: false,
    error: '',
    openKey: '',
    formError: '',
    draft: '',
    reveal: false,
    checks: {},
    checking: {},
    saving: false,
    savingConfig: {},
    note: ''
  };
  var ANALYST_KEY = 'cti_reviewer_id';
  var CTX_CATEGORIES = [
    ['all', 'All'],
    ['footprint', 'Footprint'],
    ['operations', 'Operations'],
    ['market', 'Market'],
    ['technology', 'Technology'],
    ['supply-chain', 'Supply chain']
  ];
  var CTX_DOMAINS = [
    ['all', 'All'],
    ['both', 'CTI & Physical'],
    ['cti', 'CTI'],
    ['physical-security', 'Physical']
  ];

  function settingsRequest(path, body) {
    var opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong. Try again.');
        return data;
      });
    });
  }
  function loadSettings() {
    settingsState.loading = true;
    settingsState.error = '';
    renderSettings();
    var pSettings = settingsRequest('/api/settings').then(function (data) {
      settingsState.data = data;
    });
    var pContext = settingsRequest('/api/context-pack').then(function (cp) {
      settingsState.contextPack = cp;
    }).catch(function () {
      /* optional in isolated tests without /api/context-pack */
    });
    return Promise.all([pSettings, pContext]).catch(function (err) {
      settingsState.error = err.message || 'Could not load settings.';
    }).then(function () {
      settingsState.loading = false;
      renderSettings();
    });
  }
  function clockTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function closeKeyForm() {
    settingsState.openKey = '';
    settingsState.formError = '';
    settingsState.draft = '';
    settingsState.reveal = false;
  }
  function saveKey(key) {
    settingsState.saving = true;
    settingsState.formError = '';
    renderSettings();
    settingsRequest('/api/settings/key', { name: key.name, value: settingsState.draft }).then(function () {
      closeKeyForm();
      settingsState.checks[key.name] = null;
      settingsState.note = key.label + ' key saved. New collection steps use it straight away.';
      settingsState.saving = false;
      return loadSettings();
    }).catch(function (err) {
      settingsState.saving = false;
      settingsState.formError = err.message;
      renderSettings();
    });
  }
  function removeKey(key) {
    if (!window.confirm('Remove the ' + key.label + ' key from this computer? Collection stops working until you add a key again. Analyses already collected stay as they are.')) return;
    settingsRequest('/api/settings/key/remove', { name: key.name }).then(function () {
      settingsState.checks[key.name] = null;
      settingsState.note = key.label + ' key removed.';
      return loadSettings();
    }).catch(function (err) {
      settingsState.note = err.message;
      renderSettings();
    });
  }
  function checkKey(key) {
    settingsState.checking[key.name] = true;
    renderSettings();
    settingsRequest('/api/settings/check', { name: key.name }).then(function (data) {
      settingsState.checks[key.name] = data.result;
    }).catch(function (err) {
      settingsState.checks[key.name] = { ok: false, message: err.message, checkedAt: new Date().toISOString() };
    }).then(function () {
      settingsState.checking[key.name] = false;
      renderSettings();
    });
  }
  function saveConfig(item, input) {
    settingsState.savingConfig[item.name] = true;
    renderSettings();
    settingsRequest('/api/settings/config', { name: item.name, value: input.value }).then(function (result) {
      settingsState.note = item.label + (input.value.trim() ? ' saved.' : ' cleared.') +
        (result.persisted ? ' Stored in this Windows user account.' : ' Available to this dashboard session only.');
      if (result.ssoEnabled && item.name.indexOf('ENTRA_') === 0) {
        window.location.assign('/');
        return;
      }
      return loadSettings();
    }).catch(function (err) {
      settingsState.note = err.message;
      renderSettings();
    }).then(function () {
      settingsState.savingConfig[item.name] = false;
      renderSettings();
    });
  }
  function keyForm(key) {
    var form = el('form', 'key-form');
    form.noValidate = true;
    var inputId = 'set-key-' + key.name;
    var label = el('label', null, 'New key for ' + key.label);
    label.setAttribute('for', inputId);
    var input = el('input');
    input.id = inputId;
    input.type = settingsState.reveal ? 'text' : 'password';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = settingsState.draft;
    input.addEventListener('input', function () { settingsState.draft = input.value; });
    var show = el('button', 'btn-link', settingsState.reveal ? 'Hide' : 'Show');
    show.type = 'button';
    show.setAttribute('aria-pressed', String(settingsState.reveal));
    show.addEventListener('click', function () {
      settingsState.reveal = !settingsState.reveal;
      input.type = settingsState.reveal ? 'text' : 'password';
      show.textContent = settingsState.reveal ? 'Hide' : 'Show';
      show.setAttribute('aria-pressed', String(settingsState.reveal));
    });
    var line = el('div', 'key-input');
    add(line, input, show);
    var save = el('button', 'btn-primary', settingsState.saving ? 'Saving…' : 'Save key');
    save.type = 'submit';
    save.disabled = settingsState.saving;
    var btns = el('div', 'btn-row');
    add(btns, save, C.linkButton('Cancel', function () { closeKeyForm(); renderSettings(); }));
    add(form, label, line);
    if (settingsState.formError) {
      var err = el('div', 'reason-error', settingsState.formError);
      err.setAttribute('role', 'alert');
      form.appendChild(err);
    }
    form.appendChild(btns);
    form.addEventListener('submit', function (e) { e.preventDefault(); saveKey(key); });
    if (settingsState.focusNext) {
      settingsState.focusNext = false;
      window.setTimeout(function () { input.focus(); }, 0);
    }
    return form;
  }
  function keyRow(key) {
    var row = el('div', 'key-row');
    var name = el('div', 'key-name');
    add(name, el('strong', null, key.label), el('span', 'meta mono', key.name));
    var status = el('div', 'key-status');
    add(status, key.set ? el('span', 'mark covered', 'Set · ends in ' + key.last4) : el('span', 'mark attention', 'Not set'));
    var check = settingsState.checks[key.name];
    if (check) {
      var stamp = clockTime(check.checkedAt);
      add(status, el('span', 'mark ' + (check.ok ? 'done' : 'failed'), check.message + (stamp ? ' · checked ' + stamp : '')));
    }
    var actions = el('div', 'key-actions');
    var checking = Boolean(settingsState.checking[key.name]);
    var test = el('button', 'btn-secondary', checking ? 'Checking…' : 'Check connection');
    test.type = 'button';
    test.disabled = !key.set || checking;
    test.addEventListener('click', function () { checkKey(key); });
    add(actions, test, C.linkButton(key.set ? 'Replace key' : 'Add key', function () {
      var same = settingsState.openKey === key.name;
      closeKeyForm();
      settingsState.openKey = same ? '' : key.name;
      settingsState.focusNext = !same;
      renderSettings();
    }));
    if (key.set) actions.appendChild(C.linkButton('Remove', function () { removeKey(key); }));
    add(row, name, status, actions);
    if (settingsState.openKey === key.name) row.appendChild(keyForm(key));
    return row;
  }
  function analystSection() {
    var sec = el('section', 'settings-section');
    sec.setAttribute('aria-labelledby', 'h-set-analyst');
    var head = C.sectionHead('Analyst', 'h2');
    head.firstChild.id = 'h-set-analyst';
    var field = el('div', 'field');
    var label = el('label', null, 'Your analyst ID');
    label.setAttribute('for', 'set-analyst');
    var input = el('input');
    input.id = 'set-analyst';
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    try { input.value = localStorage.getItem(ANALYST_KEY) || ''; } catch (e) { /* storage unavailable */ }
    var saved = el('span', 'meta', '');
    saved.setAttribute('role', 'status');
    var save = el('button', 'btn-secondary', 'Save');
    save.type = 'button';
    save.addEventListener('click', function () {
      var value = input.value.trim();
      try { localStorage.setItem(ANALYST_KEY, value); } catch (e) { /* storage unavailable */ }
      var top = document.getElementById('analyst-id');
      top.value = value;
      top.dispatchEvent(new Event('input', { bubbles: true }));
      saved.textContent = value ? 'Saved. Decisions you approve are recorded as ' + value + '.' : 'Cleared.';
    });
    add(field, label, el('span', 'hint', 'Recorded with every decision you approve. Stored in this browser.'), input);
    add(sec, head, field, add(el('div', 'btn-row'), save, saved));
    return sec;
  }
  function configField(item, hint) {
    var row = el('div', 'config-row');
    var field = el('div', 'config-field');
    var inputId = 'config-' + item.name.toLowerCase().replace(/_/g, '-');
    var label = el('label', null, item.label);
    label.setAttribute('for', inputId);
    var input = el('input');
    input.id = inputId;
    input.type = 'text';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = item.value || '';
    input.placeholder = item.name === 'AZURE_AI_FOUNDRY_ENDPOINT' ? 'https://<resource>.services.ai.azure.com' : '';
    add(field, label, el('span', 'hint', hint), input);
    var actions = el('div', 'config-actions');
    var save = el('button', 'btn-secondary', settingsState.savingConfig[item.name] ? 'Saving…' : 'Save');
    save.type = 'button';
    save.disabled = Boolean(settingsState.savingConfig[item.name]);
    save.addEventListener('click', function () { saveConfig(item, input); });
    add(actions, save);
    if (item.configured) {
      actions.appendChild(C.linkButton('Clear', function () {
        input.value = '';
        saveConfig(item, input);
      }));
    }
    add(row, field, actions);
    return row;
  }
  function integrationSection(id, title, description, fields) {
    var sec = el('section', 'settings-section');
    sec.setAttribute('aria-labelledby', id);
    var head = C.sectionHead(title, 'h2');
    head.firstChild.id = id;
    add(sec, head, el('p', 'meta config-description', description));
    fields.forEach(function (item) { sec.appendChild(item); });
    return sec;
  }
  function integrationsSection(config) {
    var byName = {};
    config.forEach(function (item) { byName[item.name] = item; });
    return [
      integrationSection('h-set-entra', 'Microsoft Entra ID', 'Once both IDs are set, Entra sign-in is required. Register this app as a public client with http://localhost as a redirect URI and delegated User.Read permission. First sign-in provisions workbench access; accounts themselves remain managed in Entra.', [
        configField(byName.ENTRA_TENANT_ID, 'Tenant identifier or tenant domain.'),
        configField(byName.ENTRA_CLIENT_ID, 'Application (client) ID from the app registration.')
      ]),
      integrationSection('h-set-foundry', 'Azure AI Foundry', 'Configuration only. The endpoint is not yet used for model calls.', [
        configField(byName.AZURE_AI_FOUNDRY_ENDPOINT, 'HTTPS endpoint for the Foundry resource or project. Query strings and fragments are not accepted.')
      ])
    ];
  }
  function foldersSection(info) {
    var sec = el('section', 'settings-section');
    sec.setAttribute('aria-labelledby', 'h-set-runs');
    var head = C.sectionHead('Runs folder', 'h2');
    head.firstChild.id = 'h-set-runs';
    var facts = el('dl', 'facts');
    function fact(term, content) { add(facts, el('dt', null, term), add(el('dd'), content)); }
    fact('Folder', el('span', 'mono', info.path));
    fact('Analyses', String(info.analyses));
    fact('Writable', el('span', 'mark ' + (info.writable ? 'done' : 'failed'), info.writable ? 'Yes' : 'No'));
    add(sec, head, facts, el('p', 'meta', 'To use a different folder, restart the dashboard with that folder\u2019s path.'));
    return sec;
  }
  function makeContextCardId(title, cards) {
    var slug = String(title || 'exposure').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'exposure';
    var base = 'ctx-' + slug;
    var taken = {};
    (cards || []).forEach(function (c) { taken[c.id] = true; });
    if (!taken[base]) return base;
    var n = 2;
    while (taken[base + '-' + n]) n += 1;
    return base + '-' + n;
  }
  function cleanDataPoints(rawList) {
    if (!Array.isArray(rawList)) return [];
    var out = [];
    rawList.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var label = String(item.label || '').trim().slice(0, 120);
      var detail = String(item.detail || '').trim().slice(0, 220);
      if (!label || out.length >= 40) return;
      var dp = { label: label };
      if (detail) dp.detail = detail;
      out.push(dp);
    });
    return out;
  }
  function cleanContextCard(raw) {
    var card = {
      id: String(raw.id || '').trim(),
      category: String(raw.category || 'operations').trim(),
      domain: String(raw.domain || 'both').trim(),
      title: String(raw.title || '').trim(),
      statement: String(raw.statement || '').trim(),
      enabled: Boolean(raw.enabled)
    };
    var dps = cleanDataPoints(raw.dataPoints);
    if (dps.length) card.dataPoints = dps;
    return card;
  }
  function persistContextCards(nextCards, noteMsg) {
    var cp = settingsState.contextPack;
    if (!cp || !cp.pack) return Promise.resolve();
    var enabledCount = nextCards.filter(function (c) { return c.enabled; }).length;
    if (!nextCards.length || enabledCount < 1) {
      settingsState.ctxError = 'Keep at least one exposure card enabled so Vestas implications have a governed context basis.';
      renderSettings();
      return Promise.resolve();
    }
    settingsState.ctxSaving = true;
    settingsState.ctxError = '';
    renderSettings();
    var payload = {
      updatedBy: C.analyst() || 'local-analyst',
      pack: {
        id: cp.pack.id,
        organizationName: cp.pack.organizationName,
        governanceNote: cp.pack.governanceNote,
        cards: nextCards.map(cleanContextCard)
      }
    };
    return settingsRequest('/api/context-pack', payload).then(function (res) {
      settingsState.contextPack = {
        pack: res.pack,
        source: res.source || 'local-override',
        starterCardCount: res.starterCardCount || cp.starterCardCount
      };
      settingsState.ctxEditingId = '';
      settingsState.ctxDraft = null;
      settingsState.ctxDpEdit = null;
      settingsState.ctxDpError = '';
      settingsState.ctxNote = noteMsg || ('Vestas context pack saved (v' + res.pack.version + ').');
    }).catch(function (err) {
      settingsState.ctxError = err.message || 'Could not save context pack.';
    }).then(function () {
      settingsState.ctxSaving = false;
      renderSettings();
    });
  }
  function resetContextPackToStarter() {
    if (!window.confirm('Reset the Vestas exposure context pack to the repository starter pack? Your local card customisations in this run folder will be removed.')) return;
    settingsState.ctxSaving = true;
    settingsState.ctxError = '';
    renderSettings();
    settingsRequest('/api/context-pack/reset', { updatedBy: C.analyst() || 'local-analyst' }).then(function (res) {
      settingsState.contextPack = {
        pack: res.pack,
        source: res.source || 'starter',
        starterCardCount: res.starterCardCount
      };
      settingsState.ctxEditingId = '';
      settingsState.ctxDraft = null;
      settingsState.ctxDpEdit = null;
      settingsState.ctxDpError = '';
      settingsState.ctxNote = 'Reset to starter context pack (v' + res.pack.version + ').';
    }).catch(function (err) {
      settingsState.ctxError = err.message || 'Could not reset context pack.';
    }).then(function () {
      settingsState.ctxSaving = false;
      renderSettings();
    });
  }
  function contextCardEditor(isNew, cards) {
    var draft = settingsState.ctxDraft || { id: '', category: 'operations', domain: 'both', title: '', statement: '', enabled: true };
    var wrap = el('form', isNew ? 'ctx-editor-standalone' : 'ctx-editor');
    wrap.noValidate = true;
    var grid = el('div', 'ctx-editor-grid');

    var fTitle = el('div', 'field ctx-wide');
    var titleId = 'ctx-edit-title';
    var lTitle = el('label', null, 'Card title');
    lTitle.setAttribute('for', titleId);
    var inTitle = el('input');
    inTitle.id = titleId;
    inTitle.type = 'text';
    inTitle.maxLength = 160;
    inTitle.placeholder = 'e.g. Offshore service vessel & port operations';
    inTitle.value = draft.title || '';
    inTitle.addEventListener('input', function () { draft.title = inTitle.value; });
    add(fTitle, lTitle, inTitle);

    var fCat = el('div', 'field');
    var catId = 'ctx-edit-category';
    var lCat = el('label', null, 'Category');
    lCat.setAttribute('for', catId);
    var selCat = el('select');
    selCat.id = catId;
    CTX_CATEGORIES.slice(1).forEach(function (pair) {
      var opt = el('option', null, pair[1]);
      opt.value = pair[0];
      if (draft.category === pair[0]) opt.selected = true;
      selCat.appendChild(opt);
    });
    selCat.addEventListener('change', function () { draft.category = selCat.value; });
    add(fCat, lCat, selCat);

    var fDom = el('div', 'field');
    var domId = 'ctx-edit-domain';
    var lDom = el('label', null, 'Team scope');
    lDom.setAttribute('for', domId);
    var selDom = el('select');
    selDom.id = domId;
    [['both', 'CTI & Physical Security'], ['cti', 'CTI'], ['physical-security', 'Physical Security']].forEach(function (pair) {
      var opt = el('option', null, pair[1]);
      opt.value = pair[0];
      if (draft.domain === pair[0]) opt.selected = true;
      selDom.appendChild(opt);
    });
    selDom.addEventListener('change', function () { draft.domain = selDom.value; });
    add(fDom, lDom, selDom);

    var fStmt = el('div', 'field ctx-wide');
    var stmtId = 'ctx-edit-statement';
    var lStmt = el('label', null, 'Strategic exposure statement');
    lStmt.setAttribute('for', stmtId);
    var inStmt = el('textarea');
    inStmt.id = stmtId;
    inStmt.rows = 4;
    inStmt.maxLength = 600;
    inStmt.placeholder = 'High-level description of how Vestas operates in this area (non-evidentiary context, never a substitute for external reporting)…';
    inStmt.value = draft.statement || '';
    inStmt.addEventListener('input', function () { draft.statement = inStmt.value; });
    add(fStmt, lStmt, inStmt);

    add(grid, fTitle, fCat, fDom, fStmt);

    var fDp = el('div', 'field ctx-wide ctx-editor-dp');
    var dpHead = el('div', 'ctx-dp-head');
    var draftDps = Array.isArray(draft.dataPoints) ? draft.dataPoints : [];
    draft.dataPoints = draftDps;
    add(dpHead,
      el('label', null, 'Data points (optional)'),
      C.linkButton('+ Add row', function () {
        if (draft.dataPoints.length >= 40) return;
        draft.dataPoints.push({ label: '', detail: '' });
        renderSettings();
      }));
    fDp.appendChild(dpHead);
    if (draftDps.length) {
      var dpRows = el('div', 'ctx-editor-dp-rows');
      draftDps.forEach(function (dpItem, dpIdx) {
        var r = el('div', 'ctx-editor-dp-row');
        var inL = el('input');
        inL.type = 'text';
        inL.maxLength = 120;
        inL.placeholder = 'Site, port, corridor, material, or regime';
        inL.setAttribute('aria-label', 'Data point ' + (dpIdx + 1) + ' name');
        inL.value = dpItem.label || '';
        inL.addEventListener('input', function () { dpItem.label = inL.value; });

        var inD = el('input');
        inD.type = 'text';
        inD.maxLength = 220;
        inD.placeholder = 'Short note (optional)';
        inD.setAttribute('aria-label', 'Data point ' + (dpIdx + 1) + ' note');
        inD.value = dpItem.detail || '';
        inD.addEventListener('input', function () { dpItem.detail = inD.value; });

        var rmRow = C.linkButton('Remove', function () {
          draft.dataPoints.splice(dpIdx, 1);
          renderSettings();
        });
        rmRow.classList.add('ctx-dp-remove');
        add(r, inL, inD, rmRow);
        dpRows.appendChild(r);
      });
      fDp.appendChild(dpRows);
    } else {
      fDp.appendChild(el('p', 'meta ctx-dp-empty', 'Add concrete sites, ports, corridors, or regulatory frameworks if applicable.'));
    }
    grid.appendChild(fDp);
    wrap.appendChild(grid);

    if (settingsState.ctxError) {
      var err = el('p', 'reason-error', settingsState.ctxError);
      err.setAttribute('role', 'alert');
      wrap.appendChild(err);
    }

    var btns = el('div', 'btn-row');
    btns.style.marginTop = '12px';
    var saveBtn = el('button', 'btn-primary', settingsState.ctxSaving ? 'Saving…' : (isNew ? 'Add card' : 'Save card'));
    saveBtn.type = 'submit';
    saveBtn.disabled = settingsState.ctxSaving;
    add(btns, saveBtn, C.linkButton('Cancel', function () {
      settingsState.ctxEditingId = '';
      settingsState.ctxDraft = null;
      settingsState.ctxError = '';
      renderSettings();
    }));
    wrap.appendChild(btns);

    wrap.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = String(draft.title || '').trim();
      var statement = String(draft.statement || '').trim();
      if (title.length < 3) {
        settingsState.ctxError = 'Enter a short card title (at least 3 characters).';
        renderSettings();
        return;
      }
      if (statement.length < 12) {
        settingsState.ctxError = 'Enter a strategic exposure statement (at least 12 characters).';
        renderSettings();
        return;
      }
      var nextCard = cleanContextCard({
        id: isNew ? makeContextCardId(title, cards) : draft.id,
        category: draft.category,
        domain: draft.domain,
        title: title,
        statement: statement,
        dataPoints: draft.dataPoints,
        enabled: draft.enabled !== false
      });
      settingsState.ctxSelectedId = nextCard.id;
      var nextCards = isNew
        ? [nextCard].concat(cards)
        : cards.map(function (c) { return c.id === nextCard.id ? nextCard : c; });
      persistContextCards(nextCards, (isNew ? 'Added "' : 'Updated "') + title + '".');
    });
    return wrap;
  }
  function vestasContextSection() {
    var cp = settingsState.contextPack;
    if (!cp || !cp.pack) return null;
    var pack = cp.pack;
    var cards = pack.cards || [];
    var enabledCount = cards.filter(function (c) { return c.enabled; }).length;
    var isOverride = cp.source === 'local-override';

    var sec = el('section', 'settings-section context-pack-section');
    sec.id = 'vestas-context-pack';
    sec.setAttribute('aria-labelledby', 'h-set-context-pack');

    var headerWrap = el('div', 'ctx-header');
    var headerCopy = el('div', 'ctx-header-copy');
    var titleRow = el('div', 'ctx-title-row');
    var h2 = el('h2', null, (pack.organizationName || 'Vestas') + ' exposure context pack');
    h2.id = 'h-set-context-pack';
    add(titleRow,
      h2,
      el('span', 'mark ' + (isOverride ? 'done' : 'covered'), (isOverride ? 'Customised locally' : 'Starter pack') + ' · v' + pack.version),
      el('span', 'meta figures', enabledCount + ' of ' + cards.length + ' enabled'));
    add(headerCopy,
      titleRow,
      el('p', 'meta prose', pack.governanceNote || 'Strategic organizational exposure context for CTI and Physical Security memos. Treated strictly as non-evidentiary context — never as external factual proof.'));

    var headerActions = el('div', 'ctx-header-actions');
    if (isOverride) {
      var resetBtn = C.linkButton('Reset to starter pack', resetContextPackToStarter);
      resetBtn.id = 'btn-reset-context-pack';
      headerActions.appendChild(resetBtn);
    }
    var addBtn = el('button', settingsState.ctxEditingId ? 'btn-secondary' : 'btn-primary', 'Add exposure card');
    addBtn.id = 'btn-add-context-card';
    addBtn.type = 'button';
    addBtn.disabled = settingsState.ctxSaving || settingsState.ctxEditingId === '__new__' || cards.length >= 60;
    addBtn.addEventListener('click', function () {
      settingsState.ctxEditingId = '__new__';
      settingsState.ctxError = '';
      settingsState.ctxDraft = {
        id: '',
        category: settingsState.ctxFilter.category !== 'all' ? settingsState.ctxFilter.category : 'operations',
        domain: settingsState.ctxFilter.domain !== 'all' ? settingsState.ctxFilter.domain : 'both',
        title: '',
        statement: '',
        enabled: true
      };
      renderSettings();
    });
    headerActions.appendChild(addBtn);
    add(headerWrap, headerCopy, headerActions);
    sec.appendChild(headerWrap);

    if (settingsState.ctxNote) {
      var noteEl = el('p', 'meta', settingsState.ctxNote);
      noteEl.setAttribute('role', 'status');
      sec.appendChild(noteEl);
    }
    if (settingsState.ctxError && !settingsState.ctxEditingId) {
      var topErr = el('p', 'meta fail', settingsState.ctxError);
      topErr.setAttribute('role', 'alert');
      sec.appendChild(topErr);
    }

    var toolbar = el('div', 'ctx-toolbar');
    var filtersWrap = el('div', 'ctx-toolbar-filters');
    var catGroup = el('div', 'ctx-seg');
    catGroup.setAttribute('role', 'group');
    catGroup.setAttribute('aria-label', 'Filter cards by category');
    CTX_CATEGORIES.forEach(function (pair) {
      var count = pair[0] === 'all' ? cards.length : cards.filter(function (c) { return c.category === pair[0]; }).length;
      var b = el('button', 'seg-btn', pair[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(settingsState.ctxFilter.category === pair[0]));
      add(b, el('span', 'seg-count', String(count)));
      b.addEventListener('click', function () {
        settingsState.ctxFilter.category = pair[0];
        renderSettings();
      });
      catGroup.appendChild(b);
    });

    var sep = el('span', 'ctx-toolbar-sep');
    sep.setAttribute('aria-hidden', 'true');

    var domSeg = el('div', 'ctx-seg');
    domSeg.setAttribute('role', 'group');
    domSeg.setAttribute('aria-label', 'Filter cards by team scope');
    CTX_DOMAINS.forEach(function (pair) {
      var b = el('button', 'seg-btn', pair[1]);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(settingsState.ctxFilter.domain === pair[0]));
      b.addEventListener('click', function () {
        settingsState.ctxFilter.domain = pair[0];
        renderSettings();
      });
      domSeg.appendChild(b);
    });
    add(filtersWrap, catGroup, sep, domSeg);

    var searchWrap = el('div', 'ctx-search-wrap');
    searchWrap.innerHTML = '<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="4.5"></circle><path d="M10.5 10.5L14 14" stroke-linecap="round"></path></svg>';
    var searchIn = el('input', 'ctx-search');
    searchIn.id = 'ctx-search-input';
    searchIn.type = 'search';
    searchIn.placeholder = 'Filter cards…';
    searchIn.setAttribute('aria-label', 'Search exposure cards');
    searchIn.value = settingsState.ctxFilter.search || '';
    searchIn.addEventListener('input', function () {
      settingsState.ctxFilter.search = searchIn.value;
      renderSettings();
      var again = document.getElementById('ctx-search-input');
      if (again) {
        again.focus();
        try { again.setSelectionRange(again.value.length, again.value.length); } catch (e) { /* ignore */ }
      }
    });
    searchWrap.appendChild(searchIn);
    add(toolbar, filtersWrap, searchWrap);
    sec.appendChild(toolbar);

    var q = String(settingsState.ctxFilter.search || '').trim().toLowerCase();
    var filtered = cards.filter(function (c) {
      if (settingsState.ctxFilter.category !== 'all' && c.category !== settingsState.ctxFilter.category) return false;
      if (settingsState.ctxFilter.domain !== 'all' && c.domain !== settingsState.ctxFilter.domain) return false;
      if (q) {
        var dpText = (c.dataPoints || []).map(function (dp) { return (dp.label || '') + ' ' + (dp.detail || ''); }).join(' ');
        var hay = [c.title, c.statement, c.category, c.domain, dpText].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    if (!filtered.length && settingsState.ctxEditingId !== '__new__') {
      var empty = el('div', 'empty-state');
      add(empty, el('h3', null, 'No exposure cards match this filter'),
        add(el('p'), C.linkButton('Clear filters', function () {
          settingsState.ctxFilter = { category: 'all', domain: 'all', search: '' };
          renderSettings();
        })));
      sec.appendChild(empty);
      return sec;
    }

    var orderedCats = CTX_CATEGORIES.slice(1).map(function (p) { return p; });
    filtered.forEach(function (c) {
      if (!orderedCats.some(function (p) { return p[0] === c.category; })) {
        orderedCats.push([c.category, categoryLabel(c.category)]);
      }
    });
    var visualCards = [];
    orderedCats.forEach(function (catPair) {
      filtered.forEach(function (c) {
        if (c.category === catPair[0]) visualCards.push(c);
      });
    });

    var selectedCard = null;
    if (visualCards.length) {
      selectedCard = visualCards.find(function (c) { return c.id === settingsState.ctxSelectedId; }) || visualCards[0];
      settingsState.ctxSelectedId = selectedCard.id;
    }

    var split = el('div', 'ctx-split');
    var groupsCol = el('div', 'ctx-groups');

    if (!filtered.length) {
      var emptyCol = el('div', 'empty-state');
      add(emptyCol, el('h3', null, 'No exposure cards match this filter'),
        add(el('p'), C.linkButton('Clear filters', function () {
          settingsState.ctxFilter = { category: 'all', domain: 'all', search: '' };
          renderSettings();
        })));
      groupsCol.appendChild(emptyCol);
    } else {
      orderedCats.forEach(function (catPair) {
        var catKey = catPair[0];
        var catTitle = catPair[1];
        var groupCards = filtered.filter(function (c) { return c.category === catKey; });
        if (!groupCards.length) return;
        var enabledInGroup = groupCards.filter(function (c) { return c.enabled; }).length;

        var allGroupEnabled = enabledInGroup === groupCards.length;
        var groupCountText = allGroupEnabled ? String(groupCards.length) : (enabledInGroup + ' / ' + groupCards.length + ' active');

        var groupSec = el('div', 'ctx-group');
        groupSec.setAttribute('data-category', catKey);
        var groupHead = el('div', 'ctx-group-head');
        var groupLeft = el('div', 'ctx-group-title');
        add(groupLeft, el('h3', null, catTitle), el('span', 'meta figures', groupCountText));

        var groupAction = C.linkButton(allGroupEnabled ? 'Disable group' : 'Enable group', function () {
          var wantEnabled = !allGroupEnabled;
          var idsInGroup = {};
          groupCards.forEach(function (gc) { idsInGroup[gc.id] = true; });
          var next = cards.map(function (c) {
            return idsInGroup[c.id] ? Object.assign({}, c, { enabled: wantEnabled }) : c;
          });
          persistContextCards(next, (wantEnabled ? 'Enabled ' : 'Disabled ') + groupCards.length + ' ' + catTitle.toLowerCase() + ' cards.');
        });
        groupAction.classList.add('ctx-group-toggle');
        groupAction.disabled = settingsState.ctxSaving;
        groupAction.setAttribute('aria-label', (allGroupEnabled ? 'Disable all ' : 'Enable all ') + catTitle + ' cards');

        add(groupHead, groupLeft, groupAction);
        groupSec.appendChild(groupHead);

        var list = el('ul', 'ctx-list');
        groupCards.forEach(function (card) {
          var isSelected = settingsState.ctxEditingId !== '__new__' && selectedCard && selectedCard.id === card.id;
          var li = el('li', 'ctx-row' + (card.enabled ? '' : ' is-disabled') + (isSelected ? ' is-selected' : ''));
          li.setAttribute('data-card-id', card.id);

          var selectBtn = el('button', 'ctx-row-select');
          selectBtn.type = 'button';
          if (isSelected) selectBtn.setAttribute('aria-current', 'true');
          var rowRight = el('span', 'ctx-row-right');
          if (!card.enabled) {
            rowRight.appendChild(el('span', 'ctx-off-label', 'Off'));
          }
          var dpCount = Array.isArray(card.dataPoints) ? card.dataPoints.length : 0;
          var dpBadge = el('span', 'ctx-dp-count figures', dpCount > 0 ? String(dpCount) : '');
          if (dpCount > 0) {
            dpBadge.title = dpCount + (dpCount === 1 ? ' data point' : ' data points');
          } else {
            dpBadge.setAttribute('aria-hidden', 'true');
          }
          rowRight.appendChild(dpBadge);
          rowRight.appendChild(el('span', 'ctx-scope-tag', domainLabel(card.domain)));
          add(selectBtn, el('span', 'ctx-row-title', card.title), rowRight);
          selectBtn.addEventListener('click', function () {
            settingsState.ctxSelectedId = card.id;
            settingsState.ctxDpEdit = null;
            settingsState.ctxDpError = '';
            if (settingsState.ctxEditingId && settingsState.ctxEditingId !== card.id) {
              settingsState.ctxEditingId = '';
              settingsState.ctxDraft = null;
              settingsState.ctxError = '';
            }
            renderSettings();
          });
          selectBtn.addEventListener('keydown', function (ev) {
            if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
            var allBtns = Array.prototype.slice.call(sec.querySelectorAll('.ctx-row-select'));
            var idx = allBtns.indexOf(selectBtn);
            if (idx < 0) return;
            var nextIdx = ev.key === 'ArrowDown' ? Math.min(allBtns.length - 1, idx + 1) : Math.max(0, idx - 1);
            if (nextIdx === idx) return;
            ev.preventDefault();
            var nextRow = allBtns[nextIdx].closest('.ctx-row');
            var nextId = nextRow && nextRow.getAttribute('data-card-id');
            if (!nextId) return;
            settingsState.ctxSelectedId = nextId;
            settingsState.ctxDpEdit = null;
            settingsState.ctxDpError = '';
            if (settingsState.ctxEditingId) {
              settingsState.ctxEditingId = '';
              settingsState.ctxDraft = null;
              settingsState.ctxError = '';
            }
            renderSettings();
            var refocused = sec.querySelector('.ctx-row[data-card-id="' + nextId + '"] .ctx-row-select');
            if (refocused) refocused.focus();
          });

          li.appendChild(selectBtn);
          list.appendChild(li);
        });
        groupSec.appendChild(list);
        groupsCol.appendChild(groupSec);
      });
    }

    var detailPane = el('aside', 'ctx-detail-pane');
    detailPane.id = 'ctx-detail-pane';
    detailPane.setAttribute('aria-label', 'Exposure card details');

    if (settingsState.ctxEditingId === '__new__') {
      var newHead = el('div', 'ctx-detail-head');
      add(newHead, el('h3', null, 'New exposure card'), el('span', 'meta', 'Non-evidentiary context'));
      detailPane.appendChild(newHead);
      detailPane.appendChild(contextCardEditor(true, cards));
    } else if (selectedCard && settingsState.ctxEditingId === selectedCard.id) {
      var editHead = el('div', 'ctx-detail-head');
      add(editHead, el('h3', null, 'Edit exposure card'), el('span', 'ctx-scope-tag', categoryLabel(selectedCard.category)));
      detailPane.appendChild(editHead);
      detailPane.appendChild(contextCardEditor(false, cards));
    } else if (selectedCard) {
      var metaBar = el('div', 'ctx-detail-meta');
      var tagsWrap = el('div', 'ctx-detail-tags');
      add(tagsWrap,
        el('span', 'ctx-scope-tag', categoryLabel(selectedCard.category)),
        el('span', 'ctx-scope-tag', domainLabel(selectedCard.domain)));

      var switchWrap = el('div', 'ctx-switch-wrap');
      var switchLabel = el('span', 'meta', selectedCard.enabled ? 'Included in memos' : 'Off');
      var switchBtn = el('button', 'ecs-switch' + (selectedCard.enabled ? ' is-checked' : ''));
      switchBtn.id = 'btn-toggle-context-card';
      switchBtn.type = 'button';
      switchBtn.setAttribute('role', 'switch');
      switchBtn.setAttribute('aria-checked', String(Boolean(selectedCard.enabled)));
      switchBtn.setAttribute('aria-label', 'Include ' + selectedCard.title + ' in memos');
      switchBtn.disabled = settingsState.ctxSaving;
      var switchThumb = el('span', 'ecs-switch-thumb');
      switchThumb.setAttribute('aria-hidden', 'true');
      switchBtn.appendChild(switchThumb);
      switchBtn.addEventListener('click', function () {
        var next = cards.map(function (c) {
          return c.id === selectedCard.id ? Object.assign({}, c, { enabled: !selectedCard.enabled }) : c;
        });
        persistContextCards(next, (!selectedCard.enabled ? 'Enabled "' : 'Disabled "') + selectedCard.title + '".');
      });
      add(switchWrap, switchLabel, switchBtn);
      add(metaBar, tagsWrap, switchWrap);

      var dTitle = el('h3', 'ctx-detail-title', selectedCard.title);

      var stmtBlock = el('div', 'ctx-detail-block');
      add(stmtBlock,
        el('h4', 'ctx-detail-label', 'Strategic exposure statement'),
        el('p', 'ctx-detail-body', selectedCard.statement));

      var dpList = Array.isArray(selectedCard.dataPoints) ? selectedCard.dataPoints : [];
      var activeDpEdit = (settingsState.ctxDpEdit && settingsState.ctxDpEdit.cardId === selectedCard.id) ? settingsState.ctxDpEdit : null;
      var dpBlock = el('div', 'ctx-detail-block ctx-dp-block');
      var dpHeader = el('div', 'ctx-dp-head');
      var dpHeadLeft = el('div', 'ctx-dp-head-left');
      add(dpHeadLeft, el('h4', 'ctx-detail-label', 'Data points'));
      if (dpList.length) {
        dpHeadLeft.appendChild(el('span', 'meta figures', String(dpList.length)));
      }
      var addDpBtn = C.linkButton('+ Add data point', function () {
        settingsState.ctxDpError = '';
        settingsState.ctxDpEdit = { cardId: selectedCard.id, index: -1, label: '', detail: '' };
        renderSettings();
        var inp = document.getElementById('ctx-dp-input-label');
        if (inp) inp.focus();
      });
      addDpBtn.id = 'btn-add-datapoint';
      addDpBtn.disabled = settingsState.ctxSaving || dpList.length >= 40;
      add(dpHeader, dpHeadLeft, addDpBtn);
      dpBlock.appendChild(dpHeader);

      function buildDpInlineForm(editState) {
        var dpForm = el('form', 'ctx-dp-form');
        dpForm.noValidate = true;
        var dpInputs = el('div', 'ctx-dp-form-inputs');
        var inDpLabel = el('input');
        inDpLabel.id = 'ctx-dp-input-label';
        inDpLabel.type = 'text';
        inDpLabel.maxLength = 120;
        inDpLabel.placeholder = 'Site, port, corridor, material, or regime';
        inDpLabel.setAttribute('aria-label', 'Data point name');
        inDpLabel.value = editState.label || '';
        inDpLabel.addEventListener('input', function () { editState.label = inDpLabel.value; });

        var inDpDetail = el('input');
        inDpDetail.id = 'ctx-dp-input-detail';
        inDpDetail.type = 'text';
        inDpDetail.maxLength = 220;
        inDpDetail.placeholder = 'Short note (optional)';
        inDpDetail.setAttribute('aria-label', 'Data point short note');
        inDpDetail.value = editState.detail || '';
        inDpDetail.addEventListener('input', function () { editState.detail = inDpDetail.value; });

        add(dpInputs, inDpLabel, inDpDetail);
        dpForm.appendChild(dpInputs);

        if (settingsState.ctxDpError) {
          var dpErr = el('p', 'reason-error', settingsState.ctxDpError);
          dpErr.setAttribute('role', 'alert');
          dpForm.appendChild(dpErr);
        }

        var dpBtns = el('div', 'btn-row ctx-dp-form-btns');
        var saveDpBtn = el('button', 'btn-secondary', settingsState.ctxSaving ? 'Saving…' : (editState.index < 0 ? 'Add' : 'Save'));
        saveDpBtn.id = 'btn-save-datapoint';
        saveDpBtn.type = 'submit';
        saveDpBtn.disabled = settingsState.ctxSaving;
        var cancelDpBtn = C.linkButton('Cancel', function () {
          settingsState.ctxDpEdit = null;
          settingsState.ctxDpError = '';
          renderSettings();
        });
        add(dpBtns, saveDpBtn, cancelDpBtn);
        dpForm.appendChild(dpBtns);

        dpForm.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var lbl = String(editState.label || '').trim();
          var dtl = String(editState.detail || '').trim();
          if (!lbl) {
            settingsState.ctxDpError = 'Enter a name, site, or reference item.';
            renderSettings();
            return;
          }
          var nextDp = { label: lbl };
          if (dtl) nextDp.detail = dtl;
          var nextDps = dpList.slice();
          if (editState.index < 0) {
            nextDps.push(nextDp);
          } else {
            nextDps[editState.index] = nextDp;
          }
          var updatedCard = cleanContextCard(Object.assign({}, selectedCard, { dataPoints: nextDps }));
          var nextCards = cards.map(function (c) { return c.id === selectedCard.id ? updatedCard : c; });
          persistContextCards(nextCards, (editState.index < 0 ? 'Added "' : 'Updated "') + lbl + '" on "' + selectedCard.title + '".');
        });
        return dpForm;
      }

      if (dpList.length) {
        var dpUl = el('ul', 'ctx-dp-list');
        dpList.forEach(function (dp, dpIdx) {
          var dpLi = el('li', 'ctx-dp-row');
          dpLi.setAttribute('data-dp-index', String(dpIdx));
          if (activeDpEdit && activeDpEdit.index === dpIdx) {
            dpLi.appendChild(buildDpInlineForm(activeDpEdit));
          } else {
            var dpMain = el('div', 'ctx-dp-main');
            add(dpMain, el('span', 'ctx-dp-label', dp.label));
            if (dp.detail) {
              dpMain.appendChild(el('span', 'ctx-dp-detail', dp.detail));
            }
            var dpActs = el('div', 'ctx-dp-actions');
            var editDp = C.linkButton('Edit', function () {
              settingsState.ctxDpError = '';
              settingsState.ctxDpEdit = { cardId: selectedCard.id, index: dpIdx, label: dp.label || '', detail: dp.detail || '' };
              renderSettings();
              var inp = document.getElementById('ctx-dp-input-label');
              if (inp) inp.focus();
            });
            editDp.classList.add('ctx-dp-act');
            editDp.disabled = settingsState.ctxSaving;

            var rmDp = C.linkButton('Remove', function () {
              var nextDps = dpList.filter(function (_, idx) { return idx !== dpIdx; });
              var updatedCard = cleanContextCard(Object.assign({}, selectedCard, { dataPoints: nextDps }));
              var nextCards = cards.map(function (c) { return c.id === selectedCard.id ? updatedCard : c; });
              persistContextCards(nextCards, 'Removed "' + dp.label + '" from "' + selectedCard.title + '".');
            });
            rmDp.classList.add('ctx-dp-act', 'ctx-dp-remove');
            rmDp.disabled = settingsState.ctxSaving;

            add(dpActs, editDp, rmDp);
            add(dpLi, dpMain, dpActs);
          }
          dpUl.appendChild(dpLi);
        });
        dpBlock.appendChild(dpUl);
      } else if (!activeDpEdit) {
        dpBlock.appendChild(el('p', 'meta ctx-dp-empty', 'No specific sites, corridors, or items listed — add concrete reference points where helpful.'));
      }

      if (activeDpEdit && activeDpEdit.index < 0) {
        dpBlock.appendChild(buildDpInlineForm(activeDpEdit));
      }

      var dActions = el('div', 'ctx-detail-actions');
      var editBtn = el('button', 'btn-secondary', 'Edit card');
      editBtn.id = 'btn-edit-context-card';
      editBtn.type = 'button';
      editBtn.disabled = settingsState.ctxSaving;
      editBtn.addEventListener('click', function () {
        settingsState.ctxEditingId = selectedCard.id;
        settingsState.ctxDpEdit = null;
        settingsState.ctxDpError = '';
        settingsState.ctxError = '';
        settingsState.ctxDraft = Object.assign({}, selectedCard, {
          dataPoints: (selectedCard.dataPoints || []).map(function (dp) { return { label: dp.label || '', detail: dp.detail || '' }; })
        });
        renderSettings();
      });

      var removeBtn = C.linkButton('Remove', function () {
        if (cards.length <= 1) {
          settingsState.ctxError = 'At least one exposure card must remain in the pack.';
          renderSettings();
          return;
        }
        var remaining = cards.filter(function (c) { return c.id !== selectedCard.id; });
        if (settingsState.ctxSelectedId === selectedCard.id) settingsState.ctxSelectedId = '';
        persistContextCards(remaining, 'Removed "' + selectedCard.title + '".');
      });
      removeBtn.id = 'btn-remove-context-card';
      removeBtn.classList.add('ctx-remove-link');

      add(dActions, editBtn, removeBtn);
      add(detailPane, metaBar, dTitle, stmtBlock, dpBlock, dActions);
    }

    add(split, groupsCol, detailPane);
    sec.appendChild(split);
    return sec;
  }
  var lastRenderedSettingsTab = '';
  function syncContextCountBadge() {
    var badge = document.getElementById('settings-context-count');
    if (!badge) return;
    var cards = settingsState.contextPack && settingsState.contextPack.pack && settingsState.contextPack.pack.cards;
    if (!cards) {
      badge.hidden = true;
      badge.textContent = '';
      return;
    }
    var enabledCount = cards.filter(function (c) { return c.enabled; }).length;
    badge.textContent = String(enabledCount);
    badge.hidden = false;
  }
  function renderSettings() {
    var host = document.getElementById('integration-settings');
    syncContextCountBadge();
    var tabbed = Boolean(document.getElementById('settings-tabs'));
    var subtab = tabbed ? (state.settingsTab || 'models') : 'all';
    lastRenderedSettingsTab = subtab;
    if (C.syncSettingsTabs && tabbed) C.syncSettingsTabs();
    var frag = document.createDocumentFragment();
    if (subtab === 'models') {
      C.replace(host, frag);
      return;
    }
    var noteText = (subtab === 'all' || subtab === 'connections') ? settingsState.note : '';
    var statusText = settingsState.loading && !settingsState.data ? 'Loading settings…' : settingsState.error || noteText;
    var status = el('p', 'meta', statusText);
    status.setAttribute('role', 'status');
    if (settingsState.error) {
      status.classList.add('fail');
      add(status, ' ', C.linkButton('Try again', loadSettings));
    }
    frag.appendChild(status);
    if (subtab === 'all' || subtab === 'context') {
      var ctxSec = vestasContextSection();
      if (ctxSec) frag.appendChild(ctxSec);
    }
    var data = settingsState.data;
    if (data) {
      if (subtab === 'all' || subtab === 'connections') {
        var keys = el('section', 'settings-section');
        keys.setAttribute('aria-labelledby', 'h-set-keys');
        var head = C.sectionHead('API keys', 'h2', el('span', 'meta', 'Used by approved data collection.'));
        head.firstChild.id = 'h-set-keys';
        add(keys, head);
        data.keys.forEach(function (key) { keys.appendChild(keyRow(key)); });
        add(frag, keys);
        integrationsSection(data.config || []).forEach(function (section) { frag.appendChild(section); });
      }
      if (subtab === 'all' || subtab === 'workspace') {
        add(frag, analystSection(), foldersSection(data.runsFolder));
      }
    }
    C.replace(host, frag);
  }
  var settingsShown = false;
  C.panes.settings = function (forceSubtab) {
    var visible = state.route === 'settings';
    if (!visible) { settingsShown = false; lastRenderedSettingsTab = ''; return; }
    if (!settingsShown) {
      settingsShown = true;
      settingsState.note = '';
      loadSettings();
      return;
    }
    var curTab = document.getElementById('settings-tabs') ? (state.settingsTab || 'models') : 'all';
    if (forceSubtab || curTab !== lastRenderedSettingsTab) {
      renderSettings();
    }
  };
})();
