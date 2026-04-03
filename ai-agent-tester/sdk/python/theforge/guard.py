"""TheForge Guard — Human-in-the-loop approval for AI agent outputs.

Usage:
    from theforge import guard

    @guard(check="hallucination", threshold=0.5, action="approve")
    async def generate_report(query: str, context_doc: str) -> str:
        response = await openai.chat.completions.create(...)
        return response.choices[0].message.content
"""

from __future__ import annotations

import asyncio
import functools
import inspect
import json
import logging
import time
import urllib.request
import urllib.error
from typing import Any, Callable, Optional, TypeVar, Union

logger = logging.getLogger("theforge.guard")

F = TypeVar("F", bound=Callable)


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

class GuardError(Exception):
    """Base exception for guard errors."""
    pass


class GuardBlockedError(GuardError):
    """Raised when action='block' and score exceeds threshold."""

    def __init__(self, check_type: str, score: float, threshold: float, reasoning: str = ""):
        self.check_type = check_type
        self.score = score
        self.threshold = threshold
        self.reasoning = reasoning
        super().__init__(
            f"Guard blocked: {check_type} score {score:.2f} exceeds threshold {threshold:.2f}. {reasoning}"
        )


class GuardRejectedError(GuardError):
    """Raised when a human rejects the output."""

    def __init__(self, feedback: str = ""):
        self.feedback = feedback
        super().__init__(f"Guard approval rejected. {feedback}")


class GuardTimeoutError(GuardError):
    """Raised when approval times out with no human response."""

    def __init__(self, timeout_sec: int):
        self.timeout_sec = timeout_sec
        super().__init__(f"Guard approval timed out after {timeout_sec}s with no response.")


# ---------------------------------------------------------------------------
# HTTP helpers (using urllib to avoid monkey-patch issues)
# ---------------------------------------------------------------------------

def _get_config():
    """Get platform_url and api_key from _core module."""
    from theforge import _core
    return _core._platform_url, _core._api_key


def _http_post(path: str, body: dict) -> dict:
    url_base, api_key = _get_config()
    if not url_base or not api_key:
        raise GuardError("guard: observe() must be called first to set platform_url and api_key")

    url = f"{url_base}{path}"
    payload = json.dumps(body, default=str).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "X-API-Key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body_text = e.read().decode("utf-8", errors="replace")
        raise GuardError(f"guard HTTP error {e.code}: {body_text}") from e


