'use client'

export interface UrbanOrigin {
  id: string
  note: string
  x: number
  y: number
  noteX: number
  noteY: number
  arrowD: string
  routeD: string
}

export const MEETING_PLAZA = { x: 520, y: 340 }

export const URBAN_ORIGINS: UrbanOrigin[] = [
  {
    id: 'A',
    note: 'maya · north',
    x: 295,
    y: 120,
    noteX: 175,
    noteY: 88,
    arrowD: 'M 250 92 Q 275 94 288 112',
    routeD: 'M 295 120 L 295 215 L 430 215 L 430 340 L 520 340',
  },
  {
    id: 'B',
    note: 'arjun · east',
    x: 825,
    y: 175,
    noteX: 745,
    noteY: 122,
    arrowD: 'M 795 132 Q 818 142 823 164',
    routeD: 'M 825 175 L 700 175 L 700 280 L 610 280 L 520 340',
  },
  {
    id: 'C',
    note: 'sara · south',
    x: 720,
    y: 575,
    noteX: 742,
    noteY: 604,
    arrowD: 'M 738 594 Q 726 590 723 584',
    routeD: 'M 720 575 L 720 455 L 610 455 L 610 385 L 520 340',
  },
  {
    id: 'D',
    note: 'leo · west',
    x: 185,
    y: 515,
    noteX: 90,
    noteY: 552,
    arrowD: 'M 148 544 Q 168 538 179 524',
    routeD: 'M 185 515 L 335 515 L 335 410 L 445 410 L 520 340',
  },
]

const NEARBY_VENUES = [
  { id: 'v1', label: 'Courtyard Cafe', x: 472, y: 304 },
  { id: 'v2', label: 'Canal Park', x: 568, y: 314 },
  { id: 'v3', label: 'Square Bistro', x: 544, y: 392 },
]

// Architectural building footprints with subtle 3D extrusion offsets
const BUILDINGS: Array<{
  x: number
  y: number
  w: number
  h: number
  tone?: 'stone' | 'terracotta' | 'slate'
}> = [
  { x: 110, y: 55, w: 92, h: 48, tone: 'stone' },
  { x: 222, y: 55, w: 56, h: 48, tone: 'slate' },
  { x: 316, y: 55, w: 100, h: 52, tone: 'stone' },
  { x: 452, y: 55, w: 95, h: 52, tone: 'terracotta' },
  { x: 582, y: 55, w: 105, h: 58, tone: 'stone' },
  { x: 722, y: 55, w: 110, h: 58, tone: 'slate' },

  { x: 110, y: 138, w: 72, h: 62, tone: 'slate' },
  { x: 202, y: 138, w: 76, h: 62, tone: 'stone' },
  { x: 316, y: 138, w: 98, h: 62, tone: 'stone' },
  { x: 452, y: 138, w: 95, h: 62, tone: 'stone' },
  { x: 582, y: 138, w: 100, h: 30, tone: 'terracotta' },
  { x: 722, y: 196, w: 88, h: 66, tone: 'stone' },
  { x: 836, y: 196, w: 85, h: 66, tone: 'slate' },

  { x: 110, y: 234, w: 72, h: 86, tone: 'stone' },
  { x: 202, y: 234, w: 76, h: 86, tone: 'terracotta' },
  { x: 316, y: 234, w: 98, h: 86, tone: 'slate' },
  { x: 722, y: 298, w: 88, h: 92, tone: 'stone' },
  { x: 836, y: 298, w: 85, h: 92, tone: 'terracotta' },

  { x: 110, y: 356, w: 72, h: 120, tone: 'stone' },
  { x: 202, y: 356, w: 115, h: 42, tone: 'slate' },
  { x: 202, y: 418, w: 115, h: 76, tone: 'stone' },
  { x: 354, y: 432, w: 76, h: 68, tone: 'stone' },
  { x: 632, y: 404, w: 72, h: 40, tone: 'terracotta' },
  { x: 742, y: 474, w: 105, h: 82, tone: 'stone' },

  { x: 202, y: 536, w: 115, h: 82, tone: 'slate' },
  { x: 354, y: 536, w: 122, h: 82, tone: 'stone' },
  { x: 508, y: 482, w: 90, h: 68, tone: 'stone' },
  { x: 632, y: 482, w: 72, h: 76, tone: 'slate' },
]

