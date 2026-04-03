/**
 * TheForge Guard — Human-in-the-loop approval for AI agent outputs.
 *
 * Usage:
 *   const { guard } = require("@forgeagent/sdk");
 *
 *   const generateReport = guard(async function generateReport(query, contextDoc) {
 *     const resp = await openai.chat.completions.create({ ... });
 *     return resp.choices[0].message.content;
 *   }, {
 *     check: "hallucination",
 *     threshold: 0.5,
 *     action: "approve",
 *     timeout: 300,
 *     grounding: ["contextDoc"],
 *   });
 */

"use strict";

// ---------------------------------------------------------------------------
// Exceptions
// ---------------------------------------------------------------------------

class GuardError extends Error {
  constructor(message) {
    super(message);
    this.name = "GuardError";
  }
}

class GuardBlockedError extends GuardError {
  constructor(checkType, score, threshold, reasoning = "") {
    super(
      `Guard blocked: ${checkType} score ${score.toFixed(2)} exceeds threshold ${threshold.toFixed(2)}. ${reasoning}`
    );
    this.name = "GuardBlockedError";
    this.checkType = checkType;
    this.score = score;
    this.threshold = threshold;
    this.reasoning = reasoning;
  }
}

class GuardRejectedError extends GuardError {
  constructor(feedback = "") {
    super(`Guard approval rejected. ${feedback}`);
    this.name = "GuardRejectedError";
    this.feedback = feedback;
  }
}

class GuardTimeoutError extends GuardError {
  constructor(timeoutSec) {
    super(`Guard approval timed out after ${timeoutSec}s with no response.`);
    this.name = "GuardTimeoutError";
    this.timeoutSec = timeoutSec;
  }
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

let _getState = null;

function _setStateGetter(fn) {
  _getState = fn;
}

function _getConfig() {
  if (!_getState) {
    throw new GuardError("guard: internal error — state getter not set. Call observe() first.");
  }
  const state = _getState();
  if (!state.platformUrl || !state.apiKey) {
    throw new GuardError("guard: observe() must be called first to set platformUrl and apiKey");
  }
  return state;
}

async function _httpPost(path, body) {
  const { platformUrl, apiKey, originalFetch } = _getConfig();
  const fetchFn = originalFetch || globalThis.fetch;
  const url = `${platformUrl}${path}`;

  const resp = await fetchFn(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new GuardError(`guard HTTP error ${resp.status}: ${text}`);
  }
  return resp.json();
}

async function _httpGet(path) {
  const { platformUrl, apiKey, originalFetch } = _getConfig();
  const fetchFn = originalFetch || globalThis.fetch;
  const url = `${platformUrl}${path}`;

  const resp = await fetchFn(url, {
    headers: { "X-API-Key": apiKey },
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new GuardError(`guard HTTP error ${resp.status}: ${text}`);
  }
  return resp.json();
}

// ---------------------------------------------------------------------------
// Grounding extraction
// ---------------------------------------------------------------------------

function _extractGrounding(fn, args, groundingParams) {
  if (!groundingParams || groundingParams.length === 0) return {};

  // Try to get parameter names from function source
  const paramNames = _getFunctionParams(fn);
  const result = {};

  for (const name of groundingParams) {
    const idx = paramNames.indexOf(name);
    if (idx >= 0 && idx < args.length) {
      result[name] = typeof args[idx] === "string" ? args[idx] : JSON.stringify(args[idx]);
    }
  }

  return result;
}

function _getFunctionParams(fn) {
  const src = fn.toString();
  const match = src.match(/^(?:async\s+)?function\s*\w*\s*\(([^)]*)\)/);
  if (match) {
    return match[1].split(",").map((p) => p.trim().replace(/\s*=.*$/, ""));
  }
  // Arrow function
  const arrowMatch = src.match(/^\(?([^)=]*)\)?\s*=>/);
  if (arrowMatch) {
    return arrowMatch[1].split(",").map((p) => p.trim().replace(/\s*=.*$/, ""));
  }
  return [];
}

function _serializeInput(fn, args) {
  const paramNames = _getFunctionParams(fn);
  const obj = {};
  for (let i = 0; i < args.length; i++) {
    const key = i < paramNames.length ? paramNames[i] : `arg${i}`;
    obj[key] = args[i];
  }
  try {
    return JSON.stringify(obj);
  } catch {
    return String(obj);
  }
}

// ---------------------------------------------------------------------------
// Core guard logic
// ---------------------------------------------------------------------------

