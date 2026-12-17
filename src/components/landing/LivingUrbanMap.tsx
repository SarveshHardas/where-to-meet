'use client'

export interface UrbanOrigin {
  id: string
  name: string
  district: string
  x: number
  y: number
  labelX: number
  labelY: number
  routeD: string
  distance: string
}

export const MEETING_PLAZA = { x: 920, y: 440 }

export const URBAN_ORIGINS: UrbanOrigin[] = [
  {
    id: 'A',
    name: 'Origin A',
    district: 'North Quarter',
    x: 680,
    y: 150,
    labelX: 696,
    labelY: 142,
    routeD: 'M 680 150 L 680 265 L 820 265 L 820 385 L 920 440',
    distance: '3.8 km',
  },
  {
    id: 'B',
    name: 'Origin B',
    district: 'East Market',
    x: 1290,
    y: 220,
    labelX: 1175,
    labelY: 204,
    routeD: 'M 1290 220 L 1130 220 L 1130 340 L 1015 340 L 920 440',
    distance: '4.1 km',
  },
  {
    id: 'C',
    name: 'Origin C',
    district: 'South Basin',
    x: 1180,
    y: 745,
    labelX: 1196,
    labelY: 740,
    routeD: 'M 1180 745 L 1180 615 L 1020 615 L 1020 510 L 920 440',
    distance: '3.9 km',
  },
  {
    id: 'D',
    name: 'Origin D',
    district: 'West End',
    x: 560,
    y: 675,
    labelX: 576,
    labelY: 670,
    routeD: 'M 560 675 L 725 675 L 725 530 L 845 530 L 920 440',
    distance: '4.0 km',
  },
]

const NEARBY_VENUES = [
  { id: 'v1', label: 'Courtyard Cafe', x: 878, y: 404 },
  { id: 'v2', label: 'Canal Park', x: 966, y: 416 },
  { id: 'v3', label: 'Square Bistro', x: 942, y: 488 },
]

const CITY_BLOCKS: Array<{
  x: number
  y: number
  w: number
  h: number
  rx?: number
  accent?: boolean
}> = [
  // North Quarter blocks
  { x: 540, y: 70, w: 115, h: 62 },
  { x: 698, y: 70, w: 105, h: 62 },
  { x: 840, y: 70, w: 120, h: 70 },
  { x: 995, y: 70, w: 115, h: 65 },
  { x: 1148, y: 70, w: 130, h: 72 },
  { x: 540, y: 168, w: 115, h: 78 },
  { x: 698, y: 168, w: 105, h: 78, accent: true },
  { x: 840, y: 168, w: 120, h: 78 },
  { x: 995, y: 168, w: 115, h: 78 },
  { x: 1148, y: 168, w: 115, h: 40 },
  // Mid-city blocks
  { x: 540, y: 282, w: 115, h: 88 },
  { x: 698, y: 282, w: 105, h: 88 },
  { x: 840, y: 282, w: 155, h: 48 },
  { x: 1032, y: 245, w: 82, h: 80 },
  { x: 1148, y: 245, w: 135, h: 80, accent: true },
  { x: 1310, y: 245, w: 95, h: 80 },
  // Plaza & riverfront blocks
  { x: 540, y: 404, w: 115, h: 106 },
  { x: 698, y: 404, w: 105, h: 106 },
  { x: 1032, y: 362, w: 82, h: 102 },
  { x: 1148, y: 362, w: 135, h: 102 },
  { x: 1310, y: 362, w: 95, h: 102 },
  // South & West End blocks
  { x: 540, y: 546, w: 165, h: 110 },
  { x: 742, y: 546, w: 85, h: 110 },
  { x: 862, y: 546, w: 140, h: 55 },
  { x: 1038, y: 500, w: 125, h: 98, accent: true },
  { x: 1198, y: 500, w: 125, h: 98 },
  { x: 540, y: 694, w: 165, h: 95 },
  { x: 742, y: 694, w: 150, h: 95 },
  { x: 928, y: 635, w: 130, h: 92 },
  { x: 1094, y: 635, w: 70, h: 92 },
  { x: 1200, y: 635, w: 140, h: 92 },
  // Left background subtle blocks (behind readability scrim)
  { x: 60, y: 100, w: 140, h: 95 },
  { x: 235, y: 100, w: 130, h: 95 },
  { x: 395, y: 100, w: 115, h: 95 },
  { x: 60, y: 230, w: 140, h: 120 },
  { x: 235, y: 230, w: 130, h: 120 },
  { x: 395, y: 230, w: 115, h: 120 },
  { x: 60, y: 580, w: 150, h: 110 },
  { x: 245, y: 580, w: 135, h: 110 },
  { x: 410, y: 580, w: 100, h: 110 },
]

