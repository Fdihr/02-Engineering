import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  DEFAULT_STARTER_CONTEXT_PACK_PATH,
  ORG_CONTEXT_CATEGORIES,
  validateOrganizationalContextPack
} from "./org-context.js";
import {
  ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION,
  createOrganizationalRelevanceRequest,
  parseOrgRelevanceModelJson,
  projectMemoOrganizationalImplications,
  recordOrganizationalRelevance,
  validateOrganizationalRelevanceResponse
} from "./org-relevance.js";
import type { SynthesisBuildRecord } from "../synthesis/types.js";
import type { ChallengeRecord } from "../synthesis/challenge.js";
import type { PerformedAdjudication } from "../synthesis/key-judgement-stage.js";
import type { ApprovedMemoScope, ApprovedResearchQuestion } from "../../core/types.js";

const binding = (name: string) => ({
  artifactRef: `runs/run-1/${name}.json`,
  artifactSha256: "a".repeat(64)
});

const makeFixtures = async () => {
  const rawStarter = JSON.parse(
    await readFile(DEFAULT_STARTER_CONTEXT_PACK_PATH, "utf8")
  ) as unknown;
  const packResult = validateOrganizationalContextPack(rawStarter);
  assert.equal(packResult.ok, true);

  const buildRecord: SynthesisBuildRecord = {
    schemaVersion: "synthesis-build-record-v1",
    id: "build-1",
    recordedAt: "2026-04-20T09:00:00.000Z",
    runId: "run-1",
    reviewStatus: "reviewed",
    limitedEvidence: false,
    supersedesNoteIds: [],
    envelope: binding("envelope"),
    request: binding("build-req"),
    response: binding("build-resp"),
    invocation: {
      id: "inv-build-1",
      provider: "github-copilot-sdk",
      model: "gpt-test",
      startedAt: "2026-04-20T08:59:00.000Z",
      completedAt: "2026-04-20T09:00:00.000Z",
      freshSession: true,
      capturedBy: "test"
    },
    synthesis: {
      schemaVersion: "external-synthesis-v1",
      id: "ext-synth-1",
      createdAt: "2026-04-20T09:00:00.000Z",
      runId: "run-1",
      reviewStatus: "reviewed",
      sourceNoteIds: ["note-1"],
      supersedesNoteIds: [],
      claims: [
        {
          id: "claim-1",
          statement:
            "Threat actors compromised public-facing PHP Composer packages to deploy remote shells.",
          kind: "reported-fact",
          authority: "source-reporting",
          supportingObservationIds: ["obs-1"],
          supportingSourceNoteIds: ["note-1"],
          singleSourceDependent: false,
          independentSourceCount: 2,
          provisional: false,
          synthetic: false,
          confidence: {
            level: "high",
            rationale: "Confirmed by multiple advisories."
          },
          confidenceCeiling: "high",
          confidenceCeilingRuleId: "rule-high"
        },
        {
          id: "claim-2",
          statement: "Unverified forum rumor of broader compromise.",
          kind: "statement",
          authority: "source-reporting",
          supportingObservationIds: ["obs-2"],
          supportingSourceNoteIds: ["note-1"],
          singleSourceDependent: true,
          independentSourceCount: 1,
          provisional: true,
          synthetic: false,
          confidence: { level: "low", rationale: "Single source." },
          confidenceCeiling: "low",
          confidenceCeilingRuleId: "rule-low"
        }
      ],
      questionCoverage: [
        {
          irId: "IR-1",
          disposition: "covered",
          observationIds: ["obs-1"],
          sourceNoteIds: ["note-1"],
          provisional: false
        }
      ],
      intelligenceGaps: [],
      limitations: [],
      sourceAppendix: [],
      limitedEvidence: false,
      delta: {
        status: "not-computed",
        reason: "no-prior-synthesis",
        claims: []
      }
    }
  };

  const challengeRecord: ChallengeRecord = {
    schemaVersion: "synthesis-challenge-record-v1",
    id: "challenge-1",
    recordedAt: "2026-04-20T09:05:00.000Z",
    runId: "run-1",
    reviewStatus: "reviewed",
    limitedEvidence: false,
    buildRecord: binding("build"),
    request: binding("challenge-req"),
    response: binding("challenge-resp"),
    invocation: {
      id: "inv-challenge-1",
      provider: "github-copilot-sdk",
      model: "gpt-test",
      startedAt: "2026-04-20T09:04:00.000Z",
      completedAt: "2026-04-20T09:05:00.000Z",
      freshSession: true,
      capturedBy: "test"
    },
    results: [
      {
        id: "chal-1",
        claimId: "claim-1",
        claimAlias: "c01",
        check: "independence-overstatement",
        verdict: "none"
      },
      {
        id: "chal-2",
        claimId: "claim-2",
        claimAlias: "c02",
        check: "independence-overstatement",
        verdict: "none"
      }
    ],
    metrics: {
      schemaVersion: "synthesis-challenge-metrics-v1",
      runId: "run-1",
      claimCount: 2,
      checklistItemCount: 2,
      challengesRaised: 0,
      challengeRate: 0,
      raisedByClaim: [
        { claimId: "claim-1", raised: 0 },
        { claimId: "claim-2", raised: 0 }
      ],
      raisedByCheck: [{ check: "independence-overstatement", raised: 0 }],
      upheldOverRaised: null
    }
  };

  const adjudication: PerformedAdjudication = {
    schemaVersion: "synthesis-adjudication-v1",
    id: "adj-1",
    createdAt: "2026-04-20T09:10:00.000Z",
    runId: "run-1",
    adjudicationStatus: "performed",
    reviewStatus: "reviewed",
    limitedEvidence: false,
    buildRecord: binding("build"),
    challengeRecord: binding("challenge"),
    claims: [
      { claimId: "claim-1", status: "accepted", openChallengeIds: [] },
      { claimId: "claim-2", status: "rejected", openChallengeIds: [] }
    ]
  };

  const approvedQuestion: ApprovedResearchQuestion = {
    id: "rq-1",
    runId: "run-1",
    scopeVersion: 1,
    question: "What happened in the PHP2Shell supply-chain compromise?",
    rationale: "Assess engineering software supply-chain exposure.",
    geographies: ["Global"],
    timeWindow: {
      from: "2026-04-01T00:00:00.000Z",
      to: "2026-04-20T00:00:00.000Z"
    },
    status: "approved",
    approvedBy: "analyst-1",
    approvedAt: "2026-04-20T08:00:00.000Z",
    artifactRef: "runs/run-1/approved-research-question.json",
    artifactSha256: "b".repeat(64)
  };

  const approvedScope: ApprovedMemoScope = {
    id: "scope-1",
    runId: "run-1",
    version: 1,
    purpose: { value: "Assess software supply-chain exposure", origin: "human" },
    researchThesis: {
      value: "PHP supply-chain compromise affects developer environments",
      origin: "human"
    },
    threatTopic: { value: "PHP2Shell supply-chain incident", origin: "human" },
    audience: { value: "Executive Security Leadership", origin: "human" },
    geographies: { value: ["Global"], origin: "human" },
    timeWindow: {
      value: {
        from: "2026-04-01T00:00:00.000Z",
        to: "2026-04-20T00:00:00.000Z"
      },
      origin: "human"
    },
    includeOrganizationalRelevance: { value: true, origin: "human" },
    status: "approved",
    approvedBy: "analyst-1",
    approvedAt: "2026-04-20T08:00:00.000Z",
    artifactRef: "runs/run-1/approved-memo-scope.json",
    artifactSha256: "c".repeat(64)
  };

  return {
    pack: packResult.value,
    buildRecord,
    challengeRecord,
    adjudication,
    approvedQuestion,
    approvedScope
  };
};

