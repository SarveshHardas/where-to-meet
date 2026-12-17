'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { MapPin, Navigation } from 'lucide-react'

gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

interface SampleParticipant {
  id: string
  shortLabel: string
  name: string
  origin: string
  distanceKm: number
  delta: string
  color: string
  x: number
  y: number
  labelY: number
  routeD: string
}

const SAMPLE_PARTICIPANTS: SampleParticipant[] = [
  {
    id: 'p1',
    shortLabel: 'P1',
    name: 'Participant 01',
    origin: 'Northside',
    distanceKm: 3.8,
    delta: '-0.1 km',
    color: 'var(--accent)',
    x: 88,
    y: 74,
    labelY: 56,
    routeD: 'M 88 74 Q 186 96 260 160',
  },
  {
    id: 'p2',
    shortLabel: 'P2',
    name: 'Participant 02',
    origin: 'East Harbor',
    distanceKm: 4.1,
    delta: '+0.2 km',
    color: 'var(--secondary-accent)',
    x: 432,
    y: 94,
    labelY: 76,
    routeD: 'M 432 94 Q 368 150 260 160',
  },
  {
    id: 'p3',
    shortLabel: 'P3',
    name: 'Participant 03',
    origin: 'Westridge',
    distanceKm: 3.9,
    delta: '0.0 km',
    color: '#d97706',
    x: 136,
    y: 268,
    labelY: 292,
    routeD: 'M 136 268 Q 214 230 260 160',
  },
]

