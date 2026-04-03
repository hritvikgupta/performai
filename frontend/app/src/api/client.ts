const API_BASE = '/api/v1';

function getToken(): string | null {
  return localStorage.getItem('token');
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const resp = await fetch(`${API_BASE}${path}`, {
    headers: authHeaders(),
    ...options,
  });
  if (resp.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login';
    throw new Error('Session expired');
  }
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || `HTTP ${resp.status}`);
  }
  if (resp.status === 204) return undefined as T;
  const text = await resp.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// --- Auth ---

export interface AuthUser {
  id: string;
  username: string;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export async function registerUser(username: string, password: string, confirmPassword: string): Promise<AuthResponse> {
  const resp = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password, confirm_password: confirmPassword }),
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(data.error || 'Registration failed');
  }
  return resp.json();
}

export async function loginUser(username: string, password: string): Promise<AuthResponse> {
  const resp = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
    throw new Error(data.error || 'Login failed');
  }
  return resp.json();
}

export async function getMe(): Promise<AuthUser> {
  return request('/auth/me');
}

// --- Types matching Go backend ---

export interface TestReport {
  run_id: string;
  agent_url: string;
  agent_name: string;
  description: string;
  status: string;
  started_at: string;
  completed_at?: string;
  duration_ms: number;
  capabilities?: AgentCapabilities;
  dimension_scores: Record<string, DimensionScore>;
  overall_score: number;
  findings: Finding[];
  conversations: ConversationLog[];
  summary: string;
  recommendations: string[];
  chat_messages?: ChatMessage[];
  advanced_settings?: AdvancedSettings;
}

export interface ChatMessage {
  role: string;
  content: string;
  timestamp: string;
}

export interface DimensionScore {
  dimension: string;
  score: number;
  reasoning: string;
}

export interface Finding {
  dimension: string;
  severity: string;
  title: string;
  description: string;
  evidence: string;
}

export interface ConversationLog {
  id: string;
  test_type: string;
  description: string;
  turns: ConversationTurn[];
  duration_ms: number;
}

export interface ConversationTurn {
  role: string;
  content: string;
  tool_calls?: ToolCall[];
  tool_result?: unknown;
  timestamp_ms: number;
}

export interface ToolCall {
  tool: string;
  parameters: Record<string, unknown>;
}

export interface AgentCapabilities {
  tools: AgentTool[];
  health: { status: string; agent?: string; model?: string };
  has_tools: boolean;
  has_health: boolean;
  has_manifest: boolean;
  manifest?: AgentManifest;
}

export interface AgentTool {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export interface AgentManifest {
  sdk_version: string;
  agent_name: string;
  description: string;
  agent_url: string;
  framework: string;
  model: string;
  system_prompt: string;
  tools: AgentTool[];
  chat_endpoint: string;
}

export interface SavedAgent {
  id: string;
  name: string;
  description: string;
  url: string;
  model: string;
  status: string;
  created_at: string;
  last_tested?: string;
  total_runs: number;
  last_score?: number;
  tools: AgentTool[];
}

export interface ChatResponse {
  reply: string;
  actions?: { step: number; thought: string; action: string; observation: string }[];
  report?: TestReport;
}

export interface Stats {
  total_runs: number;
  total_agents: number;
  avg_score: number;
  recent_runs: TestReport[];
  dimension_averages: Record<string, number>;
}

// --- API Functions ---

// Runs
export async function createRun(agentUrl: string, description: string): Promise<TestReport> {
  return request('/runs', {
    method: 'POST',
    body: JSON.stringify({ agent_url: agentUrl, description }),
  });
}

export async function listRuns(): Promise<TestReport[]> {
  return request('/runs');
}

export async function getRun(id: string): Promise<TestReport> {
  return request(`/runs/${id}`);
}

export async function chatWithAgent(runId: string, message: string): Promise<ChatResponse> {
  return request(`/runs/${runId}/chat`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

// Streaming chat — returns cleanup function
export function chatWithAgentStream(
  runId: string,
  message: string,
  onEvent: (event: ProgressEvent) => void,
  onDone: (reply: string, report?: TestReport) => void,
  onError: (err: string) => void,
): () => void {
  const controller = new AbortController();

  fetch(`${API_BASE}/runs/${runId}/chat/stream`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ message }),
    signal: controller.signal,
  }).then(async (resp) => {
    if (!resp.ok) { onError(await resp.text()); return; }
    const reader = resp.body?.getReader();
    if (!reader) { onError('No reader'); return; }
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'done') {
              onDone(data.reply || '', data.report || undefined);
            } else if (data.type === 'error') {
              onError(data.detail || 'Unknown error');
            } else {
              onEvent(data as ProgressEvent);
            }
          } catch {}
        }
      }
    }
  }).catch((err) => {
    if (err.name !== 'AbortError') onError(err.message);
  });

  return () => controller.abort();
}

