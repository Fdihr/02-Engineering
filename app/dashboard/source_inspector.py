"""Read-only Source Inspector payload builder for live and completed pipeline runs.

Reads committed/live run artefacts on disk for a single source (captured text,
Seerist lead metadata, Copilot relevance screening rationale + excerpts, and
verified verbatim assurance quotes) without mutating workflow state.
"""
from __future__ import annotations

import hashlib
import html
import json
import os
import re
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

MAX_SOURCE_BYTES = 2 * 1024 * 1024
MAX_TEXT_CHARS = 80_000


def _fs_path(path: Path) -> str:
    resolved = str(path.resolve())
    if os.name == "nt" and not resolved.startswith("\\\\?\\"):
        if resolved.startswith("\\\\"):
            return "\\\\?\\UNC\\" + resolved.lstrip("\\")
        return "\\\\?\\" + resolved
    return resolved


def _plain_path(path: Path) -> Path:
    return Path(str(path).removeprefix("\\\\?\\"))


def _glob_sorted(directory: Path, pattern: str) -> list[Path]:
    try:
        return sorted(_plain_path(directory).glob(pattern))
    except OSError:
        return []


def _read_json(path: Path) -> dict[str, Any] | None:
    try:
        fp = Path(_fs_path(path))
        if not fp.is_file() or fp.stat().st_size > MAX_SOURCE_BYTES:
            return None
        val = json.loads(fp.read_text(encoding="utf-8"))
        return val if isinstance(val, dict) else None
    except (OSError, UnicodeError, ValueError, TypeError):
        return None


