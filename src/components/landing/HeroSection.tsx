'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { ArrowRight } from 'lucide-react'
import { GeoMesh } from './GeoMesh'

export function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (reducedMotion) return

    const ctx = gsap.context(() => {
      gsap.from('.wtm-hero-stagger', {
        y: 18,
        opacity: 0,
        duration: 0.7,
        stagger: 0.09,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      })
    }, section)

    return () => ctx.revert()
  }, [])

  return (
    <section
      ref={sectionRef}
      className="bg-survey-grid border-b border-border"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-24">
        <div className="lg:col-span-6">
          <p className="wtm-hero-stagger font-mono text-xs uppercase tracking-[0.18em] text-accent">
            Geospatial Coordination
          </p>

          <h1 className="wtm-hero-stagger mt-4 font-heading text-4xl font-semibold leading-[1.06] tracking-tight text-foreground sm:text-5xl lg:text-[3.5rem]">
            Different starting points. One place to meet.
          </h1>

          <p className="wtm-hero-stagger mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Stop trading neighbourhoods in group chats. Open a private room,
            share where everyone is starting from, and locate a fair midpoint
            with real venues nearby.
          </p>

          <div className="wtm-hero-stagger mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Find a Meeting Point
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center rounded-md border border-border bg-background px-6 py-3 text-sm font-medium text-foreground transition-colors hover:border-foreground/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              See How It Works
            </a>
          </div>

          <dl className="wtm-hero-stagger mt-10 grid grid-cols-3 gap-4 border-t border-border pt-6">
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Access
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                PIN &amp; Invite Link
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Privacy
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                Explicit Sharing
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Calculation
              </dt>
              <dd className="mt-1 text-sm font-medium text-foreground">
                PostGIS Midpoint
              </dd>
            </div>
          </dl>
        </div>

        <div className="wtm-hero-stagger lg:col-span-6">
          <GeoMesh />
        </div>
      </div>
    </section>
  )
}