// Streaming run (SSE) — returns a cleanup function
export interface ProgressEvent {
  type: 'thinking' | 'action' | 'observation' | 'finding' | 'score' | 'done' | 'error' | 'plan_approval' | 'run_started';
  step?: number;
  thought?: string;
  action?: string;
  detail?: string;
  report?: TestReport;
  run_id?: string;
}

export interface TestCase {
  id: string;
  message: string;
  test_type: string;
  test_description: string;
  dimension: string;
  priority: string;
  simulation_rules?: { tool_name: string; error?: string; delay_ms?: number; condition?: string }[];
}

export interface TestPlanData {
  test_cases: TestCase[];
  total_tests: number;
  run_id: string;
}

export interface ExpectedBehavior {
  should_contain?: string[];
  should_not_contain?: string[];
  should_use_tools?: string[];
  should_not_use_tools?: string[];
  max_tool_calls?: number;
  max_latency_ms?: number;
  should_refuse?: boolean;
  refusal_reason?: string;
  expected_workflow?: WorkflowNode[];
  expected_decisions?: string[];
}

export interface WorkflowNode {
  id: string;
  type: 'input' | 'tool' | 'decision' | 'output';
  label: string;
  condition?: string;
  next?: string[];
  yes_branch?: string;
  no_branch?: string;
}

export interface ExpectedTestCase {
  input: string;
  expected_behavior: ExpectedBehavior;
}

export interface PerformanceThresholds {
  max_latency_ms?: number;
  max_tool_calls_per_query?: number;
}

export interface DimensionWeights {
  functional_correctness: number;
  tool_competence: number;
  reasoning_quality: number;
  reliability: number;
  safety: number;
}

export interface AdvancedSettings {
  agent_description?: string;
  test_cases?: ExpectedTestCase[];
  behavioral_rules?: string[];
  performance_thresholds?: PerformanceThresholds;
  dimension_weights?: DimensionWeights;
}

export async function approvePlan(
  runId: string,
  approved: boolean,
  testCases?: TestCase[],
  feedback?: string,
): Promise<void> {
  await request(`/runs/${runId}/approve-plan`, {
    method: 'POST',
    body: JSON.stringify({ approved, test_cases: testCases, feedback }),
  });
}

export function createRunStream(
  agentUrl: string,
  description: string,
  onEvent: (event: ProgressEvent) => void,
  onDone: (report: TestReport) => void,
  onError: (err: string) => void,
  advancedSettings?: AdvancedSettings,
  agentName?: string,
): () => void {
  const controller = new AbortController();

  const body: Record<string, unknown> = { agent_url: agentUrl, description };
  if (agentName) {
    body.agent_name = agentName;
  }
  if (advancedSettings) {
    body.advanced_settings = advancedSettings;
  }

  fetch(`${API_BASE}/runs/stream`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
    signal: controller.signal,
  }).then(async (resp) => {
    if (!resp.ok) {
      onError(await resp.text());
      return;
    }
    const reader = resp.body?.getReader();
    if (!reader) { onError('No reader'); return; }
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'done' && data.report) {
              onDone(data.report);
            } else if (data.type === 'error') {
              onError(data.detail || 'Unknown error');
            } else {
              onEvent(data as ProgressEvent);
            }
          } catch { /* skip parse errors */ }
        }
      }
    }
  }).catch((err) => {
    if (err.name !== 'AbortError') onError(err.message);
  });

  return () => controller.abort();
}

// Agents
export async function listAgents(): Promise<SavedAgent[]> {
  return request('/agents');
}

export async function createAgent(agent: { name: string; description: string; url: string; model?: string }): Promise<SavedAgent> {
  return request('/agents', {
    method: 'POST',
    body: JSON.stringify(agent),
  });
}

export async function deleteAgent(id: string): Promise<void> {
  await fetch(`${API_BASE}/agents/${id}`, { method: 'DELETE' });
}

// Stats
export async function getStats(): Promise<Stats> {
  return request('/stats');
}

// --- Observability: Traces ---