test("starter Vestas context pack covers all five governed categories and both CTI and Physical Security", async () => {
  const rawStarter = JSON.parse(
    await readFile(DEFAULT_STARTER_CONTEXT_PACK_PATH, "utf8")
  ) as unknown;
  const parsed = validateOrganizationalContextPack(rawStarter);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.value.organizationName, "Vestas");
  assert.ok(parsed.value.cards.length >= 15);
  for (const category of ORG_CONTEXT_CATEGORIES) {
    assert.ok(
      parsed.value.cards.some((card) => card.category === category && card.enabled),
      `expected enabled card in category ${category}`
    );
  }
  assert.ok(parsed.value.cards.some((card) => card.domain === "cti"));
  assert.ok(
    parsed.value.cards.some((card) => card.domain === "physical-security")
  );
  assert.ok(parsed.value.cards.some((card) => card.domain === "both"));

  const mfgCard = parsed.value.cards.find(
    (card) => card.id === "ctx-ops-manufacturing"
  );
  assert.ok(mfgCard?.dataPoints && mfgCard.dataPoints.length >= 6);
  assert.ok(
    mfgCard.dataPoints.some((dp) => dp.label.includes("Szczecin"))
  );

  const edgeTechCard = parsed.value.cards.find(
    (card) => card.id === "ctx-tech-edge-vulns"
  );
  assert.equal(edgeTechCard?.dataPoints, undefined);

  const invalidDpPack = validateOrganizationalContextPack({
    ...(rawStarter as Record<string, unknown>),
    cards: [
      {
        ...parsed.value.cards[0]!,
        dataPoints: [{ label: "" }]
      }
    ]
  });
  assert.equal(invalidDpPack.ok, false);
});

