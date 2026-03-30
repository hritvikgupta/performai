import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Quote } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const testimonials = [
  {
    quote: "We cut regression detection time from days to minutes. Perform AI has transformed how we validate our AI agents.",
    author: "Sarah Chen",
    role: "Engineering Lead",
    company: "AI Platform",
    avatar: "SC",
  },
  {
    quote: "Evals finally match what we see in production. The correlation between our test scores and user feedback is incredible.",
    author: "Marcus Johnson",
    role: "ML Engineer",
    company: "TechCorp",
    avatar: "MJ",
  },
  {
    quote: "Our QA and engineering teams now speak the same language. The collaboration features are game-changing.",
    author: "Emily Rodriguez",
    role: "Product Manager",
    company: "StartupXYZ",
    avatar: "ER",
  },
];

const TestimonialsSection = () => {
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
          { y: 50, opacity: 0 },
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
      className="relative w-full py-24 lg:py-32 bg-dark-primary"
    >
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-indigo-brand/3 to-transparent" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Heading */}
        <div ref={headingRef} className="text-center mb-16">
          <h2 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-semibold text-text-primary mb-4 tracking-tight">
            Loved by teams shipping AI.
          </h2>
        </div>

        {/* Testimonials Grid */}
        <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
          {testimonials.map((testimonial, index) => (
            <div
              key={testimonial.author}
              ref={(el) => { cardsRef.current[index] = el; }}
              className="card-surface p-6 lg:p-8 hover:border-indigo-brand/20 transition-all duration-300"
            >
              {/* Quote icon */}
              <div className="w-10 h-10 rounded-lg bg-indigo-brand/10 flex items-center justify-center mb-6">
                <Quote className="w-5 h-5 text-indigo-brand" />
              </div>

              {/* Quote text */}
              <p className="text-text-primary leading-relaxed mb-6">
                "{testimonial.quote}"
              </p>

              {/* Author */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-brand/20 flex items-center justify-center">
                  <span className="text-sm font-medium text-indigo-brand">
                    {testimonial.avatar}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-text-primary">{testimonial.author}</p>
                  <p className="text-sm text-text-secondary">
                    {testimonial.role}, {testimonial.company}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TestimonialsSection;
