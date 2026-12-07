import Link from 'next/link'

export function Footer() {
  return (
    <footer className="bg-background py-10">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div>
          <p className="font-heading text-base font-semibold tracking-tight text-foreground">
            WhereToMeet
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Different starting points. One place to meet.
          </p>
        </div>

        <nav
          aria-label="Footer"
          className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground"
        >
          <a href="#how-it-works" className="transition-colors hover:text-foreground">
            How it works
          </a>
          <a href="#features" className="transition-colors hover:text-foreground">
            Features
          </a>
          <a href="#about" className="transition-colors hover:text-foreground">
            About
          </a>
          <Link href="/login" className="transition-colors hover:text-foreground">
            Sign In
          </Link>
        </nav>
      </div>

      <div className="mx-auto mt-8 max-w-6xl border-t border-border px-4 pt-6 sm:px-6 lg:px-8">
        <p className="font-mono text-xs text-muted-foreground">
          © 2026 WhereToMeet. All rights reserved.
        </p>
      </div>
    </footer>
  )
}
