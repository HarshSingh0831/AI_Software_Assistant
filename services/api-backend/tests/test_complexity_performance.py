from time import perf_counter

from app.services.complexity import analyze_complexity


def test_five_thousand_line_complexity_analysis_stays_interactive() -> None:
    content = "\n".join(f"value_{index} = {index}" for index in range(5_000))
    started = perf_counter()
    result = analyze_complexity("python", content)
    elapsed = perf_counter() - started

    assert result.time == "O(1)"
    assert elapsed < 3.0, f"5,000-line analysis took {elapsed:.3f}s"


def test_ten_thousand_line_complexity_analysis_stays_interactive() -> None:
    content = "\n".join(f"value_{index} = {index}" for index in range(10_000))
    started = perf_counter()
    result = analyze_complexity("python", content)
    elapsed = perf_counter() - started

    assert result.time == "O(1)"
    assert elapsed < 6.0, f"10,000-line analysis took {elapsed:.3f}s"
