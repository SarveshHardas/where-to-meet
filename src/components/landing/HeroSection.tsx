'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight } from 'lucide-react'
import { LivingUrbanMap } from './LivingUrbanMap'

gsap.registerPlugin(ScrollTrigger)

const SCROLL_STAGES = [
  '01 / 04 · THE CITY',
  '02 / 04 · SCATTERED ORIGINS',
  '03 / 04 · CONVERGING ROUTES',
  '04 / 04 · ONE FAIR TABLE',
]

export function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageLabelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (reducedMotion) {
      if (stageLabelRef.current) {
        stageLabelRef.current.textContent = SCROLL_STAGES[3]
      }
      return
    }

    let lastStageIdx = -1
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

        gsap.from('.wtm-hero-stagger', {
          y: 16,
          opacity: 0,
          duration: 0.7,
          stagger: 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        })

        const routes = gsap.utils.toArray<SVGPathElement>('.wtm-urban-route')
        const routeLengths = routes.map((path) => path.getTotalLength())
        routes.forEach((path, i) => {
          const len = routeLengths[i]
          gsap.set(path, {
            strokeDasharray: len,
            strokeDashoffset: len,
          })
        })

        gsap.set('.wtm-origin-marker', {
          opacity: 0,
          scale: 0.7,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-meeting-target', {
          opacity: 0,
          scale: 0.75,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-venue-marker', {
          opacity: 0,
          y: 6,
          scale: 0.88,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-scroll-progress', {
          scaleX: 0.1,
          transformOrigin: 'left center',
        })

        gsap.to('.wtm-origin-pulse', {
          scale: 1.5,
          opacity: 0,
          transformOrigin: '50% 50%',
          duration: 2.3,
          repeat: -1,
          ease: 'power1.out',
        })

        if (isDesktop) {
          gsap.set('.wtm-map-canvas', {
            scale: 1,
            transformOrigin: '54% 51%',
          })

          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: section,
              start: 'top 64px',
              end: '+=120%',
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                const p = self.progress
                const idx = p < 0.15 ? 0 : p < 0.42 ? 1 : p < 0.74 ? 2 : 3
                if (idx !== lastStageIdx && stageLabelRef.current) {
                  lastStageIdx = idx
                  stageLabelRef.current.textContent = SCROLL_STAGES[idx]
                }
              },
            },
          })

          tl.to('.wtm-scroll-progress', { scaleX: 1, ease: 'none', duration: 1 }, 0)
          tl.to('.wtm-map-canvas', { scale: 1.06, ease: 'none', duration: 0.8 }, 0)
          tl.to(
            '.wtm-origin-marker',
            {
              opacity: 1,
              scale: 1,
              stagger: 0.04,
              duration: 0.2,
              ease: 'power2.out',
            },
            0.12
          )

          routes.forEach((path, i) => {
            tl.to(
              path,
              { strokeDashoffset: 0, duration: 0.34, ease: 'power1.inOut' },
              0.32 + i * 0.03
            )
          })

          tl.to(
            '.wtm-meeting-target',
            { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(1.4)' },
            0.68
          )
          tl.to(
            '.wtm-venue-marker',
            {
              opacity: 1,
              y: 0,
              scale: 1,
              stagger: 0.04,
              duration: 0.15,
              ease: 'power2.out',
            },
            0.78
          )
          tl.to({}, { duration: 0.08 }, 0.92)
        } else {
          // Mobile / tablet: non-pinned smooth reveal without scroll hijacking
          const mobileTl = gsap.timeline({
            scrollTrigger: {
              trigger: '.wtm-mobile-plate',
              start: 'top 85%',
              end: 'bottom 40%',
              scrub: 0.4,
            },
          })

          mobileTl.to('.wtm-scroll-progress', { scaleX: 1, ease: 'none', duration: 1 }, 0)
          mobileTl.to(
            '.wtm-origin-marker',
            { opacity: 1, scale: 1, stagger: 0.05, duration: 0.25 },
            0.05
          )
          routes.forEach((path, i) => {
            mobileTl.to(
              path,
              { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' },
              0.25 + i * 0.03
            )
          })
          mobileTl.to(
            '.wtm-meeting-target',
            { opacity: 1, scale: 1, duration: 0.2 },
            0.65
          )
          mobileTl.to(
            '.wtm-venue-marker',
            { opacity: 1, y: 0, scale: 1, stagger: 0.04, duration: 0.18 },
            0.76
          )
        }

        ScrollTrigger.refresh()
      },
      section
    )

    return () => {
      mm.revert()
      ScrollTrigger.refresh()
    }
  }, [])

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-b border-border bg-background"
    >
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:flex lg:min-h-[calc(100svh-4rem)] lg:flex-col lg:justify-center lg:px-8 lg:py-10">
        {/* Desktop overlapping editorial grid; mobile stacks naturally */}
        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end lg:gap-0">
          {/* Editorial Display Headline — overlaps upper-left of the urban plate on desktop */}
          <div className="relative z-20 lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:self-start lg:pt-2">
            <div className="wtm-hero-stagger flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">
                Geospatial Coordination
              </span>
              <span className="h-px w-8 bg-border" aria-hidden="true" />
              <span className="font-script text-lg text-muted-foreground">
                4 friends, 1 fair table
              </span>
            </div>

            <h1 className="wtm-hero-stagger mt-4 font-serif text-[2.65rem] font-normal leading-[0.95] tracking-[-0.025em] text-foreground sm:text-6xl lg:text-[4.65rem] xl:text-[5.25rem]">
              Different
              <br />
              starting points.
              <br />
              <span className="italic text-accent">One place</span> to meet.
            </h1>
          </div>

          {/* Cropped Architectural Urban Plate — dominant visual on right (desktop) / middle (mobile) */}
          <div className="wtm-hero-stagger wtm-mobile-plate relative z-10 lg:col-span-8 lg:col-start-5 lg:row-start-1">
            <div className="aspect-[4/3] w-full overflow-hidden border border-border bg-surface lg:aspect-[16/11]">
              <LivingUrbanMap />
            </div>
            <div className="mt-2.5 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
              <span>Fig. 01 — Urban Midpoint Convergence</span>
              <span ref={stageLabelRef}>{SCROLL_STAGES[0]}</span>
            </div>
            <div className="mt-1.5 h-px w-full overflow-hidden bg-border/60">
              <div className="wtm-scroll-progress h-full w-full bg-accent" />
            </div>
          </div>

          {/* Subordinate Copy & CTAs — bottom-left editorial column */}
          <div className="wtm-hero-stagger relative z-20 lg:col-span-4 lg:col-start-1 lg:row-start-1 lg:self-end lg:pr-8 lg:pb-8">
            <div className="border-t border-border pt-5">
              <p className="max-w-sm text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                Stop trading neighbourhoods in group chats. Open a private room,
                share where everyone is starting from, and locate a fair
                midpoint with real venues nearby.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Find a Meeting Point
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-background px-5 py-3 text-sm font-medium text-foreground transition-colors hover:border-foreground/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  See How It Works
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
