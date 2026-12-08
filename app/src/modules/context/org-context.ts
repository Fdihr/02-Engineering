import { resolve } from "node:path";
import { err, ok, type Result } from "../../core/result.js";
import {
  boundedString,
  hasOnlyKeys,
  isRecord,
  pathSafeId,
  positiveInteger,
  validTime
} from "../assurance/validators.js";

export const ORG_CONTEXT_PACK_SCHEMA_VERSION =
  "organizational-context-pack-v1" as const;

export const ORG_CONTEXT_CATEGORIES = [
  "footprint",
  "operations",
  "market",
  "technology",
  "supply-chain"
] as const;

export const ORG_CONTEXT_DOMAINS = [
  "cti",
  "physical-security",
  "both"
] as const;

export type OrgContextCategory = (typeof ORG_CONTEXT_CATEGORIES)[number];
export type OrgContextDomain = (typeof ORG_CONTEXT_DOMAINS)[number];

export const MAX_ORG_CONTEXT_DATA_POINTS = 40 as const;

export type OrganizationalContextDataPoint = {
  label: string;
  detail?: string;
};

export type OrganizationalContextCard = {
  id: string;
  category: OrgContextCategory;
  domain: OrgContextDomain;
  title: string;
  statement: string;
  dataPoints?: OrganizationalContextDataPoint[];
  verifyInternally?: string;
  enabled: boolean;
};

export type OrganizationalContextPack = {
  schemaVersion: typeof ORG_CONTEXT_PACK_SCHEMA_VERSION;
  id: string;
  organizationName: string;
  version: number;
  updatedAt: string;
  updatedBy: string;
  governanceNote: string;
  cards: OrganizationalContextCard[];
};

export type OrgContextError =
  | { code: "INVALID_ORG_CONTEXT_PACK" }
  | { code: "INVALID_ORG_CONTEXT_CARD"; index: number }
  | { code: "DUPLICATE_ORG_CONTEXT_CARD_ID"; cardId: string }
  | { code: "NO_ENABLED_ORG_CONTEXT_CARDS" };

export const DEFAULT_STARTER_CONTEXT_PACK_PATH = resolve(
  "src/modules/context/packs/vestas-strategic-starter-v1.json"
);

export const LOCAL_CONTEXT_PACK_FILENAME = ".vestas-context-pack.json" as const;

export const isOrgContextCategory = (
  value: unknown
): value is OrgContextCategory =>
  typeof value === "string" &&
  (ORG_CONTEXT_CATEGORIES as readonly string[]).includes(value);

export const isOrgContextDomain = (value: unknown): value is OrgContextDomain =>
  typeof value === "string" &&
  (ORG_CONTEXT_DOMAINS as readonly string[]).includes(value);

export const validateOrganizationalContextDataPoints = (
  value: unknown
): OrganizationalContextDataPoint[] | undefined => {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_ORG_CONTEXT_DATA_POINTS
  ) {
    return undefined;
  }
  const items: OrganizationalContextDataPoint[] = [];
  for (const raw of value) {
    if (
      !isRecord(raw) ||
      !hasOnlyKeys(raw, [
        "label",
        ...(raw.detail !== undefined ? ["detail"] : [])
      ])
    ) {
      return undefined;
    }
    const label = boundedString(raw.label, 120);
    const detail =
      raw.detail === undefined ? undefined : boundedString(raw.detail, 220);
    if (!label || (raw.detail !== undefined && !detail)) {
      return undefined;
    }
    items.push({
      label,
      ...(detail ? { detail } : {})
    });
  }
  return items;
};

export const validateOrganizationalContextCard = (
  value: unknown,
  index: number
): Result<OrganizationalContextCard, OrgContextError> => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "id",
      "category",
      "domain",
      "title",
      "statement",
      "enabled",
      ...(value.dataPoints !== undefined ? ["dataPoints"] : []),
      ...(value.verifyInternally !== undefined ? ["verifyInternally"] : [])
    ])
  ) {
    return err({ code: "INVALID_ORG_CONTEXT_CARD", index });
  }
  const id = pathSafeId(value.id);
  const title = boundedString(value.title, 160);
  const statement = boundedString(value.statement, 600);
  const dataPoints =
    value.dataPoints === undefined
      ? undefined
      : Array.isArray(value.dataPoints) && value.dataPoints.length === 0
        ? []
        : validateOrganizationalContextDataPoints(value.dataPoints);
  const verifyInternally =
    value.verifyInternally === undefined
      ? undefined
      : boundedString(value.verifyInternally, 400);
  if (
    !id ||
    id.length > 80 ||
    !isOrgContextCategory(value.category) ||
    !isOrgContextDomain(value.domain) ||
    !title ||
    !statement ||
    typeof value.enabled !== "boolean" ||
    (value.dataPoints !== undefined && dataPoints === undefined) ||
    (value.verifyInternally !== undefined && !verifyInternally)
  ) {
    return err({ code: "INVALID_ORG_CONTEXT_CARD", index });
  }
  return ok({
    id,
    category: value.category,
    domain: value.domain,
    title,
    statement,
    ...(dataPoints && dataPoints.length > 0 ? { dataPoints } : {}),
    ...(verifyInternally ? { verifyInternally } : {}),
    enabled: value.enabled
  });
};

export const validateOrganizationalContextPack = (
  value: unknown
): Result<OrganizationalContextPack, OrgContextError> => {
  if (
    !isRecord(value) ||
    !hasOnlyKeys(value, [
      "schemaVersion",
      "id",
      "organizationName",
      "version",
      "updatedAt",
      "updatedBy",
      "governanceNote",
      "cards"
    ]) ||
    value.schemaVersion !== ORG_CONTEXT_PACK_SCHEMA_VERSION
  ) {
    return err({ code: "INVALID_ORG_CONTEXT_PACK" });
  }
  const id = pathSafeId(value.id);
  const organizationName = boundedString(value.organizationName, 120);
  const version = positiveInteger(value.version);
  const updatedAt = validTime(value.updatedAt);
  const updatedBy = boundedString(value.updatedBy, 120);
  const governanceNote = boundedString(value.governanceNote, 600);
  if (
    !id ||
    !organizationName ||
    version === undefined ||
    !updatedAt ||
    !updatedBy ||
    !governanceNote ||
    !Array.isArray(value.cards) ||
    value.cards.length === 0 ||
    value.cards.length > 60
  ) {
    return err({ code: "INVALID_ORG_CONTEXT_PACK" });
  }

  const cards: OrganizationalContextCard[] = [];
  const seenIds = new Set<string>();
  for (let index = 0; index < value.cards.length; index += 1) {
    const parsedCard = validateOrganizationalContextCard(value.cards[index], index);
    if (!parsedCard.ok) {
      return parsedCard;
    }
    if (seenIds.has(parsedCard.value.id)) {
      return err({
        code: "DUPLICATE_ORG_CONTEXT_CARD_ID",
        cardId: parsedCard.value.id
      });
    }
    seenIds.add(parsedCard.value.id);
    cards.push(parsedCard.value);
  }

  if (!cards.some((card) => card.enabled)) {
    return err({ code: "NO_ENABLED_ORG_CONTEXT_CARDS" });
  }

  return ok({
    schemaVersion: ORG_CONTEXT_PACK_SCHEMA_VERSION,
    id,
    organizationName,
    version,
    updatedAt,
    updatedBy,
    governanceNote,
    cards
  });
};

export const enabledContextCards = (
  pack: OrganizationalContextPack
): OrganizationalContextCard[] => pack.cards.filter((card) => card.enabled);
