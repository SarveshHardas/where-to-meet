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
          opacity: 0.65,
          scaleX: 0.25,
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

        // Instruction fades out immediately as scrolling begins
        tl.to('.wtm-door-cue', { opacity: 0, y: -6, duration: 0.14 }, 0)

        // Synchronized Track A: Hinged 3D door swings outward from t = 0.04
        tl.to(
          '.wtm-door-leaf',
          {
            rotateY: isDesktop ? -112 : -102,
            duration: 0.66,
            ease: 'power1.inOut',
          },
          0.04
        )
        tl.to(
          '.wtm-door-shadow',
          {
            opacity: 0.12,
            scaleX: 1,
            duration: 0.66,
            ease: 'power1.inOut',
          },
          0.04
        )

        // Synchronized Track B: Camera moves forward simultaneously from t = 0.04, accelerating through threshold
        tl.to(
          '.wtm-door-wall',
          {
            scale: isDesktop ? 2.65 : 2.2,
            duration: 0.78,
            ease: 'power2.in',
          },
          0.04
        )
        tl.to(
          '.wtm-door-wall',
          {
            opacity: 0,
            duration: 0.24,
            ease: 'power1.in',
          },
          0.58
        )

        // Interior warm light & CTA emerge naturally as camera crosses the threshold
        tl.to(
          '.wtm-door-light',
          {
            opacity: 0.9,
            scale: 1.15,
            duration: 0.6,
            ease: 'power1.out',
          },
          0.18
        )
        tl.to(
          '.wtm-door-cta',
          {
            opacity: 1,
            scale: 1,
            y: 0,
            duration: 0.44,
            ease: 'power2.out',
          },
          0.44
        )

        // Brief settle hold at destination
        tl.to({}, { duration: 0.1 }, 0.9)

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
          {/* Interior Room Layer (revealed through the doorway — CTA preserved unchanged) */}
          <div className="relative z-10 flex h-full w-full items-center justify-center px-4 py-16 sm:px-6 lg:px-8">
            <div
              aria-hidden="true"
              className="wtm-door-light pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(224,107,67,0.14),rgba(47,93,80,0.08)_42%,transparent_72%)]"
            />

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

          {/* Foreground Furnished Interior Wall & Realistic Architectural Doorway */}
          <div
            aria-hidden="true"
            className="wtm-door-wall pointer-events-none absolute inset-0 z-20 flex flex-col [perspective:1100px] lg:[perspective:1400px] motion-reduce:hidden"
          >
            {/* Upper Plaster Wall with subtle ambient sconce wash */}
            <div className="relative flex-1 bg-[linear-gradient(180deg,#151816_0%,#191c1a_100%)]">
              {/* Warm architectural ceiling/sconce falloff */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_80%_at_26%_95%,rgba(224,180,130,0.08),transparent_65%)]" />
            </div>

            {/* Middle Band: Left Wall (Artwork + Sconce) + Doorway + Right Wall (Plant + Cue) */}
            <div className="flex items-stretch">
              {/* Left Interior Wall */}
              <div className="relative flex-1 bg-[linear-gradient(180deg,#191c1a_0%,#171a18_100%)]">
                {/* Architectural Wall Sconce + Warm Light Cone */}
                <div className="hidden sm:block">
                  <div className="absolute top-6 right-16 flex flex-col items-center lg:right-24">
                    <div className="h-5 w-3 rounded-t-[2px] border border-[#3d3832] bg-[#2a2520]" />
                    <div className="h-1.5 w-5 rounded-b-[2px] bg-[#b8895c]" />
                    <div className="mt-1 h-28 w-24 rounded-full bg-[radial-gradient(circle_at_50%_0%,rgba(224,175,120,0.14),transparent_70%)]" />
                  </div>

                  {/* Framed Editorial Wall Artwork */}
                  <div className="absolute top-1/2 right-12 -translate-y-1/2 shadow-[0_18px_32px_rgba(0,0,0,0.55)] lg:right-20">
                    <div className="border-[5px] border-[#2c251f] bg-[#e9e4d8] p-2.5">
                      <svg
                        viewBox="0 0 80 104"
                        className="h-24 w-20 sm:h-28 sm:w-22 lg:h-32 lg:w-24"
                      >
                        <rect width="80" height="104" fill="#f3efe6" />
                        <circle
                          cx="40"
                          cy="52"
                          r="24"
                          fill="none"
                          stroke="#2f5d50"
                          strokeWidth="1.2"
                          strokeOpacity="0.65"
                        />
                        <path
                          d="M 14 78 Q 38 48 66 28"
                          fill="none"
                          stroke="#c4502a"
                          strokeWidth="1.6"
                        />
                        <circle cx="40" cy="52" r="3" fill="#c4502a" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Left wall baseboard/skirting */}
                <div className="absolute right-0 bottom-0 left-0 h-3 border-t border-[#2a2d2a] bg-[#121413]" />
              </div>

              {/* Door Frame, Moulding & Aperture */}
              <div className="relative h-[340px] w-[206px] shrink-0 border-x-[10px] border-t-[10px] border-[#272320] bg-transparent shadow-[inset_0_4px_24px_rgba(0,0,0,0.75),0_0_0_1px_#121110] [transform-style:preserve-3d] sm:h-[420px] sm:w-[266px] sm:border-x-[12px] sm:border-t-[12px] lg:h-[465px] lg:w-[296px]">
                {/* Inner stepped door jamb moulding */}
                <div className="pointer-events-none absolute inset-0 border border-[#3a342e]/60" />

                {/* Coordinated floor/threshold shadow */}
                <div className="wtm-door-shadow absolute inset-y-0 left-0 w-full bg-gradient-to-r from-black/65 via-black/30 to-transparent" />

                {/* Realistic Hinged Walnut Architectural Door Leaf */}
                <div className="wtm-door-leaf relative h-full w-full border border-[#3b322b] bg-[linear-gradient(105deg,#2a231d_0%,#221c17_52%,#1b1612_100%)] shadow-[10px_0_32px_rgba(0,0,0,0.6)] [transform-style:preserve-3d]">
                  {/* Subtle vertical wood-grain texture */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-25"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(90deg, rgba(255,245,230,0.03) 0px, rgba(255,245,230,0.03) 1px, transparent 1px, transparent 6px)',
                    }}
                  />

                  {/* Architectural Shaker Stiles & Recessed Panels */}
                  <div className="relative flex h-full flex-col justify-between p-4 sm:p-5">
                    <div className="h-[46%] border border-[#14100d] bg-[#211b16] shadow-[inset_0_2px_8px_rgba(0,0,0,0.55),0_1px_0_rgba(255,240,220,0.06)]" />
                    <div className="h-[44%] border border-[#14100d] bg-[#211b16] shadow-[inset_0_2px_8px_rgba(0,0,0,0.55),0_1px_0_rgba(255,240,220,0.06)]" />
                  </div>

                  {/* Brushed Brass Hinges (Left Edge) */}
                  <div className="absolute top-12 left-0 h-6 w-1.5 rounded-r-[1px] bg-gradient-to-b from-[#b8895c] to-[#7c5936]" />
                  <div className="absolute bottom-14 left-0 h-6 w-1.5 rounded-r-[1px] bg-gradient-to-b from-[#b8895c] to-[#7c5936]" />

                  {/* Realistic Brushed-Brass Lever Handle & Escutcheon */}
                  <div className="absolute top-[52%] right-3.5 flex -translate-y-1/2 items-center sm:right-4">
                    <div className="flex h-10 w-3 flex-col items-center justify-between rounded-[2px] border border-[#6b4e31] bg-gradient-to-b from-[#c7996b] to-[#87623d] py-1.5 shadow-[0_2px_6px_rgba(0,0,0,0.5)]">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#deb487]" />
                      <span className="h-1.5 w-0.5 rounded-full bg-[#2a1f16]" />
                    </div>
                    <div className="-ml-2.5 h-2 w-7 rounded-[2px] bg-gradient-to-b from-[#e0b88c] to-[#9b7148] shadow-[0_2px_5px_rgba(0,0,0,0.5)]" />
                  </div>

                  {/* Physical 3D Door Edge Thickness */}
                  <div className="absolute top-0 right-0 h-full w-[12px] origin-right [transform:rotateY(90deg)] bg-[#2b231d]" />
                </div>
              </div>

              {/* Right Interior Wall */}
              <div className="relative flex-1 bg-[linear-gradient(180deg,#191c1a_0%,#171a18_100%)]">
                {/* Door instruction */}
                <div className="wtm-door-cue hidden h-full items-center pl-8 lg:flex">
                  <div className="flex items-center gap-3">
                    <span className="h-px w-8 bg-[#e06b43]/70" />
                    <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#9b9890]">
                      Scroll to open the door
                    </span>
                  </div>
                </div>

                {/* Potted Indoor Plant resting on the right skirting/floor */}
                <div className="hidden sm:block">
                  <div className="absolute bottom-2.5 left-6 flex flex-col items-center lg:left-10">
                    {/* Botanical foliage SVG */}
                    <svg
                      viewBox="0 0 80 88"
                      className="-mb-2 h-20 w-18 drop-shadow-[0_6px_12px_rgba(0,0,0,0.5)] lg:h-24 lg:w-20"
                    >
                      <path
                        d="M 40 82 C 38 62, 26 42, 14 26 C 24 34, 34 48, 40 68 Z"
                        fill="#264b40"
                      />
                      <path
                        d="M 40 82 C 42 58, 54 38, 68 22 C 58 34, 48 50, 42 68 Z"
                        fill="#2f5d50"
                      />
                      <path
                        d="M 40 84 C 39 54, 36 30, 40 10 C 44 30, 43 54, 42 84 Z"
                        fill="#3b7262"
                      />
                      <path
                        d="M 40 76 C 32 60, 20 52, 8 46 C 20 54, 30 64, 38 78 Z"
                        fill="#1e3d34"
                      />
                      <path
                        d="M 41 76 C 50 60, 62 52, 72 46 C 60 54, 50 64, 42 78 Z"
                        fill="#264b40"
                      />
                    </svg>
                    {/* Matte terracotta/stone ceramic planter */}
                    <div className="h-2 w-12 rounded-t-[2px] bg-[#8f442a]" />
                    <div className="h-10 w-10 rounded-b-[4px] bg-[linear-gradient(90deg,#7c3a23_0%,#9a4a2e_45%,#662e1b_100%)] shadow-[0_8px_16px_rgba(0,0,0,0.55)]" />
                  </div>
                </div>

                {/* Right wall baseboard/skirting */}
                <div className="absolute right-0 bottom-0 left-0 h-3 border-t border-[#2a2d2a] bg-[#121413]" />
              </div>
            </div>

            {/* Lower Architectural Timber/Stone Floor & Threshold */}
            <div className="relative flex-1 border-t border-[#262926] bg-[linear-gradient(180deg,#151716_0%,#0f1110_100%)]">
              <div className="mx-auto h-2 w-[206px] bg-[#2a231d] sm:w-[266px] lg:w-[296px]" />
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
