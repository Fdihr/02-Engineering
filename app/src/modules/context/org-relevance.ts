import { err, ok, type Result } from "../../core/result.js";
import {
  readModelIdentity,
  type ModelIdentity
} from "../../core/model-identity.js";
import type {
  ApprovedMemoScope,
  ApprovedResearchQuestion
} from "../../core/types.js";
import type { ArtifactBinding } from "../assurance/types.js";
import {
  boundedString,
  boundedStringArray,
  canonicalJson,
  hasOnlyKeys,
  isRecord,
  nonEmptyString,
  pathSafeId,
  positiveInteger,
  readArtifactBinding,
  sha256Text,
  validTime
} from "../assurance/validators.js";
import type { ChallengeRecord } from "../synthesis/challenge.js";
import {
  claimAliasesFromChallenge,
  type PerformedAdjudication
} from "../synthesis/key-judgement-stage.js";
import type { BuiltClaim, SynthesisBuildRecord } from "../synthesis/types.js";
import {
  enabledContextCards,
  isOrgContextCategory,
  isOrgContextDomain,
  validateOrganizationalContextDataPoints,
  type OrgContextCategory,
  type OrgContextDomain,
  type OrganizationalContextCard,
  type OrganizationalContextDataPoint,
  type OrganizationalContextPack
} from "./org-context.js";

export const ORG_RELEVANCE_REQUEST_SCHEMA_VERSION =
  "organizational-relevance-request-v1" as const;
export const ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION =
  "organizational-relevance-copilot-response-v1" as const;
export const ORG_RELEVANCE_RECORD_SCHEMA_VERSION =
  "organizational-relevance-record-v1" as const;
export const ORG_RELEVANCE_PROMPT_VERSION = "org-relevance-prompt-v1" as const;
export const ORG_RELEVANCE_PROVIDER = "github-copilot-vscode" as const;
export const ORG_RELEVANCE_MODEL = "not-exposed-by-host" as const;

export const ORG_RELEVANCE_LEVELS = [
  "direct",
  "indirect",
  "watch",
  "none"
] as const;
export const ORG_PATHWAY_RELEVANCE_LEVELS = [
  "direct",
  "indirect",
  "watch"
] as const;
export const ORG_PATHWAY_HORIZONS = [
  "immediate",
  "near-term",
  "medium-term"
] as const;

export type OrgRelevanceLevel = (typeof ORG_RELEVANCE_LEVELS)[number];
export type OrgPathwayRelevanceLevel =
  (typeof ORG_PATHWAY_RELEVANCE_LEVELS)[number];
export type OrgPathwayHorizon = (typeof ORG_PATHWAY_HORIZONS)[number];

export type OrgRelevancePromptClaim = {
  alias: string;
  claimId: string;
  statement: string;
  kind: BuiltClaim["kind"];
  status: "accepted" | "contested";
  confidenceLevel: Exclude<BuiltClaim["confidence"]["level"], "unknown">;
  confidenceCeiling: Exclude<BuiltClaim["confidenceCeiling"], "unknown">;
};

export type OrgRelevancePromptCard = {
  id: string;
  category: OrgContextCategory;
  domain: OrgContextDomain;
  title: string;
  statement: string;
  dataPoints?: OrganizationalContextDataPoint[];
  verifyInternally?: string;
};

export type OrganizationalRelevanceRequest = {
  schemaVersion: typeof ORG_RELEVANCE_REQUEST_SCHEMA_VERSION;
  id: string;
  preparedAt: string;
  runId: string;
  stage: "org-relevance";
  promptVersion: typeof ORG_RELEVANCE_PROMPT_VERSION;
  provider: typeof ORG_RELEVANCE_PROVIDER;
  model: typeof ORG_RELEVANCE_MODEL;
  organizationName: string;
  contextPackVersion: number;
  buildRecord: ArtifactBinding;
  challengeRecord: ArtifactBinding;
  adjudication: ArtifactBinding;
  approvedQuestion: ArtifactBinding;
  approvedScope: ArtifactBinding | null;
  contextPackSnapshot: ArtifactBinding;
  claims: OrgRelevancePromptClaim[];
  contextCards: OrgRelevancePromptCard[];
  prompt: {
    system: string;
    user: string;
  };
};

export type OrganizationalRelevancePathwayProposal = {
  relevance: OrgPathwayRelevanceLevel;
  category: OrgContextCategory;
  statement: string;
  mechanism: string;
  horizon: OrgPathwayHorizon;
  claimAliases: string[];
  contextCardIds: string[];
};

export type OrganizationalRelevanceResponse = {
  schemaVersion: typeof ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION;
  requestId: string;
  completedAt: string;
  provider: string;
  model: string;
  overallRelevance: OrgRelevanceLevel;
  headline: string;
  pathways: OrganizationalRelevancePathwayProposal[];
  internalVerificationGaps: string[];
};