test("organizational relevance enforces post-adjudication filtering and dual-lineage pathways", async () => {
  const fx = await makeFixtures();
  const reqResult = createOrganizationalRelevanceRequest({
    runId: "run-1",
    preparedAt: "2026-04-20T09:12:00.000Z",
    buildRecord: fx.buildRecord,
    buildRecordArtifact: binding("build"),
    challengeRecord: fx.challengeRecord,
    challengeRecordArtifact: binding("challenge"),
    adjudication: fx.adjudication,
    adjudicationArtifact: binding("adj"),
    approvedQuestion: fx.approvedQuestion,
    approvedQuestionArtifact: binding("question"),
    approvedScope: fx.approvedScope,
    contextPack: fx.pack,
    contextPackSnapshotArtifact: binding("context-pack")
  });
  assert.equal(reqResult.ok, true);
  if (!reqResult.ok) return;

  // Rejected claim c02 must not enter org-relevance prompt input
  assert.deepEqual(
    reqResult.value.claims.map((claim) => claim.alias),
    ["c01"]
  );
  // Enabled cards with dataPoints carry them into the org-relevance request & prompt
  const reqPortsCard = reqResult.value.contextCards.find(
    (card) => card.id === "ctx-ops-ports-vessels"
  );
  assert.ok(reqPortsCard?.dataPoints?.some((dp) => dp.label.includes("Esbjerg")));
  assert.match(reqResult.value.prompt.user, /Esbjerg, Denmark/);

  const responseResult = validateOrganizationalRelevanceResponse({
    schemaVersion: ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION,
    requestId: reqResult.value.id,
    completedAt: "2026-04-20T09:12:05.000Z",
    provider: "github-copilot-sdk",
    model: "gpt-test",
    overallRelevance: "indirect",
    headline:
      "No direct compromise of Vestas is reported, but engineering teams using PHP/Composer dependencies face conditional software supply-chain exposure.",
    pathways: [
      {
        relevance: "indirect",
        category: "technology",
        statement:
          "Web or developer environments pulling affected Composer packages could ingest remote-shell payloads if PHP tooling is present in internal or contractor stacks.",
        mechanism:
          "Connects confirmed Composer package compromise to developer pipeline and web/app runtime exposure classes.",
        horizon: "immediate",
        claimAliases: ["c01"],
        contextCardIds: ["ctx-tech-engineering-ip", "ctx-tech-edge-vulns"]
      }
    ],
    internalVerificationGaps: [
      "Check AppSec SBOM and CI/CD dependency manifests for the compromised Composer packages."
    ]
  });
  assert.equal(responseResult.ok, true);
  if (!responseResult.ok) return;

  const recordResult = recordOrganizationalRelevance({
    request: reqResult.value,
    requestArtifact: binding("org-req"),
    response: responseResult.value,
    rawResponseArtifact: binding("org-raw"),
    recordedAt: "2026-04-20T09:12:06.000Z"
  });
  assert.equal(recordResult.ok, true);
  if (!recordResult.ok) return;

  assert.deepEqual(recordResult.value.pathways[0]?.claimIds, ["claim-1"]);
  const projected = projectMemoOrganizationalImplications(
    recordResult.value,
    fx.pack
  );
  assert.equal(projected.ok, true);
  if (!projected.ok) return;
  assert.equal(projected.value.pathways[0]?.contextCards.length, 2);

  // Reject hallucinated/rejected claim alias c02
  const badClaimResponse = validateOrganizationalRelevanceResponse({
    ...responseResult.value,
    pathways: [
      {
        ...responseResult.value.pathways[0]!,
        claimAliases: ["c02"]
      }
    ]
  });
  assert.equal(badClaimResponse.ok, true);
  if (badClaimResponse.ok) {
    const rejected = recordOrganizationalRelevance({
      request: reqResult.value,
      requestArtifact: binding("org-req"),
      response: badClaimResponse.value,
      rawResponseArtifact: binding("org-raw"),
      recordedAt: "2026-04-20T09:12:06.000Z"
    });
    assert.deepEqual(rejected, {
      ok: false,
      error: { code: "ORG_RELEVANCE_UNKNOWN_CLAIM_ALIAS", alias: "c02" }
    });
  }

  // Reject raw [claim:c01] leak inside statement prose
  const rawAliasLeak = parseOrgRelevanceModelJson(
    JSON.stringify({
      overallRelevance: "indirect",
      headline: "Summary.",
      pathways: [
        {
          ...responseResult.value.pathways[0]!,
          statement: "Exposure via Composer [claim:c01]."
        }
      ],
      internalVerificationGaps: []
    })
  );
  assert.deepEqual(rawAliasLeak, {
    ok: false,
    error: { code: "ORG_RELEVANCE_RAW_ALIAS_IN_PROSE" }
  });
});
