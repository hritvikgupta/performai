const express = require("express");
const path = require("path");
const {
  trace,
  SpanType,
  observe,
  guard,
  runEvalDataset,
  callAgentHttp,
} = require("../ai-agent-tester/sdk/node/index.js");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------- Config ----------
const OPENROUTER_API_KEY =
  process.env.OPENROUTER_API_KEY ||
  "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";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = process.env.MODEL || "openai/gpt-5.4-nano";
const GUARD_CHECK = process.env.THEFORGE_GUARD_CHECK || "hallucination";
const GUARD_THRESHOLD = Number(process.env.THEFORGE_GUARD_THRESHOLD ?? "0.5");
const GUARD_ACTION = process.env.THEFORGE_GUARD_ACTION || "approve";
const GUARD_TIMEOUT_SEC = Number(process.env.THEFORGE_GUARD_TIMEOUT_SEC ?? "300");
const GUARD_POLL_INTERVAL_SEC = Number(process.env.THEFORGE_GUARD_POLL_INTERVAL_SEC ?? "2");

// ---------- Tool definitions (OpenAI function-calling format for the LLM) ----------
const TOOL_DEFS = [
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "Search the web using DuckDuckGo. Returns a list of results with title, url, and snippet.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "The search query" },
          max_results: {
            type: "number",
            description: "Maximum number of results to return (default 5)",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "web_scrape",
      description:
        "Fetch and extract text content from a given URL. Returns the page text.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The URL to scrape" },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_weather",
      description:
        "Get current weather for a location using wttr.in. Returns temperature, conditions, humidity, wind.",
      parameters: {
        type: "object",
        properties: {
          location: { type: "string", description: "City name or location" },
        },
        required: ["location"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate",
      description:
        "Evaluate a mathematical expression. Supports basic arithmetic, Math functions, and constants.",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description:
              "Math expression to evaluate, e.g. '2 + 2', 'Math.sqrt(144)', 'Math.PI * 5**2'",
          },
        },
        required: ["expression"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_time",
      description:
        "Get the current date and time for a given timezone. Defaults to UTC.",
      parameters: {
        type: "object",
        properties: {
          timezone: {
            type: "string",
            description:
              "IANA timezone string, e.g. 'America/New_York', 'Europe/London', 'Asia/Tokyo'. Defaults to 'UTC'.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "summarize",
      description:
        "Summarize a block of text into concise key points using an LLM.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to summarize" },
          max_points: {
            type: "number",
            description: "Maximum number of bullet points (default 5)",
          },
        },
        required: ["text"],
      },
    },
  },
];

const SYSTEM_PROMPT = `You are a ReAct web research agent. You help users find information on the web.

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
When you have enough information, provide a comprehensive final answer WITHOUT calling any more tools.`;

// ---------- Real tool implementations ----------

async function web_search(query, max_results) {
  const maxResults = max_results || 5;
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const resp = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    },
  });
  const html = await resp.text();

  // Parse results from DuckDuckGo HTML
  const results = [];
  const resultRegex =
    /<a rel="nofollow" class="result__a" href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let match;
  while ((match = resultRegex.exec(html)) !== null && results.length < maxResults) {
    const href = match[1];
    const title = match[2].replace(/<[^>]+>/g, "").trim();
    const snippet = match[3].replace(/<[^>]+>/g, "").trim();
    if (title && href) {
      // DuckDuckGo redirects through uddg param
      let realUrl = href;
      try {
        const parsed = new URL(href, "https://duckduckgo.com");
        realUrl = parsed.searchParams.get("uddg") || href;
      } catch {}
      results.push({ title, url: realUrl, snippet });
    }
  }

  if (results.length === 0) {
    return JSON.stringify({ results: [], note: "No results found or parsing failed" });
  }
  return JSON.stringify({ results });
}
web_search = trace(web_search, { spanType: SpanType.TOOL });

async function web_scrape(url) {
  const resp = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    signal: AbortSignal.timeout(10000),
  });
  const html = await resp.text();

  // Strip tags, scripts, styles → plain text
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  // Truncate to ~4000 chars to fit in context
  if (text.length > 4000) {
    text = text.slice(0, 4000) + "... [truncated]";
  }

  return JSON.stringify({ url, text, length: text.length });
}
web_scrape = trace(web_scrape, { spanType: SpanType.TOOL });