const TREE_CLUSTERS = [
  { cx: 475, cy: 278, r: 10 },
  { cx: 492, cy: 270, r: 13 },
  { cx: 512, cy: 275, r: 9 },
  { cx: 560, cy: 388, r: 11 },
  { cx: 576, cy: 382, r: 14 },
  { cx: 590, cy: 392, r: 9 },
  { cx: 595, cy: 190, r: 12 },
  { cx: 612, cy: 195, r: 10 },
  { cx: 365, cy: 375, r: 11 },
  { cx: 382, cy: 382, r: 9 },
]

export function LivingUrbanMap() {
  return (
    <div
      aria-hidden="true"
      className="relative h-full w-full overflow-hidden bg-surface select-none"
    >
      <svg
        viewBox="0 0 960 660"
        preserveAspectRatio="xMidYMid slice"
        className="wtm-map-canvas h-full w-full"
      >
        <defs>
          <pattern
            id="wtm-survey-lines"
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 48 0 L 0 0 0 48"
              fill="none"
              stroke="var(--border)"
              strokeWidth="0.6"
              strokeOpacity="0.4"
            />
          </pattern>

          <radialGradient id="wtm-sunlight" cx="54%" cy="51%" r="55%">
            <stop offset="0%" stopColor="var(--background)" stopOpacity="0.55" />
            <stop offset="65%" stopColor="var(--surface)" stopOpacity="0.1" />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0.06" />
          </radialGradient>

          <radialGradient id="wtm-plaza-wash" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Warm architectural paper base & survey grid */}
        <rect width="960" height="660" fill="var(--surface)" />
        <rect width="960" height="660" fill="url(#wtm-survey-lines)" />
        <rect width="960" height="660" fill="url(#wtm-sunlight)" />

        {/* Urban parks */}
        <rect
          x="448"
          y="258"
          width="150"
          height="148"
          rx="12"
          fill="var(--secondary-accent)"
          fillOpacity="0.11"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <rect
          x="582"
          y="175"
          width="98"
          height="58"
          rx="6"
          fill="var(--secondary-accent)"
          fillOpacity="0.09"
        />

        {/* Sweeping urban canal & bridges */}
        <path
          d="M 40 650 C 190 540, 350 490, 480 420 C 620 345, 770 365, 960 285"
          fill="none"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.18"
          strokeWidth="30"
          strokeLinecap="round"
        />
        <path
          d="M 40 650 C 190 540, 350 490, 480 420 C 620 345, 770 365, 960 285"
          fill="none"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.32"
          strokeWidth="1"
          strokeDasharray="5 5"
        />

        {/* Architectural building massing with 3D extrusion shadows */}
        <g>
          {BUILDINGS.map((b, i) => {
            const fill =
              b.tone === 'terracotta'
                ? 'var(--accent)'
                : b.tone === 'slate'
                  ? 'var(--muted)'
                  : 'var(--background)'
            const fillOpacity = b.tone === 'terracotta' ? 0.16 : 0.82
            return (
              <g key={i}>
                <rect
                  x={b.x + 4}
                  y={b.y + 4}
                  width={b.w}
                  height={b.h}
                  rx="2"
                  fill="var(--foreground)"
                  fillOpacity="0.08"
                />
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx="2"
                  fill={fill}
                  fillOpacity={fillOpacity}
                  stroke="var(--border)"
                  strokeWidth="0.9"
                />
              </g>
            )
          })}
        </g>

        {/* Secondary street grid */}
        <g
          stroke="var(--border)"
          strokeWidth="1.4"
          strokeOpacity="0.85"
          fill="none"
        >
          <path d="M 185 0 L 185 660" />
          <path d="M 295 0 L 295 660" />
          <path d="M 430 0 L 430 660" />
          <path d="M 610 0 L 610 660" />
          <path d="M 720 0 L 720 660" />
          <path d="M 825 0 L 825 660" />

          <path d="M 0 120 L 960 120" />
          <path d="M 0 215 L 960 215" />
          <path d="M 0 280 L 960 280" />
          <path d="M 0 410 L 960 410" />
          <path d="M 0 515 L 960 515" />
        </g>

        {/* Primary arterial avenues & central plaza */}
        <g
          stroke="var(--border)"
          strokeWidth="4"
          strokeOpacity="0.75"
          fill="none"
        >
          <path d="M 0 340 L 960 340" />
          <path d="M 520 0 L 520 660" />
        </g>
        <circle
          cx={MEETING_PLAZA.x}
          cy={MEETING_PLAZA.y}
          r="24"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="2.5"
        />

        {/* Forest-green street tree canopies */}
        <g fill="var(--secondary-accent)" fillOpacity="0.34">
          {TREE_CLUSTERS.map((t, i) => (
            <circle key={i} cx={t.cx} cy={t.cy} r={t.r} />
          ))}
        </g>

        {/* Stage 3: Street-following converging routes */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {URBAN_ORIGINS.map((origin) => (
            <path
              key={origin.id}
              d={origin.routeD}
              className="wtm-urban-route"
              stroke="var(--accent)"
              strokeWidth="2.6"
              strokeOpacity="0.92"
            />
          ))}
        </g>

        {/* Stage 2: Origin markers + handwritten Caveat annotations */}
        {URBAN_ORIGINS.map((origin) => (
          <g key={origin.id} className="wtm-origin-marker">
            <circle
              cx={origin.x}
              cy={origin.y}
              r="16"
              fill="var(--accent)"
              fillOpacity="0.16"
              className="wtm-origin-pulse"
            />
            <circle
              cx={origin.x}
              cy={origin.y}
              r="7.5"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth="2"
            />
            <circle cx={origin.x} cy={origin.y} r="3" fill="var(--accent)" />

            <path
              d={origin.arrowD}
              fill="none"
              stroke="var(--foreground)"
              strokeOpacity="0.55"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <text
              x={origin.noteX}
              y={origin.noteY}
              fill="var(--foreground)"
              fontSize="20"
              className="font-script font-medium"
            >
              {origin.note}
            </text>
          </g>
        ))}

        {/* Stage 4: Central meeting plaza & handwritten callout */}
        <g className="wtm-meeting-target">
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="96"
            fill="url(#wtm-plaza-wash)"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="76"
            fill="none"
            stroke="var(--accent)"
            strokeOpacity="0.4"
            strokeWidth="1.1"
            strokeDasharray="4 4"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="14"
            fill="var(--accent)"
            fillOpacity="0.22"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="8"
            fill="var(--accent)"
            stroke="var(--background)"
            strokeWidth="2.5"
          />

          <text
            x={MEETING_PLAZA.x + 16}
            y={MEETING_PLAZA.y - 12}
            fill="var(--accent)"
            fontSize="22"
            className="font-script font-medium"
          >
            one fair table
          </text>
        </g>

        {/* Stage 4: Nearby real-world venue pins */}
        {NEARBY_VENUES.map((venue) => (
          <g key={venue.id} className="wtm-venue-marker">
            <circle
              cx={venue.x}
              cy={venue.y}
              r="5"
              fill="var(--secondary-accent)"
              stroke="var(--background)"
              strokeWidth="1.8"
            />
            <g transform={`translate(${venue.x + 9}, ${venue.y - 8})`}>
              <rect
                x="0"
                y="0"
                width="92"
                height="17"
                rx="2"
                fill="var(--background)"
                fillOpacity="0.94"
                stroke="var(--secondary-accent)"
                strokeOpacity="0.55"
                strokeWidth="0.9"
              />
              <text
                x="6"
                y="11.5"
                fill="var(--foreground)"
                fontSize="9"
                className="font-mono"
              >
                {venue.label}
              </text>
            </g>
          </g>
        ))}
      </svg>
    </div>
  )
}
