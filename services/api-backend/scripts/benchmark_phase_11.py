"""Measure the local Phase 11 performance budgets."""

import json
import statistics
import sys
from pathlib import Path
from time import perf_counter

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "services/api-backend"))

from app.main import app  # noqa: E402
from app.services.knowledge_retriever import get_retriever  # noqa: E402


def measure(call, samples: int) -> list[float]:
    values = []
    for _ in range(samples):
        started = perf_counter()
        call()
        values.append((perf_counter() - started) * 1_000)
    return values


def stats(values: list[float], budget: float) -> dict[str, float | bool]:
    ordered = sorted(values)
    p95 = ordered[max(0, int(len(ordered) * 0.95) - 1)]
    return {
        "median_ms": round(statistics.median(values), 2),
        "p95_ms": round(p95, 2),
        "budget_ms": budget,
        "passed": p95 < budget,
    }


def main() -> int:
    with TestClient(app) as client:
        health = measure(lambda: client.get("/health"), 30)
        dashboard = measure(
            lambda: client.get(
                "/api/v1/dashboard/summary", params={"session_id": "benchmark-session"}
            ),
            30,
        )
    retriever = get_retriever()
    retriever.search("How do I open the integrated terminal?")
    retrieval = measure(lambda: retriever.search("How do I open the integrated terminal?"), 10)
    report = {
        "schema_version": "0.1.0",
        "health": stats(health, 500),
        "dashboard": stats(dashboard, 500),
        "rag_retrieval": stats(retrieval, 2_000),
    }
    report["passed"] = all(item["passed"] for item in report.values() if isinstance(item, dict))
    output = REPO_ROOT / "docs/evaluation/phase-11-performance.json"
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