async function _evaluate(inputStr, outputStr, grounding, checkType, agentName, functionName) {
  const resp = await _httpPost("/api/v1/guard/evaluate", {
    input: inputStr,
    output: outputStr,
    grounding,
    check_type: checkType,
    agent_name: agentName,
    function_name: functionName,
  });
  return { score: resp.score || 0.9, reasoning: resp.reasoning || "" };
}

async function _requestApproval(inputStr, outputStr, grounding, checkType, score, threshold, reasoning, agentName, functionName, timeoutSec) {
  const resp = await _httpPost("/api/v1/guard/approve", {
    input: inputStr,
    output: outputStr,
    grounding,
    check_type: checkType,
    score,
    threshold,
    reasoning,
    agent_name: agentName,
    function_name: functionName,
    timeout_sec: timeoutSec,
  });
  return resp.approval_id;
}

async function _waitForApproval(approvalId, timeoutSec, pollInterval) {
  const deadline = Date.now() + timeoutSec * 1000;

  while (Date.now() < deadline) {
    const result = await _httpGet(`/api/v1/guard/${approvalId}/status`);
    if (result.status !== "pending") {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, pollInterval * 1000));
  }

  return { status: "timeout" };
}

function _processDecision(decision, output, timeoutSec) {
  if (decision.status === "approved") {
    if (decision.edited_output) return decision.edited_output;
    return output;
  } else if (decision.status === "rejected") {
    throw new GuardRejectedError(decision.feedback || "");
  } else if (decision.status === "timeout") {
    throw new GuardTimeoutError(timeoutSec);
  } else {
    throw new GuardError(`Unexpected guard status: ${decision.status}`);
  }
}

// ---------------------------------------------------------------------------
// guard() wrapper
// ---------------------------------------------------------------------------

/**
 * Internal builder that wraps an async function with guard evaluation
 * and optional human approval.
 */
function _buildGuardWrapper(fn, opts = {}) {
  const checkType = opts.check || "hallucination";
  const threshold = opts.threshold !== undefined ? opts.threshold : 0.5;
  const action = opts.action || "approve";
  const timeoutSec = opts.timeout || 300;
  const groundingParams = opts.grounding || null;
  const pollInterval = opts.pollInterval || 2.0;
  const funcName = fn.name || "anonymous";

  const wrapped = async function (...args) {
    // 1. Execute the function
    const result = await fn.apply(this, args);

    // 2. Extract context
    const inputStr = _serializeInput(fn, args);
    const groundingCtx = _extractGrounding(fn, args, groundingParams);
    const outputStr = typeof result === "string" ? result : JSON.stringify(result);

    // Get agent name from state if available
    let agentName = "";
    try {
      if (_getState) {
        const state = _getState();
        agentName = state.agentName || "";
      }
    } catch {}

    // 3. Evaluate
    const { score, reasoning } = await _evaluate(
      inputStr, outputStr, groundingCtx, checkType, agentName, funcName
    );

    // 4. Check threshold
    if (score <= threshold) {
      return result;
    }

    // 5. Handle based on action
    if (action === "log") {
      console.warn(`[guard] ${funcName}: ${checkType} score ${score.toFixed(2)} > ${threshold.toFixed(2)}: ${reasoning}`);
      return result;
    }

    if (action === "block") {
      throw new GuardBlockedError(checkType, score, threshold, reasoning);
    }

    // action === "approve"
    const approvalId = await _requestApproval(
      inputStr, outputStr, groundingCtx, checkType, score, threshold,
      reasoning, agentName, funcName, timeoutSec
    );
    console.log(`[guard] Approval requested: ${approvalId}. Waiting for human response...`);

    const decision = await _waitForApproval(approvalId, timeoutSec, pollInterval);
    return _processDecision(decision, result, timeoutSec);
  };

  // Preserve function name for debugging
  Object.defineProperty(wrapped, "name", { value: funcName, configurable: true });

  return wrapped;
}

/**
 * guard() supports both styles:
 * 1) Direct wrapper: guard(fn, opts)
 * 2) Decorator factory: guard(opts)(fn)
 */
function guard(fnOrOpts, maybeOpts = {}) {
  if (typeof fnOrOpts === "function") {
    return _buildGuardWrapper(fnOrOpts, maybeOpts);
  }

  const opts = fnOrOpts || {};
  return function guardDecorator(fn) {
    if (typeof fn !== "function") {
      throw new GuardError("guard decorator expects a function");
    }
    return _buildGuardWrapper(fn, opts);
  };
}

module.exports = {
  guard,
  GuardError,
  GuardBlockedError,
  GuardRejectedError,
  GuardTimeoutError,
  _setStateGetter,
};
