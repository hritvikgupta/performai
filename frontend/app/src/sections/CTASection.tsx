import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Button } from '@/components/ui/button';
import { ArrowRight, MessageCircle } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const CTASection = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        contentRef.current,
        { scale: 0.98, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: section,
            start: 'top 80%',
            toggleActions: 'play none none reverse',
          },
        }
      );
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative w-full py-24 lg:py-32 bg-dark-primary"
    >
      {/* Background gradient */}
      <div className="absolute inset-0 bg-gradient-to-t from-indigo-brand/10 via-transparent to-transparent" />

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div
          ref={contentRef}
          className="text-center space-y-8"
        >
          <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-semibold text-text-primary tracking-tight">
            Ready to test agents like code?
          </h2>
          <p className="text-lg text-text-secondary max-w-xl mx-auto">
            Start free. No credit card required.
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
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
              className="border-subtle text-text-primary hover:bg-dark-surface px-8 py-6 rounded-xl font-medium text-base transition-all"
            >
              <MessageCircle className="mr-2 w-5 h-5 text-indigo-brand" />
              Talk to sales
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTASection;
