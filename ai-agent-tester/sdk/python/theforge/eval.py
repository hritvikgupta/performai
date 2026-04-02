"""Eval datasets and scoring utilities for TheForge Python SDK.

This module adds a flexible eval format inspired by MLflow datasets:
    {"inputs": {...}, "expectations": {...}}

It also supports legacy test case shape:
    {"input": "...", "expected_output": "..."}
"""

from __future__ import annotations

import json
import math
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Optional


JSONDict = dict[str, Any]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _to_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (dict, list, tuple)):
        try:
            return json.dumps(value, sort_keys=True, ensure_ascii=True)
        except Exception:
            return str(value)
    return str(value)


def _tokenize(value: Any) -> list[str]:
    text = _to_text(value).lower()
    return re.findall(r"[a-z0-9_]+", text)


def _normalize_test_case(test_case: JSONDict) -> JSONDict:
    """Normalize a test case to {"inputs": ..., "expectations": ...}."""
    if "inputs" in test_case or "expectations" in test_case:
        inputs = test_case.get("inputs", {})
        expectations = test_case.get("expectations", {})
        if not isinstance(inputs, dict):
            raise ValueError("test_case.inputs must be a dict")
        if not isinstance(expectations, dict):
            raise ValueError("test_case.expectations must be a dict")
        return {
            "inputs": inputs,
            "expectations": expectations,
            "name": test_case.get("name", ""),
            "tags": test_case.get("tags", {}),
        }

    # Legacy fallback
    if "input" in test_case or "expected_output" in test_case:
        legacy_input = test_case.get("input", "")
        legacy_expected = test_case.get("expected_output", "")
        normalized_inputs: JSONDict
        if isinstance(legacy_input, dict):
            normalized_inputs = legacy_input
        else:
            normalized_inputs = {"input": legacy_input}
        normalized_expectations: JSONDict
        if isinstance(legacy_expected, dict):
            normalized_expectations = legacy_expected
        else:
            normalized_expectations = {"expected_output": legacy_expected}
        return {
            "inputs": normalized_inputs,
            "expectations": normalized_expectations,
            "name": test_case.get("name", ""),
            "tags": test_case.get("tags", {}),
        }

    raise ValueError("test case must contain either inputs/expectations or input/expected_output")


def normalize_dataset(test_cases: list[JSONDict]) -> list[JSONDict]:
    return [_normalize_test_case(tc) for tc in test_cases]


def _expectation_target(expectations: JSONDict) -> Any:
    for key in ("output", "expected_output", "answer", "expected"):
        if key in expectations:
            return expectations[key]
    # If no explicit key, use the full structure as expectation.
    return expectations


def _dict_paths(value: Any, prefix: str = "") -> set[str]:
    paths: set[str] = set()
    if isinstance(value, dict):
        for key, child in value.items():
            child_prefix = f"{prefix}.{key}" if prefix else str(key)
            paths.add(child_prefix)
            paths |= _dict_paths(child, child_prefix)
    elif isinstance(value, list):
        for idx, child in enumerate(value):
            child_prefix = f"{prefix}[{idx}]"
            paths.add(child_prefix)
            paths |= _dict_paths(child, child_prefix)
    return paths


def score_exact_match(output: Any, expectations: JSONDict, threshold: float = 1.0) -> JSONDict:
    target = _expectation_target(expectations)
    out = _to_text(output).strip()
    exp = _to_text(target).strip()
    score = 1.0 if out == exp else 0.0
    return {"pass": score >= threshold, "score": score, "reason": "exact string/object match"}


def score_contains(output: Any, expectations: JSONDict, threshold: float = 1.0) -> JSONDict:
    target = _expectation_target(expectations)
    out = _to_text(output).lower()
    exp = _to_text(target).lower()
    score = 1.0 if exp and exp in out else 0.0
    return {"pass": score >= threshold, "score": score, "reason": "expected content appears in output"}


