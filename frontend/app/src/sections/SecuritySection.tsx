import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Shield, FileText, Users, Database } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const securityFeatures = [
  {
    icon: Shield,
    title: 'SSO & SCIM',
    description: 'Connect your identity provider and manage team access at scale.',
  },
  {
    icon: FileText,
    title: 'Audit Logs',
    description: 'Immutable history of runs, evaluations, and human decisions.',
  },
  {
    icon: Users,
    title: 'RBAC',
    description: 'Granular permissions for testers, reviewers, and admins.',
  },
  {
    icon: Database,
    title: 'Data Retention',
    description: 'Automated policies with exports and deletion workflows.',
  },
];

const SecuritySection = () => {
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
          { y: 50, opacity: 0, scale: 0.98 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.6,
            delay: index * 0.12,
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
      id="security"
      className="relative w-full py-24 lg:py-32 bg-dark-primary"
    >
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-brand/3 to-transparent" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div ref={headingRef} className="text-center mb-16">
          <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-semibold text-text-primary mb-4 tracking-tight">
            Enterprise-ready security.
          </h2>
          <p className="text-lg text-text-secondary max-w-2xl mx-auto">
            SSO, audit logs, RBAC, and data retention controls—so your testing stays compliant.
          </p>
        </div>

        {/* Cards Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {securityFeatures.map((feature, index) => (
            <div
              key={feature.title}
              ref={(el) => { cardsRef.current[index] = el; }}
              className="card-surface p-6 hover:border-indigo-brand/30 transition-all duration-300 group"
            >
              <div className="w-12 h-12 rounded-xl bg-indigo-brand/10 flex items-center justify-center mb-4 group-hover:bg-indigo-brand/20 transition-colors">
                <feature.icon className="w-6 h-6 text-indigo-brand" />
              </div>
              <h3 className="font-heading text-lg font-semibold text-text-primary mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default SecuritySection;
