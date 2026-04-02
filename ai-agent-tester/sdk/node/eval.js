"use strict";
const fs = require("fs");

function toText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function fileToBase64(filePath, mimeType = "application/octet-stream") {
  const data = fs.readFileSync(filePath);
  return `data:${mimeType};base64,${data.toString("base64")}`;
}

function tokenize(value) {
  return toText(value).toLowerCase().match(/[a-z0-9_]+/g) || [];
}

function normalizeTestCase(testCase) {
  if (testCase.inputs || testCase.expectations) {
    if (testCase.inputs && typeof testCase.inputs !== "object") {
      throw new Error("testCase.inputs must be an object");
    }
    if (testCase.expectations && typeof testCase.expectations !== "object") {
      throw new Error("testCase.expectations must be an object");
    }
    return {
      name: testCase.name || "",
      tags: testCase.tags || {},
      inputs: testCase.inputs || {},
      expectations: testCase.expectations || {},
    };
  }

  if (Object.prototype.hasOwnProperty.call(testCase, "input") || Object.prototype.hasOwnProperty.call(testCase, "expected_output")) {
    const inputs = typeof testCase.input === "object" && testCase.input !== null ? testCase.input : { input: testCase.input || "" };
    const expectations =
      typeof testCase.expected_output === "object" && testCase.expected_output !== null
        ? testCase.expected_output
        : { expected_output: testCase.expected_output || "" };
    return { name: testCase.name || "", tags: testCase.tags || {}, inputs, expectations };
  }

  throw new Error("test case must contain either inputs/expectations or input/expected_output");
}

function normalizeDataset(testCases) {
  return (testCases || []).map(normalizeTestCase);
}

function expectationTarget(expectations) {
  const keys = ["output", "expected_output", "answer", "expected"];
  for (const key of keys) {
    if (expectations && Object.prototype.hasOwnProperty.call(expectations, key)) {
      return expectations[key];
    }
  }
  return expectations || {};
}

function dictPaths(value, prefix = "") {
  const out = new Set();
  if (Array.isArray(value)) {
    value.forEach((child, i) => {
      const path = `${prefix}[${i}]`;
      out.add(path);
      dictPaths(child, path).forEach((p) => out.add(p));
    });
    return out;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([k, child]) => {
      const path = prefix ? `${prefix}.${k}` : k;
      out.add(path);
      dictPaths(child, path).forEach((p) => out.add(p));
    });
  }
  return out;
}

function scoreExactMatch(output, expectations, threshold = 1.0) {
  const out = toText(output).trim();
  const exp = toText(expectationTarget(expectations)).trim();
  const score = out === exp ? 1.0 : 0.0;
  return { pass: score >= threshold, score, reason: "exact string/object match" };
}

function scoreContains(output, expectations, threshold = 1.0) {
  const out = toText(output).toLowerCase();
  const exp = toText(expectationTarget(expectations)).toLowerCase();
  const score = exp && out.includes(exp) ? 1.0 : 0.0;
  return { pass: score >= threshold, score, reason: "expected content appears in output" };
}

function scorePrecisionRecallF1(output, expectations, threshold = 0.6) {
  const predTokens = tokenize(output);
  const expTokens = tokenize(expectationTarget(expectations));

  if (predTokens.length === 0 && expTokens.length === 0) {
    return { pass: true, score: 1.0, reason: "both output and expectation are empty", precision: 1.0, recall: 1.0, f1: 1.0 };
  }
  if (predTokens.length === 0 || expTokens.length === 0) {
    return { pass: false, score: 0.0, reason: "one side is empty", precision: 0.0, recall: 0.0, f1: 0.0 };
  }

  const predSet = new Set(predTokens);
  const expSet = new Set(expTokens);
  let overlap = 0;
  for (const tok of predSet) {
    if (expSet.has(tok)) overlap += 1;
  }
  const precision = overlap / Math.max(predSet.size, 1);
  const recall = overlap / Math.max(expSet.size, 1);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { pass: f1 >= threshold, score: f1, reason: "token-level Precision/Recall/F1", precision, recall, f1 };
}

