import { Github, Twitter, Linkedin } from 'lucide-react';

const footerLinks = {
  Platform: [
    { label: 'Platform', href: '#platform' },
    { label: 'Capabilities', href: '#capabilities' },
    { label: 'API', href: '#apis' },
  ],
  Resources: [
    { label: 'Documentation', href: '/documentation' },
  ],
  Legal: [
    { label: 'Privacy', href: '#' },
    { label: 'Terms', href: '#' },
    { label: 'Security', href: '#security' },
  ],
};

const Footer = () => {
  return (
    <footer className="relative w-full py-16 bg-dark-primary border-t border-subtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 lg:gap-12">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <a href="#" className="flex items-center gap-2 mb-4">
              <img src="/blackicons/icons8-curly-brackets-48.png" alt="Perform AI" className="w-8 h-8 bg-transparent" style={{ background: 'none' }} />
              <span className="font-heading font-semibold text-lg text-text-primary">
                Perform AI
              </span>
            </a>
            <p className="text-sm text-text-secondary mb-6">
              Test agents like you ship code.
            </p>
            <div className="flex gap-4">
              <a
                href="#"
                className="w-9 h-9 rounded-lg bg-dark-surface border border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-indigo-brand/30 transition-all"
              >
                <Twitter className="w-4 h-4" />
              </a>
              <a
                href="#"
                className="w-9 h-9 rounded-lg bg-dark-surface border border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-indigo-brand/30 transition-all"
              >
                <Github className="w-4 h-4" />
              </a>
              <a
                href="#"
                className="w-9 h-9 rounded-lg bg-dark-surface border border-subtle flex items-center justify-center text-text-secondary hover:text-text-primary hover:border-indigo-brand/30 transition-all"
              >
                <Linkedin className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Links */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h4 className="font-heading font-semibold text-text-primary mb-4">
                {category}
              </h4>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-text-secondary hover:text-text-primary transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div className="mt-16 pt-8 border-t border-subtle flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="text-sm text-text-secondary">
            © {new Date().getFullYear()} Perform AI. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <a href="#" className="text-sm text-text-secondary hover:text-text-primary transition-colors">
              Status
            </a>
            <a href="#" className="text-sm text-text-secondary hover:text-text-primary transition-colors">
              Security
            </a>
            <span className="flex items-center gap-2 text-sm text-text-secondary">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              All systems operational
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