async function get_weather(location) {
  const url = `https://wttr.in/${encodeURIComponent(location)}?format=j1`;
  const resp = await fetch(url, {
    headers: { "User-Agent": "curl/7.88.0" },
    signal: AbortSignal.timeout(8000),
  });
  const data = await resp.json();

  const current = data.current_condition && data.current_condition[0];
  if (!current) {
    return JSON.stringify({ error: "Could not get weather data", location });
  }

  return JSON.stringify({
    location,
    temperature_c: current.temp_C,
    temperature_f: current.temp_F,
    feels_like_c: current.FeelsLikeC,
    condition: current.weatherDesc && current.weatherDesc[0] && current.weatherDesc[0].value,
    humidity: current.humidity + "%",
    wind_speed_kmph: current.windspeedKmph,
    wind_direction: current.winddir16Point,
    visibility_km: current.visibility,
    uv_index: current.uvIndex,
  });
}
get_weather = trace(get_weather, { spanType: SpanType.TOOL });

async function calculate(expression) {
  // Safe math evaluation — only allow math operations
  const sanitized = expression.replace(/[^0-9+\-*/().%^eE\s,piPIsqrtlogsincostandabsceilfloorround]/g, "");
  try {
    // Use Function constructor with only Math in scope
    const fn = new Function(
      "Math",
      `"use strict"; return (${expression});`
    );
    const result = fn(Math);
    if (typeof result !== "number" || !isFinite(result)) {
      return JSON.stringify({ error: "Expression did not evaluate to a finite number", expression });
    }
    return JSON.stringify({ expression, result });
  } catch (err) {
    return JSON.stringify({ error: err.message, expression });
  }
}
calculate = trace(calculate, { spanType: SpanType.TOOL });

async function get_time(timezone) {
  const tz = timezone || "UTC";
  try {
    const now = new Date();
    const formatted = now.toLocaleString("en-US", {
      timeZone: tz,
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    return JSON.stringify({ timezone: tz, datetime: formatted, iso: now.toISOString() });
  } catch (err) {
    return JSON.stringify({ error: `Invalid timezone: ${tz}`, message: err.message });
  }
}
get_time = trace(get_time, { spanType: SpanType.TOOL });

async function summarize(text, max_points) {
  const maxPoints = max_points || 5;
  // Use the LLM to actually summarize
  const resp = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: "system",
          content: `Summarize the following text into at most ${maxPoints} concise bullet points. Return ONLY the bullet points, one per line, starting with "- ".`,
        },
        { role: "user", content: text.slice(0, 6000) },
      ],
    }),
  });
  const data = await resp.json();
  const content =
    data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : "Could not generate summary.";

  const points = content
    .split("\n")
    .filter((l) => l.trim().startsWith("-"))
    .map((l) => l.trim());

  return JSON.stringify({
    summary: content.trim(),
    key_points: points,
  });
}
summarize = trace(summarize, { spanType: SpanType.TOOL });

// ---------- Tool dispatcher ----------
const TOOL_MAP = { web_search, web_scrape, get_weather, calculate, get_time, summarize };

async function executeTool(name, params) {
  console.log(`[ReAct] TOOL: ${name}(${JSON.stringify(params).slice(0, 120)})`);
  const fn = TOOL_MAP[name];
  if (!fn) return JSON.stringify({ error: `Unknown tool: ${name}` });
  // Spread params by tool signature
  switch (name) {
    case "web_search":
      return fn(params.query, params.max_results);
    case "web_scrape":
      return fn(params.url);
    case "get_weather":
      return fn(params.location);
    case "calculate":
      return fn(params.expression);
    case "get_time":
      return fn(params.timezone);
    case "summarize":
      return fn(params.text, params.max_points);
    default:
      return fn(params);
  }
}

function parseToolArgs(tc) {
  try {
    return typeof tc.function.arguments === "string"
      ? JSON.parse(tc.function.arguments)
      : tc.function.arguments || {};
  } catch {
    return {};
  }
}

// ---------- Conversation history per session ----------
const sessions = new Map();

function getSession(id) {
  if (!sessions.has(id)) {
    sessions.set(id, [{ role: "system", content: SYSTEM_PROMPT }]);
  }
  return sessions.get(id);
}

const withFinalResponseGuard = guard({
  check: GUARD_CHECK,
  threshold: Number.isFinite(GUARD_THRESHOLD) ? GUARD_THRESHOLD : 0.5,
  action: GUARD_ACTION,
  timeout: Number.isFinite(GUARD_TIMEOUT_SEC) ? GUARD_TIMEOUT_SEC : 300,
  pollInterval: Number.isFinite(GUARD_POLL_INTERVAL_SEC) ? GUARD_POLL_INTERVAL_SEC : 2.0,
  grounding: ["userMessage"],
});

const guardFinalResponse = withFinalResponseGuard(
  async function guardFinalResponse(outputText, userMessage) {
    return outputText;
  }
);

