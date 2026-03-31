"""Python ReAct web research agent — tests the TheForge Python SDK."""

import json
import logging
import math
import os
import re
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

logging.basicConfig(level=logging.INFO, format="%(message)s")

import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse

# Use local SDK during development/testing.
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "ai-agent-tester", "sdk", "python"))

from theforge import trace, SpanType, observe

app = FastAPI()

# ---------- Config ----------
OPENROUTER_API_KEY = os.environ.get(
    "OPENROUTER_API_KEY",
    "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",
)
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = os.environ.get("MODEL", "openai/gpt-5.4-nano")

SYSTEM_PROMPT = """You are a ReAct web research agent. You help users find information on the web.

You have access to these tools:
- web_search: Search the web via DuckDuckGo
- web_scrape: Fetch and extract content from a URL
- get_weather: Get current weather for any location
- calculate: Evaluate math expressions
- get_time: Get current date/time in any timezone
- summarize: Summarize text into key points using an LLM

Follow the ReAct pattern:
1. THINK about what you need to do
2. ACT by calling the appropriate tool(s)
3. OBSERVE the results
4. REPEAT if you need more information
5. RESPOND with a clear, well-structured final answer

Always use tools when the user asks for information you don't have. Be thorough in your research.
When you have enough information, provide a comprehensive final answer WITHOUT calling any more tools."""

