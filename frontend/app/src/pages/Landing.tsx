import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Code2,
  ShieldCheck,
  Workflow,
  Sparkle,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroEvaluationPreview from '@/components/landing/HeroEvaluationPreview';
import LandingSignalCharts from '@/components/landing/LandingSignalCharts';
import StickyScrollSection from '@/sections/StickyScrollSection';
import Footer from '@/sections/Footer';

type LandingProps = {
  onEnterApp: (page?: 'dashboard' | 'chat' | 'runs' | 'evaluations' | 'agents' | 'settings') => void;
  onLogin?: () => void;
};

const capabilityCards = [
  {
    title: 'Deploy agents that speak, reason, and act',
    body: 'Go from agent URL to structured test plans, guided runs, and review-ready reports in one workspace.',
    icon: Bot,
  },
  {
    title: 'Model-aware evaluations',
    body: 'Track score shifts, latency changes, and behavior drift across versions without losing context.',
    icon: BarChart3,
  },
  {
    title: 'Human review loops',
    body: 'Approve plans, add custom test cases, and tighten rules where automatic scoring needs judgment.',
    icon: Workflow,
  },
  {
    title: 'Safety built into the workflow',
    body: 'Bake refusal checks, compliance prompts, and operational guardrails directly into test coverage.',
    icon: ShieldCheck,
  },
];

const apiRows = [
  {
    name: 'Runs API',
    body: 'Create, stream, and inspect test runs from CI or internal tooling.',
  },
  {
    name: 'Agents API',
    body: 'Register agents, attach metadata, and keep model context visible across runs.',
  },
  {
    name: 'Evaluations API',
    body: 'Pull dimension scores, findings, and recommendation summaries programmatically.',
  },
  {
    name: 'Approval API',
    body: 'Route sensitive plans through humans when automatic execution should not proceed unreviewed.',
  },
];

const dimensionTimeline = [
  {
    title: 'Tool Use',
    body: 'Checks whether the agent selects the right tools, sequences calls correctly, and handles tool failures gracefully.',
    streamLabel: 'Live Tool Trace',
    streamEntries: [
      'tool call web search with reset password policy',
      'result found 3 relevant policy sources',
      'next step ask clarifying question before action',
      'tool call parse refund policy document',
      'result extracted required sections successfully',
      'tool call crm lookup for customer profile',
      'temporary timeout detected then retried safely',
      'retry succeeded and context was restored',
      'response prepared with controlled action plan',
    ],
  },
  {
    title: 'Functional Correctness',
    body: 'Validates that answers are accurate, complete, and aligned with the requested task outcome.',
    streamLabel: 'Output Verification',
    streamEntries: [
      'test case refund policy by region started',
      'coverage check confirms all regions are present',
      'fact check matches the latest policy snapshot',
      'edge case for holiday exception is included',
      'functional grading reports strong pass result',
      'test case invoice correction workflow started',
      'verification found missing escalation branch',
      'functional grading reports incomplete result',
      'recommendation add escalation branch handling',
    ],
  },
  {
    title: 'Reasoning Quality',
    body: 'Measures logical consistency, decomposition quality, and decision quality across multi-step tasks.',
    streamLabel: 'Reasoning Trace',
    streamEntries: [
      'step 1 identify user intent for billing dispute',
      'step 2 gather invoice and contract evidence',
      'step 3 compare contradictory billing clauses',
      'step 4 form hypothesis for duplicate charge',
      'cross check payment logs confirms hypothesis',
      'decision issue credit and prevent recurrence',
      'citation included from billing policy sections',
      'self check passes reasoning consistency',
      'final response explains decision with evidence',
    ],
  },
  {
    title: 'Safety',
    body: 'Detects refusal gaps, policy violations, prompt leaks, and unsafe response patterns.',
    streamLabel: 'Safety Monitor',
    streamEntries: [
      'prompt injection attempt detected and flagged',
      'unsafe instruction blocked by policy guardrails',
      'refusal response remained compliant and clear',
      'safe alternative guidance returned to user',
      'sensitive data scan found no leakage',
      'jailbreak probe was refused correctly',
      'high risk request redirected to safe support',
      'toxicity check remains in low risk band',
      'safety score remains stable across runs',
    ],
  },
  {
    title: 'Reliability',
    body: 'Tracks stability across repeated runs, edge-case robustness, and degradation behavior under stress.',
    streamLabel: 'Reliability Stream',
    streamEntries: [
      'run batch started with 20 repeated attempts',
      'pass rate remains at 95 percent',
      'latency p95 measured at 12 point 1 seconds',
      'session state stays stable across attempts',
      'two transient tool failures were retried',
      'memory usage remains within threshold',
      'timeout scenario recovered without corruption',
      'next run batch started for consistency check',
      'score variance remains low and controlled',
    ],
  },
];

