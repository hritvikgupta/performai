import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

interface FeatureSectionProps {
  id: string;
  headline: string;
  body: string;
  ctaText: string;
  imageSrc: string;
  imageAlt: string;
  chip?: string;
  reverse?: boolean;
}

const FeatureSection = ({
  id,
  headline,
  body,
  ctaText,
  imageSrc,
  imageAlt,
  chip,
  reverse = false,
}: FeatureSectionProps) => {
  const sectionRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      const scrollTl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: '+=130%',
          pin: true,
          scrub: 0.6,
        },
      });

      // ENTRANCE (0% - 30%)
      // Content enters from left (or right if reversed)
      scrollTl.fromTo(
        contentRef.current,
        {
          x: reverse ? '40vw' : '-40vw',
          opacity: 0,
        },
        {
          x: 0,
          opacity: 1,
          ease: 'none',
        },
        0
      );

      // Image enters from opposite side
      scrollTl.fromTo(
        imageRef.current,
        {
          x: reverse ? '-55vw' : '55vw',
          opacity: 0,
          scale: 0.98,
        },
        {
          x: 0,
          opacity: 1,
          scale: 1,
          ease: 'none',
        },
        0.05
      );

      // Chip animation
      if (chipRef.current) {
        scrollTl.fromTo(
          chipRef.current,
          {
            y: '-20vh',
            opacity: 0,
            scale: 0.9,
          },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            ease: 'none',
          },
          0.12
        );
      }

      // SETTLE (30% - 70%): Elements hold position (no animation)

      // EXIT (70% - 100%)
      scrollTl.fromTo(
        contentRef.current,
        {
          x: 0,
          opacity: 1,
        },
        {
          x: reverse ? '18vw' : '-18vw',
          opacity: 0,
          ease: 'power2.in',
        },
        0.7
      );

      scrollTl.fromTo(
        imageRef.current,
        {
          x: 0,
          opacity: 1,
        },
        {
          x: reverse ? '-18vw' : '18vw',
          opacity: 0,
          ease: 'power2.in',
        },
        0.7
      );

      if (chipRef.current) {
        scrollTl.fromTo(
          chipRef.current,
          {
            y: 0,
            opacity: 1,
          },
          {
            y: '-10vh',
            opacity: 0,
            ease: 'power2.in',
          },
          0.78
        );
      }
    }, section);

    return () => ctx.revert();
  }, [reverse]);

  return (
    <section
      ref={sectionRef}
      id={id}
      className="relative w-full h-screen bg-dark-primary overflow-hidden"
    >
      {/* Background gradient */}
      <div 
        className={`absolute inset-0 bg-gradient-to-${reverse ? 'l' : 'r'} from-indigo-brand/5 via-transparent to-transparent opacity-50`} 
      />

      <div className="relative h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
        <div className={`grid lg:grid-cols-2 gap-12 lg:gap-16 items-center w-full ${reverse ? 'lg:flex-row-reverse' : ''}`}>
          {/* Content */}
          <div
            ref={contentRef}
            className={`space-y-6 ${reverse ? 'lg:order-2' : 'lg:order-1'}`}
          >
            <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-semibold text-text-primary leading-tight tracking-tight">
              {headline}
            </h2>
            <p className="text-lg text-text-secondary leading-relaxed max-w-lg">
              {body}
            </p>
            <button className="inline-flex items-center gap-2 text-indigo-brand hover:text-text-primary font-medium transition-colors group">
              {ctaText}
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* Image */}
          <div
            ref={imageRef}
            className={`relative ${reverse ? 'lg:order-1' : 'lg:order-2'}`}
          >
            {/* Chip */}
            {chip && (
              <div
                ref={chipRef}
                className="absolute -top-4 left-1/2 -translate-x-1/2 z-10"
              >
                <div className="flex items-center gap-2 px-4 py-2 bg-dark-surface border border-subtle rounded-full shadow-card">
                  <div className="w-2 h-2 rounded-full bg-indigo-brand animate-pulse" />
                  <span className="font-mono text-sm text-text-primary">{chip}</span>
                </div>
              </div>
            )}

            {/* Image container */}
            <div className="relative card-surface shadow-card overflow-hidden rounded-2xl">
              <img
                src={imageSrc}
                alt={imageAlt}
                className="w-full h-auto object-cover"
              />
              {/* Subtle overlay gradient */}
              <div className="absolute inset-0 bg-gradient-to-t from-dark-primary/20 to-transparent pointer-events-none" />
            </div>

            {/* Decorative elements */}
            <div className="absolute -bottom-4 -right-4 w-24 h-24 bg-indigo-brand/10 rounded-full blur-2xl" />
            <div className="absolute -top-4 -left-4 w-16 h-16 bg-indigo-brand/5 rounded-full blur-xl" />
          </div>
        </div>
      </div>
    </section>
  );
};

export default FeatureSection;
