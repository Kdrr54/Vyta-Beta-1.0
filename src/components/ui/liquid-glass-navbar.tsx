"use client"

/**
 * Liquid Navbar — GPU-composited 120fps Apple-grade frosted glass pill.
 * Zero WebGL main-thread overhead; runs on CoreAnimation compositor via transform3d.
 */

import * as React from "react"

export type NimbusFx = "plane" | "drop" | "spin" | "glow" | "wave" | "pop" | "none"

export type LiquidNavItem = {
  label: string
  href?: string
  icon?: React.ReactNode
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

const NIMBUS_STYLE_ID = "aurel-liquid-navbar-css"

const NIMBUS_CSS = `
.nimbus-nav{--n-tint:rgba(255,255,255,.14);--n-fg:#0A0A0C;--n-fg-soft:rgba(10,10,12,.6);--n-rim:rgba(255,255,255,.7);
  position:relative;display:inline-flex;align-items:center;gap:2px;padding:6px;border-radius:999px;isolation:isolate;
  font-family:ui-sans-serif,-apple-system,"SF Pro Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;
  transform:translateZ(0);will-change:transform}
.nimbus-nav[data-tone="dark"]{--n-tint:rgba(12,13,15,.82);--n-fg:#FAF7F2;--n-fg-soft:rgba(250,247,242,.58);--n-rim:rgba(255,255,255,.22)}
.nimbus-glass{position:absolute;inset:0;border-radius:inherit;z-index:-2;overflow:hidden;background:var(--n-tint);
  -webkit-backdrop-filter:blur(22px) saturate(140%);backdrop-filter:blur(22px) saturate(140%);
  box-shadow:inset 0 1px 0.5px var(--n-rim),inset 0 0 0 1px rgba(255,255,255,.12),0 14px 32px -8px rgba(0,0,0,.72),0 4px 10px rgba(0,0,0,.4)}
.nimbus-drop{position:absolute;top:6px;bottom:6px;left:0;border-radius:999px;z-index:-1;pointer-events:none;
  background:radial-gradient(120% 140% at 30% 0%,rgba(255,255,255,.32),rgba(255,255,255,0) 58%),rgba(255,255,255,.14);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.55),inset 0 -1px 4px rgba(255,255,255,.08),inset 0 0 0 1px rgba(255,255,255,.26),0 4px 12px -4px rgba(0,0,0,.45);
  transition:transform 320ms cubic-bezier(.22,1.12,.36,1),width 320ms cubic-bezier(.22,1.12,.36,1);
  will-change:transform,width;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.nimbus-drop.no-anim{transition:none}
.nimbus-item{position:relative;z-index:1;display:inline-flex;align-items:center;gap:6px;height:42px;padding:0 14px;border:0;border-radius:999px;background:none;color:var(--n-fg-soft);
  font-family:inherit;font-weight:600;font-size:12.5px;line-height:1;letter-spacing:-.01em;text-decoration:none;cursor:pointer;
  transition:color 180ms ease,transform 160ms ease}
.nimbus-item:active{transform:scale(.95)}
.nimbus-item[aria-current="page"]{color:var(--n-fg)}
.nimbus-item:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
.nv-ico{position:relative;display:inline-flex;flex:none}
.nv-ico svg{transition:transform 260ms cubic-bezier(.22,1.2,.36,1)}
.nimbus-item[aria-current="page"] .nv-ico svg{transform:translateY(-0.5px) scale(1.06)}
.nimbus-nav[data-compact="true"] .nimbus-item{padding:0 13px}
.nimbus-nav[data-compact="true"] .nimbus-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:440px){.nimbus-item{padding:0 11px;gap:5px;font-size:12px}}
@media (max-width:375px){.nimbus-item{padding:0 8px;gap:4px;font-size:11px}}
@media (prefers-reduced-motion:reduce){.nimbus-drop,.nv-ico svg,.nimbus-item{transition:none!important}}
`

function ensureStyles() {
  if (typeof document === "undefined") return
  if (document.getElementById(NIMBUS_STYLE_ID)) return
  const el = document.createElement("style")
  el.id = NIMBUS_STYLE_ID
  el.textContent = NIMBUS_CSS
  document.head.appendChild(el)
}

export function LiquidNavbar({
  items = [],
  defaultActive = 0,
  active,
  onChange,
  tone = "dark",
  compact,
  className,
  style,
}: LiquidNavbarProps) {
  const [inner, setInner] = React.useState(defaultActive)
  const current = active ?? inner
  const navRef = React.useRef<HTMLElement>(null)
  const itemRefs = React.useRef<(HTMLElement | null)[]>([])
  const [pill, setPill] = React.useState<{ x: number; w: number; ready: boolean }>({ x: 0, w: 0, ready: false })

  React.useLayoutEffect(() => {
    ensureStyles()
  }, [])

  const measure = React.useCallback((animate: boolean) => {
    const el = itemRefs.current[current]
    if (!el) return
    const nextX = el.offsetLeft
    const nextW = el.offsetWidth
    setPill((prev) => {
      if (prev.x === nextX && prev.w === nextW && prev.ready === (animate ? true : prev.ready)) {
        return prev
      }
      return { x: nextX, w: nextW, ready: animate || prev.ready }
    })
  }, [current])

  React.useLayoutEffect(() => {
    measure(pill.ready)
    if (!pill.ready) {
      const raf = requestAnimationFrame(() => setPill((p) => (p.w > 0 ? { ...p, ready: true } : p)))
      return () => cancelAnimationFrame(raf)
    }
  }, [current, items.length, compact, measure, pill.ready])

  React.useEffect(() => {
    const nav = navRef.current
    if (!nav || typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(() => measure(true))
    ro.observe(nav)
    return () => ro.disconnect()
  }, [measure])

  const select = (i: number) => {
    if (active === undefined) setInner(i)
    onChange?.(i, items[i])
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return
    e.preventDefault()
    const n = (current + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length
    select(n)
    itemRefs.current[n]?.focus()
  }

  return (
    <nav
      ref={navRef as any}
      className={["nimbus-nav", className].filter(Boolean).join(" ")}
      data-tone={tone}
      data-compact={compact === undefined ? undefined : String(compact)}
      aria-label="Main"
      onKeyDown={onKeyDown}
      style={style}
    >
      <span className="nimbus-glass" aria-hidden="true" />
      <span
        className={`nimbus-drop${pill.ready ? "" : " no-anim"}`}
        aria-hidden="true"
        style={{
          width: `${pill.w}px`,
          transform: `translate3d(${pill.x}px, 0, 0)`,
          opacity: pill.w > 0 ? 1 : 0,
        }}
      />
      {items.map((it, i) => {
        const isCurrent = i === current
        const commonProps = {
          ref: (el: HTMLElement | null) => { itemRefs.current[i] = el },
          className: "nimbus-item",
          "aria-current": isCurrent ? ("page" as const) : undefined,
          onClick: () => select(i),
        }
        const content = (
          <>
            {it.icon && <span className="nv-ico">{it.icon}</span>}
            <span className="nimbus-label">{it.label}</span>
          </>
        )
        return it.href ? (
          <a key={it.label + i} {...(commonProps as any)} href={it.href} aria-label={it.label}>{content}</a>
        ) : (
          <button key={it.label + i} {...(commonProps as any)} type="button" aria-label={it.label}>{content}</button>
        )
      })}
    </nav>
  )
}

export { LiquidNavbar as Component }
export default LiquidNavbar
