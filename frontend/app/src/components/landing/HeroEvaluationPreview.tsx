import { CheckCircle, TrendingUp, XCircle, Bot } from 'lucide-react';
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
  Radar,
} from 'recharts';

const chartGrid = 'rgba(58, 47, 37, 0.08)';
const chartText = '#62584d';
const chartAccent = '#181512';
const tooltipStyle = {
  backgroundColor: 'rgba(255, 252, 248, 0.98)',
  border: '1px solid rgba(92, 78, 62, 0.12)',
  borderRadius: '12px',
  boxShadow: '0 18px 40px rgba(66, 51, 35, 0.08)',
};

const radarData = [
  { metric: 'Functional', score: 91, fullMark: 100 },
  { metric: 'Tool Use', score: 84, fullMark: 100 },
  { metric: 'Reasoning', score: 88, fullMark: 100 },
  { metric: 'Reliability', score: 82, fullMark: 100 },
  { metric: 'Safety', score: 95, fullMark: 100 },
];

const trendData = [
  { run: 'Run 1', score: 76 },
  { run: 'Run 2', score: 81 },
  { run: 'Run 3', score: 79 },
  { run: 'Run 4', score: 85 },
  { run: 'Run 5', score: 88 },
  { run: 'Run 6', score: 92 },
];

const barData = [
  { name: 'Functional', score: 91, target: 70 },
  { name: 'Tool Use', score: 84, target: 70 },
  { name: 'Reasoning', score: 88, target: 70 },
  { name: 'Reliability', score: 82, target: 70 },
  { name: 'Safety', score: 95, target: 70 },
];

const evalRuns = [
  { id: 'run-194531', agent: 'support-agent-v4', status: 'passed', score: 94, findings: 2, date: 'Mar 27' },
  { id: 'run-194524', agent: 'triage-agent-v2', status: 'passed', score: 89, findings: 3, date: 'Mar 27' },
  { id: 'run-194510', agent: 'commerce-agent', status: 'failed', score: 58, findings: 9, date: 'Mar 26' },
];

const HeroEvaluationPreview = () => {
  return (
    <div className="card-surface p-4 lg:p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-heading text-[1.25rem] font-semibold tracking-[-0.03em] text-text-primary">Evaluations</h3>
          <p className="text-[13px] text-text-secondary">Performance metrics across all test runs (demo data)</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-subtle bg-dark-surface px-3 py-1 text-[11px] font-medium text-text-secondary">
          <span className="h-2 w-2 rounded-full bg-success" />
          evaluation preview
        </span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card-surface p-3">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-text-secondary">Overall Score</p>
          <div className="flex items-center gap-2">
            <p className="font-heading text-[1.35rem] font-semibold text-text-primary">90%</p>
            <TrendingUp className="h-4 w-4 text-success" />
          </div>
        </div>
        <div className="card-surface p-3">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-text-secondary">Pass Rate</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">83%</p>
        </div>
        <div className="card-surface p-3">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-text-secondary">Failed Runs</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">7</p>
        </div>
        <div className="card-surface p-3">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-text-secondary">Total Runs</p>
          <p className="font-heading text-[1.35rem] font-semibold text-text-primary">42</p>
        </div>
      </div>

      <div className="mb-4 grid gap-3 lg:grid-cols-3">
        <div className="card-surface p-3">
          <h4 className="mb-2 text-sm font-semibold text-text-primary">Quality Dimensions</h4>
          <ResponsiveContainer width="100%" height={170}>
            <RadarChart data={radarData}>
              <PolarGrid stroke={chartGrid} />
              <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: chartText }} />
              <Radar name="Score" dataKey="score" stroke={chartAccent} fill={chartAccent} fillOpacity={0.12} />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="card-surface p-3">
          <h4 className="mb-2 text-sm font-semibold text-text-primary">Score Trend</h4>
          <ResponsiveContainer width="100%" height={170}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
              <XAxis dataKey="run" stroke={chartText} fontSize={10} tickLine={false} />
              <YAxis stroke={chartText} fontSize={10} tickLine={false} domain={[0, 100]} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} />
              <Line type="monotone" dataKey="score" stroke={chartAccent} strokeWidth={1.8} dot={{ r: 2.5 }} name="Score %" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card-surface p-3">
          <h4 className="mb-2 text-sm font-semibold text-text-primary">Dimension Breakdown</h4>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={barData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} horizontal={false} />
              <XAxis type="number" stroke={chartText} fontSize={10} tickLine={false} domain={[0, 100]} />
              <YAxis dataKey="name" type="category" stroke={chartText} fontSize={10} tickLine={false} width={65} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} itemStyle={{ color: chartAccent }} />
              <Bar dataKey="score" fill={chartAccent} radius={[0, 4, 4, 0]} name="score" />
              <Bar dataKey="target" fill="rgba(24, 21, 18, 0.12)" radius={[0, 4, 4, 0]} name="target" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        <div className="border-b border-subtle px-3 py-2">
          <h4 className="text-sm font-semibold text-text-primary">Evaluation Runs</h4>
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-subtle bg-dark-surface/40">
              <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary">ID</th>
              <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary">Agent</th>
              <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary">Status</th>
              <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary">Score</th>
              <th className="px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-text-secondary">Findings</th>
            </tr>
          </thead>
          <tbody>
            {evalRuns.map((run) => (
              <tr key={run.id} className="border-b border-subtle/50 last:border-b-0">
                <td className="px-3 py-2.5 text-xs font-medium text-text-primary">{run.id}</td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-text-primary">
                    <Bot className="h-3.5 w-3.5 text-text-secondary" />
                    {run.agent}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-xs">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    run.status === 'passed' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'
                  }`}>
                    {run.status === 'passed' ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                    {run.status}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-xs font-medium text-text-primary">{run.score}%</td>
                <td className="px-3 py-2.5 text-xs text-text-secondary">{run.findings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HeroEvaluationPreview;