export type OrganizationalRelevancePathway = {
  id: string;
  relevance: OrgPathwayRelevanceLevel;
  category: OrgContextCategory;
  statement: string;
  mechanism: string;
  horizon: OrgPathwayHorizon;
  claimIds: string[];
  claimAliases: string[];
  contextCardIds: string[];
};

export type OrganizationalRelevanceRecord = {
  schemaVersion: typeof ORG_RELEVANCE_RECORD_SCHEMA_VERSION;
  id: string;
  recordedAt: string;
  runId: string;
  stage: "org-relevance";
  promptVersion: typeof ORG_RELEVANCE_PROMPT_VERSION;
  organizationName: string;
  contextPackVersion: number;
  request: ArtifactBinding;
  rawResponse: ArtifactBinding;
  buildRecord: ArtifactBinding;
  challengeRecord: ArtifactBinding;
  adjudication: ArtifactBinding;
  approvedQuestion: ArtifactBinding;
  approvedScope: ArtifactBinding | null;
  contextPackSnapshot: ArtifactBinding;
  modelIdentity: ModelIdentity;
  overallRelevance: OrgRelevanceLevel;
  headline: string;
  pathways: OrganizationalRelevancePathway[];
  internalVerificationGaps: string[];
};

export type MemoOrganizationalImplications = {
  organizationName: string;
  overallRelevance: OrgRelevanceLevel;
  headline: string;
  contextPackVersion: number;
  pathways: Array<{
    id: string;
    relevance: OrgPathwayRelevanceLevel;
    category: OrgContextCategory;
    statement: string;
    mechanism: string;
    horizon: OrgPathwayHorizon;
    claimIds: string[];
    contextCards: Array<{
      id: string;
      category: OrgContextCategory;
      domain: OrgContextDomain;
      title: string;
      statement: string;
      dataPoints?: OrganizationalContextDataPoint[];
      verifyInternally?: string;
    }>;
  }>;
  internalVerificationGaps: string[];
};

export type OrgRelevanceError =
  | { code: "INVALID_ORG_RELEVANCE_INPUT" }
  | { code: "NO_ADJUDICATED_CLAIMS_FOR_ORG_RELEVANCE" }
  | { code: "INVALID_ORG_RELEVANCE_REQUEST" }
  | { code: "INVALID_ORG_RELEVANCE_RESPONSE" }
  | { code: "ORG_RELEVANCE_REQUEST_MISMATCH" }
  | { code: "ORG_RELEVANCE_LEVEL_PATHWAY_MISMATCH" }
  | { code: "ORG_RELEVANCE_UNKNOWN_CLAIM_ALIAS"; alias: string }
  | { code: "ORG_RELEVANCE_UNKNOWN_CONTEXT_CARD"; cardId: string }
  | { code: "ORG_RELEVANCE_CATEGORY_CARD_MISMATCH"; category: string }
  | { code: "ORG_RELEVANCE_RAW_ALIAS_IN_PROSE" }
  | { code: "INVALID_ORG_RELEVANCE_RECORD" };

const RELEVANCE_RANK: Record<OrgRelevanceLevel, number> = {
  none: 0,
  watch: 1,
  indirect: 2,
  direct: 3
};

const RAW_CLAIM_ALIAS_RE = /\[claim:[^\]]*\]|\bc\d{2,}\b/i;

const isRelevanceLevel = (value: unknown): value is OrgRelevanceLevel =>
  typeof value === "string" &&
  (ORG_RELEVANCE_LEVELS as readonly string[]).includes(value);

const isPathwayRelevance = (
  value: unknown
): value is OrgPathwayRelevanceLevel =>
  typeof value === "string" &&
  (ORG_PATHWAY_RELEVANCE_LEVELS as readonly string[]).includes(value);

const isPathwayHorizon = (value: unknown): value is OrgPathwayHorizon =>
  typeof value === "string" &&
  (ORG_PATHWAY_HORIZONS as readonly string[]).includes(value);

const sameBinding = (left: ArtifactBinding, right: ArtifactBinding): boolean =>
  left.artifactRef === right.artifactRef &&
  left.artifactSha256 === right.artifactSha256;

const sameNullableBinding = (
  left: ArtifactBinding | null,
  right: ArtifactBinding | null
): boolean =>
  left === null || right === null
    ? left === right
    : sameBinding(left, right);