def score_precision_recall_f1(output: Any, expectations: JSONDict, threshold: float = 0.6) -> JSONDict:
    target = _expectation_target(expectations)
    pred_tokens = _tokenize(output)
    exp_tokens = _tokenize(target)

    if not pred_tokens and not exp_tokens:
        return {"pass": True, "score": 1.0, "reason": "both output and expectation are empty", "precision": 1.0, "recall": 1.0, "f1": 1.0}
    if not pred_tokens or not exp_tokens:
        return {"pass": False, "score": 0.0, "reason": "one side is empty", "precision": 0.0, "recall": 0.0, "f1": 0.0}

    pred_set = set(pred_tokens)
    exp_set = set(exp_tokens)
    overlap = len(pred_set & exp_set)
    precision = overlap / max(len(pred_set), 1)
    recall = overlap / max(len(exp_set), 1)
    f1 = 0.0 if (precision + recall) == 0 else (2 * precision * recall) / (precision + recall)
    return {
        "pass": f1 >= threshold,
        "score": f1,
        "reason": "token-level Precision/Recall/F1",
        "precision": precision,
        "recall": recall,
        "f1": f1,
    }


def score_json_structural_match(output: Any, expectations: JSONDict, threshold: float = 0.7) -> JSONDict:
    target = _expectation_target(expectations)
    if not isinstance(output, (dict, list)) or not isinstance(target, (dict, list)):
        return {"pass": False, "score": 0.0, "reason": "structural scorer requires dict/list output and expectation"}

    out_paths = _dict_paths(output)
    exp_paths = _dict_paths(target)
    if not out_paths and not exp_paths:
        return {"pass": True, "score": 1.0, "reason": "both structures are empty"}
    if not out_paths or not exp_paths:
        return {"pass": False, "score": 0.0, "reason": "one structure is empty"}

    overlap = len(out_paths & exp_paths)
    score = overlap / len(exp_paths)
    return {"pass": score >= threshold, "score": score, "reason": "path/key structural overlap"}