def _http_get(path: str) -> dict:
    url_base, api_key = _get_config()
    if not url_base or not api_key:
        raise GuardError("guard: observe() must be called first")

    url = f"{url_base}{path}"
    req = urllib.request.Request(
        url,
        headers={"X-API-Key": api_key},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body_text = e.read().decode("utf-8", errors="replace")
        raise GuardError(f"guard HTTP error {e.code}: {body_text}") from e


# ---------------------------------------------------------------------------
# Grounding extraction
# ---------------------------------------------------------------------------

def _extract_grounding(fn: Callable, args: tuple, kwargs: dict, grounding_params: Optional[list[str]]) -> dict[str, str]:
    """Extract grounding context values from function arguments by parameter name."""
    if not grounding_params:
        return {}

    sig = inspect.signature(fn)
    param_names = list(sig.parameters.keys())
    bound = {}

    # Map positional args to param names
    for i, val in enumerate(args):
        if i < len(param_names):
            bound[param_names[i]] = val

    # Merge kwargs
    bound.update(kwargs)

    result = {}
    for name in grounding_params:
        if name in bound:
            val = bound[name]
            result[name] = str(val) if not isinstance(val, str) else val

    return result


def _serialize_input(fn: Callable, args: tuple, kwargs: dict) -> str:
    """Serialize function args to a string for the judge."""
    sig = inspect.signature(fn)
    param_names = list(sig.parameters.keys())

    parts = {}
    for i, val in enumerate(args):
        key = param_names[i] if i < len(param_names) else f"arg{i}"
        parts[key] = val
    parts.update(kwargs)

    try:
        return json.dumps(parts, default=str)
    except Exception:
        return str(parts)


# ---------------------------------------------------------------------------
# Core guard logic
# ---------------------------------------------------------------------------

def _evaluate(input_str: str, output_str: str, grounding: dict, check_type: str,
              agent_name: str, function_name: str) -> tuple[float, str]:
    """Send output to backend for scoring. Returns (score, reasoning)."""
    resp = _http_post("/api/v1/guard/evaluate", {
        "input": input_str,
        "output": output_str,
        "grounding": grounding,
        "check_type": check_type,
        "agent_name": agent_name,
        "function_name": function_name,
    })
    return resp.get("score", 0.9), resp.get("reasoning", "")


def _request_approval(input_str: str, output_str: str, grounding: dict,
                      check_type: str, score: float, threshold: float,
                      reasoning: str, agent_name: str, function_name: str,
                      timeout_sec: int) -> str:
    """Create a pending approval. Returns approval_id."""
    resp = _http_post("/api/v1/guard/approve", {
        "input": input_str,
        "output": output_str,
        "grounding": grounding,
        "check_type": check_type,
        "score": score,
        "threshold": threshold,
        "reasoning": reasoning,
        "agent_name": agent_name,
        "function_name": function_name,
        "timeout_sec": timeout_sec,
    })
    return resp["approval_id"]


def _poll_approval(approval_id: str) -> dict:
    """Check approval status. Returns {status, edited_output, feedback}."""
    return _http_get(f"/api/v1/guard/{approval_id}/status")


def _wait_for_approval_sync(approval_id: str, timeout_sec: int, poll_interval: float) -> dict:
    """Synchronously poll until approval is resolved or times out."""
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        result = _poll_approval(approval_id)
        if result["status"] != "pending":
            return result
        time.sleep(poll_interval)

    return {"status": "timeout"}


async def _wait_for_approval_async(approval_id: str, timeout_sec: int, poll_interval: float) -> dict:
    """Asynchronously poll until approval is resolved or times out."""
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        # Run the sync HTTP call in a thread to avoid blocking the event loop
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, _poll_approval, approval_id)
        if result["status"] != "pending":
            return result
        await asyncio.sleep(poll_interval)

    return {"status": "timeout"}


def _handle_guard_result(result: Any, output: Any, check_type: str,
                         score: float, threshold: float, reasoning: str,
                         action: str, agent_name: str, function_name: str,
                         input_str: str, grounding: dict, timeout_sec: int,
                         poll_interval: float, is_async: bool):
    """
    Process the guard evaluation result. Returns either:
    - The original output (if score is below threshold or action is 'log')
    - A coroutine (if async and needs to wait for approval)
    - Raises an exception (if blocked or rejected)
    """
    if score <= threshold:
        logger.debug(f"[guard] {function_name}: {check_type} score {score:.2f} <= {threshold:.2f}, passing through")
        return output

    logger.warning(f"[guard] {function_name}: {check_type} score {score:.2f} > {threshold:.2f}")

    if action == "log":
        logger.warning(f"[guard] Logging only — {check_type} score {score:.2f}: {reasoning}")
        return output

    if action == "block":
        raise GuardBlockedError(check_type, score, threshold, reasoning)

    # action == "approve" — request human approval
    approval_id = _request_approval(
        input_str=input_str, output_str=str(output), grounding=grounding,
        check_type=check_type, score=score, threshold=threshold,
        reasoning=reasoning, agent_name=agent_name, function_name=function_name,
        timeout_sec=timeout_sec,
    )
    logger.info(f"[guard] Approval requested: {approval_id}. Waiting for human response...")

    if is_async:
        return _resolve_approval_async(approval_id, timeout_sec, poll_interval, output)
    else:
        return _resolve_approval_sync(approval_id, timeout_sec, poll_interval, output)


def _resolve_approval_sync(approval_id: str, timeout_sec: int, poll_interval: float, output: Any) -> Any:
    decision = _wait_for_approval_sync(approval_id, timeout_sec, poll_interval)
    return _process_decision(decision, output, timeout_sec)


async def _resolve_approval_async(approval_id: str, timeout_sec: int, poll_interval: float, output: Any) -> Any:
    decision = await _wait_for_approval_async(approval_id, timeout_sec, poll_interval)
    return _process_decision(decision, output, timeout_sec)


