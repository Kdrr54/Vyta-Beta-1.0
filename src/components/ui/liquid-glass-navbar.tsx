"use client"

/**
 * Exact 1:1 recreation of https://liquid-navigation.framer.website/
 * - Self-contained floating #F9F9F9 porcelain-glass pills (gap: 10px)
 * - 1px solid #FFFFFF rim + inset 0 0 4px 2px #FFFFFF inner glow + layered soft drop shadows
 * - Idle: compact circle with solid rgb(26, 25, 25) icon (scale 0.9)
 * - Active: Framer Motion spring FLIP horizontal expansion + -4deg icon tilt + skewed light sweep
 */

import * as React from "react"
import { motion, AnimatePresence, LayoutGroup } from "framer-motion"

export type NimbusFx = "plane" | "drop" | "spin" | "glow" | "wave" | "pop" | "none"

export type LiquidNavItem = {
  label: string
  href?: string
  icon?: React.ReactNode
  accentColor?: string
  fx?: NimbusFx
}

export type LiquidNavbarProps = {
  items?: LiquidNavItem[]
  defaultActive?: number
  active?: number
  onChange?: (index: number, item: LiquidNavItem) => void
  tone?: "light" | "dark"
  compact?: boolean
  sound?: boolean
  className?: string
  style?: React.CSSProperties
}

const LIQUID_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 28,
  mass: 0.85,
}

const DEFAULT_ACCENTS = [
  "rgb(3, 106, 239)",
  "rgb(217, 35, 63)",
  "rgb(10, 196, 35)",
  "rgb(26, 25, 25)",
]

export function LiquidNavbar({
  items = [],
  defaultActive = 0,
  active,
  onChange,
  className,
  style,
}: LiquidNavbarProps) {
  const [inner, setInner] = React.useState(defaultActive)
  const current = active ?? inner

  const select = (i: number) => {
    if (active === undefined) setInner(i)
    onChange?.(i, items[i])
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return
    e.preventDefault()
    const n = (current + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length
    select(n)
  }

  return (
    <LayoutGroup id="aurel-liquid-nav-exact">
      <nav
        className={className}
        aria-label="Main"
        onKeyDown={onKeyDown}
        style={{
          display: "inline-flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: "10px",
          padding: 0,
          position: "relative",
          userSelect: "none",
          WebkitUserSelect: "none",
          WebkitTapHighlightColor: "transparent",
          ...style,
        }}
      >
        {items.map((it, i) => {
          const isOpen = i === current
          const accent = it.accentColor || DEFAULT_ACCENTS[i % DEFAULT_ACCENTS.length]
          const idleColor = "rgb(26, 25, 25)"

          return (
            <motion.button
              key={it.label + i}
              type="button"
              layout
              transition={LIQUID_SPRING}
              onClick={() => select(i)}
              aria-label={it.label}
              aria-current={isOpen ? "page" : undefined}
              whileTap={{ scale: 0.94 }}
              style={{
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: "48px",
                minWidth: "48px",
                padding: isOpen ? "0 18px 0 13px" : "0",
                borderRadius: "24px",
                backgroundColor: "rgb(249, 249, 249)",
                border: "1px solid rgb(255, 255, 255)",
                boxShadow:
                  "rgba(0, 0, 0, 0.22) 0px 0.48px 1.25px -1.33px, rgba(0, 0, 0, 0.20) 0px 1.83px 4.76px -2.67px, rgba(0, 0, 0, 0.36) 0px 10px 24px -4px, rgb(255, 255, 255) 0px 0px 4px 2px inset",
                color: isOpen ? accent : idleColor,
                cursor: "pointer",
                overflow: "hidden",
                outline: "none",
                WebkitTapHighlightColor: "transparent",
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
                willChange: "transform",
              }}
            >
              {/* Solid Icon: scale(0.9) when Closed -> rotate(-4deg) scale(1) when Open */}
              <motion.span
                layout="position"
                animate={{
                  rotate: isOpen ? -4 : 0,
                  scale: isOpen ? 1 : 0.9,
                  y: isOpen ? -1 : 0,
                }}
                transition={LIQUID_SPRING}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "22px",
                  height: "22px",
                  flexShrink: 0,
                  color: isOpen ? accent : idleColor,
                  filter: "brightness(1.05)",
                }}
              >
                {it.icon}
              </motion.span>

              {/* Expanding Label + Skewed Light Sweep */}
              <AnimatePresence initial={false} mode="popLayout">
                {isOpen && (
                  <motion.span
                    key="label-wrap"
                    initial={{ opacity: 0, width: 0, marginLeft: 0 }}
                    animate={{ opacity: 1, width: "auto", marginLeft: 8 }}
                    exit={{ opacity: 0, width: 0, marginLeft: 0 }}
                    transition={LIQUID_SPRING}
                    style={{
                      position: "relative",
                      display: "inline-flex",
                      alignItems: "center",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "15px",
                        fontWeight: 600,
                        lineHeight: "1.2em",
                        letterSpacing: "-0.02em",
                        color: accent,
                      }}
                    >
                      {it.label}
                    </span>

                    {/* Exact Framer skewed light sheen sweep across text */}
                    <motion.span
                      aria-hidden="true"
                      initial={{ x: -20, opacity: 0.7 }}
                      animate={{ x: 115, opacity: 0 }}
                      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        position: "absolute",
                        top: -4,
                        bottom: -4,
                        left: 0,
                        width: "8px",
                        backgroundColor: "rgb(249, 249, 249)",
                        filter: "blur(2px)",
                        transform: "skewX(-16deg)",
                        pointerEvents: "none",
                      }}
                    />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          )
        })}
      </nav>
    </LayoutGroup>
  )
}

export { LiquidNavbar as Component }
export default LiquidNavbar
