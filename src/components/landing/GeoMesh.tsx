'use client'

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'

interface MeshNode {
  id: string
  label: string
  sector: string
  x: number
  y: number
  pathD: string
  distanceLabel: string
}

const CENTER = { x: 320, y: 245 }

const NODES: MeshNode[] = [
  {
    id: 'A',
    label: 'Origin A',
    sector: 'North Quarter',
    x: 124,
    y: 92,
    pathD: 'M 124 92 Q 240 116 320 245',
    distanceLabel: '4.2 km to midpoint',
  },
  {
    id: 'B',
    label: 'Origin B',
    sector: 'East District',
    x: 526,
    y: 124,
    pathD: 'M 526 124 Q 445 215 320 245',
    distanceLabel: '4.4 km to midpoint',
  },
  {
    id: 'C',
    label: 'Origin C',
    sector: 'South Basin',
    x: 472,
    y: 404,
    pathD: 'M 472 404 Q 368 358 320 245',
    distanceLabel: '4.1 km to midpoint',
  },
  {
    id: 'D',
    label: 'Origin D',
    sector: 'West End',
    x: 108,
    y: 368,
    pathD: 'M 108 368 Q 204 282 320 245',
    distanceLabel: '4.3 km to midpoint',
  },
]

export function GeoMesh() {
  const containerRef = useRef<HTMLDivElement>(null)
  const pathRefs = useRef<(SVGPathElement | null)[]>([])
  const travelerRefs = useRef<(SVGCircleElement | null)[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    const ctx = gsap.context(() => {
      const paths = pathRefs.current.filter(
        (el): el is SVGPathElement => el !== null
      )
      const travelers = travelerRefs.current.filter(
        (el): el is SVGCircleElement => el !== null
      )

      if (reducedMotion) {
        paths.forEach((p) => {
          p.style.strokeDasharray = 'none'
          p.style.strokeDashoffset = '0'
        })
        travelers.forEach((dot) => {
          dot.setAttribute('cx', String(CENTER.x))
          dot.setAttribute('cy', String(CENTER.y))
        })
        return
      }

      paths.forEach((path, index) => {
        const length = path.getTotalLength()
        gsap.set(path, {
          strokeDasharray: length,
          strokeDashoffset: length,
        })

        gsap.to(path, {
          strokeDashoffset: 0,
          duration: 1.15,
          delay: 0.15 + index * 0.12,
          ease: 'power2.out',
        })

        const dot = travelers[index]
        if (dot) {
          const state = { progress: 0 }
          gsap.to(state, {
            progress: 1,
            duration: 2.8,
            delay: 0.4 + index * 0.25,
            repeat: -1,
            repeatDelay: 0.9,
            ease: 'power1.inOut',
            onUpdate: () => {
              const point = path.getPointAtLength(state.progress * length)
              dot.setAttribute('cx', point.x.toFixed(1))
              dot.setAttribute('cy', point.y.toFixed(1))
            },
          })
        }
      })

      gsap.to('.wtm-center-ring', {
        scale: 1.35,
        opacity: 0,
        transformOrigin: '50% 50%',
        duration: 2.2,
        repeat: -1,
        ease: 'power1.out',
      })
    }, container)

    return () => ctx.revert()
  }, [])

  const activeNode = NODES.find((n) => n.id === activeId) ?? null

  return (
    <div
      ref={containerRef}
      className="relative rounded-lg border border-border bg-surface p-3 sm:p-4"
    >
      <div className="mb-2 flex items-center justify-between border-b border-border pb-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>Convergence Mesh · 4 Origins</span>
        <span className="text-accent">Midpoint Balanced</span>
      </div>

      <svg
        viewBox="0 0 640 480"
        className="h-auto w-full select-none"
        role="img"
        aria-label="Interactive geographical mesh showing four starting points converging toward a balanced central meeting point"
      >
        {/* Graticule grid */}
        <g className="stroke-border" strokeWidth="0.75" opacity="0.65">
          <line x1="160" y1="0" x2="160" y2="480" />
          <line x1="320" y1="0" x2="320" y2="480" />
          <line x1="480" y1="0" x2="480" y2="480" />
          <line x1="0" y1="120" x2="640" y2="120" />
          <line x1="0" y1="245" x2="640" y2="245" />
          <line x1="0" y1="370" x2="640" y2="370" />
        </g>

        {/* Concentric distance rings */}
        <g
          className="stroke-border"
          fill="none"
          strokeWidth="1"
          strokeDasharray="3 5"
          opacity="0.8"
        >
          <circle cx={CENTER.x} cy={CENTER.y} r="72" />
          <circle cx={CENTER.x} cy={CENTER.y} r="144" />
          <circle cx={CENTER.x} cy={CENTER.y} r="216" />
        </g>

        {/* Subtle peer-to-peer reference chords */}
        <g className="stroke-border" fill="none" strokeWidth="0.75" opacity="0.5">
          <line x1="124" y1="92" x2="526" y2="124" />
          <line x1="526" y1="124" x2="472" y2="404" />
          <line x1="472" y1="404" x2="108" y2="368" />
          <line x1="108" y1="368" x2="124" y2="92" />
        </g>

        {/* Curved convergence routes */}
        {NODES.map((node, index) => {
          const isHighlighted = activeId === node.id
          return (
            <path
              key={node.id}
              ref={(el) => {
                pathRefs.current[index] = el
              }}
              d={node.pathD}
              fill="none"
              className={
                isHighlighted
                  ? 'stroke-accent transition-colors duration-200'
                  : 'stroke-foreground/45 transition-colors duration-200'
              }
              strokeWidth={isHighlighted ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          )
        })}

        {/* Animated traveler dots */}
        {NODES.map((node, index) => (
          <circle
            key={`traveler-${node.id}`}
            ref={(el) => {
              travelerRefs.current[index] = el
            }}
            cx={node.x}
            cy={node.y}
            r="3.5"
            className="fill-accent"
          />
        ))}

        {/* Central meeting point */}
        <g>
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r="16"
            className="wtm-center-ring fill-none stroke-accent"
            strokeWidth="1.5"
          />
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r="11"
            className="fill-background stroke-accent"
            strokeWidth="2"
          />
          <circle cx={CENTER.x} cy={CENTER.y} r="4.5" className="fill-accent" />
          <text
            x={CENTER.x}
            y={CENTER.y - 20}
            textAnchor="middle"
            className="fill-foreground font-mono text-[11px] font-medium uppercase tracking-wider"
          >
            Fair Midpoint
          </text>
        </g>

        {/* Participant origin nodes */}
        {NODES.map((node) => {
          const isActive = activeId === node.id
          return (
            <g
              key={`node-${node.id}`}
              className="cursor-pointer"
              onMouseEnter={() => setActiveId(node.id)}
              onMouseLeave={() => setActiveId(null)}
              onFocus={() => setActiveId(node.id)}
              onBlur={() => setActiveId(null)}
              tabIndex={0}
              role="button"
              aria-label={`${node.label}, ${node.sector}, ${node.distanceLabel}`}
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={isActive ? 16 : 13}
                className={
                  isActive
                    ? 'fill-accent/15 stroke-accent transition-all duration-150'
                    : 'fill-background stroke-foreground/70 transition-all duration-150'
                }
                strokeWidth="1.5"
              />
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                className={
                  isActive
                    ? 'fill-accent font-mono text-[11px] font-semibold'
                    : 'fill-foreground font-mono text-[11px] font-semibold'
                }
              >
                {node.id}
              </text>
              <text
                x={node.x}
                y={node.y + 28}
                textAnchor="middle"
                className="fill-muted-foreground font-mono text-[10px]"
              >
                {node.sector}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="mt-2 flex min-h-7 items-center justify-between border-t border-border pt-2 font-mono text-[11px] text-muted-foreground">
        {activeNode ? (
          <>
            <span className="text-foreground">
              {activeNode.label} ({activeNode.sector})
            </span>
            <span className="text-accent">{activeNode.distanceLabel}</span>
          </>
        ) : (
          <>
            <span>Hover or focus any origin node</span>
            <span>42.36°N · 71.06°W (Sample)</span>
          </>
        )}
      </div>
    </div>
  )
}
