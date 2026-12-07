'use client'

import { useEffect, useRef } from 'react'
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

const FEATURES = [
  {
    icon: Compass,
    title: 'Geographically fair meeting points',
    description:
      'Computes a balanced geographic centre across all participant coordinates using PostGIS spatial queries.',
  },
  {
    icon: Lock,
    title: 'Private rooms and invitation links',
    description:
      'Keep each meetup scoped to an invite-only room accessible via a direct link or short room PIN.',
  },
  {
    icon: MapPin,
    title: 'Explicit location sharing',
    description:
      'No silent background tracking. Participants choose when to share or update their starting location.',
  },
  {
    icon: Scale,
    title: 'Participant distance comparison',
    description:
      'See how far each person would travel to the midpoint so the final spot works for the whole group.',
  },
  {
    icon: Users,
    title: 'Nearby venue discovery',
    description:
      'Surface practical places to gather—cafes, restaurants, and parks—near the calculated centre.',
  },
  {
    icon: Radio,
    title: 'Real-time room collaboration',
    description:
      'Designed around live room updates so everyone sees new participants and midpoint shifts together.',
  },
]

export function FeaturesSection() {
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    if (reducedMotion) return

    const ctx = gsap.context(() => {
      gsap.from('.wtm-feature-item', {
        y: 16,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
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
      id="features"
      ref={sectionRef}
      className="border-b border-border bg-background py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
            Capabilities
          </p>
          <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Built around fairness, consent, and spatial clarity.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 border-t border-l border-border sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <div
                key={feature.title}
                className="wtm-feature-item border-r border-b border-border p-6 transition-colors hover:bg-surface/60"
              >
                <Icon
                  className="h-5 w-5 text-accent"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h3 className="mt-4 font-heading text-lg font-semibold tracking-tight text-foreground">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
