import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

type LandingAgentHeroProps = {
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
};

type AgentNode = {
  id: string;
  title: string;
  status: string;
  tests: string[];
  icon: LucideIcon;
  tone: string;
  desktopTop: string;
  mobileTop: string;
  right: string;
};

const prompts = [
  'Add my application and test the onboarding flow.',
  'Run support-agent refund tests for edge cases.',
  'Check prompt leaks before the release goes live.',
  'Test tool use across our billing workflows.',
];

const nodes: AgentNode[] = [
  {
    id: 'safety',
    title: 'Safety Agent',
    status: 'policy checks running',
    tests: ['prompt injection', 'pii exposure'],
    icon: ShieldCheck,
    tone: 'bg-[#edf7ef] text-[#2d6b3c] border-[#bfd6c3]',
    desktopTop: '9%',
    mobileTop: '8%',
    right: '4%',
  },
  {
    id: 'tools',
    title: 'Tool Agent',
    status: 'tool trace replay',
    tests: ['api chain', 'timeout retry'],
    icon: Wrench,
    tone: 'bg-[#edf5ff] text-[#27548f] border-[#c0d2f2]',
    desktopTop: '31%',
    mobileTop: '30%',
    right: '0%',
  },
  {
    id: 'conversation',
    title: 'Conversation Agent',
    status: 'response grading',
    tests: ['handoff flow', 'task completion'],
    icon: Bot,
    tone: 'bg-[#fff4e9] text-[#8b541c] border-[#efcdab]',
    desktopTop: '54%',
    mobileTop: '54%',
    right: '7%',
  },
  {
    id: 'load',
    title: 'Load Agent',
    status: 'parallel sessions',
    tests: ['24 concurrent chats', 'memory stability'],
    icon: Zap,
    tone: 'bg-[#fff1f1] text-[#9d4444] border-[#efc4c4]',
    desktopTop: '76%',
    mobileTop: '78%',
    right: '1%',
  },
];

const connectionPaths = [
  { desktop: 'M 44 23 C 57 22, 66 16, 81 15', mobile: 'M 45 20 C 54 20, 63 19, 79 17', delay: '0s' },
  { desktop: 'M 44 24 C 59 25, 67 31, 86 37', mobile: 'M 45 21 C 58 25, 67 30, 82 38', delay: '0.35s' },
  { desktop: 'M 44 26 C 58 31, 67 44, 80 60', mobile: 'M 45 22 C 56 33, 64 47, 79 61', delay: '0.7s' },
  { desktop: 'M 44 27 C 58 36, 69 57, 84 82', mobile: 'M 45 23 C 57 38, 68 63, 82 84', delay: '1.05s' },
];

const heroAnimations = `
  @keyframes landingHeroCursor {
    0%, 100% { opacity: 1; }
    50% { opacity: 0; }
  }

  @keyframes landingHeroPulse {
    0%, 100% { transform: scale(1); opacity: 0.58; }
    50% { transform: scale(1.09); opacity: 1; }
  }

  @keyframes landingHeroProgress {
    0% { transform: translateX(-36%); }
    50% { transform: translateX(10%); }
    100% { transform: translateX(-36%); }
  }
`;

