import { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Play,
  Loader2,
  ChevronLeft,
  Save,
  CheckCircle,
  XCircle,
  Upload,
} from 'lucide-react';
import {
  listEvalDatasets,
  createEvalDataset,
  deleteEvalDataset,
  getEvalDataset as getEvalDatasetAPI,
  updateEvalDataset,
  runEvalDataset,
  listEvalRuns,
  getEvalRun,
  type EvalDataset,
  type EvalRun,
  type EvalTestCase,
} from '@/api/client';

interface LocalTestCase {
  id: string;
  name: string;
  inputs: Record<string, any>;
  expectations: Record<string, any>;
}

const DEFAULT_INPUT_TEMPLATE: Record<string, any> = {
  name: '',
  input: '',
  expected_output: '',
  agent_url: 'http://localhost:3000',
  agent_name: 'Agent',
  endpoint: '/chat',
  method: 'POST',
  message_field: 'message',
  response_text_field: 'text',
  delivery_mode: 'json',
  sync_directory: '',
  timeout_sec: 120,
  scorers: ['precision_recall_f1', 'cosine_similarity', 'contains'],
  thresholds: {
    precision_recall_f1: 0.35,
    cosine_similarity: 0.25,
    contains: 1.0,
  },
  headers: {},
};

function safeJsonParse(value: string): any {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return '{}';
  }
}

function getPrimaryInputText(inputs: Record<string, any>): string {
  const candidate = inputs.message ?? inputs.input ?? inputs.question;
  if (typeof candidate === 'string') return candidate;
  if (candidate !== undefined && candidate !== null) return JSON.stringify(candidate);
  return JSON.stringify(inputs);
}

function fromApiTestCase(tc: EvalTestCase | any, index: number): LocalTestCase {
  let inputs: Record<string, any> = {};
  let expectations: Record<string, any> = {};

  if (tc?.inputs && typeof tc.inputs === 'object') inputs = tc.inputs;
  if (tc?.expectations && typeof tc.expectations === 'object') expectations = tc.expectations;

  if ((Object.keys(inputs).length === 0 || Object.keys(expectations).length === 0) && typeof tc?.context === 'string' && tc.context.trim()) {
    const parsed = safeJsonParse(tc.context);
    if (parsed && typeof parsed === 'object') {
      if (parsed.inputs && typeof parsed.inputs === 'object') inputs = parsed.inputs;
      if (parsed.expectations && typeof parsed.expectations === 'object') expectations = parsed.expectations;
    }
  }

  if (Object.keys(inputs).length === 0) {
    inputs = { input: tc?.input ?? '' };
  }
  if (Object.keys(expectations).length === 0) {
    expectations = { expected_output: tc?.expected_output ?? '' };
  }

  return {
    id: `tc-${index}-${Date.now()}`,
    name: String(inputs.name || `Test Case ${index + 1}`),
    inputs,
    expectations,
  };
}

function toApiTestCase(tc: LocalTestCase): any {
  const rawInput = tc.inputs.message ?? tc.inputs.input ?? tc.inputs.question ?? tc.inputs;
  const expected = tc.expectations.expected_output ?? tc.expectations.output ?? tc.expectations.answer ?? '';
  return {
    input: rawInput,
    expected_output: String(expected),
    context: JSON.stringify({ inputs: tc.inputs, expectations: tc.expectations }),
  };
}

function buildCombinedInputJson(tc: LocalTestCase): string {
  const combined: Record<string, any> = { ...DEFAULT_INPUT_TEMPLATE, ...tc.inputs };
  const expected = tc.expectations.expected_output ?? tc.expectations.output ?? tc.expectations.answer;
  if (expected !== undefined && (tc.inputs as Record<string, any>).expected_output === undefined) {
    combined.expected_output = expected;
  }
  if (combined.expected_output === undefined) combined.expected_output = '';
  return prettyJson(combined);
}

