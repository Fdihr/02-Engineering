import json
import tempfile
import unittest
from pathlib import Path

from dashboard.scan import list_available_runs, read_artifact_text, resolve_inside_run, scan_run_directory


class ScanTests(unittest.TestCase):
    def test_list_available_runs_enriches_document_overview_metadata(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)

            # 1. Published memo with rich memoContext, organizationalImplications, and publication record
            pub_run = root / "seerist-2026-12-01"
            (pub_run / "memo-scopes" / "s1" / "v1").mkdir(parents=True)
            (pub_run / "memo-scopes" / "s1" / "v1" / "approved-memo-scope.json").write_text(json.dumps({
                "geographies": {"value": ["Northern Europe", "Germany"]},
                "timeWindow": {"value": {"from": "2026-10-01T00:00:00Z", "to": "2026-12-01T00:00:00Z"}},
                "requestedOutput": {"value": "brief"},
                "audience": {"value": "Vestas Leadership"},
                "threatTopic": {"value": "Grid OT intrusion campaign"},
            }), encoding="utf-8")
            (pub_run / "memo" / "m1").mkdir(parents=True)
            (pub_run / "memo" / "m1" / "memo.json").write_text(json.dumps({
                "id": "m1",
                "createdAt": "2026-12-01T11:30:00Z",
                "limitedEvidence": False,
                "memoContext": {
                    "title": "European Grid & Wind OT Targeting by State-Aligned Groups",
                    "question": "Are state-aligned groups targeting European wind OT networks?",
                    "audience": "Executive Leadership",
                    "geographies": ["Northern Europe", "Germany"],
                    "windowFrom": "2026-10-01T00:00:00Z",
                    "windowTo": "2026-12-01T00:00:00Z",
                },
                "bluf": [{"text": "Coordinated reconnaissance against European grid telemetry persisted through Q4."}],
                "keyJudgments": [
                    {
                        "statement": {"text": "Direct disruption to turbine fleet operations remains unlikely in Q1."},
                        "confidence": {"level": "moderate"},
                    },
                    {
                        "statement": {"text": "Third-party remote maintenance portals remain the highest-risk entry point."},
                        "confidence": {"level": "high"},
                    },
                ],
                "organizationalImplications": {
                    "overallRelevance": "direct",
                    "headline": "Remote SCADA service accounts warrant immediate audit.",
                },
                "sourcingSummary": {"claimBearingSourceCount": 7},
            }), encoding="utf-8")
            (pub_run / "published" / "m1").mkdir(parents=True)
            (pub_run / "published" / "m1" / "publication.json").write_text(json.dumps({
                "publishedAt": "2026-12-02T09:15:00Z",
                "publishedBy": "lead-analyst",
                "audience": "Executive Leadership",
            }), encoding="utf-8")

            # 2. Review-ready memo falling back to memo.md H1 heading
            rev_run = root / "seerist-2026-12-05"
            (rev_run / "memo" / "m2").mkdir(parents=True)
            (rev_run / "memo" / "m2" / "memo.json").write_text(json.dumps({
                "id": "m2",
                "bluf": [{"text": "Ransomware extortion pressure on tier-2 blade suppliers rose sharply."}],
                "keyJudgments": [],
            }), encoding="utf-8")
            (rev_run / "memo" / "m2" / "memo.md").write_text(
                "# Ransomware Pressure on European Wind Supply Chains\n\nBody text.\n",
                encoding="utf-8",
            )

            # 3. Interrupted pipeline run with no memo yet
            inc_run = root / "seerist-2026-12-06"
            (inc_run / "research-questions" / "rq1").mkdir(parents=True)
            (inc_run / "research-questions" / "rq1" / "approved-research-question.json").write_text(
                json.dumps({"question": {"value": "Subsea cable sabotage indicators in the North Sea"}}),
                encoding="utf-8",
            )
            (inc_run / "pipeline").mkdir(parents=True)
            (inc_run / "pipeline" / "status.json").write_text(json.dumps({
                "state": "running",
                "currentStage": "relevance",
                "message": "Screening discovered leads",
            }), encoding="utf-8")

            runs = {item["runId"]: item for item in list_available_runs(root, active_runs=set())}

            p = runs["seerist-2026-12-01"]
            self.assertEqual(p["status"], "published")
            self.assertTrue(p["hasMemo"])
            self.assertEqual(p["headline"], "European Grid & Wind OT Targeting by State-Aligned Groups")
            self.assertIn("Coordinated reconnaissance", p["bluf"])
            self.assertEqual(p["leadJudgement"], {
                "text": "Direct disruption to turbine fleet operations remains unlikely in Q1.",
                "confidence": "moderate",
            })
            self.assertEqual(p["keyJudgementCount"], 2)
            self.assertEqual(p["deliverableType"], "brief")
            self.assertEqual(p["audience"], "Executive Leadership")
            self.assertEqual(p["geographies"], ["Northern Europe", "Germany"])
            self.assertEqual(p["timeWindow"], {"from": "2026-10-01", "to": "2026-12-01"})
            self.assertEqual(p["relevance"], "direct")
            self.assertEqual(p["publishedAt"], "2026-12-02T09:15:00Z")
            self.assertEqual(p["publishedBy"], "lead-analyst")
            self.assertEqual(p["sourceCount"], 7)

            r = runs["seerist-2026-12-05"]
            self.assertEqual(r["status"], "ready-for-review")
            self.assertTrue(r["hasMemo"])
            self.assertEqual(r["headline"], "Ransomware Pressure on European Wind Supply Chains")
            self.assertEqual(r["deliverableType"], "memo")

            inc = runs["seerist-2026-12-06"]
            self.assertEqual(inc["status"], "interrupted")
            self.assertFalse(inc["hasMemo"])
            self.assertEqual(inc["headline"], "Subsea cable sabotage indicators in the North Sea")
            self.assertEqual(inc["pipelineStage"], "relevance")
            self.assertEqual(inc["pipelineMessage"], "Screening discovered leads")
    def test_shared_events_match_exact_run_identity(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            parent = Path(temp_dir)
            root = parent / "run-1"
            root.mkdir()
            records = [{"runId": "run-1"}, {"runId": "run-10"},
                       {"sourceRunId": "run-1"}, {"error": "run-1"}]
            (parent / "research-events.jsonl").write_text(
                "\n".join(json.dumps(record) for record in records), encoding="utf-8")
            scan = scan_run_directory(root)
            self.assertEqual(len(scan["events"][0]["lines"]), 2)

    def test_scan_reads_bounded_json_and_events(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "nested").mkdir()
            (root / "nested" / "item.json").write_text('{"ok":true}', encoding="utf-8")
            (root / "events.jsonl").write_text('{"eventType":"complete"}\n', encoding="utf-8")
            scan = scan_run_directory(root)
            self.assertFalse(scan["truncated"])
            self.assertEqual(len(scan["jsons"]), 1)
            self.assertEqual(scan["jsons"][0]["value"], {"ok": True})
            self.assertEqual(scan["events"][0]["lines"], ['{"eventType":"complete"}'])

    def test_scan_marks_entry_limit_and_resolves_artifact_paths_safely(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            root = Path(temp_dir)
            (root / "inside.txt").write_text("inside", encoding="utf-8")
            (root / "other.txt").write_text("other", encoding="utf-8")
            scan = scan_run_directory(root, {"maxEntries": 1})
            self.assertTrue(scan["truncated"])
            self.assertIsNone(resolve_inside_run(root, "../outside"))
            self.assertIsNone(resolve_inside_run(root, str(root / "inside.txt")))
            safe = resolve_inside_run(root, "inside.txt")
            self.assertIsNotNone(safe)
            self.assertEqual(read_artifact_text(safe, 100), "inside")
            self.assertIsNone(read_artifact_text(safe, 2))


if __name__ == "__main__":
    unittest.main()
