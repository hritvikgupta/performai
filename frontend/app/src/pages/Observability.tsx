import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Activity,
  Clock,
  AlertTriangle,
  DollarSign,
  Zap,
  Bot,
  CheckCircle,
  XCircle,
  Search,
  Key,
  Plus,
  Trash2,
  Copy,
  Eye,
  User,
  Loader2,
  FileText,
  Database,
  ChevronRight,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import {
  listTraces,
  getTrace,
  getAnalytics,
  listAPIKeys,
  createAPIKey,
  deleteAPIKeyAPI,
  type Trace,
  type TraceAnalytics,
  type APIKey,
  type Prompt,
  type PromptDataset,
  listPrompts as listPromptsAPI,
  createPrompt as createPromptAPI,
  getPrompt as getPromptAPI,
  deletePrompt as deletePromptAPI,
  createPromptVersion as createPromptVersionAPI,
  setActiveVersion as setActiveVersionAPI,
  listDatasets as listDatasetsAPI,
  createDataset as createDatasetAPI,
  deleteDataset as deleteDatasetAPI,
} from '@/api/client';

const chartGrid = 'rgba(58, 47, 37, 0.08)';
const chartText = '#62584d';
const chartAccent = '#181512';
const tooltipStyle = {
  backgroundColor: 'rgba(255, 252, 248, 0.98)',
  border: '1px solid rgba(92, 78, 62, 0.12)',
  borderRadius: '12px',
  boxShadow: '0 18px 40px rgba(66, 51, 35, 0.08)',
};

type Tab = 'overview' | 'traces' | 'api-keys' | 'prompts';

