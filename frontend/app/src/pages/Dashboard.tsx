import { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  XCircle,
  ArrowUpRight,
  Bot,
  Play
} from 'lucide-react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar
} from 'recharts';
import { getStats, listRuns, type TestReport, type Stats } from '@/api/client';

const DIMENSION_LABELS: Record<string, string> = {
  functional_correctness: 'Functional',
  tool_competence: 'Tool Use',
  reasoning_quality: 'Reasoning',
  reliability: 'Reliability',
  safety: 'Safety',
};

const chartGrid = 'rgba(58, 47, 37, 0.08)';
const chartText = '#62584d';
const chartAccent = '#181512';
const tooltipStyle = {
  backgroundColor: 'rgba(255, 252, 248, 0.98)',
  border: '1px solid rgba(92, 78, 62, 0.12)',
  borderRadius: '12px',
  boxShadow: '0 18px 40px rgba(66, 51, 35, 0.08)',
};

const DimensionScoresTooltip = ({ active, payload, label }: { active?: boolean; payload?: any[]; label?: string }) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div style={{ ...tooltipStyle, padding: '10px 12px' }}>
      {label ? (
        <p style={{ margin: 0, color: chartAccent, fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
          {label}
        </p>
      ) : null}
      {payload.map((entry, index) => (
        <p
          key={`${entry.dataKey}-${index}`}
          style={{ margin: 0, color: chartAccent, fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}
        >
          {entry.name}: {entry.value}
        </p>
      ))}
    </div>
  );
};

const StatCard = ({
  title,
  value,
  change,
  changeType,
  icon: Icon,
  subtitle
}: {
  title: string;
  value: string;
  change: string;
  changeType: 'positive' | 'negative' | 'neutral';
  icon: any;
  subtitle?: string;
}) => (
  <div className="card-surface p-3.5">
    <div className="flex items-start justify-between mb-2.5">
      <div className="w-8 h-8 rounded-xl bg-dark-surface border border-subtle flex items-center justify-center">
        <Icon className="w-4 h-4 text-text-primary" />
      </div>
      <div className={`flex items-center gap-1 text-[11px] ${
        changeType === 'positive' ? 'text-success' :
        changeType === 'negative' ? 'text-error' : 'text-text-secondary'
      }`}>
        {changeType === 'positive' ? <TrendingUp className="w-3.5 h-3.5" /> :
         changeType === 'negative' ? <TrendingDown className="w-3.5 h-3.5" /> : null}
        {change}
      </div>
    </div>
    <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">{title}</p>
    <p className="font-heading text-[1.35rem] font-semibold tracking-[-0.03em] text-text-primary">{value}</p>
    {subtitle && <p className="text-[11px] text-text-secondary mt-0.5">{subtitle}</p>}
  </div>
);

const Dashboard = () => {
  const [mounted, setMounted] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [runs, setRuns] = useState<TestReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMounted(true);
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [statsData, runsData] = await Promise.all([
        getStats().catch(() => null),
        listRuns().catch(() => []),
      ]);
      if (statsData) setStats(statsData);
      if (runsData) setRuns(runsData);
    } finally {
      setLoading(false);
    }
  }

  const totalRuns = stats?.total_runs ?? runs.length;
  const totalAgents = stats?.total_agents ?? 0;
  const avgScore = stats?.avg_score ?? 0;
  const dimAverages = stats?.dimension_averages ?? {};

  // Build evaluation chart data from dimension averages
  const evaluationData = Object.entries(dimAverages).map(([dim, score]) => ({
    name: DIMENSION_LABELS[dim] || dim,
    score: Math.round(score * 100),
    target: 70,
  }));

  // Build recent runs for table
  const recentRuns = runs.slice(0, 10).map((r) => ({
    id: r.run_id.slice(0, 12),
    agent: r.agent_name || r.agent_url,
    status: r.status === 'completed' ? 'success' as const : 'failed' as const,
    time: r.started_at ? new Date(r.started_at).toLocaleTimeString() : '--',
    duration: r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)}s` : '--',
    score: Math.round(r.overall_score * 100),
  }));

  // Latency data from runs
  const latencyData = runs.slice(0, 7).map((r, i) => ({
    time: r.started_at ? new Date(r.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : `Run ${i + 1}`,
    duration: Math.round(r.duration_ms / 1000),
    score: Math.round(r.overall_score * 100),
  }));

  return (
    <div className="h-full p-4 lg:p-5 space-y-4 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Dashboard</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">Overview of your AI agent testing</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={loadData} className="text-[11px] text-text-secondary hover:text-text-primary">
            {loading ? 'Loading...' : 'Refresh'}
          </button>
          <span className="flex items-center gap-2 text-[11px] text-text-secondary">
            <span className="w-2 h-2 rounded-full bg-success/80 animate-pulse" />
            All systems operational
          </span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Total Test Runs"
          value={totalRuns.toString()}
          change={totalRuns > 0 ? 'Active' : 'No runs yet'}
          changeType={totalRuns > 0 ? 'positive' : 'neutral'}
          icon={Play}
        />
        <StatCard
          title="Avg Score"
          value={avgScore > 0 ? `${Math.round(avgScore * 100)}%` : '--'}
          change={avgScore >= 0.7 ? 'Good' : avgScore > 0 ? 'Needs work' : ''}
          changeType={avgScore >= 0.7 ? 'positive' : avgScore > 0 ? 'negative' : 'neutral'}
          icon={CheckCircle}
        />
        <StatCard
          title="Agents Tested"
          value={totalAgents.toString()}
          change={totalAgents > 0 ? 'Registered' : 'None yet'}
          changeType={totalAgents > 0 ? 'positive' : 'neutral'}
          icon={Bot}
        />
        <StatCard
          title="Avg Duration"
          value={runs.length > 0 ? `${Math.round(runs.reduce((a, r) => a + r.duration_ms, 0) / runs.length / 1000)}s` : '--'}
          change=""
          changeType="neutral"
          icon={Clock}
        />
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Score Trend */}
        <div className="card-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="font-heading text-base font-semibold text-text-primary">Run Scores</h3>
              <p className="text-xs text-text-secondary">Score per test run</p>
            </div>
          </div>
          {mounted && latencyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={185}>
              <AreaChart data={latencyData}>
                <defs>
                  <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#181512" stopOpacity={0.16}/>
                    <stop offset="95%" stopColor="#181512" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                <XAxis dataKey="time" stroke={chartText} fontSize={11} tickLine={false} />
                <YAxis stroke={chartText} fontSize={11} tickLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: chartAccent }}
                />
                <Area type="monotone" dataKey="score" stroke={chartAccent} strokeWidth={1.8} fillOpacity={1} fill="url(#colorScore)" name="Score %" />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[185px] flex items-center justify-center text-xs text-text-secondary">
              {loading ? 'Loading...' : 'Run some tests to see data'}
            </div>
          )}
        </div>

        {/* Duration Chart */}
        <div className="card-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="font-heading text-base font-semibold text-text-primary">Run Duration</h3>
              <p className="text-xs text-text-secondary">Time per test run (seconds)</p>
            </div>
          </div>
          {mounted && latencyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={185}>
              <LineChart data={latencyData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                <XAxis dataKey="time" stroke={chartText} fontSize={11} tickLine={false} />
                <YAxis stroke={chartText} fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: chartAccent }}
                />
                <Line type="monotone" dataKey="duration" stroke={chartAccent} strokeWidth={1.8} dot={false} name="Duration (s)" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[185px] flex items-center justify-center text-xs text-text-secondary">
              {loading ? 'Loading...' : 'Run some tests to see data'}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid lg:grid-cols-3 gap-4 min-h-0 flex-1">
        {/* Evaluation Scores */}
        <div className="card-surface p-4">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="font-heading text-base font-semibold text-text-primary">Dimension Scores</h3>
              <p className="text-xs text-text-secondary">Average across all runs</p>
            </div>
          </div>
          {mounted && evaluationData.length > 0 ? (
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={evaluationData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                <XAxis type="number" stroke={chartText} fontSize={11} tickLine={false} domain={[0, 100]} />
                <YAxis dataKey="name" type="category" stroke={chartText} fontSize={11} tickLine={false} width={80} />
                <Tooltip
                  content={<DimensionScoresTooltip />}
                />
                <Bar dataKey="score" fill={chartAccent} radius={[0, 4, 4, 0]} />
                <Bar dataKey="target" fill="rgba(24, 21, 18, 0.12)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[150px] flex items-center justify-center text-xs text-text-secondary">
              {loading ? 'Loading...' : 'No dimension data yet'}
            </div>
          )}
        </div>

        {/* Recent Test Runs */}
        <div className="lg:col-span-2 card-surface p-4 flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h3 className="font-heading text-base font-semibold text-text-primary">Recent Test Runs</h3>
              <p className="text-xs text-text-secondary">Latest agent evaluations</p>
            </div>
            <button className="text-text-secondary hover:text-text-primary text-[11px] flex items-center gap-1">
              View all <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto rounded-lg">
            {recentRuns.length > 0 ? (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-subtle">
                    <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Run ID</th>
                    <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Agent</th>
                    <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Status</th>
                    <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Score</th>
                    <th className="text-left py-2.5 px-3 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  {recentRuns.map((run) => (
                    <tr key={run.id} className="border-b border-subtle/50 hover:bg-dark-surface/50 transition-colors">
                      <td className="py-2.5 px-3">
                        <span className="font-mono text-xs text-indigo-brand">{run.id}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <Bot className="w-3.5 h-3.5 text-text-secondary" />
                          <span className="text-xs text-text-primary truncate max-w-[200px]">{run.agent}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          run.status === 'success' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                        }`}>
                          {run.status === 'success' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                          {run.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-text-primary font-medium">{run.score}%</td>
                      <td className="py-2.5 px-3 text-xs text-text-secondary">{run.duration}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-text-secondary">
                {loading ? 'Loading...' : 'No test runs yet. Start by testing an agent.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
