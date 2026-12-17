import Link from 'next/link'
import { ArrowUpRight, Globe, Mail } from 'lucide-react'

const DEVELOPER_LINKS = {
  github: 'https://github.com/SarveshHardas',
  portfolio: 'https://portfolio.sarveshhardas.dev',
  linkedin: 'https://www.linkedin.com/in/hardassarvesh58',
  email: 'mailto:sshforwork58@gmail.com',
} as const

function GitHubIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  )
}

function LinkedInIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  )
}

const SOCIAL_PROFILES = [
  {
    label: 'Sarvesh Hardas on GitHub',
    href: DEVELOPER_LINKS.github,
    external: true,
    icon: GitHubIcon,
  },
  {
    label: 'Sarvesh Hardas on LinkedIn',
    href: DEVELOPER_LINKS.linkedin,
    external: true,
    icon: LinkedInIcon,
  },
  {
    label: 'Sarvesh Hardas Portfolio',
    href: DEVELOPER_LINKS.portfolio,
    external: true,
    icon: () => <Globe className="h-4 w-4" aria-hidden="true" />,
  },
  {
    label: 'Email Sarvesh Hardas',
    href: DEVELOPER_LINKS.email,
    external: false,
    icon: () => <Mail className="h-4 w-4" aria-hidden="true" />,
  },
]

export function Footer() {
  return (
    <footer className="overflow-x-clip bg-[#111312] pt-14 text-[#edeae4] sm:pt-20">
      {/* A. Main Information Area */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          {/* Brand Identity + Compact Social Links */}
          <div className="md:col-span-5">
            <p className="font-serif text-2xl font-normal tracking-[-0.02em] text-[#edeae4] sm:text-3xl">
              WhereToMeet
            </p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#9b9890]">
              Different starting points. One place to meet.
            </p>

            <div
              aria-label="Developer social links"
              className="mt-6 flex items-center gap-2.5"
            >
              {SOCIAL_PROFILES.map((item) => {
                const Icon = item.icon
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    aria-label={item.label}
                    {...(item.external
                      ? { target: '_blank', rel: 'noopener noreferrer' }
                      : {})}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#2a2e2b] bg-[#161917] text-[#9b9890] transition-colors duration-200 hover:border-[#e06b43] hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                  >
                    <Icon />
                  </a>
                )
              })}
            </div>
          </div>

          {/* Product Navigation */}
          <div className="md:col-span-3 md:col-start-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#e06b43]">
              Product
            </p>
            <nav
              aria-label="Footer product navigation"
              className="mt-4 flex flex-col gap-3 text-sm text-[#9b9890]"
            >
              <a
                href="#how-it-works"
                className="w-fit py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
              >
                How it works
              </a>
              <a
                href="#features"
                className="w-fit py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
              >
                Features
              </a>
              <a
                href="#about"
                className="w-fit py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
              >
                About
              </a>
              <Link
                href="/login"
                className="w-fit py-0.5 text-[#edeae4] transition-colors hover:text-[#e06b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
              >
                Sign In
              </Link>
            </nav>
          </div>

          {/* Developer Information */}
          <div className="md:col-span-3 md:col-start-10">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#e06b43]">
              Developer
            </p>
            <ul className="mt-4 flex flex-col gap-3 text-sm text-[#9b9890]">
              <li>
                <a
                  href={DEVELOPER_LINKS.portfolio}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                >
                  <span>Portfolio</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={DEVELOPER_LINKS.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                >
                  <span>GitHub</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={DEVELOPER_LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 py-0.5 transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                >
                  <span>LinkedIn</span>
                  <ArrowUpRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={DEVELOPER_LINKS.email}
                  className="inline-block break-all py-0.5 font-mono text-xs transition-colors hover:text-[#edeae4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                >
                  sshforwork58@gmail.com
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* B. Oversized Outlined WhereToMeet Wordmark */}
      <div
        aria-hidden="true"
        className="mt-14 w-full overflow-hidden px-2 pt-2 pb-4 select-none sm:mt-20 sm:px-4 sm:pb-6"
      >
        <p className="text-center font-heading text-[clamp(3.15rem,14.4vw,13.5rem)] leading-[0.86] font-bold tracking-[-0.04em] whitespace-nowrap text-transparent transition-all duration-500 [-webkit-text-stroke:1.25px_#343834] hover:[-webkit-text-stroke-color:#5a5f59]">
          WhereToMeet
        </p>
      </div>

      {/* C. Bottom Attribution & Copyright */}
      <div className="mx-auto max-w-6xl border-t border-[#2a2e2b] px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 font-mono text-xs text-[#9b9890] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 WhereToMeet. All rights reserved.</p>
          <p>
            Designed &amp; built by{' '}
            <a
              href={DEVELOPER_LINKS.portfolio}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#edeae4] underline decoration-[#2a2e2b] underline-offset-4 transition-colors hover:text-[#e06b43] hover:decoration-[#e06b43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
            >
              Sarvesh Hardas
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  )
}