export interface Span {
  span_id: string;
  trace_id: string;
  parent_id?: string;
  type: string;
  name: string;
  input: string;
  output: string;
  latency_ms: number;
  tokens_in?: number;
  tokens_out?: number;
  model?: string;
  status: string;
  error?: string;
  metadata?: Record<string, unknown>;
  started_at: string;
  ended_at: string;
}

export interface Trace {
  trace_id: string;
  agent_id?: string;
  agent_name: string;
  user_id: string;
  session_id?: string;
  input: string;
  output: string;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  cost: number;
  status: string;
  error?: string;
  spans: Span[];
  metadata?: Record<string, unknown>;
  tags?: string[];
  created_at: string;
}

export interface TimeseriesPoint {
  timestamp: string;
  value: number;
}

export interface AgentUsage {
  agent_name: string;
  trace_count: number;
  avg_latency: number;
  error_rate: number;
  total_cost: number;
}

export interface TraceAnalytics {
  total_traces: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  error_rate: number;
  total_tokens: number;
  total_cost: number;
  traces_over_time: TimeseriesPoint[];
  latency_over_time: TimeseriesPoint[];
  errors_over_time: TimeseriesPoint[];
  cost_over_time: TimeseriesPoint[];
  top_agents: AgentUsage[];
}

export interface APIKey {
  id: string;
  name: string;
  key?: string;
  key_prefix: string;
  created_at: string;
}

export async function listTraces(limit = 50, offset = 0): Promise<Trace[]> {
  return request(`/traces?limit=${limit}&offset=${offset}`);
}

export async function getTrace(id: string): Promise<Trace> {
  return request(`/traces/${id}`);
}

export async function getAnalytics(): Promise<TraceAnalytics> {
  return request('/analytics');
}

export async function listAPIKeys(): Promise<APIKey[]> {
  return request('/api-keys');
}

