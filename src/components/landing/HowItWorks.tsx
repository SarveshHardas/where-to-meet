'use client'

import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const STEPS = [
  {
    number: '01',
    title: 'Create a room',
    summary:
      'One person opens a private meeting room and shares a short room PIN or invitation link with the group.',
    detail: 'Private room · PIN or invite link',
  },
  {
    number: '02',
    title: 'Share locations',
    summary:
      'Each participant explicitly chooses when to share their starting location. A geographically fair midpoint is computed from everyone in the room.',
    detail: 'Explicit consent · Balanced midpoint',
  },
  {
    number: '03',
    title: 'Meet somewhere fair',
    summary:
      'Review nearby cafes, parks, or transit-friendly spots around the centre, compare each person’s distance, and agree on one destination.',
    detail: 'Nearby venues · Distance comparison',
  },
]

export function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    if (reducedMotion) return

    const ctx = gsap.context(() => {
      gsap.from('.wtm-workflow-line', {
        scaleX: 0,
        transformOrigin: 'left center',
        duration: 0.85,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: section,
          start: 'top 78%',
          once: true,
        },
      })

      gsap.from('.wtm-workflow-step', {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.14,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: section,
          start: 'top 75%',
          once: true,
        },
      })
    }, section)

    return () => ctx.revert()
  }, [])

  return (
    <section
      id="how-it-works"
      ref={sectionRef}
      className="border-b border-border bg-background py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
            Workflow
          </p>
          <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Three steps from scattered pins to one table.
          </h2>
        </div>

        <div className="relative mt-12">
          <div
            aria-hidden="true"
            className="wtm-workflow-line absolute top-4 right-0 left-0 hidden h-px bg-border lg:block"
          />

          <ol className="grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-8">
            {STEPS.map((step) => (
              <li
                key={step.number}
                className="wtm-workflow-step relative border-l border-border pl-6 lg:border-l-0 lg:pl-0 lg:pt-10"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 -left-1.5 h-3 w-3 border border-accent bg-background lg:top-2.5 lg:left-0"
                />
                <div className="font-mono text-xs font-medium text-accent">
                  Step {step.number}
                </div>
                <h3 className="mt-2 font-heading text-xl font-semibold tracking-tight text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {step.summary}
                </p>
                <p className="mt-4 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  {step.detail}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
