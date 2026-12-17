'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight } from 'lucide-react'
import { LivingUrbanMap } from './LivingUrbanMap'

gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current
    const pinEl = pinRef.current
    if (!section || !pinEl) return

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

        const routes = gsap.utils.toArray<SVGPathElement>('.wtm-urban-route')
        const routeLengths = routes.map((path) => path.getTotalLength())
        routes.forEach((path, i) => {
          const len = routeLengths[i]
          gsap.set(path, {
            strokeDasharray: len,
            strokeDashoffset: len,
          })
        })

        gsap.set('.wtm-hero-reveal', {
          opacity: 0,
          y: 18,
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
            transformOrigin: '54% 46%',
          })

          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: pinEl,
              start: 'top top',
              end: '+=130%',
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              refreshPriority: 2,
            },
          })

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
            0.08
          )

          routes.forEach((path, i) => {
            tl.to(
              path,
              { strokeDashoffset: 0, duration: 0.36, ease: 'power1.inOut' },
              0.26 + i * 0.03
            )
          })

          // Reveal headline, subtitle, and CTAs progressively as routes converge
          tl.to(
            '.wtm-hero-reveal',
            { opacity: 1, y: 0, duration: 0.42, ease: 'power1.out' },
            0.28
          )

          tl.to(
            '.wtm-meeting-target',
            { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(1.4)' },
            0.66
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
          const mobileTl = gsap.timeline({
            scrollTrigger: {
              trigger: pinEl,
              start: 'top top',
              end: 'bottom 25%',
              scrub: 0.4,
              refreshPriority: 2,
            },
          })

          mobileTl.to(
            '.wtm-origin-marker',
            { opacity: 1, scale: 1, stagger: 0.05, duration: 0.22 },
            0.05
          )
          routes.forEach((path, i) => {
            mobileTl.to(
              path,
              { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' },
              0.24 + i * 0.03
            )
          })
          mobileTl.to(
            '.wtm-hero-reveal',
            { opacity: 1, y: 0, duration: 0.4, ease: 'power1.out' },
            0.25
          )
          mobileTl.to(
            '.wtm-meeting-target',
            { opacity: 1, scale: 1, duration: 0.2 },
            0.64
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
    <section ref={sectionRef} className="border-b border-border bg-background">
      <div
        ref={pinRef}
        className="relative flex min-h-[100svh] flex-col justify-end overflow-hidden bg-background"
      >
        {/* Full-section urban graph layer behind foreground content */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden opacity-90 dark:opacity-85"
        >
          <LivingUrbanMap />
          {/* Bottom-weighted editorial scrim: keeps upper graph open while ensuring bottom text contrast */}
          <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/60 via-40% to-transparent" />
        </div>

        {/* Bottom-anchored editorial headline, tagline, supporting text, and actions */}
        <div className="wtm-hero-reveal relative z-10 mx-auto w-full max-w-6xl px-4 pb-8 pt-28 sm:px-6 sm:pb-12 sm:pt-36 lg:px-8 lg:pb-14">
          <div className="max-w-3xl">
            <h1 className="font-serif text-[2.75rem] font-normal leading-[0.94] tracking-[-0.03em] text-foreground sm:text-6xl lg:text-[4.75rem]">
              WhereToMeet
              <span className="mt-1.5 block text-2xl leading-[1.08] tracking-[-0.015em] text-foreground/85 sm:text-4xl lg:text-[2.65rem]">
                Find the <span className="italic text-accent">fairest place</span> to meet.
              </span>
            </h1>

            <p className="mt-4 text-base font-medium leading-snug text-foreground/90 sm:text-lg lg:text-xl">
              Four friends. One fair table.
            </p>

            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Different starting points. One place to meet.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
              <Link
                href="/login"
                className="group inline-flex items-center justify-center gap-3 rounded-[2px] border border-foreground bg-foreground px-6 py-3.5 font-mono text-xs font-medium uppercase tracking-[0.14em] text-background transition-colors duration-200 hover:border-accent hover:bg-accent hover:text-accent-foreground active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>Find a Meeting Point</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>

              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-[2px] border border-foreground/35 bg-background/75 px-6 py-3.5 font-mono text-xs font-medium uppercase tracking-[0.14em] text-foreground transition-colors duration-200 hover:border-foreground hover:bg-background active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                See How It Works
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