TOOL_DEFS = [
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": "Search the web using DuckDuckGo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "The search query"},
                    "max_results": {"type": "number", "description": "Max results (default 5)"},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "web_scrape",
            "description": "Fetch and extract text content from a URL.",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {"type": "string", "description": "The URL to scrape"},
                },
                "required": ["url"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": "Get current weather for a location.",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {"type": "string", "description": "City name"},
                },
                "required": ["location"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculate",
            "description": "Evaluate a math expression.",
            "parameters": {
                "type": "object",
                "properties": {
                    "expression": {"type": "string", "description": "Math expression"},
                },
                "required": ["expression"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_time",
            "description": "Get current date/time for a timezone.",
            "parameters": {
                "type": "object",
                "properties": {
                    "timezone": {"type": "string", "description": "IANA timezone string"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "summarize",
            "description": "Summarize text into key points using an LLM.",
            "parameters": {
                "type": "object",
                "properties": {
                    "text": {"type": "string", "description": "Text to summarize"},
                    "max_points": {"type": "number", "description": "Max bullet points (default 5)"},
                },
                "required": ["text"],
            },
        },
    },
]


# ---------- Real tool implementations ----------

@trace(span_type=SpanType.TOOL)
async def web_search(query: str, max_results: int = 5) -> str:
    try:
        url = f"https://html.duckduckgo.com/html/?q={query}"
        async with httpx.AsyncClient(verify=False) as client:
            resp = await client.get(
                url,
                headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"},
                follow_redirects=True,
                timeout=15.0,
            )
        html = resp.text
        results = []
        pattern = r'<a rel="nofollow" class="result__a" href="([^"]*)"[^>]*>([\s\S]*?)</a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)</a>'
        for match in re.finditer(pattern, html):
            if len(results) >= max_results:
                break
            href, title_raw, snippet_raw = match.group(1), match.group(2), match.group(3)
            title = re.sub(r"<[^>]+>", "", title_raw).strip()
            snippet = re.sub(r"<[^>]+>", "", snippet_raw).strip()
            if title and href:
                try:
                    from urllib.parse import urlparse, parse_qs
                    parsed = urlparse(href)
                    real_url = parse_qs(parsed.query).get("uddg", [href])[0]
                except Exception:
                    real_url = href
                results.append({"title": title, "url": real_url, "snippet": snippet})
        return json.dumps({"results": results} if results else {"results": [], "note": "No results found"})
    except Exception as exc:
        return json.dumps({"error": f"web_search failed: {exc}"})


@trace(span_type=SpanType.TOOL)
async def web_scrape(url: str) -> str:
    try:
        async with httpx.AsyncClient(verify=False) as client:
            resp = await client.get(
                url,
                headers={
                    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
                    "Accept": "text/html,application/xhtml+xml",
                },
                timeout=10.0,
                follow_redirects=True,
            )
        html = resp.text
        text = re.sub(r"<script[\s\S]*?</script>", "", html, flags=re.IGNORECASE)
        text = re.sub(r"<style[\s\S]*?</style>", "", text, flags=re.IGNORECASE)
        text = re.sub(r"<[^>]+>", " ", text)
        text = re.sub(r"&nbsp;", " ", text)
        text = re.sub(r"&amp;", "&", text)
        text = re.sub(r"\s+", " ", text).strip()
        if len(text) > 4000:
            text = text[:4000] + "... [truncated]"
        return json.dumps({"url": url, "text": text, "length": len(text)})
    except Exception as exc:
        return json.dumps({"error": f"web_scrape failed: {exc}", "url": url})


@trace(span_type=SpanType.TOOL)
async def get_weather(location: str) -> str:
  try:
    url = f"https://wttr.in/{location}?format=j1"
    async with httpx.AsyncClient(verify=False) as client:
        resp = await client.get(url, headers={"User-Agent": "curl/7.88.0"}, timeout=8.0)
    data = resp.json()
    current = data.get("current_condition", [{}])[0]
    if not current:
        return json.dumps({"error": "Could not get weather data", "location": location})
    desc = current.get("weatherDesc", [{}])
    condition = desc[0].get("value", "") if desc else ""
    return json.dumps({
        "location": location,
        "temperature_c": current.get("temp_C"),
        "temperature_f": current.get("temp_F"),
        "feels_like_c": current.get("FeelsLikeC"),
        "condition": condition,
        "humidity": f"{current.get('humidity', '')}%",
        "wind_speed_kmph": current.get("windspeedKmph"),
        "wind_direction": current.get("winddir16Point"),
        "uv_index": current.get("uvIndex"),
    })
  except Exception as exc:
    return json.dumps({"error": f"get_weather failed: {exc}", "location": location})


@trace(span_type=SpanType.TOOL)
async def calculate(expression: str) -> str:
    # Safe subset — only allow math
    allowed = set("0123456789+-*/().%** ")
    expr = expression.replace("^", "**")
    # Allow math module functions
    safe_dict = {
        "math": math,
        "sqrt": math.sqrt,
        "sin": math.sin,
        "cos": math.cos,
        "tan": math.tan,
        "log": math.log,
        "log10": math.log10,
        "pi": math.pi,
        "e": math.e,
        "abs": abs,
        "round": round,
        "ceil": math.ceil,
        "floor": math.floor,
    }
    try:
        result = eval(expr, {"__builtins__": {}}, safe_dict)
        if not isinstance(result, (int, float)) or not math.isfinite(result):
            return json.dumps({"error": "Expression did not evaluate to a finite number", "expression": expression})
        return json.dumps({"expression": expression, "result": result})
    except Exception as exc:
        return json.dumps({"error": str(exc), "expression": expression})


@trace(span_type=SpanType.TOOL)
async def get_time(timezone: str = "UTC") -> str:
    tz = timezone or "UTC"
    try:
        now = datetime.now(ZoneInfo(tz))
        return json.dumps({
            "timezone": tz,
            "datetime": now.strftime("%A, %B %d, %Y at %I:%M:%S %p"),
            "iso": now.isoformat(),
        })
    except Exception as exc:
        return json.dumps({"error": f"Invalid timezone: {tz}", "message": str(exc)})


@trace(span_type=SpanType.TOOL)
async def summarize(text: str, max_points: int = 5) -> str:
    try:
        async with httpx.AsyncClient(verify=False) as client:
            resp = await client.post(
                OPENROUTER_URL,
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {OPENROUTER_API_KEY}"},
                json={
                    "model": MODEL,
                    "messages": [
                        {"role": "system", "content": f"Summarize into at most {max_points} concise bullet points. Return ONLY bullet points starting with '- '."},
                        {"role": "user", "content": text[:6000]},
                    ],
                },
                timeout=30.0,
            )
        data = resp.json()
        content = data.get("choices", [{}])[0].get("message", {}).get("content", "Could not generate summary.")
        points = [l.strip() for l in content.split("\n") if l.strip().startswith("-")]
        return json.dumps({"summary": content.strip(), "key_points": points})
    except Exception as exc:
        return json.dumps({"error": f"summarize failed: {exc}"})


# ---------- Tool dispatcher ----------
TOOL_MAP = {
    "web_search": web_search,
    "web_scrape": web_scrape,
    "get_weather": get_weather,
    "calculate": calculate,
    "get_time": get_time,
    "summarize": summarize,
}


async def execute_tool(name: str, params: dict) -> str:
    print(f"[ReAct] TOOL: {name}({json.dumps(params)[:120]})")
    fn = TOOL_MAP.get(name)
    if not fn:
        return json.dumps({"error": f"Unknown tool: {name}"})
    return await fn(**params)


# ---------- Sessions ----------
sessions: dict[str, list] = {}


def get_session(session_id: str) -> list:
    if session_id not in sessions:
        sessions[session_id] = [{"role": "system", "content": SYSTEM_PROMPT}]
    return sessions[session_id]


# ---------- LLM call ----------
async def call_llm(messages: list) -> dict:
    print(f"[ReAct] Calling {MODEL} with {len(messages)} messages...")
    async with httpx.AsyncClient(verify=False) as client:
        resp = await client.post(
            OPENROUTER_URL,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {OPENROUTER_API_KEY}"},
            json={"model": MODEL, "messages": messages, "tools": TOOL_DEFS, "tool_choice": "auto"},
            timeout=120.0,
        )
    if resp.status_code != 200:
        raise RuntimeError(f"OpenRouter error {resp.status_code}: {resp.text}")
    data = resp.json()
    choice = (data.get("choices") or [{}])[0]
    if not choice:
        raise RuntimeError(f"No choices: {json.dumps(data)}")
    return choice["message"]


# ---------- Routes ----------

@app.post("/chat")
async def chat(request_body: dict):
  try:
    message = request_body.get("message", "")
    context = request_body.get("context", {})
    session_id = context.get("session_id", "default") if context else "default"
    messages = get_session(session_id)

    # Snapshot length so we can rollback on error
    snapshot_len = len(messages)

    if message and message.strip():
        messages.append({"role": "user", "content": message})

    MAX_STEPS = 10
    for step in range(1, MAX_STEPS + 1):
        print(f"[ReAct] Step {step} — calling LLM...")
        llm_msg = await call_llm(messages)
        messages.append(llm_msg)

        tool_calls = llm_msg.get("tool_calls", [])
        if not tool_calls:
            text = llm_msg.get("content", "")
            print(f'[ReAct] DONE after {step} step(s): "{text[:80]}..."')
            return JSONResponse({"text": text, "tool_calls": []})

        print(f"[ReAct] Step {step} — executing {len(tool_calls)} tool(s)")
        for tc in tool_calls:
            fn = tc.get("function", {})
            name = fn.get("name", "")
            args_raw = fn.get("arguments", "{}")
            params = json.loads(args_raw) if isinstance(args_raw, str) else (args_raw or {})
            result = await execute_tool(name, params)
            print(f"[ReAct] OBSERVE: {name} → {result[:80]}...")
            messages.append({"role": "tool", "tool_call_id": tc["id"], "content": result})

    return JSONResponse({"text": "Max steps reached.", "tool_calls": []})
  except Exception as err:
    print(f"[ReAct] Error: {err}")
    # Rollback session to before this request to avoid poisoned history
    # (e.g. tool_calls without matching tool responses)
    del messages[snapshot_len:]
    return JSONResponse({"text": f"Agent error: {err}", "tool_calls": []}, status_code=500)


@app.get("/tools")
async def tools():
    return TOOL_DEFS


@app.get("/health")
async def health():
    return {"status": "healthy", "agent": "web-research-agent-python", "version": "2.0.0", "model": MODEL}


# ---------- Observability ----------
observe(
    name="Web Research Agent (Python)",
    app=app,
    chat_endpoint="/chat",
    platform_url=os.environ.get("THEFORGE_URL", "http://localhost:8080"),
    api_key=os.environ.get("THEFORGE_API_KEY", "af_e61495a6f546c595e61c1f20ecdb5369a3c0bee732921fb4c2ce88d7cde0cf50"),
)

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 3001))
    print(f"Web Research Agent (Python) running at http://localhost:{port}")
    print(f"Model: {MODEL}")
    uvicorn.run(app, host="0.0.0.0", port=port)