export const buildOrgRelevancePrompts = (input: {
  organizationName: string;
  question: string;
  geographies: string[];
  windowFrom: string;
  windowTo: string;
  audience?: string;
  purpose?: string;
  claims: OrgRelevancePromptClaim[];
  contextCards: OrgRelevancePromptCard[];
}): { system: string; user: string } => {
  const system = [
    `You are the post-adjudication Organizational Relevance Assessor for ${input.organizationName}.`,
    "Your task is to assess whether and how adjudicated external intelligence findings create operational, cyber, physical-security, geopolitical, or supply-chain implications for the organization using ONLY:",
    "1) the adjudicated external claims provided below, and",
    "2) the governed organizational context cards provided below.",
    "Non-negotiable governance rules:",
    "- Post-adjudication boundary: Do not alter, invent, or upgrade external facts or confidence levels.",
    "- Dual lineage required: Every pathway MUST cite at least one external claim alias in claimAliases (e.g. [\"c01\"]) AND at least one governed organizational context card ID in contextCardIds (e.g. [\"ctx-tech-edge-vulns\"]).",
    `- Never invent internal state: Context cards describe strategic exposure classes, NOT live internal asset inventory, patch status, vendor deployment, or personnel locations. Never assert that ${input.organizationName} runs a vulnerable product/version, uses an unconfirmed supplier, or has staff at an incident site unless an external claim explicitly proves it. Frame software/CVE, supplier, or regional threats as conditional exposure pathways and list concrete internal checks in internalVerificationGaps.`,
    `- Governed data points: Some context cards include \`dataPoints\` (specific corporate hubs, factories, marshalling ports, maritime/land corridors, critical material classes, or regulatory regimes). Use matching \`dataPoints\` to ground geographic, operational, supply-chain, or regulatory pathways accurately, without inventing unlisted sites or assuming live asset/personnel state.`,
    "- Honest no-exposure outcome: If the adjudicated claims have no plausible pathway to any enabled context card, return overallRelevance: \"none\" and pathways: [], with a clear one-sentence headline explaining why no direct operational exposure is identified.",
    "- Relevance levels: \"direct\" (explicitly names the organization, its confirmed assets/sites/corridors, or an immediate operational dependency), \"indirect\" (plausible conditional exposure via sector targeting, widely deployed enterprise/OT technology class, regional footprint, or supply chain requiring internal verification), \"watch\" (horizon/regulatory/ecosystem trend worth monitoring), or \"none\" (no plausible pathway).",
    "- Consistency rule: When pathways is empty, overallRelevance MUST be \"none\". When pathways is non-empty (1 to 4 pathways), overallRelevance MUST equal the highest relevance among pathways (\"direct\" > \"indirect\" > \"watch\").",
    "- Clean executive prose: Do NOT put [claim:...] tags or raw alias codes like c01 inside headline, statement, mechanism, or internalVerificationGaps; put aliases only in claimAliases.",
    "Return one strict JSON object only with keys: overallRelevance, headline, pathways, internalVerificationGaps.",
    "Each pathway object must contain exact keys: relevance, category, statement, mechanism, horizon, claimAliases, contextCardIds."
  ].join("\n");

  const user = canonicalJson({
    promptVersion: ORG_RELEVANCE_PROMPT_VERSION,
    organizationName: input.organizationName,
    researchQuestion: {
      question: input.question,
      geographies: input.geographies,
      timeWindow: { from: input.windowFrom, to: input.windowTo },
      ...(input.audience ? { audience: input.audience } : {}),
      ...(input.purpose ? { purpose: input.purpose } : {})
    },
    limits: {
      maxHeadlineChars: 320,
      maxPathways: 4,
      maxStatementChars: 360,
      maxMechanismChars: 300,
      maxInternalVerificationGaps: 4,
      maxInternalVerificationGapChars: 240
    },
    adjudicatedExternalClaims: input.claims,
    organizationalContextCards: input.contextCards
  });

  return { system, user };
};