function splitCombinedJson(parsed: Record<string, any>): { inputs: Record<string, any>; expectations: Record<string, any> } {
  const inputs: Record<string, any> = { ...parsed };
  let expectations: Record<string, any> = {};

  if (parsed.expectations && typeof parsed.expectations === 'object') {
    expectations = { ...parsed.expectations };
  } else {
    const expected = parsed.expected_output ?? parsed.output ?? parsed.answer ?? '';
    expectations = { expected_output: expected };
  }

  delete inputs.expectations;

  return { inputs, expectations };
}

function extractRunConfig(tc: LocalTestCase | null): {
  agentUrl: string;
  agentName: string;
  scorers: string[];
  endpoint: string;
  method: string;
  messageField: string;
  responseTextField: string;
  deliveryMode: string;
  syncDirectory: string;
  timeoutSec: number;
  headers: Record<string, string>;
} {
  if (!tc) {
    return {
      agentUrl: '',
      agentName: 'Agent',
      scorers: ['precision_recall_f1', 'cosine_similarity', 'contains'],
      endpoint: '/chat',
      method: 'POST',
      messageField: 'message',
      responseTextField: 'text',
      deliveryMode: 'json',
      syncDirectory: '',
      timeoutSec: 120,
      headers: {},
    };
  }
  const raw = tc.inputs || {};
  const agentUrl = String(raw.agent_url || '').trim();
  const agentName = String(raw.agent_name || 'Agent').trim();
  const scorers = Array.isArray(raw.scorers) && raw.scorers.length > 0
    ? raw.scorers.map((s: unknown) => String(s))
    : ['precision_recall_f1', 'cosine_similarity', 'contains'];
  const endpoint = String(raw.endpoint || '/chat').trim() || '/chat';
  const method = String(raw.method || 'POST').trim().toUpperCase() || 'POST';
  const messageField = String(raw.message_field || 'message').trim() || 'message';
  const responseTextField = String(raw.response_text_field || 'text').trim() || 'text';
  const deliveryMode = String(raw.delivery_mode || 'json').trim();
  const syncDirectory = String(raw.sync_directory || '').trim();
  const timeoutRaw = Number(raw.timeout_sec);
  const timeoutSec = Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? timeoutRaw : 120;
  const headers = raw.headers && typeof raw.headers === 'object' && !Array.isArray(raw.headers)
    ? Object.fromEntries(Object.entries(raw.headers).map(([k, v]) => [String(k), String(v)]))
    : {};

  return {
    agentUrl,
    agentName: agentName || 'Agent',
    scorers,
    endpoint,
    method,
    messageField,
    responseTextField,
    deliveryMode,
    syncDirectory,
    timeoutSec,
    headers,
  };
}

function extractRunConfigFromInputJson(inputJson: string): {
  agentUrl: string;
  agentName: string;
  scorers: string[];
  endpoint: string;
  method: string;
  messageField: string;
  responseTextField: string;
  deliveryMode: string;
  syncDirectory: string;
  timeoutSec: number;
  headers: Record<string, string>;
} {
  const parsed = safeJsonParse(inputJson);
  if (!parsed || typeof parsed !== 'object') {
    return extractRunConfig(null);
  }
  const tc: LocalTestCase = {
    id: 'inline',
    name: String((parsed as Record<string, any>).name || 'Test Case'),
    inputs: parsed as Record<string, any>,
    expectations: {},
  };
  return extractRunConfig(tc);
}