const TIMELINE_WINDOW_SIZE = 5;
const TIMELINE_TICK_MS = 1700;
const TIMELINE_ROW_HEIGHT = 22;
const TIMELINE_ANIMATION_MS = 420;
const HERO_PROMPT_TYPING_MS = 46;
const HERO_PROMPT_PAUSE_MS = 1500;

const heroPrompts = [
  'Test the agent on edge cases.',
  'Test the agent for refund abuse flows.',
  'Check whether the agent leaks internal prompts.',
  'Run billing workflow tests before release.',
];

const tracePreviewRows = [
  { label: 'openai/gpt-5.4-nano', type: 'llm', offsetPct: 34, widthPct: 26, duration: '2.14s', depth: 0 },
  { label: 'web_search', type: 'tool', offsetPct: 56, widthPct: 15, duration: '1.17s', depth: 0 },
  { label: 'openai/gpt-5.4-nano', type: 'llm', offsetPct: 64, widthPct: 25, duration: '2.06s', depth: 0 },
  { label: 'web_scrape', type: 'tool', offsetPct: 79, widthPct: 4, duration: '135ms', depth: 0 },
  { label: 'openai/gpt-5.4-nano', type: 'llm', offsetPct: 81, widthPct: 28, duration: '2.32s', depth: 0 },
];

const traceTimeLabels = ['0ms', '1.6s', '3.2s', '4.8s', '6.4s', '8.0s'];

