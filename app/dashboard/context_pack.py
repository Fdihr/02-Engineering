"""Local reader, validator, and atomic persistence for the governed Vestas context pack."""

from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

STARTER_PACK_PATH = (
    Path(__file__).resolve().parent.parent
    / "src"
    / "modules"
    / "context"
    / "packs"
    / "vestas-strategic-starter-v1.json"
)
LOCAL_OVERRIDE_FILENAME = ".vestas-context-pack.json"

VALID_CATEGORIES = frozenset({"footprint", "operations", "market", "technology", "supply-chain"})
VALID_DOMAINS = frozenset({"cti", "physical-security", "both"})
SAFE_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$")
MAX_CARDS = 60
MAX_DATA_POINTS = 40


def _fs_path(path: Path) -> str:
    resolved = str(path.resolve())
    if os.name == "nt" and not resolved.startswith("\\\\?\\"):
        return "\\\\?\\" + resolved
    return resolved


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _require_non_empty_str(value: Any, field: str, max_len: int) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field} must be a string.")
    trimmed = value.strip()
    if not trimmed or len(trimmed) > max_len:
        raise ValueError(f"{field} must be between 1 and {max_len} characters.")
    return trimmed


def validate_context_pack(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        raise ValueError("Context pack must be a JSON object.")
    if raw.get("schemaVersion") != "organizational-context-pack-v1":
        raise ValueError("schemaVersion must be 'organizational-context-pack-v1'.")

    pack_id = _require_non_empty_str(raw.get("id"), "id", 80)
    if not SAFE_ID_RE.fullmatch(pack_id):
        raise ValueError("id must be a safe identifier.")
    organization_name = _require_non_empty_str(raw.get("organizationName"), "organizationName", 120)
    governance_note = _require_non_empty_str(raw.get("governanceNote"), "governanceNote", 600)

    version = raw.get("version")
    if isinstance(version, bool) or not isinstance(version, int) or version < 1:
        raise ValueError("version must be an integer >= 1.")

    updated_at = _require_non_empty_str(raw.get("updatedAt"), "updatedAt", 64)
    try:
        datetime.fromisoformat(updated_at.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("updatedAt must be a valid ISO-8601 timestamp.") from exc

    updated_by = _require_non_empty_str(raw.get("updatedBy"), "updatedBy", 120)

    cards_raw = raw.get("cards")
    if not isinstance(cards_raw, list) or len(cards_raw) == 0 or len(cards_raw) > MAX_CARDS:
        raise ValueError(f"cards must contain between 1 and {MAX_CARDS} exposure cards.")

    seen_ids: set[str] = set()
    validated_cards: list[dict[str, Any]] = []
    for idx, item in enumerate(cards_raw):
        if not isinstance(item, dict):
            raise ValueError(f"Card #{idx + 1} must be an object.")
        card_id = _require_non_empty_str(item.get("id"), f"cards[{idx}].id", 80)
        if not SAFE_ID_RE.fullmatch(card_id):
            raise ValueError(f"Card id '{card_id}' may only contain letters, digits, '.', '_', and '-'.")
        if card_id in seen_ids:
            raise ValueError(f"Duplicate card id '{card_id}'.")
        seen_ids.add(card_id)

        category = item.get("category")
        if category not in VALID_CATEGORIES:
            raise ValueError(f"Card '{card_id}' has invalid category '{category}'.")

        domain = item.get("domain")
        if domain not in VALID_DOMAINS:
            raise ValueError(f"Card '{card_id}' has invalid domain '{domain}'.")

        title = _require_non_empty_str(item.get("title"), f"cards[{idx}].title", 160)
        statement = _require_non_empty_str(item.get("statement"), f"cards[{idx}].statement", 600)

        dp_raw = item.get("dataPoints")
        validated_data_points: list[dict[str, str]] = []
        if dp_raw is not None:
            if not isinstance(dp_raw, list) or len(dp_raw) > MAX_DATA_POINTS:
                raise ValueError(
                    f"Card '{card_id}' dataPoints must be a list of at most {MAX_DATA_POINTS} items."
                )
            for dp_idx, dp_item in enumerate(dp_raw):
                if not isinstance(dp_item, dict):
                    raise ValueError(f"cards[{idx}].dataPoints[{dp_idx}] must be an object.")
                dp_label = _require_non_empty_str(
                    dp_item.get("label"), f"cards[{idx}].dataPoints[{dp_idx}].label", 120
                )
                dp_obj: dict[str, str] = {"label": dp_label}
                dp_detail_raw = dp_item.get("detail")
                if dp_detail_raw is not None and str(dp_detail_raw).strip() != "":
                    dp_obj["detail"] = _require_non_empty_str(
                        dp_detail_raw, f"cards[{idx}].dataPoints[{dp_idx}].detail", 220
                    )
                validated_data_points.append(dp_obj)

        verify_raw = item.get("verifyInternally")
        verify_internally: str | None = None
        if verify_raw is not None and str(verify_raw).strip() != "":
            verify_internally = _require_non_empty_str(verify_raw, f"cards[{idx}].verifyInternally", 400)

        enabled = item.get("enabled")
        if not isinstance(enabled, bool):
            raise ValueError(f"Card '{card_id}' enabled flag must be a boolean.")

        card_obj: dict[str, Any] = {
            "id": card_id,
            "category": category,
            "domain": domain,
            "title": title,
            "statement": statement,
            "enabled": enabled,
        }
        if validated_data_points:
            card_obj["dataPoints"] = validated_data_points
        if verify_internally is not None:
            card_obj["verifyInternally"] = verify_internally
        validated_cards.append(card_obj)

    if not any(card["enabled"] for card in validated_cards):
        raise ValueError("Keep at least one exposure card enabled in the context pack.")

    return {
        "schemaVersion": "organizational-context-pack-v1",
        "id": pack_id,
        "organizationName": organization_name,
        "version": version,
        "updatedAt": updated_at,
        "updatedBy": updated_by,
        "governanceNote": governance_note,
        "cards": validated_cards,
    }


def _read_starter_pack() -> dict[str, Any]:
    data = json.loads(Path(_fs_path(STARTER_PACK_PATH)).read_text(encoding="utf-8"))
    return validate_context_pack(data)


def load_context_pack(runs_root: Path) -> dict[str, Any]:
    starter = _read_starter_pack()
    override_path = runs_root / LOCAL_OVERRIDE_FILENAME
    fs_override = Path(_fs_path(override_path))
    if fs_override.is_file():
        data = json.loads(fs_override.read_text(encoding="utf-8"))
        pack = validate_context_pack(data)
        return {
            "pack": pack,
            "source": "local-override",
            "starterCardCount": len(starter["cards"]),
        }
    return {
        "pack": starter,
        "source": "starter",
        "starterCardCount": len(starter["cards"]),
    }


def save_context_pack(runs_root: Path, payload: dict[str, Any], actor_id: str = "local-analyst") -> dict[str, Any]:
    starter = _read_starter_pack()
    current_info = load_context_pack(runs_root)
    current_pack = current_info["pack"]
    next_version = int(current_pack["version"]) + 1

    safe_actor = actor_id.strip() if isinstance(actor_id, str) and SAFE_ID_RE.fullmatch(actor_id.strip()) else "local-analyst"
    candidate_raw = payload.get("pack") if isinstance(payload.get("pack"), dict) else payload
    if not isinstance(candidate_raw, dict):
        raise ValueError("Expected context pack object.")

    merged = {
        "schemaVersion": "organizational-context-pack-v1",
        "id": candidate_raw.get("id") or current_pack["id"],
        "organizationName": candidate_raw.get("organizationName") or current_pack["organizationName"],
        "version": next_version,
        "updatedAt": _now_iso(),
        "updatedBy": safe_actor,
        "governanceNote": candidate_raw.get("governanceNote") or current_pack["governanceNote"],
        "cards": candidate_raw.get("cards"),
    }
    validated = validate_context_pack(merged)

    runs_dir = Path(_fs_path(runs_root))
    runs_dir.mkdir(parents=True, exist_ok=True)
    override_path = runs_dir / LOCAL_OVERRIDE_FILENAME
    temp_path = runs_dir / f"{LOCAL_OVERRIDE_FILENAME}.{os.getpid()}.tmp"
    temp_path.write_text(json.dumps(validated, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temp_path.replace(override_path)

    return {
        "ok": True,
        "pack": validated,
        "source": "local-override",
        "starterCardCount": len(starter["cards"]),
    }


def reset_context_pack(runs_root: Path) -> dict[str, Any]:
    override_path = Path(_fs_path(runs_root / LOCAL_OVERRIDE_FILENAME))
    if override_path.is_file():
        override_path.unlink()
    loaded = load_context_pack(runs_root)
    return {"ok": True, **loaded}
