"use client"

/**
 * Liquid Navigation — Individual floating obsidian glass orbs that liquid-morph
 * into expanded pills on selection (inspired by liquid-navigation.framer.website).
 * Powered by Framer Motion FLIP layout springs, -4deg icon tilt & skewed light sweep.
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
  stiffness: 430,
  damping: 30,
  mass: 0.82,
}

const DEFAULT_ACCENTS = ["#FF5A5F", "#34D399", "#FB923C", "#60A5FA", "#FB7185"]

export function LiquidNavbar({
  items = [],
  defaultActive = 0,
  active,
  onChange,
  tone = "dark",
  className,
  style,
}: LiquidNavbarProps) {
  const [inner, setInner] = React.useState(defaultActive)
  const current = active ?? inner
  const isLight = tone === "light"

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
    <LayoutGroup id="aurel-liquid-nav">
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
          const idleColor = isLight ? "rgb(26, 25, 25)" : "rgba(250, 247, 242, 0.78)"
          const pillBg = isLight
            ? "rgba(249, 249, 249, 0.94)"
            : isOpen
            ? "rgba(26, 26, 32, 0.92)"
            : "rgba(18, 18, 22, 0.86)"
          const pillBorder = isLight
            ? "1px solid rgba(255, 255, 255, 1)"
            : isOpen
            ? "1px solid rgba(255, 255, 255, 0.24)"
            : "1px solid rgba(255, 255, 255, 0.14)"
          const pillShadow = isLight
            ? "0 0.5px 1.3px -1.3px rgba(0,0,0,0.19), 0 1.8px 4.8px -2.7px rgba(0,0,0,0.17), 0 8px 20.8px -4px rgba(0,0,0,0.08), inset 0 0 4px 2px #FFFFFF"
            : isOpen
            ? `0 12px 28px -6px rgba(0, 0, 0, 0.78), 0 2px 10px rgba(0, 0, 0, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.28), inset 0 0 8px 1px rgba(255, 255, 255, 0.06)`
            : "0 10px 24px -6px rgba(0, 0, 0, 0.72), 0 2px 8px rgba(0, 0, 0, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.18), inset 0 0 4px 1px rgba(255, 255, 255, 0.04)"

          return (
            <motion.button
              key={it.label + i}
              type="button"
              layout
              transition={LIQUID_SPRING}
              onClick={() => select(i)}
              aria-label={it.label}
              aria-current={isOpen ? "page" : undefined}
              whileTap={{ scale: 0.93 }}
              style={{
                position: "relative",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: "50px",
                minWidth: "50px",
                padding: isOpen ? "0 18px 0 14px" : "0",
                borderRadius: "999px",
                background: pillBg,
                border: pillBorder,
                boxShadow: pillShadow,
                backdropFilter: "blur(20px) saturate(160%)",
                WebkitBackdropFilter: "blur(20px) saturate(160%)",
                color: isOpen ? accent : idleColor,
                cursor: "pointer",
                overflow: "hidden",
                outline: "none",
                WebkitTapHighlightColor: "transparent",
                fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif',
              }}
            >
              {/* Icon with -4deg tilt & micro-pop on active */}
              <motion.span
                layout="position"
                animate={{
                  rotate: isOpen ? -4 : 0,
                  scale: isOpen ? 1.04 : 0.94,
                  y: isOpen ? -0.5 : 0,
                }}
                transition={LIQUID_SPRING}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  color: isOpen ? accent : idleColor,
                }}
              >
                {it.icon}
              </motion.span>

              {/* Expanding label + skewed light sheen sweep */}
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
                        fontSize: "14px",
                        fontWeight: 600,
                        lineHeight: 1.2,
                        letterSpacing: "-0.02em",
                        color: accent,
                      }}
                    >
                      {it.label}
                    </span>

                    {/* Skewed light sweep sheen (exact Framer liquid-navigation signature) */}
                    <motion.span
                      aria-hidden="true"
                      initial={{ x: -24, opacity: 0.7 }}
                      animate={{ x: 110, opacity: 0 }}
                      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        position: "absolute",
                        top: -4,
                        bottom: -4,
                        left: 0,
                        width: "10px",
                        background: isLight
                          ? "rgba(255, 255, 255, 0.85)"
                          : "rgba(255, 255, 255, 0.55)",
                        filter: "blur(2.5px)",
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