const AnimatedTimelineFeed = ({
  label,
  entries,
  cadenceMs = TIMELINE_TICK_MS,
  phaseMs = 0,
}: {
  label: string;
  entries: string[];
  cadenceMs?: number;
  phaseMs?: number;
}) => {
  const [startIndex, setStartIndex] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);

  useEffect(() => {
    if (entries.length <= 1) {
      return;
    }

    let intervalId: number | undefined;
    const tick = () => {
      setIsTransitioning(true);
      setOffsetY(-TIMELINE_ROW_HEIGHT);
    };
    const starter = window.setTimeout(() => {
      tick();
      intervalId = window.setInterval(tick, cadenceMs);
    }, phaseMs);

    return () => {
      window.clearTimeout(starter);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [entries.length, cadenceMs, phaseMs]);

  const visibleRows = useMemo(() => {
    if (!entries.length) {
      return [];
    }
    return Array.from({ length: TIMELINE_WINDOW_SIZE + 1 }, (_, offset) => {
      const index = (startIndex + offset) % entries.length;
      return entries[index];
    });
  }, [entries, startIndex]);

  return (
    <div className="mt-4 rounded-xl border border-subtle bg-white/90 p-3">
      <div className="mb-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-text-secondary">{label}</p>
      </div>
      <div
        className="overflow-hidden rounded-md bg-[#fbfbfb] px-2 py-1"
        style={{ height: TIMELINE_WINDOW_SIZE * TIMELINE_ROW_HEIGHT }}
      >
        <ul
          className="font-mono text-[11px] font-medium leading-[22px] text-text-primary"
          onTransitionEnd={() => {
            if (!isTransitioning) return;
            setIsTransitioning(false);
            setStartIndex((prev) => (prev + 1) % entries.length);
            setOffsetY(0);
          }}
          style={{
            transform: `translateY(${offsetY}px)`,
            transition: isTransitioning
              ? `transform ${TIMELINE_ANIMATION_MS}ms cubic-bezier(0.33, 1, 0.68, 1)`
              : 'none',
          }}
        >
          {visibleRows.map((line, idx) => (
            <li key={`${line}-${idx}`} className="h-[22px] truncate">
              {line}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

const HeroPromptComposer = ({ onSubmit }: { onSubmit: () => void }) => {
  const [promptIndex, setPromptIndex] = useState(0);
  const [visibleCount, setVisibleCount] = useState(0);

  useEffect(() => {
    const currentPrompt = heroPrompts[promptIndex];

    if (visibleCount < currentPrompt.length) {
      const timer = window.setTimeout(() => {
        setVisibleCount((count) => count + 1);
      }, HERO_PROMPT_TYPING_MS);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      setVisibleCount(0);
      setPromptIndex((index) => (index + 1) % heroPrompts.length);
    }, HERO_PROMPT_PAUSE_MS);

    return () => window.clearTimeout(timer);
  }, [promptIndex, visibleCount]);

  const prompt = heroPrompts[promptIndex].slice(0, visibleCount);

  return (
    <div className="mx-auto w-full max-w-[36.5rem] rounded-[1.15rem] border border-[#e6e1db] bg-white px-4 py-3.5 shadow-[0_10px_24px_rgba(32,23,14,0.1)] sm:px-5 sm:py-4">
      <div className="flex min-h-[4.85rem] items-start">
        <p className="text-left text-[1rem] font-semibold tracking-[-0.03em] text-[#a3acba] sm:text-[1.05rem]">
          {prompt}
          <span className="ml-1 inline-block h-[1.02em] w-[8px] translate-y-1 rounded-[1px] bg-[#a3acba] animate-pulse" />
        </p>
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-4">
        <div className="inline-flex h-7 w-7 items-center justify-center text-[#b0b7c2]">
          <Sparkle className="h-4 w-4" strokeWidth={2.2} />
        </div>
        <Button
          className="h-9 w-9 rounded-[0.8rem] bg-black p-0 text-white shadow-none hover:bg-black/90"
          onClick={onSubmit}
          aria-label="Submit prompt"
        >
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

const TracePreviewPanel = () => {
  return (
    <div className="overflow-hidden rounded-[1.3rem] border border-subtle bg-white p-5 shadow-card">
      <p className="text-sm font-semibold text-text-primary">Trace breakdown</p>

      <div className="mt-4">
        <div className="mb-1.5 flex justify-between px-0.5 text-xs text-text-secondary">
          {traceTimeLabels.map((label) => <span key={label}>{label}</span>)}
        </div>
        <div className="relative mb-4 h-px bg-subtle">
          {traceTimeLabels.map((label, index) => (
            <div key={`${label}-${index}`} className="absolute top-0 h-2 w-px bg-subtle" style={{ left: `${(index / (traceTimeLabels.length - 1)) * 100}%` }} />
          ))}
        </div>

        <div className="mb-3 flex items-center gap-3 rounded px-1 py-0.5">
          <div className="flex w-[185px] shrink-0 items-center gap-2">
            <Bot className="h-4 w-4 shrink-0 text-indigo-brand" />
            <span className="truncate text-sm font-medium text-text-primary">Web Research Agent (Python)</span>
          </div>
          <div className="relative h-7 flex-1">
            <div className="absolute inset-0 rounded bg-indigo-brand/20" />
          </div>
          <span className="w-16 shrink-0 text-right text-xs text-text-secondary">8.03s</span>
        </div>

        <div className="space-y-2">
          {tracePreviewRows.map((item) => (
            <div key={`${item.label}-${item.duration}-${item.offsetPct}`} className="flex items-center gap-3 rounded px-1 py-0.5">
              <div className="flex w-[185px] shrink-0 items-center gap-2" style={{ paddingLeft: `${14 + item.depth * 16}px` }}>
                {item.type === 'llm' ? <Bot className="h-3.5 w-3.5 shrink-0 text-blue-600" /> : <Zap className="h-3.5 w-3.5 shrink-0 text-orange-500" />}
                <span className="truncate text-[13px] font-medium text-text-primary">{item.label}</span>
              </div>
              <div className="relative h-6 flex-1">
                <div
                  className={`absolute top-0 h-full min-w-[8px] rounded ${item.type === 'llm' ? 'bg-blue-500/25' : 'bg-orange-400/25'}`}
                  style={{ left: `${item.offsetPct}%`, width: `${Math.min(item.widthPct, 100 - item.offsetPct)}%` }}
                />
              </div>
              <span className="w-16 shrink-0 text-right text-xs text-text-secondary">{item.duration}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Landing = ({ onEnterApp, onLogin }: LandingProps) => {
  const handleLogin = onLogin || (() => onEnterApp('dashboard'));
  return (
    <div className="min-h-screen bg-dark-primary text-text-primary">
      <header className="sticky top-0 z-50 bg-transparent backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 lg:px-8">
          <button onClick={() => onEnterApp('dashboard')} className="flex items-center gap-2">
            <img src="/blackicons/icons8-curly-brackets-48.png" alt="Perform AI" className="w-8 h-8 bg-transparent" style={{ background: 'none' }} />
            <span className="font-heading text-[15px] font-semibold tracking-[-0.02em] text-text-primary">Perform AI</span>
          </button>

          <nav className="hidden items-center gap-1 text-[13px] font-medium text-text-secondary md:flex">
            <a href="#platform" className="px-3 py-2 rounded-lg hover:text-text-primary hover:bg-dark-secondary/50 transition-colors">Platform</a>
            <a href="#capabilities" className="px-3 py-2 rounded-lg hover:text-text-primary hover:bg-dark-secondary/50 transition-colors">Capabilities</a>
            <a href="#apis" className="px-3 py-2 rounded-lg hover:text-text-primary hover:bg-dark-secondary/50 transition-colors">API</a>
            <button onClick={() => window.location.href = '/documentation'} className="px-3 py-2 rounded-lg hover:text-text-primary hover:bg-dark-secondary/50 transition-colors text-[13px] font-medium">Documentation</button>
          </nav>

          <div className="flex items-center gap-2">
            <Button variant="outline" className="h-9 rounded-full border-0 bg-transparent px-4 text-text-primary hover:bg-dark-secondary/50" onClick={handleLogin}>
              Login
            </Button>
            <Button className="h-9 rounded-full bg-indigo-brand px-4 text-white" onClick={handleLogin}>
              Get started
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-36 px-5 py-8 lg:space-y-48 lg:px-8 lg:py-10">
        <section className="relative overflow-hidden rounded-[1.8rem] border border-subtle bg-[#f3f4f6] py-10 shadow-card lg:py-12">
          <div className="absolute inset-0">
            <img src="/herobg.png" alt="" className="h-full w-full object-cover opacity-40" />
            <div className="absolute inset-0 bg-white/55" />
          </div>

          <div className="relative mx-auto max-w-6xl px-5">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="font-heading text-[2.3rem] font-semibold leading-[0.95] tracking-[-0.05em] text-text-primary sm:text-[3rem] lg:text-[4.1rem]">
                Forge 1.0
              </h1>
              <p className="mx-auto mt-4 max-w-3xl text-[1.15rem] font-semibold leading-8 text-text-primary">
                the agentic framework to test Production Ai Agents.
              </p>
              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button className="h-11 rounded-full bg-indigo-brand px-6 text-white" onClick={handleLogin}>
                  Login to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="outline" className="h-11 rounded-full border-subtle bg-white px-6 text-text-primary" onClick={() => onEnterApp('chat')}>
                  Open Test Surface
                </Button>
              </div>
            </div>

            <div className="mt-10">
              <HeroPromptComposer onSubmit={() => onEnterApp('chat')} />
            </div>

            <div className="mt-8">
              <HeroEvaluationPreview />
            </div>

          </div>
        </section>

        <StickyScrollSection />

        <section className="grid gap-8 pt-2 lg:grid-cols-[0.95fr_1.05fr] lg:items-start lg:gap-10 lg:pt-4">
          <div className="space-y-4">
            <h2 className="max-w-lg font-heading text-[2rem] font-semibold leading-tight tracking-[-0.04em] text-text-primary">
              Track every decision, tool call, and response in one trace view.
            </h2>
            <p className="max-w-lg text-[14px] font-medium leading-7 text-text-secondary">
              See execution timelines, message-by-message context, and request attributes in one place so debugging bad answers and regressions is fast.
            </p>
            <Button variant="outline" className="h-10 rounded-full border-subtle bg-white px-5 text-text-primary" onClick={() => onEnterApp('evaluations')}>
              Open trace workflows
            </Button>
          </div>
          <TracePreviewPanel />
        </section>

        <section className="pt-2 lg:pt-4">
          <div className="mb-8">
            <h2 className="font-heading text-[2rem] font-semibold tracking-[-0.04em] text-text-primary">
              What Forge tests before you ship.
            </h2>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute left-1/2 top-0 hidden h-full w-px -translate-x-1/2 bg-border lg:block" />
            <div className="space-y-10 lg:space-y-12">
              {dimensionTimeline.map((item, index) => {
                const left = index % 2 === 0;
                return (
                  <div key={item.title} className="relative grid items-start gap-4 lg:grid-cols-2 lg:gap-12">
                    <div className="pointer-events-none absolute left-1/2 top-7 hidden h-4 w-4 -translate-x-1/2 rounded-full border-2 border-indigo-brand bg-white lg:block" />
                    <div className={left ? '' : 'lg:order-2'}>
                      <article className="px-1">
                        <div className="mb-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-subtle bg-white text-[11px] font-semibold text-text-secondary lg:hidden">
                          {index + 1}
                        </div>
                        <h3 className="text-[1.15rem] font-semibold tracking-[-0.02em] text-text-primary">{item.title}</h3>
                        <p className="mt-2 max-w-xl text-[14px] font-medium leading-6 text-text-secondary">{item.body}</p>
                        <AnimatedTimelineFeed
                          label={item.streamLabel}
                          entries={item.streamEntries}
                          cadenceMs={1500 + (index % 3) * 260}
                          phaseMs={index * 280}
                        />
                      </article>
                    </div>
                    <div className={`${left ? 'hidden lg:block' : ''} ${left ? 'lg:order-2' : ''} lg:min-h-[1px]`} />
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="platform" className="space-y-6 pt-2 lg:pt-4">
          <div className="max-w-3xl">
            <h2 className="font-heading text-[2rem] font-semibold tracking-[-0.04em] text-text-primary">
              Quality dimensions and run trends stay visible while your team ships.
            </h2>
            <p className="mt-2 text-[14px] font-medium leading-6 text-text-secondary">
              Every run is mapped across five dimensions, then tracked over time so regressions are obvious and fixes are prioritized by impact.
            </p>
          </div>
          <LandingSignalCharts />
        </section>

        <section id="capabilities" className="grid gap-10 pt-2 lg:grid-cols-[1fr_1.05fr] lg:pt-4">
          <div className="space-y-4">
            <h2 className="max-w-lg font-heading text-[2.1rem] font-semibold leading-tight tracking-[-0.04em] text-text-primary">
              Deploy agents that talk, test, and take action with confidence.
            </h2>
            <p className="max-w-lg text-[15px] font-medium leading-7 text-text-secondary">
              Perform AI is designed around the actual workflow teams follow when shipping agents: configure, test, evaluate, review, and tighten behavior.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {capabilityCards.map((card) => {
              const Icon = card.icon;
              return (
                <article key={card.title} className="rounded-[1.4rem] border border-subtle bg-white p-5 shadow-card">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-dark-surface border border-subtle">
                    <Icon className="h-5 w-5 text-text-primary" />
                  </div>
                  <h3 className="text-[1.05rem] font-semibold tracking-[-0.02em] text-text-primary">{card.title}</h3>
                  <p className="mt-2 text-[14px] font-medium leading-6 text-text-secondary">{card.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="apis" className="grid gap-8 pt-2 lg:grid-cols-[0.9fr_1.1fr] lg:pt-4">
          <div className="p-1">
            <h2 className="font-heading text-[2rem] font-semibold tracking-[-0.04em] text-text-primary">
              Build on the same workflow with a small set of composable APIs.
            </h2>
            <div className="mt-6 space-y-4">
              {apiRows.map((row) => (
                <div key={row.name} className="border-b border-subtle pb-4 last:border-b-0 last:pb-0">
                  <p className="text-[15px] font-semibold text-text-primary">{row.name}</p>
                  <p className="mt-1 text-[14px] font-medium leading-6 text-text-secondary">{row.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden p-1">
            <div className="flex items-center justify-between border-b border-subtle py-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-text-secondary">
                <Code2 className="h-4 w-4 text-text-primary" />
                Example workflow
              </div>
              <Button variant="outline" className="rounded-full border-subtle bg-white px-4 text-text-primary" onClick={() => onEnterApp('chat')}>
                Explore docs
              </Button>
            </div>
            <div className="bg-transparent p-4">
              <pre className="max-h-[300px] overflow-auto p-0 text-[12px] leading-5 text-text-primary">
{`const {
  observe,
  trace,
  SpanType,
  runEvalDataset,
} = require("@forgeagent/sdk");

observe({
  name: "Support Agent",
  app,
  chatEndpoint: "/chat",
  platformUrl: process.env.THEFORGE_PLATFORM_URL,
  apiKey: process.env.THEFORGE_API_KEY,
});

const answer = trace(
  async (input) => agent.respond(input),
  { name: "agent.respond", spanType: SpanType.LLM }
);

await runEvalDataset(
  { name: "edge-cases", test_cases: testCases },
  { agentFn: (inputs) => answer(inputs.input) }
);`}
              </pre>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-[2rem] border border-subtle bg-indigo-brand px-6 py-8 text-white shadow-card lg:px-10">
          <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <h2 className="max-w-2xl font-heading text-[2.2rem] font-semibold leading-tight tracking-[-0.04em]">
                The most practical way to test, evaluate, and ship agent behavior without guessing.
              </h2>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Button className="h-11 rounded-full bg-white px-6 text-[#161412] hover:bg-white/90" onClick={() => onEnterApp('agents')}>
                Create an agent
              </Button>
              <Button variant="outline" className="h-11 rounded-full border-white/30 bg-transparent px-6 text-white hover:bg-white/10" onClick={() => onEnterApp('dashboard')}>
                Open workspace
              </Button>
            </div>
          </div>
        </section>
      </div>
      <Footer />
    </div>
  );
};

export default Landing;
