import { useState, useEffect } from 'react';
import {
  CheckCircle,
  XCircle,
  TrendingUp,
  Bot
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar
} from 'recharts';
import { listRuns, getStats, type TestReport, type Stats } from '@/api/client';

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

const Evaluations = () => {
  const [runs, setRuns] = useState<TestReport[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setMounted(true);
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [runsData, statsData] = await Promise.all([
        listRuns().catch(() => []),
        getStats().catch(() => null),
      ]);
      setRuns(runsData || []);
      if (statsData) setStats(statsData);
    } finally { setLoading(false); }
  }

  const dimAverages = stats?.dimension_averages ?? {};
  const totalRuns = runs.length;
  const completedRuns = runs.filter(r => r.status === 'completed');
  const failedRuns = runs.filter(r => r.status !== 'completed');
  const avgScore = stats?.avg_score ?? 0;
  const passRate = totalRuns > 0 ? Math.round((completedRuns.length / totalRuns) * 100) : 0;

  // Radar chart data
  const radarData = Object.entries(dimAverages).map(([dim, score]) => ({
    metric: DIMENSION_LABELS[dim] || dim,
    score: Math.round(score * 100),
    fullMark: 100,
  }));

  // Bar chart: dimension breakdown
  const barData = Object.entries(dimAverages).map(([dim, score]) => ({
    name: DIMENSION_LABELS[dim] || dim,
    score: Math.round(score * 100),
    target: 70,
  }));

  // Line chart: score trend over runs
  const trendData = runs.map((r, i) => ({
    run: `Run ${i + 1}`,
    score: Math.round(r.overall_score * 100),
  }));

  // Runs as evaluation table rows
  const evalRuns = runs.map(r => ({
    id: r.run_id.slice(0, 12),
    agent: r.agent_name || r.agent_url,
    status: r.status === 'completed' ? 'passed' as const : 'failed' as const,
    score: Math.round(r.overall_score * 100),
    findings: r.findings?.length || 0,
    convs: r.conversations?.length || 0,
    date: r.started_at ? new Date(r.started_at).toLocaleDateString() : '--',
  }));

  const tooltipStyle = {
    backgroundColor: 'rgba(255, 252, 248, 0.98)',
    border: '1px solid rgba(92, 78, 62, 0.12)',
    borderRadius: '12px',
    boxShadow: '0 18px 40px rgba(66, 51, 35, 0.08)',
  };

  return (
    <div className="p-4 lg:p-5 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-[1.55rem] lg:text-[1.8rem] font-semibold tracking-[-0.035em] text-text-primary">Evaluations</h1>
          <p className="text-[13px] text-text-secondary mt-0.5">Performance metrics across all test runs</p>
        </div>
        <button onClick={loadData} className="text-[11px] text-text-secondary hover:text-text-primary">
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Overall Score</p>
          <div className="flex items-center gap-2">
            <p className="font-heading text-[1.35rem] font-semibold text-text-primary">
              {avgScore > 0 ? `${Math.round(avgScore * 100)}%` : '--'}
            </p>
            {avgScore >= 0.7 && <TrendingUp className="w-4 h-4 text-success" />}
          </div>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Pass Rate</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{passRate}%</p>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Failed Runs</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{failedRuns.length}</p>
        </div>
        <div className="card-surface p-4">
          <p className="font-mono text-[10px] text-text-secondary uppercase tracking-[0.18em] mb-1">Total Runs</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">{totalRuns}</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Radar */}
        <div className="card-surface p-4">
          <h3 className="font-heading text-base font-semibold text-text-primary mb-3">Quality Dimensions</h3>
          {mounted && radarData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <RadarChart data={radarData}>
                <PolarGrid stroke={chartGrid} />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: chartText }} />
                <Radar name="Score" dataKey="score" stroke={chartAccent} fill={chartAccent} fillOpacity={0.12} />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-xs text-text-secondary">No data yet</div>
          )}
        </div>

        {/* Score Trend */}
        <div className="card-surface p-4">
          <h3 className="font-heading text-base font-semibold text-text-primary mb-3">Score Trend</h3>
          {mounted && trendData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                <XAxis dataKey="run" stroke={chartText} fontSize={11} tickLine={false} />
                <YAxis stroke={chartText} fontSize={11} tickLine={false} domain={[0, 100]} />
                <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} />
                <Line type="monotone" dataKey="score" stroke={chartAccent} strokeWidth={1.8} dot={{ r: 3 }} name="Score %" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-xs text-text-secondary">No data yet</div>
          )}
        </div>

        {/* Dimension Breakdown */}
        <div className="card-surface p-4">
          <h3 className="font-heading text-base font-semibold text-text-primary mb-3">Dimension Breakdown</h3>
          {mounted && barData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={barData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
                <XAxis type="number" stroke={chartText} fontSize={11} tickLine={false} domain={[0, 100]} />
                <YAxis dataKey="name" type="category" stroke={chartText} fontSize={11} tickLine={false} width={75} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: chartAccent }}
                  itemStyle={{ color: chartAccent }}
                  formatter={(value: number, name: string) => [
                    <span style={{ color: chartAccent, fontWeight: 600 }}>{value}</span>,
                    <span style={{ color: chartAccent, fontWeight: 600 }}>{String(name).toLowerCase()}</span>,
                  ]}
                />
                <Bar dataKey="score" fill={chartAccent} radius={[0, 4, 4, 0]} name="Score %" />
                <Bar dataKey="target" fill="rgba(24, 21, 18, 0.12)" radius={[0, 4, 4, 0]} name="Target" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[250px] flex items-center justify-center text-xs text-text-secondary">No data yet</div>
          )}
        </div>
      </div>

      {/* Evaluation Runs Table */}
      <div className="card-surface overflow-hidden">
        <div className="px-4 py-3 border-b border-subtle">
          <h3 className="font-heading text-base font-semibold text-text-primary">Evaluation Runs</h3>
        </div>
        {evalRuns.length === 0 ? (
          <div className="p-8 text-center text-text-secondary text-sm">No evaluation runs yet</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-subtle bg-dark-surface/50">
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">ID</th>
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Agent</th>
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Status</th>
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Score</th>
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Findings</th>
                <th className="text-left py-2.5 px-4 font-mono text-[10px] text-text-secondary uppercase tracking-wider">Date</th>
              </tr>
            </thead>
            <tbody>
              {evalRuns.map((run) => (
                <tr key={run.id} className="border-b border-subtle/50 hover:bg-dark-surface/30 transition-colors">
                  <td className="py-2.5 px-4 font-mono text-xs text-indigo-brand">{run.id}</td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <Bot className="w-3.5 h-3.5 text-text-secondary" />
                      <span className="text-xs text-text-primary truncate max-w-[200px]">{run.agent}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                      run.status === 'passed' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                    }`}>
                      {run.status === 'passed' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                      {run.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <span className={`text-xs font-semibold ${run.score >= 70 ? 'text-success' : run.score >= 40 ? 'text-warning' : 'text-error'}`}>
                      {run.score}%
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-text-secondary">{run.findings}</td>
                  <td className="py-2.5 px-4 text-xs text-text-secondary">{run.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default Evaluations;
