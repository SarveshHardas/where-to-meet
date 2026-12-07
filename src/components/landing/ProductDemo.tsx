'use client'

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { MapPin, Navigation } from 'lucide-react'

gsap.registerPlugin(ScrollTrigger)

const SAMPLE_PARTICIPANTS = [
  { name: 'Participant 01', origin: 'Northside', distance: '3.8 km', delta: '-0.1 km' },
  { name: 'Participant 02', origin: 'East Harbor', distance: '4.1 km', delta: '+0.2 km' },
  { name: 'Participant 03', origin: 'Westridge', distance: '3.9 km', delta: '0.0 km' },
]

export function ProductDemo() {
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    if (reducedMotion) return

    const ctx = gsap.context(() => {
      gsap.from('.wtm-demo-reveal', {
        y: 20,
        opacity: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: section,
          start: 'top 76%',
          once: true,
        },
      })
    }, section)

    return () => ctx.revert()
  }, [])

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
          {/* Left: Schematic Convergence Map */}
          <div className="wtm-demo-reveal border-b border-border p-5 sm:p-6 lg:col-span-7 lg:border-r lg:border-b-0">
            <div className="mb-4 flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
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

              {/* Search radius around midpoint */}
              <circle
                cx="260"
                cy="160"
                r="58"
                fill="none"
                className="stroke-secondary-accent"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.75"
              />

              {/* Routes from 3 participants */}
              <path
                d="M 88 74 Q 186 96 260 160"
                fill="none"
                className="stroke-foreground/50"
                strokeWidth="1.5"
              />
              <path
                d="M 432 94 Q 368 150 260 160"
                fill="none"
                className="stroke-foreground/50"
                strokeWidth="1.5"
              />
              <path
                d="M 136 268 Q 214 230 260 160"
                fill="none"
                className="stroke-foreground/50"
                strokeWidth="1.5"
              />

              {/* Participant markers */}
              <g>
                <circle cx="88" cy="74" r="6" className="fill-background stroke-foreground" strokeWidth="2" />
                <text x="88" y="58" textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  P1 · 3.8 km
                </text>
              </g>
              <g>
                <circle cx="432" cy="94" r="6" className="fill-background stroke-foreground" strokeWidth="2" />
                <text x="432" y="78" textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  P2 · 4.1 km
                </text>
              </g>
              <g>
                <circle cx="136" cy="268" r="6" className="fill-background stroke-foreground" strokeWidth="2" />
                <text x="136" y="290" textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">
                  P3 · 3.9 km
                </text>
              </g>

              {/* Calculated Midpoint */}
              <circle cx="260" cy="160" r="8" className="fill-accent/20 stroke-accent" strokeWidth="1.5" />
              <circle cx="260" cy="160" r="3" className="fill-accent" />

              {/* Suggested Venue */}
              <g>
                <rect
                  x="276"
                  y="128"
                  width="12"
                  height="12"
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

          {/* Right: Venue & Distance Comparison */}
          <div className="wtm-demo-reveal flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
            <div>
              <div className="flex items-start justify-between border-b border-border pb-4">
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
                  {SAMPLE_PARTICIPANTS.map((p) => (
                    <div
                      key={p.name}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-foreground">{p.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {p.origin}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className="font-medium text-foreground">{p.distance}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.delta} vs avg
                        </p>
                      </div>
                    </div>
                  ))}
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
