"""Core SDK — trace decorator, span management, LLM interception, framework instrumentation."""

from __future__ import annotations

import asyncio
import atexit
import contextvars
import functools
import inspect
import json
import logging
import re
import threading
import time
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Callable, Optional, TypeVar, Union

logger = logging.getLogger("theforge")

# ---------------------------------------------------------------------------
# SpanType
# ---------------------------------------------------------------------------


class SpanType(str, Enum):
    LLM = "llm"
    TOOL = "tool"
    RETRIEVER = "retriever"
    CHAIN = "chain"
    AGENT = "agent"
    EMBEDDING = "embedding"
    CUSTOM = "custom"


# ---------------------------------------------------------------------------
# Context (like AsyncLocalStorage in Node)
# ---------------------------------------------------------------------------

_trace_ctx: contextvars.ContextVar[Optional[_TraceContext]] = contextvars.ContextVar(
    "theforge_trace_ctx", default=None
)


class _TraceContext:
    __slots__ = (
        "trace_id",
        "spans",
        "tokens_in",
        "tokens_out",
        "system_prompt",
        "span_stack",
    )

    def __init__(self, trace_id: str):
        self.trace_id = trace_id
        self.spans: list[dict] = []
        self.tokens_in: int = 0
        self.tokens_out: int = 0
        self.system_prompt: str = ""
        self.span_stack: list[str] = []


# ---------------------------------------------------------------------------
# Shared state — trace() works at module level, observe() populates at runtime
# ---------------------------------------------------------------------------


class _State:
    agent_name: str = ""
    push_trace: Optional[Callable] = None
    original_post: Optional[Callable] = None  # original httpx/aiohttp/requests post


_state = _State()


def _trace_link_debug_enabled() -> bool:
    import os

    return os.environ.get("THEFORGE_DEBUG_TRACE_LINK") == "1"


def _trace_link_debug_log(message: str, details: Optional[dict] = None) -> None:
    if not _trace_link_debug_enabled():
        return
    try:
        payload = json.dumps(details or {}, default=str)
    except Exception:
        payload = "{}"
    logger.info(f"[theforge][trace-link] {message} {payload}")


def _gen_id() -> str:
    return uuid.uuid4().hex[:16]


TRACE_ID_RESPONSE_HEADER = "X-TheForge-Trace-Id"
TOOL_CALLS_RESPONSE_HEADER = "X-TheForge-Tool-Calls"


def _normalize_observed_tool_call(tool: Any, parameters: Any) -> dict:
    if isinstance(parameters, dict):
        return {"tool": tool or "unknown", "parameters": parameters}
    if parameters in (None, ""):
        return {"tool": tool or "unknown", "parameters": {}}
    return {"tool": tool or "unknown", "parameters": {"input": parameters}}


def _parse_span_input_to_params(span_input: Any) -> dict:
    if not span_input:
        return {}
    try:
        parsed = json.loads(span_input) if isinstance(span_input, str) else span_input
    except Exception:
        return {}

    if isinstance(parsed, dict):
        return parsed
    if parsed in (None, ""):
        return {}
    return {"input": parsed}


def _collect_tool_calls_from_spans(spans: list[dict]) -> list[dict]:
    tool_calls: list[dict] = []
    seen: set[str] = set()

    def push(tool: Any, parameters: Any):
        normalized = _normalize_observed_tool_call(tool, parameters)
        key = f"{normalized['tool']}:{json.dumps(normalized['parameters'], sort_keys=True, default=str)}"
        if key in seen:
            return
        seen.add(key)
        tool_calls.append(normalized)

    for span in spans or []:
        if span.get("type") == "tool":
            push(span.get("name"), _parse_span_input_to_params(span.get("input")))

        requested = span.get("metadata", {}).get("tool_calls", [])
        if isinstance(requested, list):
            for tc in requested:
                if isinstance(tc, dict):
                    push(tc.get("tool"), tc.get("parameters"))

    return tool_calls


def _encode_tool_calls_header(tool_calls: list[dict]) -> str:
    try:
        return urllib.parse.quote(json.dumps(tool_calls), safe="")
    except Exception:
        return ""


def _decode_tool_calls_header(value: str) -> list[dict]:
    if not value:
        return []
    try:
        parsed = json.loads(urllib.parse.unquote(value))
    except Exception:
        return []

    if not isinstance(parsed, list):
        return []

    return [
        _normalize_observed_tool_call(tc.get("tool"), tc.get("parameters"))
        for tc in parsed
        if isinstance(tc, dict)
    ]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _now_ms() -> float:
    return time.time() * 1000


def _serialize(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, str):
        return val
    try:
        return json.dumps(val, default=str)
    except Exception:
        return str(val)


# ---------------------------------------------------------------------------
# trace() — MLflow-style decorator
# ---------------------------------------------------------------------------

F = TypeVar("F", bound=Callable)


def trace(
    fn: Optional[F] = None,
    *,
    name: Optional[str] = None,
    span_type: Union[SpanType, str] = SpanType.CUSTOM,
    attributes: Optional[dict] = None,
    name_from: Optional[int] = None,
) -> Union[F, Callable[[F], F]]:
    """MLflow-style decorator for function-level tracing.

    Can be used as:
        @trace
        def my_func(): ...

        @trace(span_type=SpanType.TOOL)
        def my_func(): ...

        my_func = trace(my_func, span_type=SpanType.TOOL)
    """

    def decorator(func: F) -> F:
        base_name = name or func.__name__ or "anonymous"
        stype = span_type.value if isinstance(span_type, SpanType) else str(span_type)
        attrs = attributes or {}
        is_async = asyncio.iscoroutinefunction(func)

        if is_async:

            @functools.wraps(func)
            async def wrapper(*args: Any, **kwargs: Any) -> Any:
                return await _traced_call(
                    func,
                    args,
                    kwargs,
                    base_name,
                    stype,
                    attrs,
                    name_from,
                    is_async=True,
                )

            return wrapper  # type: ignore
        else:

            @functools.wraps(func)
            def wrapper(*args: Any, **kwargs: Any) -> Any:
                return _traced_call(
                    func,
                    args,
                    kwargs,
                    base_name,
                    stype,
                    attrs,
                    name_from,
                    is_async=False,
                )

            return wrapper  # type: ignore

    # Support both @trace and @trace(...)
    if fn is not None:
        return decorator(fn)
    return decorator


