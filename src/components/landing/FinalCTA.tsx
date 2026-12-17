'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ArrowRight } from 'lucide-react'

gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

interface FinalCTAProps {
  isAuthenticated?: boolean
}

export function FinalCTA({ isAuthenticated = false }: FinalCTAProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)

  const ctaHref = isAuthenticated
    ? '/rooms/create'
    : '/login?next=%2Frooms%2Fcreate'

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

        const endDistance = isDesktop ? '+=230%' : '+=185%'

        gsap.set('.wtm-door-leaf', {
          rotateY: 0,
          transformOrigin: 'left center',
        })
        gsap.set('.wtm-door-wall', {
          scale: 1,
          opacity: 1,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-door-cta', {
          opacity: 0,
          scale: 0.86,
          y: 16,
          transformOrigin: '50% 50%',
        })
        gsap.set('.wtm-door-light', {
          opacity: 0.15,
          scale: 0.85,
        })
        gsap.set('.wtm-door-shadow', {
          opacity: 0.6,
          scaleX: 0.3,
          transformOrigin: 'left center',
        })

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: pinEl,
            start: 'top 64px',
            end: endDistance,
            pin: true,
            pinSpacing: true,
            scrub: 0.65,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            refreshPriority: -2,
          },
        })

        // Phase 1: Instruction fades out as the door unlatches
        tl.to('.wtm-door-cue', { opacity: 0, y: -8, duration: 0.18 }, 0)

        // Phase 2: Hinged 3D door swings outward on its left hinge
        tl.to(
          '.wtm-door-leaf',
          {
            rotateY: isDesktop ? -108 : -96,
            duration: 0.52,
            ease: 'power2.inOut',
          },
          0.05
        )
        tl.to(
          '.wtm-door-shadow',
          {
            opacity: 0.15,
            scaleX: 1,
            duration: 0.52,
            ease: 'power2.inOut',
          },
          0.05
        )
        tl.to(
          '.wtm-door-light',
          {
            opacity: 0.9,
            scale: 1.15,
            duration: 0.55,
            ease: 'power1.out',
          },
          0.15
        )

        // Phase 3: Camera steps through the doorway into the room
        tl.to(
          '.wtm-door-wall',
          {
            scale: isDesktop ? 2.5 : 2.1,
            opacity: 0,
            duration: 0.45,
            ease: 'power2.in',
          },
          0.48
        )

        // Phase 4: Final CTA emerges from inside the room
        tl.to(
          '.wtm-door-cta',
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.42,
            ease: 'power2.out',
          },
          0.52
        )

        // Brief settle hold at destination
        tl.to({}, { duration: 0.08 }, 0.92)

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
      id="about"
      ref={sectionRef}
      className="relative z-10 overflow-x-clip border-b border-[#2a2e2b] bg-[#111312] text-[#edeae4]"
    >
      <div ref={pinRef}>
        <div className="relative flex min-h-[calc(100svh-4rem)] items-center justify-center overflow-hidden bg-[#111312]">
          {/* Interior Room Layer (behind the wall & revealed through the doorway) */}
          <div className="relative z-10 flex h-full w-full items-center justify-center px-4 py-16 sm:px-6 lg:px-8">
            {/* Warm interior architectural light wash */}
            <div
              aria-hidden="true"
              className="wtm-door-light pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(224,107,67,0.14),rgba(47,93,80,0.08)_42%,transparent_72%)]"
            />

            {/* Final CTA Content inside the room */}
            <div className="wtm-door-cta relative z-20 mx-auto max-w-2xl text-center">
              <div
                aria-hidden="true"
                className="mx-auto mb-8 h-px w-16 bg-[#e06b43]/70"
              />

              <h2 className="font-serif text-4xl font-normal leading-[1.02] tracking-[-0.025em] text-[#edeae4] sm:text-5xl lg:text-[3.75rem]">
                Skip the debate. Pick a fair place to meet.
              </h2>

              <p className="mx-auto mt-5 max-w-lg text-sm leading-relaxed text-[#9b9890] sm:text-base">
                WhereToMeet brings everyone’s starting point onto one shared
                map so no one consistently makes the longest trip.
              </p>

              <div className="mt-9 flex justify-center">
                <Link
                  href={ctaHref}
                  className="group inline-flex items-center justify-center gap-3 rounded-[2px] border border-[#edeae4] bg-[#edeae4] px-7 py-4 font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#111312] transition-colors duration-200 hover:border-[#e06b43] hover:bg-[#e06b43] hover:text-[#111312] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e06b43]"
                >
                  <span>Create Your First Room</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>
          </div>

          {/* Foreground Architectural Wall & Hinged 3D Doorway (hidden when reduced-motion) */}
          <div
            aria-hidden="true"
            className="wtm-door-wall pointer-events-none absolute inset-0 z-20 flex flex-col [perspective:1100px] lg:[perspective:1400px] motion-reduce:hidden"
          >
            {/* Top Wall Lintel */}
            <div className="flex-1 border-b border-[#252926] bg-[#161917]" />

            {/* Middle Band: Left Wall + Doorway Aperture + Right Wall */}
            <div className="flex items-stretch">
              <div className="flex-1 border-r border-[#252926] bg-[#161917]" />

              {/* Door Frame & Aperture */}
              <div className="relative h-[340px] w-[210px] shrink-0 border-[8px] border-[#252926] bg-transparent shadow-[inset_0_0_24px_rgba(0,0,0,0.65)] [transform-style:preserve-3d] sm:h-[420px] sm:w-[270px] sm:border-[10px] lg:h-[460px] lg:w-[300px]">
                {/* Floor threshold shadow */}
                <div className="wtm-door-shadow absolute inset-y-0 left-0 w-full bg-gradient-to-r from-black/55 to-transparent" />

                {/* Hinged 3D Door Leaf */}
                <div className="wtm-door-leaf relative h-full w-full border border-[#343935] bg-[#1d201e] shadow-[8px_0_32px_rgba(0,0,0,0.55)] [transform-style:preserve-3d]">
                  {/* Architectural recessed panels */}
                  <div className="flex h-full flex-col justify-between p-4 sm:p-6">
                    <div className="h-[44%] border border-[#2a2e2b] bg-[#191c1a]/80" />
                    <div className="h-[44%] border border-[#2a2e2b] bg-[#191c1a]/80" />
                  </div>

                  {/* Door Handle & Escutcheon */}
                  <div className="absolute top-1/2 right-3.5 flex -translate-y-1/2 items-center gap-1 sm:right-4">
                    <div className="h-8 w-2 rounded-[1px] border border-[#3d423e] bg-[#2a2e2b]" />
                    <div className="h-2.5 w-6 -ml-1 rounded-[1px] bg-[#e06b43]" />
                  </div>

                  {/* Visible 3D Door Thickness Edge */}
                  <div className="absolute top-0 right-0 h-full w-[10px] origin-right [transform:rotateY(90deg)] bg-[#2a2e2b]" />
                </div>
              </div>

              <div className="relative flex-1 border-l border-[#252926] bg-[#161917]">
                {/* Door instruction on desktop right wall */}
                <div className="wtm-door-cue hidden h-full items-center pl-8 lg:flex">
                  <div className="flex items-center gap-3">
                    <span className="h-px w-8 bg-[#e06b43]/70" />
                    <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#9b9890]">
                      Scroll to open the door
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Wall / Threshold & Mobile Instruction */}
            <div className="relative flex-1 border-t border-[#252926] bg-[#161917]">
              <div className="wtm-door-cue flex justify-center pt-6 lg:hidden">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#9b9890]">
                  Scroll to open the door
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