export const createOrganizationalRelevanceRequest = (input: {
  runId: string;
  preparedAt: string;
  buildRecord: SynthesisBuildRecord;
  buildRecordArtifact: ArtifactBinding;
  challengeRecord: ChallengeRecord;
  challengeRecordArtifact: ArtifactBinding;
  adjudication: PerformedAdjudication;
  adjudicationArtifact: ArtifactBinding;
  approvedQuestion: ApprovedResearchQuestion;
  approvedQuestionArtifact: ArtifactBinding;
  approvedScope?: ApprovedMemoScope;
  approvedScopeArtifact?: ArtifactBinding | null;
  contextPack: OrganizationalContextPack;
  contextPackSnapshotArtifact: ArtifactBinding;
}): Result<OrganizationalRelevanceRequest, OrgRelevanceError> => {
  if (
    !pathSafeId(input.runId) ||
    !validTime(input.preparedAt) ||
    input.buildRecord.runId !== input.runId ||
    input.challengeRecord.runId !== input.runId ||
    input.adjudication.runId !== input.runId ||
    input.approvedQuestion.runId !== input.runId ||
    (input.approvedScope && input.approvedScope.runId !== input.runId) ||
    !sameBinding(input.adjudication.buildRecord, input.buildRecordArtifact) ||
    !sameBinding(
      input.adjudication.challengeRecord,
      input.challengeRecordArtifact
    )
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_INPUT" });
  }

  const aliasesResult = claimAliasesFromChallenge(
    input.buildRecord,
    input.challengeRecord
  );
  if (!aliasesResult.ok) {
    return err({ code: "INVALID_ORG_RELEVANCE_INPUT" });
  }
  const aliasByClaimId = new Map<string, string>(
    Object.entries(aliasesResult.value).map(([alias, claimId]) => [
      claimId,
      alias
    ])
  );
  const statusByClaimId = new Map(
    input.adjudication.claims.map((entry) => [entry.claimId, entry.status])
  );

  const claims: OrgRelevancePromptClaim[] = [];
  for (const claim of input.buildRecord.synthesis.claims) {
    const status = statusByClaimId.get(claim.id);
    const alias = aliasByClaimId.get(claim.id);
    if (!status || !alias) {
      return err({ code: "INVALID_ORG_RELEVANCE_INPUT" });
    }
    if (status === "rejected") {
      continue;
    }
    if (
      claim.confidence.level === "unknown" ||
      claim.confidenceCeiling === "unknown"
    ) {
      return err({ code: "INVALID_ORG_RELEVANCE_INPUT" });
    }
    claims.push({
      alias,
      claimId: claim.id,
      statement: claim.statement,
      kind: claim.kind,
      status,
      confidenceLevel: claim.confidence.level,
      confidenceCeiling: claim.confidenceCeiling
    });
  }
  claims.sort((left, right) => left.alias.localeCompare(right.alias));
  if (claims.length === 0) {
    return err({ code: "NO_ADJUDICATED_CLAIMS_FOR_ORG_RELEVANCE" });
  }

  const cards: OrgRelevancePromptCard[] = enabledContextCards(
    input.contextPack
  ).map((card: OrganizationalContextCard) => ({
    id: card.id,
    category: card.category,
    domain: card.domain,
    title: card.title,
    statement: card.statement,
    ...(card.dataPoints && card.dataPoints.length > 0
      ? { dataPoints: card.dataPoints }
      : {}),
    ...(card.verifyInternally ? { verifyInternally: card.verifyInternally } : {})
  }));
  if (cards.length === 0) {
    return err({ code: "INVALID_ORG_RELEVANCE_INPUT" });
  }

  const approvedScopeBinding =
    input.approvedScopeArtifact !== undefined
      ? input.approvedScopeArtifact
      : input.approvedScope
        ? {
            artifactRef: input.approvedScope.artifactRef,
            artifactSha256: input.approvedScope.artifactSha256
          }
        : null;

  const prompt = buildOrgRelevancePrompts({
    organizationName: input.contextPack.organizationName,
    question: input.approvedQuestion.question,
    geographies: input.approvedQuestion.geographies,
    windowFrom: input.approvedQuestion.timeWindow.from,
    windowTo: input.approvedQuestion.timeWindow.to,
    audience: input.approvedScope?.audience.value,
    purpose: input.approvedScope?.purpose.value,
    claims,
    contextCards: cards
  });

  const body = {
    preparedAt: input.preparedAt,
    runId: input.runId,
    stage: "org-relevance" as const,
    promptVersion: ORG_RELEVANCE_PROMPT_VERSION,
    provider: ORG_RELEVANCE_PROVIDER,
    model: ORG_RELEVANCE_MODEL,
    organizationName: input.contextPack.organizationName,
    contextPackVersion: input.contextPack.version,
    buildRecord: input.buildRecordArtifact,
    challengeRecord: input.challengeRecordArtifact,
    adjudication: input.adjudicationArtifact,
    approvedQuestion: input.approvedQuestionArtifact,
    approvedScope: approvedScopeBinding,
    contextPackSnapshot: input.contextPackSnapshotArtifact,
    claims,
    contextCards: cards,
    prompt
  };

  return validateOrganizationalRelevanceRequest({
    schemaVersion: ORG_RELEVANCE_REQUEST_SCHEMA_VERSION,
    id: `org-relevance-request-${sha256Text(canonicalJson(body)).slice(0, 32)}`,
    ...body
  });
};