def _clean_lead_html(raw: Any) -> str:
    if not isinstance(raw, str):
        return ""
    text = re.sub(r"(?i)<li[^>]*>", "\n• ", raw)
    text = re.sub(r"(?i)<br\s*/?>|</(p|div|li|ul|ol|h[1-6]|tr|blockquote)>", "\n", text)
    text = html.unescape(re.sub(r"<[^>]+>", "", text))
    text = re.sub(r"[ \t\r\f\v]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()[:MAX_TEXT_CHARS]


def _safe_token(value: str) -> str:
    val = (value or "").strip()
    return val if re.match(r"^[A-Za-z0-9._:-]{1,160}$", val) and ".." not in val else ""


def _article_id_for_url(url: str) -> str:
    trimmed = (url or "").strip()
    if not trimmed.startswith(("http://", "https://")):
        return ""
    digest = hashlib.sha256(trimmed.encode("utf-8")).hexdigest()[:12]
    return f"article-{digest}"


def _read_raw_seerist_feature(run_dir: Path, run_id: str, raw_ref: str, item_id: str) -> dict[str, Any] | None:
    if not raw_ref or not item_id:
        return None
    rel = raw_ref[len(f"runs/{run_id}/"):] if raw_ref.startswith(f"runs/{run_id}/") else raw_ref
    if ".." in rel or not rel.startswith("discoveries/"):
        return None
    target = (run_dir / rel).resolve()
    try:
        target.relative_to(run_dir.resolve())
    except ValueError:
        return None
    payload = _read_json(target)
    if not payload:
        return None
    features = payload.get("features")
    if not isinstance(features, list):
        return None
    for feat in features:
        props = feat.get("properties") if isinstance(feat, dict) else None
        if not isinstance(props, dict) or str(props.get("id") or "") != item_id:
            continue
        countries = []
        if isinstance(props.get("countries"), list):
            for c in props["countries"]:
                if isinstance(c, dict):
                    nm = c.get("name", {}).get("en") if isinstance(c.get("name"), dict) else c.get("name") or c.get("code")
                    if nm:
                        countries.append(str(nm))
        return {
            "providerItemId": item_id,
            "title": _clean_lead_html(props.get("title")),
            "sourceType": str(props.get("source") or ""),
            "publishedAt": str(props.get("publishedDate") or props.get("@timestamp") or ""),
            "url": props.get("link") if isinstance(props.get("link"), str) else "",
            "countries": countries,
            "summary": _clean_lead_html(props.get("summary")),
            "body": _clean_lead_html(props.get("body")),
        }
    return None


def _load_requirements_map(run_dir: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for req_file in _glob_sorted(run_dir / "requirements", "*/approved-requirements.json"):
        data = _read_json(req_file)
        if not data or not isinstance(data.get("requirements"), list):
            continue
        for item in data["requirements"]:
            if isinstance(item, dict) and isinstance(item.get("irId"), str) and isinstance(item.get("text"), str):
                out[item["irId"]] = item["text"]
    return out


def read_source_inspector(run_dir: Path, run_id: str, source_id: str, url: str = "") -> dict[str, Any] | None:
    """Assemble live or completed inspection details for one source in `run_dir`."""
    safe_id = _safe_token(source_id)
    clean_url = (url or "").strip()
    if not safe_id and not clean_url:
        return None

    # Candidate lookup keys across pipeline status, Seerist discovery, article captures, and source documents
    item_keys: list[str] = []
    def add_key(val: str) -> None:
        tok = _safe_token(val)
        if tok and tok not in item_keys:
            item_keys.append(tok)

    add_key(safe_id)
    if safe_id.startswith("seerist-"):
        add_key(safe_id[len("seerist-"):])
    else:
        add_key(f"seerist-{safe_id}")
    if clean_url.startswith("seerist://wod/"):
        raw_wod = clean_url[len("seerist://wod/"):]
        add_key(raw_wod)
        add_key(f"seerist-{raw_wod}")
    derived_article_id = _article_id_for_url(clean_url)
    if derived_article_id:
        add_key(derived_article_id)

    # 1. Check pipeline/status.json for live status & URL/host hints
    pipe_status = _read_json(run_dir / "pipeline" / "status.json") or {}
    test_mode = bool(pipe_status.get("testMode"))
    pipe_row: dict[str, Any] | None = None
    for row in pipe_status.get("sources") if isinstance(pipe_status.get("sources"), list) else []:
        if not isinstance(row, dict):
            continue
        rid = str(row.get("id") or "")
        rurl = str(row.get("url") or "").strip()
        if rid in item_keys or (clean_url and rurl and rurl.lower() == clean_url.lower()):
            pipe_row = row
            add_key(rid)
            if rid.startswith("seerist-"):
                add_key(rid[len("seerist-"):])
            if rurl and not clean_url:
                clean_url = rurl
                extra_art = _article_id_for_url(clean_url)
                if extra_art:
                    add_key(extra_art)
            break

    # 2. Match discovery candidate (if any) for Seerist score, tier, matched terms, raw page ref
    lead_candidate: dict[str, Any] | None = None
    for disc_file in _glob_sorted(run_dir / "discoveries", "*/discovery-results.json"):
        disc = _read_json(disc_file)
        if not disc:
            continue
        if disc.get("testMode"):
            test_mode = True
        for cand in disc.get("candidates") if isinstance(disc.get("candidates"), list) else []:
            if not isinstance(cand, dict):
                continue
            cid = str(cand.get("providerItemId") or "")
            curl = str(cand.get("sourceUrl") or "").strip()
            if cid in item_keys or (clean_url and curl and curl.lower() == clean_url.lower()):
                lead_candidate = cand
                add_key(cid)
                add_key(f"seerist-{cid}")
                if curl and not clean_url:
                    clean_url = curl
                    extra_art = _article_id_for_url(clean_url)
                    if extra_art:
                        add_key(extra_art)
                break
        if lead_candidate:
            break

    # 3. Check article capture or capture failure
    article_capture: dict[str, Any] | None = None
    capture_failure: dict[str, Any] | None = None
    article_key = next((k for k in item_keys if k.startswith("article-")), "")
    if article_key:
        article_capture = _read_json(run_dir / "article-captures" / article_key / "article-capture.json")
        if not article_capture:
            capture_failure = _read_json(run_dir / "article-captures" / article_key / "failure.json")

    # 4. Check canonicalized source-document.json and question-relevance-assessment.json
    source_doc: dict[str, Any] | None = None
    relevance_doc: dict[str, Any] | None = None
    for key in item_keys:
        src_base = run_dir / "sources" / key
        doc_files = _glob_sorted(src_base, "*/source-document.json")
        if doc_files and not source_doc:
            source_doc = _read_json(doc_files[-1])
        rel_files = _glob_sorted(src_base, "*/question-relevance/*/assessments/*/question-relevance-assessment.json")
        if rel_files and not relevance_doc:
            relevance_doc = _read_json(rel_files[-1])

    # 5. Check raw Seerist feature if Seerist native or uncaptured lead
    raw_feature: dict[str, Any] | None = None
    if lead_candidate:
        raw_refs = lead_candidate.get("rawArtifactRefs")
        raw_ref = raw_refs[0] if isinstance(raw_refs, list) and raw_refs and isinstance(raw_refs[0], str) else ""
        cid = str(lead_candidate.get("providerItemId") or "")
        if raw_ref and cid:
            raw_feature = _read_raw_seerist_feature(run_dir, run_id, raw_ref, cid)

    # 6. Check admission snapshot -> assurance source note or extract commit
    snapshot_doc: dict[str, Any] | None = None
    admission_result: dict[str, Any] | None = None
    for key in item_keys:
        for folder in ("seerist-admissions", "article-admissions"):
            snap = _read_json(run_dir / folder / key / "approved-evidence-snapshot.json")
            if snap and not snapshot_doc:
                snapshot_doc = snap
            adm = _read_json(run_dir / folder / key / "article-admission-result.json")
            if adm and not admission_result:
                admission_result = adm
    if not snapshot_doc:
        # Fallback for manual evidence-candidates admissions
        for dec_file in _glob_sorted(run_dir / "evidence-candidates", "*/evidence-decision.json"):
            dec = _read_json(dec_file)
            cand_file = dec_file.parent / "evidence-candidate.json"
            cand = _read_json(cand_file)
            item = cand.get("item") if isinstance(cand, dict) and isinstance(cand.get("item"), dict) else {}
            pid = str(item.get("providerItemId") or "")
            if pid in item_keys and isinstance(dec, dict) and isinstance(dec.get("snapshotArtifactRef"), str):
                ref = dec["snapshotArtifactRef"]
                rel = ref[len(f"runs/{run_id}/"):] if ref.startswith(f"runs/{run_id}/") else ref
                if ".." not in rel:
                    snapshot_doc = _read_json(run_dir / rel)
                    if snapshot_doc:
                        break

    snapshot_id = str(snapshot_doc.get("id") or "") if snapshot_doc else ""
    note_doc: dict[str, Any] | None = None
    note_status = ""
    extract_commit: dict[str, Any] | None = None
    if snapshot_id and _safe_token(snapshot_id):
        assure_dir = run_dir / "assurance" / snapshot_id
        reviewed = _read_json(assure_dir / "source-note-reviewed.json")
        provisional = _read_json(assure_dir / "source-note-provisional.json")
        if reviewed:
            note_doc = reviewed
            note_status = "assured"
        elif provisional:
            note_doc = provisional
            note_status = "provisional"
        else:
            extract_commit = _read_json(assure_dir / "extract" / "extract-commit.json")
            if extract_commit:
                note_status = "extracted"

    if not any((pipe_row, lead_candidate, article_capture, capture_failure, source_doc, relevance_doc, raw_feature, snapshot_doc)):
        return None

    # Resolve display identity
    resp_obj = article_capture.get("response") if isinstance(article_capture, dict) and isinstance(article_capture.get("response"), dict) else {}
    final_url = str(resp_obj.get("finalUrl") or clean_url or (raw_feature or {}).get("url") or "")
    publisher = (
        str((pipe_row or {}).get("publisherHost") or "")
        or (urlsplit(final_url).hostname or "" if final_url.startswith(("http://", "https://")) else "")
        or ("app.seerist.com" if (lead_candidate and lead_candidate.get("sourceType") in ("analysis", "breaking-event")) or raw_feature else "")
    )
    title = (
        str((article_capture or {}).get("title") or "")
        or str((pipe_row or {}).get("title") or "")
        or str((raw_feature or {}).get("title") or "")
        or str((lead_candidate or {}).get("title") or "")
        or safe_id
    )
    if title.startswith("[TEST]"):
        test_mode = True
    published_at = (
        str((article_capture or {}).get("publishedAt") or "")
        or str((raw_feature or {}).get("publishedAt") or "")
        or str((lead_candidate or {}).get("providerTimestamp") or "")
    )
    source_type = (
        str((lead_candidate or {}).get("sourceType") or "")
        or str((raw_feature or {}).get("sourceType") or "")
        or str((pipe_row or {}).get("kind") or "external-article")
    )

    # Resolve captured text
    captured_text = ""
    summary_text = str((raw_feature or {}).get("summary") or "")
    capture_state = "pending"
    if source_doc and isinstance(source_doc.get("normalizedText"), str) and source_doc["normalizedText"].strip():
        captured_text = source_doc["normalizedText"].strip()[:MAX_TEXT_CHARS]
        capture_state = "captured"
    elif article_capture and isinstance(article_capture.get("cleanText"), str) and article_capture["cleanText"].strip():
        captured_text = article_capture["cleanText"].strip()[:MAX_TEXT_CHARS]
        capture_state = "captured"
    elif raw_feature and (raw_feature.get("body") or raw_feature.get("summary")):
        captured_text = str(raw_feature.get("body") or "").strip()[:MAX_TEXT_CHARS]
        capture_state = "captured" if captured_text else "summary-only"
    elif capture_failure:
        capture_state = "failed"

    char_count = (
        int(source_doc.get("normalization", {}).get("characterCount"))
        if isinstance(source_doc, dict) and isinstance(source_doc.get("normalization"), dict) and isinstance(source_doc["normalization"].get("characterCount"), int)
        else len(captured_text or summary_text)
    )

    # Resolve relevance screening section
    relevance_out: dict[str, Any] | None = None
    if relevance_doc:
        inv = relevance_doc.get("modelInvocation") if isinstance(relevance_doc.get("modelInvocation"), dict) else {}
        support_items = []
        for s in relevance_doc.get("support") if isinstance(relevance_doc.get("support"), list) else []:
            if not isinstance(s, dict):
                continue
            anchor = s.get("anchor") if isinstance(s.get("anchor"), dict) else {}
            quote = str(anchor.get("quote") or s.get("quote") or "").strip()
            rel_q = str(s.get("relationToQuestion") or "").strip()
            if quote or rel_q:
                support_items.append({"quote": quote, "relationToQuestion": rel_q})
        lims = [str(x) for x in (relevance_doc.get("limitations") if isinstance(relevance_doc.get("limitations"), list) else []) if str(x).strip()]
        relevance_out = {
            "verdict": str(relevance_doc.get("verdict") or ""),
            "rationale": str(relevance_doc.get("rationale") or ""),
            "model": str(inv.get("model") or ""),
            "assessedAt": str(relevance_doc.get("assessedAt") or ""),
            "support": support_items,
            "limitations": lims,
            "admitted": bool(snapshot_doc),
            "admissionOutcome": "admitted" if snapshot_doc else str((admission_result or {}).get("outcome") or (pipe_row or {}).get("status") or ""),
        }

    # Resolve verified assurance observations
    req_map = _load_requirements_map(run_dir)
    observations_out: list[dict[str, Any]] = []
    raw_obs_list: list[Any] = []
    if note_doc:
        raw_obs_list = list(note_doc.get("inScopeObservations") or []) + list(note_doc.get("outOfIrObservations") or [])
    elif extract_commit and isinstance(extract_commit.get("observations"), list):
        raw_obs_list = list(extract_commit["observations"])

    for obs in raw_obs_list:
        if not isinstance(obs, dict):
            continue
        ir_ids = [str(i) for i in (obs.get("irIds") if isinstance(obs.get("irIds"), list) else []) if str(i)]
        attr = obs.get("attribution")
        if isinstance(attr, dict):
            attr_kind = str(attr.get("kind") or "")
            attr_to = str(attr.get("attributedTo") or "")
        else:
            attr_kind = str(attr or "")
            attr_to = str(obs.get("attributedTo") or "")
        observations_out.append({
            "observationId": str(obs.get("observationId") or obs.get("id") or ""),
            "quote": str(obs.get("quote") or "").strip(),
            "text": str(obs.get("text") or "").strip(),
            "claimKind": str(obs.get("claimKind") or ""),
            "attribution": attr_kind,
            "attributedTo": attr_to,
            "irIds": ir_ids,
            "irQuestions": [{"irId": ir, "text": req_map.get(ir, "")} for ir in ir_ids],
        })

    # Overall status label
    raw_pipe_st = str((pipe_row or {}).get("status") or "")
    overall_status = (
        "assured" if note_status == "assured"
        else "provisional" if note_status == "provisional"
        else "extracted" if note_status == "extracted"
        else "admitted" if snapshot_doc
        else raw_pipe_st if raw_pipe_st
        else ("screened" if relevance_out else ("captured" if capture_state == "captured" else ("fetch-failed" if capture_state == "failed" else "lead")))
    )

    return {
        "id": safe_id or derived_article_id,
        "title": title,
        "publisher": publisher,
        "url": final_url,
        "isSimulatedUrl": "/test-fixture-" in final_url or test_mode,
        "testMode": test_mode,
        "publishedAt": published_at,
        "sourceType": source_type,
        "status": overall_status,
        "statusDetail": str((pipe_row or {}).get("detail") or (capture_failure or {}).get("reason") or (capture_failure or {}).get("error") or ""),
        "discovery": {
            "score": lead_candidate.get("score"),
            "tier": lead_candidate.get("tier"),
            "tierLabel": str(lead_candidate.get("tierLabel") or ""),
            "matchedTerms": [str(t) for t in (lead_candidate.get("matchedTerms") or []) if str(t)],
            "countries": (raw_feature or {}).get("countries") or [],
        } if (lead_candidate or raw_feature) else None,
        "capture": {
            "state": capture_state,
            "charCount": char_count,
            "summary": summary_text if summary_text and summary_text != captured_text else "",
            "text": captured_text,
            "failureReason": str((capture_failure or {}).get("reason") or (capture_failure or {}).get("error") or ""),
        },
        "relevance": relevance_out,
        "assurance": {
            "status": note_status or ("pending" if snapshot_doc else "not-admitted"),
            "observationCount": len(observations_out),
            "observations": observations_out,
        },
    }
