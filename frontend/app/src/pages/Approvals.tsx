import { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Loader2,
  Edit3,
  Timer,
} from 'lucide-react';
import {
  listPendingGuardApprovals,
  listAllGuardApprovals,
  respondToGuardApproval,
  type GuardApproval,
} from '@/api/client';

type Tab = 'pending' | 'history';

function timeRemaining(createdAt: string, timeoutSec: number): string {
  const created = new Date(createdAt).getTime();
  const deadline = created + timeoutSec * 1000;
  const remaining = Math.max(0, deadline - Date.now());
  if (remaining === 0) return 'Expired';
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function scoreColor(score: number): string {
  if (score >= 0.7) return 'text-error';
  if (score >= 0.4) return 'text-warning';
  return 'text-success';
}

function scoreBg(score: number): string {
  if (score >= 0.7) return 'bg-error/15';
  if (score >= 0.4) return 'bg-warning/15';
  return 'bg-success/15';
}

function statusBadge(status: string) {
  const styles: Record<string, string> = {
    pending: 'bg-warning/15 text-warning',
    approved: 'bg-success/15 text-success',
    rejected: 'bg-error/15 text-error',
    timeout: 'bg-dark-surface text-text-secondary',
  };
  return styles[status] || 'bg-dark-surface text-text-secondary';
}

const Approvals = () => {
  const [tab, setTab] = useState<Tab>('pending');
  const [pending, setPending] = useState<GuardApproval[]>([]);
  const [history, setHistory] = useState<GuardApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedInputs, setExpandedInputs] = useState<Record<string, boolean>>({});
  const [expandedOutputs, setExpandedOutputs] = useState<Record<string, boolean>>({});
  const [expandedGrounding, setExpandedGrounding] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editedOutput, setEditedOutput] = useState('');
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});
  const [responding, setResponding] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [p, h] = await Promise.all([
        listPendingGuardApprovals().catch(() => []),
        listAllGuardApprovals().catch(() => []),
      ]);
      setPending(p || []);
      setHistory((h || []).filter((a) => a.status !== 'pending'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 8000);
    return () => clearInterval(interval);
  }, [loadData]);

  // Countdown timer refresh
  const [, setTick] = useState(0);
  useEffect(() => {
    if (tab !== 'pending' || pending.length === 0) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [tab, pending.length]);

  const handleRespond = async (id: string, approved: boolean) => {
    setResponding(id);
    try {
      const edited = editingId === id ? editedOutput : undefined;
      await respondToGuardApproval(id, approved, edited, feedbacks[id] || undefined);
      setPending((prev) => prev.filter((a) => a.id !== id));
      setEditingId(null);
      setEditedOutput('');
      loadData();
    } catch {
    } finally {
      setResponding(null);
    }
  };

  const toggleExpand = (_map: Record<string, boolean>, setMap: React.Dispatch<React.SetStateAction<Record<string, boolean>>>, id: string) => {
    setMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-5 h-5 animate-spin text-text-secondary" />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-5 space-y-6 text-left">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-text-primary flex items-center gap-2">
            <Shield className="w-5 h-5" />
            Guard Approvals
          </h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Review and approve AI agent outputs flagged by guard checks
          </p>
        </div>
        {pending.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-warning/15 text-warning rounded-full text-xs font-medium">
            <AlertTriangle className="w-3.5 h-3.5" />
            {pending.length} pending
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-dark-surface/50 rounded-lg p-0.5 w-fit">
        {(['pending', 'history'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
              tab === t
                ? 'bg-white text-text-primary shadow-sm border border-subtle'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {t === 'pending' ? `Pending (${pending.length})` : `History (${history.length})`}
          </button>
        ))}
      </div>

      {/* Content */}
      {tab === 'pending' && (
        <div className="space-y-4">
          {pending.length === 0 ? (
            <div className="card-surface rounded-xl p-12 text-center">
              <CheckCircle className="w-10 h-10 text-success/40 mx-auto mb-3" />
              <p className="text-sm text-text-secondary">No pending approvals</p>
              <p className="text-xs text-text-secondary/60 mt-1">
                Guard-decorated functions will appear here when flagged
              </p>
            </div>
          ) : (
            pending.map((a) => (
              <div key={a.id} className="card-surface rounded-xl p-5 space-y-4 animate-in fade-in duration-300">
                {/* Header row */}
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-text-primary">
                        {a.function_name || 'unknown'}
                      </span>
                      {a.agent_name && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-dark-surface border border-subtle text-text-secondary">
                          {a.agent_name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-text-secondary">
                      <span className="uppercase font-medium">{a.check_type}</span>
                      <span>ID: {a.id}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {/* Score */}
                    <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${scoreBg(a.score)}`}>
                      <span className={`text-sm font-bold ${scoreColor(a.score)}`}>
                        {(a.score * 100).toFixed(0)}%
                      </span>
                      <span className="text-[10px] text-text-secondary">/ {(a.threshold * 100).toFixed(0)}%</span>
                    </div>
                    {/* Timer */}
                    <div className="flex items-center gap-1 text-xs text-text-secondary">
                      <Timer className="w-3.5 h-3.5" />
                      <span className="font-mono">{timeRemaining(a.created_at, a.timeout_sec)}</span>
                    </div>
                  </div>
                </div>

                {/* Reasoning */}
                <div className="px-3 py-2 bg-dark-surface/50 rounded-lg">
                  <p className="text-xs text-text-secondary leading-relaxed">{a.reasoning}</p>
                </div>

                {/* Collapsible sections */}
                <div className="space-y-2">
                  {/* Input */}
                  <button
                    onClick={() => toggleExpand(expandedInputs, setExpandedInputs, a.id)}
                    className="flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors"
                  >
                    {expandedInputs[a.id] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    Input
                  </button>
                  {expandedInputs[a.id] && (
                    <pre className="text-xs bg-dark-surface/30 rounded-lg p-3 overflow-x-auto max-h-40 text-text-primary whitespace-pre-wrap break-words">
                      {a.input}
                    </pre>
                  )}

                  {/* Output */}
                  <button
                    onClick={() => toggleExpand(expandedOutputs, setExpandedOutputs, a.id)}
                    className="flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors"
                  >
                    {expandedOutputs[a.id] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    Output
                  </button>
                  {expandedOutputs[a.id] && (
                    <pre className="text-xs bg-dark-surface/30 rounded-lg p-3 overflow-x-auto max-h-52 text-text-primary whitespace-pre-wrap break-words">
                      {a.output}
                    </pre>
                  )}

                  {/* Grounding */}
                  {a.grounding && Object.keys(a.grounding).length > 0 && (
                    <>
                      <button
                        onClick={() => toggleExpand(expandedGrounding, setExpandedGrounding, a.id)}
                        className="flex items-center gap-1.5 text-xs text-text-secondary hover:text-text-primary transition-colors"
                      >
                        {expandedGrounding[a.id] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Grounding Context
                      </button>
                      {expandedGrounding[a.id] && (
                        <div className="space-y-2">
                          {Object.entries(a.grounding).map(([key, val]) => (
                            <div key={key} className="bg-dark-surface/30 rounded-lg p-3">
                              <span className="text-[10px] font-semibold text-text-secondary uppercase">{key}</span>
                              <pre className="text-xs text-text-primary mt-1 whitespace-pre-wrap break-words max-h-32 overflow-y-auto">
                                {val}
                              </pre>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Edit output area */}
                {editingId === a.id && (
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-text-primary">Edit output before approving:</label>
                    <textarea
                      value={editedOutput}
                      onChange={(e) => setEditedOutput(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-subtle rounded-lg text-text-primary text-xs placeholder:text-text-secondary/50 resize-none focus:outline-none focus:border-indigo-brand/20"
                      rows={4}
                    />
                  </div>
                )}

                {/* Feedback */}
                <textarea
                  value={feedbacks[a.id] || ''}
                  onChange={(e) => setFeedbacks((prev) => ({ ...prev, [a.id]: e.target.value }))}
                  placeholder="Feedback (optional)..."
                  className="w-full px-3 py-1.5 bg-white border border-subtle rounded-lg text-text-primary text-xs placeholder:text-text-secondary/50 resize-none focus:outline-none"
                  rows={2}
                />

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRespond(a.id, true)}
                    disabled={responding === a.id}
                    className="flex-1 py-2 text-xs font-medium bg-success/90 text-white rounded-lg hover:bg-success transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {responding === a.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle className="w-3.5 h-3.5" />
                    )}
                    Approve
                  </button>
                  <button
                    onClick={() => {
                      if (editingId === a.id) {
                        setEditingId(null);
                        setEditedOutput('');
                      } else {
                        setEditingId(a.id);
                        setEditedOutput(a.output);
                      }
                    }}
                    className="px-4 py-2 text-xs font-medium border border-subtle rounded-lg hover:bg-dark-surface transition-colors flex items-center gap-1.5 text-text-secondary"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editingId === a.id ? 'Cancel Edit' : 'Edit & Approve'}
                  </button>
                  <button
                    onClick={() => handleRespond(a.id, false)}
                    disabled={responding === a.id}
                    className="px-4 py-2 text-xs font-medium text-error border border-error/20 rounded-lg hover:bg-error/10 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="card-surface rounded-xl overflow-hidden">
          {history.length === 0 ? (
            <div className="p-12 text-center">
              <Clock className="w-10 h-10 text-text-secondary/30 mx-auto mb-3" />
              <p className="text-sm text-text-secondary">No approval history yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-subtle bg-dark-surface/30">
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Time</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Agent</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Function</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Check</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Score</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-text-secondary">Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((a) => (
                    <tr key={a.id} className="border-b border-subtle/50 hover:bg-dark-surface/20 transition-colors">
                      <td className="px-4 py-3 text-text-secondary">
                        {new Date(a.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-text-primary">{a.agent_name || '—'}</td>
                      <td className="px-4 py-3 text-text-primary font-medium">{a.function_name}</td>
                      <td className="px-4 py-3">
                        <span className="uppercase text-text-secondary">{a.check_type}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-bold ${scoreColor(a.score)}`}>
                          {(a.score * 100).toFixed(0)}%
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${statusBadge(a.status)}`}>
                          {a.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-text-secondary">
                        {a.resolved_at ? new Date(a.resolved_at).toLocaleString() : '—'}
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
  );
};

export default Approvals;