def _cosine_dense(a: list[float], b: list[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _bow_vector(text: str, vocab: list[str]) -> list[float]:
    tokens = _tokenize(text)
    counts: dict[str, int] = {}
    for tok in tokens:
        counts[tok] = counts.get(tok, 0) + 1
    return [float(counts.get(tok, 0)) for tok in vocab]


def score_cosine_similarity(output: Any, expectations: JSONDict, threshold: float = 0.75) -> JSONDict:
    target = _expectation_target(expectations)

    # Dense numeric vectors
    if isinstance(output, list) and isinstance(target, list) and output and target:
        if all(isinstance(x, (int, float)) for x in output) and all(isinstance(x, (int, float)) for x in target):
            out_vec = [float(x) for x in output]
            tgt_vec = [float(x) for x in target]
            # Truncate to shared length for robustness
            n = min(len(out_vec), len(tgt_vec))
            score = _cosine_dense(out_vec[:n], tgt_vec[:n])
            return {"pass": score >= threshold, "score": score, "reason": "cosine similarity over numeric vectors"}

    # Text fallback: bag-of-words cosine
    out_text = _to_text(output)
    tgt_text = _to_text(target)
    vocab = sorted(set(_tokenize(out_text)) | set(_tokenize(tgt_text)))
    if not vocab:
        return {"pass": True, "score": 1.0, "reason": "both texts are empty"}
    out_vec = _bow_vector(out_text, vocab)
    tgt_vec = _bow_vector(tgt_text, vocab)
    score = _cosine_dense(out_vec, tgt_vec)
    return {"pass": score >= threshold, "score": score, "reason": "cosine similarity over bag-of-words vectors"}


DEFAULT_SCORERS: dict[str, Callable[[Any, JSONDict, float], JSONDict]] = {
    "exact_match": score_exact_match,
    "contains": score_contains,
    "precision_recall_f1": score_precision_recall_f1,
    "json_structural_match": score_json_structural_match,
    "cosine_similarity": score_cosine_similarity,
}


@dataclass
class EvalDataset:
    name: str
    test_cases: list[JSONDict]
    description: str = ""

    def normalized(self) -> "EvalDataset":
        return EvalDataset(
            name=self.name,
            description=self.description,
            test_cases=normalize_dataset(self.test_cases),
        )


def call_agent_http(
    agent_url: str,
    inputs: JSONDict,
    *,
    endpoint: str = "/chat",
    method: str = "POST",
    message_field: str = "message",
    timeout: int = 30,
    headers: Optional[dict[str, str]] = None,
    response_text_field: str = "text",
) -> Any:
    """Call a generic HTTP agent and return parsed output.

    If JSON response contains response_text_field, that value is returned.
    Otherwise the parsed JSON body is returned. If body is not JSON, raw text is returned.
    """
    url = f"{agent_url.rstrip('/')}{endpoint}"
    payload = dict(inputs)

    # If the caller provided the legacy "input" key, map it to message_field for chat APIs.
    if "input" in payload and message_field not in payload:
        payload[message_field] = payload["input"]

    body = json.dumps(payload, ensure_ascii=True).encode("utf-8")
    req_headers = {"Content-Type": "application/json"}
    if headers:
        req_headers.update(headers)

    req = urllib.request.Request(url, data=body, headers=req_headers, method=method.upper())
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and response_text_field in parsed:
            return parsed[response_text_field]
        return parsed
    except Exception:
        return raw


def run_eval_dataset(
    dataset: EvalDataset,
    *,
    agent_fn: Callable[[JSONDict], Any],
    scorers: Optional[list[str]] = None,
    thresholds: Optional[dict[str, float]] = None,
    custom_scorers: Optional[dict[str, Callable[[Any, JSONDict, float], JSONDict]]] = None,
    fail_fast: bool = False,
) -> JSONDict:
    """Run eval locally using Python scorers.

    agent_fn receives the normalized test case inputs dict and returns output.
    """
    normalized = dataset.normalized()
    scorer_names = scorers or ["precision_recall_f1", "cosine_similarity", "json_structural_match"]
    threshold_map = thresholds or {}
    scorer_registry = dict(DEFAULT_SCORERS)
    if custom_scorers:
        scorer_registry.update(custom_scorers)

    results: list[JSONDict] = []
    summary_acc: dict[str, dict[str, float]] = {}
    started = time.time()

    for idx, tc in enumerate(normalized.test_cases):
        case_start = time.time()
        state = "ok"
        error = ""
        output: Any = None
        try:
            output = agent_fn(tc["inputs"])
        except Exception as exc:
            state = "error"
            error = str(exc)

        assessments: JSONDict = {}
        for scorer_name in scorer_names:
            scorer = scorer_registry.get(scorer_name)
            if scorer is None:
                assessments[scorer_name] = {"pass": False, "score": 0.0, "reason": f"unknown scorer: {scorer_name}"}
                continue
            if state == "error":
                assessments[scorer_name] = {"pass": False, "score": 0.0, "reason": "agent call failed"}
                continue
            threshold = threshold_map.get(scorer_name, 0.5)
            try:
                assessments[scorer_name] = scorer(output, tc["expectations"], threshold)
            except Exception as exc:
                assessments[scorer_name] = {"pass": False, "score": 0.0, "reason": f"scorer error: {exc}"}

            acc = summary_acc.setdefault(scorer_name, {"sum": 0.0, "pass_count": 0.0, "count": 0.0})
            acc["sum"] += float(assessments[scorer_name].get("score", 0.0))
            acc["pass_count"] += 1.0 if bool(assessments[scorer_name].get("pass", False)) else 0.0
            acc["count"] += 1.0

        result = {
            "index": idx,
            "name": tc.get("name", f"Test Case {idx + 1}"),
            "inputs": tc["inputs"],
            "expectations": tc["expectations"],
            "output": output,
            "state": state,
            "error": error,
            "latency_ms": int((time.time() - case_start) * 1000),
            "assessments": assessments,
        }
        results.append(result)
        if fail_fast and state == "error":
            break

    summary: JSONDict = {}
    for scorer_name, acc in summary_acc.items():
        count = max(acc["count"], 1.0)
        summary[scorer_name] = {
            "avg_score": acc["sum"] / count,
            "pass_rate": acc["pass_count"] / count,
            "pass_count": int(acc["pass_count"]),
            "total": int(acc["count"]),
        }

    return {
        "type": "local_eval_run",
        "dataset_name": normalized.name,
        "description": normalized.description,
        "started_at": _utc_now(),
        "duration_ms": int((time.time() - started) * 1000),
        "scorers": scorer_names,
        "results": results,
        "summary": summary,
    }


class EvalAPIClient:
    """Platform eval dataset client.

    Supports normalized inputs/expectations in SDK while mapping to current platform
    eval dataset wire format for backward compatibility.
    """

    def __init__(self, platform_url: str, api_key: str):
        self.platform_url = platform_url.rstrip("/")
        self.api_key = api_key

    def _request(self, method: str, path: str, payload: Optional[JSONDict] = None) -> Any:
        url = f"{self.platform_url}{path}"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }
        data = json.dumps(payload, ensure_ascii=True).encode("utf-8") if payload is not None else None
        req = urllib.request.Request(url, data=data, headers=headers, method=method.upper())
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = resp.read().decode("utf-8")
            return json.loads(body) if body else None
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"API {method} {path} failed: {exc.code} {detail}") from exc

    def _to_platform_case(self, test_case: JSONDict) -> JSONDict:
        normalized = _normalize_test_case(test_case)
        inputs = normalized["inputs"]
        expectations = normalized["expectations"]

        # Preserve rich schema in context for round-trip compatibility.
        context_blob = json.dumps({"inputs": inputs, "expectations": expectations}, ensure_ascii=True)

        # Backward-compatible flat fields used by current backend runtime.
        # Prefer "message" for multimodal content (array of content parts).
        input_value = inputs.get("message", inputs.get("input", inputs.get("question", inputs)))
        expected_output = expectations.get("expected_output", expectations.get("output", expectations.get("answer", _to_text(expectations))))
        # Preserve non-string inputs (e.g. multimodal arrays) — only stringify plain dicts
        input_for_api: Any = input_value
        if not isinstance(input_value, (str, list)):
            input_for_api = _to_text(input_value)
        return {
            "input": input_for_api,
            "expected_output": _to_text(expected_output),
            "context": context_blob,
        }

    def _from_platform_case(self, test_case: JSONDict) -> JSONDict:
        raw_context = test_case.get("context", "")
        if isinstance(raw_context, str) and raw_context:
            try:
                parsed = json.loads(raw_context)
                if isinstance(parsed, dict) and "inputs" in parsed and "expectations" in parsed:
                    return _normalize_test_case(parsed)
            except Exception:
                pass
        return _normalize_test_case(test_case)

    def list_eval_datasets(self) -> list[JSONDict]:
        data = self._request("GET", "/api/v1/eval/datasets")
        return data if isinstance(data, list) else []

    def get_eval_dataset(self, dataset_id: str) -> JSONDict:
        data = self._request("GET", f"/api/v1/eval/datasets/{dataset_id}")
        if isinstance(data, dict):
            data["test_cases"] = [self._from_platform_case(tc) for tc in data.get("test_cases", [])]
        return data

    def create_eval_dataset(self, name: str, test_cases: list[JSONDict], description: str = "") -> JSONDict:
        payload = {
            "name": name,
            "description": description,
            "test_cases": [self._to_platform_case(tc) for tc in test_cases],
        }
        data = self._request("POST", "/api/v1/eval/datasets", payload)
        if isinstance(data, dict):
            data["test_cases"] = [self._from_platform_case(tc) for tc in data.get("test_cases", [])]
        return data

    def delete_eval_dataset(self, dataset_id: str) -> None:
        self._request("DELETE", f"/api/v1/eval/datasets/{dataset_id}")

    def run_eval_dataset(
        self,
        dataset_id: str,
        agent_url: str,
        agent_name: str = "",
        scorers: Optional[list[str]] = None,
        opts: Optional[dict[str, Any]] = None,
    ) -> Any:
        opts = opts or {}
        payload = {
            "agent_url": agent_url,
            "agent_name": agent_name,
            "scorers": scorers or ["exact_match", "contains"],
            "endpoint": opts.get("endpoint", "/chat"),
            "delivery_mode": opts.get("deliveryMode", "json"),
            "sync_directory": opts.get("syncDirectory", ""),
            "message_field": opts.get("messageField", "message"),
            "response_text_field": opts.get("responseTextField", "text"),
        }
        # Current backend streams SSE for run endpoint; keep this helper simple for
        # non-stream usage by returning raw response body if JSON parsing fails.
        url = f"{self.platform_url}/api/v1/eval/datasets/{dataset_id}/run"
        headers = {"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"}
        req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                body = resp.read().decode("utf-8", errors="replace")
            try:
                return json.loads(body)
            except Exception:
                return body
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"API POST /eval/datasets/{dataset_id}/run failed: {exc.code} {detail}") from exc