function scoreJsonStructuralMatch(output, expectations, threshold = 0.7) {
  const target = expectationTarget(expectations);
  if (!(output && typeof output === "object") || !(target && typeof target === "object")) {
    return { pass: false, score: 0.0, reason: "structural scorer requires object/array output and expectation" };
  }

  const outPaths = dictPaths(output);
  const expPaths = dictPaths(target);
  if (outPaths.size === 0 && expPaths.size === 0) return { pass: true, score: 1.0, reason: "both structures are empty" };
  if (outPaths.size === 0 || expPaths.size === 0) return { pass: false, score: 0.0, reason: "one structure is empty" };

  let overlap = 0;
  for (const p of outPaths) {
    if (expPaths.has(p)) overlap += 1;
  }
  const score = overlap / expPaths.size;
  return { pass: score >= threshold, score, reason: "path/key structural overlap" };
}

function cosineDense(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return 0.0;
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    const x = Number(a[i] || 0);
    const y = Number(b[i] || 0);
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0.0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function scoreCosineSimilarity(output, expectations, threshold = 0.75) {
  const target = expectationTarget(expectations);

  if (Array.isArray(output) && Array.isArray(target) && output.length > 0 && target.length > 0) {
    const isNumeric = output.every((v) => typeof v === "number") && target.every((v) => typeof v === "number");
    if (isNumeric) {
      const score = cosineDense(output, target);
      return { pass: score >= threshold, score, reason: "cosine similarity over numeric vectors" };
    }
  }

  const aTokens = tokenize(output);
  const bTokens = tokenize(target);
  const vocab = [...new Set([...aTokens, ...bTokens])];
  if (vocab.length === 0) return { pass: true, score: 1.0, reason: "both texts are empty" };

  const countVec = (tokens) => {
    const counts = new Map();
    for (const tok of tokens) counts.set(tok, (counts.get(tok) || 0) + 1);
    return vocab.map((tok) => counts.get(tok) || 0);
  };

  const score = cosineDense(countVec(aTokens), countVec(bTokens));
  return { pass: score >= threshold, score, reason: "cosine similarity over bag-of-words vectors" };
}

const DEFAULT_SCORERS = {
  exact_match: scoreExactMatch,
  contains: scoreContains,
  precision_recall_f1: scorePrecisionRecallF1,
  json_structural_match: scoreJsonStructuralMatch,
  cosine_similarity: scoreCosineSimilarity,
};

async function callAgentHttp(agentUrl, inputs, opts = {}) {
  const endpoint = opts.endpoint || "/chat";
  const method = (opts.method || "POST").toUpperCase();
  const messageField = opts.messageField || "message";
  const responseTextField = opts.responseTextField || "text";
  const timeoutMs = opts.timeoutMs || 30000;
  const headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});

  const payload = Object.assign({}, inputs || {});
  if (Object.prototype.hasOwnProperty.call(payload, "input") && !Object.prototype.hasOwnProperty.call(payload, messageField)) {
    payload[messageField] = payload.input;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${String(agentUrl).replace(/\/$/, "")}${endpoint}`, {
      method,
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const raw = await resp.text();
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${raw}`);
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Object.prototype.hasOwnProperty.call(parsed, responseTextField)) {
        return parsed[responseTextField];
      }
      return parsed;
    } catch {
      return raw;
    }
  } finally {
    clearTimeout(timer);
  }
}

