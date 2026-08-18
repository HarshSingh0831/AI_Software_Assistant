import sys
import os

# Add root directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from src.document_engine.loader import load_all_documents
from src.rag_engine.retriever import RAGRetriever
from src.ai_modules.complexity_analyzer import CodeComplexityAnalyzer
from src.ai_modules.animated_tutorial_engine import AnimatedTutorialEngine
from src.ai_modules.recommendation_engine import RecommendationEngine


def test_pdf_and_json_document_loader():
    docs = load_all_documents()
    json_count = sum(1 for d in docs if d["type"] == "json")
    pdf_count = sum(1 for d in docs if d["type"] == "pdf")
    print(f"[OK] Document Loader: Ingested {len(docs)} documents total ({json_count} JSON, {pdf_count} PDF chunks).")
    assert len(docs) > 0, "No documents were loaded!"


def test_string_concat_optimizer():
    analyzer = CodeComplexityAnalyzer()
    snippet = """
def build_string(words):
    res = ""
    for w in words:
        res += w
    return res
"""
    result = analyzer.analyze_code(snippet, "python")
    print(f"[OK] Universal Optimizer (String Concat): Detected {result['detected_complexity']} -> Suggested {result['suggested_complexity']}.")
    assert result["optimization_needed"] is True
    assert "join" in result["optimized_code"]


def test_even_odd_bitwise_optimizer():
    analyzer = CodeComplexityAnalyzer()
    snippet = """
def is_even(num):
    if num % 2 == 0:
        return True
    return False
"""
    result = analyzer.analyze_code(snippet, "python")
    print(f"[OK] Universal Optimizer (Even/Odd Bitwise): Detected {result['detected_complexity']} -> Suggested {result['suggested_complexity']}.")
    assert result["optimization_needed"] is True
    assert "& 1 == 0" in result["optimized_code"]


def test_nested_loops_hashmap_optimizer():
    analyzer = CodeComplexityAnalyzer()
    snippet = """
def two_sum(nums, target):
    for i in range(len(nums)):
        for j in range(len(nums)):
            if nums[i] + nums[j] == target:
                return [i, j]
"""
    result = analyzer.analyze_code(snippet, "python")
    print(f"[OK] Universal Optimizer (Nested Loops Hash-Map): Detected {result['detected_complexity']} time complexity.")
    assert result["detected_complexity"] == "O(N^2)"
    assert result["optimization_needed"] is True


def test_recursion_memoization_optimizer():
    analyzer = CodeComplexityAnalyzer()
    snippet = """
def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)
"""
    result = analyzer.analyze_code(snippet, "python")
    print(f"[OK] Universal Optimizer (Recursion Memoization): Detected {result['detected_complexity']} complexity.")
    assert result["detected_complexity"] == "O(2^N)"
    assert "Memoization" in result["complexity_diff"]


if __name__ == "__main__":
    print("\n--- Running Universal Algorithmic Code Optimizer Suite ---")
    test_pdf_and_json_document_loader()
    test_string_concat_optimizer()
    test_even_odd_bitwise_optimizer()
    test_nested_loops_hashmap_optimizer()
    test_recursion_memoization_optimizer()
    print("\n[SUCCESS] ALL UNIVERSAL ALGORITHMIC OPTIMIZER TESTS PASSED!\n")