export function ProductDemo() {
  const sectionRef = useRef<HTMLElement>(null)
  const distanceRefs = useRef<(HTMLParagraphElement | null)[]>([])
  const svgDistanceRefs = useRef<(SVGTSpanElement | null)[]>([])
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    if (reducedMotion) return

    const mm = gsap.matchMedia()

    mm.add(
      {
        isDesktop: '(min-width: 1024px)',
        isMobile: '(max-width: 1023px)',
      },
      (context) => {
        const { isDesktop } = context.conditions ?? {
          isDesktop: false,
          isMobile: true,
        }

        const speedScale = isDesktop ? 1 : 0.78

        const routes = gsap.utils.toArray<SVGPathElement>('.wtm-demo-route')
        routes.forEach((path) => {
          const len = path.getTotalLength()
          gsap.set(path, {
            strokeDasharray: len,
            strokeDashoffset: len,
          })
        })

        gsap.set('.wtm-demo-node', {
          scale: 0.4,
          opacity: 0,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-demo-radius', {
          scale: 0.25,
          opacity: 0,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-demo-midpoint', {
          scale: 0,
          opacity: 0,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-demo-venue', {
          scale: 0.75,
          opacity: 0,
          y: 6,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-demo-venue-card', {
          opacity: 0,
          y: 10,
        })
        gsap.set('.wtm-demo-row', {
          opacity: 0,
          x: 12,
        })

        // Ambient flowing wave & midpoint pulse (paused when off-screen)
        const ambientTl = gsap.timeline({ repeat: -1, paused: true })
        ambientTl.to('.wtm-demo-flow', {
          strokeDashoffset: -36,
          duration: 1.8,
          ease: 'none',
        })
        ambientTl.to(
          '.wtm-demo-pulse',
          {
            scale: 1.85,
            opacity: 0,
            transformOrigin: '50% 50%',
            duration: 1.8,
            ease: 'power1.out',
          },
          0
        )

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: 'top 72%',
            toggleActions: 'play none none reverse',
            refreshPriority: 0,
            onEnter: () => ambientTl.play(),
            onLeave: () => ambientTl.pause(),
            onEnterBack: () => ambientTl.play(),
            onLeaveBack: () => ambientTl.pause(),
          },
        })

        // Phase 1: Participant origins lock in
        tl.to(
          '.wtm-demo-node',
          {
            scale: 1,
            opacity: 1,
            duration: 0.4 * speedScale,
            stagger: 0.1 * speedScale,
            ease: 'back.out(1.6)',
          },
          0
        )
        tl.to(
          '.wtm-demo-row',
          {
            opacity: 1,
            x: 0,
            duration: 0.4 * speedScale,
            stagger: 0.1 * speedScale,
            ease: 'power2.out',
          },
          0.08 * speedScale
        )

        // Phase 2: Routes draw sequentially toward the midpoint
        routes.forEach((path, idx) => {
          tl.to(
            path,
            {
              strokeDashoffset: 0,
              duration: 0.55 * speedScale,
              ease: 'power2.inOut',
            },
            (0.28 + idx * 0.14) * speedScale
          )

          // Count participant distance up smoothly without React re-renders
          const target = SAMPLE_PARTICIPANTS[idx].distanceKm
          const counter = { val: 0 }
          tl.to(
            counter,
            {
              val: target,
              duration: 0.55 * speedScale,
              ease: 'power2.out',
              onUpdate: () => {
                const formatted = `${counter.val.toFixed(1)} km`
                const rowEl = distanceRefs.current[idx]
                if (rowEl) rowEl.textContent = formatted
                const svgEl = svgDistanceRefs.current[idx]
                if (svgEl) svgEl.textContent = formatted
              },
            },
            (0.32 + idx * 0.14) * speedScale
          )
        })

        // Phase 3: Midpoint equilibrium & search radius expand
        tl.to(
          '.wtm-demo-midpoint',
          {
            scale: 1,
            opacity: 1,
            duration: 0.42 * speedScale,
            ease: 'back.out(1.8)',
          },
          0.88 * speedScale
        )
        tl.to(
          '.wtm-demo-radius',
          {
            scale: 1,
            opacity: 0.8,
            duration: 0.55 * speedScale,
            ease: 'power2.out',
          },
          0.95 * speedScale
        )

        // Phase 4: Suggested venue illuminates on map & card
        tl.to(
          '.wtm-demo-venue',
          {
            scale: 1,
            opacity: 1,
            y: 0,
            duration: 0.4 * speedScale,
            ease: 'back.out(1.5)',
          },
          1.15 * speedScale
        )
        tl.to(
          '.wtm-demo-venue-card',
          {
            opacity: 1,
            y: 0,
            duration: 0.45 * speedScale,
            ease: 'power2.out',
          },
          1.15 * speedScale
        )
      },
      section
    )

    return () => {
      mm.revert()
    }
  }, [])

  function handleToggleParticipant(idx: number) {
    setActiveIndex((prev) => (prev === idx ? null : idx))
  }

  return (
    <section
      ref={sectionRef}
      className="border-b border-border bg-surface py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
              Intended Experience
            </p>
            <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Balance travel before anyone leaves the door.
            </h2>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            Illustrative preview · Sample geometry
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 overflow-hidden rounded-lg border border-border bg-background lg:grid-cols-12">
          {/* Left: Interactive Schematic Convergence Map */}
          <div className="border-b border-border p-5 sm:p-6 lg:col-span-7 lg:border-r lg:border-b-0">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <span>Room #4829 · Midpoint View</span>
              <span className="text-secondary-accent">3 Participants Ready</span>
            </div>

            <svg
              viewBox="0 0 520 320"
              className="h-auto w-full rounded-md border border-border bg-surface/60"
              role="img"
              aria-label="Schematic diagram showing three participants converging on a calculated midpoint and nearby venue"
            >
              <g className="stroke-border" strokeWidth="0.75" opacity="0.6">
                <line x1="130" y1="0" x2="130" y2="320" />
                <line x1="260" y1="0" x2="260" y2="320" />
                <line x1="390" y1="0" x2="390" y2="320" />
                <line x1="0" y1="80" x2="520" y2="80" />
                <line x1="0" y1="160" x2="520" y2="160" />
                <line x1="0" y1="240" x2="520" y2="240" />
              </g>

              {/* Expanding search radius around midpoint */}
              <circle
                cx="260"
                cy="160"
                r="58"
                fill="none"
                className="wtm-demo-radius stroke-secondary-accent"
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity="0.75"
              />

              {/* Flowing route paths from 3 participants */}
              {SAMPLE_PARTICIPANTS.map((p, idx) => {
                const dimmed = activeIndex !== null && activeIndex !== idx
                const highlighted = activeIndex === idx
                return (
                  <g
                    key={p.id}
                    style={{
                      opacity: dimmed ? 0.25 : 1,
                      transition: 'opacity 200ms ease',
                    }}
                  >
                    <path
                      d={p.routeD}
                      fill="none"
                      stroke={p.color}
                      strokeWidth={highlighted ? 2.8 : 2}
                      strokeLinecap="round"
                      className="wtm-demo-route"
                    />
                    <path
                      d={p.routeD}
                      fill="none"
                      stroke={p.color}
                      strokeWidth={highlighted ? 2.2 : 1.4}
                      strokeDasharray="4 14"
                      strokeLinecap="round"
                      opacity="0.55"
                      className="wtm-demo-flow"
                    />
                  </g>
                )
              })}

              {/* Interactive Participant markers */}
              {SAMPLE_PARTICIPANTS.map((p, idx) => {
                const dimmed = activeIndex !== null && activeIndex !== idx
                const highlighted = activeIndex === idx
                return (
                  <g key={p.id} className="wtm-demo-node">
                    <g
                      className="cursor-pointer"
                      style={{
                        opacity: dimmed ? 0.35 : 1,
                        transition: 'opacity 200ms ease',
                      }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onClick={() => handleToggleParticipant(idx)}
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={highlighted ? 13 : 10}
                        fill={p.color}
                        fillOpacity="0.16"
                      />
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="6.5"
                        className="fill-background"
                        stroke={p.color}
                        strokeWidth="2.2"
                      />
                      <text
                        x={p.x}
                        y={p.labelY}
                        textAnchor="middle"
                        className="fill-foreground font-mono text-[10px]"
                      >
                        {p.shortLabel} ·{' '}
                        <tspan
                          ref={(el) => {
                            svgDistanceRefs.current[idx] = el
                          }}
                        >
                          {p.distanceKm.toFixed(1)} km
                        </tspan>
                      </text>
                    </g>
                  </g>
                )
              })}

              {/* Calculated Midpoint with equilibrium pulse */}
              <g className="wtm-demo-midpoint">
                <circle
                  cx="260"
                  cy="160"
                  r="12"
                  className="wtm-demo-pulse fill-accent/25 stroke-accent"
                  strokeWidth="1"
                />
                <circle
                  cx="260"
                  cy="160"
                  r="9"
                  className="fill-accent/20 stroke-accent"
                  strokeWidth="1.5"
                />
                <circle cx="260" cy="160" r="3.5" className="fill-accent" />
              </g>

              {/* Suggested Venue */}
              <g className="wtm-demo-venue">
                <rect
                  x="276"
                  y="128"
                  width="12"
                  height="12"
                  rx="2"
                  className="fill-secondary-accent"
                />
                <text
                  x="294"
                  y="138"
                  className="fill-foreground font-mono text-[10px] font-medium"
                >
                  Suggested Venue (180m)
                </text>
              </g>
            </svg>
          </div>

          {/* Right: Venue & Interactive Distance Comparison */}
          <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
            <div>
              <div className="wtm-demo-venue-card flex items-start justify-between border-b border-border pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-secondary-accent">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Suggested Venue Near Centre
                  </span>
                  <h3 className="mt-1.5 font-heading text-xl font-semibold text-foreground">
                    Sample Cafe &amp; Courtyard
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    180 m from calculated midpoint · Open seating
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-3 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  <span>Participant Distances</span>
                  <span>Spread: 0.3 km</span>
                </div>

                <div className="divide-y divide-border border-y border-border">
                  {SAMPLE_PARTICIPANTS.map((p, idx) => {
                    const isHighlighted = activeIndex === idx
                    return (
                      <button
                        key={p.name}
                        type="button"
                        aria-pressed={isHighlighted}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onMouseLeave={() => setActiveIndex(null)}
                        onFocus={() => setActiveIndex(idx)}
                        onBlur={() => setActiveIndex(null)}
                        onClick={() => handleToggleParticipant(idx)}
                        className={`wtm-demo-row flex w-full items-center justify-between py-3.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                          isHighlighted ? 'bg-surface/80 px-2 -mx-2 rounded-sm' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <div>
                            <p className="font-medium text-foreground">{p.name}</p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {p.origin}
                            </p>
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <p
                            ref={(el) => {
                              distanceRefs.current[idx] = el
                            }}
                            className="font-medium text-foreground"
                          >
                            {p.distanceKm.toFixed(1)} km
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {p.delta} vs avg
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2 border-t border-border pt-4 font-mono text-xs text-muted-foreground">
              <Navigation className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Mean distance 3.9 km · Fair distribution</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
