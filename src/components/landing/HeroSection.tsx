'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { LivingUrbanMap } from './LivingUrbanMap'

gsap.registerPlugin(ScrollTrigger)

const SCROLL_STAGES = [
  '01 / The City — Aerial Grid',
  '02 / Scattered Origins — 4 Friends',
  '03 / Converging Routes — Street Paths',
  '04 / Fair Midpoint — Nearby Venues',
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

    const ctx = gsap.context(() => {
      gsap.from('.wtm-hero-stagger', {
        y: 20,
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
        scale: 0.65,
        transformOrigin: '50% 50%',
      })
      gsap.set('.wtm-meeting-target', {
        opacity: 0,
        scale: 0.72,
        transformOrigin: '50% 50%',
      })
      gsap.set('.wtm-venue-marker', {
        opacity: 0,
        y: 8,
        scale: 0.85,
        transformOrigin: '50% 50%',
      })
      gsap.set('.wtm-map-canvas', {
        scale: 1,
        transformOrigin: '64% 49%',
      })
      gsap.set('.wtm-scroll-progress', {
        scaleX: 0.08,
        transformOrigin: 'left center',
      })

      gsap.to('.wtm-origin-pulse', {
        scale: 1.55,
        opacity: 0,
        transformOrigin: '50% 50%',
        duration: 2.2,
        repeat: -1,
        ease: 'power1.out',
      })

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: 'top 64px',
          end: '+=150%',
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

      // Progress bar spans entire scroll timeline
      tl.to('.wtm-scroll-progress', { scaleX: 1, ease: 'none', duration: 1 }, 0)

      // Stage 1 -> 2: Camera settles & origin markers appear
      tl.to(
        '.wtm-map-canvas',
        { scale: 1.03, ease: 'none', duration: 0.35 },
        0
      )
      tl.to(
        '.wtm-origin-marker',
        {
          opacity: 1,
          scale: 1,
          stagger: 0.04,
          duration: 0.22,
          ease: 'power2.out',
        },
        0.12
      )

      // Stage 3: Street routes converge toward Central Plaza
      tl.to(
        '.wtm-map-canvas',
        { scale: 1.07, ease: 'power1.inOut', duration: 0.45 },
        0.35
      )
      routes.forEach((path, i) => {
        tl.to(
          path,
          {
            strokeDashoffset: 0,
            duration: 0.35,
            ease: 'power1.inOut',
          },
          0.32 + i * 0.03
        )
      })

      // Stage 4: Central meeting point locks in & nearby venues appear
      tl.to(
        '.wtm-meeting-target',
        {
          opacity: 1,
          scale: 1,
          duration: 0.22,
          ease: 'back.out(1.4)',
        },
        0.68
      )
      tl.to(
        '.wtm-venue-marker',
        {
          opacity: 1,
          y: 0,
          scale: 1,
          stagger: 0.04,
          duration: 0.16,
          ease: 'power2.out',
        },
        0.78
      )
      // Brief hold at final state before unpinning into How It Works
      tl.to({}, { duration: 0.08 }, 0.92)

      ScrollTrigger.refresh()
    }, section)

    return () => {
      ctx.revert()
      ScrollTrigger.refresh()
    }
  }, [])

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-[calc(100svh-4rem)] items-center overflow-hidden border-b border-border bg-background"
    >
      <LivingUrbanMap />

      {/* Editorial readability scrim over urban cartography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/94 via-background/82 to-background/68 lg:bg-gradient-to-r lg:from-background/96 lg:via-background/84 lg:to-background/20"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="max-w-2xl">
          <p className="wtm-hero-stagger font-mono text-xs uppercase tracking-[0.2em] text-accent">
            Geospatial Coordination
          </p>

          <h1 className="wtm-hero-stagger mt-4 font-heading text-[2.75rem] font-bold leading-[0.94] tracking-[-0.035em] text-foreground sm:text-6xl lg:text-[4.5rem] xl:text-[5rem]">
            Different
            <br />
            starting points.
            <br />
            <span className="text-accent">One place</span> to meet.
          </h1>

          <p className="wtm-hero-stagger mt-6 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
            Stop trading neighbourhoods in group chats. Open a private room,
            share where everyone is starting from, and locate a fair midpoint
            with real venues nearby.
          </p>

          <div className="wtm-hero-stagger mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Find a Meeting Point
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center rounded-md border border-border bg-background/90 px-6 py-3.5 text-sm font-medium text-foreground transition-colors hover:border-foreground/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              See How It Works
            </a>
          </div>

          <div className="wtm-hero-stagger mt-10 max-w-md border-t border-border/80 pt-4">
            <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              <span ref={stageLabelRef}>{SCROLL_STAGES[0]}</span>
              <span className="inline-flex items-center gap-1 text-foreground/75">
                Scroll
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-2 h-0.5 w-full overflow-hidden bg-border/60">
              <div className="wtm-scroll-progress h-full w-full bg-accent" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
