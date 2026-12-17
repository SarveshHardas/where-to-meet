'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  Compass,
  Lock,
  MapPin,
  Radio,
  Scale,
  Users,
} from 'lucide-react'

gsap.registerPlugin(ScrollTrigger)

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

const FEATURES = [
  {
    number: '01',
    tag: 'Spatial Math',
    icon: Compass,
    title: 'Geographically fair meeting points',
    description:
      'Computes a balanced geographic centre across all participant coordinates using PostGIS spatial queries.',
  },
  {
    number: '02',
    tag: 'Access Control',
    icon: Lock,
    title: 'Private rooms and invitation links',
    description:
      'Keep each meetup scoped to an invite-only room accessible via a direct link or short room PIN.',
  },
  {
    number: '03',
    tag: 'User Consent',
    icon: MapPin,
    title: 'Explicit location sharing',
    description:
      'No silent background tracking. Participants choose when to share or update their starting location.',
  },
  {
    number: '04',
    tag: 'Fairness Audit',
    icon: Scale,
    title: 'Participant distance comparison',
    description:
      'See how far each person would travel to the midpoint so the final spot works for the whole group.',
  },
  {
    number: '05',
    tag: 'Local Places',
    icon: Users,
    title: 'Nearby venue discovery',
    description:
      'Surface practical places to gather—cafes, restaurants, and parks—near the calculated centre.',
  },
  {
    number: '06',
    tag: 'Live Sync',
    icon: Radio,
    title: 'Real-time room collaboration',
    description:
      'Designed around live room updates so everyone sees new participants and midpoint shifts together.',
  },
]

