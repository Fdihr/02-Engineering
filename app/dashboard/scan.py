"""Bounded, read-only scans of one run directory."""
from __future__ import annotations

from datetime import datetime, timezone
import json
import os
from pathlib import Path
from typing import Any

from .model import RULES

DEFAULT_SCAN_LIMITS = {"maxDepth": 14, "maxEntries": 8000, "maxJsonBytes": 2 * 1024 * 1024, "maxEventsBytes": 4 * 1024 * 1024}
ROOT_EVENT_FILES = (
    "events.jsonl",
    "research-events.jsonl",
    "collection-events.jsonl",
    "discovery-events.jsonl",
    "intake-events.jsonl",
    "source-retrieval-events.jsonl",
    "source-document-events.jsonl",
    "question-relevance-events.jsonl",
    "source-reintake-events.jsonl",
    "evidence-events.jsonl",
    "source-assurance-events.jsonl",
)


def _fs_path(path: Path) -> str:
    resolved = str(path.resolve())
    if os.name == "nt" and not resolved.startswith("\\\\?\\"):
        if resolved.startswith("\\\\"):
            return "\\\\?\\UNC\\" + resolved.lstrip("\\")
        return "\\\\?\\" + resolved
    return resolved


def _unwrap_value(raw: Any) -> Any:
    if isinstance(raw, dict) and "value" in raw:
        return raw["value"]
    return raw


def _glob_sorted(directory: Path, pattern: str) -> list[Path]:
    """Glob without \\\\?\\ prefix (Windows pathlib.glob fails on extended-length prefixes)."""
    plain = Path(str(directory).removeprefix("\\\\?\\"))
    try:
        return sorted(plain.glob(pattern))
    except OSError:
        return []


def _extract_markdown_h1(path: Path) -> str:
    try:
        with open(_fs_path(path), "r", encoding="utf-8") as handle:
            for idx, line in enumerate(handle):
                if idx > 40:
                    break
                stripped = line.strip()
                if stripped.startswith("# "):
                    return stripped[2:].strip()
    except OSError:
        return ""
    return ""


def _extract_bluf(memo: dict[str, Any]) -> str:
    raw = memo.get("bluf")
    if isinstance(raw, str):
        return raw.strip()
    if isinstance(raw, list):
        parts: list[str] = []
        for item in raw:
            if isinstance(item, str) and item.strip():
                parts.append(item.strip())
            elif isinstance(item, dict):
                text = str(item.get("text") or "").strip()
                if text:
                    parts.append(text)
            if len(" ".join(parts)) >= 360:
                break
        return " ".join(parts).strip()
    return ""


def _extract_lead_judgement(memo: dict[str, Any]) -> dict[str, str] | None:
    raw = memo.get("keyJudgments") or memo.get("keyJudgements")
    if not isinstance(raw, list) or not raw:
        return None
    first = raw[0]
    if not isinstance(first, dict):
        return None
    stmt = first.get("statement")
    text = str(
        (stmt.get("text") if isinstance(stmt, dict) else stmt)
        or first.get("text")
        or first.get("judgementText")
        or ""
    ).strip()
    if not text:
        return None
    conf = first.get("confidence")
    level = str((conf.get("level") if isinstance(conf, dict) else conf) or "").strip().lower()
    return {"text": text, "confidence": level}


def _clean_string_list(raw: Any) -> list[str]:
    val = _unwrap_value(raw)
    if isinstance(val, list):
        return [str(item).strip() for item in val if str(item or "").strip()]
    if isinstance(val, str) and val.strip():
        return [part.strip() for part in val.split(",") if part.strip()]
    return []