export const validateOrganizationalRelevanceRequest = (
  value: unknown
): Result<OrganizationalRelevanceRequest, OrgRelevanceError> => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "schemaVersion",
      "id",
      "preparedAt",
      "runId",
      "stage",
      "promptVersion",
      "provider",
      "model",
      "organizationName",
      "contextPackVersion",
      "buildRecord",
      "challengeRecord",
      "adjudication",
      "approvedQuestion",
      "approvedScope",
      "contextPackSnapshot",
      "claims",
      "contextCards",
      "prompt"
    ]) ||
    value.schemaVersion !== ORG_RELEVANCE_REQUEST_SCHEMA_VERSION ||
    !pathSafeId(value.id) ||
    !validTime(value.preparedAt) ||
    !pathSafeId(value.runId) ||
    value.stage !== "org-relevance" ||
    value.promptVersion !== ORG_RELEVANCE_PROMPT_VERSION ||
    value.provider !== ORG_RELEVANCE_PROVIDER ||
    value.model !== ORG_RELEVANCE_MODEL ||
    !boundedString(value.organizationName, 120) ||
    positiveInteger(value.contextPackVersion) === undefined ||
    !readArtifactBinding(value.buildRecord) ||
    !readArtifactBinding(value.challengeRecord) ||
    !readArtifactBinding(value.adjudication) ||
    !readArtifactBinding(value.approvedQuestion) ||
    (value.approvedScope !== null &&
      !readArtifactBinding(value.approvedScope)) ||
    !readArtifactBinding(value.contextPackSnapshot) ||
    !Array.isArray(value.claims) ||
    value.claims.length === 0 ||
    !Array.isArray(value.contextCards) ||
    value.contextCards.length === 0 ||
    !isRecord(value.prompt) ||
    !hasOnlyKeys(value.prompt, ["system", "user"]) ||
    !nonEmptyString(value.prompt.system) ||
    !nonEmptyString(value.prompt.user)
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_REQUEST" });
  }

  const validClaims = value.claims.every(
    (claim) =>
      isRecord(claim) &&
      hasOnlyKeys(claim, [
        "alias",
        "claimId",
        "statement",
        "kind",
        "status",
        "confidenceLevel",
        "confidenceCeiling"
      ]) &&
      Boolean(nonEmptyString(claim.alias)) &&
      Boolean(nonEmptyString(claim.claimId)) &&
      Boolean(nonEmptyString(claim.statement)) &&
      (claim.status === "accepted" || claim.status === "contested") &&
      (claim.confidenceLevel === "low" ||
        claim.confidenceLevel === "moderate" ||
        claim.confidenceLevel === "high") &&
      (claim.confidenceCeiling === "low" ||
        claim.confidenceCeiling === "moderate" ||
        claim.confidenceCeiling === "high")
  );
  const validCards = value.contextCards.every(
    (card) =>
      isRecord(card) &&
      hasOnlyKeys(card, [
        "id",
        "category",
        "domain",
        "title",
        "statement",
        ...(card.dataPoints !== undefined ? ["dataPoints"] : []),
        ...(card.verifyInternally !== undefined ? ["verifyInternally"] : [])
      ]) &&
      Boolean(pathSafeId(card.id)) &&
      isOrgContextCategory(card.category) &&
      isOrgContextDomain(card.domain) &&
      Boolean(boundedString(card.title, 160)) &&
      Boolean(boundedString(card.statement, 600)) &&
      (card.dataPoints === undefined ||
        Boolean(validateOrganizationalContextDataPoints(card.dataPoints))) &&
      (card.verifyInternally === undefined ||
        Boolean(boundedString(card.verifyInternally, 400)))
  );
  if (!validClaims || !validCards) {
    return err({ code: "INVALID_ORG_RELEVANCE_REQUEST" });
  }

  return ok(value as OrganizationalRelevanceRequest);
};

const parseJsonObject = (
  rawText: string
): Record<string, unknown> | undefined => {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    const value: unknown = JSON.parse(unfenced);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

export const parseOrgRelevanceModelJson = (
  rawText: string
): Result<
  {
    overallRelevance: OrgRelevanceLevel;
    headline: string;
    pathways: OrganizationalRelevancePathwayProposal[];
    internalVerificationGaps: string[];
  },
  OrgRelevanceError
> => {
  const parsed = parseJsonObject(rawText);
  if (!parsed) {
    return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
  }
  if (
    !hasOnlyKeys(parsed, [
      "overallRelevance",
      "headline",
      "pathways",
      "internalVerificationGaps"
    ]) ||
    !isRelevanceLevel(parsed.overallRelevance)
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
  }
  const headline = boundedString(parsed.headline, 360);
  const internalVerificationGaps = boundedStringArray(
    parsed.internalVerificationGaps,
    4,
    260
  );
  if (
    !headline ||
    !internalVerificationGaps ||
    !Array.isArray(parsed.pathways) ||
    parsed.pathways.length > 4
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
  }
  if (
    RAW_CLAIM_ALIAS_RE.test(headline) ||
    internalVerificationGaps.some((gap) => RAW_CLAIM_ALIAS_RE.test(gap))
  ) {
    return err({ code: "ORG_RELEVANCE_RAW_ALIAS_IN_PROSE" });
  }

  const pathways: OrganizationalRelevancePathwayProposal[] = [];
  for (const item of parsed.pathways) {
    if (
      !isRecord(item) ||
      !hasOnlyKeys(item, [
        "relevance",
        "category",
        "statement",
        "mechanism",
        "horizon",
        "claimAliases",
        "contextCardIds"
      ]) ||
      !isPathwayRelevance(item.relevance) ||
      !isOrgContextCategory(item.category) ||
      !isPathwayHorizon(item.horizon)
    ) {
      return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
    }
    const statement = boundedString(item.statement, 400);
    const mechanism = boundedString(item.mechanism, 340);
    const claimAliases = boundedStringArray(item.claimAliases, 8, 32);
    const contextCardIds = boundedStringArray(item.contextCardIds, 6, 80);
    if (
      !statement ||
      !mechanism ||
      !claimAliases ||
      claimAliases.length === 0 ||
      !contextCardIds ||
      contextCardIds.length === 0
    ) {
      return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
    }
    if (
      RAW_CLAIM_ALIAS_RE.test(statement) ||
      RAW_CLAIM_ALIAS_RE.test(mechanism)
    ) {
      return err({ code: "ORG_RELEVANCE_RAW_ALIAS_IN_PROSE" });
    }
    pathways.push({
      relevance: item.relevance,
      category: item.category,
      statement,
      mechanism,
      horizon: item.horizon,
      claimAliases: [...new Set(claimAliases)],
      contextCardIds: [...new Set(contextCardIds)]
    });
  }

  return ok({
    overallRelevance: parsed.overallRelevance,
    headline,
    pathways,
    internalVerificationGaps: [...new Set(internalVerificationGaps)]
  });
};

export const validateOrganizationalRelevanceResponse = (
  value: unknown
): Result<OrganizationalRelevanceResponse, OrgRelevanceError> => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "schemaVersion",
      "requestId",
      "completedAt",
      "provider",
      "model",
      "overallRelevance",
      "headline",
      "pathways",
      "internalVerificationGaps"
    ]) ||
    value.schemaVersion !== ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION ||
    !pathSafeId(value.requestId) ||
    !validTime(value.completedAt) ||
    !readModelIdentity({ provider: value.provider, model: value.model })
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
  }
  const parsedBody = parseOrgRelevanceModelJson(
    JSON.stringify({
      overallRelevance: value.overallRelevance,
      headline: value.headline,
      pathways: value.pathways,
      internalVerificationGaps: value.internalVerificationGaps
    })
  );
  if (!parsedBody.ok) {
    return parsedBody;
  }
  return ok({
    schemaVersion: ORG_RELEVANCE_RESPONSE_SCHEMA_VERSION,
    requestId: value.requestId as string,
    completedAt: value.completedAt as string,
    provider: (value.provider as string).trim(),
    model: (value.model as string).trim(),
    ...parsedBody.value
  });
};