def _traced_call(
    func: Callable,
    args: tuple,
    kwargs: dict,
    base_name: str,
    span_type: str,
    attrs: dict,
    name_from: Optional[int],
    is_async: bool,
) -> Any:
    # Resolve span name
    span_name = base_name
    if name_from is not None and len(args) > name_from:
        span_name = str(args[name_from])

    ctx = _trace_ctx.get()

    if ctx is not None:
        # --- Child span ---
        return _run_child_span(
            func, args, kwargs, ctx, span_name, span_type, attrs, is_async
        )

    if _state.push_trace is not None:
        # --- New top-level trace ---
        return _run_top_level_trace(
            func, args, kwargs, span_name, span_type, attrs, is_async
        )

    # No observe() called — run as-is
    if is_async:
        return func(*args, **kwargs)
    return func(*args, **kwargs)


async def _run_child_span_async(func, args, kwargs, ctx, span_name, span_type, attrs):
    span_id = _gen_id()
    parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
    ctx.span_stack.append(span_id)
    start = _now_ms()
    status = "success"
    error = ""
    result = None
    try:
        result = await func(*args, **kwargs)
    except Exception as exc:
        status = "error"
        error = str(exc)
        raise
    finally:
        end = _now_ms()
        ctx.span_stack.pop()
        ctx.spans.append(
            {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": span_type,
                "name": span_name,
                "input": _serialize(
                    {"args": args, "kwargs": kwargs} if kwargs else list(args)
                ),
                "output": _serialize(result),
                "latency_ms": round(end - start),
                "tokens_in": 0,
                "tokens_out": 0,
                "model": "",
                "status": status,
                "error": error,
                "metadata": attrs,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
        )
    return result


def _run_child_span_sync(func, args, kwargs, ctx, span_name, span_type, attrs):
    span_id = _gen_id()
    parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
    ctx.span_stack.append(span_id)
    start = _now_ms()
    status = "success"
    error = ""
    result = None
    try:
        result = func(*args, **kwargs)
    except Exception as exc:
        status = "error"
        error = str(exc)
        raise
    finally:
        end = _now_ms()
        ctx.span_stack.pop()
        ctx.spans.append(
            {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": span_type,
                "name": span_name,
                "input": _serialize(
                    {"args": args, "kwargs": kwargs} if kwargs else list(args)
                ),
                "output": _serialize(result),
                "latency_ms": round(end - start),
                "tokens_in": 0,
                "tokens_out": 0,
                "model": "",
                "status": status,
                "error": error,
                "metadata": attrs,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
        )
    return result


def _run_child_span(func, args, kwargs, ctx, span_name, span_type, attrs, is_async):
    if is_async:
        return _run_child_span_async(
            func, args, kwargs, ctx, span_name, span_type, attrs
        )
    return _run_child_span_sync(func, args, kwargs, ctx, span_name, span_type, attrs)


async def _run_top_level_trace_async(func, args, kwargs, span_name, span_type, attrs):
    trace_id = "tr-" + _gen_id()
    ctx = _TraceContext(trace_id)
    start = _now_ms()
    status = "success"
    error = ""
    result = None
    token = _trace_ctx.set(ctx)
    try:
        result = await func(*args, **kwargs)
    except Exception as exc:
        status = "error"
        error = str(exc)
        raise
    finally:
        end = _now_ms()
        _trace_ctx.reset(token)
        if _state.push_trace:
            _state.push_trace(
                {
                    "trace_id": trace_id,
                    "agent_name": _state.agent_name,
                    "session_id": "",
                    "input": _serialize(list(args)),
                    "output": _serialize(result),
                    "latency_ms": round(end - start),
                    "tokens_in": ctx.tokens_in,
                    "tokens_out": ctx.tokens_out,
                    "cost": 0,
                    "status": status,
                    "error": error,
                    "spans": ctx.spans,
                    "metadata": attrs,
                    "tags": [],
                    "created_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                    .isoformat()
                    .replace("+00:00", "Z"),
                }
            )
    return result


def _run_top_level_trace_sync(func, args, kwargs, span_name, span_type, attrs):
    trace_id = "tr-" + _gen_id()
    ctx = _TraceContext(trace_id)
    start = _now_ms()
    status = "success"
    error = ""
    result = None
    token = _trace_ctx.set(ctx)
    try:
        result = func(*args, **kwargs)
    except Exception as exc:
        status = "error"
        error = str(exc)
        raise
    finally:
        end = _now_ms()
        _trace_ctx.reset(token)
        if _state.push_trace:
            _state.push_trace(
                {
                    "trace_id": trace_id,
                    "agent_name": _state.agent_name,
                    "session_id": "",
                    "input": _serialize(list(args)),
                    "output": _serialize(result),
                    "latency_ms": round(end - start),
                    "tokens_in": ctx.tokens_in,
                    "tokens_out": ctx.tokens_out,
                    "cost": 0,
                    "status": status,
                    "error": error,
                    "spans": ctx.spans,
                    "metadata": attrs,
                    "tags": [],
                    "created_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                    .isoformat()
                    .replace("+00:00", "Z"),
                }
            )
    return result


def _run_top_level_trace(func, args, kwargs, span_name, span_type, attrs, is_async):
    if is_async:
        return _run_top_level_trace_async(
            func, args, kwargs, span_name, span_type, attrs
        )
    return _run_top_level_trace_sync(func, args, kwargs, span_name, span_type, attrs)


# ---------------------------------------------------------------------------
# start_span / with_span / get_active_span
# ---------------------------------------------------------------------------


class _SpanBuilder:
    """Fluent span builder — returned by start_span()."""

    __slots__ = (
        "_span_id",
        "_parent_id",
        "_ctx",
        "_name",
        "_type",
        "_start",
        "_input",
        "_output",
        "_attrs",
        "_error",
        "_ended",
    )

    def __init__(self, ctx: _TraceContext, name: str, span_type: str):
        self._ctx = ctx
        self._name = name
        self._type = span_type
        self._span_id = _gen_id()
        self._parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
        self._start = _now_ms()
        self._input = ""
        self._output = ""
        self._attrs: dict = {}
        self._error = ""
        self._ended = False
        ctx.span_stack.append(self._span_id)

    def set_input(self, data: Any) -> "_SpanBuilder":
        self._input = _serialize(data)
        return self

    def set_output(self, data: Any) -> "_SpanBuilder":
        self._output = _serialize(data)
        return self

    def set_attribute(self, key: str, value: Any) -> "_SpanBuilder":
        self._attrs[key] = value
        return self

    def set_error(self, err: Union[Exception, str]) -> "_SpanBuilder":
        self._error = str(err)
        return self

    def end(self) -> dict:
        if self._ended:
            return {}
        self._ended = True
        end = _now_ms()
        # Pop from stack
        if self._ctx.span_stack and self._ctx.span_stack[-1] == self._span_id:
            self._ctx.span_stack.pop()
        span = {
            "span_id": self._span_id,
            "trace_id": self._ctx.trace_id,
            "parent_id": self._parent_id,
            "type": self._type,
            "name": self._name,
            "input": self._input,
            "output": self._output,
            "latency_ms": round(end - self._start),
            "tokens_in": 0,
            "tokens_out": 0,
            "model": "",
            "status": "error" if self._error else "success",
            "error": self._error,
            "metadata": self._attrs,
            "started_at": datetime.fromtimestamp(self._start / 1000, tz=timezone.utc)
            .isoformat()
            .replace("+00:00", "Z"),
            "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
            .isoformat()
            .replace("+00:00", "Z"),
        }
        self._ctx.spans.append(span)
        return span

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_val:
            self.set_error(exc_val)
        self.end()
        return False


def start_span(
    name: str = "span",
    *,
    span_type: Union[SpanType, str] = SpanType.CUSTOM,
) -> _SpanBuilder:
    """Start a manual span. Use as context manager or call .end() explicitly."""
    ctx = _trace_ctx.get()
    if ctx is None:
        raise RuntimeError("start_span() called outside of an active trace context")
    stype = span_type.value if isinstance(span_type, SpanType) else str(span_type)
    return _SpanBuilder(ctx, name, stype)


async def with_span(
    fn: Callable,
    *,
    name: Optional[str] = None,
    span_type: Union[SpanType, str] = SpanType.CUSTOM,
) -> Any:
    """Run a function inside a span. The span is passed as the first argument."""
    span = start_span(name or getattr(fn, "__name__", "span"), span_type=span_type)
    try:
        if asyncio.iscoroutinefunction(fn):
            result = await fn(span)
        else:
            result = fn(span)
        return result
    except Exception as exc:
        span.set_error(exc)
        raise
    finally:
        span.end()


def get_active_span() -> Optional[str]:
    """Return the current span ID from the top of the stack, or None."""
    ctx = _trace_ctx.get()
    if ctx is None:
        return None
    return ctx.span_stack[-1] if ctx.span_stack else None


# ---------------------------------------------------------------------------
# LLM URL patterns
# ---------------------------------------------------------------------------

LLM_URL_PATTERNS = [
    re.compile(r"openai\.com/v1/chat/completions"),
    re.compile(r"openrouter\.ai/api/v1/chat/completions"),
    re.compile(r"anthropic\.com/v1/messages"),
    re.compile(r"googleapis\.com/v1.*:generateContent"),
    re.compile(r"api\.groq\.com/openai/v1/chat/completions"),
    re.compile(r"api\.mistral\.ai/v1/chat/completions"),
    re.compile(r"api\.cohere\.com/v[12]/chat"),
    re.compile(r"api\.together\.xyz/v1/chat/completions"),
    re.compile(r"api\.fireworks\.ai/inference/v1/chat/completions"),
    re.compile(r"localhost:\d+/v1/chat/completions"),
    re.compile(r"/v1/chat/completions$"),
]


def _is_llm_url(url: str) -> bool:
    return any(p.search(url) for p in LLM_URL_PATTERNS)


# ---------------------------------------------------------------------------
# LLM response parser
# ---------------------------------------------------------------------------


def _parse_llm_response(body: dict) -> dict:
    """Parse an LLM API response (OpenAI or Anthropic format)."""
    result: dict = {
        "output": "",
        "tokens_in": 0,
        "tokens_out": 0,
        "model": body.get("model", ""),
        "tool_calls": [],
        "system_prompt": "",
    }

    # OpenAI / OpenRouter format
    choices = body.get("choices")
    if choices and len(choices) > 0:
        msg = choices[0].get("message", {})
        result["output"] = msg.get("content", "") or ""
        tcs = msg.get("tool_calls", [])
        if tcs:
            result["tool_calls"] = []
            for tc in tcs:
                fn = tc.get("function", {})
                args = fn.get("arguments", "{}")
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        pass
                result["tool_calls"].append(
                    {"tool": fn.get("name", "unknown"), "parameters": args}
                )

    # Anthropic format
    content = body.get("content")
    if content and isinstance(content, list):
        texts = [c.get("text", "") for c in content if c.get("type") == "text"]
        result["output"] = "".join(texts)
        for c in content:
            if c.get("type") == "tool_use":
                result["tool_calls"].append(
                    {"tool": c.get("name", "unknown"), "parameters": c.get("input", {})}
                )

    # Tokens
    usage = body.get("usage", {})
    result["tokens_in"] = usage.get("prompt_tokens") or usage.get("input_tokens") or 0
    result["tokens_out"] = (
        usage.get("completion_tokens") or usage.get("output_tokens") or 0
    )

    return result


# ---------------------------------------------------------------------------
# Monkey-patch — intercept LLM calls via httpx, aiohttp, requests
# ---------------------------------------------------------------------------

_patched = False
_original_httpx_send = None
_original_httpx_async_send = None
_original_requests_send = None
_original_urllib_open = None


def _patch_httpx():
    """Monkey-patch httpx to capture LLM calls."""
    global _patched, _original_httpx_send, _original_httpx_async_send

    try:
        import httpx
    except ImportError:
        return

    if _original_httpx_send is not None:
        return

    # Patch sync client
    _original_httpx_send = httpx.Client.send

    def _patched_sync_send(self, request, **kwargs):
        url = str(request.url)
        ctx = _trace_ctx.get()

        if not _is_llm_url(url) or ctx is None:
            return _original_httpx_send(self, request, **kwargs)

        # Parse request
        model = ""
        input_messages = ""
        system_prompt = ""
        tool_defs: list = []
        try:
            body = (
                json.loads(request.content.decode("utf-8")) if request.content else {}
            )
            model = body.get("model", "")
            msgs = body.get("messages", [])
            input_messages = json.dumps(msgs)
            tool_defs = body.get("tools", [])
            sys_msg = next((m for m in msgs if m.get("role") == "system"), None)
            if sys_msg:
                system_prompt = sys_msg.get("content", "")
            if not system_prompt and body.get("system"):
                s = body["system"]
                system_prompt = s if isinstance(s, str) else json.dumps(s)
        except Exception:
            pass

        span_id = _gen_id()
        parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
        start = _now_ms()
        status = "success"
        error_msg = ""
        resp_body = ""

        try:
            resp = _original_httpx_send(self, request, **kwargs)
            resp.read()
            resp_body = resp.text
        except Exception as exc:
            status = "error"
            error_msg = str(exc)
            raise
        finally:
            end = _now_ms()
            parsed = {}
            try:
                parsed = json.loads(resp_body) if resp_body else {}
            except Exception:
                pass

            llm = _parse_llm_response(parsed)

            metadata = {}
            if system_prompt:
                metadata["system_prompt"] = system_prompt
            if tool_defs:
                metadata["tool_count"] = len(tool_defs)
            if llm["tool_calls"]:
                metadata["tool_calls"] = llm["tool_calls"]

            span = {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": "llm",
                "name": model or "LLM",
                "input": input_messages,
                "output": llm["output"] or resp_body or "",
                "latency_ms": round(end - start),
                "tokens_in": llm["tokens_in"],
                "tokens_out": llm["tokens_out"],
                "model": model,
                "status": status,
                "error": error_msg,
                "metadata": metadata,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
            ctx.spans.append(span)
            ctx.tokens_in += llm["tokens_in"]
            ctx.tokens_out += llm["tokens_out"]
            if system_prompt and not ctx.system_prompt:
                ctx.system_prompt = system_prompt

        return resp

    httpx.Client.send = _patched_sync_send

    # Patch async client
    _original_httpx_async_send = httpx.AsyncClient.send

    async def _patched_async_send(self, request, **kwargs):
        url = str(request.url)
        ctx = _trace_ctx.get()

        if not _is_llm_url(url) or ctx is None:
            return await _original_httpx_async_send(self, request, **kwargs)

        model = ""
        input_messages = ""
        system_prompt = ""
        tool_defs: list = []
        try:
            body = (
                json.loads(request.content.decode("utf-8")) if request.content else {}
            )
            model = body.get("model", "")
            msgs = body.get("messages", [])
            input_messages = json.dumps(msgs)
            tool_defs = body.get("tools", [])
            sys_msg = next((m for m in msgs if m.get("role") == "system"), None)
            if sys_msg:
                system_prompt = sys_msg.get("content", "")
            if not system_prompt and body.get("system"):
                s = body["system"]
                system_prompt = s if isinstance(s, str) else json.dumps(s)
        except Exception:
            pass

        span_id = _gen_id()
        parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
        start = _now_ms()
        status = "success"
        error_msg = ""
        resp_body = ""

        try:
            resp = await _original_httpx_async_send(self, request, **kwargs)
            await resp.aread()
            resp_body = resp.text
        except Exception as exc:
            status = "error"
            error_msg = str(exc)
            raise
        finally:
            end = _now_ms()
            parsed = {}
            try:
                parsed = json.loads(resp_body) if resp_body else {}
            except Exception:
                pass

            llm = _parse_llm_response(parsed)

            metadata = {}
            if system_prompt:
                metadata["system_prompt"] = system_prompt
            if tool_defs:
                metadata["tool_count"] = len(tool_defs)
            if llm["tool_calls"]:
                metadata["tool_calls"] = llm["tool_calls"]

            span = {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": "llm",
                "name": model or "LLM",
                "input": input_messages,
                "output": llm["output"] or resp_body or "",
                "latency_ms": round(end - start),
                "tokens_in": llm["tokens_in"],
                "tokens_out": llm["tokens_out"],
                "model": model,
                "status": status,
                "error": error_msg,
                "metadata": metadata,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
            ctx.spans.append(span)
            ctx.tokens_in += llm["tokens_in"]
            ctx.tokens_out += llm["tokens_out"]
            if system_prompt and not ctx.system_prompt:
                ctx.system_prompt = system_prompt

        return resp

    httpx.AsyncClient.send = _patched_async_send


def _patch_requests():
    """Monkey-patch requests to capture LLM calls."""
    global _original_requests_send

    try:
        import requests
    except ImportError:
        return

    if _original_requests_send is not None:
        return

    _original_requests_send = requests.Session.send

    def _patched_send(self, request, **kwargs):
        url = str(request.url)
        ctx = _trace_ctx.get()

        if not _is_llm_url(url) or ctx is None:
            return _original_requests_send(self, request, **kwargs)

        model = ""
        input_messages = ""
        system_prompt = ""
        tool_defs: list = []
        try:
            body = json.loads(request.body) if request.body else {}
            model = body.get("model", "")
            msgs = body.get("messages", [])
            input_messages = json.dumps(msgs)
            tool_defs = body.get("tools", [])
            sys_msg = next((m for m in msgs if m.get("role") == "system"), None)
            if sys_msg:
                system_prompt = sys_msg.get("content", "")
            if not system_prompt and body.get("system"):
                s = body["system"]
                system_prompt = s if isinstance(s, str) else json.dumps(s)
        except Exception:
            pass

        span_id = _gen_id()
        parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
        start = _now_ms()
        status = "success"
        error_msg = ""
        resp_body = ""

        try:
            resp = _original_requests_send(self, request, **kwargs)
            resp_body = resp.text
        except Exception as exc:
            status = "error"
            error_msg = str(exc)
            raise
        finally:
            end = _now_ms()
            parsed = {}
            try:
                parsed = json.loads(resp_body) if resp_body else {}
            except Exception:
                pass

            llm = _parse_llm_response(parsed)

            metadata = {}
            if system_prompt:
                metadata["system_prompt"] = system_prompt
            if tool_defs:
                metadata["tool_count"] = len(tool_defs)
            if llm["tool_calls"]:
                metadata["tool_calls"] = llm["tool_calls"]

            span = {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": "llm",
                "name": model or "LLM",
                "input": input_messages,
                "output": llm["output"] or resp_body or "",
                "latency_ms": round(end - start),
                "tokens_in": llm["tokens_in"],
                "tokens_out": llm["tokens_out"],
                "model": model,
                "status": status,
                "error": error_msg,
                "metadata": metadata,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
            ctx.spans.append(span)
            ctx.tokens_in += llm["tokens_in"]
            ctx.tokens_out += llm["tokens_out"]
            if system_prompt and not ctx.system_prompt:
                ctx.system_prompt = system_prompt

        return resp

    requests.Session.send = _patched_send


def _patch_urllib():
    """Monkey-patch urllib.request to capture LLM calls in configure() bridge."""
    global _original_urllib_open

    try:
        import urllib.request
    except ImportError:
        return

    if _original_urllib_open is not None:
        return

    _original_urllib_open = urllib.request.urlopen

    def _patched_urlopen(url_or_req, data=None, timeout=None, **kwargs):
        ctx = _trace_ctx.get()

        url_str = (
            str(url_or_req) if not hasattr(url_or_req, "url") else str(url_or_req.url)
        )

        if not _is_llm_url(url_str) or ctx is None:
            return _original_urllib_open(url_or_req, data, timeout, **kwargs)

        model = ""
        input_messages = ""
        system_prompt = ""
        tool_defs: list = []

        if hasattr(url_or_req, "data") and url_or_req.data:
            try:
                body = json.loads(url_or_req.data.decode("utf-8"))
                model = body.get("model", "")
                msgs = body.get("messages", [])
                input_messages = json.dumps(msgs)
                tool_defs = body.get("tools", [])
                sys_msg = next((m for m in msgs if m.get("role") == "system"), None)
                if sys_msg:
                    system_prompt = sys_msg.get("content", "")
            except Exception:
                pass
        elif data:
            try:
                body = (
                    json.loads(data.decode("utf-8")) if isinstance(data, bytes) else {}
                )
                model = body.get("model", "")
                msgs = body.get("messages", [])
                input_messages = json.dumps(msgs)
                tool_defs = body.get("tools", [])
            except Exception:
                pass

        span_id = _gen_id()
        parent_id = ctx.span_stack[-1] if ctx.span_stack else ""
        start = _now_ms()
        status = "success"
        error_msg = ""
        resp_body = ""

        try:
            resp = _original_urllib_open(url_or_req, data, timeout, **kwargs)
            resp_body = resp.read().decode("utf-8")

            class _PatchedResponse:
                def __init__(self, orig, body):
                    self._orig = orig
                    self._body = body

                def read(self, n=None):
                    if n is None:
                        return (
                            self._body.encode("utf-8")
                            if isinstance(self._body, str)
                            else self._body
                        )
                    return (
                        self._body.encode("utf-8")[n:]
                        if isinstance(self._body, str)
                        else self._body[n:]
                    )

                def __getattr__(self, name):
                    return getattr(self._orig, name)

            return _PatchedResponse(resp, resp_body)
        except Exception as exc:
            status = "error"
            error_msg = str(exc)
            raise
        finally:
            end = _now_ms()
            parsed = {}
            try:
                parsed = json.loads(resp_body) if resp_body else {}
            except Exception:
                pass

            llm = _parse_llm_response(parsed)

            metadata = {}
            if system_prompt:
                metadata["system_prompt"] = system_prompt
            if tool_defs:
                metadata["tool_count"] = len(tool_defs)
            if llm["tool_calls"]:
                metadata["tool_calls"] = llm["tool_calls"]

            span = {
                "span_id": span_id,
                "trace_id": ctx.trace_id,
                "parent_id": parent_id,
                "type": "llm",
                "name": model or "LLM",
                "input": input_messages,
                "output": llm["output"] or resp_body or "",
                "latency_ms": round(end - start),
                "tokens_in": llm["tokens_in"],
                "tokens_out": llm["tokens_out"],
                "model": model,
                "status": status,
                "error": error_msg,
                "metadata": metadata,
                "started_at": datetime.fromtimestamp(start / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
                "ended_at": datetime.fromtimestamp(end / 1000, tz=timezone.utc)
                .isoformat()
                .replace("+00:00", "Z"),
            }
            ctx.spans.append(span)
            ctx.tokens_in += llm["tokens_in"]
            ctx.tokens_out += llm["tokens_out"]
            if system_prompt and not ctx.system_prompt:
                ctx.system_prompt = system_prompt

    urllib.request.urlopen = _patched_urlopen


# ---------------------------------------------------------------------------
# Trace buffer + flush
# ---------------------------------------------------------------------------

_trace_buffer: list[dict] = []
_buffer_lock = threading.Lock()
_flush_timer: Optional[threading.Timer] = None
_platform_url: str = ""
_api_key: str = ""
_batch_size: int = 10
_flush_interval: float = 5.0


def _push_trace(trace_data: dict):
    with _buffer_lock:
        _trace_buffer.append(trace_data)
        if len(_trace_buffer) >= _batch_size:
            _flush_traces()
        else:
            _schedule_flush()


def _schedule_flush():
    global _flush_timer
    if _flush_timer is not None:
        return
    _flush_timer = threading.Timer(_flush_interval, _do_flush)
    _flush_timer.daemon = True
    _flush_timer.start()


def _do_flush():
    global _flush_timer
    _flush_timer = None
    _flush_traces()


def _flush_traces():
    """Ship buffered traces to the platform."""
    global _flush_timer
    with _buffer_lock:
        if not _trace_buffer:
            return
        batch = _trace_buffer[:]
        _trace_buffer.clear()

    if not _api_key:
        logger.warning("[theforge] No API key — traces dropped")
        return

    url = f"{_platform_url}/api/v1/traces/ingest"
    payload = json.dumps({"traces": batch}, default=str).encode("utf-8")

    logger.info(f"[theforge] Shipping {len(batch)} trace(s) to platform...")

    # Use urllib to avoid circular monkey-patch issues
    try:
        import urllib.request

        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "X-API-Key": _api_key,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = resp.read().decode("utf-8")
            logger.info(f"[theforge] Ingested {len(batch)} trace(s): {body[:200]}")
    except Exception as exc:
        logger.error(f"[theforge] Failed to ship traces: {exc}")
        # Put them back if buffer isn't too large
        with _buffer_lock:
            if len(_trace_buffer) < 500:
                _trace_buffer.extend(batch)


# ---------------------------------------------------------------------------
# Framework middleware
# ---------------------------------------------------------------------------


def _create_middleware(
    agent_name: str,
    chat_endpoint: str,
    capture_input: bool,
    capture_output: bool,
):
    """Create ASGI/WSGI middleware for automatic trace capture on chat endpoint."""

    # --- ASGI middleware (FastAPI, Starlette) ---
    class ASGIMiddleware:
        def __init__(self, app):
            self.app = app

        async def __call__(self, scope, receive, send):
            if scope["type"] != "http":
                return await self.app(scope, receive, send)

            path = scope.get("path", "")
            method = scope.get("method", "GET")

            if path != chat_endpoint or method != "POST":
                return await self.app(scope, receive, send)

            # Collect request body
            body_chunks = []

            async def receive_wrapper():
                msg = await receive()
                if msg["type"] == "http.request":
                    body_chunks.append(msg.get("body", b""))
                return msg

            # Collect response body
            response_chunks = []
            response_status = 200
            response_headers = {}
            response_messages = []

            async def send_wrapper(message):
                nonlocal response_status, response_headers
                response_messages.append(message)
                if message["type"] == "http.response.start":
                    response_status = message.get("status", 200)
                    response_headers = {
                        k.decode("utf-8") if isinstance(k, bytes) else k: v.decode(
                            "utf-8"
                        )
                        if isinstance(v, bytes)
                        else v
                        for k, v in message.get("headers", [])
                    }
                elif message["type"] == "http.response.body":
                    response_chunks.append(message.get("body", b""))

            # Create trace context
            trace_id = "tr-" + _gen_id()
            ctx = _TraceContext(trace_id)
            start = _now_ms()

            token = _trace_ctx.set(ctx)
            try:
                await self.app(scope, receive_wrapper, send_wrapper)
            finally:
                _trace_ctx.reset(token)
                end = _now_ms()

                input_body = b"".join(body_chunks).decode("utf-8", errors="replace")
                output_body = b"".join(response_chunks).decode(
                    "utf-8", errors="replace"
                )

                real_tokens_in = ctx.tokens_in or len(input_body) // 4
                real_tokens_out = ctx.tokens_out or len(output_body) // 4

                req_headers = dict(scope.get("headers", []))
                user_agent = ""
                host = ""
                content_type = ""
                session_id = ""
                for k, v in scope.get("headers", []):
                    key = k.decode("utf-8") if isinstance(k, bytes) else k
                    val = v.decode("utf-8") if isinstance(v, bytes) else v
                    if key == "user-agent":
                        user_agent = val
                    elif key == "host":
                        host = val
                    elif key == "content-type":
                        content_type = val
                    elif key == "x-session-id":
                        session_id = val

                status = "error" if response_status >= 400 else "success"
                observed_tool_calls = _collect_tool_calls_from_spans(ctx.spans)

                _push_trace(
                    {
                        "trace_id": trace_id,
                        "agent_name": agent_name,
                        "session_id": session_id,
                        "input": input_body if capture_input else "",
                        "output": output_body if capture_output else "",
                        "latency_ms": round(end - start),
                        "tokens_in": real_tokens_in,
                        "tokens_out": real_tokens_out,
                        "cost": 0,
                        "status": status,
                        "error": output_body[:500] if status == "error" else "",
                        "spans": ctx.spans,
                        "metadata": {
                            "http_method": method,
                            "http_route": path,
                            "http_status_code": response_status,
                            "content_type": content_type,
                            "user_agent": user_agent,
                            "host": host,
                            **(
                                {"system_prompt": ctx.system_prompt}
                                if ctx.system_prompt
                                else {}
                            ),
                        },
                        "tags": [],
                        "created_at": datetime.fromtimestamp(
                            start / 1000, tz=timezone.utc
                        )
                        .isoformat()
                        .replace("+00:00", "Z"),
                    }
                )

                for message in response_messages:
                    if message["type"] == "http.response.start":
                        headers = list(message.get("headers", []))
                        headers.append(
                            (
                                TRACE_ID_RESPONSE_HEADER.lower().encode("utf-8"),
                                trace_id.encode("utf-8"),
                            )
                        )
                        if observed_tool_calls:
                            headers.append(
                                (
                                    TOOL_CALLS_RESPONSE_HEADER.lower().encode("utf-8"),
                                    _encode_tool_calls_header(observed_tool_calls).encode(
                                        "utf-8"
                                    ),
                                )
                            )
                        message = {**message, "headers": headers}
                    _trace_link_debug_log(
                        "observe.attach_response_headers",
                        {
                            "trace_id": trace_id,
                            "observed_tool_calls": len(observed_tool_calls),
                            "tool_names": [
                                tc.get("tool") for tc in observed_tool_calls[:5]
                            ],
                        },
                    )
                    await send(message)

    # --- WSGI middleware (Flask, Django) ---
    class WSGIMiddleware:
        def __init__(self, app):
            self.app = app

        def __call__(self, environ, start_response):
            path = environ.get("PATH_INFO", "")
            method = environ.get("REQUEST_METHOD", "GET")

            if path != chat_endpoint or method != "POST":
                return self.app(environ, start_response)

            # Read request body
            try:
                content_length = int(environ.get("CONTENT_LENGTH", 0))
            except (ValueError, TypeError):
                content_length = 0
            input_body = (
                environ["wsgi.input"]
                .read(content_length)
                .decode("utf-8", errors="replace")
            )
            # Re-wrap so the app can still read it
            import io

            environ["wsgi.input"] = io.BytesIO(input_body.encode("utf-8"))

            trace_id = "tr-" + _gen_id()
            ctx = _TraceContext(trace_id)
            start = _now_ms()

            response_status = ["200 OK"]
            response_status_code = [200]
            response_chunks = []
            response_headers = [[]]
            response_exc_info = [None]
            result = None

            def custom_start_response(status, headers, exc_info=None):
                response_status[0] = status
                response_headers[0] = list(headers)
                response_exc_info[0] = exc_info
                try:
                    response_status_code[0] = int(status.split(" ", 1)[0])
                except Exception:
                    pass

                def write(data):
                    if isinstance(data, str):
                        data = data.encode("utf-8")
                    response_chunks.append(data)

                return write

            token = _trace_ctx.set(ctx)
            try:
                result = self.app(environ, custom_start_response)
                # Collect response
                for chunk in result:
                    response_chunks.append(chunk)
            finally:
                _trace_ctx.reset(token)
                if result is not None and hasattr(result, "close"):
                    result.close()
                end = _now_ms()
                output_body = b"".join(response_chunks).decode(
                    "utf-8", errors="replace"
                )

                real_tokens_in = ctx.tokens_in or len(input_body) // 4
                real_tokens_out = ctx.tokens_out or len(output_body) // 4

                status_code = response_status_code[0]
                status = "error" if status_code >= 400 else "success"
                observed_tool_calls = _collect_tool_calls_from_spans(ctx.spans)

                _push_trace(
                    {
                        "trace_id": trace_id,
                        "agent_name": agent_name,
                        "session_id": environ.get("HTTP_X_SESSION_ID", ""),
                        "input": input_body if capture_input else "",
                        "output": output_body if capture_output else "",
                        "latency_ms": round(end - start),
                        "tokens_in": real_tokens_in,
                        "tokens_out": real_tokens_out,
                        "cost": 0,
                        "status": status,
                        "error": output_body[:500] if status == "error" else "",
                        "spans": ctx.spans,
                        "metadata": {
                            "http_method": method,
                            "http_route": path,
                            "http_status_code": status_code,
                            "content_type": environ.get("CONTENT_TYPE", ""),
                            "user_agent": environ.get("HTTP_USER_AGENT", ""),
                            "host": environ.get("HTTP_HOST", ""),
                            **(
                                {"system_prompt": ctx.system_prompt}
                                if ctx.system_prompt
                                else {}
                            ),
                        },
                        "tags": [],
                        "created_at": datetime.fromtimestamp(
                            start / 1000, tz=timezone.utc
                        )
                        .isoformat()
                        .replace("+00:00", "Z"),
                    }
                )

            headers = list(response_headers[0])
            headers.append((TRACE_ID_RESPONSE_HEADER, trace_id))
            if observed_tool_calls:
                headers.append(
                    (
                        TOOL_CALLS_RESPONSE_HEADER,
                        _encode_tool_calls_header(observed_tool_calls),
                    )
                )
            _trace_link_debug_log(
                "observe.attach_response_headers",
                {
                    "trace_id": trace_id,
                    "observed_tool_calls": len(observed_tool_calls),
                    "tool_names": [tc.get("tool") for tc in observed_tool_calls[:5]],
                },
            )
            start_response(response_status[0], headers, response_exc_info[0])
            for chunk in response_chunks:
                yield chunk

    return ASGIMiddleware, WSGIMiddleware


# ---------------------------------------------------------------------------
# observe() — main entry point
# ---------------------------------------------------------------------------


def observe(
    *,
    name: str,
    platform_url: str,
    api_key: str = "",
    chat_endpoint: str = "/chat",
    capture_input: bool = True,
    capture_output: bool = True,
    batch_size: int = 10,
    flush_interval_ms: int = 5000,
    app: Any = None,
) -> dict:
    """Start observability for an AI agent.

    Args:
        name: Agent name shown in the platform.
        platform_url: URL of the TheForge platform.
        api_key: API key for authentication.
        chat_endpoint: Endpoint to instrument (default: "/chat").
        capture_input: Whether to capture request bodies (default: True).
        capture_output: Whether to capture response bodies (default: True).
        batch_size: Traces per flush batch (default: 10).
        flush_interval_ms: Flush interval in milliseconds (default: 5000).
        app: Flask/FastAPI/Starlette/Django app instance.

    Returns:
        Dict with {trace, SpanType, start_span, with_span, get_active_span, flush}.
    """
    global _platform_url, _api_key, _batch_size, _flush_interval

    _platform_url = platform_url.rstrip("/")
    _api_key = api_key
    _batch_size = batch_size
    _flush_interval = flush_interval_ms / 1000.0

    # Set shared state so module-level trace() works
    _state.agent_name = name
    _state.push_trace = _push_trace

    # Monkey-patch HTTP clients
    _patch_httpx()
    _patch_requests()

    print(f"\n=== The Forge — Observe Mode ===")
    print(f"Agent:     {name}")
    print(f"Endpoint:  {chat_endpoint}")
    print(f"Platform:  {_platform_url}")
    print(f"Traces will be shipped automatically.")
    print(f"================================\n")

    ASGIMiddleware, WSGIMiddleware = _create_middleware(
        agent_name=name,
        chat_endpoint=chat_endpoint,
        capture_input=capture_input,
        capture_output=capture_output,
    )

    # Auto-attach to framework
    if app is not None:
        _attach_to_app(app, ASGIMiddleware, WSGIMiddleware)

    # Flush on exit
    atexit.register(_flush_traces)

    return {
        "trace": trace,
        "SpanType": SpanType,
        "start_span": start_span,
        "with_span": with_span,
        "get_active_span": get_active_span,
        "flush": _flush_traces,
        "asgi_middleware": ASGIMiddleware,
        "wsgi_middleware": WSGIMiddleware,
    }


def _attach_to_app(app: Any, ASGIMiddleware, WSGIMiddleware):
    """Detect framework and attach middleware."""

    # FastAPI / Starlette — has add_middleware
    if hasattr(app, "add_middleware"):
        app.add_middleware(ASGIMiddleware)
        logger.info("[theforge] Attached ASGI middleware (FastAPI/Starlette)")
        return

    # Flask — has wsgi_app
    if hasattr(app, "wsgi_app"):
        app.wsgi_app = WSGIMiddleware(app.wsgi_app)
        logger.info("[theforge] Attached WSGI middleware (Flask)")
        return

    # Django — has get_response (middleware instance)
    if (
        callable(app)
        and hasattr(app, "__module__")
        and "django" in getattr(app, "__module__", "")
    ):
        logger.warning(
            "[theforge] For Django, add WSGIMiddleware to MIDDLEWARE in settings.py"
        )
        return

    # Generic ASGI app (Starlette/Litestar without add_middleware)
    if asyncio.iscoroutinefunction(getattr(app, "__call__", None)):
        logger.info("[theforge] Wrapping generic ASGI app")
        original_call = app.__call__
        middleware = ASGIMiddleware(app)
        app.__call__ = middleware.__call__
        return

    logger.warning(
        "[theforge] Could not auto-detect framework. Use asgi_middleware or wsgi_middleware manually."
    )


# ---------------------------------------------------------------------------
# get_prompt() — Fetch active prompt from platform, substitute {{variables}}
# ---------------------------------------------------------------------------


async def get_prompt(slug: str, variables: Optional[dict[str, str]] = None) -> str:
    """Fetch the active prompt version from the platform by slug.

    Must call observe() first so _platform_url and _api_key are set.

    Usage::

        from theforge import get_prompt
        prompt = await get_prompt("my-agent", variables={"user_name": "Alice"})
    """
    if not _platform_url or not _api_key:
        raise RuntimeError(
            "get_prompt: call observe() first to set platform_url and api_key"
        )
    url = f"{_platform_url}/api/v1/prompts/resolve?slug={slug}"
    req = urllib.request.Request(url, headers={"X-API-Key": _api_key})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise RuntimeError(f"get_prompt failed: {exc}") from exc
    content: str = data.get("content", "")
    if variables:
        for k, v in variables.items():
            content = content.replace(f"{{{{{k}}}}}", str(v))
    return content


def get_prompt_sync(slug: str, variables: Optional[dict[str, str]] = None) -> str:
    """Synchronous version of get_prompt for non-async contexts."""
    if not _platform_url or not _api_key:
        raise RuntimeError(
            "get_prompt_sync: call observe() first to set platform_url and api_key"
        )
    url = f"{_platform_url}/api/v1/prompts/resolve?slug={slug}"
    req = urllib.request.Request(url, headers={"X-API-Key": _api_key})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        raise RuntimeError(f"get_prompt_sync failed: {exc}") from exc
    content: str = data.get("content", "")
    if variables:
        for k, v in variables.items():
            content = content.replace(f"{{{{{k}}}}}", str(v))
    return content


# ---------------------------------------------------------------------------
# configure() — Bridge / Test Runner mode
# ---------------------------------------------------------------------------


def configure(
    *,
    name: str,
    url: str,
    chat: dict,
    description: str = "",
    model: Optional[str] = None,
    system_prompt: Optional[str] = None,
    tools: Optional[list[dict]] = None,
    auth: Optional[dict] = None,
    bridge_port: int = 4000,
    input_type: str = "text",
    output_format: str = "text",
    agent_type: str = "generic",
) -> None:
    """Start a bridge server between the Go test runner and the user's agent.

    Translates standardized test runner requests into the agent's format and
    normalizes responses back. Tool_calls are captured by intercepting LLM API
    calls during the request - works with any framework.

    Args:
        name: Agent name.
        url: Agent base URL (e.g. "http://localhost:3000").
        chat: Chat endpoint config dict with keys:
            - endpoint: str (required, e.g. "/chat")
            - method: str (default "POST")
            - message_field: str (default "message")
            - context_field: str | None (default None)
            - response_text_field: str (default "text")
        description: Agent description.
        model: Model name/identifier.
        system_prompt: System prompt used by the agent.
        tools: List of tool dicts with {name, description, parameters}.
        auth: Auth config dict with {type, token, header}. Types: "bearer", "api_key", "basic", "none".
        bridge_port: Port for the bridge server (default 4000).
    """
    import http.server
    import base64

    _patch_httpx()
    _patch_requests()
    _patch_urllib()

    chat_endpoint = chat.get("endpoint", "/chat")
    chat_method = chat.get("method", "POST").upper()
    message_field = chat.get("message_field", chat.get("messageField", "message"))
    context_field = chat.get("context_field", chat.get("contextField", None))
    response_text_field = chat.get(
        "response_text_field", chat.get("responseTextField", "text")
    )
    tool_calls_field = chat.get(
        "tool_calls_field", chat.get("toolCallsField", "tool_calls")
    )
    tool_name_field = chat.get("tool_name_field", chat.get("toolNameField", "tool"))
    tool_params_field = chat.get(
        "tool_params_field", chat.get("toolParamsField", "parameters")
    )

    normalized_tools = [
        {
            "name": t["name"],
            "description": t.get("description", ""),
            "parameters": t.get("parameters", {}),
        }
        for t in (tools or [])
    ]

    auth_config = auth or {"type": "none"}

    manifest = {
        "sdk_version": "1.0.0",
        "agent_name": name,
        "description": description,
        "agent_url": url,
        "framework": "bridge",
        "model": model,
        "system_prompt": system_prompt,
        "tools": normalized_tools,
        "chat_endpoint": chat_endpoint,
        "input_type": input_type,
        "output_format": output_format,
        "agent_type": agent_type,
        "request_format": {
            "message_field": message_field,
            "context_field": context_field,
        },
        "response_format": {
            "text_field": response_text_field,
            "tool_calls_field": tool_calls_field,
            "tool_name_field": tool_name_field,
            "tool_params_field": tool_params_field,
        },
    }

    def get_auth_headers() -> dict:
        headers = {}
        atype = auth_config.get("type", "none")
        token = auth_config.get("token", "")
        header = auth_config.get("header", "")
        if atype == "bearer":
            headers[header or "Authorization"] = f"Bearer {token}"
        elif atype == "api_key":
            headers[header or "X-API-Key"] = token
        elif atype == "basic":
            headers["Authorization"] = (
                f"Basic {base64.b64encode(token.encode()).decode()}"
            )
        return headers

    def proxy_chat(standard_req: dict) -> dict:
        """Translate standardized request → agent format → standardized response."""
        import urllib.request

        agent_body: dict = {}
        agent_body[message_field] = standard_req.get("message", "")
        if context_field and standard_req.get("context"):
            agent_body[context_field] = standard_req["context"]

        agent_url = url.rstrip("/") + chat_endpoint
        req_headers = {"Content-Type": "application/json", **get_auth_headers()}

        req = urllib.request.Request(
            agent_url,
            data=json.dumps(agent_body).encode("utf-8"),
            headers=req_headers,
            method=chat_method,
        )

        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                trace_id = resp.headers.get(TRACE_ID_RESPONSE_HEADER, "")
                observed_tool_calls = _decode_tool_calls_header(
                    resp.headers.get(TOOL_CALLS_RESPONSE_HEADER, "")
                )
                data = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            raise RuntimeError(f"Agent returned error: {exc}")

        text = data.get(response_text_field, "")
        raw_tool_calls = data.get(tool_calls_field, [])
        if isinstance(raw_tool_calls, list):
            response_tool_calls = [
                _normalize_observed_tool_call(
                    tc.get(tool_name_field) or tc.get("name") or tc.get("tool"),
                    tc.get(tool_params_field) or tc.get("parameters") or tc.get("args"),
                )
                for tc in raw_tool_calls
                if isinstance(tc, dict)
            ]
        else:
            response_tool_calls = []

        tool_calls = response_tool_calls or observed_tool_calls
        _trace_link_debug_log(
            "configure.proxy_chat",
            {
                "trace_id": trace_id or None,
                "response_tool_calls": len(response_tool_calls),
                "observed_tool_calls": len(observed_tool_calls),
                "selected_source": (
                    "response_body" if len(response_tool_calls) > 0 else "observe_header"
                ),
                "selected_tool_calls": len(tool_calls),
            },
        )
        result = {"text": text, "tool_calls": tool_calls}
        if trace_id:
            result["trace_id"] = trace_id
        return result

    # --- Bridge HTTP server ---
    class BridgeHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            # Quieter logging
            pass

        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def do_OPTIONS(self):
            self.send_response(200)
            self._cors()
            self.end_headers()

        def _json_response(self, code: int, data: Any):
            body = json.dumps(data).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self._cors()
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/__tester__/manifest":
                self._json_response(200, manifest)
            elif self.path == "/health":
                self._json_response(
                    200,
                    {
                        "status": "healthy",
                        "agent": name,
                        "model": model or "unknown",
                        "bridge": True,
                    },
                )
            elif self.path == "/tools":
                self._json_response(200, normalized_tools)
            else:
                self._json_response(404, {"error": "Not found"})

        def do_POST(self):
            if self.path == "/chat":
                content_length = int(self.headers.get("Content-Length", 0))
                body = self.rfile.read(content_length).decode("utf-8")
                try:
                    parsed = json.loads(body)
                    result = proxy_chat(parsed)
                    self._json_response(200, result)
                except Exception as exc:
                    self._json_response(
                        500, {"text": f"Bridge error: {exc}", "tool_calls": []}
                    )
            else:
                self._json_response(404, {"error": "Not found"})

    server = http.server.HTTPServer(("0.0.0.0", bridge_port), BridgeHandler)

    print(f"\n=== The Forge — Bridge Mode ===")
    print(f"Agent:    {name}")
    print(f"Target:   {url}{chat_endpoint}")
    print(f"Bridge:   http://localhost:{bridge_port}")
    print(f"Manifest: http://localhost:{bridge_port}/__tester__/manifest")
    print(f"")
    print(f"Point The Forge at: http://localhost:{bridge_port}")
    print(f"=============================\n")

    server.serve_forever()
