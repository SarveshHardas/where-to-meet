'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

interface WorkflowStep {
  number: string
  title: string
  summary: string
  detail: string
}

const STEPS: WorkflowStep[] = [
  {
    number: '01',
    title: 'Create a room',
    summary:
      'One person opens a private meeting room and shares a short room PIN or invitation link with the group.',
    detail: 'PRIVATE ROOM · PIN OR INVITE LINK',
  },
  {
    number: '02',
    title: 'Share locations',
    summary:
      'Each participant explicitly chooses when to share their starting location. A geographically fair midpoint is computed from everyone in the room.',
    detail: 'EXPLICIT CONSENT · BALANCED MIDPOINT',
  },
  {
    number: '03',
    title: 'Meet somewhere fair',
    summary:
      "Review nearby cafes, parks, or transit-friendly spots around the centre, compare each person's distance, and agree on one destination.",
    detail: 'NEARBY VENUES · DISTANCE COMPARISON',
  },
]

export function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const activeStepRef = useRef<HTMLSpanElement>(null)

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current
    const stageEl = stageRef.current
    const pinEl = pinRef.current
    if (!section || !stageEl || !pinEl) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (reducedMotion) return

    let lastStep = -1
    const mm = gsap.matchMedia()

    mm.add(
      {
        isDesktop: '(min-width: 1024px)',
        isTablet: '(min-width: 640px) and (max-width: 1023px)',
        isMobile: '(max-width: 639px)',
      },
      (context) => {
        const { isDesktop, isTablet } = context.conditions ?? {
          isDesktop: false,
          isTablet: false,
        }

        const dx = isDesktop ? 30 : isTablet ? 22 : 14
        const dy = isDesktop ? 20 : isTablet ? 16 : 14
        const endDistance = isDesktop ? '+=300%' : '+=240%'

        // 1. Section entrance: scales smoothly to 100% as it enters the viewport
        gsap.fromTo(
          stageEl,
          { scale: 0.93 },
          {
            scale: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: section,
              start: 'top bottom',
              end: 'top 50%',
              scrub: true,
              invalidateOnRefresh: true,
              refreshPriority: 1,
            },
          }
        )

        const cards = gsap.utils.toArray<HTMLElement>('.wtm-wf-card')
        if (cards.length === 0) return

        // All cards begin hidden off-stage in the lower-left
        cards.forEach((card) => {
          gsap.set(card, {
            x: `-${dx}vw`,
            y: `${dy}vh`,
            scale: 0.78,
            opacity: 0,
          })
        })

        gsap.set('.wtm-wf-progress', {
          scaleX: 0,
          transformOrigin: 'left center',
        })

        gsap.set('#wtm-landing-navbar', {
          autoAlpha: 0,
          y: -16,
          pointerEvents: 'none',
        })

        // 2. Pin Workflow section below the 64px fixed navbar and scrub 3 distinct sequential phases
        const showNavbar = () => {
          gsap.to('#wtm-landing-navbar', {
            autoAlpha: 1,
            y: 0,
            pointerEvents: 'auto',
            duration: 0.35,
            ease: 'power2.out',
            overwrite: 'auto',
          })
        }

        const hideNavbar = () => {
          gsap.to('#wtm-landing-navbar', {
            autoAlpha: 0,
            y: -16,
            pointerEvents: 'none',
            duration: 0.28,
            ease: 'power2.in',
            overwrite: 'auto',
          })
        }

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: pinEl,
            start: 'top 64px',
            end: endDistance,
            pin: true,
            pinSpacing: true,
            scrub: 0.6,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            refreshPriority: 1,
            onEnter: showNavbar,
            onEnterBack: showNavbar,
            onLeaveBack: hideNavbar,
            onUpdate: (self) => {
              const p = self.progress
              const stepIdx = p < 1 / 3 ? 1 : p < 2 / 3 ? 2 : 3
              if (stepIdx !== lastStep && activeStepRef.current) {
                lastStep = stepIdx
                activeStepRef.current.textContent = `0${stepIdx} / 03`
              }
            },
          },
        })

        tl.to('.wtm-wf-progress', { scaleX: 1, ease: 'none', duration: 3 }, 0)

        cards.forEach((card, index) => {
          // Strict 1.0-unit phase per card: no overlap, full central readability
          const phaseStart = index * 1.0

          tl.to(
            card,
            {
              keyframes: [
                {
                  x: `-${dx * 0.36}vw`,
                  y: `${dy * 0.12}vh`,
                  scale: 0.94,
                  opacity: 1,
                  duration: 0.24,
                  ease: 'power2.out',
                },
                {
                  x: '0vw',
                  y: '0vh',
                  scale: 1,
                  opacity: 1,
                  duration: 0.16,
                  ease: 'power1.out',
                },
                // Readable central hold (40% of this card's phase)
                {
                  x: `${dx * 0.03}vw`,
                  y: `-${dy * 0.02}vh`,
                  scale: 1,
                  opacity: 1,
                  duration: 0.28,
                  ease: 'none',
                },
                {
                  x: `${dx * 0.38}vw`,
                  y: `-${dy * 0.14}vh`,
                  scale: 0.92,
                  opacity: 0.85,
                  duration: 0.14,
                  ease: 'power1.in',
                },
                {
                  x: `${dx}vw`,
                  y: `-${dy}vh`,
                  scale: 0.78,
                  opacity: 0,
                  duration: 0.18,
                  ease: 'power2.in',
                },
              ],
            },
            phaseStart
          )
        })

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
      id="how-it-works"
      ref={sectionRef}
      className="relative z-10 overflow-x-clip border-b border-[#2a2e2b] bg-[#111312] text-[#edeae4]"
    >
      <div ref={pinRef}>
        <div
          ref={stageRef}
          className="relative flex min-h-[calc(100svh-4rem)] origin-center flex-col justify-between px-4 py-6 will-change-transform sm:px-6 sm:py-10 lg:px-8 lg:py-12"
        >
          {/* Editorial Section Header */}
          <div className="mx-auto w-full max-w-6xl">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2a2e2b] pb-4 sm:pb-5">
              <div className="max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#e06b43]">
                  Workflow
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal tracking-[-0.02em] text-[#edeae4] sm:text-4xl lg:text-5xl">
                  Three steps from scattered pins to one table.
                </h2>
              </div>

              <div className="font-mono text-xs text-[#9b9890]">
                <span ref={activeStepRef}>01 / 03</span>
              </div>
            </div>
          </div>

          {/* Central Floating Stage */}
          <div className="relative mx-auto my-auto flex w-full max-w-6xl flex-1 items-center justify-center py-4 sm:py-8">
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 420"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-30"
            >
              <path
                d="M 80 390 C 380 370, 420 215, 600 210 C 780 205, 820 50, 1120 30"
                fill="none"
                stroke="#2a2e2b"
                strokeWidth="1.25"
                strokeDasharray="4 6"
              />
            </svg>

            {/* Animated Sequential Cards */}
            <div className="relative h-[300px] w-full sm:h-[320px] motion-reduce:hidden">
              {STEPS.map((step) => (
                <article
                  key={step.number}
                  className="wtm-wf-card absolute top-1/2 left-1/2 w-[calc(100%-0.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 rounded-[28px] rounded-tl-[8px] border border-[#2a2e2b] bg-[#191c1a] p-6 sm:p-9"
                >
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-12 sm:gap-7">
                    {/* Separated Editorial Step Index */}
                    <div className="flex items-baseline justify-between border-b border-[#2a2e2b] pb-3 sm:col-span-3 sm:flex-col sm:justify-between sm:border-r sm:border-b-0 sm:pr-6 sm:pb-0">
                      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9b9890]">
                        Step
                      </span>
                      <span className="font-serif text-4xl leading-none text-[#e06b43] sm:mt-2 sm:text-6xl">
                        {step.number}
                      </span>
                    </div>

                    {/* Main Content & Separated Metadata */}
                    <div className="sm:col-span-9">
                      <h3 className="font-serif text-2xl font-normal tracking-[-0.015em] text-[#edeae4] sm:text-3xl">
                        {step.title}
                      </h3>

                      <p className="mt-3 text-sm leading-relaxed text-[#9b9890] sm:text-base">
                        {step.summary}
                      </p>

                      <p className="mt-5 border-t border-[#2a2e2b] pt-3.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9b9890]">
                        {step.detail}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Reduced-Motion Fallback: Static 3-step editorial grid */}
            <ol className="hidden w-full grid-cols-1 gap-6 motion-reduce:grid lg:grid-cols-3">
              {STEPS.map((step) => (
                <li
                  key={step.number}
                  className="rounded-[24px] rounded-tl-[8px] border border-[#2a2e2b] bg-[#191c1a] p-6"
                >
                  <div className="flex items-baseline justify-between border-b border-[#2a2e2b] pb-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9b9890]">
                      Step
                    </span>
                    <span className="font-serif text-3xl leading-none text-[#e06b43]">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-4 font-serif text-2xl font-normal text-[#edeae4]">
                    {step.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#9b9890]">
                    {step.summary}
                  </p>
                  <p className="mt-5 border-t border-[#2a2e2b] pt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9b9890]">
                    {step.detail}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {/* Bottom Hairline Scroll Progress */}
          <div className="mx-auto w-full max-w-6xl motion-reduce:hidden">
            <div className="h-px w-full overflow-hidden bg-[#2a2e2b]">
              <div className="wtm-wf-progress h-full w-full bg-[#e06b43]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