def file_to_base64(filepath: str, mime_type: str = "application/octet-stream") -> str:
    import base64
    import os
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"File not found: {filepath}")
    with open(filepath, "rb") as f:
        encoded = base64.b64encode(f.read()).decode("utf-8")
    return f"data:{mime_type};base64,{encoded}"


def evaluate(config: JSONDict) -> Any:
    import os

    experiment = config.get("experiment", "Experiment")
    agent = config.get("agent", {})
    evaluation = config.get("evaluation", {})
    data = config.get("data", [])

    platform_url = os.environ.get("THEFORGE_URL", "http://localhost:8080")
    api_key = os.environ.get("THEFORGE_API_KEY", "af_dev")
    client = EvalAPIClient(platform_url, api_key)

    def scan_files(obj: Any) -> Any:
        if isinstance(obj, str):
            if obj.startswith("@file:"):
                file_path = obj[6:]
                ext = file_path.split(".")[-1].lower() if "." in file_path else ""
                mime_type = "application/octet-stream"
                if ext == "pdf":
                    mime_type = "application/pdf"
                elif ext == "png":
                    mime_type = "image/png"
                elif ext in ("jpeg", "jpg"):
                    mime_type = "image/jpeg"
                elif ext == "csv":
                    mime_type = "text/csv"
                return file_to_base64(file_path, mime_type)
            return obj
        if isinstance(obj, list):
            return [scan_files(item) for item in obj]
        if isinstance(obj, dict):
            return {k: scan_files(v) for k, v in obj.items()}
        return obj

    print(f"\n[eval] Processing {len(data)} test cases (auto-detecting files)...")
    processed_data = scan_files(data)

    print(f'[eval] Storing dataset in tracker: "{experiment}"...')
    ds = client.create_eval_dataset(experiment, processed_data)

    scorers = evaluation.get("scorers", ["exact_match", "contains"])
    endpoint = agent.get("endpoint", "/chat")
    agent_url = agent.get("url", "")
    agent_name = agent.get("name", "Agent")
    
    print(f"[eval] Executing evaluation against {agent_name} at {agent_url}{endpoint}...")

    return client.run_eval_dataset(ds["id"], agent_url, agent_name, scorers, {
        "endpoint": endpoint,
        "deliveryMode": evaluation.get("deliveryMode", "json"),
        "syncDirectory": evaluation.get("syncDirectory", ""),
        "messageField": evaluation.get("messageField", "message"),
        "responseTextField": evaluation.get("responseTextField", "text"),
    })