const Datasets = () => {
  const [loading, setLoading] = useState(true);
  const [evalDatasets, setEvalDatasets] = useState<EvalDataset[]>([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newDatasetName, setNewDatasetName] = useState('');

  const [selectedDataset, setSelectedDataset] = useState<EvalDataset | null>(null);
  const [testCases, setTestCases] = useState<LocalTestCase[]>([]);
  const [selectedTestCaseId, setSelectedTestCaseId] = useState<string | null>(null);
  const [editingTestCaseId, setEditingTestCaseId] = useState<string | null>(null);
  const [editingTestCaseName, setEditingTestCaseName] = useState('');
  const [editorTab, setEditorTab] = useState<'input' | 'logs'>('input');

  const [inputsJson, setInputsJson] = useState('{}');
  const [hasChanges, setHasChanges] = useState(false);

  const [evalRuns, setEvalRuns] = useState<EvalRun[]>([]);
  const [selectedEvalRun, setSelectedEvalRun] = useState<EvalRun | null>(null);
  const [evalRunning, setEvalRunning] = useState(false);

  const selectedTestCase = useMemo(
    () => testCases.find(tc => tc.id === selectedTestCaseId) || null,
    [testCases, selectedTestCaseId],
  );

  const matchedResult = useMemo(() => {
    if (!selectedEvalRun || !selectedTestCase) return null;
    const tcIndex = testCases.findIndex(tc => tc.id === selectedTestCase.id);
    if (tcIndex !== -1 && selectedEvalRun.results && selectedEvalRun.results.length > tcIndex) {
      return selectedEvalRun.results[tcIndex];
    }
    // Fallback if index mapping fails (e.g. testcases changed after run)
    const wanted = getPrimaryInputText(selectedTestCase.inputs).replace(/\s/g, '');
    return (selectedEvalRun.results || []).find(r => {
      const rin = typeof r.input === 'string' ? r.input : JSON.stringify(r.input || {});
      return rin.replace(/\s/g, '') === wanted;
    }) || null;
  }, [selectedEvalRun, selectedTestCase, testCases]);

  const attributes = useMemo(() => {
    if (!selectedDataset || !selectedTestCase) return [] as Array<{ key: string; value: string }>;
    const attrs: Array<{ key: string; value: string }> = [
      { key: 'dataset.id', value: selectedDataset.id },
      { key: 'dataset.name', value: selectedDataset.name },
      { key: 'dataset.test_cases', value: String(testCases.length) },
      { key: 'test_case.name', value: selectedTestCase.name },
      { key: 'test_case.input.preview', value: getPrimaryInputText(selectedTestCase.inputs).slice(0, 120) },
      { key: 'test_case.expectation.keys', value: Object.keys(selectedTestCase.expectations).join(', ') || '(none)' },
    ];
    if (selectedDataset.description) attrs.push({ key: 'dataset.description', value: selectedDataset.description });
    if (selectedEvalRun) attrs.push({ key: 'run.id', value: selectedEvalRun.id });
    if (selectedEvalRun) attrs.push({ key: 'run.status', value: selectedEvalRun.status });
    return attrs;
  }, [selectedDataset, selectedTestCase, testCases.length, selectedEvalRun]);

  useEffect(() => {
    loadDatasets();
  }, []);

  async function loadDatasets() {
    setLoading(true);
    try {
      const data = await listEvalDatasets().catch(() => []);
      setEvalDatasets(data || []);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateDataset() {
    const name = newDatasetName.trim();
    if (!name) return;
    try {
      const created = await createEvalDataset(name, '', []);
      setShowCreateModal(false);
      setNewDatasetName('');
      await loadDatasets();
      await handleSelectDataset(created);
    } catch {}
  }

  async function handleSelectDataset(dataset: EvalDataset) {
    try {
      const full = await getEvalDatasetAPI(dataset.id);
      setSelectedDataset(full);

      const cases = (full.test_cases || []).map((tc, index) => fromApiTestCase(tc as any, index));
      setTestCases(cases);

      if (cases.length > 0) {
        setSelectedTestCaseId(cases[0].id);
        setInputsJson(buildCombinedInputJson(cases[0]));
      } else {
        setSelectedTestCaseId(null);
        setInputsJson('{}');
      }
      setHasChanges(false);
      setEditorTab('input');

      const runs = await listEvalRuns(dataset.id);
      setEvalRuns(runs || []);
      if (runs && runs.length > 0) {
        const fullRun = await getEvalRun(runs[0].id);
        setSelectedEvalRun(fullRun);
      } else {
        setSelectedEvalRun(null);
      }
    } catch {}
  }

  async function handleSelectRun(runId: string) {
    try {
      const full = await getEvalRun(runId);
      setSelectedEvalRun(full);
      setEditorTab('logs');
    } catch {}
  }

  function startRenameTestCase(testCase: LocalTestCase) {
    setEditingTestCaseId(testCase.id);
    setEditingTestCaseName(testCase.name);
  }

  function commitRenameTestCase(id: string) {
    const name = editingTestCaseName.trim() || 'Untitled Test Case';
    setTestCases(prev => prev.map(tc => (
      tc.id === id
        ? { ...tc, name, inputs: { ...tc.inputs, name } }
        : tc
    )));
    if (selectedTestCaseId === id) {
      const parsed = safeJsonParse(inputsJson);
      if (parsed && typeof parsed === 'object') {
        setInputsJson(prettyJson({ ...(parsed as Record<string, any>), name }));
      }
    }
    setHasChanges(true);
    setEditingTestCaseId(null);
    setEditingTestCaseName('');
  }

  function handleSelectTestCase(testCase: LocalTestCase) {
    if (hasChanges && selectedTestCaseId) {
      if (!confirm('You have unsaved changes. Discard them?')) return;
    }
    setSelectedTestCaseId(testCase.id);
    setInputsJson(buildCombinedInputJson(testCase));
    setHasChanges(false);
  }

  function handleAddTestCase() {
    const newCase: LocalTestCase = {
      id: `tc-${Date.now()}`,
      name: `Test Case ${testCases.length + 1}`,
      inputs: {},
      expectations: {},
    };
    const next = [...testCases, newCase];
    setTestCases(next);
    setSelectedTestCaseId(newCase.id);
    setInputsJson(buildCombinedInputJson(newCase));
    setHasChanges(true);
  }

  function handleDeleteTestCase(id: string) {
    const next = testCases.filter(tc => tc.id !== id);
    setTestCases(next);
    if (selectedTestCaseId === id) {
      setSelectedTestCaseId(next[0]?.id || null);
      const nextInputsJson = next[0] ? buildCombinedInputJson(next[0]) : '{}';
      setInputsJson(nextInputsJson);
    }
    setHasChanges(true);
  }

  async function handleSaveTestCase() {
    if (!selectedDataset || !selectedTestCaseId) return;
    try {
      const parsedCombined = JSON.parse(inputsJson);
      const { inputs: parsedInputs, expectations: parsedExpectations } = splitCombinedJson(parsedCombined);

      const updatedCases = testCases.map(tc =>
        tc.id === selectedTestCaseId
          ? {
              ...tc,
              inputs: parsedInputs,
              expectations: parsedExpectations,
              name: String(parsedInputs.name || tc.name),
            }
          : tc,
      );

      await updateEvalDataset(selectedDataset.id, {
        test_cases: updatedCases.map(toApiTestCase),
      });

      setTestCases(updatedCases);
      setHasChanges(false);
    } catch (err) {
      alert('Invalid JSON: ' + (err as Error).message);
    }
  }

  async function handleDeleteDataset(id: string) {
    if (!confirm('Are you sure you want to delete this dataset?')) return;
    try {
      await deleteEvalDataset(id);
      if (selectedDataset?.id === id) {
        setSelectedDataset(null);
        setTestCases([]);
        setSelectedTestCaseId(null);
      }
      await loadDatasets();
    } catch {}
  }

  if (!selectedDataset) {
    return (
      <div className="h-full flex flex-col p-4 lg:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Datasets</h1>
            <p className="text-[13px] text-text-secondary mt-0.5">Create and manage structured evaluation datasets</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadDatasets} className="text-[11px] text-text-secondary hover:text-text-primary px-3 py-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
            </button>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> New Dataset
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {evalDatasets.length === 0 ? (
            <div className="p-8 text-center text-text-secondary text-sm">
              <p className="mb-2">No datasets yet.</p>
              <p>Create a dataset to start building test cases.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-subtle bg-dark-surface/50">
                  <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Name</th>
                  <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Test Cases</th>
                  <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Updated</th>
                  <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider"></th>
                </tr>
              </thead>
              <tbody>
                {evalDatasets.map(ds => (
                  <tr key={ds.id} className="border-b border-subtle/50 cursor-pointer hover:bg-dark-surface/30" onClick={() => handleSelectDataset(ds)}>
                    <td className="py-2.5 px-4 text-sm text-text-primary font-medium">{ds.name}</td>
                    <td className="py-2.5 px-4 text-xs text-text-secondary font-mono">{ds.test_cases?.length || 0}</td>
                    <td className="py-2.5 px-4 text-xs text-text-secondary">{new Date(ds.updated_at || ds.created_at).toLocaleString()}</td>
                    <td className="py-2.5 px-4">
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await handleDeleteDataset(ds.id);
                        }}
                        className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-error/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-dark-primary/55 backdrop-blur-[1px] flex items-center justify-center p-4">
            <div className="w-full max-w-md card-surface border border-subtle shadow-xl rounded-xl p-5">
              <h3 className="text-base font-semibold text-text-primary mb-1">Create Dataset</h3>
              <p className="text-xs text-text-secondary mb-4">Enter a name to create a new evaluation dataset.</p>
              <input
                type="text"
                autoFocus
                value={newDatasetName}
                onChange={e => setNewDatasetName(e.target.value)}
                placeholder="Dataset name"
                className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-sm text-text-primary placeholder:text-text-secondary/50 focus:outline-none"
              />
              <div className="flex justify-end gap-2 mt-4">
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    setNewDatasetName('');
                  }}
                  className="px-3 py-2 text-sm text-text-secondary hover:text-text-primary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateDataset}
                  disabled={!newDatasetName.trim()}
                  className="px-4 py-2 bg-indigo-brand text-white text-sm font-semibold rounded-lg hover:bg-indigo-brand/90 disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex items-center gap-4 px-5 py-3 border-b border-subtle shrink-0 bg-dark-secondary/40">
        <button
          onClick={() => {
            if (hasChanges && !confirm('You have unsaved changes. Discard them?')) return;
            setSelectedDataset(null);
            setSelectedTestCaseId(null);
            setTestCases([]);
            setSelectedEvalRun(null);
          }}
          className="text-text-secondary hover:text-text-primary text-sm flex items-center gap-1"
        >
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <span className="font-mono text-sm text-indigo-brand">{selectedDataset.name}</span>
        <span className="text-sm text-text-secondary">{testCases.length} test cases</span>
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={handleSaveTestCase}
            disabled={!hasChanges || !selectedTestCaseId}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-dark-surface border border-subtle text-text-primary hover:bg-dark-surface/70 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Save
          </button>
          <button
            onClick={async () => {
              if (hasChanges && selectedTestCaseId) {
                try {
                  await handleSaveTestCase();
                } catch (e) {
                  return; // prevent eval if save (json parsing) fails
                }
              }
              const cfg = extractRunConfigFromInputJson(inputsJson);
              if (!cfg.agentUrl || evalRunning) return alert('Set agent_url in the Input JSON (for selected test case).');
              setEvalRunning(true);
              runEvalDataset(
                selectedDataset.id,
                cfg.agentUrl,
                cfg.agentName,
                cfg.scorers,
                {
                  endpoint: cfg.endpoint,
                  method: cfg.method,
                  message_field: cfg.messageField,
                  response_text_field: cfg.responseTextField,
                  delivery_mode: cfg.deliveryMode,
                  sync_directory: cfg.syncDirectory,
                  timeout_sec: cfg.timeoutSec,
                  headers: cfg.headers,
                },
                () => {},
                async (run) => {
                  setEvalRunning(false);
                  setSelectedEvalRun(run);
                  const runs = await listEvalRuns(selectedDataset.id);
                  setEvalRuns(runs || []);
                },
                (err) => {
                  setEvalRunning(false);
                  alert('Eval error: ' + err);
                },
              );
            }}
            disabled={evalRunning}
            className="px-3 py-1.5 bg-indigo-brand text-white text-xs font-semibold rounded-lg hover:bg-indigo-brand/90 flex items-center gap-1 disabled:opacity-50"
          >
            {evalRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Start Evaluation
          </button>
        </div>
      </div>

      <div className="flex-1 grid grid-rows-2 min-h-0 overflow-hidden">
        <div className="flex min-h-0 border-b border-subtle">
          <div className="w-72 border-r border-subtle flex flex-col bg-dark-secondary/20">
            <div className="p-3 border-b border-subtle flex items-center justify-between">
              <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Test Cases</span>
              <button onClick={handleAddTestCase} className="p-1.5 text-text-secondary hover:text-text-primary hover:bg-dark-surface rounded">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {testCases.map((tc, index) => (
                <div
                  key={tc.id}
                  onClick={() => handleSelectTestCase(tc)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm group ${
                    selectedTestCaseId === tc.id
                      ? 'bg-indigo-brand/10 ring-1 ring-indigo-brand/30 text-text-primary'
                      : 'text-text-secondary hover:bg-dark-surface/60 hover:text-text-primary'
                  }`}
                >
                  <span className="text-xs text-text-secondary font-mono w-6">{index + 1}</span>
                  {editingTestCaseId === tc.id ? (
                    <input
                      autoFocus
                      value={editingTestCaseName}
                      onChange={e => setEditingTestCaseName(e.target.value)}
                      onBlur={() => commitRenameTestCase(tc.id)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRenameTestCase(tc.id);
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingTestCaseId(null);
                          setEditingTestCaseName('');
                        }
                      }}
                      className="flex-1 min-w-0 px-1.5 py-1 text-sm bg-white border border-subtle rounded text-text-primary focus:outline-none"
                      onClick={e => e.stopPropagation()}
                    />
                  ) : (
                    <span
                      className="flex-1 truncate"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        startRenameTestCase(tc);
                      }}
                      title="Double-click to rename"
                    >
                      {tc.name}
                    </span>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTestCase(tc.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-text-secondary hover:text-error rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {testCases.length === 0 && <div className="p-4 text-center text-xs text-text-secondary">No test cases yet.</div>}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden p-5 flex flex-col">
            <div className="flex gap-1 mb-4 border-b border-subtle shrink-0">
              <button
                onClick={() => setEditorTab('input')}
                className={`px-3 py-1.5 text-sm font-semibold transition-colors ${
                  editorTab === 'input' ? 'text-indigo-brand border-b-2 border-indigo-brand' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Input
              </button>
              <button
                onClick={() => setEditorTab('logs')}
                className={`px-3 py-1.5 text-sm font-semibold transition-colors ${
                  editorTab === 'logs' ? 'text-indigo-brand border-b-2 border-indigo-brand' : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Output / Error Logs
              </button>
            </div>

            {selectedTestCase ? (
              <div className="flex-1 min-h-0">
                {editorTab === 'input' && (
                  <div className="h-full min-h-0">
                    <div className="flex flex-col h-full min-h-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-text-secondary uppercase tracking-wider">input (JSON)</span>
                        <label className="cursor-pointer px-2 py-1 bg-dark-surface border border-subtle rounded text-[11px] font-semibold text-text-primary hover:bg-dark-surface/70 flex items-center gap-1.5 transition-colors">
                          <Upload className="w-3 h-3 text-indigo-brand" /> Add Attachment
                          <input 
                            type="file" 
                            className="hidden" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = (evt) => {
                                try {
                                  const base64 = evt.target?.result as string;
                                  const parsed = JSON.parse(inputsJson);
                                  
                                  // Construct multimodal payload safely
                                  let textContent = "Please analyze this file";
                                  if (typeof parsed.message === "string") textContent = parsed.message;
                                  else if (typeof parsed.input === "string") textContent = parsed.input;
                                  
                                  const filePart = file.type.startsWith('image/') 
                                    ? { type: "image_url", image_url: { url: base64 } }
                                    : { type: "file_url", file_url: { url: base64, mime_type: file.type, name: file.name } };

                                  if (Array.isArray(parsed.message)) {
                                    parsed.message.push(filePart);
                                  } else {
                                    parsed.message = [
                                      { type: "text", text: textContent },
                                      filePart
                                    ];
                                  }
                                  
                                  setInputsJson(JSON.stringify(parsed, null, 2));
                                  setHasChanges(true);
                                } catch (err) {
                                  alert("Could not append file. Ensure Input JSON is valid. Error: " + (err as Error).message);
                                }
                              };
                              reader.readAsDataURL(file);
                              e.target.value = '';
                            }} 
                          />
                        </label>
                      </div>
                      <textarea
                        value={inputsJson}
                        onChange={e => {
                          const value = e.target.value;
                          setInputsJson(value);
                          setHasChanges(true);
                        }}
                        className="w-full flex-1 min-h-0 p-3 bg-dark-surface border border-subtle rounded-lg text-xs font-mono text-text-primary resize-none focus:outline-none focus:border-indigo-brand/30 overflow-auto"
                        spellCheck={false}
                      />
                    </div>
                  </div>
                )}

                {editorTab === 'logs' && (
                  <div className="space-y-4 h-full min-h-0 overflow-y-auto pr-1">
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-text-secondary uppercase font-semibold tracking-wider">Run</span>
                      <select
                        value={selectedEvalRun?.id || ''}
                        onChange={e => handleSelectRun(e.target.value)}
                        className="px-2.5 py-1.5 text-xs bg-white border border-subtle rounded-lg text-text-primary"
                      >
                        <option value="">Select run</option>
                        {evalRuns.map(r => (
                          <option key={r.id} value={r.id}>{r.agent_name || 'Agent'} - {new Date(r.created_at).toLocaleString()}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Output</p>
                      <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono whitespace-pre-wrap leading-5 min-h-[100px]">
                        {matchedResult?.output || '(no output yet for this test case in selected run)'}
                      </pre>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Error Logs</p>
                      <pre className="text-xs bg-dark-surface border border-subtle rounded-lg p-3 text-text-primary font-mono whitespace-pre-wrap leading-5 min-h-[80px]">
                        {matchedResult?.error || '(no errors)'}
                      </pre>
                    </div>

                    {matchedResult?.assessments && (
                      <div className="card-surface overflow-hidden">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b border-subtle bg-dark-surface/50">
                              <th className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Scorer</th>
                              <th className="text-left py-2 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Result</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(matchedResult.assessments).map(([scorer, assessment]) => (
                              <tr key={scorer} className="border-b border-subtle/50">
                                <td className="py-2 px-3 text-xs text-text-primary font-mono">{scorer}</td>
                                <td className="py-2 px-3">
                                  <span className={`inline-flex items-center gap-1 text-xs font-medium ${assessment.pass ? 'text-success' : 'text-error'}`}>
                                    {assessment.pass ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                                    {assessment.pass ? 'Pass' : 'Fail'} ({Math.round((assessment.score || 0) * 100)}%)
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-text-secondary text-sm">Select a test case to begin.</div>
            )}
          </div>
        </div>

        <div className="flex min-h-0">
          <div className="w-full overflow-y-auto p-5">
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
                  {attributes.length === 0 && (
                    <tr>
                      <td className="py-3 px-3 text-xs text-text-secondary" colSpan={2}>Select a test case to see attributes.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Datasets;
