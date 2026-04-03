"""TheForge SDK — Observability for AI agents.

MLflow-style tracing with automatic LLM call capture, parent-child span nesting,
and multi-framework support (Flask, FastAPI, Django, Starlette).

Usage:
    from theforge import trace, SpanType, observe

    # Decorator — works at module level before observe() is called
    @trace(span_type=SpanType.TOOL)
    async def web_search(query: str) -> str:
        ...

    # Start observability (call once at app startup)
    observe(
        name="My Agent",
        app=app,  # Flask/FastAPI/Starlette app
        platform_url="http://localhost:8080",
        api_key="your-api-key",
    )
"""

from theforge._core import (
    configure,
    trace,
    SpanType,
    observe,
    start_span,
    with_span,
    get_active_span,
    get_prompt,
    get_prompt_sync,
)
from theforge.guard import (
    guard,
    GuardError,
    GuardBlockedError,
    GuardRejectedError,
    GuardTimeoutError,
)
from theforge.eval import (
    EvalDataset,
    EvalAPIClient,
    normalize_dataset,
    run_eval_dataset,
    call_agent_http,
    score_exact_match,
    score_contains,
    score_precision_recall_f1,
    score_json_structural_match,
    score_cosine_similarity,
    evaluate,
    file_to_base64,
)

__all__ = [
    "configure",
    "trace",
    "SpanType",
    "observe",
    "start_span",
    "with_span",
    "get_active_span",
    "get_prompt",
    "get_prompt_sync",
    "guard",
    "GuardError",
    "GuardBlockedError",
    "GuardRejectedError",
    "GuardTimeoutError",
    "EvalDataset",
    "EvalAPIClient",
    "normalize_dataset",
    "run_eval_dataset",
    "call_agent_http",
    "score_exact_match",
    "score_contains",
    "score_precision_recall_f1",
    "score_json_structural_match",
    "score_cosine_similarity",
    "evaluate",
    "file_to_base64",
]