def _summarize_run_dir(run_dir: Path, *, active_runs: set[Path] | None = None) -> dict[str, Any]:
    """Read lightweight run summary metadata without scanning every file."""
    question = ""
    scope_summary = ""
    status = "draft"
    source_count = 0
    memo_id = ""
    headline = ""
    bluf = ""
    lead_judgement: dict[str, str] | None = None
    key_judgement_count = 0
    deliverable_type = ""
    audience = ""
    geographies: list[str] = []
    time_window: dict[str, str] | None = None
    relevance = ""
    relevance_headline = ""
    published_at = ""
    published_by = ""
    memo_created_at = ""
    limited_evidence = False
    pipeline_stage = ""
    pipeline_message = ""
    has_memo = False
    topic_fallback = ""
    try:
        rq_files = _glob_sorted(run_dir / "research-questions", "*/approved-research-question.json")
        if rq_files:
            rq = json.loads(Path(_fs_path(rq_files[-1])).read_text(encoding="utf-8"))
            q_val = _unwrap_value(rq.get("question")) or _unwrap_value(rq.get("researchThesis")) or ""
            question = str(q_val).strip()
            if not geographies:
                geographies = _clean_string_list(rq.get("geographies"))
            status = "approved"
        scope_files = _glob_sorted(run_dir / "memo-scopes", "*/*/approved-memo-scope.json")
        if scope_files:
            scope = json.loads(Path(_fs_path(scope_files[-1])).read_text(encoding="utf-8"))
            scope_geos = _clean_string_list(scope.get("geographies"))
            if scope_geos:
                geographies = scope_geos
            geos = ", ".join(geographies)
            win = _unwrap_value(scope.get("timeWindow")) or {}
            if not isinstance(win, dict):
                win = {}
            t_from = str(win.get("from") or win.get("start") or "")[:10]
            t_to = str(win.get("to") or win.get("end") or "")[:10]
            if t_from or t_to:
                time_window = {"from": t_from, "to": t_to}
            parts = [p for p in (geos, f"{t_from} → {t_to}" if t_from and t_to else "") if p]
            scope_summary = " · ".join(parts)
            if not question:
                question = str(_unwrap_value(scope.get("researchThesis")) or "").strip()
            topic_fallback = str(_unwrap_value(scope.get("threatTopic")) or "").strip()
            deliverable_type = str(_unwrap_value(scope.get("requestedOutput")) or "").strip().lower()
            audience = str(_unwrap_value(scope.get("audience")) or "").strip()
        source_count = len(_glob_sorted(run_dir / "assurance", "*/source-note-reviewed.json"))
        pipe_file = run_dir / "pipeline" / "status.json"
        if os.path.isfile(_fs_path(pipe_file)):
            pipe = json.loads(Path(_fs_path(pipe_file)).read_text(encoding="utf-8"))
            raw_state = str(pipe.get("state") or pipe.get("status") or "")
            if raw_state == "memo-review":
                p_status = "ready-for-review"
            elif raw_state == "running" and active_runs is not None and run_dir.resolve() not in active_runs:
                p_status = "interrupted"
            else:
                p_status = raw_state
            if p_status in ("running", "failed", "interrupted", "ready-for-review"):
                status = p_status
            pipeline_stage = str(pipe.get("currentStage") or pipe.get("stage") or pipe.get("phase") or "").strip()
            pipeline_message = str(pipe.get("error") or pipe.get("message") or pipe.get("stageDetail") or "").strip()
            p_counts = pipe.get("counts") or {}
            assured = p_counts.get("sourcesAssured") or p_counts.get("assuredSources") or p_counts.get("assured")
            if isinstance(assured, int) and assured > source_count:
                source_count = assured
        memo_files = _glob_sorted(run_dir / "memo", "*/memo.json")
        memo: dict[str, Any] | None = None
        memo_md_path: Path | None = None
        if memo_files:
            has_memo = True
            memo_path = memo_files[-1]
            memo = json.loads(Path(_fs_path(memo_path)).read_text(encoding="utf-8"))
            memo_md_path = memo_path.parent / "memo.md"
            status = "ready-for-review"
        pub_files = [
            p for p in _glob_sorted(run_dir / "published", "*/*.json")
            if p.name in ("publication.json", "publication-record.json", "published-memo.json")
        ] or _glob_sorted(run_dir / "memo", "*/publication-record.json")
        if pub_files:
            status = "published"
            pub = json.loads(Path(_fs_path(pub_files[-1])).read_text(encoding="utf-8"))
            if isinstance(pub, dict):
                published_at = str(pub.get("publishedAt") or pub.get("decidedAt") or pub.get("recordedAt") or "").strip()
                published_by = str(pub.get("publishedBy") or pub.get("publisherId") or pub.get("decidedBy") or "").strip()
                pub_aud = str(pub.get("audience") or "").strip()
                if pub_aud:
                    audience = pub_aud
                if memo is None and isinstance(pub.get("memo"), dict):
                    memo = pub["memo"]
                    has_memo = True
        if isinstance(memo, dict):
            memo_id = str(memo.get("id") or "")
            memo_created_at = str(memo.get("createdAt") or "").strip()
            limited_evidence = bool(memo.get("limitedEvidence"))
            bluf = _extract_bluf(memo)
            lead_judgement = _extract_lead_judgement(memo)
            raw_kj = memo.get("keyJudgments") or memo.get("keyJudgements")
            if isinstance(raw_kj, list):
                key_judgement_count = len(raw_kj)
            ctx = memo.get("memoContext") if isinstance(memo.get("memoContext"), dict) else {}
            ctx_title = str(ctx.get("title") or "").strip()
            if ctx_title:
                headline = ctx_title
            if not audience:
                audience = str(ctx.get("audience") or "").strip()
            ctx_geos = _clean_string_list(ctx.get("geographies"))
            if ctx_geos and not geographies:
                geographies = ctx_geos
            if not time_window:
                c_from = str(ctx.get("windowFrom") or "")[:10]
                c_to = str(ctx.get("windowTo") or "")[:10]
                if c_from or c_to:
                    time_window = {"from": c_from, "to": c_to}
            if not question:
                question = str(ctx.get("question") or "").strip()
            org = memo.get("organizationalImplications") if isinstance(memo.get("organizationalImplications"), dict) else {}
            relevance = str(org.get("overallRelevance") or "").strip().lower()
            relevance_headline = str(org.get("headline") or "").strip()
            sourcing = memo.get("sourcingSummary") if isinstance(memo.get("sourcingSummary"), dict) else {}
            claim_sources = sourcing.get("claimBearingSourceCount")
            if isinstance(claim_sources, int) and claim_sources > source_count:
                source_count = claim_sources
            if not deliverable_type:
                deliverable_type = "memo"
        if not headline and memo_md_path is not None and os.path.isfile(_fs_path(memo_md_path)):
            headline = _extract_markdown_h1(memo_md_path)
        if not headline:
            headline = topic_fallback or question
        if not scope_summary and (geographies or time_window):
            geos_str = ", ".join(geographies)
            w_str = f"{time_window['from']} → {time_window['to']}" if time_window and time_window.get("from") and time_window.get("to") else ""
            scope_summary = " · ".join(p for p in (geos_str, w_str) if p)
    except (OSError, ValueError, TypeError):
        pass
    return {
        "question": question,
        "scopeSummary": scope_summary,
        "status": status,
        "sourceCount": source_count,
        "memoId": memo_id,
        "hasMemo": has_memo,
        "headline": headline,
        "bluf": bluf,
        "leadJudgement": lead_judgement,
        "keyJudgementCount": key_judgement_count,
        "deliverableType": deliverable_type,
        "audience": audience,
        "geographies": geographies,
        "timeWindow": time_window,
        "relevance": relevance,
        "relevanceHeadline": relevance_headline,
        "publishedAt": published_at,
        "publishedBy": published_by,
        "memoCreatedAt": memo_created_at,
        "limitedEvidence": limited_evidence,
        "pipelineStage": pipeline_stage,
        "pipelineMessage": pipeline_message,
    }


