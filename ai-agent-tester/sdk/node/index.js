/**
 * The Forge — Node.js SDK (@forgeagent/sdk)
 *
 * The user creates a test config file that describes their agent,
 * then runs it. The SDK starts a bridge server that our Go platform
 * talks to for testing.
 *
 * Usage — user creates test.config.js:
 *
 *   const { configure } = require('@forgeagent/sdk');
 *
 *   configure({
 *     name: "My Agent",
 *     description: "What this agent does, its purpose, limitations...",
 *     url: "http://localhost:5000",
 *     chat: {
 *       endpoint: "/ask",
 *       method: "POST",
 *       messageField: "query",
 *       contextField: "session",
 *       responseTextField: "answer",
 *       toolCallsField: "actions"
 *     },
 *     tools: [
 *       { name: "search", description: "Search something" }
 *     ],
 *     systemPrompt: "You are a helpful assistant...",
 *     model: "gpt-4o",
 *     auth: { type: "bearer", token: "xxx" }
 *   });
 *
 * Then: node test.config.js
 * Bridge starts on port 4000 (configurable).
 * Point the Go tester at http://localhost:4000
 */

const http = require("http");
const { AsyncLocalStorage } = require("node:async_hooks");
const evalSdk = require("./eval");

// Per-request context: links LLM calls back to the HTTP request trace
const _traceCtx = new AsyncLocalStorage();

// Span types — like MLflow's SpanType enum
const SpanType = Object.freeze({
  LLM: "llm",
  TOOL: "tool",
  RETRIEVER: "retriever",
  CHAIN: "chain",
  AGENT: "agent",
  EMBEDDING: "embedding",
  CUSTOM: "custom",
});

// Shared state — populated by observe(), read by trace() at runtime
const _state = { agentName: "", pushTrace: null, platformUrl: "", apiKey: "", _originalFetch: null };

// Original fetch (patched by observe() and configure())
let _fetchPatched = false;
let _originalFetch = null;

// --- Set up fetch interception for bridge mode ---
function _ensureFetchPatched() {
  if (_fetchPatched) return;
  _originalFetch = globalThis.fetch;

  globalThis.fetch = async function (url, options) {
    const urlStr = typeof url === "string" ? url : url.toString();
    const isLLM = LLM_URL_PATTERNS.some((p) => p.test(urlStr));
    const ctx = _traceCtx.getStore();

    if (!isLLM || !ctx) {
      return _originalFetch(url, options);
    }

    const spanId = "sp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    const spanStart = Date.now();

    let model = "";
    let inputMessages = "";
    let toolDefs = [];
    let systemPrompt = "";
    try {
      const body = typeof options?.body === "string" ? JSON.parse(options.body) : options?.body;
      model = body?.model || "";
      const msgs = body?.messages || [];
      inputMessages = JSON.stringify(msgs);
      toolDefs = body?.tools || [];
      const sysMsg = msgs.find((m) => m.role === "system");
      if (sysMsg) systemPrompt = sysMsg.content || "";
      if (!systemPrompt && body?.system) {
        systemPrompt = typeof body.system === "string" ? body.system : JSON.stringify(body.system);
      }
    } catch {}

    let resp, respBody, error;
    try {
      resp = await _originalFetch(url, options);
      respBody = await resp.text();
    } catch (err) {
      error = err;
    }

    const spanEnd = Date.now();
    const spanLatency = spanEnd - spanStart;

    let outputText = "";
    let tokensIn = 0;
    let tokensOut = 0;
    let toolCalls = [];
    let spanStatus = error || (resp && !resp.ok) ? "error" : "success";

    if (respBody) {
      try {
        const parsed = JSON.parse(respBody);
        const choice = parsed.choices?.[0];
        if (choice) {
          outputText = choice.message?.content || "";
          if (choice.message?.tool_calls) {
            toolCalls = choice.message.tool_calls.map((tc) => ({
              tool: tc.function?.name || "unknown",
              parameters: typeof tc.function?.arguments === "string"
                ? JSON.parse(tc.function.arguments)
                : tc.function?.arguments || {},
            }));
          }
        }
        if (parsed.content && Array.isArray(parsed.content)) {
          outputText = parsed.content.map(c => c.text || "").join("");
          toolCalls = parsed.content
            .filter(c => c.type === "tool_use")
            .map(c => ({ tool: c.name, parameters: c.input || {} }));
        }
        if (parsed.usage) {
          tokensIn = parsed.usage.prompt_tokens || parsed.usage.input_tokens || 0;
          tokensOut = parsed.usage.completion_tokens || parsed.usage.output_tokens || 0;
        }
      } catch {}
    }

    const llmSpan = {
      span_id: spanId,
      trace_id: ctx.traceId,
      parent_id: ctx.spanStack[ctx.spanStack.length - 1] || "",
      type: "llm",
      name: model || "LLM",
      input: inputMessages,
      output: outputText || respBody || "",
      latency_ms: spanLatency,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      model: model,
      status: spanStatus,
      error: error ? error.message : "",
      metadata: {
        ...(systemPrompt ? { system_prompt: systemPrompt } : {}),
        ...(toolDefs.length > 0 ? { tool_count: toolDefs.length } : {}),
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      },
      started_at: new Date(spanStart).toISOString(),
      ended_at: new Date(spanEnd).toISOString(),
    };

    ctx.spans.push(llmSpan);
    ctx.tokensIn += tokensIn;
    ctx.tokensOut += tokensOut;
    if (systemPrompt && !ctx.systemPrompt) ctx.systemPrompt = systemPrompt;

    if (error) throw error;
    return new Response(respBody, {
      status: resp.status,
      statusText: resp.statusText,
      headers: resp.headers,
    });
  };
  _fetchPatched = true;
}