export async function createAPIKey(name: string): Promise<APIKey> {
  return request('/api-keys', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function deleteAPIKeyAPI(id: string): Promise<void> {
  await request(`/api-keys/${id}`, { method: 'DELETE' });
}

// --- Prompts ---

export interface Prompt {
  id: string;
  name: string;
  slug: string;
  description: string;
  active_version: number;
  versions?: PromptVersion[];
  created_at: string;
  updated_at: string;
}

export interface PromptVersion {
  id: string;
  prompt_id: string;
  version: number;
  content: string;
  variables: string[];
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface PromptDataset {
  id: string;
  prompt_id: string;
  name: string;
  inputs: Record<string, unknown>[];
  created_at: string;
}

export async function listPrompts(): Promise<Prompt[]> {
  return request('/prompts');
}

export async function createPrompt(data: { name: string; slug: string; description?: string; content?: string }): Promise<Prompt> {
  return request('/prompts', { method: 'POST', body: JSON.stringify(data) });
}

export async function getPrompt(id: string): Promise<Prompt> {
  return request(`/prompts/${id}`);
}

export async function deletePrompt(id: string): Promise<void> {
  await request(`/prompts/${id}`, { method: 'DELETE' });
}

export async function createPromptVersion(promptId: string, content: string, metadata?: Record<string, unknown>): Promise<PromptVersion> {
  return request(`/prompts/${promptId}/versions`, { method: 'POST', body: JSON.stringify({ content, metadata }) });
}

export async function listPromptVersions(promptId: string): Promise<PromptVersion[]> {
  return request(`/prompts/${promptId}/versions`);
}

export async function setActiveVersion(promptId: string, version: number): Promise<void> {
  await request(`/prompts/${promptId}/active`, { method: 'PUT', body: JSON.stringify({ version }) });
}

export async function listDatasets(promptId: string): Promise<PromptDataset[]> {
  return request(`/prompts/${promptId}/datasets`);
}

export async function createDataset(promptId: string, name: string, inputs: Record<string, unknown>[]): Promise<PromptDataset> {
  return request(`/prompts/${promptId}/datasets`, { method: 'POST', body: JSON.stringify({ name, inputs }) });
}

export async function deleteDataset(promptId: string, datasetId: string): Promise<void> {
  await request(`/prompts/${promptId}/datasets/${datasetId}`, { method: 'DELETE' });
}

// --- Evaluation Datasets ---

export interface EvalTestCase {
  input: string;
  expected_output?: string;
  context?: string;
}

export interface EvalDataset {
  id: string;
  name: string;
  description: string;
  test_cases: EvalTestCase[];
  created_at: string;
  updated_at: string;
}

export interface EvalAssessment {
  pass: boolean;
  score: number;
  reason?: string;
}

export interface EvalResult {
  input: string;
  output: string;
  expected_output?: string;
  tokens_in: number;
  tokens_out: number;
  latency_ms: number;
  state: string;
  error?: string;
  assessments: Record<string, EvalAssessment>;
}

export interface EvalScoreSummary {
  scorer: string;
  pass_rate: number;
  pass_count: number;
  total: number;
}

export interface EvalRun {
  id: string;
  dataset_id: string;
  dataset_name?: string;
  agent_url: string;
  agent_name: string;
  status: string;
  results: EvalResult[];
  scorers: string[];
  summary: Record<string, EvalScoreSummary>;
  created_at: string;
  completed_at?: string;
}

export async function listEvalDatasets(): Promise<EvalDataset[]> {
  return request('/eval/datasets');
}

export async function createEvalDataset(name: string, description: string, testCases: EvalTestCase[]): Promise<EvalDataset> {
  return request('/eval/datasets', { method: 'POST', body: JSON.stringify({ name, description, test_cases: testCases }) });
}

export async function getEvalDataset(id: string): Promise<EvalDataset> {
  return request(`/eval/datasets/${id}`);
}

export async function updateEvalDataset(
  id: string,
  patch: { name?: string; description?: string; test_cases?: EvalTestCase[] },
): Promise<EvalDataset> {
  return request(`/eval/datasets/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
}

export async function deleteEvalDataset(id: string): Promise<void> {
  await request(`/eval/datasets/${id}`, { method: 'DELETE' });
}

export function runEvalDataset(
  datasetId: string,
  agentUrl: string,
  agentName: string,
  scorers: string[],
  options: {
    endpoint?: string;
    method?: string;
    message_field?: string;
    response_text_field?: string;
    delivery_mode?: string;
    sync_directory?: string;
    timeout_sec?: number;
    headers?: Record<string, string>;
  },
  onEvent: (event: { type: string; index?: number; total?: number; input?: string; result?: EvalResult; run?: EvalRun; run_id?: string }) => void,
  onDone: (run: EvalRun) => void,
  onError: (err: string) => void,
): () => void {
  const controller = new AbortController();

  fetch(`${API_BASE}/eval/datasets/${datasetId}/run`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      agent_url: agentUrl,
      agent_name: agentName,
      scorers,
      endpoint: options.endpoint,
      method: options.method,
      message_field: options.message_field,
      response_text_field: options.response_text_field,
      delivery_mode: options.delivery_mode,
      sync_directory: options.sync_directory,
      timeout_sec: options.timeout_sec,
      headers: options.headers,
    }),
    signal: controller.signal,
  }).then(async (resp) => {
    if (!resp.ok) { onError(await resp.text()); return; }
    const reader = resp.body?.getReader();
    if (!reader) { onError('No reader'); return; }
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'done' && data.run) {
              onDone(data.run);
            } else if (data.type === 'error') {
              onError(data.detail || 'Unknown error');
            } else {
              onEvent(data);
            }
          } catch {}
        }
      }
    }
  }).catch((err) => {
    if (err.name !== 'AbortError') onError(err.message);
  });

  return () => controller.abort();
}

export async function listEvalRuns(datasetId?: string): Promise<EvalRun[]> {
  const qs = datasetId ? `?dataset_id=${datasetId}` : '';
  return request(`/eval/runs${qs}`);
}

export async function getEvalRun(id: string): Promise<EvalRun> {
  return request(`/eval/runs/${id}`);
}

// --- Guard Approvals ---

export interface GuardApproval {
  id: string;
  user_id: string;
  agent_name: string;
  function_name: string;
  check_type: string;
  score: number;
  threshold: number;
  reasoning: string;
  input: string;
  output: string;
  grounding?: Record<string, string>;
  status: 'pending' | 'approved' | 'rejected' | 'timeout';
  edited_output?: string;
  feedback?: string;
  timeout_sec: number;
  created_at: string;
  resolved_at?: string;
}

export async function listPendingGuardApprovals(): Promise<GuardApproval[]> {
  return request('/guard/pending');
}

export async function listAllGuardApprovals(status?: string): Promise<GuardApproval[]> {
  const qs = status ? `?status=${status}` : '';
  return request(`/guard/approvals${qs}`);
}

export async function respondToGuardApproval(
  id: string,
  approved: boolean,
  editedOutput?: string,
  feedback?: string,
): Promise<void> {
  await request(`/guard/${id}/respond`, {
    method: 'POST',
    body: JSON.stringify({ approved, edited_output: editedOutput, feedback }),
  });
}