def list_available_runs(runs_root: str | Path, *, active_runs: set[Path] | None = None) -> list[dict[str, Any]]:
    """List run directories under the parent runs root."""
    root = Path(runs_root).resolve()
    items: list[dict[str, Any]] = []
    try:
        entries = sorted(os.scandir(_fs_path(root)), key=lambda entry: entry.name)
    except OSError:
        return items
    for entry in entries:
        try:
            if entry.name.startswith((".", "_")) or entry.is_symlink() or not entry.is_dir(follow_symlinks=False):
                continue
            # Evidence admission writes snapshot folders beside analyses; they are not runs.
            if os.path.isfile(os.path.join(entry.path, "approved-evidence-snapshot.json")):
                continue
            stat = entry.stat(follow_symlinks=False)
            summary = _summarize_run_dir(root / entry.name, active_runs=active_runs)
            mtime_ms = int(stat.st_mtime * 1000)
            updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
            items.append({
                "runId": entry.name,
                "mtimeMs": mtime_ms,
                "updatedAt": updated_at,
                **summary,
            })
        except OSError:
            continue
    items.sort(key=lambda item: (not item["runId"].startswith("seerist-"), item["mtimeMs"]), reverse=True)
    return items


def scan_run_directory(run_dir: str | Path, limits: dict[str, int] | None = None, run_id: str | None = None) -> dict[str, Any]:
    bounds = {**DEFAULT_SCAN_LIMITS, **(limits or {})}
    root = Path(run_dir).resolve()
    selected_run_id = run_id or root.name
    files: list[dict[str, Any]] = []
    truncated = False

    def walk(directory: Path, depth: int) -> None:
        nonlocal truncated
        if depth > bounds["maxDepth"] or len(files) >= bounds["maxEntries"]:
            truncated = True
            return
        try:
            entries = sorted(os.scandir(_fs_path(directory)), key=lambda entry: entry.name)
        except OSError:
            return
        for entry in entries:
            if len(files) >= bounds["maxEntries"]:
                truncated = True
                return
            try:
                if entry.is_symlink():
                    continue
                entry_path = directory / entry.name
                if entry.is_dir(follow_symlinks=False):
                    walk(entry_path, depth + 1)
                elif entry.is_file(follow_symlinks=False):
                    stat = entry.stat(follow_symlinks=False)
                    relative = entry_path.relative_to(root).as_posix()
                    files.append({"relPath": relative, "size": stat.st_size, "mtimeMs": int(stat.st_mtime * 1000)})
            except OSError:
                continue

    walk(root, 0)
    jsons: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []
    for file in files:
        artifact_path = root.joinpath(*file["relPath"].split("/"))
        if file["relPath"] == RULES["events_file"] or file["relPath"].endswith("/" + RULES["events_file"]) or file["relPath"].endswith("-events.jsonl"):
            if file["size"] <= bounds["maxEventsBytes"]:
                try:
                    lines = Path(_fs_path(artifact_path)).read_text(encoding="utf-8").splitlines()
                    events.append({"relPath": file["relPath"], "lines": lines})
                except (OSError, UnicodeError):
                    pass
            continue
        if file["relPath"].endswith(".json") and file["size"] <= bounds["maxJsonBytes"]:
            try:
                value = json.loads(Path(_fs_path(artifact_path)).read_text(encoding="utf-8"))
                jsons.append({"relPath": file["relPath"], "value": value})
            except (OSError, UnicodeError, json.JSONDecodeError):
                pass

    parent = root.parent
    for event_name in ROOT_EVENT_FILES:
        parent_event = parent / event_name
        try:
            fs_event = Path(_fs_path(parent_event))
            if not fs_event.is_file() or fs_event.stat().st_size > bounds["maxEventsBytes"]:
                continue
            matched_lines: list[str] = []
            for raw_line in fs_event.read_text(encoding="utf-8").splitlines():
                try:
                    event = json.loads(raw_line)
                except (ValueError, TypeError):
                    continue
                if isinstance(event, dict) and (event.get("runId") == selected_run_id or event.get("sourceRunId") == selected_run_id):
                    matched_lines.append(raw_line)
            if matched_lines:
                events.append({"relPath": f"../{event_name}", "lines": matched_lines})
        except (OSError, UnicodeError):
            continue

    return {"files": files, "jsons": jsons, "events": events, "truncated": truncated}


def resolve_inside_run(run_dir: str | Path, rel_path: str) -> Path | None:
    """Resolve a run-relative path and refuse traversal and symlink escapes."""
    root = Path(run_dir).resolve()
    if "\0" in rel_path:
        return None
    candidate = Path(rel_path)
    if candidate.is_absolute():
        return None
    try:
        absolute = (root / candidate).resolve()
        absolute.relative_to(root)
    except (OSError, RuntimeError, ValueError):
        return None
    return absolute


def read_artifact_text(absolute: Path, max_bytes: int) -> str | None:
    try:
        target = Path(_fs_path(absolute))
        if not target.is_file() or target.stat().st_size > max_bytes:
            return None
        return target.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return None
