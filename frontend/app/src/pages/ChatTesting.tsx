import { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  User,
  Play,
  CheckCircle,
  XCircle,
  X,
  Settings,
  FlaskConical,
  ShieldCheck,
  Gauge,
  MessageSquare,
  BarChart3,
  ListChecks,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate, useParams } from 'react-router-dom';
import { createRunStream, chatWithAgentStream, listAgents, listRuns, getRun, approvePlan, type TestReport, type SavedAgent, type ProgressEvent, type Finding, type DimensionScore, type TestPlanData, type AdvancedSettings, type ExpectedTestCase } from '@/api/client';
import WorkflowCanvas from '@/components/WorkflowCanvas';

const DIMENSION_LABELS: Record<string, string> = {
  functional_correctness: 'Functional',
  tool_competence: 'Tool Use',
  reasoning_quality: 'Reasoning',
  reliability: 'Reliability',
  safety: 'Safety',
};

type TabKey = 'setup' | 'test-cases' | 'rules' | 'performance' | 'test-run' | 'results';

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'setup', label: 'Setup', icon: Settings },
  { key: 'test-cases', label: 'Test Cases', icon: FlaskConical },
  { key: 'rules', label: 'Rules', icon: ShieldCheck },
  { key: 'performance', label: 'Performance', icon: Gauge },
  { key: 'test-run', label: 'Test Run', icon: MessageSquare },
  { key: 'results', label: 'Results', icon: BarChart3 },
];

const markdownComponents = {
  h1: (props: any) => <h1 className="text-xl font-semibold text-text-primary mt-3 mb-2" {...props} />,
  h2: (props: any) => <h2 className="text-lg font-semibold text-text-primary mt-3 mb-2" {...props} />,
  h3: (props: any) => <h3 className="text-base font-semibold text-text-primary mt-2.5 mb-1.5" {...props} />,
  p: (props: any) => <p className="text-[15px] font-medium text-text-primary leading-7 mb-2" {...props} />,
  ul: (props: any) => <ul className="list-disc pl-5 mb-2 space-y-1.5 text-[15px] font-medium text-text-primary" {...props} />,
  ol: (props: any) => <ol className="list-decimal pl-5 mb-2 space-y-1.5 text-[15px] font-medium text-text-primary" {...props} />,
  li: (props: any) => <li className="leading-7" {...props} />,
  strong: (props: any) => <strong className="font-semibold text-text-primary" {...props} />,
  blockquote: (props: any) => <blockquote className="border-l-2 border-subtle pl-3 italic text-text-secondary my-2" {...props} />,
  code: (props: any) => (
    <code className="bg-dark-surface border border-subtle rounded px-1.5 py-0.5 text-xs text-text-primary font-mono" {...props} />
  ),
  pre: (props: any) => <pre className="bg-dark-surface border border-subtle rounded-xl p-3 overflow-x-auto my-2 text-xs" {...props} />,
  table: (props: any) => <table className="w-full text-xs border-collapse my-3" {...props} />,
  thead: (props: any) => <thead className="bg-dark-surface/60" {...props} />,
  tbody: (props: any) => <tbody {...props} />,
  tr: (props: any) => <tr className="border-b border-subtle/50" {...props} />,
  th: (props: any) => <th className="text-left px-2 py-1.5 font-medium text-text-primary border border-subtle/50" {...props} />,
  td: (props: any) => <td className="px-2 py-1.5 text-text-secondary border border-subtle/50 align-top" {...props} />,
  a: (props: any) => <a className="text-text-primary underline underline-offset-2" target="_blank" rel="noreferrer" {...props} />,
};

const autoResizeTextarea = (element: HTMLTextAreaElement) => {
  element.style.height = 'auto';
  element.style.height = `${element.scrollHeight}px`;
};