export const recordOrganizationalRelevance = (input: {
  request: OrganizationalRelevanceRequest;
  requestArtifact: ArtifactBinding;
  response: OrganizationalRelevanceResponse;
  rawResponseArtifact: ArtifactBinding;
  recordedAt: string;
}): Result<OrganizationalRelevanceRecord, OrgRelevanceError> => {
  if (
    !validTime(input.recordedAt) ||
    input.response.requestId !== input.request.id
  ) {
    return err({ code: "ORG_RELEVANCE_REQUEST_MISMATCH" });
  }
  const modelIdentity = readModelIdentity({
    provider: input.response.provider,
    model: input.response.model
  });
  if (!modelIdentity) {
    return err({ code: "INVALID_ORG_RELEVANCE_RESPONSE" });
  }

  if (input.response.pathways.length === 0) {
    if (input.response.overallRelevance !== "none") {
      return err({ code: "ORG_RELEVANCE_LEVEL_PATHWAY_MISMATCH" });
    }
  } else {
    if (input.response.overallRelevance === "none") {
      return err({ code: "ORG_RELEVANCE_LEVEL_PATHWAY_MISMATCH" });
    }
    const highestRank = Math.max(
      ...input.response.pathways.map((pathway) => RELEVANCE_RANK[pathway.relevance])
    );
    if (RELEVANCE_RANK[input.response.overallRelevance] !== highestRank) {
      return err({ code: "ORG_RELEVANCE_LEVEL_PATHWAY_MISMATCH" });
    }
  }

  const claimIdByAlias = new Map(
    input.request.claims.map((claim) => [claim.alias, claim.claimId])
  );
  const cardById = new Map(
    input.request.contextCards.map((card) => [card.id, card])
  );

  const pathways: OrganizationalRelevancePathway[] = [];
  for (let index = 0; index < input.response.pathways.length; index += 1) {
    const proposal = input.response.pathways[index];
    const claimIds: string[] = [];
    for (const alias of proposal.claimAliases) {
      const claimId = claimIdByAlias.get(alias);
      if (!claimId) {
        return err({ code: "ORG_RELEVANCE_UNKNOWN_CLAIM_ALIAS", alias });
      }
      claimIds.push(claimId);
    }
    const matchedCards: OrgRelevancePromptCard[] = [];
    for (const cardId of proposal.contextCardIds) {
      const card = cardById.get(cardId);
      if (!card) {
        return err({ code: "ORG_RELEVANCE_UNKNOWN_CONTEXT_CARD", cardId });
      }
      matchedCards.push(card);
    }
    if (!matchedCards.some((card) => card.category === proposal.category)) {
      return err({
        code: "ORG_RELEVANCE_CATEGORY_CARD_MISMATCH",
        category: proposal.category
      });
    }
    pathways.push({
      id: `org-pathway-${String(index + 1).padStart(2, "0")}`,
      relevance: proposal.relevance,
      category: proposal.category,
      statement: proposal.statement,
      mechanism: proposal.mechanism,
      horizon: proposal.horizon,
      claimIds,
      claimAliases: proposal.claimAliases,
      contextCardIds: proposal.contextCardIds
    });
  }

  const body = {
    recordedAt: input.recordedAt,
    runId: input.request.runId,
    stage: "org-relevance" as const,
    promptVersion: input.request.promptVersion,
    organizationName: input.request.organizationName,
    contextPackVersion: input.request.contextPackVersion,
    request: input.requestArtifact,
    rawResponse: input.rawResponseArtifact,
    buildRecord: input.request.buildRecord,
    challengeRecord: input.request.challengeRecord,
    adjudication: input.request.adjudication,
    approvedQuestion: input.request.approvedQuestion,
    approvedScope: input.request.approvedScope,
    contextPackSnapshot: input.request.contextPackSnapshot,
    modelIdentity,
    overallRelevance: input.response.overallRelevance,
    headline: input.response.headline,
    pathways,
    internalVerificationGaps: input.response.internalVerificationGaps
  };

  return validateOrganizationalRelevanceRecord({
    schemaVersion: ORG_RELEVANCE_RECORD_SCHEMA_VERSION,
    id: `org-relevance-record-${sha256Text(canonicalJson(body)).slice(0, 32)}`,
    ...body
  });
};