def _process_decision(decision: dict, output: Any, timeout_sec: int) -> Any:
    status = decision["status"]
    if status == "approved":
        edited = decision.get("edited_output", "")
        if edited:
            logger.info("[guard] Approved with edits.")
            return edited
        logger.info("[guard] Approved.")
        return output
    elif status == "rejected":
        raise GuardRejectedError(decision.get("feedback", ""))
    elif status == "timeout":
        raise GuardTimeoutError(timeout_sec)
    else:
        raise GuardError(f"Unexpected guard status: {status}")


# ---------------------------------------------------------------------------
# guard() decorator
# ---------------------------------------------------------------------------

def guard(
    fn: Optional[F] = None,
    *,
    check: str = "hallucination",
    threshold: float = 0.5,
    action: str = "approve",
    timeout: int = 300,
    grounding: Optional[list[str]] = None,
    poll_interval: float = 2.0,
) -> Union[F, Callable[[F], F]]:
    """Human-in-the-loop guard decorator for AI agent functions.

    Evaluates function output against a check (e.g. hallucination scoring).
    If score exceeds threshold, takes the configured action.

    Can be used as:
        @guard
        def my_func(): ...

        @guard(check="hallucination", threshold=0.5)
        def my_func(): ...

        @guard(check="hallucination", threshold=0.7, action="approve")
        async def my_func(): ...

    Args:
        check: Type of check to run ("hallucination", "toxicity", "pii", "custom")
        threshold: Score threshold (0-1). Output is flagged when score > threshold
        action: What to do when flagged — "approve" (wait for human), "block" (raise), "log" (warn only)
        timeout: Seconds to wait for human approval before timing out (default 300)
        grounding: List of parameter names whose values provide reference context for the judge
        poll_interval: Seconds between status polls when waiting for approval (default 2.0)
    """

    def decorator(func: F) -> F:
        func_name = func.__name__ or "anonymous"
        is_async = asyncio.iscoroutinefunction(func)

        if is_async:

            @functools.wraps(func)
            async def wrapper(*args: Any, **kwargs: Any) -> Any:
                # 1. Execute the function
                result = await func(*args, **kwargs)

                # 2. Extract context
                input_str = _serialize_input(func, args, kwargs)
                grounding_ctx = _extract_grounding(func, args, kwargs, grounding)
                output_str = str(result)
                agent_name = ""
                try:
                    from theforge._core import _state
                    agent_name = _state.agent_name
                except Exception:
                    pass

                # 3. Evaluate
                score, reasoning = _evaluate(
                    input_str, output_str, grounding_ctx, check, agent_name, func_name,
                )

                # 4. Handle result (may block for approval)
                guarded = _handle_guard_result(
                    result=result, output=result, check_type=check,
                    score=score, threshold=threshold, reasoning=reasoning,
                    action=action, agent_name=agent_name, function_name=func_name,
                    input_str=input_str, grounding=grounding_ctx,
                    timeout_sec=timeout, poll_interval=poll_interval,
                    is_async=True,
                )

                # If _handle_guard_result returned a coroutine (for async approval), await it
                if asyncio.iscoroutine(guarded):
                    return await guarded
                return guarded

            return wrapper  # type: ignore

        else:

            @functools.wraps(func)
            def wrapper(*args: Any, **kwargs: Any) -> Any:
                # 1. Execute the function
                result = func(*args, **kwargs)

                # 2. Extract context
                input_str = _serialize_input(func, args, kwargs)
                grounding_ctx = _extract_grounding(func, args, kwargs, grounding)
                output_str = str(result)
                agent_name = ""
                try:
                    from theforge._core import _state
                    agent_name = _state.agent_name
                except Exception:
                    pass

                # 3. Evaluate
                score, reasoning = _evaluate(
                    input_str, output_str, grounding_ctx, check, agent_name, func_name,
                )

                # 4. Handle result (may block for approval)
                return _handle_guard_result(
                    result=result, output=result, check_type=check,
                    score=score, threshold=threshold, reasoning=reasoning,
                    action=action, agent_name=agent_name, function_name=func_name,
                    input_str=input_str, grounding=grounding_ctx,
                    timeout_sec=timeout, poll_interval=poll_interval,
                    is_async=False,
                )

            return wrapper  # type: ignore

    # Support both @guard and @guard(...)
    if fn is not None:
        return decorator(fn)
    return decorator
