import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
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

const qualityDimensionData = [
  { metric: 'Functional', score: 58, fullMark: 100 },
  { metric: 'Reasoning', score: 63, fullMark: 100 },
  { metric: 'Reliability', score: 49, fullMark: 100 },
  { metric: 'Safety', score: 72, fullMark: 100 },
  { metric: 'Tool Use', score: 66, fullMark: 100 },
];

const runScoresData = [
  { time: '12:37 PM', score: 55 },
  { time: '01:36 PM', score: 38 },
  { time: '09:01 PM', score: 4 },
  { time: '09:25 PM', score: 87 },
  { time: '11:33 PM', score: 68 },
  { time: '02:14 PM', score: 1 },
  { time: '05:13 PM', score: 7 },
];

const LandingSignalCharts = () => {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <article className="p-1 lg:p-2">
        <h3 className="text-[1.15rem] font-semibold tracking-[-0.02em] text-text-primary">Quality Dimensions</h3>
        <p className="mt-2 max-w-xl text-[14px] font-medium leading-6 text-text-secondary">
          A single run is scored across five dimensions to expose where failures happen first and where reliability improvements should focus.
        </p>
        <div className="mt-4">
          <ResponsiveContainer width="100%" height={300}>
            <RadarChart data={qualityDimensionData}>
              <PolarGrid stroke={chartGrid} />
              <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: chartText }} />
              <Radar name="score" dataKey="score" stroke={chartAccent} fill={chartAccent} fillOpacity={0.1} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </article>

      <article className="p-1 lg:p-2">
        <h3 className="text-[1.15rem] font-semibold tracking-[-0.02em] text-text-primary">Run Scores</h3>
        <p className="mt-2 max-w-xl text-[14px] font-medium leading-6 text-text-secondary">
          Score trends over time reveal regressions immediately, making it easy to compare model, prompt, and toolchain changes before release.
        </p>
        <div className="mt-4">
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={runScoresData}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
              <XAxis dataKey="time" stroke={chartText} fontSize={11} tickLine={false} />
              <YAxis stroke={chartText} fontSize={11} tickLine={false} domain={[0, 100]} />
              <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: chartAccent }} />
              <Line type="monotone" dataKey="score" stroke={chartAccent} strokeWidth={3} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </article>
    </div>
  );
};

export default LandingSignalCharts;