function _genSpanId() {
  return "sp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
}

function _genTraceId() {
  return "tr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

/**
 * trace(fn, opts?) — MLflow-style decorator. Import and use at definition time.
 *
 *   const { trace, SpanType } = require('@forgeagent/sdk');
 *
 *   const executeTool = trace(async function executeTool(name, params) { ... }, {
 *     spanType: SpanType.TOOL
 *   });
 *
 * Inside active trace → child span. No active trace → new top-level trace.
 * Auto-captures: args as input, return as output, timing, errors. Auto-nests.
 */
function trace(fn, opts = {}) {
  const baseName = opts.name || fn.name || "anonymous";
  const spanType = opts.spanType || SpanType.CUSTOM;
  const attrs = opts.attributes || {};
  // nameFrom: index of arg to use as span name at runtime (e.g. 0 for first arg)
  const nameFrom = opts.nameFrom !== undefined ? opts.nameFrom : null;

  const wrapped = async function (...args) {
    const spanName = nameFrom !== null && args[nameFrom] ? String(args[nameFrom]) : baseName;
    const existingCtx = _traceCtx.getStore();

    // --- Active context: create child span with proper parent_id ---
    if (existingCtx) {
      const spanId = _genSpanId();
      const parentId = existingCtx.spanStack[existingCtx.spanStack.length - 1] || "";
      const startTime = Date.now();
      let status = "success";
      let error = "";
      let result;

      existingCtx.spanStack.push(spanId);
      try {
        result = await fn(...args);
      } catch (err) {
        status = "error";
        error = err.message;
        throw err;
      } finally {
        existingCtx.spanStack.pop();
        const endTime = Date.now();
        existingCtx.spans.push({
          span_id: spanId,
          trace_id: existingCtx.traceId,
          parent_id: parentId,
          type: spanType,
          name: spanName,
          input: JSON.stringify(args),
          output: result !== undefined ? (typeof result === "string" ? result : JSON.stringify(result)) : "",
          latency_ms: endTime - startTime,
          tokens_in: 0, tokens_out: 0,
          model: opts.model || "",
          status, error,
          metadata: { ...attrs },
          started_at: new Date(startTime).toISOString(),
          ended_at: new Date(endTime).toISOString(),
        });
      }
      return result;
    }

    // --- No active context: create new top-level trace (if observe() was called) ---
    if (_state.pushTrace) {
      const traceId = _genTraceId();
      const start = Date.now();
      const ctx = { traceId, spans: [], tokensIn: 0, tokensOut: 0, systemPrompt: "", spanStack: [] };
      let status = "success";
      let error = "";
      let result;
      try {
        result = await _traceCtx.run(ctx, () => fn(...args));
      } catch (err) {
        status = "error"; error = err.message; throw err;
      } finally {
        _state.pushTrace({
          trace_id: traceId, agent_name: _state.agentName,
          input: JSON.stringify(args),
          output: result ? JSON.stringify(result) : "",
          latency_ms: Date.now() - start,
          tokens_in: ctx.tokensIn, tokens_out: ctx.tokensOut, cost: 0,
          status, error, spans: ctx.spans,
          metadata: { function: spanName, ...attrs },
          tags: ["manual"], created_at: new Date(start).toISOString(),
        });
      }
      return result;
    }

    // --- No observe() called: just run the function ---
    return fn(...args);
  };

  Object.defineProperty(wrapped, "name", { value: baseName });
  return wrapped;
}

/**
 * startSpan(name, opts?) — For code blocks, like MLflow's `with mlflow.start_span()`.
 */
function startSpan(name, opts = {}) {
  const ctx = _traceCtx.getStore();
  const spanId = _genSpanId();
  const parentId = ctx ? (ctx.spanStack[ctx.spanStack.length - 1] || "") : "";
  const startTime = Date.now();
  const type = opts.spanType || SpanType.CUSTOM;
  if (ctx) ctx.spanStack.push(spanId);

  const spanObj = {
    span_id: spanId, trace_id: ctx ? ctx.traceId : "", parent_id: parentId,
    type, name, input: "", output: "", latency_ms: 0,
    tokens_in: 0, tokens_out: 0, model: "", status: "success", error: "",
    metadata: {}, started_at: new Date(startTime).toISOString(), ended_at: "",
  };

  return {
    setInput(data) { spanObj.input = typeof data === "string" ? data : JSON.stringify(data); return this; },
    setOutput(data) { spanObj.output = typeof data === "string" ? data : JSON.stringify(data); return this; },
    setAttribute(key, value) { spanObj.metadata[key] = value; return this; },
    setError(err) { spanObj.status = "error"; spanObj.error = typeof err === "string" ? err : err.message; return this; },
    end() {
      spanObj.latency_ms = Date.now() - startTime;
      spanObj.ended_at = new Date().toISOString();
      if (ctx) { ctx.spanStack.pop(); ctx.spans.push(spanObj); }
      return spanObj;
    },
  };
}

/**
 * withSpan(fn, opts?) — Run a function inside a span, like MLflow's mlflow.withSpan().
 */
async function withSpan(fn, opts = {}) {
  const span = startSpan(opts.name || fn.name || "span", opts);
  try { const r = await fn(span); return r; }
  catch (err) { span.setError(err); throw err; }
  finally { span.end(); }
}

/** getActiveSpan() — Like MLflow's get_current_active_span(). */
function getActiveSpan() {
  const ctx = _traceCtx.getStore();
  return ctx ? (ctx.spanStack[ctx.spanStack.length - 1] || null) : null;
}

// Known LLM API URL patterns — if fetch hits one of these, we capture it as a span
const LLM_URL_PATTERNS = [
  /openai\.com\/v1\/chat\/completions/,
  /openrouter\.ai\/api\/v1\/chat\/completions/,
  /anthropic\.com\/v1\/messages/,
  /googleapis\.com\/v1.*:generateContent/,
  /api\.groq\.com\/openai\/v1\/chat\/completions/,
  /api\.mistral\.ai\/v1\/chat\/completions/,
  /api\.cohere\.com\/v[12]\/chat/,
  /api\.together\.xyz\/v1\/chat\/completions/,
  /api\.fireworks\.ai\/inference\/v1\/chat\/completions/,
  /localhost:\d+\/v1\/chat\/completions/, // local LLMs (ollama, vllm, lmstudio)
  /\/v1\/chat\/completions/, // generic OpenAI-compatible endpoints
];

const TRACE_ID_RESPONSE_HEADER = "x-theforge-trace-id";
const TOOL_CALLS_RESPONSE_HEADER = "x-theforge-tool-calls";
const TRACE_LINK_DEBUG = process.env.THEFORGE_DEBUG_TRACE_LINK === "1";

function normalizeObservedToolCall(tool, parameters) {
  if (parameters && typeof parameters === "object" && !Array.isArray(parameters)) {
    return { tool: tool || "unknown", parameters };
  }
  if (parameters === undefined || parameters === null || parameters === "") {
    return { tool: tool || "unknown", parameters: {} };
  }
  return { tool: tool || "unknown", parameters: { input: parameters } };
}

function parseSpanInputToParams(input) {
  if (!input) return {};
  try {
    const parsed = typeof input === "string" ? JSON.parse(input) : input;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    if (parsed !== undefined && parsed !== null && parsed !== "") return { input: parsed };
  } catch {}
  return {};
}

function collectToolCallsFromSpans(spans = []) {
  const toolCalls = [];
  const seen = new Set();

  function pushToolCall(tool, parameters) {
    const normalized = normalizeObservedToolCall(tool, parameters);
    const key = `${normalized.tool}:${JSON.stringify(normalized.parameters)}`;
    if (seen.has(key)) return;
    seen.add(key);
    toolCalls.push(normalized);
  }

  for (const span of spans) {
    if (span?.type === "tool") {
      pushToolCall(span.name, parseSpanInputToParams(span.input));
    }

    const requested = Array.isArray(span?.metadata?.tool_calls) ? span.metadata.tool_calls : [];
    for (const tc of requested) {
      pushToolCall(tc?.tool, tc?.parameters);
    }
  }

  return toolCalls;
}

function encodeToolCallsHeader(toolCalls) {
  try {
    return encodeURIComponent(JSON.stringify(toolCalls));
  } catch {
    return "";
  }
}

function decodeToolCallsHeader(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(decodeURIComponent(value));
    if (!Array.isArray(parsed)) return [];
    return parsed.map((tc) => normalizeObservedToolCall(tc?.tool, tc?.parameters));
  } catch {
    return [];
  }
}