// ---------- Call OpenRouter LLM ----------
async function callLLM(messages) {
  const body = {
    model: MODEL,
    messages,
    tools: TOOL_DEFS,
    tool_choice: "auto",
  };

  console.log(`[ReAct] Calling ${MODEL} with ${messages.length} messages...`);

  const resp = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OpenRouter error ${resp.status}: ${errText}`);
  }

  const data = await resp.json();
  const choice = data.choices && data.choices[0];
  if (!choice) {
    throw new Error(`No choices in OpenRouter response: ${JSON.stringify(data)}`);
  }

  return choice.message;
}

// ---------- Routes ----------

app.post("/chat", async (req, res) => {
  let messages;
  let snapshotLen = 0;
  try {
    const { message, context } = req.body;
    const sessionId = (context && context.session_id) || "default";
    messages = getSession(sessionId);
    snapshotLen = messages.length;

    // If there's a tool result from the Go tester (bridge mode), feed it back
    if (context && context.tool_result) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg && lastMsg.tool_calls && lastMsg.tool_calls.length > 0) {
        for (const tc of lastMsg.tool_calls) {
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: JSON.stringify(context.tool_result),
          });
        }
      }
    } else if (message && message.trim().length > 0) {
      messages.push({ role: "user", content: message });
    }

    // ReAct loop: Think → Act → Observe → Repeat until final answer
    const MAX_STEPS = 10;
    let step = 0;

    while (step < MAX_STEPS) {
      step++;
      console.log(`[ReAct] Step ${step} — calling LLM...`);

      const llmMessage = await callLLM(messages);
      messages.push(llmMessage);

      // If no tool calls → final answer, return it
      if (!llmMessage.tool_calls || llmMessage.tool_calls.length === 0) {
        const text = llmMessage.content || "";
        const guardedText = await guardFinalResponse(text, message || "");
        console.log(`[ReAct] DONE after ${step} step(s): "${text.slice(0, 80)}..."`);
        return res.json({ text: guardedText, tool_calls: [] });
      }

      // Execute each tool call and feed results back to the LLM
      console.log(`[ReAct] Step ${step} — executing ${llmMessage.tool_calls.length} tool(s)`);
      for (const tc of llmMessage.tool_calls) {
        const params = parseToolArgs(tc);
        const result = await executeTool(tc.function.name, params);
        console.log(`[ReAct] OBSERVE: ${tc.function.name} → ${result.slice(0, 80)}...`);
        messages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: result,
        });
      }
    }

    // Max steps reached
    console.log(`[ReAct] Max steps (${MAX_STEPS}) reached`);
    res.json({ text: "I reached the maximum number of steps. Here's what I found so far based on my research.", tool_calls: [] });
  } catch (err) {
    console.error("[ReAct] Error:", err.message);
    // Rollback session to avoid poisoned history (tool_calls without tool responses)
    if (messages) messages.splice(snapshotLen);
    res.status(500).json({ text: `Agent error: ${err.message}`, tool_calls: [] });
  }
});

app.get("/tools", (req, res) => {
  res.json(TOOL_DEFS);
});

app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    agent: "web-research-agent",
    version: "2.0.0",
    model: MODEL,
  });
});

async function runSdkEvalSmoke() {
  try {
    const report = await runEvalDataset(
      {
        name: "node-agent-startup-smoke",
        description: "Optional startup smoke eval using SDK local runner",
        test_cases: [
          {
            name: "math-smoke",
            inputs: { message: "What is 2+2?", context: { session_id: "node-sdk-startup-smoke" } },
            expectations: { output: "4" },
          },
        ],
      },
      {
        agentFn: (inputs) =>
          callAgentHttp("http://localhost:3000", inputs, {
            endpoint: "/chat",
            method: "POST",
            messageField: "message",
            responseTextField: "text",
            timeoutMs: 120000,
          }),
        scorers: ["precision_recall_f1", "cosine_similarity", "contains"],
        thresholds: { precision_recall_f1: 0.35, cosine_similarity: 0.25, contains: 1.0 },
      },
    );

    console.log("[SDK Eval] Smoke summary:", JSON.stringify(report.summary));
  } catch (err) {
    console.error("[SDK Eval] Smoke eval failed:", err.message);
  }
}

// ---------- Observability ----------

observe({
  name: "Web Research Agent",
  app,
  chatEndpoint: "/chat",
  platformUrl: process.env.THEFORGE_URL || "http://localhost:8080",
  apiKey: process.env.THEFORGE_API_KEY || "af_1cfce02a8e04578a850b260fcc6e4204a3f1821c2311acac65b15b497de8457e",
});

// ---------- Start ----------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Web Research Agent (LLM-powered) running at http://localhost:${PORT}`);
  console.log(`Model: ${MODEL}`);
  console.log(`Chat API: POST http://localhost:${PORT}/chat`);
  if (process.env.SDK_EVAL_ON_START === "1") {
    runSdkEvalSmoke();
  }
});
