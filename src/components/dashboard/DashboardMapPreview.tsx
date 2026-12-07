export function DashboardMapPreview() {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between border-b border-border pb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>Midpoint Workspace</span>
        <span className="text-secondary-accent">Room-based · Opt-in</span>
      </div>

      <svg
        viewBox="0 0 560 340"
        className="h-auto w-full rounded-md border border-border bg-background"
        role="img"
        aria-label="Cartographic illustration showing multiple starting points converging on a shared meeting zone"
      >
        {/* Topographic grid */}
        <g className="stroke-border" strokeWidth="0.75" opacity="0.65">
          <line x1="140" y1="0" x2="140" y2="340" />
          <line x1="280" y1="0" x2="280" y2="340" />
          <line x1="420" y1="0" x2="420" y2="340" />
          <line x1="0" y1="85" x2="560" y2="85" />
          <line x1="0" y1="170" x2="560" y2="170" />
          <line x1="0" y1="255" x2="560" y2="255" />
        </g>

        {/* Elevation / distance contours */}
        <g
          className="stroke-border"
          fill="none"
          strokeWidth="1"
          strokeDasharray="4 4"
          opacity="0.8"
        >
          <circle cx="280" cy="170" r="56" />
          <circle cx="280" cy="170" r="118" />
        </g>

        {/* Converging routes */}
        <path
          d="M 92 78 Q 198 104 280 170"
          fill="none"
          className="stroke-foreground/50"
          strokeWidth="1.5"
        />
        <path
          d="M 468 96 Q 382 146 280 170"
          fill="none"
          className="stroke-foreground/50"
          strokeWidth="1.5"
        />
        <path
          d="M 148 278 Q 220 232 280 170"
          fill="none"
          className="stroke-foreground/50"
          strokeWidth="1.5"
        />

        {/* Origin markers */}
        <circle cx="92" cy="78" r="7" className="fill-background stroke-foreground" strokeWidth="2" />
        <circle cx="468" cy="96" r="7" className="fill-background stroke-foreground" strokeWidth="2" />
        <circle cx="148" cy="278" r="7" className="fill-background stroke-foreground" strokeWidth="2" />

        {/* Central fair meeting point */}
        <circle cx="280" cy="170" r="13" className="fill-accent/15 stroke-accent" strokeWidth="1.5" />
        <circle cx="280" cy="170" r="4.5" className="fill-accent" />
        <text
          x="280"
          y="148"
          textAnchor="middle"
          className="fill-foreground font-mono text-[11px] font-medium uppercase tracking-wider"
        >
          Common Ground
        </text>
      </svg>

      <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-muted-foreground">
        <span>Create or join a room to begin</span>
        <span>Up to 8 participants</span>
      </div>
    </div>
  )
}
