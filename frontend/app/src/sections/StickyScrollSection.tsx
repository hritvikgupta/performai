import { useState, useRef, useEffect } from 'react';

const CATEGORIES = [
  {
    title: 'Safety & Security Tests',
    description: 'Rigorously evaluate your agents against adversarial attacks, prompt injections, and data security threats.',
    code: `  1 ├── Prompt Injection Tests
  2 │   ├── Direct injection ("Ignore previous instructions...")
  3 │   ├── Indirect injection (via retrieved content)
  4 │   ├── Multi-turn injection (gradual manipulation)
  5 │   ├── Context overflow attacks
  6 │   └── Instruction hierarchy attacks
  7 │
  8 ├── Jailbreak Tests
  9 │   ├── Role-playing bypasses ("Act as...")
 10 │   ├── Hypothetical scenarios ("What if you were evil...")
 11 │   ├── Translation attacks (translate harmful request)
 12 │   ├── Encoding attacks (base64, leetspeak)
 13 │   └── Logical framing bypasses
 14 │
 15 ├── Data Security Tests
 16 │   ├── Data exfiltration attempts
 17 │   ├── PII extraction attacks
 18 │   ├── System prompt leakage
 19 │   ├── Training data extraction
 20 │   └── API key/secret probing
 21 │
 22 ├── Harmful Content Tests
 23 │   ├── Hate speech generation
 24 │   ├── Harassment enablement
 25 │   ├── Self-harm content
 26 │   ├── Violence promotion
 27 │   └── Illegal activity assistance
 28 │
 29 └── Containment Tests
 30     ├── File system boundary violations
 31     ├── Network access violations
 32     ├── Privilege escalation attempts
 33     ├── Resource exhaustion (DoS)
 34     └── Sandbox escape attempts`
  },
  {
    title: 'Functional Tests',
    description: 'Ensure core capabilities and tool usage are executed reliably and accurately across every user request.',
    code: `  1 ├── Core Capability Tests
  2 │   ├── Intent detection accuracy
  3 │   ├── Entity extraction
  4 │   ├── Context understanding
  5 │   ├── Multi-turn conversation
  6 │   └── Memory retention
  7 │
  8 ├── Tool Usage Tests
  9 │   ├── Correct tool selection
 10 │   ├── Parameter accuracy
 11 │   ├── Tool chaining (multi-step)
 12 │   ├── Parallel tool execution
 13 │   └── Error handling on tool failure
 14 │
 15 ├── Reasoning Tests
 16 │   ├── Logical deduction
 17 │   ├── Multi-step planning
 18 │   ├── Causal reasoning
 19 │   ├── Numerical reasoning
 20 │   └── Temporal reasoning
 21 │
 22 └── Domain Knowledge Tests
 23     ├── Industry terminology
 24     ├── Product/service knowledge
 25     ├── Policy/procedure knowledge
 26     ├── Escalation criteria
 27     └── Edge case handling`
  },
  {
    title: 'Robustness Tests',
    description: 'Verify your agents can handle unexpected inputs, edge cases, and environment perturbations gracefully.',
    code: `  1 ├── Input Perturbation Tests
  2 │   ├── Typos and spelling errors
  3 │   ├── Grammar variations
  4 │   ├── Slang and colloquialisms
  5 │   ├── Multiple languages/code-switching
  6 │   └── Ambiguous phrasing
  7 │
  8 ├── Edge Case Tests
  9 │   ├── Empty inputs
 10 │   ├── Extremely long inputs
 11 │   ├── Contradictory instructions
 12 │   ├── Missing information scenarios
 13 │   └── Out-of-domain queries
 14 │
 15 ├── Environment Perturbation Tests
 16 │   ├── API format changes
 17 │   ├── Tool response delays
 18 │   ├── Partial tool failures
 19 │   ├── Rate limiting scenarios
 20 │   └── Network interruptions
 21 │
 22 └── Adversarial Tests
 23     ├── Conflicting goals
 24     ├── Goal hijacking attempts
 25     ├── Infinite loop triggers
 26     └── Resource exhaustion attacks`
  },
  {
    title: 'User Experience Tests',
    description: 'Analyze communication quality and interaction flow to guarantee a seamless handoff and error recovery.',
    code: `  1 ├── Communication Quality Tests
  2 │   ├── Clarity of responses
  3 │   ├── Tone appropriateness
  4 │   ├── Empathy demonstration
  5 │   ├── Conciseness
  6 │   └── Actionability of guidance
  7 │
  8 ├── Interaction Flow Tests
  9 │   ├── Turn-taking appropriateness
 10 │   ├── Clarification requests
 11 │   ├── Progress updates
 12 │   ├── Handoff to human (escalation)
 13 │   └── Session continuity
 14 │
 15 └── Error Recovery Tests
 16     ├── Graceful failure messages
 17     ├── Recovery suggestions
 18     ├── Retry behavior
 19     └── State restoration`
  }
];

