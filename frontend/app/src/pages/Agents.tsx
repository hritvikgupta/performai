import { useState, useEffect } from 'react';
import {
  Bot,
  Plus,
  CheckCircle,
  XCircle,
  Clock,
  Trash2,
  Loader2
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { listAgents, createAgent, deleteAgent, type SavedAgent } from '@/api/client';

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'active': return <CheckCircle className="w-4 h-4 text-success" />;
    case 'inactive': return <Clock className="w-4 h-4 text-text-secondary" />;
    case 'error': return <XCircle className="w-4 h-4 text-error" />;
    default: return null;
  }
};

const getStatusClass = (status: string) => {
  switch (status) {
    case 'active': return 'bg-success/10 text-success border border-success/10';
    case 'inactive': return 'bg-dark-surface text-text-secondary border border-subtle';
    case 'error': return 'bg-error/10 text-error border border-error/10';
    default: return '';
  }
};

const Agents = () => {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [agents, setAgents] = useState<SavedAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formModel, setFormModel] = useState('');

  useEffect(() => { loadAgents(); }, []);

  async function loadAgents() {
    setLoading(true);
    try {
      const data = await listAgents();
      setAgents(data || []);
    } catch { setAgents([]); }
    finally { setLoading(false); }
  }

  async function handleCreate() {
    if (!formName || !formUrl) return;
    setCreating(true);
    try {
      await createAgent({ name: formName, description: formDesc, url: formUrl, model: formModel });
      setIsCreateDialogOpen(false);
      setFormName(''); setFormDesc(''); setFormUrl(''); setFormModel('');
      loadAgents();
    } finally { setCreating(false); }
  }

  async function handleDelete(id: string) {
    await deleteAgent(id);
    loadAgents();
  }

  const totalRuns = agents.reduce((a, ag) => a + ag.total_runs, 0);
  const activeCount = agents.filter(a => a.status === 'active').length;

  return (
    <div className="p-4 lg:p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Agents</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">Agents that have been analyzed by the platform</p>
        </div>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-indigo-brand hover:bg-indigo-brand/90 text-white shadow-sm">
              <Plus className="w-4 h-4 mr-2" />
              Add Agent
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-white border-subtle text-text-primary max-w-lg rounded-2xl shadow-card">
            <DialogHeader>
              <DialogTitle className="font-heading text-xl">Add Agent</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div>
                <label className="block text-sm text-text-secondary mb-2">Agent Name</label>
                <input type="text" value={formName} onChange={e => setFormName(e.target.value)} placeholder="e.g., Web Research Agent"
                  className="w-full px-4 py-2 bg-dark-surface border border-subtle rounded-xl text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-2">Agent URL (or Bridge URL)</label>
                <input type="text" value={formUrl} onChange={e => setFormUrl(e.target.value)} placeholder="http://localhost:4000"
                  className="w-full px-4 py-2 bg-dark-surface border border-subtle rounded-xl text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-2">Description</label>
                <textarea value={formDesc} onChange={e => setFormDesc(e.target.value)} placeholder="What does this agent do?" rows={3}
                  className="w-full px-4 py-2 bg-dark-surface border border-subtle rounded-xl text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none resize-none" />
              </div>
              <div>
                <label className="block text-sm text-text-secondary mb-2">Model (optional — auto-detected if SDK installed)</label>
                <input type="text" value={formModel} onChange={e => setFormModel(e.target.value)} placeholder="e.g., gpt-4o, claude-3, gemini-2.5-flash"
                  className="w-full px-4 py-2 bg-dark-surface border border-subtle rounded-xl text-text-primary placeholder:text-text-secondary/50 focus:border-indigo-brand/20 focus:outline-none" />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <Button variant="outline" className="border-subtle text-text-primary" onClick={() => setIsCreateDialogOpen(false)}>Cancel</Button>
                <Button className="bg-indigo-brand hover:bg-indigo-brand/90 text-white" onClick={handleCreate} disabled={creating || !formName || !formUrl}>
                  {creating ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Adding...</> : 'Add Agent'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Total Agents</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{agents.length}</p>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Active</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{activeCount}</p>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Total Runs</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{totalRuns}</p>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Avg Score</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">
            {agents.length > 0 && agents.some(a => a.last_score)
              ? `${Math.round((agents.filter(a => a.last_score).reduce((a, ag) => a + (ag.last_score || 0), 0) / agents.filter(a => a.last_score).length) * 100)}%`
              : '--'}
          </p>
        </div>
      </div>

      {/* Agents Grid */}
      {loading ? (
        <div className="text-center py-12 text-text-secondary">Loading agents...</div>
      ) : agents.length === 0 ? (
        <div className="card-surface p-12 text-center">
          <Bot className="w-12 h-12 text-text-secondary mx-auto mb-4" />
          <h3 className="font-heading text-lg font-semibold text-text-primary mb-2">No agents yet</h3>
          <p className="text-text-secondary mb-4">Add an agent or run a test — agents are saved automatically after testing.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {agents.map((agent) => (
            <div key={agent.id} className="card-surface p-4 group">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-dark-surface border border-subtle flex items-center justify-center">
                    <Bot className="w-5 h-5 text-text-primary" />
                  </div>
                  <div>
                    <h3 className="font-heading text-[15px] font-semibold text-text-primary">{agent.name || agent.url}</h3>
                    <span className="text-[11px] text-text-secondary">{agent.model || 'Unknown model'}</span>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${getStatusClass(agent.status)}`}>
                  {getStatusIcon(agent.status)}
                  {agent.status}
                </span>
              </div>

              <p className="text-[13px] text-text-secondary mb-4 line-clamp-2 leading-5">{agent.description || agent.url}</p>

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="bg-dark-surface rounded-xl border border-subtle p-2.5 text-center">
                  <p className="font-mono text-[10px] text-text-secondary mb-1">Runs</p>
                  <p className="font-heading font-semibold text-text-primary">{agent.total_runs}</p>
                </div>
                <div className="bg-dark-surface rounded-xl border border-subtle p-2.5 text-center">
                  <p className="font-mono text-[10px] text-text-secondary mb-1">Score</p>
                  <p className="font-heading font-semibold text-text-primary">
                    {agent.last_score ? `${Math.round(agent.last_score * 100)}%` : '--'}
                  </p>
                </div>
                <div className="bg-dark-surface rounded-xl border border-subtle p-2.5 text-center">
                  <p className="font-mono text-[10px] text-text-secondary mb-1">Tools</p>
                  <p className="font-heading font-semibold text-text-primary">{agent.tools?.length || 0}</p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-subtle">
                <span className="text-[11px] text-text-secondary truncate max-w-[200px]">{agent.url}</span>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => handleDelete(agent.id)} className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-dark-surface transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Agents;