export const validateOrganizationalRelevanceRecord = (
  value: unknown
): Result<OrganizationalRelevanceRecord, OrgRelevanceError> => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "schemaVersion",
      "id",
      "recordedAt",
      "runId",
      "stage",
      "promptVersion",
      "organizationName",
      "contextPackVersion",
      "request",
      "rawResponse",
      "buildRecord",
      "challengeRecord",
      "adjudication",
      "approvedQuestion",
      "approvedScope",
      "contextPackSnapshot",
      "modelIdentity",
      "overallRelevance",
      "headline",
      "pathways",
      "internalVerificationGaps"
    ]) ||
    value.schemaVersion !== ORG_RELEVANCE_RECORD_SCHEMA_VERSION ||
    !pathSafeId(value.id) ||
    !validTime(value.recordedAt) ||
    !pathSafeId(value.runId) ||
    value.stage !== "org-relevance" ||
    value.promptVersion !== ORG_RELEVANCE_PROMPT_VERSION ||
    !boundedString(value.organizationName, 120) ||
    positiveInteger(value.contextPackVersion) === undefined ||
    !readArtifactBinding(value.request) ||
    !readArtifactBinding(value.rawResponse) ||
    !readArtifactBinding(value.buildRecord) ||
    !readArtifactBinding(value.challengeRecord) ||
    !readArtifactBinding(value.adjudication) ||
    !readArtifactBinding(value.approvedQuestion) ||
    (value.approvedScope !== null &&
      !readArtifactBinding(value.approvedScope)) ||
    !readArtifactBinding(value.contextPackSnapshot) ||
    !isRecord(value.modelIdentity) ||
    !readModelIdentity(value.modelIdentity) ||
    !isRelevanceLevel(value.overallRelevance) ||
    !boundedString(value.headline, 360) ||
    !Array.isArray(value.pathways) ||
    value.pathways.length > 4 ||
    !boundedStringArray(value.internalVerificationGaps, 4, 260)
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_RECORD" });
  }

  if (
    (value.pathways.length === 0 && value.overallRelevance !== "none") ||
    (value.pathways.length > 0 && value.overallRelevance === "none")
  ) {
    return err({ code: "INVALID_ORG_RELEVANCE_RECORD" });
  }

  const validPathways = value.pathways.every(
    (pathway) =>
      isRecord(pathway) &&
      hasOnlyKeys(pathway, [
        "id",
        "relevance",
        "category",
        "statement",
        "mechanism",
        "horizon",
        "claimIds",
        "claimAliases",
        "contextCardIds"
      ]) &&
      Boolean(pathSafeId(pathway.id)) &&
      isPathwayRelevance(pathway.relevance) &&
      isOrgContextCategory(pathway.category) &&
      Boolean(boundedString(pathway.statement, 400)) &&
      Boolean(boundedString(pathway.mechanism, 340)) &&
      isPathwayHorizon(pathway.horizon) &&
      Boolean(boundedStringArray(pathway.claimIds, 8, 120)) &&
      (pathway.claimIds as string[]).length > 0 &&
      Boolean(boundedStringArray(pathway.claimAliases, 8, 32)) &&
      (pathway.claimAliases as string[]).length ===
        (pathway.claimIds as string[]).length &&
      Boolean(boundedStringArray(pathway.contextCardIds, 6, 80)) &&
      (pathway.contextCardIds as string[]).length > 0
  );
  if (!validPathways) {
    return err({ code: "INVALID_ORG_RELEVANCE_RECORD" });
  }

  return ok(value as OrganizationalRelevanceRecord);
};