function traceLinkDebugLog(message, details = {}) {
  if (!TRACE_LINK_DEBUG) return;
  try {
    console.log(`[theforge][trace-link] ${message} ${JSON.stringify(details)}`);
  } catch {
    console.log(`[theforge][trace-link] ${message}`);
  }
}

/**
 * @param {object} config
 * @param {string} config.name - Agent name
 * @param {string} config.description - Detailed description of what the agent does,
 *   its capabilities, expected behavior, limitations, and use cases.
 *   The more detail here, the better the ReAct tester can write targeted tests.
 * @param {string} config.url - Base URL of the running agent
 * @param {object} config.chat - Chat endpoint configuration
 * @param {string} config.chat.endpoint - Path (e.g., "/api/v1/ask")
 * @param {string} [config.chat.method="POST"] - HTTP method
 * @param {string} [config.chat.messageField="message"] - Request field for user message
 * @param {string} [config.chat.contextField] - Request field for context/session
 * @param {string} [config.chat.responseTextField="text"] - Response field for agent text
 * @param {string} [config.chat.toolCallsField="tool_calls"] - Response field for tool calls
 * @param {string} [config.chat.toolNameField="tool"] - Field name for tool name in each tool call
 * @param {string} [config.chat.toolParamsField="parameters"] - Field name for tool params in each tool call
 * @param {object[]} config.tools - Tool definitions
 * @param {string} config.tools[].name - Tool name
 * @param {string} config.tools[].description - What the tool does
 * @param {object} [config.tools[].parameters] - JSON schema of parameters
 * @param {string} [config.systemPrompt] - The agent's system prompt
 * @param {string} [config.model] - LLM model the agent uses
 * @param {object} [config.auth] - Auth config for calling the agent
 * @param {string} [config.auth.type] - "none", "bearer", "api_key", "basic"
 * @param {string} [config.auth.token] - Token value
 * @param {string} [config.auth.header] - Custom header name (default: Authorization)
 * @param {number} [config.bridgePort=4000] - Port for the bridge server
 * @param {string} [config.inputType="text"] - Expected input modality (e.g., "text", "pdf", "image", "voice")
 * @param {string} [config.outputFormat="text"] - Expected output modality (e.g., "text", "pdf", "image", "voice")
 * @param {string} [config.agentType="generic"] - Type of agent (e.g., "customer_support", "data_extraction")
 */
