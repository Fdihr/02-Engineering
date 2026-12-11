(function () {
  'use strict';

  var body = document.body;
  var state = {
    runId: new URLSearchParams(window.location.search).get('run') || body.getAttribute('data-run-id'),
    view: null,
    lastText: '',
    tab: 'now',
    busy: false,
    pendingRender: false,
    newMode: false,
    draft: false,
    expanded: {},
    openRounds: {},
    drafts: {},
    sourceFilter: '',
    sourceQuery: '',
    evidenceQuestion: '',
    evidenceView: 'coverage',
    homeFilter: 'all',
    homeQuery: '',
    homeAudience: 'all',
    homeStatus: 'all',
    homeRelevance: 'all',
    homeRegion: 'all',
    homeQueueExpanded: false,
    homeRuns: null,
    homeSel: '',
    accessRole: 'analyst',
    authRole: null,
    leadFilter: 'pending',
    recent: [],
    dirty: {},
    newAnalysis: { generating: false, draftReady: false, approving: false, model: '' },
    copilotModel: null,
    stageModels: {},
    modelCatalog: [],
    modelWorkflow: [],
    draftModel: null,
    draftStages: {},
    modelSaving: false,
    catalogLoaded: false,
    modelLoading: false,
    settingsLoaded: false,
    settingsTab: 'models'
  };
  var pollMs = Math.max(1000, Number(body.getAttribute('data-poll-ms')) || 2000);
  var TABS = ['now', 'brief', 'memo', 'audit', 'settings'];
  var SETTINGS_TABS = ['models', 'context', 'connections', 'workspace'];

  /* ---------- Role & Access-Level Capabilities ---------- */
  var ACCESS_PROFILES = {
    analyst: {
      id: 'analyst',
      label: 'Analyst',
      canCreateAnalysis: true,
      canViewUnpublished: true,
      canViewPipelineRuns: true,
      canReviewAndPublish: true,
      canAccessAudit: true,
      canAccessSettings: true,
      allowedRoutes: ['home', 'new', 'intent', 'analysis/evidence', 'analysis/findings', 'review', 'output', 'audit', 'settings']
    },
    stakeholder: {
      id: 'stakeholder',
      label: 'Stakeholder',
      canCreateAnalysis: false,
      canViewUnpublished: false,
      canViewPipelineRuns: false,
      canReviewAndPublish: false,
      canAccessAudit: false,
      canAccessSettings: false,
      allowedRoutes: ['home', 'review', 'output']
    }
  };
  function normalizeAccessRole(raw) {
    var val = String(raw || '').trim().toLowerCase();
    if (val === 'stakeholder' || val === 'reader' || val === 'viewer' || val === 'executive') return 'stakeholder';
    if (val === 'analyst' || val === 'admin' || val === 'editor' || val === 'reviewer') return 'analyst';
    return '';
  }
  function getAccess() {
    var effective = state.authRole || state.accessRole || 'analyst';
    return ACCESS_PROFILES[effective] || ACCESS_PROFILES.analyst;
  }
  function syncAccessShell(route) {
    var access = getAccess();
    var activeRoute = route || state.route || currentRoute();
    var isStakeholder = access.id === 'stakeholder';
    body.setAttribute('data-access-role', access.id);
    var navHome = document.getElementById('nav-home');
    if (navHome) navHome.textContent = isStakeholder ? 'Briefings' : 'Analyses';
    var navAudit = document.getElementById('nav-audit');
    if (navAudit) navAudit.hidden = !access.canAccessAudit;
    var navSettings = document.getElementById('nav-settings');
    if (navSettings) navSettings.hidden = !access.canAccessSettings;
    var runWrap = document.getElementById('shell-run-wrap');
    if (runWrap) runWrap.hidden = !access.canViewPipelineRuns || activeRoute === 'home';
    var analystWrap = document.getElementById('shell-analyst-wrap');
    if (analystWrap) analystWrap.hidden = !access.canReviewAndPublish;
    var testWrap = document.getElementById('test-mode-wrap');
    if (testWrap) testWrap.hidden = !access.canCreateAnalysis;
    var switchBox = document.getElementById('access-role-switch');
    if (switchBox) {
      switchBox.hidden = Boolean(state.authRole);
      var btnAnalyst = document.getElementById('role-btn-analyst');
      var btnStakeholder = document.getElementById('role-btn-stakeholder');
      if (btnAnalyst) btnAnalyst.setAttribute('aria-pressed', access.id === 'analyst' ? 'true' : 'false');
      if (btnStakeholder) btnStakeholder.setAttribute('aria-pressed', access.id === 'stakeholder' ? 'true' : 'false');
    }
  }
  function setAccessRole(nextRole) {
    if (state.authRole) return;
    var normalized = normalizeAccessRole(nextRole) || 'analyst';
    if (normalized === state.accessRole) return;
    state.accessRole = normalized;
    state.homeStatus = 'all';
    state.homeRelevance = 'all';
    state.homeRegion = 'all';
    state.homeAudience = 'all';
    state.homeQuery = '';
    state.homeQueueExpanded = false;
    try { localStorage.setItem('cti_access_role', normalized); } catch (e) { /* storage unavailable */ }
    syncAccessShell();
    var access = getAccess();
    var route = currentRoute();
    if (access.allowedRoutes.indexOf(route) < 0) {
      navigate('home');
      return;
    }
    renderProcessBar();
    render(true);
  }

  /* ---------- DOM helpers ---------- */
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined || child === false) continue;
      parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return parent;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function replace(node, fragment) { clear(node); node.appendChild(fragment); }
  function humanise(value) { return String(value || '').replace(/[_-]+/g, ' ').trim(); }
  function capital(value) { var s = String(value || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
  function when(iso) {
    if (!iso) return '';
    if (typeof iso === 'number') return new Date(iso).toISOString().slice(0, 16).replace('T', ' ');
    return String(iso).slice(0, 16).replace('T', ' ');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function analyst() { return (document.getElementById('analyst-id').value || '').trim(); }
  function testMode() {
    var node = document.getElementById('test-mode');
    return Boolean(node && node.checked);
  }
  function journey() { return (state.view && state.view.journey) || null; }

  function statusMark(kind, label) {
    var known = ['pending', 'in-progress', 'committed', 'failed', 'provisional', 'reviewed', 'synthetic'];
    var mark = el('span', 'status ' + (known.indexOf(kind) >= 0 ? kind : 'pending'));
    add(mark, el('span', 'status-dot'), String(label || humanise(kind)));
    return mark;
  }
  function actorMark(actor) {
    var labels = { you: 'You decide', ai: 'Copilot', system: 'Automatic' };
    return el('span', 'actor ' + actor, labels[actor] || actor);
  }
  var STEP_MARK = { done: 'reviewed', you: 'in-progress', ai: 'in-progress', system: 'in-progress', failed: 'failed', closed: 'pending', skipped: 'pending', todo: 'pending', provisional: 'provisional', ready: 'pending' };
  function lifecycle(steps) {
    var list = el('ol', 'lifecycle');
    steps.forEach(function (step) {
      var li = el('li', 's-' + step.state);
      li.title = step.detail || humanise(step.state);
      add(li, statusMark(STEP_MARK[step.state] || 'pending', step.label));
      list.appendChild(li);
    });
    return list;
  }
  function artifactLink(relPath, label, inline) {
    var link = el('button', 'artifact-link' + (inline ? ' inline' : ''), label || relPath);
    link.type = 'button';
    link.addEventListener('click', function () { viewArtifact(relPath); });
    return link;
  }
  function linkButton(label, onClick) {
    var b = el('button', 'btn-link', label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function actButton(label, cls, onClick, needsAnalyst, blocked) {
    var b = el('button', cls + ' act', label);
    b.type = 'button';
    if (needsAnalyst) b.setAttribute('data-needs-analyst', '1');
    setBlocked(b, blocked);
    b.addEventListener('click', onClick);
    return b;
  }
  function setBlocked(b, blocked) {
    b.setAttribute('data-blocked', blocked ? '1' : '');
    b.disabled = state.busy || Boolean(blocked) || (b.getAttribute('data-needs-analyst') === '1' && !analyst());
  }
  function sectionHead(title, level, extra) {
    var head = el('div', 'section-head');
    add(head, el(level || 'h2', null, title), extra || null);
    return head;
  }
  function kv(pairs) {
    var dl = el('dl', 'kv');
    pairs.forEach(function (pair) {
      if (pair[1] === undefined || pair[1] === null || pair[1] === '') return;
      add(dl, el('dt', null, pair[0]));
      var dd = el('dd');
      add(dd, typeof pair[1] === 'string' || typeof pair[1] === 'number' ? String(pair[1]) : pair[1]);
      dl.appendChild(dd);
    });
    return dl;
  }
  function externalLink(url, label) {
    var a = el('a', null, label || url);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  /* Form fields keep their values across re-renders through state.drafts. */
  function bindDraft(input, key, fallback) {
    var has = Object.prototype.hasOwnProperty.call(state.drafts, key);
    if (input.type === 'checkbox') {
      input.checked = has ? state.drafts[key] === '1' : Boolean(fallback);
    } else {
      input.value = has ? state.drafts[key] : (fallback === undefined || fallback === null ? '' : fallback);
    }
    var save = function () { state.drafts[key] = input.type === 'checkbox' ? (input.checked ? '1' : '') : input.value; };
    input.addEventListener('input', save);
    input.addEventListener('change', save);
    return input;
  }
  function dropDrafts(prefix) {
    Object.keys(state.drafts).forEach(function (key) { if (key.indexOf(prefix) === 0) delete state.drafts[key]; });
  }
  var fieldSeq = 0;
  function field(label, input, wide) {
    var wrap = el('div', 'field' + (wide ? ' field-wide' : ''));
    input.id = input.id || 'f-' + (++fieldSeq);
    var lab = el('label', null, label);
    lab.htmlFor = input.id;
    add(wrap, lab, input);
    return wrap;
  }
  function selectInput(options, key, fallback) {
    var sel = el('select');
    options.forEach(function (opt) {
      var o = el('option', null, opt[1]);
      o.value = opt[0];
      sel.appendChild(o);
    });
    return bindDraft(sel, key, fallback || '');
  }
  function textInput(key, fallback, placeholder, multiline, rows) {
    var input = el(multiline ? 'textarea' : 'input');
    if (!multiline) input.type = 'text';
    if (multiline) input.rows = rows || 2;
    if (placeholder) input.placeholder = placeholder;
    return bindDraft(input, key, fallback);
  }

  /* ---------- Artefact & Source Inspector sheet ---------- */
  var sheetCopyText = '';
  var activeSourceRef = null;
  var sourceReqSeq = 0;

  function ensureRichViewer() {
    var sheet = document.getElementById('artifact-sheet');
    if (!sheet) return null;
    var rich = document.getElementById('viewer-rich');
    if (!rich) {
      rich = el('div', 'sheet-rich');
      rich.id = 'viewer-rich';
      rich.hidden = true;
      sheet.appendChild(rich);
    }
    return rich;
  }

  function openSheet(title, text, reading, heading) {
    activeSourceRef = null;
    sheetCopyText = String(text || '');
    document.getElementById('artifact-sheet').hidden = false;
    document.getElementById('sheet-backdrop').hidden = false;
    var h = document.getElementById('viewer-heading');
    if (h) h.textContent = heading || 'Artefact';
    document.getElementById('viewer-title').textContent = title;
    var rich = document.getElementById('viewer-rich');
    if (rich) rich.hidden = true;
    var pre = document.getElementById('viewer');
    pre.hidden = false;
    pre.textContent = text;
    pre.classList.toggle('reading', Boolean(reading));
  }

  function openRichSheet(heading, subtitle, bodyNode, copyText, preserveScroll) {
    sheetCopyText = String(copyText || '');
    document.getElementById('artifact-sheet').hidden = false;
    document.getElementById('sheet-backdrop').hidden = false;
    var h = document.getElementById('viewer-heading');
    if (h) h.textContent = heading || 'Source inspector';
    document.getElementById('viewer-title').textContent = subtitle || '';
    var pre = document.getElementById('viewer');
    pre.hidden = true;
    var rich = ensureRichViewer();
    if (!rich) return;
    var prevScroll = preserveScroll ? rich.scrollTop : 0;
    clear(rich);
    rich.appendChild(bodyNode);
    rich.hidden = false;
    if (preserveScroll) rich.scrollTop = prevScroll;
    else rich.scrollTop = 0;
  }

  function closeSheet() {
    activeSourceRef = null;
    document.getElementById('artifact-sheet').hidden = true;
    document.getElementById('sheet-backdrop').hidden = true;
  }

  function sourceVerdictMark(verdict) {
    var v = String(verdict || '').toLowerCase();
    var cls = v === 'relevant' ? 'covered'
      : v === 'partially-relevant' ? 'partial'
      : v === 'not-relevant' ? 'closed'
      : v ? 'attention' : 'unclear';
    return el('span', 'mark ' + cls, v ? capital(humanise(v)) : 'Pending');
  }

  function sourceStatusMark(status, obsCount) {
    var st = String(status || '').toLowerCase();
    if (st === 'assured') return el('span', 'mark done', 'Assured' + (obsCount ? ' · ' + plural(obsCount, 'quote') : ''));
    if (st === 'extracted') return el('span', 'mark covered', 'Quotes extracted' + (obsCount ? ' (' + obsCount + ')' : ''));
    if (st === 'admitted') return el('span', 'mark covered', 'Admitted');
    if (st === 'gap-logged') return el('span', 'mark partial', 'Gap logged');
    if (st === 'not-relevant') return el('span', 'mark closed', 'Not relevant');
    if (st === 'fetch-skipped' || st === 'fetch-failed' || st === 'extract-failed') return el('span', 'mark failed', capital(humanise(st)));
    return el('span', 'mark', capital(humanise(st || 'in-pipeline')));
  }

  function buildSourceCopyText(d) {
    var parts = [d.title || d.id];
    var meta = [d.publisher, d.publishedAt ? d.publishedAt.slice(0, 10) : '', d.url].filter(Boolean).join(' · ');
    if (meta) parts.push(meta);
    if (d.assurance && d.assurance.observations && d.assurance.observations.length) {
      parts.push('VERIFIED QUOTES (' + d.assurance.observations.length + ')\n' + d.assurance.observations.map(function (o) {
        return '• "' + o.quote + '"' + (o.irIds && o.irIds.length ? ' [' + o.irIds.join(', ') + ']' : '');
      }).join('\n'));
    }
    if (d.relevance) {
      parts.push('RELEVANCE (' + humanise(d.relevance.verdict) + ')\n' + (d.relevance.rationale || ''));
    }
    if (d.capture && (d.capture.text || d.capture.summary)) {
      parts.push('CAPTURED TEXT\n' + (d.capture.text || d.capture.summary));
    }
    return parts.join('\n\n');
  }

  function renderSourceInspectorBody(d) {
    var wrap = document.createDocumentFragment();
    var topMarks = el('div', 'si-badges');
    topMarks.appendChild(sourceStatusMark(d.status, d.assurance && d.assurance.observationCount));
    if (d.testMode) topMarks.appendChild(statusMark('synthetic', 'Test fixture'));
    if (d.discovery && d.discovery.tierLabel) topMarks.appendChild(el('span', 'meta', d.discovery.tierLabel));
    wrap.appendChild(topMarks);

    var facts = [
      d.publisher || '',
      d.publishedAt ? d.publishedAt.slice(0, 10) : '',
      d.capture && d.capture.charCount ? d.capture.charCount.toLocaleString() + ' chars' : '',
      d.discovery && typeof d.discovery.score === 'number' ? 'Seerist score ' + d.discovery.score : ''
    ].filter(Boolean);
    var metaLine = el('div', 'meta si-meta-line', facts.join(' · '));
    if (d.url && /^https?:\/\//i.test(d.url)) {
      if (facts.length) metaLine.appendChild(document.createTextNode(' · '));
      if (d.isSimulatedUrl) {
        metaLine.appendChild(el('span', 'mono', 'Simulated local fixture URL'));
      } else {
        metaLine.appendChild(externalLink(d.url, 'Open original page ↗'));
      }
    }
    wrap.appendChild(metaLine);

    if (d.discovery && d.discovery.matchedTerms && d.discovery.matchedTerms.length) {
      wrap.appendChild(el('p', 'meta si-terms', 'Matched search terms: ' + d.discovery.matchedTerms.join(', ')));
    }
    if (d.statusDetail && !d.relevance && !(d.capture && d.capture.failureReason)) {
      wrap.appendChild(el('p', 'meta', d.statusDetail));
    }

    /* 1. Verified verbatim quotes (Assurance) */
    var obs = (d.assurance && d.assurance.observations) || [];
    if (obs.length) {
      var qSec = el('section', 'si-sec');
      add(qSec, sectionHead('Verified verbatim quotes', 'h3', el('span', 'meta', plural(obs.length, 'exact quote'))));
      obs.forEach(function (o) {
        var card = el('div', 'si-card');
        if (o.quote) card.appendChild(el('blockquote', 'inspector-quote', '“' + o.quote + '”'));
        if (o.text && o.text !== o.quote) card.appendChild(el('p', 'si-note', o.text));
        var tags = [];
        if (o.attributedTo) tags.push('Attributed to ' + o.attributedTo);
        else if (o.attribution) tags.push(capital(humanise(o.attribution)) + ' attribution');
        if (o.claimKind) tags.push(capital(humanise(o.claimKind)));
        if (tags.length) card.appendChild(el('div', 'meta', tags.join(' · ')));
        if (o.irQuestions && o.irQuestions.length) {
          var irWrap = el('div', 'si-irs');
          o.irQuestions.forEach(function (ir) {
            var pill = el('span', 'si-ir', ir.irId + (ir.text ? ' · ' + (ir.text.length > 76 ? ir.text.slice(0, 73) + '…' : ir.text) : ''));
            if (ir.text) pill.title = ir.irId + ': ' + ir.text;
            irWrap.appendChild(pill);
          });
          card.appendChild(irWrap);
        }
        qSec.appendChild(card);
      });
      wrap.appendChild(qSec);
    }

    /* 2. Copilot Question-Relevance Screening */
    var relSec = el('section', 'si-sec');
    if (d.relevance) {
      var relRight = el('span', 'si-head-right');
      relRight.appendChild(sourceVerdictMark(d.relevance.verdict));
      if (d.relevance.model) relRight.appendChild(el('span', 'meta', d.relevance.model));
      add(relSec, sectionHead('Relevance screening', 'h3', relRight));
      if (d.relevance.rationale) relSec.appendChild(el('p', 'prose si-rationale', d.relevance.rationale));
      if (d.relevance.support && d.relevance.support.length) {
        var supWrap = el('div', 'si-support');
        d.relevance.support.forEach(function (s) {
          var item = el('div', 'si-card');
          if (s.quote) item.appendChild(el('blockquote', 'inspector-quote', '“' + s.quote + '”'));
          if (s.relationToQuestion) item.appendChild(el('p', 'meta', s.relationToQuestion));
          supWrap.appendChild(item);
        });
        relSec.appendChild(supWrap);
      }
      if (d.relevance.limitations && d.relevance.limitations.length) {
        var limDet = el('details', 'drawer si-details');
        add(limDet, el('summary', null, 'Screening caveats (' + d.relevance.limitations.length + ')'));
        var limUl = el('ul', 'bullets');
        d.relevance.limitations.forEach(function (l) { limUl.appendChild(el('li', 'meta', l)); });
        limDet.appendChild(limUl);
        relSec.appendChild(limDet);
      }
      wrap.appendChild(relSec);
    } else if (d.capture && d.capture.state === 'captured') {
      add(relSec, sectionHead('Relevance screening', 'h3', el('span', 'meta', 'Pending')),
        el('p', 'meta', 'Captured text is queued for Copilot question-relevance screening. This drawer updates automatically.'));
      wrap.appendChild(relSec);
    }

    /* 3. Captured Source Text */
    var txtSec = el('section', 'si-sec');
    var cap = d.capture || {};
    var capMeta = cap.state === 'captured' ? (cap.charCount ? cap.charCount.toLocaleString() + ' chars' : 'Full text')
      : cap.state === 'summary-only' ? 'Summary only'
      : cap.state === 'failed' ? 'Capture failed' : 'Queued';
    add(txtSec, sectionHead('Captured source text', 'h3', el('span', 'meta', capMeta)));
    if (cap.failureReason) {
      txtSec.appendChild(el('p', 'meta fail', 'Fetch skipped or failed: ' + cap.failureReason));
    }
    if (cap.summary) {
      var sumBox = el('div', 'si-summary');
      add(sumBox, el('div', 'form-label', 'Summary'), el('p', 'prose', cap.summary));
      txtSec.appendChild(sumBox);
    }
    if (cap.text) {
      var articleBox = el('div', 'si-article-body');
      String(cap.text).split(/\n{2,}/).forEach(function (para) {
        var clean = para.trim();
        if (clean) articleBox.appendChild(el('p', 'si-para', clean));
      });
      txtSec.appendChild(articleBox);
    } else if (!cap.summary && !cap.failureReason) {
      txtSec.appendChild(el('p', 'meta', 'Waiting for article text capture… Keep this drawer open to watch text, relevance rationale, and verified quotes arrive live.'));
    }
    wrap.appendChild(txtSec);
    return wrap;
  }

  function fetchAndRenderSourceInspector(ref, silentRefresh) {
    if (!ref || (!ref.id && !ref.url)) return;
    var reqId = ++sourceReqSeq;
    var targetRun = ref.runId || state.runId;
    if (!silentRefresh) {
      var loadingFrag = document.createDocumentFragment();
      loadingFrag.appendChild(el('p', 'meta', 'Loading captured source, relevance screening, and verified quotes…'));
      openRichSheet('Source inspector', ref.title || ref.id || ref.url, loadingFrag, '', false);
    }
    activeSourceRef = { runId: targetRun, id: ref.id || '', url: ref.url || '', title: ref.title || '' };
    var qs = 'run=' + encodeURIComponent(targetRun)
      + (ref.id ? '&id=' + encodeURIComponent(ref.id) : '')
      + (ref.url ? '&url=' + encodeURIComponent(ref.url) : '');
    return fetch('/api/source?' + qs, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('Source details are not recorded yet (' + res.status + ').');
      return res.json();
    }).then(function (data) {
      if (reqId !== sourceReqSeq || !activeSourceRef) return;
      var savedRef = activeSourceRef;
      openRichSheet('Source inspector', data.title || savedRef.title || savedRef.id, renderSourceInspectorBody(data), buildSourceCopyText(data), Boolean(silentRefresh));
      activeSourceRef = savedRef;
    }).catch(function (err) {
      if (reqId !== sourceReqSeq || silentRefresh) return;
      var savedRef = activeSourceRef;
      var errFrag = document.createDocumentFragment();
      errFrag.appendChild(el('p', 'meta', err.message));
      openRichSheet('Source inspector', (savedRef && (savedRef.title || savedRef.id)) || 'Source', errFrag, err.message, false);
      activeSourceRef = savedRef;
    });
  }

  function openSourceInspector(ref) {
    return fetchAndRenderSourceInspector(ref, false);
  }
  function viewArtifact(relPath) {
    openSheet(state.runId + ' / ' + relPath, 'Loading…');
    fetch('/api/artifact?run=' + encodeURIComponent(state.runId) + '&path=' + encodeURIComponent(relPath)).then(function (res) {
      if (!res.ok) throw new Error('Not available (' + res.status + ')');
      return res.text();
    }).then(function (text) {
      var pretty = text;
      try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch (e) { /* not JSON */ }
      document.getElementById('viewer').textContent = pretty;
    }).catch(function (err) { document.getElementById('viewer').textContent = err.message; });
  }

  /* ---------- Actions ---------- */
  var ACTION_TITLES = {
    'approve-intent': 'Approving research plan',
    'run-pipeline': 'Starting automated memo pipeline',
    'resume-pipeline': 'Resuming automated memo pipeline',
    'approve-and-publish': 'Publishing memo',
    'record-memo-review': 'Recording editorial feedback',
    'start-memo-revision': 'Running editorial revision',
    'resume-memo-revision': 'Resuming editorial revision',
    'discover-seerist': 'Collecting Seerist leads',
    'save-copilot-settings': 'Saving workflow models',
    'run-next': 'Checking next step'
  };
  function readStepFields(text) {
    var fields = {};
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var match = /^([A-Z][A-Za-z ]+):\s*(.+)/.exec(line.trim());
      if (match) fields[match[1]] = match[2].trim();
    });
    return fields;
  }
  function describeStep(step) {
    var script = (/npm run (\S+)/.exec(step.command || '') || /^(\S+:\S+)/.exec(step.command || '') || [])[1] || 'workflow step';
    var f = readStepFields(step.stdout);
    var reused = /reused existing/.test(step.command || '');
    var map = {
      'approve:scope': ['Scope approved', f['Approved by'] ? 'Approved by ' + f['Approved by'] : ''],
      'approve:question': ['Research question approved', f['Approved by'] ? 'Approved by ' + f['Approved by'] : ''],
      'approve:requirements': ['Information requirements approved', f['Requirements'] ? f['Requirements'] + ' requirements' : ''],
      'discover:seerist': ['Seerist leads collected', (f['Candidates'] || '0') + ' ranked leads from ' + (f['API calls'] || '0') + ' API calls'],
      'intake:seerist': [reused ? 'Lead already classified' : 'Lead classified', reused ? 'Reused the existing record' : humanise(f['Role']) + ' → ' + humanise(f['Route'])],
      'canonicalize:source': ['Article text prepared', f['Segments'] ? f['Segments'] + ' anchored text segments' : ''],
      'prepare:question-relevance': ['Relevance check prepared', 'Next: run Copilot relevance'],
      'review:evidence': ['Admission decision recorded', humanise(f['Decision']) + (f['Reviewer'] ? ' by ' + f['Reviewer'] : '')],
      'check:ai-answer': ['AI answer checked', f['Quotes'] ? 'All ' + f['Quotes'] + ' quotes matched the source exactly' : ''],
      'record:question-relevance': ['AI relevance check recorded', f['Verdict'] ? 'Verdict: ' + humanise(f['Verdict']) : ''],
      'record:assurance-review': ['Source review recorded', humanise(f['Review status']) + (f['Verdicts'] ? ' · ' + f['Verdicts'] + ' verdicts' : '')],
      'assemble:assurance': ['Source note assembled', (f['In-scope observations'] ? f['In-scope observations'] + ' in-scope observations' : '') + (f['Gaps'] ? ' · ' + f['Gaps'] + ' gaps' : '')],
      'measure:assurance': ['Assurance measured', 'Support failure rate ' + (f['Support failure rate'] || 'n/a')],
      'adjudication:record': ['Adjudication recorded', (f['Accepted'] || '0') + ' accepted · ' + (f['Contested'] || '0') + ' contested · ' + (f['Rejected'] || '0') + ' rejected'],
      'prepare:key-judgements': ['Key-judgement selection prepared', 'Next: run Copilot selection'],
      'prepare:assurance-extract': ['Extraction prepared', 'Next: run Copilot extraction'],
      'record:assurance-extract': ['AI extraction recorded', (f['Observations'] ? f['Observations'] + ' observations' : humanise(f['Status']))],
      'prepare:assurance-review': ['Review package prepared', f['Observations'] ? f['Observations'] + ' observations for your review' : ''],
      'prepare:synthesis-build': ['Synthesis Build prepared', (f['Source notes'] ? f['Source notes'] + ' source notes · ' : '') + 'Next: run Copilot Build'],
      'record:synthesis-build': ['AI Build recorded', f['Claims'] ? f['Claims'] + ' claims' : ''],
      'prepare:synthesis-challenge': ['Challenge prepared', 'Next: run Copilot Challenge'],
      'record:synthesis-challenge': ['AI Challenge recorded', (f['Challenges raised'] ? f['Challenges raised'] + ' challenges raised' : '') + ' · Next: your adjudication'],
      'record:key-judgements': ['AI key judgements recorded', (f['Selected'] || '0') + ' selected · ' + (f['Omitted'] || '0') + ' omitted'],
      'prepare:memo-writer': ['Memo writer prepared', 'Next: run Copilot memo writing'],
      'record:memo-writer': ['Memo committed', (f['Key judgments'] ? f['Key judgments'] + ' key judgements' : '') + (f['Publication'] ? ' · publication ' + f['Publication'] : '')],
      'run:next': ['Next step checked', '']
    };
    var entry = map[script] || [capital(humanise(script)), ''];
    var output = f['Output'] || '';
    var prefix = 'runs/' + state.runId + '/';
    return { title: entry[0], detail: entry[1], relPath: output.indexOf(prefix) === 0 ? output.slice(prefix.length) : '' };
  }
  function friendlyError(text) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var hit = lines.filter(function (l) { return /failed|rejected|error|invalid|not configured|required/i.test(l) && l.indexOf('>') !== 0; });
    return (hit[hit.length - 1] || lines[lines.length - 1] || 'The step failed.').replace(/^Error:\s*/, '');
  }
  var activityTimer = null;
  function showActivity(title, data, running, requestError) {
    var box = document.getElementById('activity');
    clear(box);
    box.hidden = false;
    window.clearTimeout(activityTimer);
    var ok = !running && !requestError && data && data.ok;
    box.className = 'activity' + (!running && !ok ? ' fail' : '');
    var head = el('div', 'activity-head');
    add(head, statusMark(running ? 'in-progress' : ok ? 'reviewed' : 'failed', title + (running ? ' — working, this can take a minute' : ok ? ' — done' : ' — stopped')));
    if (!running) add(head, linkButton('Dismiss', function () { box.hidden = true; }));
    box.appendChild(head);
    if (running) return;
    if (data && data.message) add(box, el('p', 'meta prose', data.message));
    var steps = (data && data.steps) || [];
    if (steps.length) {
      var list = el('ol', 'action-steps');
      steps.forEach(function (step) {
        var info = describeStep(step);
        var li = el('li', 'action-step');
        add(li, statusMark(step.ok ? 'reviewed' : 'failed', info.title));
        if (step.ok && info.detail) add(li, el('div', 'meta', info.detail));
        if (!step.ok) add(li, el('div', 'meta fail', friendlyError(step.stderr || step.stdout)));
        list.appendChild(li);
      });
      box.appendChild(list);
    }
    if (!ok && (requestError || (!steps.length && data && data.error))) add(box, el('div', 'meta fail', requestError || data.error));
    var raw = [];
    steps.forEach(function (step) {
      raw.push('> ' + step.command + ' (exit ' + step.exitCode + ')');
      if (step.stdout) raw.push(step.stdout);
      if (step.stderr) raw.push(step.stderr);
    });
    if (raw.length) {
      var log = el('details', 'action-log');
      add(log, el('summary', null, 'Technical log'), el('pre', null, raw.join('\n')));
      box.appendChild(log);
    }
    if (ok) activityTimer = window.setTimeout(function () { if (!box.matches(':hover')) box.hidden = true; }, 12000);
  }
  function setBusy(busy) {
    state.busy = busy;
    document.querySelectorAll('button.act').forEach(function (b) { setBlocked(b, b.getAttribute('data-blocked') === '1'); });
    updateModelControls();
  }
  function postAction(payload, label) {
    if (state.busy) return Promise.resolve(null);
    if (payload && payload.testMode === undefined && testMode() &&
        (payload.action === 'approve-intent' || payload.action === 'run-pipeline' ||
         payload.action === 'resume-pipeline' || payload.action === 'discover-seerist')) {
      payload.testMode = true;
    }
    var title = label || ACTION_TITLES[payload.action] || 'Workflow action';
    setBusy(true);
    showActivity(title, null, true);
    return fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json();
    }).then(function (data) {
      data = data || {};
      showActivity(title, data, false);
      state.recent.unshift({ at: new Date().toISOString(), title: title, ok: Boolean(data.ok) });
      state.recent = state.recent.slice(0, 6);
      return data;
    }).catch(function (err) {
      showActivity(title, {}, false, 'Request failed: ' + (err.message || err));
      return { ok: false };
    }).then(function (data) {
      setBusy(false);
      state.lastText = '';
      return refresh().then(function () { return data; });
    });
  }

  /* ---------- Navigation ---------- */
  var ROUTES = {
    'home': { pane: 'now' },
    'new': { pane: 'brief', title: 'New analysis', sub: 'Approve a research plan once; collection, quote verification and memo drafting run automatically.' },
    'intent': { pane: 'brief', title: 'Approved research plan', run: true },
    'analysis/evidence': { pane: 'memo', title: 'Memo', run: true },
    'analysis/findings': { pane: 'memo', title: 'Memo', run: true },
    'review': { pane: 'memo', title: 'Memo', run: true },
    'output': { pane: 'memo', title: 'Memo', run: true },
    'audit': { pane: 'audit', title: 'Audit', run: true },
    'settings': { pane: 'settings', title: 'Settings', sub: 'Workflow models, keys and connections. Model choices are shared across analyses in this run folder.' }
  };
  var TAB_ROUTE = { now: 'home', brief: 'intent', sources: 'review', synthesis: 'review', memo: 'review', audit: 'audit' };
  function parseSettingsSubtab(rawHash) {
    var raw = String(rawHash || '').replace(/^#\/?/, '');
    if (raw === 'settings') return 'models';
    if (raw.indexOf('settings/') === 0) {
      var sub = raw.slice('settings/'.length);
      if (SETTINGS_TABS.indexOf(sub) >= 0) return sub;
    }
    return '';
  }
  function currentRoute() {
    var raw = (window.location.hash || '').replace(/^#\/?/, '');
    if (raw === 'settings' || raw.indexOf('settings/') === 0) return 'settings';
    return ROUTES[raw] ? raw : 'home';
  }
  function syncSettingsTabs() {
    var active = SETTINGS_TABS.indexOf(state.settingsTab) >= 0 ? state.settingsTab : 'models';
    state.settingsTab = active;
    SETTINGS_TABS.forEach(function (key) {
      var btn = document.getElementById('settings-tab-' + key);
      if (!btn) return;
      var selected = key === active;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      btn.setAttribute('tabindex', selected ? '0' : '-1');
    });
    var modelPanel = document.getElementById('model-settings');
    var intPanel = document.getElementById('integration-settings');
    if (modelPanel) modelPanel.hidden = active !== 'models';
    if (intPanel) {
      intPanel.hidden = active === 'models';
      intPanel.setAttribute('aria-labelledby', 'settings-tab-' + active);
    }
  }
  function setSettingsTab(key, focusTab) {
    if (SETTINGS_TABS.indexOf(key) < 0) return;
    state.settingsTab = key;
    syncSettingsTabs();
    if (focusTab) {
      var btn = document.getElementById('settings-tab-' + key);
      if (btn && btn.focus) btn.focus();
    }
    if (panes.settings) panes.settings(true);
    var nextHash = key === 'models' ? '#/settings' : '#/settings/' + key;
    if (currentRoute() === 'settings' && window.location && window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
  }
  function applyRoute() {
    var access = getAccess();
    var route = currentRoute();
    if (access.allowedRoutes.indexOf(route) < 0) {
      route = 'home';
      if (window.location && window.location.hash !== '#/home') {
        window.location.hash = '#/home';
        return;
      }
    }
    syncAccessShell(route);
    var previous = state.route;
    state.route = route;
    state.newMode = route === 'new';
    if (route !== 'new' && route !== 'intent') state.draft = false;
    state.tab = ROUTES[route].pane;
    if (route === 'settings') {
      var sub = parseSettingsSubtab(window.location.hash);
      state.settingsTab = sub || state.settingsTab || 'models';
      syncSettingsTabs();
    }
    TABS.forEach(function (name) {
      var node = document.getElementById('pane-' + name);
      if (node) node.hidden = name !== state.tab;
    });
    var onMemo = state.tab === 'memo' || route === 'intent';
    document.getElementById('nav-home').setAttribute('aria-current', route === 'home' ? 'page' : 'false');
    var navReview = document.getElementById('nav-review');
    if (navReview) navReview.setAttribute('aria-current', onMemo ? 'page' : 'false');
    document.getElementById('nav-audit').setAttribute('aria-current', route === 'audit' ? 'page' : 'false');
    document.getElementById('nav-settings').setAttribute('aria-current', route === 'settings' ? 'page' : 'false');
    if (route === 'new' && previous !== 'new' && window.CTI.startNew) window.CTI.startNew();
    if (route === 'settings' && !state.catalogLoaded && !state.modelLoading) {
      if (state.settingsLoaded) loadModels();
      else loadSavedModel().then(function () { if (state.settingsLoaded) loadModels(); });
    }
    if (route === 'settings' && panes.settings) panes.settings();
    renderProcessBar();
    render(true);
    var target = state.pendingScroll;
    state.pendingScroll = null;
    window.requestAnimationFrame(function () {
      var id = target && (target.row ? 'src-' + target.row : target.round ? 'round-' + target.round : target.focus ? 'focus-' + target.focus : '');
      var node = id ? document.getElementById(id) : null;
      if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else if (previous !== route) window.scrollTo({ top: 0 });
    });
  }
  function navigate(route, target) {
    state.pendingScroll = target || null;
    if (currentRoute() === route && (window.location.hash || '') === '#/' + route) return applyRoute();
    window.location.hash = '#/' + route;
  }
  function go(target) {
    if (!target) return;
    if (target.row) { state.expanded[target.row] = true; state.sourceFilter = 'all'; state.selectedSource = target.row; }
    if (target.round) state.openRounds[target.round] = true;
    navigate(TAB_ROUTE[target.tab || 'now'] || 'home', target);
  }
  function selectTab(tab) { go({ tab: tab }); }
  function switchRun(runId) {
    if (!runId || runId === state.runId) return;
    state.runId = runId;
    state.lastText = '';
    state.expanded = {};
    state.openRounds = {};
    state.sourceFilter = '';
    var url = new URL(window.location.href);
    url.searchParams.set('run', runId);
    window.history.replaceState({}, '', url.toString());
    document.title = 'CTI workbench: ' + runId;
    refresh();
  }

  /* ---------- Top-level 7-step process bar and run header ---------- */
  var PROCESS_STEPS = [
    { id: 'draft-plan', label: 'Draft plan', actor: 'AI', stageId: 'research-question' },
    { id: 'approve-plan', label: 'Approve plan', actor: 'You', stageId: '' },
    { id: 'collect-screen', label: 'Collect & screen', actor: 'AI + Auto', stageId: 'relevance' },
    { id: 'extract-verify', label: 'Extract & verify', actor: 'AI + Auto', stageId: 'extract' },
    { id: 'synthesise', label: 'Synthesise & challenge', actor: 'AI', stageId: 'challenge' },
    { id: 'write-memo', label: 'Write memo', actor: 'AI', stageId: 'memo-writer' },
    { id: 'review-publish', label: 'Review & publish', actor: 'You', stageId: '' }
  ];
  var PIPELINE_STEP_INDEX = {
    starting: 2, discovery: 2, collection: 2, collect: 2, relevance: 2,
    extract: 3, evidence: 3, assurance: 3, assure: 3,
    synthesis: 4, synthesize: 4, build: 4, challenge: 4, adjudication: 4, adjudicate: 4,
    memo: 5, draft: 5, 'key-judgements': 5, 'memo-writer': 5,
    complete: 6, completed: 6
  };
  function stageModelLabel(stageId) {
    if (stageId && state.stageModels && state.stageModels[stageId] && state.stageModels[stageId].model) {
      return state.stageModels[stageId].model;
    }
    return state.copilotModel || '';
  }
  function computeProcessSteps() {
    var access = getAccess();
    if (!access.canViewPipelineRuns) return { visible: false, slim: false, steps: [], live: null };
    var route = state.route || currentRoute();
    var visible = route === 'new' || route === 'intent' || state.tab === 'memo';
    if (!visible) return { visible: false, slim: false, steps: [], live: null };

    if (route === 'new') {
      var na = state.newAnalysis || {};
      var planModel = na.model || stageModelLabel('research-question');
      var newSteps = PROCESS_STEPS.map(function (def, idx) {
        var st = 'upcoming';
        var actorText = def.actor;
        if (na.approving) {
          if (idx === 0) { st = 'done'; actorText = 'Drafted'; }
          else if (idx === 1) { st = 'working'; actorText = 'Locking plan'; }
        } else if (na.generating) {
          if (idx === 0) { st = 'working'; actorText = 'AI working'; }
        } else if (na.draftReady) {
          if (idx === 0) { st = 'done'; actorText = 'Drafted'; }
          else if (idx === 1) { st = 'human'; actorText = 'Your review'; }
        } else if (idx === 0) {
          st = 'current';
          actorText = 'AI ready';
        }
        return { id: def.id, num: idx + 1, label: def.label, state: st, actorText: actorText };
      });
      var newLive = null;
      if (na.generating) {
        newLive = {
          kind: 'working',
          tag: 'Copilot working' + (planModel ? ' · ' + planModel : ''),
          detail: 'Turning your thesis into focused research questions and Seerist searches…',
          meta: ''
        };
      } else if (na.approving) {
        newLive = {
          kind: 'working',
          tag: 'Starting pipeline',
          detail: 'Locking approved research plan and launching automated source collection…',
          meta: ''
        };
      }
      return { visible: true, slim: !newLive, steps: newSteps, live: newLive };
    }

    var j = journey();
    var v = state.view || {};
    var pipe = v.pipeline || null;
    var pStat = pipe ? (pipe.status || (pipe.state === 'memo-review' ? 'ready-for-review' : pipe.state) || '') : '';
    var rawStage = pipe ? String(pipe.currentStage || pipe.stage || pipe.phase || '').trim() : '';
    var pMsg = pipe ? (pipe.message || pipe.stageDetail || pipe.detail || '') : '';
    var mr = v.memoReview || null;
    var memo = j && j.memo;
    var intentDone = Boolean(j && j.brief && j.brief.scope && j.brief.question && j.brief.requirements && j.brief.requirements.length);
    var hasDraftBrief = Boolean(j && j.brief && (j.brief.question || (j.brief.requirements && j.brief.requirements.length)));
    var published = Boolean((mr && mr.publishedArtifactRef) || (memo && memo.gate && memo.gate.status === 'published'));
    var running = Boolean(pipe && (pipe.workerActive || pStat === 'running'));
    var failed = Boolean(pipe && (pStat === 'failed' || pStat === 'interrupted'));

    if (!intentDone) {
      var preSteps = PROCESS_STEPS.map(function (def, idx) {
        var st = 'upcoming';
        var actorText = def.actor;
        if (hasDraftBrief) {
          if (idx === 0) { st = 'done'; actorText = 'Drafted'; }
          else if (idx === 1) { st = 'human'; actorText = 'Your review'; }
        } else if (idx === 0) {
          st = 'current';
          actorText = 'AI ready';
        }
        return { id: def.id, num: idx + 1, label: def.label, state: st, actorText: actorText };
      });
      return { visible: true, slim: true, steps: preSteps, live: null };
    }

    if (memo) {
      var memoSteps = PROCESS_STEPS.map(function (def, idx) {
        if (idx < 6) return { id: def.id, num: idx + 1, label: def.label, state: 'done', actorText: 'Done' };
        if (published) {
          return { id: def.id, num: 7, label: 'Published', state: 'published', actorText: 'Complete' };
        }
        return { id: def.id, num: 7, label: def.label, state: 'human', actorText: 'Your review' };
      });
      return { visible: true, slim: true, steps: memoSteps, live: null };
    }

    var activeIdx = rawStage in PIPELINE_STEP_INDEX ? PIPELINE_STEP_INDEX[rawStage] : -1;
    if (activeIdx < 2) {
      if (j && j.rounds && j.rounds.length) activeIdx = 4;
      else if (j && j.sources && j.sources.some(function (s) { return s.review || s.extraction; })) activeIdx = 3;
      else activeIdx = 2;
    }
    if (activeIdx > 5 && !memo) activeIdx = 5;

    var isAutoSubstage = rawStage === 'discovery' || rawStage === 'collection' || rawStage === 'collect' || rawStage === 'assurance' || rawStage === 'assure' || rawStage === 'starting';
    var activeStageModelId = rawStage === 'relevance' ? 'relevance'
      : rawStage === 'extract' || rawStage === 'evidence' ? 'extract'
      : rawStage === 'build' || rawStage === 'synthesis' || rawStage === 'synthesize' ? 'build'
      : rawStage === 'challenge' || rawStage === 'adjudication' || rawStage === 'adjudicate' ? 'challenge'
      : rawStage === 'memo' || rawStage === 'draft' || rawStage === 'memo-writer' ? 'memo-writer'
      : PROCESS_STEPS[activeIdx].stageId;
    var activeModel = !isAutoSubstage ? stageModelLabel(activeStageModelId) : '';

    var runSteps = PROCESS_STEPS.map(function (def, idx) {
      if (idx < activeIdx) return { id: def.id, num: idx + 1, label: def.label, state: 'done', actorText: 'Done' };
      if (idx > activeIdx) return { id: def.id, num: idx + 1, label: def.label, state: 'upcoming', actorText: def.actor };
      if (failed) return { id: def.id, num: idx + 1, label: def.label, state: 'failed', actorText: pStat === 'interrupted' ? 'Interrupted' : 'Paused' };
      if (running) return { id: def.id, num: idx + 1, label: def.label, state: 'working', actorText: isAutoSubstage ? 'Auto running' : 'AI working' };
      return { id: def.id, num: idx + 1, label: def.label, state: 'human', actorText: 'Ready to run' };
    });

    var counts = (pipe && pipe.counts) || v.counts || {};
    var countBits = [];
    var leads = counts.leads !== undefined ? counts.leads : counts.discoveredCandidates;
    var captured = counts.capturedSources !== undefined ? counts.capturedSources
      : (counts.seeristAnalysisFound !== undefined || counts.externalArticlesCaptured !== undefined)
        ? ((counts.seeristAnalysisFound || 0) + (counts.externalArticlesCaptured || 0)) : undefined;
    var assured = counts.assuredSources !== undefined ? counts.assuredSources : counts.sourcesAssured;
    var claims = counts.claims !== undefined ? counts.claims : counts.claimsBuilt;
    if (leads) countBits.push(leads + ' leads');
    if (captured) countBits.push(captured + ' captured');
    if (assured) countBits.push(assured + ' assured');
    if (claims) countBits.push(claims + ' claims');

    var runLive = null;
    var cardHandlesLive = Boolean(panes.memo && state.tab === 'memo');
    if (!cardHandlesLive && running) {
      runLive = {
        kind: 'working',
        tag: (isAutoSubstage ? 'Automatic collection' : 'Copilot working') + (activeModel ? ' · ' + activeModel : ''),
        detail: pMsg || ('Running ' + PROCESS_STEPS[activeIdx].label.toLowerCase() + '…'),
        meta: countBits.join(' · ')
      };
    } else if (!cardHandlesLive && failed) {
      runLive = {
        kind: 'failed',
        tag: pStat === 'interrupted' ? 'Pipeline interrupted' : 'Pipeline paused',
        detail: (pipe && pipe.error) || pMsg || 'Resume the automated pipeline from Memo.',
        meta: countBits.join(' · ')
      };
    }
    return { visible: true, slim: !runLive, steps: runSteps, live: runLive };
  }
  function renderProcessBar() {
    var bar = document.getElementById('process-bar');
    if (!bar) return;
    var model = computeProcessSteps();
    if (!model.visible) {
      bar.hidden = true;
      clear(bar);
      return;
    }
    bar.hidden = false;
    bar.classList.toggle('is-slim', Boolean(model.slim));
    var inner = el('div', 'process-bar-inner');
    var track = el('ol', 'process-track');
    model.steps.forEach(function (step, idx) {
      var cls = 'process-step is-' + (step.state === 'published' ? 'done is-published'
        : step.state === 'working' ? 'active is-working'
        : step.state === 'human' ? 'active is-human'
        : step.state);
      var li = el('li', cls);
      li.setAttribute('data-step', step.id);
      if (step.state === 'working' || step.state === 'human' || step.state === 'current' || step.state === 'failed') {
        li.setAttribute('aria-current', 'step');
      }
      var marker = step.state === 'done' || step.state === 'published' ? '✓'
        : step.state === 'failed' ? '!' : String(step.num);
      var nodeRow = el('div', 'process-node-row');
      nodeRow.appendChild(el('span', 'process-node', marker));
      if (idx < model.steps.length - 1) nodeRow.appendChild(el('span', 'process-line'));
      add(li, nodeRow, el('span', 'process-label', step.label), el('span', 'process-actor', step.actorText));
      track.appendChild(li);
    });
    inner.appendChild(track);
    if (model.live) {
      var live = el('div', 'process-live is-' + model.live.kind);
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      var main = el('div', 'process-live-main');
      add(main, el('span', 'process-live-dot'), el('strong', 'process-live-tag', model.live.tag), el('span', 'process-live-detail', model.live.detail));
      live.appendChild(main);
      if (model.live.meta) live.appendChild(el('span', 'process-live-meta figures', model.live.meta));
      inner.appendChild(live);
    }
    var frag = document.createDocumentFragment();
    frag.appendChild(inner);
    replace(bar, frag);
  }
  function renderHead() {
    var j = journey();
    var route = state.route || currentRoute();
    var def = ROUTES[route];
    var head = document.createDocumentFragment();
    var headEl = document.getElementById('run-head');
    if (route === 'home' || route === 'new' || route === 'settings') {
      if (headEl) headEl.classList.remove('is-review-compact');
      return replace(headEl, head);
    }
    var access = getAccess();
    var mr = state.view && state.view.memoReview;
    var isPublished = Boolean(
      (mr && mr.publishedArtifactRef) ||
      (j && j.memo && j.memo.gate && j.memo.gate.status === 'published')
    );
    if (!access.canViewUnpublished && (!j || !j.memo || !isPublished)) {
      if (headEl) headEl.classList.remove('is-review-compact');
      return replace(headEl, head);
    }
    var scope = j && j.brief.scope;
    var q = j && j.brief.question;
    var intentDone = Boolean(j && j.brief && j.brief.scope && j.brief.question && j.brief.requirements && j.brief.requirements.length);
    var inPipelineStage = state.tab === 'memo' && Boolean(j && !j.memo);
    var inMemoReview = state.tab === 'memo' && Boolean(j && j.memo);
    if (headEl) headEl.classList.toggle('is-review-compact', Boolean(inMemoReview));
    if (inMemoReview) {
      var hasQ = Boolean(q && q.question);
      var hasPlan = Boolean(intentDone && access.canViewUnpublished);
      if (hasQ || hasPlan) {
        var strip = el('div', 'review-head-strip');
        if (hasQ) {
          var qEl = el('p', 'review-head-q', q.question);
          qEl.title = q.question;
          strip.appendChild(qEl);
        }
        if (hasPlan) {
          var planBtn = linkButton('Approved plan', function () { navigate('intent'); });
          planBtn.className = 'btn-link review-head-action';
          strip.appendChild(planBtn);
        }
        head.appendChild(strip);
      }
      return replace(headEl, head);
    }
    var title = el('div', 'page-head' + (inPipelineStage ? ' pipeline-page-head' : ''));
    var headingText = (inPipelineStage && q && q.question) ? q.question : def.title;
    add(title, el('h2', inPipelineStage ? 'pipeline-question-title' : null, headingText));
    if (def.sub) add(title, el('div', 'meta', def.sub));
    if (def.run) {
      var metaRow = el('div', 'meta run-meta-row');
      var homeLinkFull = el('a', 'meta-link', 'Analyses');
      homeLinkFull.href = '#/home';
      metaRow.appendChild(homeLinkFull);
      var bits = ['Analysis ' + state.runId];
      if (scope) bits.push((scope.geographies || []).join(', '), (scope.from || '').slice(0, 10) + ' – ' + (scope.to || '').slice(0, 10), scope.audience);
      add(metaRow, ' · ' + bits.filter(Boolean).join(' · '));
      if (route === 'intent') {
        add(metaRow, ' · ', linkButton('Open Memo', function () { navigate('review'); }));
      } else if (intentDone && state.tab === 'memo') {
        add(metaRow, ' · ', linkButton('Approved plan', function () { navigate('intent'); }));
      }
      title.appendChild(metaRow);
    }
    head.appendChild(title);
    if (def.run && j && !inPipelineStage) {
      add(head, el('p', 'question-line', q ? q.question : 'No approved question yet'));
    }
    replace(document.getElementById('run-head'), head);
  }
  function renderCounts() {}

  /* ---------- Briefings desk & archive (#/home) ---------- */
  function isReadyStatus(st) {
    return st === 'review' || st === 'ready-for-review';
  }
  function isApprovedStatus(st) {
    return st === 'intent-approved' || st === 'approved';
  }
  function isDraftStatus(st) {
    return !st || st === 'empty' || st === 'draft';
  }
  function isMemoRun(r) {
    return Boolean(r && (r.hasMemo || r.status === 'published' || isReadyStatus(r.status) || r.memoId));
  }
  function runStatusMark(r) {
    var st = r.status || 'empty';
    if (st === 'published') return el('span', 'mark done', 'Published');
    if (isReadyStatus(st)) return el('span', 'mark ready', 'Ready for review');
    if (st === 'running') return el('span', 'ai-mark', 'Running pipeline');
    if (st === 'interrupted') return el('span', 'mark attention', 'Interrupted');
    if (st === 'failed') return el('span', 'mark failed', 'Failed');
    if (st === 'in-progress') return el('span', 'mark attention', 'In progress');
    if (isApprovedStatus(st)) return el('span', 'mark attention', 'Plan approved');
    return el('span', 'mark', 'Draft');
  }
  function svgIcon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'desk-icon');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var paths = {
      search: ['M7.25 12.25a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z', 'M13.75 13.75 10.8 10.8'],
      plus: ['M8 3.25v9.5', 'M3.25 8h9.5'],
      arrow: ['M3.25 8h9.5', 'M9 4.25 12.75 8 9 11.75'],
      close: ['M4.25 4.25 11.75 11.75', 'M11.75 4.25 4.25 11.75']
    }[name] || [];
    paths.forEach(function (d) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }
  function formatShortDate(raw) {
    if (!raw) return '';
    var d = typeof raw === 'number' ? new Date(raw) : new Date(raw);
    if (isNaN(d.getTime())) return String(raw).slice(0, 10);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function formatTimeWindow(win) {
    if (!win || (!win.from && !win.to)) return '';
    if (win.from && win.to) return win.from + ' – ' + win.to;
    return win.from || win.to;
  }
  function deliverableLabel(type) {
    var val = String(type || '').toLowerCase();
    if (val === 'brief') return 'Executive brief';
    if (val === 'assessment') return 'Strategic assessment';
    return 'Intelligence memo';
  }
  function deliverableShort(type) {
    var val = String(type || '').toLowerCase();
    if (val === 'brief') return 'Brief';
    if (val === 'assessment') return 'Assessment';
    return 'Memo';
  }
  function relevanceMeta(rel) {
    var val = String(rel || '').toLowerCase();
    if (val === 'direct') return { key: 'direct', label: 'Direct Vestas relevance', short: 'Direct relevance', cls: 'is-direct' };
    if (val === 'indirect') return { key: 'indirect', label: 'Indirect relevance', short: 'Indirect relevance', cls: 'is-indirect' };
    if (val === 'watch') return { key: 'watch', label: 'Watch item', short: 'Watch', cls: 'is-watch' };
    if (val === 'none') return { key: 'none', label: 'General sector', short: 'General sector', cls: 'is-none' };
    return null;
  }
  function runSortMs(r) {
    var iso = r.publishedAt || r.memoCreatedAt || r.updatedAt;
    if (iso) {
      var parsed = Date.parse(iso);
      if (!isNaN(parsed)) return parsed;
    }
    return Number(r.mtimeMs) || 0;
  }
  function memoHeadline(r) {
    return (r && (r.headline || r.question || r.runId)) || 'Untitled analysis';
  }
  function memoSummaryText(r) {
    if (r.bluf) return r.bluf;
    if (r.relevanceHeadline) return r.relevanceHeadline;
    if (r.question && r.headline && r.question !== r.headline) return r.question;
    return 'Open to read the full evidence-backed intelligence briefing and source citations.';
  }
  function openRunMemo(id, status) {
    if (id !== state.runId) switchRun(id);
    if (isDraftStatus(status) && getAccess().canCreateAnalysis) navigate('new');
    else navigate('review');
  }
  function homeMove(delta) {
    var host = document.getElementById('pane-now');
    if (!host) return;
    var items = Array.prototype.slice.call(host.querySelectorAll('.desk-lead-open, .folio-card, .desk-queue-item'));
    if (!items.length) return;
    var idx = items.indexOf(document.activeElement);
    var next = idx < 0 ? (delta > 0 ? 0 : items.length - 1) : (idx + delta + items.length) % items.length;
    if (items[next] && items[next].focus) items[next].focus();
  }
  function normalizeRunsForHome(j) {
    var runs = (state.view && state.view.availableRuns) ? state.view.availableRuns.map(function (r) {
      return Object.assign({}, r);
    }) : [];
    if (!runs.some(function (r) { return r.runId === state.runId; }) && state.runId) {
      runs.unshift({
        runId: state.runId,
        question: (j.brief && j.brief.question && j.brief.question.question) || '',
        scopeSummary: '',
        status: j.memo ? ((state.view.memoReview && state.view.memoReview.publishedArtifactRef) ? 'published' : 'ready-for-review') : 'draft',
        sourceCount: (state.view.counts && state.view.counts.assuredSources) || 0,
        updatedAt: state.view.generatedAt || ''
      });
    }
    var cur = runs.filter(function (r) { return r.runId === state.runId; })[0];
    if (cur && j) {
      if (!cur.question && j.brief && j.brief.question && j.brief.question.question) cur.question = j.brief.question.question;
      if (j.memo) {
        cur.hasMemo = true;
        if (!cur.memoId && j.memo.id) cur.memoId = j.memo.id;
        if (!cur.headline && j.memo.memoContext && j.memo.memoContext.title) cur.headline = j.memo.memoContext.title;
        if (!cur.bluf && Array.isArray(j.memo.bluf) && j.memo.bluf.length) {
          cur.bluf = j.memo.bluf.map(function (b) { return typeof b === 'string' ? b : (b && b.text) || ''; }).filter(Boolean).join(' ');
        }
        if (!cur.leadJudgement && Array.isArray(j.memo.keyJudgments) && j.memo.keyJudgments.length) {
          var firstKj = j.memo.keyJudgments[0];
          var kjText = firstKj && ((firstKj.statement && firstKj.statement.text) || firstKj.text || '');
          var kjConf = firstKj && ((firstKj.confidence && firstKj.confidence.level) || firstKj.confidence || '');
          if (kjText) cur.leadJudgement = { text: kjText, confidence: String(kjConf || '').toLowerCase() };
        }
        if (!cur.audience && j.memo.memoContext && j.memo.memoContext.audience) cur.audience = j.memo.memoContext.audience;
        if ((!cur.geographies || !cur.geographies.length) && j.memo.memoContext && Array.isArray(j.memo.memoContext.geographies)) {
          cur.geographies = j.memo.memoContext.geographies.slice();
        }
        if (!cur.relevance && j.memo.organizationalImplications && j.memo.organizationalImplications.overallRelevance) {
          cur.relevance = String(j.memo.organizationalImplications.overallRelevance).toLowerCase();
        }
      }
    }
    return runs;
  }
  function hasActiveLibraryFilters() {
    return Boolean(
      (state.homeQuery || '').trim() ||
      (state.homeAudience && state.homeAudience !== 'all') ||
      (state.homeStatus && state.homeStatus !== 'all') ||
      (state.homeRelevance && state.homeRelevance !== 'all') ||
      (state.homeRegion && state.homeRegion !== 'all')
    );
  }
  function matchesHomeFilters(r, access) {
    if (access.canViewUnpublished && state.homeStatus && state.homeStatus !== 'all') {
      if (state.homeStatus === 'published' && r.status !== 'published') return false;
      if (state.homeStatus === 'review' && !isReadyStatus(r.status)) return false;
    }
    if (!access.canViewUnpublished && state.homeRelevance && state.homeRelevance !== 'all') {
      if (String(r.relevance || '').toLowerCase() !== state.homeRelevance) return false;
    }
    if (state.homeAudience && state.homeAudience !== 'all') {
      if (String(r.audience || '').trim() !== state.homeAudience) return false;
    }
    if (state.homeRegion && state.homeRegion !== 'all') {
      var geos = Array.isArray(r.geographies) ? r.geographies : [];
      if (geos.indexOf(state.homeRegion) < 0) return false;
    }
    var q = String(state.homeQuery || '').trim().toLowerCase();
    if (q) {
      var hay = [
        r.headline, r.question, r.bluf, r.audience, r.scopeSummary,
        (Array.isArray(r.geographies) ? r.geographies.join(' ') : ''),
        r.relevanceHeadline, r.deliverableType, r.runId
      ].join(' ').toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  }
  function buildFolioCard(r, access) {
    var card = el('button', 'folio-card' + (r.runId === state.runId ? ' is-current' : ''));
    card.type = 'button';
    card.setAttribute('data-run-id', r.runId);
    card.addEventListener('click', function () { openRunMemo(r.runId, r.status); });

    var title = el('span', 'folio-title', memoHeadline(r));
    card.appendChild(title);

    var metaRow = el('span', 'folio-meta-row');
    var leftMeta = [];
    leftMeta.push(deliverableShort(r.deliverableType));
    if (r.audience) leftMeta.push(r.audience);
    add(metaRow, el('span', 'folio-context', leftMeta.join(' · ')));

    if (access.canViewUnpublished) {
      metaRow.appendChild(runStatusMark(r));
    } else {
      var rel = relevanceMeta(r.relevance);
      if (rel) metaRow.appendChild(el('span', 'desk-rel ' + rel.cls, rel.short));
      else metaRow.appendChild(runStatusMark(r));
    }
    card.appendChild(metaRow);

    card.appendChild(el('span', 'folio-bluf', memoSummaryText(r)));

    var foot = el('span', 'folio-foot');
    var footBits = [];
    if (access.canViewUnpublished) {
      var relAnalyst = relevanceMeta(r.relevance);
      if (relAnalyst) footBits.push(relAnalyst.short.replace(/\s+relevance$/i, ''));
    }
    if (Array.isArray(r.geographies) && r.geographies.length) {
      var geoText = r.geographies.length > 1 ? r.geographies[0] + ' +' + (r.geographies.length - 1) : r.geographies[0];
      footBits.push(geoText);
    }
    if (r.sourceCount > 0) footBits.push(plural(r.sourceCount, 'source'));
    var dateText = formatShortDate(r.publishedAt || r.memoCreatedAt || r.updatedAt || r.mtimeMs);
    add(foot,
      el('span', 'folio-scope', footBits.join(' · ') || r.runId),
      el('span', 'folio-date figures', dateText));
    card.appendChild(foot);
    return card;
  }
  function buildLeadSheet(lead, access) {
    var sheet = el('article', 'desk-lead');
    sheet.setAttribute('data-run-id', lead.runId);
    sheet.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('button, a')) return;
      openRunMemo(lead.runId, lead.status);
    });

    var heading = el('h3', 'desk-lead-title', memoHeadline(lead));
    sheet.appendChild(heading);

    var metaBar = el('div', 'desk-lead-meta');
    metaBar.appendChild(runStatusMark(lead));
    var descriptor = [deliverableLabel(lead.deliverableType)];
    if (lead.audience) descriptor.push(lead.audience);
    metaBar.appendChild(el('span', 'desk-lead-context', descriptor.join(' · ')));
    var rel = relevanceMeta(lead.relevance);
    if (rel) metaBar.appendChild(el('span', 'desk-rel ' + rel.cls, rel.label));
    sheet.appendChild(metaBar);

    sheet.appendChild(el('p', 'desk-lead-bluf', memoSummaryText(lead)));

    if (lead.leadJudgement && lead.leadJudgement.text) {
      var kj = el('div', 'desk-judgement');
      var kjHead = el('div', 'desk-judgement-head');
      add(kjHead, el('span', 'desk-judgement-label', 'Lead key judgement'));
      if (lead.leadJudgement.confidence) {
        add(kjHead, el('span', 'desk-judgement-conf', capital(lead.leadJudgement.confidence) + ' confidence'));
      }
      add(kj, kjHead, el('p', 'desk-judgement-text', lead.leadJudgement.text));
      sheet.appendChild(kj);
    }

    if (lead.relevanceHeadline) {
      var imp = el('div', 'desk-implication');
      add(imp,
        el('span', 'desk-implication-label', 'Implications for Vestas'),
        el('p', 'desk-implication-text', lead.relevanceHeadline));
      sheet.appendChild(imp);
    }

    var foot = el('div', 'desk-lead-foot');
    var facts = [];
    if (Array.isArray(lead.geographies) && lead.geographies.length) facts.push(lead.geographies.join(', '));
    var winLabel = formatTimeWindow(lead.timeWindow);
    if (winLabel) facts.push(winLabel);
    if (lead.sourceCount > 0) facts.push(plural(lead.sourceCount, 'assured source'));
    var dateIso = lead.publishedAt || lead.memoCreatedAt || lead.updatedAt || lead.mtimeMs;
    if (dateIso) {
      facts.push((lead.status === 'published' ? 'Published ' : 'Updated ') + formatShortDate(dateIso));
    }
    var openBtn = el('button', 'desk-lead-open');
    openBtn.type = 'button';
    add(openBtn, el('span', null, access.canReviewAndPublish ? 'Open memo' : 'Read briefing'), svgIcon('arrow'));
    openBtn.addEventListener('click', function () { openRunMemo(lead.runId, lead.status); });

    add(foot, el('span', 'desk-lead-facts figures', facts.join(' · ')), openBtn);
    sheet.appendChild(foot);
    return sheet;
  }
  function buildAnalystQueueRail(publishedMemos, reviewMemos, pipelineRuns, leadMemo) {
    var rail = el('aside', 'desk-rail');
    rail.setAttribute('aria-label', 'Workbench queue');

    var priorityOrder = { running: 0, 'ready-for-review': 1, review: 1, interrupted: 2, failed: 3, approved: 4, 'intent-approved': 4, 'in-progress': 4, draft: 5, empty: 5 };
    var queueItems = reviewMemos.concat(pipelineRuns).filter(function (r) {
      return !leadMemo || r.runId !== leadMemo.runId;
    }).sort(function (a, b) {
      var pa = priorityOrder[a.status] !== undefined ? priorityOrder[a.status] : 6;
      var pb = priorityOrder[b.status] !== undefined ? priorityOrder[b.status] : 6;
      if (pa !== pb) return pa - pb;
      return runSortMs(b) - runSortMs(a);
    });

    var head = el('div', 'desk-rail-head');
    add(head,
      el('h3', null, 'Workbench queue'),
      el('span', 'meta figures', plural(queueItems.length, 'item')));
    rail.appendChild(head);

    var stats = el('dl', 'desk-summary-strip figures');
    [
      ['Published', publishedMemos.length],
      ['In review', reviewMemos.length],
      ['Incomplete', pipelineRuns.length]
    ].forEach(function (pair) {
      var cell = el('div', 'desk-stat');
      add(cell, el('dd', 'desk-stat-num', String(pair[1])), el('dt', 'desk-stat-label', pair[0]));
      stats.appendChild(cell);
    });
    rail.appendChild(stats);

    if (!queueItems.length) {
      var emptyMsg = reviewMemos.length > 0
        ? 'The briefing open on desk is the only item awaiting review.'
        : 'All analyses are published. No items awaiting review or in progress.';
      rail.appendChild(el('p', 'desk-rail-empty', emptyMsg));
      return rail;
    }

    var limit = state.homeQueueExpanded ? queueItems.length : 3;
    var list = el('ul', 'desk-queue-list');
    queueItems.slice(0, limit).forEach(function (r) {
      var li = el('li');
      var btn = el('button', 'desk-queue-item');
      btn.type = 'button';
      btn.setAttribute('data-run-id', r.runId);
      btn.addEventListener('click', function () { openRunMemo(r.runId, r.status); });

      var top = el('span', 'desk-queue-top');
      add(top, runStatusMark(r), el('span', 'desk-queue-date figures', formatShortDate(r.publishedAt || r.memoCreatedAt || r.updatedAt || r.mtimeMs)));

      var title = el('span', 'desk-queue-title', memoHeadline(r));
      var subBits = [];
      if (r.pipelineStage && !isMemoRun(r)) subBits.push('Stage: ' + humanise(r.pipelineStage));
      else if (r.sourceCount > 0) subBits.push(plural(r.sourceCount, 'source'));
      else if (r.scopeSummary) subBits.push(r.scopeSummary);
      if (r.pipelineMessage && (r.status === 'failed' || r.status === 'interrupted')) {
        subBits.push(r.pipelineMessage.length > 64 ? r.pipelineMessage.slice(0, 61) + '…' : r.pipelineMessage);
      }
      add(btn, top, title, subBits.length ? el('span', 'desk-queue-meta', subBits.join(' · ')) : null);
      li.appendChild(btn);
      list.appendChild(li);
    });
    rail.appendChild(list);

    if (queueItems.length > 3) {
      var toggle = el('button', 'btn-link desk-rail-more', state.homeQueueExpanded ? 'Show fewer' : 'Show all ' + queueItems.length + ' items');
      toggle.type = 'button';
      toggle.addEventListener('click', function () {
        state.homeQueueExpanded = !state.homeQueueExpanded;
        renderNow();
      });
      rail.appendChild(toggle);
    }
    return rail;
  }
  function buildStakeholderCoverageRail(publishedMemos) {
    var rail = el('aside', 'desk-rail');
    rail.setAttribute('aria-label', 'Coverage snapshot');

    var head = el('div', 'desk-rail-head');
    add(head, el('h3', null, 'Coverage snapshot'), el('span', 'meta', 'Published only'));
    rail.appendChild(head);

    var directCount = publishedMemos.filter(function (r) { return String(r.relevance || '').toLowerCase() === 'direct'; }).length;
    var regionCounts = {};
    var audienceCounts = {};
    publishedMemos.forEach(function (r) {
      if (r.audience) audienceCounts[r.audience] = (audienceCounts[r.audience] || 0) + 1;
      (Array.isArray(r.geographies) ? r.geographies : []).forEach(function (g) {
        regionCounts[g] = (regionCounts[g] || 0) + 1;
      });
    });
    var sortedRegions = Object.keys(regionCounts).sort(function (a, b) {
      return regionCounts[b] - regionCounts[a] || a.localeCompare(b);
    });
    var sortedAudiences = Object.keys(audienceCounts).sort(function (a, b) {
      return audienceCounts[b] - audienceCounts[a] || a.localeCompare(b);
    });

    var stats = el('dl', 'desk-summary-strip figures');
    [
      ['Briefings', publishedMemos.length],
      ['Direct risk', directCount],
      ['Regions', sortedRegions.length]
    ].forEach(function (pair) {
      var cell = el('div', 'desk-stat');
      add(cell, el('dd', 'desk-stat-num', String(pair[1])), el('dt', 'desk-stat-label', pair[0]));
      stats.appendChild(cell);
    });
    rail.appendChild(stats);

    if (sortedRegions.length) {
      var regGroup = el('div', 'desk-coverage-group');
      regGroup.appendChild(el('h4', 'desk-coverage-label', 'Regions covered'));
      var regList = el('ul', 'desk-coverage-list is-grid');
      sortedRegions.slice(0, 4).forEach(function (region) {
        var li = el('li');
        var active = state.homeRegion === region;
        var btn = el('button', 'desk-coverage-row' + (active ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        add(btn, el('span', 'desk-coverage-name', region), el('span', 'figures', String(regionCounts[region])));
        btn.addEventListener('click', function () {
          state.homeRegion = state.homeRegion === region ? 'all' : region;
          renderNow();
        });
        li.appendChild(btn);
        regList.appendChild(li);
      });
      regGroup.appendChild(regList);
      rail.appendChild(regGroup);
    }

    if (sortedAudiences.length) {
      var audGroup = el('div', 'desk-coverage-group');
      audGroup.appendChild(el('h4', 'desk-coverage-label', 'Briefing audiences'));
      var audList = el('ul', 'desk-coverage-list');
      sortedAudiences.slice(0, 3).forEach(function (aud) {
        var li = el('li');
        var active = state.homeAudience === aud;
        var btn = el('button', 'desk-coverage-row' + (active ? ' is-active' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        add(btn, el('span', 'desk-coverage-name', aud), el('span', 'figures', String(audienceCounts[aud])));
        btn.addEventListener('click', function () {
          state.homeAudience = state.homeAudience === aud ? 'all' : aud;
          renderNow();
        });
        li.appendChild(btn);
        audList.appendChild(li);
      });
      audGroup.appendChild(audList);
      rail.appendChild(audGroup);
    }

    rail.appendChild(el('p', 'desk-rail-note', 'Approved intelligence briefings published for stakeholder distribution.'));
    return rail;
  }
  function populateLibraryResults(resultsHost, countHost, visibleMemos, leadMemo, access) {
    var filtering = hasActiveLibraryFilters();
    var pool = filtering ? visibleMemos : visibleMemos.filter(function (r) { return !leadMemo || r.runId !== leadMemo.runId; });
    var filtered = pool.filter(function (r) { return matchesHomeFilters(r, access); });

    if (countHost) {
      countHost.textContent = filtering
        ? plural(filtered.length, 'matching briefing')
        : plural(filtered.length, 'earlier briefing');
    }

    var frag = document.createDocumentFragment();
    if (!filtered.length) {
      var empty = el('div', 'desk-library-empty');
      var resetBtn = el('button', 'btn-secondary', 'Clear filters');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', function () {
        state.homeQuery = '';
        state.homeAudience = 'all';
        state.homeStatus = 'all';
        state.homeRelevance = 'all';
        state.homeRegion = 'all';
        renderNow();
      });
      add(empty,
        el('p', null, 'No briefings match the current filters.'),
        filtering ? resetBtn : null);
      frag.appendChild(empty);
      return replace(resultsHost, frag);
    }

    var grid = el('div', 'folio-grid');
    filtered.forEach(function (r) { grid.appendChild(buildFolioCard(r, access)); });
    frag.appendChild(grid);
    replace(resultsHost, frag);
  }
  function renderNow() {
    var j = journey();
    var host = document.getElementById('pane-now');
    var pane = document.createDocumentFragment();
    if (!j && !state.homeRuns) { add(pane, el('div', 'empty', 'Loading briefings…')); return replace(host, pane); }

    var access = getAccess();
    var runs = j ? normalizeRunsForHome(j) : (state.homeRuns || []).map(function (r) { return Object.assign({}, r); });
    var allMemos = runs.filter(isMemoRun).sort(function (a, b) { return runSortMs(b) - runSortMs(a); });
    var publishedMemos = allMemos.filter(function (r) { return r.status === 'published'; });
    var reviewMemos = allMemos.filter(function (r) { return isReadyStatus(r.status); });
    var pipelineRuns = runs.filter(function (r) {
      if (isMemoRun(r)) return false;
      return !isDraftStatus(r.status) || Boolean(r.question) || Boolean(r.pipelineStage) || r.fileCount > 0 || r.runId === state.runId;
    });

    var visibleMemos = access.canViewUnpublished ? allMemos : publishedMemos;
    var leadMemo = visibleMemos.length ? visibleMemos[0] : null;

    /* Header (no eyebrow above heading) */
    var head = el('div', 'page-head desk-header');
    var titleBox = el('div', 'desk-header-copy');
    var subtitleParts = [];
    if (access.canViewUnpublished) {
      if (publishedMemos.length) subtitleParts.push(publishedMemos.length + ' published');
      if (reviewMemos.length) subtitleParts.push(reviewMemos.length + ' ready for review');
      if (pipelineRuns.length) subtitleParts.push(plural(pipelineRuns.length, 'incomplete run'));
      if (!subtitleParts.length) subtitleParts.push('Start a new analysis from a thesis or intelligence question to produce an evidence-backed memo.');
    } else {
      if (publishedMemos.length) {
        subtitleParts.push(plural(publishedMemos.length, 'published briefing'));
        var latestDate = formatShortDate(publishedMemos[0].publishedAt || publishedMemos[0].updatedAt || publishedMemos[0].mtimeMs);
        if (latestDate) subtitleParts.push('Updated ' + latestDate);
      } else {
        subtitleParts.push('Published threat intelligence briefings for Vestas stakeholders.');
      }
    }
    add(titleBox,
      el('h2', 'desk-title', 'Intelligence briefings'),
      el('p', 'meta desk-subtitle figures', subtitleParts.join(' · ')));

    var headerActions = el('div', 'desk-header-actions');
    if (access.canCreateAnalysis) {
      var newBtn = el('button', 'btn-primary desk-new-btn');
      newBtn.id = 'btn-home-new';
      newBtn.type = 'button';
      add(newBtn, svgIcon('plus'), el('span', null, 'New analysis'));
      newBtn.addEventListener('click', function () { navigate('new'); });
      headerActions.appendChild(newBtn);
    }
    add(head, titleBox, headerActions.childNodes.length ? headerActions : null);
    pane.appendChild(head);

    /* Stakeholder with 0 published briefings: calm single-column empty desk */
    if (!access.canViewUnpublished && !leadMemo) {
      var emptyStake = el('section', 'desk-empty-panel');
      var stakeCopy = el('p', 'desk-empty-copy', 'Approved threat intelligence briefings will appear here once published for stakeholder distribution.');
      add(emptyStake, el('h3', null, 'No published briefings yet'), stakeCopy);
      if (!state.authRole) {
        var switchBtn = el('button', 'btn-secondary', 'Switch to Analyst view');
        switchBtn.type = 'button';
        switchBtn.addEventListener('click', function () { setAccessRole('analyst'); });
        emptyStake.appendChild(add(el('div', 'btn-row'), switchBtn));
      }
      pane.appendChild(emptyStake);
      return replace(host, pane);
    }

    /* Upper tier: Asymmetric Desk Spread */
    var spread = el('section', 'desk-spread');
    if (leadMemo) {
      spread.appendChild(buildLeadSheet(leadMemo, access));
    } else {
      var emptyDesk = el('article', 'desk-lead is-empty');
      var desc = pipelineRuns.length
        ? 'Finished intelligence memos appear on this desk once a pipeline completes. Open an incomplete run from the workbench queue or use New analysis above.'
        : 'Use New analysis above to start from a thesis or strategic question and generate your first evidence-grounded intelligence memo.';
      add(emptyDesk,
        el('h3', 'desk-lead-title', 'No finished briefings yet'),
        el('p', 'desk-lead-bluf', desc));
      spread.appendChild(emptyDesk);
    }

    if (access.canViewPipelineRuns) {
      spread.appendChild(buildAnalystQueueRail(publishedMemos, reviewMemos, pipelineRuns, leadMemo));
    } else {
      spread.appendChild(buildStakeholderCoverageRail(publishedMemos));
    }
    pane.appendChild(spread);

    /* Lower tier: Briefing Library */
    if (visibleMemos.length === 1 && !hasActiveLibraryFilters()) {
      var soleNote = el('section', 'desk-library desk-library-sole');
      add(soleNote,
        el('h3', null, 'Briefing library'),
        el('p', 'meta', 'Earlier briefings will appear here as additional analyses are completed.'));
      pane.appendChild(soleNote);
      return replace(host, pane);
    }

    if (visibleMemos.length >= 2 || hasActiveLibraryFilters()) {
      var library = el('section', 'desk-library');
      var libHead = el('div', 'desk-library-head');
      var libTitle = el('div', 'desk-library-title');
      var countEl = el('span', 'meta figures');
      countEl.id = 'home-library-count';
      add(libTitle, el('h3', null, 'Briefing library'), countEl);

      var toolbar = el('div', 'desk-toolbar');
      var resultsEl = el('div', 'desk-library-results');
      resultsEl.id = 'home-library-results';

      /* Search input (updates results in place so typing never drops focus) */
      var searchWrap = el('label', 'desk-search');
      searchWrap.setAttribute('for', 'home-search');
      var searchInput = el('input', 'desk-search-input');
      searchInput.id = 'home-search';
      searchInput.type = 'search';
      searchInput.placeholder = 'Search headlines, topics, regions';
      searchInput.value = state.homeQuery || '';
      searchInput.setAttribute('aria-label', 'Search briefings');
      searchInput.addEventListener('input', function (e) {
        state.homeQuery = e.target.value;
        populateLibraryResults(resultsEl, countEl, visibleMemos, leadMemo, access);
      });
      add(searchWrap, svgIcon('search'), searchInput);
      toolbar.appendChild(searchWrap);

      /* Audience filter */
      var audiences = [];
      visibleMemos.forEach(function (r) {
        if (r.audience && audiences.indexOf(r.audience) < 0) audiences.push(r.audience);
      });
      audiences.sort(function (a, b) { return a.localeCompare(b); });
      if (audiences.length) {
        var audSelect = el('select', 'desk-select');
        audSelect.id = 'home-audience';
        audSelect.setAttribute('aria-label', 'Filter by audience');
        var allOpt = el('option', null, 'All audiences');
        allOpt.value = 'all';
        audSelect.appendChild(allOpt);
        audiences.forEach(function (aud) {
          var opt = el('option', null, aud);
          opt.value = aud;
          audSelect.appendChild(opt);
        });
        audSelect.value = audiences.indexOf(state.homeAudience) >= 0 ? state.homeAudience : 'all';
        audSelect.addEventListener('change', function (e) {
          state.homeAudience = e.target.value;
          populateLibraryResults(resultsEl, countEl, visibleMemos, leadMemo, access);
        });
        toolbar.appendChild(audSelect);
      }

      /* Role-scoped segmented filter: Status for Analysts, Vestas Relevance for Stakeholders */
      if (access.canViewUnpublished) {
        var seg = el('div', 'segmented desk-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Filter by status');
        [
          ['all', 'All'],
          ['published', 'Published'],
          ['review', 'In review']
        ].forEach(function (opt) {
          var btn = el('button', 'seg-btn', opt[1]);
          btn.type = 'button';
          btn.setAttribute('aria-pressed', state.homeStatus === opt[0] ? 'true' : 'false');
          btn.addEventListener('click', function () {
            state.homeStatus = opt[0];
            Array.prototype.forEach.call(seg.querySelectorAll('.seg-btn'), function (b, i) {
              b.setAttribute('aria-pressed', i === ['all', 'published', 'review'].indexOf(opt[0]) ? 'true' : 'false');
            });
            populateLibraryResults(resultsEl, countEl, visibleMemos, leadMemo, access);
          });
          seg.appendChild(btn);
        });
        toolbar.appendChild(seg);
      } else {
        var hasRelevance = visibleMemos.some(function (r) { return Boolean(r.relevance); });
        if (hasRelevance) {
          var relSeg = el('div', 'segmented desk-seg');
          relSeg.setAttribute('role', 'group');
          relSeg.setAttribute('aria-label', 'Filter by Vestas relevance');
          var relOpts = [['all', 'All'], ['direct', 'Direct'], ['indirect', 'Indirect'], ['watch', 'Watch']];
          relOpts.forEach(function (opt) {
            var btn = el('button', 'seg-btn', opt[1]);
            btn.type = 'button';
            btn.setAttribute('aria-pressed', state.homeRelevance === opt[0] ? 'true' : 'false');
            btn.addEventListener('click', function () {
              state.homeRelevance = opt[0];
              Array.prototype.forEach.call(relSeg.querySelectorAll('.seg-btn'), function (b, i) {
                b.setAttribute('aria-pressed', i === ['all', 'direct', 'indirect', 'watch'].indexOf(opt[0]) ? 'true' : 'false');
              });
              populateLibraryResults(resultsEl, countEl, visibleMemos, leadMemo, access);
            });
            relSeg.appendChild(btn);
          });
          toolbar.appendChild(relSeg);
        }
      }

      /* Active region filter indicator (toggled from Stakeholder Coverage rail) */
      if (state.homeRegion && state.homeRegion !== 'all') {
        var regChip = el('button', 'chip-btn desk-region-chip');
        regChip.type = 'button';
        regChip.setAttribute('aria-pressed', 'true');
        add(regChip, el('span', null, 'Region: ' + state.homeRegion), svgIcon('close'));
        regChip.addEventListener('click', function () {
          state.homeRegion = 'all';
          renderNow();
        });
        toolbar.appendChild(regChip);
      }

      add(libHead, libTitle, toolbar);
      library.appendChild(libHead);
      populateLibraryResults(resultsEl, countEl, visibleMemos, leadMemo, access);
      library.appendChild(resultsEl);
      pane.appendChild(library);
    }

    replace(host, pane);
  }

  /* Brief, Sources, Synthesis, Memo and Audit register themselves from run_panes.js. */
  var panes = {};

  function settingsMessage(text, failed) {
    var status = document.getElementById('copilot-setting-status');
    status.textContent = text;
    status.className = 'meta' + (failed ? ' fail' : '');
  }
  function modelForStage(stage) {
    return state.stageModels[stage] ? state.stageModels[stage].model : state.copilotModel;
  }
  function modelName(id) {
    var match = state.modelCatalog.find(function (model) { return model.id === id; });
    return match ? match.name : id;
  }
  function modelsChanged() {
    return state.draftModel !== state.copilotModel || (state.modelWorkflow || []).some(function (step) {
      return step.kind === 'ai' && (state.draftStages[step.id] || '') !== (state.stageModels[step.id] ? state.stageModels[step.id].model : '');
    });
  }
  function modelAvailable(id) {
    return state.modelCatalog.some(function (model) { return model.id === id; });
  }
  function updateModelControls() {
    var locked = state.modelSaving || state.modelLoading || state.busy || !state.settingsLoaded;
    document.querySelector('.model-settings').classList.toggle('has-model-changes', modelsChanged() || state.modelSaving);
    var questionModel = modelForStage('research-question');
    document.getElementById('draft-question-model').textContent = questionModel ? 'Research planning model: ' + modelName(questionModel) + (state.stageModels['research-question'] ? ' (stage override).' : ' (default).') : 'Choose and save a model in Settings before generating a plan.';
    setBlocked(document.getElementById('btn-draft-question'), !questionModel);
    var valid = state.catalogLoaded && modelAvailable(state.draftModel) && Object.keys(state.draftStages).every(function (id) {
      return !state.draftStages[id] || modelAvailable(state.draftStages[id]);
    });
    document.getElementById('btn-save-model').disabled = locked || !valid || !modelsChanged();
    document.getElementById('btn-discard-models').disabled = locked || !modelsChanged();
    document.getElementById('btn-refresh-models').disabled = state.modelSaving || state.modelLoading || state.busy;
    document.getElementById('copilot-model').disabled = locked || !state.catalogLoaded || !state.modelCatalog.length;
    document.querySelectorAll('#model-workflow select').forEach(function (select) {
      select.disabled = locked || !state.catalogLoaded || !state.modelCatalog.length;
      var id = select.getAttribute('data-stage');
      var model = state.draftStages[id] || state.draftModel;
      var hint = document.getElementById('model-effective-' + id);
      hint.textContent = model ? (state.draftStages[id] ? 'Override: ' : 'Default: ') + modelName(model) + (state.catalogLoaded && !modelAvailable(model) ? ' (unavailable)' : '') : 'No default selected';
      hint.className = 'meta model-step-effective' + (state.catalogLoaded && (!model || !modelAvailable(model)) ? ' fail' : '');
    });
  }
  function fillModelSelect(select, selected, placeholder) {
    clear(select);
    var empty = el('option', null, placeholder);
    empty.value = '';
    select.appendChild(empty);
    state.modelCatalog.forEach(function (model) {
      var option = el('option', null, model.name);
      option.value = model.id;
      select.appendChild(option);
    });
    if (selected && !modelAvailable(selected)) {
      var missing = el('option', null, selected + (state.catalogLoaded ? ' (unavailable)' : ' (not checked)'));
      missing.value = selected;
      missing.disabled = true;
      select.appendChild(missing);
    }
    select.value = selected || '';
  }
  function renderModelSettings() {
    fillModelSelect(document.getElementById('copilot-model'), state.draftModel, 'Choose a default model');
    var host = document.getElementById('model-workflow');
    clear(host);
    var index = 0;
    state.modelWorkflow.forEach(function (step) {
      var ai = step.kind === 'ai';
      var row = el('li', 'model-step' + (ai ? ' model-step-ai' : ''));
      var marker = el('span', 'model-step-marker', ai ? String(++index) : step.kind === 'human' ? 'H' : 'S');
      marker.setAttribute('aria-hidden', 'true');
      var copy = el('div', 'model-step-copy');
      add(copy, el('h4', null, step.label), el('span', 'actor' + (ai ? ' ai' : step.kind === 'human' ? ' you' : ''), ai ? 'AI reasoning' : step.kind === 'human' ? 'Human decision' : 'Deterministic'));
      copy.appendChild(el('p', 'meta', step.description));
      add(row, marker, copy);
      if (ai) {
        var control = el('div', 'model-step-control');
        var label = el('label', null, 'GitHub Copilot');
        label.htmlFor = 'stage-model-' + step.id;
        var select = el('select');
        select.id = label.htmlFor;
        select.setAttribute('aria-label', step.label + ' model');
        select.setAttribute('data-stage', step.id);
        select.setAttribute('aria-describedby', 'model-effective-' + step.id);
        fillModelSelect(select, state.draftStages[step.id], 'Use default model');
        select.addEventListener('change', function () {
          if (select.value) state.draftStages[step.id] = select.value;
          else delete state.draftStages[step.id];
          updateModelControls();
          settingsMessage(modelsChanged() ? 'Unsaved changes. Save to apply to future AI invocations.' : 'No unsaved changes.');
        });
        var hint = el('span', 'meta model-step-effective');
        hint.id = 'model-effective-' + step.id;
        add(control, label, select, hint);
        row.appendChild(control);
      } else {
        row.appendChild(el('span', 'model-step-gate', 'No model assigned'));
      }
      host.appendChild(row);
    });
    var count = Object.keys(state.stageModels).length;
    document.getElementById('copilot-saved-model').textContent = state.copilotModel ? 'Saved default: ' + modelName(state.copilotModel) + ' · ' + count + ' stage override' + (count === 1 ? '' : 's') : 'No model selected.';
    updateModelControls();
  }
  var savedModelRequest = null;
  function loadSavedModel() {
    if (savedModelRequest) return savedModelRequest;
    savedModelRequest = fetch('/api/copilot-settings', { cache: 'no-store' }).then(function (res) { return res.json(); }).then(function (data) {
      if (data.error) throw new Error(data.error);
      state.copilotModel = data.settings.model;
      state.stageModels = data.settings.stages || {};
      state.draftModel = state.copilotModel;
      state.draftStages = {};
      Object.keys(state.stageModels).forEach(function (id) { state.draftStages[id] = state.stageModels[id].model; });
      state.modelWorkflow = data.workflow;
      state.settingsLoaded = true;
      renderModelSettings();
      render(true);
    }).catch(function (error) {
      settingsMessage(error.message + ' Refresh models to retry.', true);
      document.getElementById('btn-refresh-models').disabled = false;
    }).finally(function () { savedModelRequest = null; });
    return savedModelRequest;
  }
  function loadModels() {
    if (state.modelLoading || state.modelSaving || state.busy) return;
    state.modelLoading = true;
    updateModelControls();
    settingsMessage('Loading models from local Copilot...');
    document.getElementById('copilot-connection-status').textContent = 'Checking your local Copilot account...';
    return fetch('/api/copilot-models', { cache: 'no-store' }).then(function (res) { return res.json(); }).then(function (data) {
      if (data.error) throw new Error(data.error);
      state.modelCatalog = data.models;
      state.catalogLoaded = true;
      var unavailable = (state.draftModel && !modelAvailable(state.draftModel)) || Object.keys(state.draftStages).some(function (id) { return !modelAvailable(state.draftStages[id]); });
      document.getElementById('copilot-connection-status').textContent = data.models.length ? 'Connected · ' + data.models.length + ' models available from your account.' : 'Connected, but this account has no available models.';
      renderModelSettings();
      settingsMessage(!data.models.length ? 'No models available for this account.' : unavailable ? 'A selected model is unavailable. Choose a replacement or use the default before saving.' : modelsChanged() ? 'Models refreshed. Your unsaved selections are retained.' : 'Models loaded. Choose a default and optional stage overrides.', !data.models.length || Boolean(unavailable));
    }).catch(function (error) {
      state.catalogLoaded = false;
      document.getElementById('copilot-connection-status').textContent = 'Connection check failed. Refresh models to retry.';
      settingsMessage(error.message, true);
    }).finally(function () {
      state.modelLoading = false;
      updateModelControls();
    });
  }

  /* ---------- Refresh and render ---------- */
  function isTyping() {
    var active = document.activeElement;
    return Boolean(active && active.closest && active.closest('main') && /^(TEXTAREA|INPUT|SELECT)$/.test(active.tagName) && active.type !== 'checkbox');
  }
  function render(force) {
    renderProcessBar();
    if (!state.view) {
      var headNode = document.getElementById('run-head');
      if (headNode && state.route === 'home') headNode.hidden = true;
      if (state.homeRuns) {
        syncRunSelect();
        if (state.route === 'home') renderNow();
      }
      return;
    }
    if (!force && isTyping()) { state.pendingRender = true; return; }
    state.pendingRender = false;
    syncRunSelect();
    renderHead();
    renderProcessBar();
    renderCounts();
    renderNow();
    Object.keys(panes).forEach(function (name) { panes[name](); });
    setBusy(state.busy);
  }
  function syncRunSelect() {
    var sel = document.getElementById('run-select');
    var sourceRuns = (state.view && state.view.availableRuns) || state.homeRuns || [];
    var runs = sourceRuns.map(function (r) { return r.runId; });
    if (runs.indexOf(state.runId) < 0) runs.unshift(state.runId);
    var key = runs.join('|') + '#' + state.runId;
    if (sel.getAttribute('data-key') === key) return;
    sel.setAttribute('data-key', key);
    clear(sel);
    runs.forEach(function (id) {
      var o = el('option', null, id);
      o.value = id;
      if (id === state.runId) o.selected = true;
      sel.appendChild(o);
    });
  }
  function prefetchHomeRuns() {
    var req = fetch('/api/runs', { cache: 'no-store' });
    if (!req || typeof req.then !== 'function') return Promise.resolve();
    return req.then(function (res) {
      return res && res.ok ? res.json() : null;
    }).then(function (data) {
      if (!data || !Array.isArray(data.runs)) return;
      state.homeRuns = data.runs;
      if (!state.view) {
        syncRunSelect();
        if (state.route === 'home') renderNow();
      }
    }).catch(function () {});
  }
  function refresh() {
    return fetch('/api/run?run=' + encodeURIComponent(state.runId)).then(function (res) {
      if (!res.ok) throw new Error('Run data unavailable');
      return res.text();
    }).then(function (text) {
      if (text === state.lastText) return;
      state.lastText = text;
      state.view = JSON.parse(text);
      state.runId = state.view.runId || state.runId;
      render(false);
      var sheetEl = document.getElementById('artifact-sheet');
      if (activeSourceRef && sheetEl && !sheetEl.hidden && activeSourceRef.runId === state.runId) {
        fetchAndRenderSourceInspector(activeSourceRef, true);
      }
    }).catch(function () {
      replace(document.getElementById('run-head'), add(document.createDocumentFragment(), el('div', 'meta fail', 'Could not load this analysis. Check that the server is running and refresh.')));
    });
  }

  window.CTI = {
    state: state, el: el, add: add, clear: clear, replace: replace, humanise: humanise, capital: capital, when: when, plural: plural,
    analyst: analyst, testMode: testMode, journey: journey, statusMark: statusMark, actorMark: actorMark, lifecycle: lifecycle, artifactLink: artifactLink,
    linkButton: linkButton, actButton: actButton, setBlocked: setBlocked, sectionHead: sectionHead, kv: kv, externalLink: externalLink, bindDraft: bindDraft,
    dropDrafts: dropDrafts, field: field, selectInput: selectInput, textInput: textInput, openSheet: openSheet, openRichSheet: openRichSheet, openSourceInspector: openSourceInspector, viewArtifact: viewArtifact,
    postAction: postAction, go: go, navigate: navigate, selectTab: selectTab, switchRun: switchRun, render: render, refresh: refresh, panes: panes,
    setSettingsTab: setSettingsTab, syncSettingsTabs: syncSettingsTabs,
    ACCESS_PROFILES: ACCESS_PROFILES, access: getAccess, setAccessRole: setAccessRole, syncAccessShell: syncAccessShell,
    PROCESS_STEPS: PROCESS_STEPS, computeProcessSteps: computeProcessSteps, renderProcessBar: renderProcessBar,
    STEP_MARK: STEP_MARK
  };

  /* ---------- Wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var analystInput = document.getElementById('analyst-id');
    try { analystInput.value = localStorage.getItem('cti_reviewer_id') || ''; } catch (e) { /* storage unavailable */ }
    var testInput = document.getElementById('test-mode');
    var testWrap = document.getElementById('test-mode-wrap');
    function syncTestModeUi() {
      if (testWrap && testInput) testWrap.classList.toggle('is-active', Boolean(testInput.checked));
    }
    if (testInput) {
      try { testInput.checked = localStorage.getItem('cti_test_mode') === '1'; } catch (e) { /* storage unavailable */ }
      syncTestModeUi();
      testInput.addEventListener('change', function () {
        try { localStorage.setItem('cti_test_mode', testInput.checked ? '1' : '0'); } catch (e) { /* storage unavailable */ }
        syncTestModeUi();
        render(true);
      });
    }
    try {
      var savedRole = normalizeAccessRole(localStorage.getItem('cti_access_role'));
      if (savedRole) state.accessRole = savedRole;
    } catch (e) { /* storage unavailable */ }
    syncAccessShell();
    var roleBtnAnalyst = document.getElementById('role-btn-analyst');
    var roleBtnStakeholder = document.getElementById('role-btn-stakeholder');
    if (roleBtnAnalyst) roleBtnAnalyst.addEventListener('click', function () { setAccessRole('analyst'); });
    if (roleBtnStakeholder) roleBtnStakeholder.addEventListener('click', function () { setAccessRole('stakeholder'); });
    var authAccount = document.getElementById('auth-account');
    var signOut = document.getElementById('sign-out');
    function checkAuthSession() {
      fetch('/api/auth/session', { cache: 'no-store' }).then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data.error || 'Authentication status could not be checked.');
          return data;
        });
      }).then(function (session) {
        if (session.enabled && !session.authenticated) {
          window.location.assign('/');
          return;
        }
        if (session.enabled && session.user) {
          analystInput.value = session.user.username;
          analystInput.readOnly = true;
          analystInput.classList.remove('missing');
          authAccount.textContent = session.user.displayName;
          authAccount.hidden = false;
          signOut.hidden = false;
          var serverRole = normalizeAccessRole(session.user.role || session.user.accessLevel);
          if (serverRole !== (state.authRole || '')) {
            state.authRole = serverRole || null;
            syncAccessShell();
            applyRoute();
          }
        } else {
          analystInput.readOnly = false;
          authAccount.hidden = true;
          signOut.hidden = true;
          if (state.authRole) {
            state.authRole = null;
            syncAccessShell();
          }
        }
      }).catch(function () {});
    }
    checkAuthSession();
    window.setInterval(checkAuthSession, 60000);
    signOut.addEventListener('click', function () {
      fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        .then(function () { window.location.assign('/'); });
    });
    var analystTimer = null;
    analystInput.addEventListener('input', function () {
      try { localStorage.setItem('cti_reviewer_id', analyst()); } catch (e) { /* storage unavailable */ }
      analystInput.classList.toggle('missing', !analyst());
      setBusy(state.busy);
      window.clearTimeout(analystTimer);
      analystTimer = window.setTimeout(function () { render(true); }, 400);
    });

    document.getElementById('run-select').addEventListener('change', function (e) { switchRun(e.target.value); });
    window.addEventListener('hashchange', applyRoute);
    document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);
    document.getElementById('sheet-backdrop').addEventListener('click', closeSheet);
    document.getElementById('btn-copy-sheet').addEventListener('click', function () {
      var pre = document.getElementById('viewer');
      var text = (pre && !pre.hidden) ? pre.textContent : sheetCopyText;
      navigator.clipboard.writeText(text).catch(function () { /* user can still select the text */ });
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
      if (state.route === 'review' && window.CTI.reviewKey && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target && e.target.matches && e.target.matches('input, textarea, select'))) window.CTI.reviewKey(e);
      if (state.route !== 'home' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && e.target.matches && e.target.matches('input, textarea, select')) return;
      if (e.key === 'j' || e.key === 'J') { e.preventDefault(); homeMove(1); }
      if (e.key === 'k' || e.key === 'K') { e.preventDefault(); homeMove(-1); }
    });
    document.getElementById('main').addEventListener('focusout', function () {
      window.setTimeout(function () { if (state.pendingRender && !isTyping()) render(false); }, 60);
    });

    var themeToggle = document.getElementById('theme-toggle');
    function syncTheme() {
      var dark = document.documentElement.classList.contains('dark');
      themeToggle.textContent = dark ? 'Light theme' : 'Dark theme';
      themeToggle.setAttribute('aria-pressed', String(dark));
    }
    themeToggle.addEventListener('click', function () {
      var dark = !document.documentElement.classList.contains('dark');
      document.documentElement.classList.toggle('dark', dark);
      try { localStorage.setItem('app_theme', dark ? 'dark' : 'light'); } catch (e) { /* storage unavailable */ }
      syncTheme();
    });
    document.getElementById('btn-refresh-models').addEventListener('click', function () {
      if (state.settingsLoaded) loadModels();
      else loadSavedModel().then(function () { if (state.settingsLoaded) loadModels(); });
    });
    document.getElementById('copilot-model').addEventListener('change', function (event) {
      state.draftModel = event.target.value || null;
      updateModelControls();
      settingsMessage(modelsChanged() ? 'Unsaved changes. Stages using the default will follow this model.' : 'No unsaved changes.');
    });
    document.getElementById('btn-discard-models').addEventListener('click', function () {
      state.draftModel = state.copilotModel;
      state.draftStages = {};
      Object.keys(state.stageModels).forEach(function (id) { state.draftStages[id] = state.stageModels[id].model; });
      renderModelSettings();
      settingsMessage('Unsaved changes discarded.');
    });
    document.getElementById('btn-save-model').addEventListener('click', function () {
      if (state.modelSaving || state.modelLoading || state.busy) return;
      var stages = {};
      Object.keys(state.draftStages).forEach(function (id) {
        stages[id] = { provider: 'github-copilot-sdk', model: state.draftStages[id] };
      });
      state.modelSaving = true;
      updateModelControls();
      settingsMessage('Checking model availability and saving...');
      postAction({ action: 'save-copilot-settings', model: state.draftModel, stages: stages }, 'Saving model settings').then(function (data) {
        if (!data || !data.ok) {
          settingsMessage(data && data.error || 'Could not save the model. Refresh models and retry.', true);
          return;
        }
        state.copilotModel = data.settings.model;
        state.stageModels = data.settings.stages;
        renderModelSettings();
        settingsMessage('Saved. Future AI invocations use these assignments. Recorded answers are unchanged.');
        render(true);
      }).finally(function () {
        state.modelSaving = false;
        updateModelControls();
      });
    });
    syncTheme();
    SETTINGS_TABS.forEach(function (key, idx) {
      var tabBtn = document.getElementById('settings-tab-' + key);
      if (!tabBtn) return;
      tabBtn.addEventListener('click', function () { setSettingsTab(key, false); });
      tabBtn.addEventListener('keydown', function (e) {
        var nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SETTINGS_TABS.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = SETTINGS_TABS.length - 1;
        if (nextIdx >= 0) {
          e.preventDefault();
          setSettingsTab(SETTINGS_TABS[nextIdx], true);
        }
      });
    });

    if (window.CTI.initBrief) window.CTI.initBrief();
    try {
      var bootRunsEl = document.getElementById('initial-runs');
      if (bootRunsEl && bootRunsEl.textContent) {
        var bootRuns = JSON.parse(bootRunsEl.textContent);
        if (Array.isArray(bootRuns)) state.homeRuns = bootRuns;
      }
    } catch (e) { /* ignore non-JSON template placeholder */ }
    applyRoute();
    prefetchHomeRuns();
    refresh();
    loadSavedModel();
    window.setInterval(function () { if (!document.hidden && !state.busy) refresh(); }, pollMs);
  });
})();