const Observability = () => {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);

  // Data
  const [analytics, setAnalytics] = useState<TraceAnalytics | null>(null);
  const [traces, setTraces] = useState<Trace[]>([]);
  const [selectedTrace, setSelectedTrace] = useState<Trace | null>(null);
  const [apiKeys, setAPIKeys] = useState<APIKey[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'messages' | 'tools-io'>('messages');
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<Prompt | null>(null);
  const [newPromptName, setNewPromptName] = useState('');
  const [newPromptSlug, setNewPromptSlug] = useState('');
  const [newPromptContent, setNewPromptContent] = useState('');
  const [newVersionContent, setNewVersionContent] = useState('');
  const [showNewPrompt, setShowNewPrompt] = useState(false);
  const [datasets, setDatasets] = useState<PromptDataset[]>([]);
  const [showNewDataset, setShowNewDataset] = useState(false);
  const [newDatasetName, setNewDatasetName] = useState('');
  const [newDatasetInputs, setNewDatasetInputs] = useState('[\n  { "query": "example input 1" },\n  { "query": "example input 2" }\n]');
  const [expandedDataset, setExpandedDataset] = useState<string | null>(null);
  const [promptDetailTab, setPromptDetailTab] = useState<'versions' | 'datasets'>('versions');

  useEffect(() => {
    setMounted(true);
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [analyticsData, tracesData, keysData, promptsData] = await Promise.all([
        getAnalytics().catch(() => null),
        listTraces(100).catch(() => []),
        listAPIKeys().catch(() => []),
        listPromptsAPI().catch(() => []),
      ]);
      if (analyticsData) setAnalytics(analyticsData);
      setTraces(tracesData || []);
      setAPIKeys(keysData || []);
      setPrompts(promptsData || []);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateKey() {
    if (!newKeyName.trim()) return;
    try {
      const key = await createAPIKey(newKeyName.trim());
      setCreatedKey(key.key || null);
      setNewKeyName('');
      const keys = await listAPIKeys();
      setAPIKeys(keys || []);
    } catch {}
  }

  async function handleDeleteKey(id: string) {
    await deleteAPIKeyAPI(id);
    const keys = await listAPIKeys();
    setAPIKeys(keys || []);
  }

  async function handleSelectTrace(traceId: string) {
    try {
      const t = await getTrace(traceId);
      setSelectedTrace(t);
      setSelectedSpanId(null);
      setRightTab('messages');
    } catch {}
  }

  async function handleSelectPrompt(promptId: string) {
    try {
      const full = await getPromptAPI(promptId);
      setSelectedPrompt(full);
      setPromptDetailTab('versions');
      const ds = await listDatasetsAPI(promptId).catch(() => []);
      setDatasets(ds || []);
    } catch {}
  }

  async function handleCreateDataset() {
    if (!selectedPrompt || !newDatasetName.trim()) return;
    try {
      const inputs = JSON.parse(newDatasetInputs);
      if (!Array.isArray(inputs)) throw new Error('Inputs must be an array');
      await createDatasetAPI(selectedPrompt.id, newDatasetName.trim(), inputs);
      setNewDatasetName('');
      setNewDatasetInputs('[\n  { "query": "example input 1" },\n  { "query": "example input 2" }\n]');
      setShowNewDataset(false);
      const ds = await listDatasetsAPI(selectedPrompt.id);
      setDatasets(ds || []);
    } catch (err: any) {
      alert(err.message || 'Invalid JSON');
    }
  }

  async function handleDeleteDataset(datasetId: string) {
    if (!selectedPrompt) return;
    await deleteDatasetAPI(selectedPrompt.id, datasetId);
    const ds = await listDatasetsAPI(selectedPrompt.id);
    setDatasets(ds || []);
  }

  // Extract {{variables}} from prompt content
  function extractVariables(content: string): string[] {
    const matches = content.match(/\{\{(\w+)\}\}/g);
    if (!matches) return [];
    return [...new Set(matches.map(m => m.replace(/\{\{|\}\}/g, '')))];
  }

  const filteredTraces = traces.filter((t) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.trace_id.toLowerCase().includes(q) ||
      t.agent_name.toLowerCase().includes(q) ||
      t.input.toLowerCase().includes(q) ||
      (t.session_id || '').toLowerCase().includes(q)
    );
  });

  // Parse raw JSON input/output into clean display text
  function parseTraceInput(raw: string): string {
    try {
      const parsed = JSON.parse(raw);
      const candidate = parsed.message || parsed.input || parsed.query || parsed.prompt || raw;
      if (typeof candidate === 'string') return candidate;
      return JSON.stringify(candidate, null, 2);
    } catch { return raw; }
  }

  const totalTraces = analytics?.total_traces ?? 0;
  const avgLatency = analytics?.avg_latency_ms ?? 0;
  const errorRate = analytics?.error_rate ?? 0;
  const totalCost = analytics?.total_cost ?? 0;

  // Build conversation messages from trace data for MLflow-style view
  function buildConversation(trace: Trace) {
    const messages: { role: string; content: string; meta?: string }[] = [];

    // User message
    const userMsg = parseTraceInput(trace.input);
    if (userMsg) messages.push({ role: 'user', content: userMsg });

    // Parse output
    try {
      const parsed = JSON.parse(trace.output);
      let text = parsed.text || parsed.response || parsed.content || '';
      if (typeof text !== 'string') text = JSON.stringify(text, null, 2);
      const toolCalls = parsed.tool_calls || [];

      // Tool calls
      if (toolCalls.length > 0) {
        for (const tc of toolCalls) {
          const name = tc.tool || tc.name || 'unknown';
          const params = tc.parameters || tc.args || {};
          messages.push({
            role: 'tool_call',
            content: JSON.stringify(params, null, 2),
            meta: name,
          });
        }
      }

      // Assistant text response
      if (text) messages.push({ role: 'assistant', content: text });

      // If no text and no tool calls, show raw
      if (!text && toolCalls.length === 0) {
        messages.push({ role: 'assistant', content: trace.output });
      }
    } catch {
      if (trace.output) messages.push({ role: 'assistant', content: trace.output });
    }

    return messages;
  }

  // Trace detail view — MLflow-style split layout
  if (selectedTrace) {
    const conversation = buildConversation(selectedTrace);
    const totalTokens = selectedTrace.tokens_in + selectedTrace.tokens_out;
    const totalMs = selectedTrace.latency_ms || 1;
    const spans = selectedTrace.spans || [];

    // Build timeline items with parent-child nesting (DFS tree)
    const traceStart = new Date(selectedTrace.created_at).getTime();
    function buildSpanTree(allSpans: typeof spans) {
      const childMap = new Map<string, typeof spans>();
      const roots: typeof spans = [];
      for (const s of allSpans) {
        if (!s.parent_id) { roots.push(s); }
        else {
          if (!childMap.has(s.parent_id)) childMap.set(s.parent_id, []);
          childMap.get(s.parent_id)!.push(s);
        }
      }
      const result: (typeof spans[0] & { depth: number; offsetPct: number; widthPct: number })[] = [];
      function walk(span: typeof spans[0], depth: number) {
        const spanStart = new Date(span.started_at).getTime();
        const offsetMs = Math.max(0, spanStart - traceStart);
        const offsetPct = (offsetMs / totalMs) * 100;
        const widthPct = Math.max(2, (span.latency_ms / totalMs) * 100);
        result.push({ ...span, depth, offsetPct, widthPct });
        for (const child of childMap.get(span.span_id) || []) walk(child, depth + 1);
      }
      roots.forEach(r => walk(r, 0));
      return result;
    }
    const timelineItems = buildSpanTree(spans);

    // Time axis labels
    const timeSteps = 5;
    const stepMs = totalMs / timeSteps;
    const timeLabels = Array.from({ length: timeSteps + 1 }, (_, i) => {
      const ms = Math.round(stepMs * i);
      return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
    });

    // Extract attributes from metadata
    const meta = selectedTrace.metadata || {};
    const attributes: { key: string; value: string }[] = [];
    if (meta.http_method) attributes.push({ key: 'http.method', value: String(meta.http_method) });
    if (meta.http_route) attributes.push({ key: 'http.route', value: String(meta.http_route) });
    if (meta.http_status_code) attributes.push({ key: 'http.status_code', value: String(meta.http_status_code) });
    if (meta.content_type) attributes.push({ key: 'http.content_type', value: String(meta.content_type) });
    if (meta.user_agent) attributes.push({ key: 'http.user_agent', value: String(meta.user_agent) });
    if (meta.host) attributes.push({ key: 'http.host', value: String(meta.host) });
    attributes.push({ key: 'agent.name', value: selectedTrace.agent_name });
    attributes.push({ key: 'trace.id', value: selectedTrace.trace_id });
    if (selectedTrace.session_id) attributes.push({ key: 'session.id', value: selectedTrace.session_id });
    attributes.push({ key: 'trace.status', value: selectedTrace.status });
    attributes.push({ key: 'trace.latency_ms', value: String(selectedTrace.latency_ms) });
    attributes.push({ key: 'trace.tokens_in', value: String(selectedTrace.tokens_in) });
    attributes.push({ key: 'trace.tokens_out', value: String(selectedTrace.tokens_out) });
    if (selectedTrace.cost > 0) attributes.push({ key: 'trace.cost', value: `$${selectedTrace.cost.toFixed(4)}` });
    if (selectedTrace.tags?.length) attributes.push({ key: 'trace.tags', value: selectedTrace.tags.join(', ') });
    // Add span models
    const models = [...new Set(spans.filter(s => s.model).map(s => s.model!))];
    if (models.length) attributes.push({ key: 'llm.model', value: models.join(', ') });

    const systemPrompt = (meta.system_prompt as string) || '';

    // Format input/output for display
    let inputJson = selectedTrace.input;
    let outputJson = selectedTrace.output;
    try { inputJson = JSON.stringify(JSON.parse(selectedTrace.input), null, 2); } catch {}
    try { outputJson = JSON.stringify(JSON.parse(selectedTrace.output), null, 2); } catch {}

    return (
      <div className="h-full flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center gap-5 px-5 py-3 border-b border-subtle shrink-0 bg-dark-secondary/40">
          <button onClick={() => { setSelectedTrace(null); setSelectedSpanId(null); setRightTab('messages'); }} className="text-text-secondary hover:text-text-primary text-sm">&larr;</button>
          <span className="font-mono text-sm text-indigo-brand">{selectedTrace.trace_id}</span>
          <span className="text-sm text-text-secondary">Tokens <strong className="text-text-primary ml-1">{totalTokens}</strong></span>
          <span className="text-sm text-text-secondary">Latency <strong className="text-text-primary ml-1">{(totalMs / 1000).toFixed(2)}s</strong></span>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
            selectedTrace.status === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
          }`}>
            {selectedTrace.status === 'success' ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {selectedTrace.status}
          </span>
          {selectedTrace.cost > 0 && <span className="text-sm text-text-secondary">Cost <strong className="text-text-primary ml-1">${selectedTrace.cost.toFixed(4)}</strong></span>}
        </div>

        {/* 2x2 grid: top = timeline + messages, bottom = IO/prompt + attributes */}
        <div className="flex-1 grid grid-rows-2 min-h-0 overflow-hidden">
          {/* TOP ROW */}
          <div className="flex min-h-0 border-b border-subtle">
            {/* TOP LEFT — Trace breakdown */}
            <div className="w-1/2 shrink-0 border-r border-subtle overflow-y-auto p-5">
              <p className="text-sm font-semibold text-text-primary mb-4">Trace breakdown</p>

              {/* Time axis */}
              <div className="flex justify-between text-xs text-text-secondary mb-1.5 px-0.5">
                {timeLabels.map((label, i) => <span key={i}>{label}</span>)}
              </div>
              <div className="relative h-px bg-subtle mb-4">
                {timeLabels.map((_, i) => (
                  <div key={i} className="absolute top-0 w-px h-2 bg-subtle" style={{ left: `${(i / timeSteps) * 100}%` }} />
                ))}
              </div>

              {/* Root span */}
              <div
                className={`flex items-center gap-3 mb-3 cursor-pointer rounded px-1 py-0.5 transition-colors ${selectedSpanId === null ? 'bg-indigo-brand/10 ring-1 ring-indigo-brand/30' : 'hover:bg-dark-surface/60'}`}
                onClick={() => { setSelectedSpanId(null); setRightTab('tools-io'); }}
              >
                <div className="flex items-center gap-2 w-[180px] shrink-0">
                  <Bot className="w-4 h-4 text-indigo-brand shrink-0" />
                  <span className="text-sm font-medium text-text-primary truncate">{selectedTrace.agent_name}</span>
                </div>
                <div className="relative flex-1 h-7">
                  <div className="absolute inset-0 h-full bg-indigo-brand/20 rounded" />
                </div>
                <span className="text-xs text-text-secondary w-16 text-right shrink-0">{(totalMs / 1000).toFixed(2)}s</span>
              </div>

              {/* Child spans */}
              {timelineItems.map((item, i) => {
                const isLLM = item.type === 'llm';
                const isTool = item.type === 'tool';
                const isCustom = !isLLM && !isTool;
                const indentPx = 14 + (item.depth || 0) * 20;
                const bgColor = isLLM ? 'bg-blue-500/25' : isTool ? 'bg-orange-400/25' : 'bg-purple-500/20';
                const iconColor = isLLM ? 'text-blue-600' : isTool ? 'text-orange-500' : 'text-purple-600';
                const label = item.latency_ms >= 1000 ? `${(item.latency_ms / 1000).toFixed(2)}s` : item.latency_ms > 0 ? `${item.latency_ms}ms` : '';

                const isSelected = selectedSpanId === item.span_id;
                return (
                  <div
                    key={i}
                    className={`flex items-center gap-3 mb-2 cursor-pointer rounded px-1 py-0.5 transition-colors ${isSelected ? 'bg-indigo-brand/10 ring-1 ring-indigo-brand/30' : 'hover:bg-dark-surface/60'}`}
                    onClick={() => { setSelectedSpanId(item.span_id); setRightTab('tools-io'); }}
                  >
                    <div className="flex items-center gap-2 w-[180px] shrink-0" style={{ paddingLeft: `${indentPx}px` }}>
                      {isLLM && <Bot className={`w-3.5 h-3.5 ${iconColor} shrink-0`} />}
                      {isTool && <Zap className={`w-3.5 h-3.5 ${iconColor} shrink-0`} />}
                      {isCustom && <Activity className={`w-3.5 h-3.5 ${iconColor} shrink-0`} />}
                      <span className="text-[13px] font-medium text-text-primary truncate">{item.name}</span>
                    </div>
                    <div className="relative flex-1 h-6">
                      <div
                        className={`absolute top-0 h-full rounded ${bgColor}`}
                        style={{ left: `${item.offsetPct}%`, width: `${Math.min(item.widthPct, 100 - item.offsetPct)}%`, minWidth: '8px' }}
                      />
                    </div>
                    <span className="text-xs text-text-secondary w-16 text-right shrink-0">{label}</span>
                  </div>
                );
              })}

              {spans.length === 0 && (
                <p className="text-sm text-text-secondary mt-2 ml-4">No inner spans captured</p>
              )}
            </div>

            {/* TOP RIGHT — Messages / Tools I/O tabs */}
            <div className="w-1/2 overflow-y-auto p-5 flex flex-col">
              {/* Tab switcher */}
              <div className="flex gap-1 mb-4 border-b border-subtle">
                <button
                  onClick={() => setRightTab('messages')}
                  className={`px-3 py-1.5 text-sm font-semibold transition-colors ${rightTab === 'messages' ? 'text-indigo-brand border-b-2 border-indigo-brand' : 'text-text-secondary hover:text-text-primary'}`}
                >Messages</button>
                <button
                  onClick={() => setRightTab('tools-io')}
                  className={`px-3 py-1.5 text-sm font-semibold transition-colors ${rightTab === 'tools-io' ? 'text-indigo-brand border-b-2 border-indigo-brand' : 'text-text-secondary hover:text-text-primary'}`}
                >Tools I/O</button>
              </div>

              {/* Messages tab */}
              {rightTab === 'messages' && (
              <div className="space-y-5 flex-1 overflow-y-auto">
                {conversation.map((msg, i) => (
                  <div key={i}>
                    {msg.role === 'user' && (
                      <div className="flex items-start gap-3">
                        <User className="w-5 h-5 text-text-secondary shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-semibold text-text-primary mb-1">User</p>
                          <p className="text-sm text-text-primary leading-relaxed">{msg.content}</p>
                        </div>
                      </div>
                    )}
                    {msg.role === 'tool_call' && (
                      <div className="flex items-start gap-3">
                        <Bot className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-text-primary mb-1">Assistant</p>
                          <p className="text-sm text-text-secondary mb-2">
                            called <span className="font-mono text-xs bg-dark-surface border border-subtle rounded px-1.5 py-0.5 text-text-primary">fn</span> <strong>{msg.meta}</strong>
                          </p>
                          <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono overflow-x-auto leading-5">{msg.content}</pre>
                        </div>
                      </div>
                    )}
                    {msg.role === 'assistant' && (
                      <div className="flex items-start gap-3">
                        <Bot className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-text-primary mb-1">Assistant</p>
                          <div className="text-sm text-text-primary leading-relaxed prose prose-sm max-w-none">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {conversation.length === 0 && (
                  <p className="text-sm text-text-secondary">(no messages)</p>
                )}
              </div>
              )}

              {/* Tools I/O tab */}
              {rightTab === 'tools-io' && (() => {
                // Find the selected span
                const span = selectedSpanId ? spans.find(s => s.span_id === selectedSpanId) : null;
                const spanName = span ? span.name : selectedTrace.agent_name;
                const spanType = span ? span.type : 'agent';
                const spanInput = span ? span.input : selectedTrace.input;
                const spanOutput = span ? span.output : selectedTrace.output;
                const spanModel = span?.model || '';
                const spanStatus = span ? span.status : selectedTrace.status;
                const spanLatency = span ? span.latency_ms : selectedTrace.latency_ms;
                const spanTokensIn = span?.tokens_in || 0;
                const spanTokensOut = span?.tokens_out || 0;
                const spanMeta = span?.metadata || {};

                // Format JSON
                let formattedInput = spanInput || '';
                let formattedOutput = spanOutput || '';
                try { formattedInput = JSON.stringify(JSON.parse(formattedInput), null, 2); } catch {}
                try { formattedOutput = JSON.stringify(JSON.parse(formattedOutput), null, 2); } catch {}

                const isLLM = spanType === 'llm';
                const isTool = spanType === 'tool';
                const typeLabel = isLLM ? 'LLM' : isTool ? 'Tool' : spanType.charAt(0).toUpperCase() + spanType.slice(1);
                const typeBadgeColor = isLLM ? 'bg-blue-500/15 text-blue-600' : isTool ? 'bg-orange-400/15 text-orange-600' : 'bg-purple-500/15 text-purple-600';

                return (
                  <div className="flex-1 overflow-y-auto space-y-4">
                    {/* Span header */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${typeBadgeColor}`}>
                        {isLLM ? <Bot className="w-3 h-3" /> : isTool ? <Zap className="w-3 h-3" /> : <Activity className="w-3 h-3" />}
                        {typeLabel}
                      </span>
                      <span className="text-sm font-semibold text-text-primary">{spanName}</span>
                      {spanModel && <span className="text-xs text-text-secondary font-mono">({spanModel})</span>}
                      <span className={`ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${spanStatus === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                        {spanStatus}
                      </span>
                    </div>

                    {/* Quick stats */}
                    <div className="flex gap-4 text-xs text-text-secondary">
                      <span>Latency: <strong className="text-text-primary">{spanLatency >= 1000 ? `${(spanLatency / 1000).toFixed(2)}s` : `${spanLatency}ms`}</strong></span>
                      {spanTokensIn > 0 && <span>Tokens in: <strong className="text-text-primary">{spanTokensIn}</strong></span>}
                      {spanTokensOut > 0 && <span>Tokens out: <strong className="text-text-primary">{spanTokensOut}</strong></span>}
                    </div>

                    {/* Span metadata */}
                    {Object.keys(spanMeta).length > 0 && !spanMeta.system_prompt && (
                      <div>
                        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Metadata</p>
                        <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[100px] overflow-y-auto">
                          {JSON.stringify(spanMeta, null, 2)}
                        </pre>
                      </div>
                    )}

                    {/* Input */}
                    <div>
                      <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Input</p>
                      <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[200px] overflow-y-auto">
                        {formattedInput || '(empty)'}
                      </pre>
                    </div>

                    {/* Output */}
                    <div>
                      <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Output</p>
                      <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[200px] overflow-y-auto">
                        {formattedOutput || '(empty)'}
                      </pre>
                    </div>

                    {/* Error if any */}
                    {span?.error && (
                      <div>
                        <p className="text-xs font-semibold text-error uppercase tracking-wider mb-1.5">Error</p>
                        <pre className="text-xs bg-error/5 border border-error/20 rounded-lg p-3 text-error font-mono whitespace-pre-wrap break-all leading-5">
                          {span.error}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* BOTTOM ROW */}
          <div className="flex min-h-0">
            {/* BOTTOM LEFT — Input / Output / System Prompt */}
            <div className="w-1/2 shrink-0 border-r border-subtle overflow-y-auto p-5">
              <div className="space-y-4">
                {/* System Prompt */}
                {systemPrompt && (
                  <div>
                    <p className="text-sm font-semibold text-text-primary mb-2">System Prompt</p>
                    <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-4 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[140px] overflow-y-auto">{systemPrompt}</pre>
                  </div>
                )}

                {/* Input */}
                <div>
                  <p className="text-sm font-semibold text-text-primary mb-2">Input</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-4 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[160px] overflow-y-auto">{inputJson}</pre>
                </div>

                {/* Output */}
                <div>
                  <p className="text-sm font-semibold text-text-primary mb-2">Output</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-4 text-text-primary font-mono whitespace-pre-wrap break-all leading-5 max-h-[160px] overflow-y-auto">{outputJson}</pre>
                </div>
              </div>
            </div>

            {/* BOTTOM RIGHT — Attributes */}
            <div className="w-1/2 overflow-y-auto p-5">
              <p className="text-sm font-semibold text-text-primary mb-3">Attributes</p>
              <div className="card-surface overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-subtle bg-dark-surface/50">
                      <th className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Key</th>
                      <th className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attributes.map((attr, i) => (
                      <tr key={i} className="border-b border-subtle/50">
                        <td className="py-2 px-3 font-mono text-xs text-text-secondary">{attr.key}</td>
                        <td className="py-2 px-3 text-sm text-text-primary break-all">{attr.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-5 space-y-4 h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Observability</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">Monitor your agents in production</p>
        </div>
        <button onClick={loadData} className="text-[11px] text-text-secondary hover:text-text-primary">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-subtle">
        {([
          { key: 'overview' as Tab, label: 'Overview', icon: Activity },
          { key: 'traces' as Tab, label: 'Traces', icon: Eye },
          { key: 'api-keys' as Tab, label: 'API Keys', icon: Key },
          { key: 'prompts' as Tab, label: 'Prompts', icon: FileText },
        ]).map(tab => {
          const Icon = tab.icon;
          return (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
                activeTab === tab.key
                  ? 'text-text-primary border-b-2 border-indigo-brand -mb-px'
                  : 'text-text-secondary hover:text-text-primary'
              }`}>
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.key === 'traces' && traces.length > 0 && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-brand/15 text-indigo-brand font-semibold">{traces.length}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-auto min-h-0">
        {/* === Overview Tab === */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            {/* Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="card-surface p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-dark-surface border border-subtle flex items-center justify-center">
                    <Activity className="w-4 h-4 text-text-primary" />
                  </div>
                </div>
                <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Total Traces</p>
                <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{totalTraces.toLocaleString()}</p>
              </div>
              <div className="card-surface p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-dark-surface border border-subtle flex items-center justify-center">
                    <Clock className="w-4 h-4 text-text-primary" />
                  </div>
                </div>
                <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Avg Latency</p>
                <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{Math.round(avgLatency)}ms</p>
              </div>
              <div className="card-surface p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-dark-surface border border-subtle flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4 text-text-primary" />
                  </div>
                </div>
                <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Error Rate</p>
                <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{(errorRate * 100).toFixed(1)}%</p>
              </div>
              <div className="card-surface p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 rounded-xl bg-dark-surface border border-subtle flex items-center justify-center">
                    <DollarSign className="w-4 h-4 text-text-primary" />
                  </div>
                </div>
                <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Total Cost</p>
                <p className="font-heading text-[1.35rem] font-semibold text-text-primary">${totalCost.toFixed(2)}</p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-2 gap-4">
              <div className="card-surface p-4">
                <h3 className="font-heading text-base font-semibold text-text-primary mb-1">Request Volume</h3>
                <p className="text-xs text-text-secondary mb-3">Traces over the last 24 hours</p>
                {mounted && analytics?.traces_over_time && analytics.traces_over_time.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={analytics.traces_over_time.map(p => ({
                      time: new Date(p.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                      traces: p.value,
                    }))}>
                      <defs>
                        <linearGradient id="colorTraces" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartAccent} stopOpacity={0.16} />
                          <stop offset="95%" stopColor={chartAccent} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                      <XAxis dataKey="time" stroke={chartText} fontSize={11} tickLine={false} />
                      <YAxis stroke={chartText} fontSize={11} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} />
                      <Area type="monotone" dataKey="traces" stroke={chartAccent} strokeWidth={1.8} fillOpacity={1} fill="url(#colorTraces)" name="Traces" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-xs text-text-secondary">
                    {loading ? 'Loading...' : 'No trace data yet. Connect your SDK to start monitoring.'}
                  </div>
                )}
              </div>

              <div className="card-surface p-4">
                <h3 className="font-heading text-base font-semibold text-text-primary mb-1">Top Agents</h3>
                <p className="text-xs text-text-secondary mb-3">Most active agents by trace count</p>
                {mounted && analytics?.top_agents && analytics.top_agents.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={analytics.top_agents.map(a => ({
                      name: a.agent_name || 'Unknown',
                      traces: a.trace_count,
                      latency: Math.round(a.avg_latency),
                    }))} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                      <XAxis type="number" stroke={chartText} fontSize={11} tickLine={false} />
                      <YAxis dataKey="name" type="category" stroke={chartText} fontSize={11} tickLine={false} width={100} />
                      <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} />
                      <Bar dataKey="traces" fill={chartAccent} radius={[0, 4, 4, 0]} name="Traces" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-xs text-text-secondary">
                    {loading ? 'Loading...' : 'No agent data yet'}
                  </div>
                )}
              </div>
            </div>

            {/* Quick setup guide when empty */}
            {totalTraces === 0 && !loading && (
              <div className="card-surface p-6 text-center">
                <Zap className="w-10 h-10 text-text-secondary/30 mx-auto mb-3" />
                <h3 className="font-heading text-lg font-semibold text-text-primary mb-2">Connect your agent</h3>
                <p className="text-sm text-text-secondary mb-4 max-w-lg mx-auto">
                  Start by generating an API key, then add 2 lines to your agent.
                </p>
                <div className="text-left max-w-lg mx-auto space-y-3">
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Step 1 — Generate an API key</p>
                    <button onClick={() => setActiveTab('api-keys')}
                      className="w-full px-4 py-2.5 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 flex items-center justify-center gap-2">
                      <Key className="w-4 h-4" /> Go to API Keys
                    </button>
                  </div>
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Step 2 — Install the SDK</p>
                    <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary">npm install @forgeagent/sdk</pre>
                  </div>
                  <div>
                    <p className="text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Step 3 — Add to your agent</p>
                    <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary overflow-x-auto">
{`const { observe } = require('@forgeagent/sdk');

// Add before app.listen()
observe({
  name: "My Agent",
  app,
  chatEndpoint: "/chat",
  platformUrl: "https://your-forge-url.com",
  apiKey: "af_your_key_here",
});`}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === Traces Tab === */}
        {activeTab === 'traces' && (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
              <input type="text" placeholder="Search by trace ID, agent name, or input..."
                value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-subtle rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
            </div>

            <div className="card-surface overflow-hidden">
              {filteredTraces.length === 0 ? (
                <div className="p-8 text-center text-text-secondary text-sm">
                  {traces.length === 0 ? 'No traces yet. Connect your SDK to start capturing production data.' : 'No traces match your search.'}
                </div>
              ) : (
                <div className="max-h-[500px] overflow-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-subtle bg-dark-surface/50">
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Trace ID</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Agent</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Status</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Latency</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Tokens</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Cost</th>
                        <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTraces.map((trace) => (
                        <tr key={trace.trace_id}
                          className="border-b border-subtle/50 hover:bg-dark-surface/30 transition-colors cursor-pointer"
                          onClick={() => handleSelectTrace(trace.trace_id)}>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-xs text-indigo-brand">{trace.trace_id.slice(0, 16)}</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <Bot className="w-3.5 h-3.5 text-text-secondary" />
                              <span className="text-xs text-text-primary truncate max-w-[150px]">{trace.agent_name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              trace.status === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                            }`}>
                              {trace.status === 'success' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                              {trace.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-text-primary font-medium">{trace.latency_ms}ms</td>
                          <td className="py-2.5 px-3 text-xs text-text-secondary">{trace.tokens_in + trace.tokens_out}</td>
                          <td className="py-2.5 px-3 text-xs text-text-secondary">${trace.cost.toFixed(4)}</td>
                          <td className="py-2.5 px-3 text-xs text-text-secondary">{new Date(trace.created_at).toLocaleTimeString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="flex items-center justify-between p-3 border-t border-subtle">
                <span className="text-[11px] text-text-secondary">Showing {filteredTraces.length} traces</span>
              </div>
            </div>
          </div>
        )}

        {/* === API Keys Tab === */}
        {activeTab === 'api-keys' && (
          <div className="space-y-5 max-w-2xl">
            <div>
              <h2 className="text-lg font-semibold text-text-primary mb-1">API Keys</h2>
              <p className="text-[13px] text-text-secondary">Create API keys to authenticate your SDK in production. Keys are shown only once on creation.</p>
            </div>

            {/* Create key */}
            <div className="card-surface p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-3">Create New Key</h3>
              <div className="flex gap-2">
                <input type="text" value={newKeyName} onChange={e => setNewKeyName(e.target.value)}
                  placeholder="Key name, e.g. Production"
                  className="flex-1 px-3 py-2 bg-white border border-subtle rounded-lg text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                <button onClick={handleCreateKey} disabled={!newKeyName.trim()}
                  className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 disabled:opacity-50 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Create
                </button>
              </div>

              {createdKey && (
                <div className="mt-3 p-3 bg-success/10 border border-success/20 rounded-lg">
                  <p className="text-xs text-success font-semibold mb-1">Key created! Copy it now — it won't be shown again.</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-xs font-mono text-text-primary bg-white rounded px-2 py-1 border border-subtle truncate">{createdKey}</code>
                    <button onClick={() => { navigator.clipboard.writeText(createdKey); }}
                      className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-dark-surface">
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Key list */}
            <div className="card-surface overflow-hidden">
              {apiKeys.length === 0 ? (
                <div className="p-8 text-center text-text-secondary text-sm">
                  No API keys yet. Create one to connect your SDK.
                </div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-subtle bg-dark-surface/50">
                      <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Name</th>
                      <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Key</th>
                      <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Created</th>
                      <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map((key) => (
                      <tr key={key.id} className="border-b border-subtle/50">
                        <td className="py-2.5 px-4 text-sm text-text-primary font-medium">{key.name}</td>
                        <td className="py-2.5 px-4 font-mono text-xs text-text-secondary">{key.key_prefix}...{'*'.repeat(20)}</td>
                        <td className="py-2.5 px-4 text-xs text-text-secondary">{new Date(key.created_at).toLocaleDateString()}</td>
                        <td className="py-2.5 px-4">
                          <button onClick={() => handleDeleteKey(key.id)}
                            className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-error/10">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* SDK setup guide */}
            <div className="card-surface p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-3">Quick Setup</h3>
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] font-mono text-text-secondary uppercase mb-1.5">1. Install the SDK in your agent project</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary">npm install @forgeagent/sdk</pre>
                </div>
                <div>
                  <p className="text-[11px] font-mono text-text-secondary uppercase mb-1.5">2. Add 2 lines to your existing agent</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary overflow-x-auto">
{`const { observe } = require('@forgeagent/sdk');

// Add this before app.listen() — that's it
observe({
  name: "My Agent",
  app,                                    // your existing Express app
  chatEndpoint: "/chat",                  // your chat route
  platformUrl: "https://your-forge-url.com",
  apiKey: "YOUR_API_KEY",                 // from the key you just created above
});`}
                  </pre>
                </div>
                <p className="text-[11px] text-text-secondary">Your agent keeps running on your server, your port. The SDK just attaches middleware and ships traces to The Forge in the background.</p>
                <div>
                  <p className="text-[11px] font-mono text-text-secondary uppercase mb-1.5">Other frameworks</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary overflow-x-auto">
{`// Fastify
observe({ name: "My Agent", app: fastify, ... });

// Koa / Hono
observe({ name: "My Agent", app, ... });

// Raw http.Server
observe({ name: "My Agent", server, ... });

// Next.js / Serverless (manual)
const { instrument } = observe({ name: "My Agent", ... });
instrument(server);`}
                  </pre>
                </div>
                <div>
                  <p className="text-[11px] font-mono text-text-secondary uppercase mb-1.5">3. Manual tracing (optional)</p>
                  <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary overflow-x-auto">
{`const { startSpan, trace } = observe({ ... });

// Decorator — auto-capture any function as a trace
const myFn = trace(async function myFn(query) {
  return await doSomething(query);
});

// Manual spans — track specific operations
const span = startSpan("fetch_docs", "retrieval");
span.setInput({ query: "..." });
const docs = await fetchDocs();
span.setOutput({ docs });
span.setAttribute("doc_count", docs.length);
span.end();`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'prompts' && (
          <div className="space-y-5 max-w-3xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text-primary mb-1">Prompts</h2>
                <p className="text-[13px] text-text-secondary">Manage prompt templates with versioning. Fetch them at runtime via SDK.</p>
              </div>
              {!selectedPrompt && (
                <button onClick={() => setShowNewPrompt(!showNewPrompt)} className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> New Prompt
                </button>
              )}
              {selectedPrompt && (
                <button onClick={() => { setSelectedPrompt(null); setDatasets([]); setShowNewDataset(false); }} className="text-sm text-text-secondary hover:text-text-primary">&larr; Back</button>
              )}
            </div>

            {/* Create prompt form */}
            {showNewPrompt && !selectedPrompt && (
              <div className="card-surface p-4 space-y-3">
                <h3 className="text-sm font-semibold text-text-primary">Create Prompt</h3>
                <input type="text" value={newPromptName} onChange={e => { setNewPromptName(e.target.value); setNewPromptSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }}
                  placeholder="Prompt name" className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                <input type="text" value={newPromptSlug} onChange={e => setNewPromptSlug(e.target.value)}
                  placeholder="slug (used in SDK)" className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm font-mono text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                <textarea value={newPromptContent} onChange={e => setNewPromptContent(e.target.value)}
                  placeholder="Prompt content (use {{variable}} for template variables)" rows={6}
                  className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm font-mono text-text-primary placeholder:text-text-secondary/50 focus:outline-none resize-none" />
                <div className="flex gap-2">
                  <button onClick={async () => {
                    if (!newPromptName.trim() || !newPromptSlug.trim()) return;
                    try {
                      await createPromptAPI({ name: newPromptName, slug: newPromptSlug, content: newPromptContent || undefined });
                      setNewPromptName(''); setNewPromptSlug(''); setNewPromptContent(''); setShowNewPrompt(false);
                      const p = await listPromptsAPI(); setPrompts(p || []);
                    } catch {}
                  }} disabled={!newPromptName.trim() || !newPromptSlug.trim()}
                    className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 disabled:opacity-50">Create</button>
                  <button onClick={() => setShowNewPrompt(false)} className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary">Cancel</button>
                </div>
              </div>
            )}

            {/* Prompt list */}
            {!selectedPrompt && (
              <div className="card-surface overflow-hidden">
                {prompts.length === 0 ? (
                  <div className="p-8 text-center text-text-secondary text-sm">No prompts yet. Create one to get started.</div>
                ) : (
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-subtle bg-dark-surface/50">
                        <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Name</th>
                        <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Slug</th>
                        <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Active Ver.</th>
                        <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Updated</th>
                        <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {prompts.map(p => (
                        <tr key={p.id} className="border-b border-subtle/50 cursor-pointer hover:bg-dark-surface/30" onClick={() => handleSelectPrompt(p.id)}>
                          <td className="py-2.5 px-4 text-sm text-text-primary font-medium">{p.name}</td>
                          <td className="py-2.5 px-4 font-mono text-xs text-text-secondary">{p.slug}</td>
                          <td className="py-2.5 px-4 text-xs text-text-secondary">v{p.active_version}</td>
                          <td className="py-2.5 px-4 text-xs text-text-secondary">{new Date(p.updated_at).toLocaleDateString()}</td>
                          <td className="py-2.5 px-4">
                            <button onClick={async (e) => { e.stopPropagation(); await deletePromptAPI(p.id); const ps = await listPromptsAPI(); setPrompts(ps || []); }}
                              className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-error/10"><Trash2 className="w-4 h-4" /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* Prompt detail */}
            {selectedPrompt && (
              <div className="space-y-5">
                {/* Header card */}
                <div className="card-surface p-4">
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-base font-semibold text-text-primary">{selectedPrompt.name}</h3>
                    <span className="font-mono text-xs text-text-secondary bg-dark-surface px-2 py-0.5 rounded">{selectedPrompt.slug}</span>
                    <span className="text-xs text-text-secondary ml-auto">Active: v{selectedPrompt.active_version}</span>
                  </div>
                  {selectedPrompt.description && <p className="text-sm text-text-secondary">{selectedPrompt.description}</p>}
                  {/* Variables detected in active version */}
                  {(() => {
                    const activeVer = (selectedPrompt.versions || []).find(v => v.version === selectedPrompt.active_version);
                    const vars = activeVer ? extractVariables(activeVer.content) : [];
                    return vars.length > 0 ? (
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[10px] uppercase text-text-secondary font-mono">Variables:</span>
                        {vars.map(v => (
                          <span key={v} className="text-[11px] font-mono bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">{`{{${v}}}`}</span>
                        ))}
                      </div>
                    ) : null;
                  })()}
                </div>

                {/* SDK usage */}
                <div className="card-surface p-4">
                  <h4 className="text-sm font-semibold text-text-primary mb-2">SDK Usage</h4>
                  {(() => {
                    const activeVer = (selectedPrompt.versions || []).find(v => v.version === selectedPrompt.active_version);
                    const vars = activeVer ? extractVariables(activeVer.content) : [];
                    const varsObj = vars.length > 0 ? `, { ${vars.map(v => `${v}: "..."`).join(', ')} }` : '';
                    return (
                      <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 font-mono text-text-primary overflow-x-auto">
{`// Node.js
const { getPrompt } = require("@forgeagent/sdk");
const prompt = await getPrompt("${selectedPrompt.slug}"${varsObj});

# Python
from theforge import get_prompt
prompt = await get_prompt("${selectedPrompt.slug}"${varsObj.replace(/:/g, '=').replace(/\{/g, '').replace(/\}/g, '').replace(/ \"/g, ' "').trim() ? `, variables={${vars.map(v => `"${v}": "..."`).join(', ')}}` : ''})`}
                      </pre>
                    );
                  })()}
                </div>

                {/* Versions / Datasets tab switcher */}
                <div className="flex gap-1 border-b border-subtle">
                  {([
                    { key: 'versions' as const, label: 'Versions', icon: FileText, count: (selectedPrompt.versions || []).length },
                    { key: 'datasets' as const, label: 'Eval Datasets', icon: Database, count: datasets.length },
                  ]).map(tab => {
                    const Icon = tab.icon;
                    return (
                      <button key={tab.key} onClick={() => setPromptDetailTab(tab.key)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                          promptDetailTab === tab.key
                            ? 'text-text-primary border-b-2 border-indigo-brand -mb-px'
                            : 'text-text-secondary hover:text-text-primary'
                        }`}>
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                        {tab.count > 0 && (
                          <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-brand/15 text-indigo-brand font-semibold">{tab.count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Versions tab */}
                {promptDetailTab === 'versions' && (
                  <div className="card-surface p-4 space-y-3">
                    {/* New version */}
                    <div>
                      <textarea value={newVersionContent} onChange={e => setNewVersionContent(e.target.value)}
                        placeholder="Write new version content... (use {{variable}} for templates)" rows={4}
                        className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm font-mono text-text-primary placeholder:text-text-secondary/50 focus:outline-none resize-none" />
                      {newVersionContent && extractVariables(newVersionContent).length > 0 && (
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <span className="text-[10px] text-text-secondary">Detected variables:</span>
                          {extractVariables(newVersionContent).map(v => (
                            <span key={v} className="text-[10px] font-mono bg-amber-50 text-amber-700 border border-amber-200 px-1.5 py-0.5 rounded">{`{{${v}}}`}</span>
                          ))}
                        </div>
                      )}
                      <button onClick={async () => {
                        if (!newVersionContent.trim()) return;
                        try {
                          await createPromptVersionAPI(selectedPrompt.id, newVersionContent);
                          setNewVersionContent('');
                          const full = await getPromptAPI(selectedPrompt.id); setSelectedPrompt(full);
                        } catch {}
                      }} disabled={!newVersionContent.trim()}
                        className="mt-2 px-3 py-1.5 bg-indigo-brand text-white text-xs font-semibold rounded-lg hover:bg-indigo-brand/90 disabled:opacity-50">
                        Create New Version
                      </button>
                    </div>

                    {/* Version list */}
                    <div className="space-y-2">
                      {(selectedPrompt.versions || []).map(v => (
                        <div key={v.id} className={`border rounded-lg p-3 ${v.version === selectedPrompt.active_version ? 'border-indigo-brand/50 bg-indigo-brand/5' : 'border-subtle'}`}>
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-xs font-semibold text-text-primary">v{v.version}</span>
                            {v.version === selectedPrompt.active_version && (
                              <span className="text-[10px] bg-indigo-brand/15 text-indigo-brand px-1.5 py-0.5 rounded font-medium">ACTIVE</span>
                            )}
                            {v.variables && v.variables.length > 0 && (
                              <div className="flex gap-1">
                                {v.variables.map(vr => (
                                  <span key={vr} className="text-[10px] font-mono bg-amber-50 text-amber-700 border border-amber-200 px-1 py-0.5 rounded">{`{{${vr}}}`}</span>
                                ))}
                              </div>
                            )}
                            <span className="text-[10px] text-text-secondary ml-auto">{new Date(v.created_at).toLocaleString()}</span>
                            {v.version !== selectedPrompt.active_version && (
                              <button onClick={async () => {
                                try {
                                  await setActiveVersionAPI(selectedPrompt.id, v.version);
                                  const full = await getPromptAPI(selectedPrompt.id); setSelectedPrompt(full);
                                  const ps = await listPromptsAPI(); setPrompts(ps || []);
                                } catch {}
                              }} className="text-[10px] text-indigo-brand hover:underline font-medium">Set Active</button>
                            )}
                          </div>
                          <pre className="text-xs bg-dark-surface rounded p-2 font-mono text-text-primary whitespace-pre-wrap break-all leading-5 max-h-[120px] overflow-y-auto">{v.content}</pre>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Datasets tab */}
                {promptDetailTab === 'datasets' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] text-text-secondary">Create datasets of test inputs to evaluate prompt versions against.</p>
                      <button onClick={() => setShowNewDataset(!showNewDataset)}
                        className="px-3 py-1.5 bg-indigo-brand text-white text-xs font-semibold rounded-lg hover:bg-indigo-brand/90 flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5" /> New Dataset
                      </button>
                    </div>

                    {/* Create dataset form */}
                    {showNewDataset && (
                      <div className="card-surface p-4 space-y-3">
                        <h4 className="text-sm font-semibold text-text-primary">Create Eval Dataset</h4>
                        <input type="text" value={newDatasetName} onChange={e => setNewDatasetName(e.target.value)}
                          placeholder="Dataset name (e.g. 'Customer Support Queries')"
                          className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                        <div>
                          <label className="text-[11px] font-mono text-text-secondary uppercase mb-1.5 block">
                            Test inputs (JSON array of objects)
                          </label>
                          <textarea value={newDatasetInputs} onChange={e => setNewDatasetInputs(e.target.value)}
                            rows={8}
                            className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-xs font-mono text-text-primary placeholder:text-text-secondary/50 focus:outline-none resize-none" />
                          {(() => {
                            const activeVer = (selectedPrompt.versions || []).find(v => v.version === selectedPrompt.active_version);
                            const vars = activeVer ? extractVariables(activeVer.content) : [];
                            return vars.length > 0 ? (
                              <p className="text-[10px] text-text-secondary mt-1">
                                Tip: Include keys matching your template variables ({vars.map(v => `"${v}"`).join(', ')}) to auto-substitute when evaluating.
                              </p>
                            ) : null;
                          })()}
                        </div>
                        <div className="flex gap-2">
                          <button onClick={handleCreateDataset} disabled={!newDatasetName.trim()}
                            className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 disabled:opacity-50">Create</button>
                          <button onClick={() => setShowNewDataset(false)} className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary">Cancel</button>
                        </div>
                      </div>
                    )}

                    {/* Dataset list */}
                    {datasets.length === 0 && !showNewDataset ? (
                      <div className="card-surface p-8 text-center text-text-secondary text-sm">
                        No datasets yet. Create one to start evaluating prompt versions.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {datasets.map(ds => (
                          <div key={ds.id} className="card-surface overflow-hidden">
                            <div className="flex items-center gap-3 p-3 cursor-pointer hover:bg-dark-surface/30"
                              onClick={() => setExpandedDataset(expandedDataset === ds.id ? null : ds.id)}>
                              <ChevronRight className={`w-3.5 h-3.5 text-text-secondary transition-transform ${expandedDataset === ds.id ? 'rotate-90' : ''}`} />
                              <Database className="w-4 h-4 text-text-secondary" />
                              <span className="text-sm font-medium text-text-primary">{ds.name}</span>
                              <span className="text-[11px] text-text-secondary font-mono">{ds.inputs.length} input{ds.inputs.length !== 1 ? 's' : ''}</span>
                              <span className="text-[10px] text-text-secondary ml-auto">{new Date(ds.created_at).toLocaleDateString()}</span>
                              <button onClick={(e) => { e.stopPropagation(); handleDeleteDataset(ds.id); }}
                                className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-error/10">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {expandedDataset === ds.id && (
                              <div className="border-t border-subtle">
                                <table className="w-full">
                                  <thead>
                                    <tr className="bg-dark-surface/50">
                                      <th className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider w-10">#</th>
                                      {ds.inputs.length > 0 && Object.keys(ds.inputs[0]).map(key => (
                                        <th key={key} className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">{key}</th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {ds.inputs.map((input, i) => (
                                      <tr key={i} className="border-t border-subtle/50">
                                        <td className="py-1.5 px-3 text-[11px] text-text-secondary font-mono">{i + 1}</td>
                                        {Object.values(input).map((val, j) => (
                                          <td key={j} className="py-1.5 px-3 text-xs text-text-primary font-mono max-w-[300px] truncate">
                                            {typeof val === 'string' ? val : JSON.stringify(val)}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}


      </div>
    </div>
  );
};

export default Observability;