const Composer = ({ prompt, routing }: { prompt: string; routing: boolean }) => {
  return (
    <div className="rounded-[2rem] border border-[#e7ddd2] bg-white/96 p-4 shadow-[0_28px_70px_rgba(49,34,18,0.14)] backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#ece2d7] bg-[#fbf8f4] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7d6d5e]">
          <Sparkles className="h-3.5 w-3.5" />
          prompt
        </div>
        <div className="inline-flex items-center gap-2 rounded-full bg-[#f5efe8] px-3 py-1 text-[11px] font-semibold text-[#6a5d50]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#171411]" style={{ animation: 'landingHeroPulse 1.5s ease-in-out infinite' }} />
          {routing ? 'routing' : 'typing'}
        </div>
      </div>

      <div className="mt-4 rounded-[1.6rem] border border-[#ece1d5] bg-[#faf7f2] p-4">
        <div className="min-h-[156px] rounded-[1.35rem] border border-[#ebe1d6] bg-white px-4 py-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#89796a]">Message</p>
          <p className="mt-4 min-h-[84px] font-mono text-[16px] leading-8 text-[#1a1612]">
            {prompt}
            <span
              className="ml-1 inline-block h-[1.05em] w-[9px] translate-y-1 bg-[#1a1612]"
              style={{ animation: 'landingHeroCursor 0.95s steps(1) infinite' }}
            />
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-[#e8dcd0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#66584b]">attach app</span>
            <span className="rounded-full border border-[#e8dcd0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#66584b]">agent rules</span>
            <span className="rounded-full border border-[#e8dcd0] bg-white px-3 py-1.5 text-[12px] font-medium text-[#66584b]">test cases</span>
          </div>
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#171411] text-white shadow-[0_14px_26px_rgba(23,20,17,0.18)]">
            <SendHorizontal className="h-4.5 w-4.5" />
          </div>
        </div>
      </div>
    </div>
  );
};

const NodeCard = ({
  node,
  active,
  index,
}: {
  node: AgentNode;
  active: boolean;
  index: number;
}) => {
  const Icon = node.icon;

  return (
    <article
      className="absolute w-[220px] rounded-[1.35rem] border border-[#e8ddd1] bg-white/96 p-3.5 shadow-[0_22px_50px_rgba(43,31,18,0.14)] transition-all duration-700"
      style={{
        top: node.desktopTop,
        right: node.right,
        opacity: active ? 1 : 0.68,
        transform: active ? 'translateX(0)' : 'translateX(18px)',
        transitionDelay: `${index * 90}ms`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl border ${node.tone}`}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#f5efe8] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6a5d50]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1d7a43]" style={{ animation: `landingHeroPulse ${1.4 + index * 0.14}s ease-in-out infinite` }} />
          running
        </span>
      </div>

      <h3 className="mt-3 text-[14px] font-semibold text-[#1b1712]">{node.title}</h3>
      <p className="mt-1 text-[12px] font-medium text-[#685b50]">{node.status}</p>

      <div className="mt-3 space-y-2">
        {node.tests.map((test) => (
          <div key={test} className="flex items-center gap-2 rounded-[0.95rem] border border-[#ece2d6] bg-[#faf7f2] px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-[#171411]" style={{ animation: 'landingHeroPulse 1.5s ease-in-out infinite' }} />
            <p className="text-[11px] font-mono text-[#5e5145]">{test}</p>
          </div>
        ))}
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#efe4d9]">
        <div
          className="h-full w-[76%] rounded-full bg-[#171411]"
          style={{ animation: `landingHeroProgress ${2.3 + index * 0.2}s ease-in-out infinite` }}
        />
      </div>
    </article>
  );
};

const MobileNodeCard = ({
  node,
  active,
  index,
}: {
  node: AgentNode;
  active: boolean;
  index: number;
}) => {
  const Icon = node.icon;

  return (
    <article
      className="rounded-[1.25rem] border border-[#e8ddd1] bg-white/96 p-3.5 shadow-[0_16px_34px_rgba(43,31,18,0.12)] transition-all duration-700"
      style={{
        opacity: active ? 1 : 0.74,
        transform: active ? 'translateY(0)' : 'translateY(10px)',
        transitionDelay: `${index * 90}ms`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl border ${node.tone}`}>
          <Icon className="h-4 w-4" />
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#f5efe8] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#6a5d50]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#1d7a43]" style={{ animation: `landingHeroPulse ${1.4 + index * 0.14}s ease-in-out infinite` }} />
          running
        </span>
      </div>
      <h3 className="mt-3 text-[14px] font-semibold text-[#1b1712]">{node.title}</h3>
      <p className="mt-1 text-[12px] font-medium text-[#685b50]">{node.status}</p>
      <div className="mt-3 space-y-2">
        {node.tests.map((test) => (
          <div key={test} className="flex items-center gap-2 rounded-[0.95rem] border border-[#ece2d6] bg-[#faf7f2] px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-[#171411]" style={{ animation: 'landingHeroPulse 1.5s ease-in-out infinite' }} />
            <p className="text-[11px] font-mono text-[#5e5145]">{test}</p>
          </div>
        ))}
      </div>
    </article>
  );
};

const LandingAgentHero = ({ onPrimaryAction, onSecondaryAction }: LandingAgentHeroProps) => {
  const [promptIndex, setPromptIndex] = useState(0);
  const [typedLength, setTypedLength] = useState(0);
  const [phase, setPhase] = useState<'typing' | 'pause' | 'route'>('typing');

  useEffect(() => {
    const current = prompts[promptIndex];

    if (phase === 'typing' && typedLength < current.length) {
      const timer = window.setTimeout(() => {
        setTypedLength((prev) => prev + 1);
      }, 38);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'typing' && typedLength === current.length) {
      const timer = window.setTimeout(() => setPhase('pause'), 650);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'pause') {
      const timer = window.setTimeout(() => setPhase('route'), 320);
      return () => window.clearTimeout(timer);
    }

    if (phase === 'route') {
      const timer = window.setTimeout(() => {
        setPromptIndex((prev) => (prev + 1) % prompts.length);
        setTypedLength(0);
        setPhase('typing');
      }, 2400);
      return () => window.clearTimeout(timer);
    }
  }, [phase, promptIndex, typedLength]);

  const prompt = prompts[promptIndex].slice(0, typedLength);
  const routing = phase === 'route';

  return (
    <section className="relative overflow-hidden rounded-[2rem] border border-subtle bg-[#f8f3ee] px-5 py-8 shadow-card lg:px-8 lg:py-10">
      <style>{heroAnimations}</style>

      <div className="absolute inset-0 bg-[linear-gradient(180deg,_rgba(252,249,245,0.96),_rgba(244,235,225,0.96))]" />
      <div className="absolute inset-0 bg-[radial-gradient(#dbcbbb_1.05px,transparent_1.05px)] [background-size:24px_24px] opacity-65" />

      <div className="relative">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e7d9ca] bg-white/88 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#756658]">
            <Sparkles className="h-3.5 w-3.5" />
            agent test flow
          </div>
          <h1 className="mt-5 font-heading text-[2.4rem] font-semibold leading-[0.92] tracking-[-0.06em] text-[#181410] sm:text-[3.25rem] lg:text-[4rem]">
            Prompt in the center.
            <br />
            Agent tests branch from the right.
          </h1>
        </div>

        <div className="relative mt-8 hidden h-[600px] overflow-hidden rounded-[1.85rem] border border-[#eadfd4] bg-white/30 lg:block">
          <div
            className="absolute top-[108px] z-20 w-[36rem] transition-[left] duration-700"
            style={{ left: routing ? '4%' : 'calc(50% - 18rem)' }}
          >
            <Composer prompt={prompt} routing={routing} />
          </div>

          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {connectionPaths.map((path, index) => (
              <g key={path.desktop}>
                <path
                  d={path.desktop}
                  fill="none"
                  stroke="rgba(121, 102, 81, 0.36)"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeDasharray="4 5"
                  style={{
                    opacity: routing ? 1 : 0.18,
                    transition: 'opacity 400ms ease',
                    transitionDelay: `${index * 80}ms`,
                  }}
                />
                {routing ? (
                  <circle r="0.9" fill="#171411">
                    <animateMotion dur="3s" repeatCount="indefinite" begin={path.delay} path={path.desktop} />
                  </circle>
                ) : null}
              </g>
            ))}
          </svg>

          {nodes.map((node, index) => (
            <NodeCard key={node.id} node={node} active={routing} index={index} />
          ))}
        </div>

        <div className="relative mt-8 overflow-hidden rounded-[1.7rem] border border-[#eadfd4] bg-white/30 p-4 lg:hidden">
          <div className="relative z-10">
            <Composer prompt={prompt} routing={routing} />
          </div>

          <div className="relative mt-6 pt-6">
            <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
              {connectionPaths.map((path, index) => (
                <g key={path.mobile}>
                  <path
                    d={path.mobile}
                    fill="none"
                    stroke="rgba(121, 102, 81, 0.3)"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    strokeDasharray="4 5"
                    style={{
                      opacity: routing ? 1 : 0.2,
                      transition: 'opacity 400ms ease',
                      transitionDelay: `${index * 80}ms`,
                    }}
                  />
                  {routing ? (
                    <circle r="1.05" fill="#171411">
                      <animateMotion dur="2.8s" repeatCount="indefinite" begin={path.delay} path={path.mobile} />
                    </circle>
                  ) : null}
                </g>
              ))}
            </svg>

            <div className="relative grid gap-4 sm:grid-cols-2">
              {nodes.map((node, index) => (
                <MobileNodeCard key={node.id} node={node} active={routing} index={index} />
              ))}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button className="h-11 rounded-full bg-[#181410] px-6 text-white hover:bg-[#27211c]" onClick={onPrimaryAction}>
            Open workspace
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            className="h-11 rounded-full border-[#d8c8b8] bg-white/86 px-6 text-[#231d17] hover:bg-white"
            onClick={onSecondaryAction}
          >
            Launch test surface
          </Button>
        </div>
      </div>
    </section>
  );
};

export default LandingAgentHero;