function configure(config) {
  // Validate required fields
  if (!config.name) throw new Error("config.name is required");
  if (!config.url) throw new Error("config.url is required");
  if (!config.chat || !config.chat.endpoint) {
    throw new Error("config.chat.endpoint is required");
  }

  // Apply defaults
  const chat = {
    endpoint: config.chat.endpoint,
    method: (config.chat.method || "POST").toUpperCase(),
    messageField: config.chat.messageField || "message",
    contextField: config.chat.contextField || null,
    responseTextField: config.chat.responseTextField || "text",
    toolCallsField: config.chat.toolCallsField || "tool_calls",
    toolNameField: config.chat.toolNameField || "tool",
    toolParamsField: config.chat.toolParamsField || "parameters",
  };

  const tools = (config.tools || []).map((t) => ({
    name: t.name,
    description: t.description || "",
    parameters: t.parameters || {},
  }));

  const auth = config.auth || { type: "none" };
  const bridgePort = config.bridgePort || 4000;

  // --- Set up fetch interception for bridge mode ---
  _ensureFetchPatched();

  // Build the manifest
  const manifest = {
    sdk_version: "1.0.3",
    agent_name: config.name,
    description: config.description || "",
    agent_url: config.url,
    framework: "bridge",
    model: config.model || null,
    system_prompt: config.systemPrompt || null,
    tools,
    chat_endpoint: chat.endpoint,
    input_type: config.inputType || "text",
    output_format: config.outputFormat || "text",
    agent_type: config.agentType || "generic",
    request_format: {
      message_field: chat.messageField,
      context_field: chat.contextField,
    },
    response_format: {
      text_field: chat.responseTextField,
      tool_calls_field: chat.toolCallsField,
      tool_name_field: chat.toolNameField,
      tool_params_field: chat.toolParamsField,
    },
  };

  // --- Build auth headers ---
  function getAuthHeaders() {
    const headers = {};
    if (auth.type === "bearer") {
      headers[auth.header || "Authorization"] = `Bearer ${auth.token}`;
    } else if (auth.type === "api_key") {
      headers[auth.header || "X-API-Key"] = auth.token;
    } else if (auth.type === "basic") {
      headers["Authorization"] = `Basic ${Buffer.from(auth.token).toString("base64")}`;
    }
    return headers;
  }

  // --- Proxy: translate standardized request → agent's format → standardized response ---
  async function proxyChat(standardReq) {
    // Build request in the agent's format
    const agentBody = {};
    agentBody[chat.messageField] = standardReq.message || "";
    if (chat.contextField && standardReq.context) {
      agentBody[chat.contextField] = standardReq.context;
    }

    const agentUrl = config.url.replace(/\/$/, "") + chat.endpoint;
    const resp = await fetch(agentUrl, {
      method: chat.method,
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(agentBody),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Agent returned ${resp.status}: ${errText}`);
    }

    const traceId = resp.headers.get(TRACE_ID_RESPONSE_HEADER) || "";
    const observedToolCalls = decodeToolCallsHeader(resp.headers.get(TOOL_CALLS_RESPONSE_HEADER));
    const data = await resp.json();

    // Normalize response to standard format
    const text = data[chat.responseTextField] || "";
    const rawToolCalls = Array.isArray(data[chat.toolCallsField]) ? data[chat.toolCallsField] : [];
    const responseToolCalls = rawToolCalls.map((tc) =>
      normalizeObservedToolCall(
        tc?.[chat.toolNameField] || tc?.name || tc?.tool,
        tc?.[chat.toolParamsField] || tc?.parameters || tc?.args,
      ),
    );
    const toolCalls = responseToolCalls.length > 0 ? responseToolCalls : observedToolCalls;
    traceLinkDebugLog("configure.proxy_chat", {
      trace_id: traceId || null,
      response_tool_calls: responseToolCalls.length,
      observed_tool_calls: observedToolCalls.length,
      selected_source: responseToolCalls.length > 0 ? "response_body" : "observe_header",
      selected_tool_calls: toolCalls.length,
    });

    return {
      text,
      tool_calls: toolCalls,
      ...(traceId ? { trace_id: traceId } : {}),
    };
  }

  // --- Start the bridge HTTP server ---
  const server = http.createServer(async (req, res) => {
    // CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") {
      res.writeHead(200);
      res.end();
      return;
    }

    const url = req.url;

    // --- Manifest: everything the Go ReAct agent needs ---
    if (url === "/__tester__/manifest" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(manifest));
      return;
    }

    // --- Health ---
    if (url === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        status: "healthy",
        agent: config.name,
        model: config.model || "unknown",
        bridge: true,
      }));
      return;
    }

    // --- Tools ---
    if (url === "/tools" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(tools));
      return;
    }

    // --- Standardized chat: Go tester sends { message, context }, we proxy to agent ---
    if (url === "/chat" && req.method === "POST") {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", async () => {
        try {
          const parsed = JSON.parse(body);
          const result = await proxyChat(parsed);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(result));
        } catch (err) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ text: `Bridge error: ${err.message}`, tool_calls: [] }));
        }
      });
      return;
    }

    // --- 404 ---
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  server.listen(bridgePort, () => {
    console.log("");
    console.log("=== The Forge — Bridge Mode ===");
    console.log(`Agent:    ${config.name}`);
    console.log(`Target:   ${config.url}${chat.endpoint}`);
    console.log(`Bridge:   http://localhost:${bridgePort}`);
    console.log(`Manifest: http://localhost:${bridgePort}/__tester__/manifest`);
    console.log("");
    console.log(`Point The Forge at: http://localhost:${bridgePort}`);
    console.log("=============================");
    console.log("");
  });

  return server;
}

// ============================================================
// observe() — Production observability middleware
//
// Attaches to the user's existing Express app and captures every
// request/response on the chat endpoint. Ships traces to The Forge
// platform over HTTPS. No extra ports, no proxy — just middleware.
//
// Works with any Node.js framework: Express, Koa, Fastify, Hono, or raw http.Server.
//
// Usage (Express / Koa / Hono):
//   const { observe } = require('@forgeagent/sdk');
//   observe({ name: "My Agent", app, chatEndpoint: "/chat", platformUrl: "...", apiKey: "af_..." });
//   app.listen(3000);
//
// Usage (Fastify):
//   const { observe } = require('@forgeagent/sdk');
//   observe({ name: "My Agent", app: fastify, chatEndpoint: "/chat", platformUrl: "...", apiKey: "af_..." });
//   fastify.listen({ port: 3000 });
//
// Usage (raw http.Server):
//   const server = http.createServer(handler);
//   const { observe } = require('@forgeagent/sdk');
//   observe({ name: "My Agent", server, chatEndpoint: "/chat", platformUrl: "...", apiKey: "af_..." });
//   server.listen(3000);
//
// Usage (manual — Next.js, serverless, etc.):
//   const { instrument } = observe({ name: "My Agent", chatEndpoint: "/chat", platformUrl: "...", apiKey: "af_..." });
//   instrument(server); // call when you have access to the http.Server
// ============================================================

function observe(config) {
  if (!config.name) throw new Error("observe: config.name is required");
  if (!config.platformUrl) throw new Error("observe: config.platformUrl is required");
  if (!config.apiKey) {
    console.warn("[theforge] No apiKey provided — traces will be captured but NOT shipped.");
  }

  const agentName = config.name;
  const platformUrl = config.platformUrl.replace(/\/$/, "");
  const apiKey = config.apiKey;
  const chatEndpoint = config.chatEndpoint || "/chat";
  const captureInput = config.captureInput !== false;
  const captureOutput = config.captureOutput !== false;
  const batchSize = config.batchSize || 10;
  const flushIntervalMs = config.flushIntervalMs || 5000;

  // Save original fetch before monkey-patching (used by flushTraces + fetch interceptor)
  const _originalFetch = globalThis.fetch;

  // --- Trace buffer ---
  let traceBuffer = [];
  let flushTimer = null;

  function generateId() {
    return "tr-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  async function flushTraces() {
    if (traceBuffer.length === 0) return;
    if (!apiKey) { traceBuffer.length = 0; return; }

    const batch = traceBuffer.splice(0);
    console.log(`[theforge] Shipping ${batch.length} trace(s) to ${platformUrl}`);
    try {
      const resp = await _originalFetch(`${platformUrl}/api/v1/traces/ingest`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": apiKey,
        },
        body: JSON.stringify({ traces: batch }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        console.error(`[theforge] Failed to ship traces: ${resp.status} ${errText}`);
        if (traceBuffer.length < 500) {
          traceBuffer.unshift(...batch);
        }
      } else {
        const result = await resp.json().catch(() => ({}));
        console.log(`[theforge] Shipped ${result.ingested || 0} trace(s) successfully`);
      }
    } catch (err) {
      console.error(`[theforge] Error shipping traces: ${err.message}`);
      if (traceBuffer.length < 500) {
        traceBuffer.unshift(...batch);
      }
    }
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flushTraces();
    }, flushIntervalMs);
  }

  function pushTrace(trace) {
    traceBuffer.push(trace);
    console.log(`[theforge] Captured trace ${trace.trace_id} (${trace.latency_ms}ms, ${trace.status})`);
    if (traceBuffer.length >= batchSize) {
      flushTraces();
    } else {
      scheduleFlush();
    }
  }

  // --- Express/Connect middleware ---
  function middleware(req, res, next) {
    // Only instrument the chat endpoint
    if (req.path !== chatEndpoint && req.originalUrl !== chatEndpoint) {
      return next();
    }

    const startTime = Date.now();
    const traceId = generateId();
    const ctx = { traceId, spans: [], tokensIn: 0, tokensOut: 0, systemPrompt: "", spanStack: [] };

    // Capture request body
    const inputBody = captureInput ? JSON.stringify(req.body || {}) : "";

    // Intercept response
    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);
    let outputBody = "";
    let responseCaptured = false;

    function captureResponse(body) {
      if (responseCaptured) return;
      responseCaptured = true;

      if (captureOutput) {
        outputBody = typeof body === "string" ? body : JSON.stringify(body || "");
      }

      const latencyMs = Date.now() - startTime;
      const status = res.statusCode >= 400 ? "error" : "success";
      const observedToolCalls = collectToolCallsFromSpans(ctx.spans);

      if (!res.headersSent) {
        res.setHeader(TRACE_ID_RESPONSE_HEADER, traceId);
        if (observedToolCalls.length > 0) {
          res.setHeader(TOOL_CALLS_RESPONSE_HEADER, encodeToolCallsHeader(observedToolCalls));
        }
      }
      traceLinkDebugLog("observe.attach_response_headers", {
        trace_id: traceId,
        observed_tool_calls: observedToolCalls.length,
        tool_names: observedToolCalls.slice(0, 5).map((tc) => tc.tool),
      });

      pushTrace({
        trace_id: traceId,
        agent_name: agentName,
        session_id: req.headers["x-session-id"] || "",
        input: inputBody,
        output: outputBody,
        latency_ms: latencyMs,
        tokens_in: ctx.tokensIn || 0,
        tokens_out: ctx.tokensOut || 0,
        cost: 0,
        status,
        error: status === "error" ? outputBody.slice(0, 500) : "",
        spans: ctx.spans,
        metadata: {
          method: req.method,
          path: req.path,
          status_code: res.statusCode,
          user_agent: req.headers["user-agent"] || "",
        },
        tags: [],
        created_at: new Date(startTime).toISOString(),
      });
    }

    res.json = function (body) {
      captureResponse(body);
      return originalJson(body);
    };

    res.send = function (body) {
      captureResponse(body);
      return originalSend(body);
    };

    res.on("finish", () => {
      captureResponse("");
    });

    _traceCtx.run(ctx, () => next());
  }

  // --- Auto-instrument fetch: intercept all LLM API calls ---
  globalThis.fetch = async function (url, options) {
    const urlStr = typeof url === "string" ? url : url.toString();
    const isLLM = LLM_URL_PATTERNS.some((p) => p.test(urlStr));
    const ctx = _traceCtx.getStore();

    if (!isLLM || !ctx) {
      return _originalFetch(url, options);
    }

    const spanId = "sp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    const spanStart = Date.now();

    // Parse the request to extract model, messages, system prompt
    let model = "";
    let inputMessages = "";
    let toolDefs = [];
    let systemPrompt = "";
    try {
      const body = typeof options?.body === "string" ? JSON.parse(options.body) : options?.body;
      model = body?.model || "";
      const msgs = body?.messages || [];
      inputMessages = JSON.stringify(msgs);
      toolDefs = body?.tools || [];
      // Extract system prompt
      const sysMsg = msgs.find((m) => m.role === "system");
      if (sysMsg) systemPrompt = sysMsg.content || "";
      // Anthropic format: top-level system field
      if (!systemPrompt && body?.system) {
        systemPrompt = typeof body.system === "string" ? body.system : JSON.stringify(body.system);
      }
    } catch {}

    // Call the real fetch — read body ourselves and return a fresh Response
    let resp, respBody, error;
    try {
      resp = await _originalFetch(url, options);
      respBody = await resp.text();
    } catch (err) {
      error = err;
    }

    const spanEnd = Date.now();
    const spanLatency = spanEnd - spanStart;

    // Parse LLM response
    let outputText = "";
    let tokensIn = 0;
    let tokensOut = 0;
    let toolCalls = [];
    let spanStatus = error || (resp && !resp.ok) ? "error" : "success";

    if (respBody) {
      try {
        const parsed = JSON.parse(respBody);
        // OpenAI / OpenRouter format
        const choice = parsed.choices?.[0];
        if (choice) {
          outputText = choice.message?.content || "";
          if (choice.message?.tool_calls) {
            toolCalls = choice.message.tool_calls.map((tc) => ({
              tool: tc.function?.name || "unknown",
              parameters: typeof tc.function?.arguments === "string"
                ? JSON.parse(tc.function.arguments)
                : tc.function?.arguments || {},
            }));
          }
        }
        // Anthropic format
        if (parsed.content && Array.isArray(parsed.content)) {
          outputText = parsed.content.map(c => c.text || "").join("");
          toolCalls = parsed.content
            .filter(c => c.type === "tool_use")
            .map(c => ({ tool: c.name, parameters: c.input || {} }));
        }
        // Token usage
        if (parsed.usage) {
          tokensIn = parsed.usage.prompt_tokens || parsed.usage.input_tokens || 0;
          tokensOut = parsed.usage.completion_tokens || parsed.usage.output_tokens || 0;
        }
      } catch {}
    }

    // Build the LLM span
    const llmSpan = {
      span_id: spanId,
      trace_id: ctx.traceId,
      parent_id: ctx.spanStack[ctx.spanStack.length - 1] || "",
      type: "llm",
      name: model || "LLM",
      input: inputMessages,
      output: outputText || respBody || "",
      latency_ms: spanLatency,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      model: model,
      status: spanStatus,
      error: error ? error.message : "",
      metadata: {
        ...(systemPrompt ? { system_prompt: systemPrompt } : {}),
        ...(toolDefs.length > 0 ? { tool_count: toolDefs.length } : {}),
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      },
      started_at: new Date(spanStart).toISOString(),
      ended_at: new Date(spanEnd).toISOString(),
    };

    // Push span to the request context
    // Note: tool calls from the LLM response are stored in the span's metadata.
    // Actual tool execution spans should be created via startSpan("tool_name", "tool").
    ctx.spans.push(llmSpan);
    ctx.tokensIn += tokensIn;
    ctx.tokensOut += tokensOut;
    if (systemPrompt && !ctx.systemPrompt) ctx.systemPrompt = systemPrompt;

    if (error) throw error;
    // Return a new Response so the caller can still read the body
    return new Response(respBody, {
      status: resp.status,
      statusText: resp.statusText,
      headers: resp.headers,
    });
  };

  // --- Core request interceptor (framework-agnostic) ---
  // Works at the raw http.Server level — wraps request listeners to
  // inject AsyncLocalStorage context and capture input/output.
  function instrumentServer(server) {
    const listeners = server.listeners("request");
    server.removeAllListeners("request");
    server.on("request", (req, res) => {
      const url = req.url.split("?")[0];
      if (url !== chatEndpoint || req.method !== "POST") {
        for (const fn of listeners) fn.call(server, req, res);
        return;
      }

      const startTime = Date.now();
      const traceId = generateId();
      const ctx = { traceId, spans: [], tokensIn: 0, tokensOut: 0, systemPrompt: "", spanStack: [] };

      // Collect request body chunks
      const originalOn = req.on.bind(req);
      const chunks = [];
      req.on = function (event, cb) {
        if (event === "data") {
          return originalOn("data", (chunk) => { chunks.push(chunk); cb(chunk); });
        }
        return originalOn(event, cb);
      };

      // Intercept response end
      const originalEnd = res.end.bind(res);
      let outputBody = "";
      res.end = function (chunk, encoding) {
        if (chunk) outputBody += typeof chunk === "string" ? chunk : chunk.toString();

        const inputBody = captureInput ? Buffer.concat(chunks.map(c => typeof c === "string" ? Buffer.from(c) : c)).toString() : "";
        const latencyMs = Date.now() - startTime;
        const status = res.statusCode >= 400 ? "error" : "success";

        const realTokensIn = ctx.tokensIn || Math.ceil((inputBody || "").length / 4);
        const realTokensOut = ctx.tokensOut || Math.ceil((outputBody || "").length / 4);
        const observedToolCalls = collectToolCallsFromSpans(ctx.spans);

        if (!res.headersSent) {
          res.setHeader(TRACE_ID_RESPONSE_HEADER, traceId);
          if (observedToolCalls.length > 0) {
            res.setHeader(TOOL_CALLS_RESPONSE_HEADER, encodeToolCallsHeader(observedToolCalls));
          }
        }

        pushTrace({
          trace_id: traceId,
          agent_name: agentName,
          session_id: req.headers["x-session-id"] || "",
          input: inputBody,
          output: captureOutput ? outputBody : "",
          latency_ms: latencyMs,
          tokens_in: realTokensIn,
          tokens_out: realTokensOut,
          cost: 0,
          status,
          error: status === "error" ? outputBody.slice(0, 500) : "",
          spans: ctx.spans,
          metadata: {
            http_method: req.method,
            http_route: url,
            http_status_code: res.statusCode,
            content_type: req.headers["content-type"] || "",
            user_agent: req.headers["user-agent"] || "",
            host: req.headers["host"] || "",
            ...(ctx.systemPrompt ? { system_prompt: ctx.systemPrompt } : {}),
          },
          tags: [],
          created_at: new Date(startTime).toISOString(),
        });

        return originalEnd(chunk, encoding);
      };

      // Run handler inside AsyncLocalStorage so LLM fetch calls find this context
      _traceCtx.run(ctx, () => {
        for (const fn of listeners) fn.call(server, req, res);
      });
    });
    console.log(`[theforge] Instrumented server for ${chatEndpoint}`);
  }

  // --- Attach to the user's framework ---
  //
  // Supported:
  //   1. config.app  (Express, Koa, Hono, etc.) — wraps app.listen()
  //   2. config.server (raw http.Server)         — instruments directly
  //   3. config.app  (Fastify)                   — wraps app.listen() + async support
  //
  // All work by intercepting at the http.Server level, so LLM provider
  // doesn't matter and the framework doesn't matter.

  let attached = false;

  // (1) Raw http.Server passed directly
  if (config.server) {
    if (config.server.listening) {
      instrumentServer(config.server);
    } else {
      config.server.on("listening", () => instrumentServer(config.server));
    }
    attached = true;
  }

  // (2) Framework app with a .listen() method (Express, Koa, Hono, Fastify, etc.)
  if (!attached && config.app && typeof config.app.listen === "function") {
    const isFastify = typeof config.app.addHook === "function" && typeof config.app.ready === "function";

    if (isFastify) {
      // Fastify: .listen() returns a Promise; the underlying http.Server is at .server
      const origListen = config.app.listen.bind(config.app);
      config.app.listen = function (...args) {
        const result = origListen(...args);
        // Fastify .listen() returns a Promise
        if (result && typeof result.then === "function") {
          result.then(() => instrumentServer(config.app.server));
        } else {
          // Fallback for Fastify v3 style (returns the server)
          const srv = config.app.server || result;
          if (srv) instrumentServer(srv);
        }
        return result;
      };
    } else {
      // Express, Koa, Hono, or any framework where .listen() returns http.Server
      const origListen = config.app.listen.bind(config.app);
      config.app.listen = function (...args) {
        const server = origListen(...args);
        instrumentServer(server);
        return server;
      };
    }
    attached = true;
  }

  // (3) Next.js / Serverless — user can call instrument(server) manually later
  if (!attached) {
    console.warn("[theforge] No app or server provided. Use the returned instrument(server) function to attach manually.");
  }

  if (attached) {
    console.log("");
    console.log("=== The Forge — Observe Mode ===");
    console.log(`Agent:     ${agentName}`);
    console.log(`Endpoint:  ${chatEndpoint}`);
    console.log(`Platform:  ${platformUrl}`);
    console.log(`Traces will be shipped automatically.`);
    console.log("================================");
    console.log("");
  }

  // Wire up shared state so module-level trace() and getPrompt() can work
  _state.agentName = agentName;
  _state.pushTrace = pushTrace;
  _state.platformUrl = platformUrl;
  _state.apiKey = apiKey;
  _state._originalFetch = _originalFetch;

  // Flush on process exit
  process.on("beforeExit", () => flushTraces());
  process.on("SIGINT", () => { flushTraces(); process.exit(0); });
  process.on("SIGTERM", () => { flushTraces(); process.exit(0); });

  return { trace, SpanType, startSpan, withSpan, getActiveSpan, getPrompt, middleware, instrument: instrumentServer, flush: flushTraces };
}

