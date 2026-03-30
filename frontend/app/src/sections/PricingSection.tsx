import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Button } from '@/components/ui/button';
import { Check, Zap } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const pricingTiers = [
  {
    name: 'Free',
    description: 'For individuals and small projects',
    price: '$0',
    period: '/mo',
    features: [
      '10K runs/mo',
      'Basic evals',
      'Community support',
      'Core metrics',
      '7-day history',
    ],
    cta: 'Start free',
    highlighted: false,
  },
  {
    name: 'Pro',
    description: 'For growing teams',
    price: '$49',
    period: '/mo',
    features: [
      '100K runs/mo',
      'Advanced evals',
      'Priority support',
      'SSO',
      '90-day history',
      'Regression detection',
      'Team collaboration',
    ],
    cta: 'Start Pro trial',
    highlighted: true,
  },
  {
    name: 'Enterprise',
    description: 'For large organizations',
    price: 'Custom',
    period: '',
    features: [
      'Unlimited runs',
      'Custom evals',
      'Dedicated support',
      'Audit logs',
      'Unlimited history',
      'SLA guarantee',
      'On-prem option',
    ],
    cta: 'Contact sales',
    highlighted: false,
  },
];

const PricingSection = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const ctx = gsap.context(() => {
      // Heading animation
      gsap.fromTo(
        headingRef.current,
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: section,
            start: 'top 75%',
            toggleActions: 'play none none reverse',
          },
        }
      );

      // Cards animation
      cardsRef.current.forEach((card, index) => {
        if (!card) return;
        gsap.fromTo(
          card,
          { y: 60, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.6,
            delay: index * 0.15,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: section,
              start: 'top 70%',
              toggleActions: 'play none none reverse',
            },
          }
        );
      });
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="pricing"
      className="relative w-full py-24 lg:py-32 bg-dark-primary"
    >
      {/* Background grid */}
      <div 
        className="absolute inset-0 opacity-[0.02]"
        style={{
          backgroundImage: `linear-gradient(rgba(167, 177, 216, 0.5) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(167, 177, 216, 0.5) 1px, transparent 1px)`,
          backgroundSize: '40px 40px',
        }}
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div ref={headingRef} className="text-center mb-16">
          <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-semibold text-text-primary mb-4 tracking-tight">
            Pricing that scales with your testing.
          </h2>
          <p className="text-lg text-text-secondary max-w-2xl mx-auto">
            Start free. Upgrade when you need more runs, evals, and team seats.
          </p>
        </div>

        {/* Pricing Cards */}
        <div className="grid md:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto">
          {pricingTiers.map((tier, index) => (
            <div
              key={tier.name}
              ref={(el) => { cardsRef.current[index] = el; }}
              className={`relative card-surface p-6 lg:p-8 flex flex-col ${
                tier.highlighted
                  ? 'border-indigo-brand/50 animate-pulse-glow'
                  : 'hover:border-subtle'
              } transition-all duration-300`}
            >
              {/* Popular badge */}
              {tier.highlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-indigo-brand text-white text-xs font-medium rounded-full">
                    <Zap className="w-3.5 h-3.5" />
                    Most Popular
                  </div>
                </div>
              )}

              {/* Tier header */}
              <div className="mb-6">
                <h3 className="font-heading text-xl font-semibold text-text-primary mb-1">
                  {tier.name}
                </h3>
                <p className="text-sm text-text-secondary">{tier.description}</p>
              </div>

              {/* Price */}
              <div className="mb-6">
                <span className="font-heading text-4xl font-bold text-text-primary">
                  {tier.price}
                </span>
                <span className="text-text-secondary">{tier.period}</span>
              </div>

              {/* Features */}
              <ul className="space-y-3 mb-8 flex-1">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="w-5 h-5 text-success flex-shrink-0 mt-0.5" />
                    <span className="text-sm text-text-secondary">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <Button
                className={`w-full py-3 rounded-xl font-medium transition-all ${
                  tier.highlighted
                    ? 'bg-indigo-brand hover:bg-indigo-brand/90 text-white hover:shadow-glow'
                    : 'bg-dark-surface border border-subtle text-text-primary hover:bg-dark-primary'
                }`}
              >
                {tier.cta}
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PricingSection;
