import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Button } from '@/components/ui/button';
import { ArrowRight, Play, MessageSquare, BarChart3, CheckCircle } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const HeroSection = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const subheadlineRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const card1Ref = useRef<HTMLDivElement>(null);
  const card2Ref = useRef<HTMLDivElement>(null);
  const card3Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      // Initial load animation
      const loadTl = gsap.timeline({ delay: 0.2 });

      // Headline animation
      loadTl.fromTo(
        headlineRef.current,
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' }
      );

      // Subheadline
      loadTl.fromTo(
        subheadlineRef.current,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.6, ease: 'power3.out' },
        '-=0.4'
      );

      // CTAs
      loadTl.fromTo(
        ctaRef.current,
        { y: 16, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' },
        '-=0.3'
      );

      // Hero board
      loadTl.fromTo(
        boardRef.current,
        { x: 100, rotateZ: 4, opacity: 0, scale: 0.96 },
        { x: 0, rotateZ: 0, opacity: 1, scale: 1, duration: 1, ease: 'power3.out' },
        '-=0.6'
      );

      // Cards stagger
      loadTl.fromTo(
        [card1Ref.current, card2Ref.current, card3Ref.current],
        { scale: 0.92, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.6, stagger: 0.12, ease: 'power3.out' },
        '-=0.5'
      );

      // Scroll-driven exit animation
      const scrollTl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=130%',
          pin: true,
          scrub: 0.6,
          onLeaveBack: () => {
            // Reset all elements to visible when scrolling back
            gsap.set([headlineRef.current, subheadlineRef.current, ctaRef.current], {
              x: 0,
              opacity: 1,
            });
            gsap.set(boardRef.current, { x: 0, rotateZ: 0, scale: 1, opacity: 1 });
          },
        },
      });

      // ENTRANCE (0-30%): Hold (already visible from load animation)
      // SETTLE (30-70%): Static
      // EXIT (70-100%): Elements exit

      // Headline exit
      scrollTl.fromTo(
        headlineRef.current,
        { x: 0, opacity: 1 },
        { x: '-18vw', opacity: 0, ease: 'power2.in' },
        0.7
      );

      // Subheadline exit
      scrollTl.fromTo(
        subheadlineRef.current,
        { x: 0, opacity: 1 },
        { x: '-14vw', opacity: 0, ease: 'power2.in' },
        0.72
      );

      // CTA exit
      scrollTl.fromTo(
        ctaRef.current,
        { x: 0, opacity: 1 },
        { x: '-10vw', opacity: 0, ease: 'power2.in' },
        0.74
      );

      // Board exit
      scrollTl.fromTo(
        boardRef.current,
        { x: 0, rotateZ: 0, scale: 1, opacity: 1 },
        { x: '18vw', rotateZ: -3, scale: 0.98, opacity: 0, ease: 'power2.in' },
        0.7
      );
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative w-full h-screen bg-dark-primary overflow-hidden z-10"
    >
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-brand/5 via-transparent to-transparent" />
      
      {/* Subtle grid pattern */}
      <div 
        className="absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage: `linear-gradient(rgba(167, 177, 216, 0.5) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(167, 177, 216, 0.5) 1px, transparent 1px)`,
          backgroundSize: '60px 60px',
        }}
      />

      <div className="relative h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-8 items-center w-full pt-16">
          {/* Left content */}
          <div className="space-y-8">
            <h1
              ref={headlineRef}
              className="font-heading text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-semibold text-text-primary leading-[0.95] tracking-tight"
            >
              Test agents like you{' '}
              <span className="text-gradient">ship code.</span>
            </h1>
            
            <p
              ref={subheadlineRef}
              className="text-lg sm:text-xl text-text-secondary max-w-xl leading-relaxed"
            >
              Runs, evaluations, regressions, and human-in-the-loop reviews—one modular workspace.
            </p>
            
            <div ref={ctaRef} className="flex flex-col sm:flex-row gap-4">
              <Button
                size="lg"
                className="bg-indigo-brand hover:bg-indigo-brand/90 text-white px-8 py-6 rounded-xl font-medium text-base transition-all hover:shadow-glow-strong group"
              >
                Start free
                <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-subtle text-text-primary hover:bg-dark-surface px-8 py-6 rounded-xl font-medium text-base transition-all group"
              >
                <Play className="mr-2 w-5 h-5 text-indigo-brand" />
                View docs
              </Button>
            </div>
            
            <p className="text-sm text-text-secondary/70 font-mono">
              No credit card • 10K free runs/mo
            </p>
          </div>

          {/* Right content - Modular board */}
          <div
            ref={boardRef}
            className="relative hidden lg:block"
            style={{ perspective: '1000px' }}
          >
            <div className="relative w-full aspect-square max-w-lg ml-auto">
              {/* Card 1 - Chat (tallest) */}
              <div
                ref={card1Ref}
                className="absolute card-surface shadow-card p-5"
                style={{
                  width: '55%',
                  height: '70%',
                  left: '5%',
                  top: '15%',
                  transform: 'rotate(-2deg)',
                }}
              >
                <div className="flex items-center gap-2 mb-4">
                  <div className="flex gap-1.5">
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
                    <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
                  </div>
                  <span className="font-mono text-xs text-text-secondary uppercase tracking-wider ml-2">
                    Test Surface
                  </span>
                </div>
                <div className="space-y-3">
                  <div className="flex items-start gap-2">
                    <div className="w-7 h-7 rounded-full bg-indigo-brand/20 flex items-center justify-center flex-shrink-0">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-brand" />
                    </div>
                    <div className="bg-indigo-brand/90 text-white text-sm px-3 py-2 rounded-lg rounded-tl-none max-w-[85%]">
                      How do I reset my password?
                    </div>
                  </div>
                  <div className="flex items-start gap-2 justify-end">
                    <div className="bg-dark-surface border border-subtle text-text-primary text-sm px-3 py-2 rounded-lg rounded-tr-none max-w-[85%]">
                      I can help you reset your password. Please provide your email address.
                    </div>
                    <div className="w-7 h-7 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0">
                      <span className="text-xs">AI</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="w-7 h-7 rounded-full bg-indigo-brand/20 flex items-center justify-center flex-shrink-0">
                      <MessageSquare className="w-3.5 h-3.5 text-indigo-brand" />
                    </div>
                    <div className="bg-indigo-brand/90 text-white text-sm px-3 py-2 rounded-lg rounded-tl-none max-w-[85%]">
                      It's user@example.com
                    </div>
                  </div>
                </div>
                <div className="absolute bottom-4 left-4 right-4">
                  <div className="flex items-center gap-2 bg-dark-primary/50 rounded-lg px-3 py-2 border border-subtle">
                    <span className="text-sm text-text-secondary/50">Type a message...</span>
                    <div className="ml-auto w-7 h-7 rounded-lg bg-indigo-brand flex items-center justify-center">
                      <ArrowRight className="w-4 h-4 text-white" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2 - Metrics */}
              <div
                ref={card2Ref}
                className="absolute card-surface shadow-card p-4"
                style={{
                  width: '40%',
                  height: '35%',
                  right: '0%',
                  top: '8%',
                  transform: 'rotate(2deg)',
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs text-text-secondary uppercase tracking-wider">
                    Metrics
                  </span>
                  <BarChart3 className="w-4 h-4 text-indigo-brand" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-dark-primary/50 rounded-lg p-3">
                    <p className="font-mono text-xs text-text-secondary mb-1">P95 Latency</p>
                    <p className="text-xl font-heading font-semibold text-text-primary">142ms</p>
                  </div>
                  <div className="bg-dark-primary/50 rounded-lg p-3">
                    <p className="font-mono text-xs text-text-secondary mb-1">Tokens/run</p>
                    <p className="text-xl font-heading font-semibold text-text-primary">1.2K</p>
                  </div>
                </div>
                <div className="mt-3 h-12 flex items-end gap-1">
                  {[40, 65, 45, 80, 55, 90, 70].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 bg-indigo-brand/30 rounded-t"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>

              {/* Card 3 - Evaluation */}
              <div
                ref={card3Ref}
                className="absolute card-surface shadow-card p-4"
                style={{
                  width: '40%',
                  height: '38%',
                  right: '5%',
                  bottom: '5%',
                  transform: 'rotate(1deg)',
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-mono text-xs text-text-secondary uppercase tracking-wider">
                    Evaluation
                  </span>
                  <CheckCircle className="w-4 h-4 text-success" />
                </div>
                <div className="space-y-2">
                  {[
                    { label: 'Refusal handling', score: 92 },
                    { label: 'Citation accuracy', score: 88 },
                    { label: 'Tool correctness', score: 95 },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center gap-2">
                      <span className="text-xs text-text-secondary flex-1">{item.label}</span>
                      <div className="w-16 h-1.5 bg-dark-primary rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-brand rounded-full"
                          style={{ width: `${item.score}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs text-text-primary w-8 text-right">
                        {item.score}%
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 pt-3 border-t border-subtle flex items-center justify-between">
                  <span className="text-xs text-text-secondary">Overall</span>
                  <span className="text-lg font-heading font-semibold text-success">A-</span>
                </div>
              </div>

              {/* Decorative elements */}
              <div className="absolute -top-2 right-1/4 w-2 h-2 rounded-full bg-indigo-brand animate-pulse" />
              <div className="absolute bottom-1/4 -left-1 w-1.5 h-1.5 rounded-full bg-indigo-brand/60 animate-pulse" style={{ animationDelay: '1s' }} />
              <div className="absolute top-1/3 right-0 w-1 h-1 rounded-full bg-indigo-brand/40 animate-pulse" style={{ animationDelay: '0.5s' }} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