export function FeaturesSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const pinRef = useRef<HTMLDivElement>(null)
  const tiltRefs = useRef<(HTMLDivElement | null)[]>([])
  const activeCardRef = useRef(0)
  const [activeCard, setActiveCard] = useState(0)

  useIsomorphicLayoutEffect(() => {
    const section = sectionRef.current
    const pinEl = pinRef.current
    if (!section || !pinEl) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    if (reducedMotion) return

    let lastIdx = 0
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

        const stepX = isDesktop ? 16 : isTablet ? 12 : 7
        const stepY = isDesktop ? 14 : isTablet ? 10 : 7
        const stepZ = isDesktop ? 46 : isTablet ? 34 : 24
        const dismissX = isDesktop ? -680 : isTablet ? -520 : -340
        const endDistance = isDesktop ? '+=340%' : '+=260%'

        const cards = gsap.utils.toArray<HTMLElement>('.wtm-cap-card')
        if (cards.length === 0) return

        // Initial 3D deck arrangement
        cards.forEach((card, i) => {
          gsap.set(card, {
            xPercent: -50,
            yPercent: -50,
            x: i * stepX,
            y: i * stepY,
            z: -i * stepZ,
            scale: 1 - i * 0.032,
            rotateY: i * -1.4,
            rotateZ: 0,
            opacity: 1,
            zIndex: (cards.length - i) * 10,
            transformOrigin: '50% 50%',
          })
        })

        gsap.set('.wtm-cap-progress', {
          scaleX: 1 / cards.length,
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
            refreshPriority: -1,
            onUpdate: (self) => {
              const nextIdx = Math.min(
                cards.length - 1,
                Math.floor(self.progress * cards.length)
              )
              if (nextIdx !== lastIdx) {
                lastIdx = nextIdx
                activeCardRef.current = nextIdx
                setActiveCard(nextIdx)
                // Reset tilt on cards that are no longer at the front
                tiltRefs.current.forEach((el, idx) => {
                  if (el && idx !== nextIdx) {
                    gsap.to(el, {
                      rotateX: 0,
                      rotateY: 0,
                      z: 0,
                      duration: 0.35,
                      ease: 'power2.out',
                    })
                  }
                })
              }
            },
          },
        })

        tl.to(
          '.wtm-cap-progress',
          { scaleX: 1, ease: 'none', duration: cards.length },
          0
        )

        // Sequential dismissal: each card holds briefly at front, then deals left in 3D while underlying deck steps forward
        cards.forEach((card, k) => {
          const phaseStart = k * 1.0
          const dismissStart = phaseStart + 0.38
          const dismissDur = 0.56

          tl.to(
            card,
            {
              x: dismissX,
              y: -22,
              z: 60,
              rotateY: isDesktop ? -22 : -14,
              rotateZ: isDesktop ? -5 : -3,
              scale: 0.9,
              opacity: 0,
              duration: dismissDur,
              ease: 'power2.inOut',
            },
            dismissStart
          )

          // Reorganize remaining cards behind k one slot forward
          for (let j = k + 1; j < cards.length; j += 1) {
            const newDepth = j - (k + 1)
            tl.to(
              cards[j],
              {
                x: newDepth * stepX,
                y: newDepth * stepY,
                z: -newDepth * stepZ,
                scale: 1 - newDepth * 0.032,
                rotateY: newDepth * -1.4,
                duration: dismissDur,
                ease: 'power2.out',
              },
              dismissStart
            )
          }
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

  function handlePointerMove(
    e: React.PointerEvent<HTMLDivElement>,
    idx: number
  ) {
    if (e.pointerType !== 'mouse') return
    if (idx !== activeCardRef.current) return
    const target = tiltRefs.current[idx]
    if (!target) return

    const rect = e.currentTarget.getBoundingClientRect()
    const relX = (e.clientX - rect.left) / rect.width - 0.5
    const relY = (e.clientY - rect.top) / rect.height - 0.5

    gsap.to(target, {
      rotateY: relX * 10,
      rotateX: -relY * 8,
      z: 14,
      duration: 0.35,
      ease: 'power2.out',
      overwrite: 'auto',
    })
  }

  function handlePointerLeave(idx: number) {
    const target = tiltRefs.current[idx]
    if (!target) return
    gsap.to(target, {
      rotateX: 0,
      rotateY: 0,
      z: 0,
      duration: 0.5,
      ease: 'power2.out',
      overwrite: 'auto',
    })
  }

  return (
    <section
      id="features"
      ref={sectionRef}
      className="relative z-10 overflow-x-clip border-b border-[#2a2e2b] bg-[#111312] text-[#edeae4]"
    >
      <div ref={pinRef}>
        <div className="flex min-h-[calc(100svh-4rem)] flex-col justify-between px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
          {/* Editorial Header */}
          <div className="mx-auto w-full max-w-6xl">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2a2e2b] pb-4 sm:pb-5">
              <div className="max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#e06b43]">
                  Capabilities
                </p>
                <h2 className="mt-2 font-serif text-2xl font-normal tracking-[-0.02em] text-[#edeae4] sm:text-4xl lg:text-5xl">
                  Built around fairness, consent, and spatial clarity.
                </h2>
              </div>

              <div className="font-mono text-xs text-[#9b9890]">
                <span>0{activeCard + 1} / 06</span>
              </div>
            </div>
          </div>

          {/* 3D Stacked Card Deck Stage */}
          <div className="relative mx-auto my-auto flex w-full max-w-6xl flex-1 items-center justify-center py-8">
            <div className="relative h-[320px] w-full [perspective:1100px] sm:h-[360px] lg:[perspective:1400px] motion-reduce:hidden">
              {FEATURES.map((feature, idx) => {
                const Icon = feature.icon
                const isFront = idx === activeCard
                return (
                  <div
                    key={feature.title}
                    onPointerMove={(e) => handlePointerMove(e, idx)}
                    onPointerLeave={() => handlePointerLeave(idx)}
                    className="wtm-cap-card absolute top-1/2 left-1/2 w-[calc(100%-2.5rem)] max-w-lg [transform-style:preserve-3d] sm:max-w-xl"
                  >
                    <div
                      ref={(el) => {
                        tiltRefs.current[idx] = el
                      }}
                      className={`relative rounded-[22px] rounded-tl-[6px] border p-6 transition-colors duration-300 [transform-style:preserve-3d] sm:p-9 ${
                        isFront
                          ? 'border-[#3d423e] bg-[#191c1a] shadow-[0_28px_56px_-18px_rgba(0,0,0,0.7)]'
                          : 'border-[#252926] bg-[#151816] shadow-[0_18px_36px_-18px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      {/* Elevated 3D inner layer for pointer depth */}
                      <div className="[transform:translateZ(24px)]">
                        <div className="flex items-center justify-between border-b border-[#2a2e2b] pb-4">
                          <div className="inline-flex items-center gap-3">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#2a2e2b] bg-[#111312]">
                              <Icon
                                className="h-4 w-4 text-[#e06b43]"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </span>
                            <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9b9890]">
                              {feature.tag}
                            </span>
                          </div>

                          <span className="font-mono text-xs font-medium text-[#e06b43]">
                            {feature.number}
                          </span>
                        </div>

                        <h3 className="mt-6 font-serif text-2xl font-normal tracking-[-0.015em] text-[#edeae4] sm:text-3xl">
                          {feature.title}
                        </h3>

                        <p className="mt-3.5 text-sm leading-relaxed text-[#9b9890] sm:text-base">
                          {feature.description}
                        </p>

                        <div className="mt-6 flex items-center justify-between border-t border-[#2a2e2b] pt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-[#9b9890]">
                          <span>WhereToMeet · Capability {feature.number}</span>
                          <span className="text-[#e06b43]">
                            {idx < FEATURES.length - 1
                              ? 'Scroll to deal →'
                              : 'Final capability'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Reduced-Motion Fallback: Clean Static 6-Card Grid */}
            <div className="hidden w-full grid-cols-1 gap-4 motion-reduce:grid sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon
                return (
                  <div
                    key={feature.title}
                    className="rounded-[18px] rounded-tl-[6px] border border-[#2a2e2b] bg-[#191c1a] p-6"
                  >
                    <Icon
                      className="h-5 w-5 text-[#e06b43]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h3 className="mt-4 font-serif text-xl font-normal text-[#edeae4]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#9b9890]">
                      {feature.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Bottom Hairline Deck Progress */}
          <div className="mx-auto w-full max-w-6xl motion-reduce:hidden">
            <div className="h-px w-full overflow-hidden bg-[#2a2e2b]">
              <div className="wtm-cap-progress h-full w-full bg-[#e06b43]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