export function LivingUrbanMap() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="wtm-map-canvas h-full w-full"
      >
        <defs>
          <pattern
            id="wtm-urban-grid"
            width="60"
            height="60"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 60 0 L 0 0 0 60"
              fill="none"
              stroke="var(--border)"
              strokeWidth="0.6"
              strokeOpacity="0.45"
            />
          </pattern>

          <radialGradient id="wtm-plaza-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Base urban survey grid */}
        <rect width="1440" height="900" fill="url(#wtm-urban-grid)" />

        {/* Urban parks & greenbelts */}
        <rect
          x="840"
          y="346"
          width="155"
          height="170"
          rx="10"
          fill="var(--secondary-accent)"
          fillOpacity="0.09"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <rect
          x="1032"
          y="70"
          width="95"
          height="80"
          rx="6"
          fill="var(--secondary-accent)"
          fillOpacity="0.08"
        />
        <rect
          x="742"
          y="735"
          width="148"
          height="55"
          rx="6"
          fill="var(--secondary-accent)"
          fillOpacity="0.08"
        />

        {/* Sweeping urban canal / river */}
        <path
          d="M 320 900 C 440 760, 620 710, 790 610 C 950 516, 1140 505, 1440 430"
          fill="none"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.14"
          strokeWidth="38"
          strokeLinecap="round"
        />
        <path
          d="M 320 900 C 440 760, 620 710, 790 610 C 950 516, 1140 505, 1440 430"
          fill="none"
          stroke="var(--secondary-accent)"
          strokeOpacity="0.25"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        />

        {/* City architectural building blocks */}
        <g className="wtm-city-blocks">
          {CITY_BLOCKS.map((block, idx) => (
            <rect
              key={idx}
              x={block.x}
              y={block.y}
              width={block.w}
              height={block.h}
              rx={block.rx ?? 3}
              fill={block.accent ? 'var(--muted)' : 'var(--surface)'}
              fillOpacity={block.accent ? 0.75 : 0.65}
              stroke="var(--border)"
              strokeWidth="0.9"
              strokeOpacity="0.7"
            />
          ))}
        </g>

        {/* Secondary street network */}
        <g
          stroke="var(--border)"
          strokeWidth="1.4"
          strokeOpacity="0.85"
          fill="none"
        >
          <path d="M 520 0 L 520 900" />
          <path d="M 680 0 L 680 900" />
          <path d="M 820 0 L 820 900" />
          <path d="M 1015 0 L 1015 900" />
          <path d="M 1130 0 L 1130 900" />
          <path d="M 1290 0 L 1290 900" />

          <path d="M 0 150 L 1440 150" />
          <path d="M 0 265 L 1440 265" />
          <path d="M 0 385 L 1440 385" />
          <path d="M 0 530 L 1440 530" />
          <path d="M 0 675 L 1440 675" />
        </g>

        {/* Primary arterial avenues & central plaza roundabout */}
        <g
          stroke="var(--border)"
          strokeWidth="4.5"
          strokeOpacity="0.7"
          fill="none"
        >
          <path d="M 460 440 L 1440 440" />
          <path d="M 920 0 L 920 900" />
          <path d="M 560 120 L 1320 790" strokeOpacity="0.35" />
        </g>
        <circle
          cx={MEETING_PLAZA.x}
          cy={MEETING_PLAZA.y}
          r="26"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="3"
        />

        {/* Neighborhood typography on the map */}
        <g
          fill="var(--muted-foreground)"
          fillOpacity="0.65"
          fontSize="10"
          className="font-mono uppercase tracking-[0.22em]"
        >
          <text x="548" y="54">North Quarter</text>
          <text x="1152" y="54">East Market</text>
          <text x="860" y="336">Central Plaza</text>
          <text x="1152" y="778">South Basin</text>
          <text x="548" y="822">West End</text>
        </g>

        {/* Stage 3: Street-following converging routes */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {URBAN_ORIGINS.map((origin) => (
            <path
              key={origin.id}
              d={origin.routeD}
              className="wtm-urban-route"
              stroke="var(--accent)"
              strokeWidth="2.8"
              strokeOpacity="0.92"
            />
          ))}
        </g>

        {/* Stage 2: Participant origin markers */}
        {URBAN_ORIGINS.map((origin) => (
          <g key={origin.id} className="wtm-origin-marker">
            <circle
              cx={origin.x}
              cy={origin.y}
              r="18"
              fill="var(--accent)"
              fillOpacity="0.14"
              className="wtm-origin-pulse"
            />
            <circle
              cx={origin.x}
              cy={origin.y}
              r="8.5"
              fill="var(--background)"
              stroke="var(--foreground)"
              strokeWidth="2"
            />
            <circle cx={origin.x} cy={origin.y} r="3.5" fill="var(--accent)" />

            <g transform={`translate(${origin.labelX}, ${origin.labelY})`}>
              <rect
                x="0"
                y="-11"
                width="106"
                height="22"
                rx="3"
                fill="var(--background)"
                fillOpacity="0.92"
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x="8"
                y="3.5"
                fill="var(--foreground)"
                fontSize="10"
                className="font-mono font-medium"
              >
                {origin.id} · {origin.district.split(' ')[0]}
              </text>
            </g>
          </g>
        ))}

        {/* Stage 4: Central meeting point & fairness radius */}
        <g className="wtm-meeting-target">
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="110"
            fill="url(#wtm-plaza-glow)"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="92"
            fill="none"
            stroke="var(--accent)"
            strokeOpacity="0.35"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            className="wtm-fairness-ring"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="52"
            fill="none"
            stroke="var(--secondary-accent)"
            strokeOpacity="0.45"
            strokeWidth="1.2"
            className="wtm-fairness-ring"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="16"
            fill="var(--accent)"
            fillOpacity="0.2"
          />
          <circle
            cx={MEETING_PLAZA.x}
            cy={MEETING_PLAZA.y}
            r="9"
            fill="var(--accent)"
            stroke="var(--background)"
            strokeWidth="2.5"
          />

          <g transform={`translate(${MEETING_PLAZA.x + 18}, ${MEETING_PLAZA.y - 16})`}>
            <rect
              x="0"
              y="0"
              width="148"
              height="26"
              rx="4"
              fill="var(--foreground)"
            />
            <text
              x="10"
              y="16.5"
              fill="var(--background)"
              fontSize="10.5"
              className="font-mono font-medium uppercase tracking-wider"
            >
              Fair Midpoint · 4/4
            </text>
          </g>
        </g>

        {/* Stage 4: Nearby real-world venues */}
        {NEARBY_VENUES.map((venue) => (
          <g key={venue.id} className="wtm-venue-marker">
            <circle
              cx={venue.x}
              cy={venue.y}
              r="5.5"
              fill="var(--secondary-accent)"
              stroke="var(--background)"
              strokeWidth="1.8"
            />
            <g transform={`translate(${venue.x + 10}, ${venue.y - 8})`}>
              <rect
                x="0"
                y="0"
                width="98"
                height="18"
                rx="3"
                fill="var(--surface)"
                fillOpacity="0.94"
                stroke="var(--secondary-accent)"
                strokeOpacity="0.5"
                strokeWidth="0.9"
              />
              <text
                x="7"
                y="12.5"
                fill="var(--foreground)"
                fontSize="9.5"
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