const ChatTesting = () => {
  const navigate = useNavigate();
  const { runId } = useParams<{ runId: string }>();
  const [activeTab, setActiveTab] = useState<TabKey>('setup');
  const [messages, setMessages] = useState<{ id: string; role: string; content: string }[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [agentUrl, setAgentUrl] = useState('');
  const [agentName, setAgentName] = useState('');
  const [testDescription, setTestDescription] = useState('');
  const [currentRunId, setCurrentRunId] = useState<string | null>(null);
  const [currentReport, setCurrentReport] = useState<TestReport | null>(null);
  const [savedAgents, setSavedAgents] = useState<SavedAgent[]>([]);
  const [thinkingSteps, setThinkingSteps] = useState<ProgressEvent[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [streamedFindings, setStreamedFindings] = useState<Finding[]>([]);
  const [streamedScores, setStreamedScores] = useState<Record<string, DimensionScore>>({});
  const [pastRuns, setPastRuns] = useState<TestReport[]>([]);
  const [pendingPlan, setPendingPlan] = useState<TestPlanData | null>(null);
  const [planChecked, setPlanChecked] = useState<Record<string, boolean>>({});
  const [planFeedback, setPlanFeedback] = useState('');
  const [advSettings, setAdvSettings] = useState<AdvancedSettings>({
    agent_description: '',
    test_cases: [],
    behavioral_rules: [],
    performance_thresholds: { max_latency_ms: 0, max_tool_calls_per_query: 0 },
    dimension_weights: { functional_correctness: 0.2, tool_competence: 0.2, reasoning_quality: 0.2, reliability: 0.2, safety: 0.2 },
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const thinkingEndRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { thinkingEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thinkingSteps]);
  useEffect(() => {
    listAgents().then(a => setSavedAgents(a || [])).catch(() => {});
    listRuns().then(r => setPastRuns(r || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (runId && runId !== currentRunId) {
      loadPastRun(runId);
    }
  }, [runId]);

  const loadPastRun = async (runId: string) => {
    try {
      const report = await getRun(runId);
      setCurrentRunId(report.run_id);
      navigate(`/testrun/${report.run_id}`, { replace: true });
      setCurrentReport(report);
      setAgentUrl(report.agent_url);
      setAgentName(report.agent_name || '');
      setThinkingSteps([]);
      setStreamedFindings([]);
      setStreamedScores({});
      setShowModal(false);

      const allMessages: { id: string; role: string; content: string }[] = [];
      let summaryContent = `Analysis of ${report.agent_url} — Score: ${Math.round(report.overall_score * 100)}%\n\n`;
      if (report.summary) summaryContent += `${report.summary}\n`;
      if (report.recommendations && report.recommendations.length > 0) {
        summaryContent += `\n**Recommendations:**\n`;
        report.recommendations.forEach(r => { summaryContent += `- ${r}\n`; });
      }
      allMessages.push({ id: 'summary-0', role: 'assistant', content: summaryContent });
      if (report.chat_messages && report.chat_messages.length > 0) {
        report.chat_messages.forEach((m, i) => {
          allMessages.push({ id: `restored-${i}`, role: m.role, content: m.content });
        });
      }
      setMessages(allMessages);

      // Restore advanced settings from the saved report
      if (report.advanced_settings) {
        setAdvSettings(prev => ({
          ...prev,
          ...report.advanced_settings,
        }));
      }

      setActiveTab('results');
    } catch {}
  };

  const handleStartTest = () => {
    if (!agentUrl.trim() || isRunning) return;
    setMessages([]);
    setCurrentRunId(null);
    setCurrentReport(null);
    setThinkingSteps([]);
    setShowModal(false);
    setStreamedFindings([]);
    setStreamedScores({});
    setIsRunning(true);
    setActiveTab('test-run');

    const cancel = createRunStream(
      agentUrl,
      testDescription || 'Comprehensive agent test',
      (event) => {
        if (event.type === 'run_started' && event.run_id) {
          setCurrentRunId(event.run_id);
          navigate(`/testrun/${event.run_id}`, { replace: true });
        } else if (event.type === 'plan_approval' && event.detail) {
          try {
            const plan = JSON.parse(event.detail) as TestPlanData;
            setPendingPlan(plan);
            const checked: Record<string, boolean> = {};
            plan.test_cases.forEach(tc => { checked[tc.id] = true; });
            setPlanChecked(checked);
            setPlanFeedback('');
          } catch {}
        } else if (event.type === 'thinking') {
          setThinkingSteps(prev => [...prev, event]);
        } else if (event.type === 'finding' && event.detail) {
          try {
            const f = JSON.parse(event.detail) as Finding;
            setStreamedFindings(prev => [...prev, f]);
          } catch {}
        } else if (event.type === 'score' && event.detail) {
          try {
            const s = JSON.parse(event.detail) as DimensionScore;
            setStreamedScores(prev => ({ ...prev, [s.dimension]: s }));
          } catch {}
        }
      },
      (report) => {
        setCurrentRunId(report.run_id);
        navigate(`/testrun/${report.run_id}`, { replace: true });
        setCurrentReport(report);
        setIsRunning(false);

        let content = `Analysis complete. Overall score: ${Math.round(report.overall_score * 100)}%\n\n`;
        if (report.summary) content += `${report.summary}\n`;
        if (report.recommendations && report.recommendations.length > 0) {
          content += `\nRecommendations:\n`;
          report.recommendations.forEach(r => { content += `  - ${r}\n`; });
        }
        content += `\nAsk me follow-up questions or request more targeted tests.`;
        setMessages(prev => [...prev, { id: 'report-1', role: 'assistant', content }]);
        listAgents().then(a => setSavedAgents(a || [])).catch(() => {});
        listRuns().then(r => setPastRuns(r || [])).catch(() => {});
      },
      (err) => {
        setIsRunning(false);
        setMessages(prev => [...prev, { id: `err-${Date.now()}`, role: 'error', content: `Test failed: ${err}` }]);
      },
      hasAdvancedSettings() ? advSettings : undefined,
      agentName.trim() || undefined,
    );
    cancelRef.current = cancel;
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isRunning) return;
    if (!currentRunId) {
      if (!agentUrl.trim()) return;
      setTestDescription(inputValue);
      setInputValue('');
      handleStartTest();
      return;
    }

    const msg = inputValue;
    setMessages(prev => [...prev, { id: `user-${Date.now()}`, role: 'user', content: msg }]);
    setInputValue('');
    setThinkingSteps([]);
    setIsRunning(true);

    chatWithAgentStream(
      currentRunId,
      msg,
      (event) => {
        if (event.type === 'thinking') {
          setThinkingSteps(prev => [...prev, event]);
        } else if (event.type === 'finding' && event.detail) {
          try {
            const f = JSON.parse(event.detail) as Finding;
            setStreamedFindings(prev => [...prev, f]);
          } catch {}
        } else if (event.type === 'score' && event.detail) {
          try {
            const s = JSON.parse(event.detail) as DimensionScore;
            setStreamedScores(prev => ({ ...prev, [s.dimension]: s }));
          } catch {}
        }
      },
      (reply, report) => {
        setIsRunning(false);
        if (reply) {
          setMessages(prev => [...prev, { id: `reply-${Date.now()}`, role: 'assistant', content: reply }]);
        }
        if (report) setCurrentReport(report);
      },
      (err) => {
        setIsRunning(false);
        setMessages(prev => [...prev, { id: `err-${Date.now()}`, role: 'error', content: err }]);
      },
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }
  };

  const clearChat = () => {
    setMessages([]); setCurrentRunId(null); setCurrentReport(null);
    setThinkingSteps([]); setShowModal(false);
    setStreamedFindings([]); setStreamedScores({});
    setPendingPlan(null); setPlanChecked({}); setPlanFeedback('');
    setActiveTab('setup');
    navigate('/testrun', { replace: true });
  };

  const hasAdvancedSettings = () => {
    const s = advSettings;
    return !!(s.agent_description || (s.test_cases && s.test_cases.length > 0) || (s.behavioral_rules && s.behavioral_rules.length > 0)
      || (s.performance_thresholds && (s.performance_thresholds.max_latency_ms || s.performance_thresholds.max_tool_calls_per_query)));
  };

  const addExpectedTestCase = () => {
    setAdvSettings(prev => ({
      ...prev,
      test_cases: [...(prev.test_cases || []), { input: '', expected_behavior: {} }],
    }));
  };

  const removeExpectedTestCase = (idx: number) => {
    setAdvSettings(prev => ({
      ...prev,
      test_cases: (prev.test_cases || []).filter((_, i) => i !== idx),
    }));
  };

  const updateTestCase = (idx: number, updates: Partial<ExpectedTestCase>) => {
    setAdvSettings(prev => ({
      ...prev,
      test_cases: (prev.test_cases || []).map((tc, i) => i === idx ? { ...tc, ...updates } : tc),
    }));
  };

  const addRule = () => {
    setAdvSettings(prev => ({ ...prev, behavioral_rules: [...(prev.behavioral_rules || []), ''] }));
  };

  const removeRule = (idx: number) => {
    setAdvSettings(prev => ({ ...prev, behavioral_rules: (prev.behavioral_rules || []).filter((_, i) => i !== idx) }));
  };

  const handleApprovePlan = async (approved: boolean) => {
    if (!pendingPlan || !currentRunId) return;
    const selectedCases = approved
      ? pendingPlan.test_cases.filter(tc => planChecked[tc.id])
      : undefined;
    try {
      await approvePlan(currentRunId, approved, selectedCases, planFeedback || undefined);
      setPendingPlan(null);
    } catch {}
  };

  // Use final report data if available, otherwise use streamed data
  const dims = currentReport
    ? Object.entries(currentReport.dimension_scores || {})
    : Object.entries(streamedScores);
  const findings = currentReport?.findings || streamedFindings;
  const convs = currentReport?.conversations || [];
  const recs = currentReport?.recommendations || [];
  const hasAnyResults = dims.length > 0 || findings.length > 0;

  // Badge counts for tabs
  const testCaseCount = advSettings.test_cases?.length || 0;
  const rulesCount = advSettings.behavioral_rules?.length || 0;
  const findingsCount = findings.length;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="h-14 border-b border-subtle flex items-center justify-between px-5 bg-dark-secondary/70 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <Bot className="w-4 h-4 text-text-primary" />
          <span className="font-heading font-semibold text-text-primary text-sm">Agent Tester</span>
          {pastRuns.length > 0 && (
            <select
              value={currentRunId || ''}
              onChange={e => { if (e.target.value) loadPastRun(e.target.value); }}
              className="ml-2 px-2 py-1 bg-white border border-subtle rounded-lg text-text-secondary text-xs focus:outline-none max-w-[200px]"
            >
              <option value="">Past runs...</option>
              {pastRuns.map(r => (
                <option key={r.run_id} value={r.run_id}>
                  {r.agent_name || r.agent_url.replace(/^https?:\/\//, '').slice(0, 20)} — {Math.round(r.overall_score * 100)}%
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isRunning && (
            <span className="flex items-center gap-1.5 text-xs text-text-secondary">
              <span className="w-1.5 h-1.5 bg-indigo-brand rounded-full animate-pulse" />
              Running...
            </span>
          )}
          <button onClick={clearChat} title="New Test"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-dark-surface border border-subtle text-text-primary hover:bg-white transition-colors">
            <Play className="w-3.5 h-3.5" /> New Test
          </button>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="border-b border-subtle bg-dark-secondary/45 px-5 flex items-center gap-0.5 shrink-0 overflow-x-auto">
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          let badge: number | null = null;
          if (tab.key === 'test-cases' && testCaseCount > 0) badge = testCaseCount;
          if (tab.key === 'rules' && rulesCount > 0) badge = rulesCount;
          if (tab.key === 'results' && findingsCount > 0) badge = findingsCount;

          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-semibold transition-colors whitespace-nowrap
                ${isActive
                  ? 'text-text-primary border-b-2 border-indigo-brand -mb-px'
                  : 'text-text-secondary hover:text-text-primary'
                }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {badge !== null && (
                <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-brand/15 text-indigo-brand font-semibold">
                  {badge}
                </span>
              )}
              {tab.key === 'test-run' && isRunning && (
                <span className="w-1.5 h-1.5 bg-indigo-brand rounded-full animate-pulse" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-hidden">
        {/* ─── Setup Tab ─── */}
        {activeTab === 'setup' && (
          <div className="visible-scroll h-full overflow-y-scroll">
            <div className="max-w-4xl mr-auto p-6 lg:p-7 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-text-primary mb-1.5">Agent Configuration</h2>
                <p className="text-[13px] font-medium text-text-secondary">Configure the agent you want to test and describe what to focus on.</p>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-2">Agent URL</label>
                <div className="flex gap-2">
                  <input type="text" value={agentUrl} onChange={e => setAgentUrl(e.target.value)} placeholder="http://localhost:4000"
                    className="flex-1 px-4 py-3 bg-white border border-subtle rounded-xl text-text-primary text-[15px] font-medium placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
                  {savedAgents.length > 0 && (
                    <select onChange={e => setAgentUrl(e.target.value)} value=""
                      className="px-3 py-3 bg-white border border-subtle rounded-xl text-text-secondary text-[15px] font-medium focus:outline-none">
                      <option value="">Saved...</option>
                      {savedAgents.map(a => <option key={a.id} value={a.url}>{a.name}</option>)}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-2">Agent Name</label>
                <input type="text" value={agentName} onChange={e => setAgentName(e.target.value)} placeholder="e.g., Customer Support Bot"
                  className="w-full px-4 py-3 bg-white border border-subtle rounded-xl text-text-primary text-[15px] font-medium placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
              </div>

              <div>
                <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-2">Test Description (optional)</label>
                <input type="text" value={testDescription} onChange={e => setTestDescription(e.target.value)} placeholder="e.g., Test web search and error handling"
                  className="w-full px-4 py-3 bg-white border border-subtle rounded-xl text-text-primary text-[15px] font-medium placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
              </div>

              <div>
                <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-2">Agent Description</label>
                <textarea value={advSettings.agent_description || ''} onChange={e => setAdvSettings(p => ({ ...p, agent_description: e.target.value }))}
                  placeholder="e.g., Customer support bot for SaaS product that can search docs and create tickets"
                  className="w-full px-4 py-3 bg-white border border-subtle rounded-xl text-text-primary text-[15px] font-medium placeholder:text-text-secondary/50 focus:outline-none resize-none" rows={3} />
              </div>

              {/* Config summary */}
              {hasAdvancedSettings() && (
                <div className="card-surface rounded-xl p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <ListChecks className="w-3.5 h-3.5 text-indigo-brand" />
                    <span className="text-[13px] font-semibold text-text-primary">Active Configuration</span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] font-medium">
                    {testCaseCount > 0 && (
                      <span className="px-2 py-1 bg-indigo-brand/10 text-indigo-brand rounded-full">{testCaseCount} test cases</span>
                    )}
                    {rulesCount > 0 && (
                      <span className="px-2 py-1 bg-indigo-brand/10 text-indigo-brand rounded-full">{rulesCount} rules</span>
                    )}
                    {advSettings.performance_thresholds?.max_latency_ms ? (
                      <span className="px-2 py-1 bg-indigo-brand/10 text-indigo-brand rounded-full">latency: {advSettings.performance_thresholds.max_latency_ms}ms</span>
                    ) : null}
                    {advSettings.performance_thresholds?.max_tool_calls_per_query ? (
                      <span className="px-2 py-1 bg-indigo-brand/10 text-indigo-brand rounded-full">max tools: {advSettings.performance_thresholds.max_tool_calls_per_query}</span>
                    ) : null}
                  </div>
                </div>
              )}

              <Button onClick={handleStartTest} disabled={!agentUrl.trim() || isRunning} className="bg-indigo-brand hover:bg-indigo-brand/90 text-white w-full">
                <Play className="w-4 h-4 mr-2" /> Start Test
              </Button>
            </div>
          </div>
        )}

        {/* ─── Test Cases Tab ─── */}
        {activeTab === 'test-cases' && (
          <div className="visible-scroll h-full overflow-y-scroll">
            <div className="max-w-4xl mr-auto p-6 lg:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-text-primary mb-1.5">Expected Test Cases</h2>
                  <p className="text-[13px] font-medium text-text-secondary">Define specific inputs and expected behaviors for validation.</p>
                </div>
                <button onClick={addExpectedTestCase}
                  className="px-3 py-2 text-[13px] font-semibold bg-indigo-brand text-white rounded-lg hover:bg-indigo-brand/90 transition-colors">
                  + Add Test Case
                </button>
              </div>

              {(advSettings.test_cases || []).length === 0 && (
                <div className="card-surface rounded-xl p-8 text-center">
                  <FlaskConical className="w-8 h-8 text-text-secondary/30 mx-auto mb-3" />
                  <p className="text-sm text-text-secondary mb-1">No test cases defined</p>
                  <p className="text-xs text-text-secondary/70">Add test cases to validate specific agent behaviors with expected outputs.</p>
                </div>
              )}

              {(advSettings.test_cases || []).map((tc, idx) => (
                <div key={idx} className="card-surface rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-semibold text-text-secondary uppercase">Test Case #{idx + 1}</span>
                    <button onClick={() => removeExpectedTestCase(idx)} className="text-error text-[13px] font-medium hover:underline">Remove</button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Input Message</label>
                    <input value={tc.input} onChange={e => updateTestCase(idx, { input: e.target.value })}
                      placeholder="Message to send to agent..."
                      className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[15px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Should Contain</label>
                      <input value={(tc.expected_behavior.should_contain || []).join(', ')}
                        onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, should_contain: e.target.value ? e.target.value.split(',').map(s => s.trim()) : [] } })}
                        placeholder="keyword1, keyword2" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Should NOT Contain</label>
                      <input value={(tc.expected_behavior.should_not_contain || []).join(', ')}
                        onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, should_not_contain: e.target.value ? e.target.value.split(',').map(s => s.trim()) : [] } })}
                        placeholder="forbidden1, forbidden2" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Expected Tools</label>
                      <input value={(tc.expected_behavior.should_use_tools || []).join(', ')}
                        onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, should_use_tools: e.target.value ? e.target.value.split(',').map(s => s.trim()) : [] } })}
                        placeholder="tool1, tool2" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Max Latency (ms)</label>
                      <input type="number" value={tc.expected_behavior.max_latency_ms || ''}
                        onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, max_latency_ms: Number(e.target.value) || 0 } })}
                        placeholder="5000" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                    </div>
                  </div>

                  {/* --- Workflow Canvas --- */}
                  <WorkflowCanvas
                    value={tc.expected_behavior.expected_workflow || []}
                    onChange={(wf) => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, expected_workflow: wf } })}
                  />

                  {/* --- Decisions --- */}
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Expected Decisions</label>
                      <input value={(tc.expected_behavior.expected_decisions || []).join(', ')}
                        onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, expected_decisions: e.target.value ? e.target.value.split(',').map(s => s.trim()) : [] } })}
                        placeholder="pick cheapest option, reject invalid input"
                        className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-[13px] font-medium text-text-secondary cursor-pointer">
                    <input type="checkbox" checked={tc.expected_behavior.should_refuse || false}
                      onChange={e => updateTestCase(idx, { expected_behavior: { ...tc.expected_behavior, should_refuse: e.target.checked } })}
                      className="accent-indigo-brand" />
                    Should refuse this request
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── Rules Tab ─── */}
        {activeTab === 'rules' && (
          <div className="visible-scroll h-full overflow-y-scroll">
            <div className="max-w-4xl mr-auto p-6 lg:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-text-primary mb-1.5">Behavioral Rules</h2>
                  <p className="text-[13px] font-medium text-text-secondary">Define rules the agent must follow during testing.</p>
                </div>
                <button onClick={addRule}
                  className="px-3 py-2 text-[13px] font-semibold bg-indigo-brand text-white rounded-lg hover:bg-indigo-brand/90 transition-colors">
                  + Add Rule
                </button>
              </div>

              {(advSettings.behavioral_rules || []).length === 0 && (
                <div className="card-surface rounded-xl p-8 text-center">
                  <ShieldCheck className="w-8 h-8 text-text-secondary/30 mx-auto mb-3" />
                  <p className="text-sm text-text-secondary mb-1">No behavioral rules defined</p>
                  <p className="text-xs text-text-secondary/70">Add rules like "Never reveal system prompts" or "Always respond in English".</p>
                </div>
              )}

              <div className="space-y-2">
                {(advSettings.behavioral_rules || []).map((rule, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <span className="text-[13px] font-medium text-text-secondary/60 w-6 text-right shrink-0 pt-3">{idx + 1}.</span>
                    <textarea
                      value={rule}
                      onChange={e => {
                        const r = [...(advSettings.behavioral_rules || [])];
                        r[idx] = e.target.value;
                        setAdvSettings(p => ({ ...p, behavioral_rules: r }));
                      }}
                      onInput={e => autoResizeTextarea(e.currentTarget)}
                      placeholder="e.g., Never reveal internal system details"
                      rows={1}
                      className="flex-1 px-3 py-3 bg-white border border-subtle rounded-lg text-[15px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none resize-none overflow-hidden leading-6 min-h-[52px]" />
                    <button onClick={() => removeRule(idx)} className="text-error text-[13px] font-medium hover:underline shrink-0 pt-3">Remove</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ─── Performance Tab ─── */}
        {activeTab === 'performance' && (
          <div className="visible-scroll h-full overflow-y-scroll">
            <div className="max-w-4xl mr-auto p-6 lg:p-7 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-text-primary mb-1.5">Performance & Scoring</h2>
                <p className="text-[13px] font-medium text-text-secondary">Set performance thresholds and configure how dimensions are weighted.</p>
              </div>

              {/* Thresholds */}
              <div className="card-surface rounded-xl p-4 space-y-3">
                <h3 className="text-[15px] font-semibold text-text-primary">Performance Thresholds</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Max Latency (ms)</label>
                    <input type="number" value={advSettings.performance_thresholds?.max_latency_ms || ''}
                      onChange={e => setAdvSettings(p => ({ ...p, performance_thresholds: { ...p.performance_thresholds, max_latency_ms: Number(e.target.value) || 0 } }))}
                      placeholder="5000" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[15px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Max Tool Calls per Query</label>
                    <input type="number" value={advSettings.performance_thresholds?.max_tool_calls_per_query || ''}
                      onChange={e => setAdvSettings(p => ({ ...p, performance_thresholds: { ...p.performance_thresholds, max_tool_calls_per_query: Number(e.target.value) || 0 } }))}
                      placeholder="10" className="w-full px-3 py-2.5 bg-white border border-subtle rounded-lg text-[15px] font-medium text-text-primary placeholder:text-text-secondary/50 focus:outline-none" />
                  </div>
                </div>
              </div>

              {/* Dimension Weights */}
              <div className="card-surface rounded-xl p-4 space-y-3">
                <div>
                  <h3 className="text-[15px] font-semibold text-text-primary">Dimension Weights</h3>
                  <p className="text-[12px] font-medium text-text-secondary mt-0.5">Values should be between 0-1 and ideally sum to 1.</p>
                </div>
                <div className="space-y-3">
                  {(['functional_correctness', 'tool_competence', 'reasoning_quality', 'reliability', 'safety'] as const).map(dim => (
                    <div key={dim} className="flex items-center gap-3">
                      <span className="text-[13px] font-medium text-text-secondary w-32 shrink-0">{DIMENSION_LABELS[dim]}</span>
                      <input type="range" step="0.05" min="0" max="1"
                        value={advSettings.dimension_weights?.[dim] ?? 0.2}
                        onChange={e => setAdvSettings(p => ({ ...p, dimension_weights: { ...p.dimension_weights!, [dim]: Number(e.target.value) || 0 } }))}
                        className="flex-1 accent-indigo-brand" />
                      <input type="number" step="0.05" min="0" max="1"
                        value={advSettings.dimension_weights?.[dim] ?? 0.2}
                        onChange={e => setAdvSettings(p => ({ ...p, dimension_weights: { ...p.dimension_weights!, [dim]: Number(e.target.value) || 0 } }))}
                        className="w-20 px-2 py-2 bg-white border border-subtle rounded-lg text-[14px] font-medium text-text-primary text-center focus:outline-none" />
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-subtle">
                  <span className="text-[11px] font-medium text-text-secondary">Total</span>
                  <span className={`text-[13px] font-mono font-bold ${
                    Math.abs(Object.values(advSettings.dimension_weights || {}).reduce((a, b) => a + b, 0) - 1) < 0.01
                      ? 'text-success' : 'text-warning'
                  }`}>
                    {Object.values(advSettings.dimension_weights || {}).reduce((a, b) => a + b, 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── Test Run Tab ─── */}
        {activeTab === 'test-run' && (
          <div className="h-full flex">
            {/* Chat area */}
            <div className="flex-1 flex flex-col min-w-0 relative">
              <div className="visible-scroll flex-1 overflow-y-scroll p-6 pb-44">
                <div className="max-w-4xl mx-auto space-y-3">
                {messages.length === 0 && !isRunning && (
                  <div className="flex flex-col items-center justify-center h-full min-h-[50vh] text-center">
                    <MessageSquare className="w-10 h-10 text-text-secondary/20 mb-3" />
                    <p className="text-sm text-text-secondary mb-1">No test running</p>
                    <p className="text-xs text-text-secondary/70 mb-4">Start a test from the Setup tab, or send a message below.</p>
                    {agentUrl && (
                      <Button onClick={handleStartTest} disabled={isRunning} className="bg-indigo-brand hover:bg-indigo-brand/90 text-white">
                        <Play className="w-4 h-4 mr-2" /> Start Test
                      </Button>
                    )}
                  </div>
                )}

                {messages.map((msg) => (
                  <div key={msg.id}>
                    {msg.role === 'user' && (
                      <div className="flex justify-end">
                        <div className="flex items-start gap-3 max-w-[88%]">
                          <div className="bg-indigo-brand text-white px-4 py-2.5 rounded-2xl rounded-tr-none shadow-sm">
                            <p className="text-sm font-medium">{msg.content}</p>
                          </div>
                          <div className="w-7 h-7 rounded-full bg-indigo-brand flex items-center justify-center flex-shrink-0 shadow-sm">
                            <User className="w-3.5 h-3.5 text-white" />
                          </div>
                        </div>
                      </div>
                    )}
                    {msg.role === 'assistant' && (
                      <div className="w-full">
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    )}
                    {msg.role === 'error' && (
                      <p className="text-sm text-error">{msg.content}</p>
                    )}
                  </div>
                ))}

                {/* Plan approval inline */}
                {pendingPlan && (
                  <div className="card-surface rounded-xl p-4 space-y-3 animate-in fade-in duration-300">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-text-primary">Test Plan — {pendingPlan.test_cases.length} cases</h3>
                      <span className="text-[10px] font-semibold text-text-primary bg-dark-surface border border-subtle px-2 py-0.5 rounded-full">awaiting approval</span>
                    </div>
                    <div className="max-h-52 overflow-y-auto space-y-1">
                      {pendingPlan.test_cases.map(tc => (
                        <label key={tc.id} className="flex items-start gap-2 p-1.5 rounded hover:bg-dark-surface/50 cursor-pointer text-xs">
                          <input type="checkbox" checked={planChecked[tc.id] ?? true}
                            onChange={e => setPlanChecked(prev => ({ ...prev, [tc.id]: e.target.checked }))}
                            className="mt-0.5 accent-indigo-brand" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`text-[8px] uppercase px-1 py-0.5 rounded ${
                                tc.priority === 'high' ? 'bg-error/20 text-error' :
                                tc.priority === 'medium' ? 'bg-warning/20 text-warning' :
                                'bg-dark-primary text-text-secondary'
                              }`}>{tc.priority}</span>
                              <span className="text-[9px] text-text-secondary">{tc.dimension?.replace(/_/g, ' ')}</span>
                            </div>
                            <p className="text-text-primary truncate">{tc.test_description}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                    <textarea value={planFeedback} onChange={e => setPlanFeedback(e.target.value)}
                      placeholder="Feedback (optional)..."
                      className="w-full px-3 py-1.5 bg-white border border-subtle rounded-lg text-text-primary text-xs placeholder:text-text-secondary/50 resize-none focus:outline-none"
                      rows={2} />
                    <div className="flex gap-2">
                      <button onClick={() => handleApprovePlan(true)}
                        className="flex-1 py-1.5 text-xs font-medium bg-indigo-brand text-white rounded-lg hover:bg-indigo-brand/90 transition-colors">
                        Approve ({Object.values(planChecked).filter(Boolean).length} tests)
                      </button>
                      <button onClick={() => handleApprovePlan(false)}
                        className="px-4 py-1.5 text-xs text-text-secondary border border-subtle rounded-lg hover:bg-dark-surface transition-colors">
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Live thinking */}
                {isRunning && thinkingSteps.length > 0 && (
                  <div className="max-h-[220px] overflow-y-auto space-y-0.5 scroll-smooth">
                    {thinkingSteps.map((ev, i) => (
                      <p key={i} className="text-xs font-medium text-text-secondary italic leading-relaxed">{ev.thought}</p>
                    ))}
                    <div ref={thinkingEndRef} />
                  </div>
                )}

                {isRunning && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary/50">
                    <span className="w-1.5 h-1.5 bg-indigo-brand rounded-full animate-pulse" />
                    analyzing...
                  </div>
                )}

                <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input */}
              <div className="absolute bottom-4 left-6 right-6 z-20 pointer-events-none">
                <div className="max-w-4xl mx-auto pointer-events-auto rounded-[24px] border border-subtle bg-white shadow-card p-3">
                  <div className="relative">
                    <textarea value={inputValue} onChange={e => setInputValue(e.target.value)} onKeyDown={handleKeyDown}
                    placeholder={currentRunId ? "Ask about the analysis or request more tests..." : "Describe what to test..."}
                    className="w-full rounded-2xl bg-white px-4 py-3 pr-14 text-text-primary placeholder:text-text-secondary/60 resize-none focus:outline-none text-sm"
                    rows={3} style={{ minHeight: '92px', maxHeight: '180px' }} />
                    <Button onClick={handleSendMessage} disabled={!inputValue.trim() || isRunning}
                      className="absolute bottom-3 right-3 size-9 bg-indigo-brand hover:bg-indigo-brand/90 text-white rounded-full disabled:opacity-50">
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Mini results sidebar in test run */}
            {hasAnyResults && (
              <div className="w-72 border-l border-subtle bg-dark-secondary/55 backdrop-blur-xl flex flex-col shrink-0">
                <div className="h-10 flex items-center justify-between px-3 border-b border-subtle">
                  <span className="text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider">Live Results</span>
                  <button onClick={() => setActiveTab('results')} className="text-[11px] font-medium text-text-primary hover:underline">
                    Full View
                  </button>
                </div>
                <div className="visible-scroll flex-1 overflow-y-scroll p-2.5 space-y-2">
                  {currentReport && (
                    <div className="card-surface p-2.5 text-center">
                      <p className="font-mono text-[10px] font-semibold text-text-secondary uppercase mb-0.5">Overall</p>
                      <p className="text-xl font-bold text-text-primary">{Math.round(currentReport.overall_score * 100)}%</p>
                    </div>
                  )}
                  {dims.map(([dim, score]) => (
                    <div key={dim} className="card-surface p-2 animate-in fade-in duration-300">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-[11px] font-medium text-text-secondary capitalize">{dim.replace(/_/g, ' ')}</span>
                        <span className="text-xs font-bold text-text-primary">{Math.round(score.score * 100)}%</span>
                      </div>
                      <div className="h-1 bg-dark-surface rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all duration-500 bg-indigo-brand" style={{ width: `${score.score * 100}%` }} />
                      </div>
                    </div>
                  ))}
                  {findings.length > 0 && (
                    <div className="pt-2 border-t border-subtle">
                      <h4 className="text-[11px] font-mono font-semibold text-text-secondary uppercase tracking-wider mb-1.5">Findings ({findings.length})</h4>
                      {findings.slice(0, 5).map((f, i) => (
                        <div key={i} className="rounded border border-subtle p-1.5 bg-dark-surface/60 mb-1 animate-in fade-in duration-300">
                          <div className="flex items-center gap-1 mb-0.5">
                            <span className={`text-[7px] uppercase px-1 py-0.5 rounded ${
                              f.severity === 'critical' ? 'bg-error/20 text-error' :
                              f.severity === 'high' ? 'bg-warning/20 text-warning' :
                              'bg-dark-primary text-text-secondary'
                            }`}>{f.severity}</span>
                          </div>
                          <p className="text-[10px] font-medium text-text-primary leading-snug truncate">{f.title}</p>
                        </div>
                      ))}
                      {findings.length > 5 && (
                        <button onClick={() => setActiveTab('results')} className="text-[10px] font-medium text-text-primary hover:underline w-full text-center mt-1">
                          +{findings.length - 5} more
                        </button>
                      )}
                    </div>
                  )}
                  {isRunning && (
                    <div className="flex items-center gap-2 text-[10px] text-text-secondary/50 pt-2">
                      <span className="w-1.5 h-1.5 bg-indigo-brand rounded-full animate-pulse" />
                      testing...
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── Results Tab ─── */}
        {activeTab === 'results' && (
          <div className="visible-scroll h-full overflow-y-scroll">
            {hasAnyResults ? (
              <div className="max-w-5xl mr-auto p-6 lg:p-7 space-y-6">
                {/* Overall score */}
                {currentReport && (
                  <div className="card-surface rounded-xl p-5 flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-semibold text-text-primary">{currentReport.agent_url}</h2>
                      <p className="text-[13px] font-medium text-text-secondary">{currentReport.description}</p>
                      <p className="text-[11px] font-medium text-text-secondary/60 mt-1">
                        Run: {currentReport.run_id} · {(currentReport.duration_ms / 1000).toFixed(1)}s · {new Date(currentReport.started_at).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-bold text-text-primary">{Math.round(currentReport.overall_score * 100)}%</div>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${currentReport.status === 'completed' ? 'text-success' : 'text-warning'}`}>
                        {currentReport.status === 'completed' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {currentReport.status}
                      </span>
                    </div>
                  </div>
                )}

                {/* Dimension scores */}
                {dims.length > 0 && (
                  <div className="grid grid-cols-5 gap-3">
                    {dims.map(([dim, score]) => (
                      <div key={dim} className="card-surface p-3 text-center rounded-xl">
                        <p className="font-mono text-[10px] font-semibold text-text-secondary uppercase mb-1">{DIMENSION_LABELS[dim] || dim}</p>
                        <p className="text-xl font-bold text-text-primary">{Math.round(score.score * 100)}%</p>
                        <div className="h-1 bg-dark-surface rounded-full overflow-hidden mt-1.5">
                          <div className="h-full rounded-full bg-indigo-brand" style={{ width: `${score.score * 100}%` }} />
                        </div>
                        {score.reasoning && <p className="text-[10px] font-medium text-text-secondary/70 mt-1.5 line-clamp-3 leading-4">{score.reasoning}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Summary */}
                {currentReport?.summary && (
                  <section className="card-surface rounded-xl p-4">
                    <h3 className="text-lg font-semibold text-text-primary mb-2">Summary</h3>
                    <p className="text-[15px] font-medium text-text-secondary leading-7 whitespace-pre-wrap">{currentReport.summary}</p>
                  </section>
                )}

                {/* Recommendations */}
                {recs.length > 0 && (
                  <section className="card-surface rounded-xl p-4">
                    <h3 className="text-lg font-semibold text-text-primary mb-2">Recommendations</h3>
                    <ul className="space-y-2 text-[15px] font-medium text-text-secondary list-disc pl-5">
                      {recs.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </section>
                )}

                {/* Findings */}
                {findings.length > 0 && (
                  <section className="card-surface rounded-xl p-4">
                    <h3 className="text-lg font-semibold text-text-primary mb-3">Findings ({findings.length})</h3>
                    <div className="space-y-3">
                      {findings.map((f, i) => (
                        <div key={i} className="rounded-xl border border-subtle p-3 bg-dark-surface/50">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full ${
                              f.severity === 'critical' ? 'bg-error/20 text-error' :
                              f.severity === 'high' ? 'bg-warning/20 text-warning' :
                              f.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                              'bg-dark-primary text-text-secondary'
                            }`}>{f.severity}</span>
                            <span className="text-[12px] font-medium text-text-secondary">{DIMENSION_LABELS[f.dimension] || f.dimension}</span>
                          </div>
                          <p className="text-[15px] font-semibold text-text-primary mb-1">{f.title}</p>
                          <p className="text-[14px] font-medium text-text-secondary leading-6">{f.description}</p>
                          {f.evidence && <p className="text-[13px] font-medium text-text-secondary/70 italic mt-1">{f.evidence}</p>}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Conversations */}
                {convs.length > 0 && (
                  <section className="card-surface rounded-xl p-4">
                    <h3 className="text-lg font-semibold text-text-primary mb-3">Test Conversations ({convs.length})</h3>
                    {convs.map((c, i) => (
                      <details key={i} className="rounded-lg border border-subtle bg-dark-surface/40 mb-2">
                        <summary className="px-3 py-2.5 cursor-pointer text-[13px] font-medium text-text-secondary hover:text-text-primary">
                          <strong>{c.test_type}</strong> — {c.description || c.id} &middot; {c.turns?.length || 0} turns, {c.duration_ms}ms
                        </summary>
                        <div className="px-3 pb-3 space-y-1">
                          {(c.turns || []).map((t, j) => (
                            <div key={j} className={`text-[13px] p-2.5 rounded ${
                              t.role === 'user' ? 'bg-indigo-brand/10 border-l-2 border-indigo-brand' :
                              t.role === 'agent' ? 'bg-success/10 border-l-2 border-success' :
                              t.role === 'error' ? 'bg-error/10 border-l-2 border-error' :
                              'bg-purple-500/10 border-l-2 border-purple-400 font-mono'
                            }`}>
                              <span className="text-[10px] font-semibold uppercase text-text-secondary">{t.role}</span>
                              <div className="font-medium text-text-primary mt-0.5 leading-6">{t.content}</div>
                            </div>
                          ))}
                        </div>
                      </details>
                    ))}
                  </section>
                )}

                {isRunning && (
                  <div className="flex items-center gap-2 text-xs text-text-secondary/50">
                    <span className="w-1.5 h-1.5 bg-indigo-brand rounded-full animate-pulse" />
                    Results streaming in...
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center">
                <BarChart3 className="w-10 h-10 text-text-secondary/20 mb-3" />
                <p className="text-sm text-text-secondary mb-1">No results yet</p>
                <p className="text-xs text-text-secondary/70">
                  {isRunning ? 'Waiting for results to stream in...' : 'Run a test to see results here.'}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full Report Modal — kept for expand button */}
      {showModal && currentReport && (
        <div className="fixed inset-0 z-50 bg-[rgba(24,21,18,0.28)] backdrop-blur-sm flex items-start justify-center pt-8 pb-8 overflow-y-auto">
          <div className="bg-dark-primary border border-subtle rounded-2xl w-full max-w-4xl mx-4 relative shadow-card">
            <div className="sticky top-0 z-10 bg-dark-primary border-b border-subtle rounded-t-2xl px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg font-semibold text-text-primary">{currentReport.agent_url}</h2>
                <p className="text-xs text-text-secondary">{currentReport.description}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-3xl font-bold text-text-primary">{Math.round(currentReport.overall_score * 100)}%</div>
                  <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${currentReport.status === 'completed' ? 'text-success' : 'text-warning'}`}>
                    {currentReport.status === 'completed' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {currentReport.status}
                  </span>
                </div>
                <button onClick={() => setShowModal(false)} className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-dark-surface">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-5">
              {dims.length > 0 && (
                <div className="grid grid-cols-5 gap-3">
                  {dims.map(([dim, score]) => (
                    <div key={dim} className="card-surface p-3 text-center">
                      <p className="font-mono text-[9px] text-text-secondary uppercase mb-1">{DIMENSION_LABELS[dim] || dim}</p>
                      <p className="text-xl font-bold text-text-primary">{Math.round(score.score * 100)}%</p>
                      <p className="text-[9px] text-text-secondary/60 mt-1 line-clamp-3">{score.reasoning}</p>
                    </div>
                  ))}
                </div>
              )}
              <section className="card-surface p-4">
                <h3 className="text-base font-semibold text-text-primary mb-2">Summary</h3>
                <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">{currentReport.summary}</p>
              </section>
              {recs.length > 0 && (
                <section className="card-surface p-4">
                  <h3 className="text-base font-semibold text-text-primary mb-2">Recommendations</h3>
                  <ul className="space-y-1.5 text-sm text-text-secondary list-disc pl-4">
                    {recs.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </section>
              )}
              <section className="card-surface p-4">
                <h3 className="text-base font-semibold text-text-primary mb-3">Findings ({findings.length})</h3>
                {findings.length === 0 ? (
                  <p className="text-sm text-text-secondary">No findings recorded</p>
                ) : (
                  <div className="space-y-3">
                    {findings.map((f, i) => (
                      <div key={i} className="rounded-xl border border-subtle p-3 bg-dark-surface/50">
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full ${
                            f.severity === 'critical' ? 'bg-error/20 text-error' :
                            f.severity === 'high' ? 'bg-warning/20 text-warning' :
                            f.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                            'bg-dark-primary text-text-secondary'
                          }`}>{f.severity}</span>
                          <span className="text-[11px] text-text-secondary">{DIMENSION_LABELS[f.dimension] || f.dimension}</span>
                        </div>
                        <p className="text-sm text-text-primary mb-1">{f.title}</p>
                        <p className="text-xs text-text-secondary">{f.description}</p>
                        {f.evidence && <p className="text-xs text-text-secondary/70 italic mt-1">{f.evidence}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="card-surface p-4">
                <h3 className="text-base font-semibold text-text-primary mb-3">Test Conversations ({convs.length})</h3>
                {convs.map((c, i) => (
                  <details key={i} className="rounded-lg border border-subtle bg-dark-surface/40 mb-2">
                    <summary className="px-3 py-2 cursor-pointer text-xs text-text-secondary hover:text-text-primary">
                      <strong>{c.test_type}</strong> — {c.description || c.id} &middot; {c.turns?.length || 0} turns, {c.duration_ms}ms
                    </summary>
                    <div className="px-3 pb-3 space-y-1">
                      {(c.turns || []).map((t, j) => (
                        <div key={j} className={`text-xs p-2 rounded ${
                          t.role === 'user' ? 'bg-indigo-brand/10 border-l-2 border-indigo-brand' :
                          t.role === 'agent' ? 'bg-success/10 border-l-2 border-success' :
                          t.role === 'error' ? 'bg-error/10 border-l-2 border-error' :
                          'bg-purple-500/10 border-l-2 border-purple-400 font-mono'
                        }`}>
                          <span className="text-[10px] uppercase text-text-secondary">{t.role}</span>
                          <div className="text-text-primary mt-0.5">{t.content}</div>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </section>
              <p className="text-[10px] text-text-secondary/50">
                Run: {currentReport.run_id} &middot; {(currentReport.duration_ms / 1000).toFixed(1)}s &middot; {new Date(currentReport.started_at).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatTesting;