export const projectMemoOrganizationalImplications = (
  record: OrganizationalRelevanceRecord,
  contextPack: OrganizationalContextPack
): Result<MemoOrganizationalImplications, OrgRelevanceError> => {
  const cardById = new Map(contextPack.cards.map((card) => [card.id, card]));
  const pathways: MemoOrganizationalImplications["pathways"] = [];
  for (const pathway of record.pathways) {
    const contextCards: MemoOrganizationalImplications["pathways"][number]["contextCards"] =
      [];
    for (const cardId of pathway.contextCardIds) {
      const card = cardById.get(cardId);
      if (!card || !card.enabled) {
        return err({ code: "ORG_RELEVANCE_UNKNOWN_CONTEXT_CARD", cardId });
      }
      contextCards.push({
        id: card.id,
        category: card.category,
        domain: card.domain,
        title: card.title,
        statement: card.statement,
        ...(card.dataPoints && card.dataPoints.length > 0
          ? { dataPoints: card.dataPoints }
          : {}),
        ...(card.verifyInternally
          ? { verifyInternally: card.verifyInternally }
          : {})
      });
    }
    pathways.push({
      id: pathway.id,
      relevance: pathway.relevance,
      category: pathway.category,
      statement: pathway.statement,
      mechanism: pathway.mechanism,
      horizon: pathway.horizon,
      claimIds: [...pathway.claimIds],
      contextCards
    });
  }
  return ok({
    organizationName: record.organizationName,
    overallRelevance: record.overallRelevance,
    headline: record.headline,
    contextPackVersion: record.contextPackVersion,
    pathways,
    internalVerificationGaps: [...record.internalVerificationGaps]
  });
};

export const validateMemoOrganizationalImplications = (
  value: unknown,
  allowedClaimIds?: ReadonlySet<string>
): boolean => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "organizationName",
      "overallRelevance",
      "headline",
      "contextPackVersion",
      "pathways",
      "internalVerificationGaps"
    ]) ||
    !boundedString(value.organizationName, 120) ||
    !isRelevanceLevel(value.overallRelevance) ||
    !boundedString(value.headline, 360) ||
    positiveInteger(value.contextPackVersion) === undefined ||
    !Array.isArray(value.pathways) ||
    value.pathways.length > 4 ||
    !boundedStringArray(value.internalVerificationGaps, 4, 260)
  ) {
    return false;
  }
  if (
    (value.pathways.length === 0 && value.overallRelevance !== "none") ||
    (value.pathways.length > 0 && value.overallRelevance === "none")
  ) {
    return false;
  }
  return value.pathways.every((pathway) => {
    if (
      !isRecord(pathway) ||
      !hasOnlyKeys(pathway, [
        "id",
        "relevance",
        "category",
        "statement",
        "mechanism",
        "horizon",
        "claimIds",
        "contextCards"
      ]) ||
      !pathSafeId(pathway.id) ||
      !isPathwayRelevance(pathway.relevance) ||
      !isOrgContextCategory(pathway.category) ||
      !boundedString(pathway.statement, 400) ||
      !boundedString(pathway.mechanism, 340) ||
      !isPathwayHorizon(pathway.horizon) ||
      !boundedStringArray(pathway.claimIds, 8, 120) ||
      (pathway.claimIds as string[]).length === 0 ||
      !Array.isArray(pathway.contextCards) ||
      pathway.contextCards.length === 0 ||
      pathway.contextCards.length > 6
    ) {
      return false;
    }
    if (
      allowedClaimIds &&
      (pathway.claimIds as string[]).some((id) => !allowedClaimIds.has(id))
    ) {
      return false;
    }
    return pathway.contextCards.every(
      (card) =>
        isRecord(card) &&
        hasOnlyKeys(card, [
          "id",
          "category",
          "domain",
          "title",
          "statement",
          ...(card.dataPoints !== undefined ? ["dataPoints"] : []),
          ...(card.verifyInternally !== undefined ? ["verifyInternally"] : [])
        ]) &&
        Boolean(pathSafeId(card.id)) &&
        isOrgContextCategory(card.category) &&
        isOrgContextDomain(card.domain) &&
        Boolean(boundedString(card.title, 160)) &&
        Boolean(boundedString(card.statement, 600)) &&
        (card.dataPoints === undefined ||
          Boolean(validateOrganizationalContextDataPoints(card.dataPoints))) &&
        (card.verifyInternally === undefined ||
          Boolean(boundedString(card.verifyInternally, 400)))
    );
  });
};

export const verifyOrgRelevanceLineage = (
  record: OrganizationalRelevanceRecord,
  expected: {
    runId: string;
    build: ArtifactBinding;
    challenge: ArtifactBinding;
    adjudication: ArtifactBinding;
    question: ArtifactBinding;
    scope: ArtifactBinding | null;
  }
): boolean =>
  record.runId === expected.runId &&
  sameBinding(record.buildRecord, expected.build) &&
  sameBinding(record.challengeRecord, expected.challenge) &&
  sameBinding(record.adjudication, expected.adjudication) &&
  sameBinding(record.approvedQuestion, expected.question) &&
  sameNullableBinding(record.approvedScope, expected.scope);