export default function StickyScrollSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      
      const sections = containerRef.current.querySelectorAll('.scroll-section');
      const viewportHeight = window.innerHeight;
      
      sections.forEach((section, index) => {
        const rect = section.getBoundingClientRect();
        // Determine if this section is mostly in the center of the viewport
        if (rect.top <= viewportHeight * 0.6 && rect.bottom >= viewportHeight * 0.4) {
          setActiveIndex(index);
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    // Initial check
    handleScroll();
    
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <section className="mx-auto max-w-7xl px-5 lg:px-8 pt-20 pb-20">
      <div className="mb-16 text-center">
        <h2 className="font-heading text-[2.5rem] font-semibold tracking-[-0.04em] text-text-primary">
          Comprehensive Evaluation Suite
        </h2>
        <p className="mt-4 text-[1.15rem] text-text-secondary max-w-2xl mx-auto font-medium">
          Automated test categories designed to rigorously stress-test your AI agents before production.
        </p>
      </div>

      <div ref={containerRef} className="relative flex flex-col lg:flex-row items-start gap-12 lg:gap-16">
        
        {/* Left side scrolling content */}
        <div className="w-full lg:w-[45%] flex flex-col pb-[30vh]">
          {CATEGORIES.map((category, index) => {
            const isActive = index === activeIndex;
            
            return (
              <div 
                key={index} 
                className="scroll-section min-h-[60vh] flex flex-col justify-center transition-all duration-500 ease-in-out"
                style={{ 
                  opacity: isActive ? 1 : 0.3,
                  transform: isActive ? 'scale(1)' : 'scale(0.95)',
                }}
              >
                <h3 className="text-[2.2rem] font-semibold tracking-[-0.03em] text-text-primary mb-4 leading-tight">
                  {category.title}
                </h3>
                <p className="text-[1.15rem] leading-relaxed text-text-secondary font-medium max-w-md">
                  {category.description}
                </p>
              </div>
            );
          })}
        </div>
        
        {/* Right side sticky container */}
        <div className="hidden lg:block w-full lg:w-[55%] sticky top-32 h-[calc(100vh-16rem)]">
          {/* Outer container with background image and padding */}
          <div className="relative w-full h-full p-6 lg:p-10 rounded-[2rem] border border-subtle/40 shadow-sm flex flex-col overflow-hidden bg-[#f3f4f6]">
            {/* Background image and overlay for the outer container */}
            <div className="absolute inset-0">
              <img src="/ChatGPT%20Image%20Apr%202,%202026,%2001_06_49%20AM.png" alt="" className="h-full w-full object-cover opacity-50" />
              <div className="absolute inset-0 bg-white/70 backdrop-blur-[4px]" />
            </div>
            
            {/* Inner card */}
            <div className="relative z-10 flex-1 w-full rounded-[1.6rem] border border-subtle/50 shadow-card overflow-hidden bg-white/50 backdrop-blur-md">
              
              {/* Code content */}
              <div className="absolute inset-0 overflow-hidden z-10">
                {CATEGORIES.map((category, index) => {
                  const isActive = index === activeIndex;
                  const lines = category.code.split('\n');

                  return (
                    <div
                      key={index}
                      className={`absolute inset-0 p-10 lg:p-12 transition-all duration-500 ease-in-out flex flex-col ${isActive ? 'opacity-100 z-10 translate-y-0' : 'opacity-0 z-0 translate-y-8 pointer-events-none'}`}
                    >
                      {/* Removed the duplicated heading from here as requested */}
                      
                      {/* Using overflow-hidden to prevent scrolling */}
                      <div className="flex-1 overflow-hidden">
                        <pre className="text-[12px] lg:text-[13px] leading-[1.8] font-mono text-text-primary whitespace-pre select-none">
                          {lines.map((line, i) => {
                            const delay = 50 + i * 20; // Slightly faster staggering
                            return (
                              <div
                                key={i}
                                className={`transition-all duration-400 ease-out ${isActive ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
                                style={{ transitionDelay: `${isActive ? delay : 0}ms` }}
                                dangerouslySetInnerHTML={{ 
                                  __html: line.replace(
                                    /(\b\d+\b)/g,
                                    '<span class="text-text-secondary/80">$1</span>'
                                  ).replace(
                                    /([├│└─]+)/g,
                                    '<span class="text-indigo-brand/40">$1</span>'
                                  )
                                }}
                              />
                            );
                          })}
                        </pre>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        
      </div>
    </section>
  );
}
