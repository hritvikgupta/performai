import { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  ChevronDown,
  Bot,
  ArrowUpRight,
  Loader2
} from 'lucide-react';
import { listRuns, type TestReport } from '@/api/client';
import { useNavigate } from 'react-router-dom';

const DIMENSION_LABELS: Record<string, string> = {
  functional_correctness: 'Functional',
  tool_competence: 'Tool Use',
  reasoning_quality: 'Reasoning',
  reliability: 'Reliability',
  safety: 'Safety',
};

const getStatusIcon = (status: string) => {
  if (status === 'completed') return <CheckCircle className="w-4 h-4 text-success" />;
  if (status === 'failed' || status === 'incomplete') return <XCircle className="w-4 h-4 text-error" />;
  return <Clock className="w-4 h-4 text-indigo-brand animate-pulse" />;
};

const getStatusClass = (status: string) => {
  if (status === 'completed') return 'bg-success/10 text-success border border-success/10';
  if (status === 'failed' || status === 'incomplete') return 'bg-error/10 text-error border border-error/10';
  return 'bg-dark-surface text-text-primary border border-subtle';
};

const TestRuns = () => {
  const navigate = useNavigate();
  const [runs, setRuns] = useState<TestReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedRun, setSelectedRun] = useState<TestReport | null>(null);

  useEffect(() => { loadRuns(); }, []);

  async function loadRuns() {
    setLoading(true);
    try {
      const data = await listRuns();
      setRuns(data || []);
    } catch { setRuns([]); }
    finally { setLoading(false); }
  }

  const filteredRuns = runs.filter((run) => {
    const matchesSearch = !searchQuery ||
      run.run_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      run.agent_url.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (run.agent_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (run.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || run.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  // Detail view for a selected run
  if (selectedRun) {
    const dims = Object.entries(selectedRun.dimension_scores || {});
    const findings = selectedRun.findings || [];
    const convs = selectedRun.conversations || [];
    const recs = selectedRun.recommendations || [];

    return (
      <div className="p-4 lg:p-5 space-y-5">
        <button onClick={() => setSelectedRun(null)} className="text-sm text-text-secondary hover:text-text-primary">
          &larr; Back to Test Runs
        </button>

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-xl font-semibold text-text-primary">{selectedRun.agent_name || selectedRun.agent_url}</h1>
            {selectedRun.agent_name && <p className="text-xs text-text-secondary mt-0.5 font-mono">{selectedRun.agent_url}</p>}
            <p className="text-sm text-text-secondary mt-1">{selectedRun.description}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-text-primary">
              {Math.round(selectedRun.overall_score * 100)}%
            </div>
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${getStatusClass(selectedRun.status)}`}>
              {getStatusIcon(selectedRun.status)} {selectedRun.status}
            </span>
          </div>
        </div>

        {/* Dimension Scores */}
        {dims.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {dims.map(([dim, score]) => (
              <div key={dim} className="card-surface p-3 text-center">
                <p className="font-mono text-[10px] text-text-secondary uppercase mb-1">{DIMENSION_LABELS[dim] || dim}</p>
                <p className="text-xl font-bold text-text-primary">
                  {Math.round(score.score * 100)}%
                </p>
                <p className="text-[10px] text-text-secondary mt-1 line-clamp-2">{score.reasoning}</p>
              </div>
            ))}
          </div>
        )}

        {/* Summary */}
        <section className="card-surface p-4 space-y-2">
          <h3 className="text-base font-semibold text-text-primary">Summary</h3>
          <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">{selectedRun.summary}</p>
        </section>

        {/* Recommendations */}
        {recs.length > 0 && (
          <section className="card-surface p-4 space-y-2">
            <h3 className="text-base font-semibold text-text-primary">Recommendations</h3>
            <ul className="space-y-2 text-sm text-text-secondary list-disc pl-4">
              {recs.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </section>
        )}

        {/* Findings */}
        <section className="card-surface p-4 space-y-3">
          <h3 className="text-base font-semibold text-text-primary">Findings ({findings.length})</h3>
          {findings.length === 0 ? (
            <p className="text-xs text-text-secondary">No findings recorded</p>
          ) : (
            <div className="space-y-3">
              {findings.map((f, i) => (
                <div key={i} className="rounded-xl border border-subtle p-3 bg-dark-surface/50">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full ${
                      f.severity === 'critical' ? 'bg-error/20 text-error' :
                      f.severity === 'high' ? 'bg-warning/20 text-warning' :
                      f.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                      'bg-dark-primary text-text-secondary'
                    }`}>{f.severity}</span>
                    <span className="text-[11px] text-text-secondary">{DIMENSION_LABELS[f.dimension] || f.dimension}</span>
                  </div>
                  <p className="text-sm text-text-primary mb-1">{f.title}</p>
                  <p className="text-xs text-text-secondary mb-1">{f.description}</p>
                  {f.evidence && <p className="text-xs text-text-secondary/80 italic">{f.evidence}</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Conversations */}
        <section className="card-surface p-4 space-y-3">
          <h3 className="text-base font-semibold text-text-primary">Test Conversations ({convs.length})</h3>
          {convs.map((c, i) => (
            <details key={i} className="rounded-lg border border-subtle bg-dark-surface/40">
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

        <div className="text-xs text-text-secondary">
          Run ID: {selectedRun.run_id} &middot; Duration: {(selectedRun.duration_ms / 1000).toFixed(1)}s &middot; Started: {new Date(selectedRun.started_at).toLocaleString()}
        </div>
      </div>
    );
  }

  // List view
  return (
    <div className="p-4 lg:p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Test Runs</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">View and manage your agent test executions</p>
        </div>
        <button onClick={loadRuns} className="text-[11px] text-text-secondary hover:text-text-primary">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-secondary" />
          <input type="text" placeholder="Search by run ID, agent URL, or description..."
            value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-subtle rounded-xl text-sm text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
        </div>
        <button onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm transition-colors ${showFilters ? 'border-subtle bg-dark-surface text-text-primary' : 'border-subtle text-text-secondary hover:text-text-primary bg-white'}`}>
          <Filter className="w-4 h-4" /> Filters <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {showFilters && (
        <div className="flex flex-wrap gap-4 p-4 card-surface">
          <div className="flex flex-col gap-2">
            <label className="text-xs font-mono text-text-secondary uppercase tracking-wider">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 bg-white border border-subtle rounded-lg text-text-primary text-sm focus:border-indigo-brand/20 focus:outline-none">
              <option value="all">All</option>
              <option value="completed">Completed</option>
              <option value="incomplete">Incomplete</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="card-surface overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-text-secondary">Loading test runs...</div>
        ) : filteredRuns.length === 0 ? (
          <div className="p-8 text-center text-text-secondary">
            {runs.length === 0 ? 'No test runs yet. Go to Chat Testing to run your first test.' : 'No runs match your filters.'}
          </div>
        ) : (
          <div className="max-h-[400px] overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-subtle bg-dark-surface/50">
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Run ID</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Agent</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Status</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Score</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Findings</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Duration</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Time</th>
                  <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider"></th>
                </tr>
              </thead>
              <tbody>
                {filteredRuns.map((run) => (
                  <tr
                    key={run.run_id}
                    className="border-b border-subtle/50 hover:bg-dark-surface/30 transition-colors cursor-pointer"
                    onClick={() => { setSelectedRun(run); navigate(`/testrun/${run.run_id}`); }}
                  >
                    <td className="py-2.5 px-3"><span className="font-mono text-xs text-text-primary">{run.run_id.slice(0, 16)}</span></td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <Bot className="w-3.5 h-3.5 text-text-secondary" />
                        <div className="flex flex-col">
                          <span className="text-xs text-text-primary truncate max-w-[180px]">{run.agent_name || run.agent_url}</span>
                          {run.agent_name && <span className="text-[10px] text-text-secondary truncate max-w-[180px]">{run.agent_url}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${getStatusClass(run.status)}`}>
                        {getStatusIcon(run.status)} {run.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="text-xs font-semibold text-text-primary">
                        {Math.round(run.overall_score * 100)}%
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-text-secondary">{run.findings?.length || 0}</td>
                    <td className="py-2.5 px-3 text-xs text-text-secondary">{(run.duration_ms / 1000).toFixed(1)}s</td>
                    <td className="py-2.5 px-3 text-xs text-text-secondary">{new Date(run.started_at).toLocaleTimeString()}</td>
                    <td className="py-2.5 px-3">
                      <button className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-dark-surface transition-colors"
                        onClick={(e) => { e.stopPropagation(); setSelectedRun(run); navigate(`/testrun/${run.run_id}`); }}>
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between p-4 border-t border-subtle">
          <span className="text-sm text-text-secondary">Showing {filteredRuns.length} of {runs.length} runs</span>
        </div>
      </div>
    </div>
  );
};

export default TestRuns;