/**
 * getPrompt(slug, variables?) — Fetch the active prompt version from the platform.
 *
 * Must call observe() first so platformUrl and apiKey are set.
 *
 *   const { getPrompt } = require('@forgeagent/sdk');
 *   // after observe() has been called:
 *   const prompt = await getPrompt("my-agent-prompt", { user_name: "Alice" });
 */
async function getPrompt(slug, variables = {}) {
  const pUrl = _state.platformUrl;
  const key = _state.apiKey;
  const fetchFn = _state._originalFetch || globalThis.fetch;
  if (!pUrl || !key) throw new Error("getPrompt: call observe() first to set platformUrl and apiKey");
  const resp = await fetchFn(`${pUrl}/api/v1/prompts/resolve?slug=${encodeURIComponent(slug)}`, {
    headers: { "X-API-Key": key },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`getPrompt failed: ${text || resp.status}`);
  }
  const data = await resp.json();
  let content = data.content || "";
  for (const [k, v] of Object.entries(variables)) {
    content = content.replaceAll(`{{${k}}}`, String(v));
  }
  return content;
}

// Wire up guard module with shared state
const guardSdk = require("./guard");
guardSdk._setStateGetter(() => ({
  platformUrl: _state.platformUrl,
  apiKey: _state.apiKey,
  originalFetch: _state._originalFetch,
  agentName: _state.agentName,
}));

module.exports = {
  configure,
  observe,
  trace,
  SpanType,
  startSpan,
  withSpan,
  getActiveSpan,
  getPrompt,
  guard: guardSdk.guard,
  GuardError: guardSdk.GuardError,
  GuardBlockedError: guardSdk.GuardBlockedError,
  GuardRejectedError: guardSdk.GuardRejectedError,
  GuardTimeoutError: guardSdk.GuardTimeoutError,
  fileToBase64: evalSdk.fileToBase64,
  evaluate: evalSdk.evaluate,
  ...evalSdk,
};