async function runEvalDataset(dataset, opts = {}) {
  if (!dataset || typeof dataset !== "object") throw new Error("dataset is required");
  if (typeof opts.agentFn !== "function") throw new Error("opts.agentFn(inputs) is required");

  const normalizedCases = normalizeDataset(dataset.test_cases || dataset.testCases || []);
  const scorerNames = opts.scorers || ["precision_recall_f1", "cosine_similarity", "json_structural_match"];
  const thresholds = opts.thresholds || {};
  const scorerRegistry = Object.assign({}, DEFAULT_SCORERS, opts.customScorers || {});
  const failFast = Boolean(opts.failFast);

  const results = [];
  const summaryAcc = {};
  const startTs = Date.now();

  for (let i = 0; i < normalizedCases.length; i += 1) {
    const tc = normalizedCases[i];
    const caseStart = Date.now();
    let state = "ok";
    let error = "";
    let output = null;

    try {
      output = await opts.agentFn(tc.inputs);
    } catch (err) {
      state = "error";
      error = err && err.message ? err.message : String(err);
    }

    const assessments = {};
    for (const scorerName of scorerNames) {
      const scorer = scorerRegistry[scorerName];
      if (!scorer) {
        assessments[scorerName] = { pass: false, score: 0.0, reason: `unknown scorer: ${scorerName}` };
        continue;
      }
      if (state === "error") {
        assessments[scorerName] = { pass: false, score: 0.0, reason: "agent call failed" };
        continue;
      }
      const threshold = Object.prototype.hasOwnProperty.call(thresholds, scorerName) ? thresholds[scorerName] : 0.5;
      try {
        assessments[scorerName] = scorer(output, tc.expectations, threshold);
      } catch (err) {
        assessments[scorerName] = { pass: false, score: 0.0, reason: `scorer error: ${err && err.message ? err.message : String(err)}` };
      }

      if (!summaryAcc[scorerName]) summaryAcc[scorerName] = { sum: 0, passCount: 0, count: 0 };
      summaryAcc[scorerName].sum += Number(assessments[scorerName].score || 0);
      summaryAcc[scorerName].passCount += assessments[scorerName].pass ? 1 : 0;
      summaryAcc[scorerName].count += 1;
    }

    results.push({
      index: i,
      name: tc.name || `Test Case ${i + 1}`,
      inputs: tc.inputs,
      expectations: tc.expectations,
      output,
      state,
      error,
      latency_ms: Date.now() - caseStart,
      assessments,
    });

    if (failFast && state === "error") break;
  }

  const summary = {};
  for (const [name, acc] of Object.entries(summaryAcc)) {
    const count = Math.max(acc.count, 1);
    summary[name] = {
      avg_score: acc.sum / count,
      pass_rate: acc.passCount / count,
      pass_count: acc.passCount,
      total: acc.count,
    };
  }

  return {
    type: "local_eval_run",
    dataset_name: dataset.name || "dataset",
    description: dataset.description || "",
    started_at: new Date(startTs).toISOString(),
    duration_ms: Date.now() - startTs,
    scorers: scorerNames,
    results,
    summary,
  };
}

class EvalAPIClient {
  constructor(platformUrl, apiKey) {
    this.platformUrl = String(platformUrl || "").replace(/\/$/, "");
    this.apiKey = apiKey || "";
  }

