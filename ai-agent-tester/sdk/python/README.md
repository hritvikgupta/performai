# theforge

**The Forge Python SDK** — Complete observability for AI agents

[![PyPI version](https://img.shields.io/pypi/v/theforge.svg)](https://pypi.org/project/theforge/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python 3.9+](https://img.shields.io/badge/Python-3.9+-blue.svg)](https://www.python.org/)

## Overview

The Forge Python SDK provides comprehensive observability for AI agent applications with native Python syntax and full async support.

**Features:**
- 🔍 **Tracing** — Automatic and manual LLM call tracking
- 🛡️ **Guard** — Human-in-the-loop safety approvals  
- 📊 **Evaluation** — Automated testing and scoring
- 🔌 **Framework Integration** — FastAPI, Flask, Django, Starlette support

## Installation

```bash
pip install theforge
```

**Optional dependencies:**

```bash
# With HTTP support
pip install theforge[httpx]

# With FastAPI integration
pip install theforge[fastapi]

# With Flask integration
pip install theforge[flask]
```

## Quick Start

### 1. Configure Observability (FastAPI)

```python
from fastapi import FastAPI
from theforge import observe

app = FastAPI()

observe(
    name="Customer Support Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx",
    chat_endpoint="/chat"
)

@app.post("/chat")
async def chat(message: str):
    response = await handle_user_message(message)
    return {"text": response}
```

### 2. Add Safety Guards

```python
from theforge import guard

# Wrap critical functions with human-in-the-loop approval
@guard(check="hallucination", threshold=0.5, action="approve")
async def generate_response(query: str, context: str) -> str:
    return await llm.generate(query, context)

# Use the guarded function
response = await generate_response(
    "What is the refund policy?",
    "Refunds are processed within 5-7 business days..."
)
```

### 3. Run Evaluations

```python
from theforge import run_eval_dataset, call_agent_http

report = run_eval_dataset(
    dataset={
        "name": "Support Quality",
        "test_cases": [
            {
                "name": "refund-request",
                "inputs": {"message": "I want a refund"},
                "expectations": {"output_contains": "refund policy"}
            }
        ]
    },
    agent_fn=lambda inputs: call_agent_http("http://localhost:3000", inputs),
    scorers=["precision_recall_f1", "cosine_similarity"],
    verbose=True
)

print(f"Overall Score: {report.overall_score}")
print(f"Passed: {report.passed}/{report.total}")
```

## Features

### 🔍 Tracing

Automatic LLM call capture with manual tracing options:

```python
from theforge import trace, start_span, SpanType

# Decorator approach
@trace(span_type=SpanType.TOOL, name="web_search")
async def search_tool(query: str):
    results = await web_search(query)
    return results

# Context manager approach
async def process_request():
    with start_span("process_request", SpanType.CHAIN) as span:
        span.set_attribute("input_size", 100)
        result = await some_work()
        span.end(output=result)
        return result

# Error handling
async def safe_process():
    with start_span("process", SpanType.CHAIN) as span:
        try:
            result = await risky_operation()
            span.end(output=result)
            return result
        except Exception as e:
            span.end(error=str(e), error_type=type(e).__name__)
            raise
```

### 🛡️ Guard System

Human-in-the-loop safety checks:

```python
from theforge import guard, GuardBlockedError, GuardRejectedError

# Block toxic content
@guard(check="toxicity", threshold=0.7, action="block")
async def generate_response(input: str) -> str:
    return await llm.generate(input)

# Require approval for medical advice
@guard(
    check="hallucination",
    threshold=0.5,
    action="approve",
    timeout=300  # 5 minutes
)
async def medical_advice(symptoms: str) -> str:
    return await medical_llm(symptoms)

# Handle exceptions
try:
    await medical_advice("headache")
except GuardBlockedError as e:
    print(f"Blocked: {e.check_type} score {e.score:.2f}")
    print(f"Reasoning: {e.reasoning}")
except GuardRejectedError as e:
    print(f"Rejected: {e.feedback}")
except GuardTimeoutError as e:
    print(f"Timeout after {e.timeout_sec}s")
```

### 📊 Evaluation

Built-in scorers and custom evaluation:

```python
from theforge import run_eval_dataset

# Custom scorer
def custom_scorer(output, expected):
    score = calculate_score(output, expected)
    return {
        "score": score,
        "reason": "Good response" if score > 0.7 else "Needs improvement"
    }

report = run_eval_dataset(
    dataset,
    agent_fn=my_agent_function,
    scorers=[custom_scorer, "cosine_similarity"],
    thresholds={"custom_scorer": 0.7},
    verbose=True
)
```

## API Reference

### Core Functions

```python
# Tracing
trace(fn, span_type, name)      # Decorator for function tracing
start_span(name, span_type)     # Context manager for spans
with_span(name, span_type, fn)  # Run function inside span
get_active_span()               # Get current active span

# Configuration
configure(**options)            # Configure bridge mode
observe(**options)              # Production middleware

# Evaluation
run_eval_dataset(dataset, config)  # Run evaluation
call_agent_http(url, inputs)       # HTTP client for agents
normalize_dataset(data)            # Normalize dataset format
```

### Span Types

```python
from theforge import SpanType

SpanType.LLM        # LLM API calls
SpanType.TOOL       # Tool/function calls
SpanType.RETRIEVER  # RAG retrieval
SpanType.CHAIN      # Multi-step workflows
SpanType.AGENT      # Agent execution
SpanType.EMBEDDING  # Embedding generation
SpanType.CUSTOM     # Custom spans
```

### Guard Options

```python
@guard(
    check="hallucination",      # Check type
    threshold=0.5,              # Score threshold (0-1)
    action="approve",           # "approve" | "block" | "log"
    timeout=300,                # Seconds to wait for approval
    grounding=["context_doc"],  # Reference parameters
    poll_interval=2.0          # Polling interval in seconds
)
```

## Framework Integration

### FastAPI

```python
from fastapi import FastAPI
from theforge import observe

app = FastAPI()

observe(
    name="FastAPI Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx",
    chat_endpoint="/chat",
    capture_input=True,
    capture_output=True,
    batch_size=10,
    flush_interval_ms=5000
)

@app.post("/chat")
async def chat(message: str):
    return {"response": "Hello!"}
```

### Flask

```python
from flask import Flask
from theforge import observe

app = Flask(__name__)

observe(
    name="Flask Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx"
)

@app.route("/chat", methods=["POST"])
def chat():
    return {"response": "Hello!"}
```

### Django

```python
# settings.py
MIDDLEWARE = [
    # ... other middleware
    'theforge.django.TheForgeMiddleware',
]

THEFORGE = {
    'name': 'Production Agent',
    'platform_url': 'http://localhost:8080',
    'api_key': 'af_xxx',
    'chat_endpoint': '/chat',
}
```

### Starlette

```python
from starlette.applications import Starlette
from theforge import observe

app = Starlette()

observe(
    name="Starlette Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx"
)
```

## Bridge Mode

Test existing agents without code changes:

```python
from theforge import configure

configure(
    name="Web Research Agent",
    description="An agent that searches the web",
    url="http://localhost:8000",
    chat_endpoint="/chat",
    message_field="message",
    response_text_field="text",
    bridge_port=4000,
    tools=[
        {"name": "search", "description": "Search the web"}
    ]
)

print("Bridge mode started on http://localhost:4000")
```

## Async/Sync Support

The `@guard` decorator automatically detects async vs sync functions:

```python
from theforge import guard

# Async function - non-blocking polling
@guard(check="hallucination", threshold=0.5)
async def async_agent(query: str) -> str:
    return await call_llm(query)

# Sync function - blocking polling
@guard(check="toxicity", threshold=0.7, action="block")
def sync_processor(text: str) -> str:
    return process_text(text)

# Both work identically
result1 = await async_agent("query")
result2 = sync_processor("text")
```

## Error Handling

```python
from theforge import (
    guard,
    GuardError,
    GuardBlockedError,
    GuardRejectedError,
    GuardTimeoutError
)

async def safe_generate():
    try:
        result = await guarded_function(input)
        return result
    except GuardBlockedError as e:
        print(f"Blocked: {e.check_type} score {e.score:.2f}")
        print(f"Reasoning: {e.reasoning}")
    except GuardRejectedError as e:
        print(f"Rejected: {e.feedback}")
    except GuardTimeoutError as e:
        print(f"Timeout after {e.timeout_sec}s")
    except GuardError as e:
        print(f"Guard error: {e}")
```

## Best Practices

1. **Start with logging** — Use `action="log"` to understand scoring before enforcing
2. **Use grounding** — Provide context to reduce false positives
3. **Set appropriate timeouts** — 5-15 minutes typical for human review
4. **Monitor approvals** — Review history to identify patterns
5. **Combine checks** — Use multiple guard checks for critical applications

## Development

```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install in development mode
pip install -e .

# Run tests
pytest

# Build for release
python -m build
```

## Type Hints

Full type hints included for IDE support:

```python
from theforge import trace, SpanType
from typing import Any, Dict

@trace(span_type=SpanType.TOOL, name="search")
async def search_tool(query: str) -> Dict[str, Any]:
    results = await web_search(query)
    return results
```

## Requirements

- Python 3.9+
- No external dependencies (uses stdlib `urllib`)
- Optional: `httpx`, `fastapi`, `flask` for framework integration

## License

MIT License - see [LICENSE](LICENSE) for details.

## Support

- **Documentation**: [The Forge Docs](https://theforge.dev/docs)
- **Issues**: [GitHub Issues](https://github.com/performai/theforge/issues)
- **Discussions**: [GitHub Discussions](https://github.com/performai/theforge/discussions)