  async _request(method, path, payload) {
    const resp = await fetch(`${this.platformUrl}${path}`, {
      method: method.toUpperCase(),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const raw = await resp.text();
    if (!resp.ok) throw new Error(`API ${method} ${path} failed: ${resp.status} ${raw}`);
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return raw;
    }
  }

  _toPlatformCase(testCase) {
    const normalized = normalizeTestCase(testCase);
    const inputs = normalized.inputs;
    const expectations = normalized.expectations;
    const inputVal = inputs.message || inputs.input || inputs.question || inputs;
    const expectedVal = expectations.expected_output || expectations.output || expectations.answer || toText(expectations);
    // Preserve non-string inputs (e.g. multimodal arrays) — only stringify plain objects
    const inputForApi = (typeof inputVal === "string" || Array.isArray(inputVal)) ? inputVal : toText(inputVal);
    return {
      input: inputForApi,
      expected_output: toText(expectedVal),
      context: JSON.stringify({ inputs, expectations }),
    };
  }

  _fromPlatformCase(testCase) {
    if (testCase && typeof testCase.context === "string" && testCase.context) {
      try {
        const parsed = JSON.parse(testCase.context);
        if (parsed && parsed.inputs && parsed.expectations) {
          return normalizeTestCase(parsed);
        }
      } catch {}
    }
    return normalizeTestCase(testCase);
  }

  async listEvalDatasets() {
    const out = await this._request("GET", "/api/v1/eval/datasets");
    return Array.isArray(out) ? out : [];
  }

  async getEvalDataset(datasetId) {
    const out = await this._request("GET", `/api/v1/eval/datasets/${datasetId}`);
    if (out && typeof out === "object") {
      out.test_cases = (out.test_cases || []).map((tc) => this._fromPlatformCase(tc));
    }
    return out;
  }

  async createEvalDataset(name, testCases, description = "") {
    const out = await this._request("POST", "/api/v1/eval/datasets", {
      name,
      description,
      test_cases: (testCases || []).map((tc) => this._toPlatformCase(tc)),
    });
    if (out && typeof out === "object") {
      out.test_cases = (out.test_cases || []).map((tc) => this._fromPlatformCase(tc));
    }
    return out;
  }

  async deleteEvalDataset(datasetId) {
    await this._request("DELETE", `/api/v1/eval/datasets/${datasetId}`);
  }

  async runEvalDataset(datasetId, agentUrl, agentName = "", scorers = ["exact_match", "contains", "no_error"], opts = {}) {
    return this._request("POST", `/api/v1/eval/datasets/${datasetId}/run`, {
      agent_url: agentUrl,
      agent_name: agentName,
      endpoint: opts.endpoint || "/chat",
      scorers,
      delivery_mode: opts.deliveryMode || "json",
      sync_directory: opts.syncDirectory || "",
      message_field: opts.messageField || "message",
      response_text_field: opts.responseTextField || "text"
    });
  }
}

async function evaluate(config) {
  const { experiment, agent, evaluation = {}, data } = config;
  const platformUrl = process.env.THEFORGE_URL || "http://localhost:8080";
  const apiKey = process.env.THEFORGE_API_KEY || "af_dev";
  const client = new EvalAPIClient(platformUrl, apiKey);

  function scanFiles(obj) {
    if (typeof obj === "string") {
      if (obj.startsWith("@file:")) {
        const filePath = obj.substring(6);
        const ext = filePath.split('.').pop().toLowerCase();
        let mimeType = "application/octet-stream";
        if (ext === 'pdf') mimeType = "application/pdf";
        else if (ext === 'png') mimeType = "image/png";
        else if (ext === 'jpeg' || ext === 'jpg') mimeType = "image/jpeg";
        else if (ext === 'csv') mimeType = "text/csv";
        return fileToBase64(filePath, mimeType);
      }
      return obj;
    }
    if (Array.isArray(obj)) return obj.map(scanFiles);
    if (obj !== null && typeof obj === "object") {
      const processed = {};
      for (const [k, v] of Object.entries(obj)) {
        processed[k] = scanFiles(v);
      }
      return processed;
    }
    return obj;
  }

  console.log(`\n[eval] Processing ${data.length} test cases (auto-detecting files)...`);
  const processedData = scanFiles(data);
  
  console.log(`[eval] Storing dataset in tracker: "${experiment}"...`);
  const ds = await client.createEvalDataset(experiment, processedData);

  const scorers = evaluation.scorers || ["exact_match", "contains"];
  const endpoint = agent.endpoint || "/chat";
  console.log(`[eval] Executing evaluation against ${agent.name} at ${agent.url}${endpoint}...`);
  
  return await client.runEvalDataset(ds.id, agent.url, agent.name, scorers, {
    endpoint: endpoint,
    deliveryMode: evaluation.deliveryMode || "json",
    syncDirectory: evaluation.syncDirectory || "",
    messageField: evaluation.messageField || "message",
    responseTextField: evaluation.responseTextField || "text"
  });
}

module.exports = {
  normalizeTestCase,
  normalizeDataset,
  scoreExactMatch,
  scoreContains,
  scorePrecisionRecallF1,
  scoreJsonStructuralMatch,
  scoreCosineSimilarity,
  callAgentHttp,
  runEvalDataset,
  EvalAPIClient,
  fileToBase64,
  evaluate,
};

