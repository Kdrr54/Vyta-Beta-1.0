"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";

export interface LiquidGlassTabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export interface LiquidGlassTabBarProps {
  items: LiquidGlassTabItem[];
  activeIndex: number;
  onChange?: (index: number) => void;
  className?: string;
}

const STYLE_ID = "aurel-lgt-3d-css";

const CSS = `
.lgt-dock{
  position:relative;
  width:min(368px, calc(100vw - 24px));
  height:78px;
  display:flex;
  align-items:center;
  justify-content:center;
  font-family:Inter,-apple-system,"SF Pro Text",system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;
  user-select:none;
  -webkit-user-select:none;
  -webkit-tap-highlight-color:transparent;
}
.lgt-dock *{box-sizing:border-box}

/* Jet-black floating pill base (exact #0a0a0a) */
.lgt-pill{
  position:absolute;
  left:0;
  right:0;
  top:10px;
  height:58px;
  border-radius:999px;
  background:#0a0a0a;
  z-index:1;
  border:1px solid rgba(255,255,255,0.09);
  box-shadow:0 18px 42px 2px rgba(0,0,0,0.72), 0 6px 16px -4px rgba(0,0,0,0.55);
}

/* Overhanging 3D Liquid Glass Lens (taller than the black pill) */
.lgt-lens{
  position:absolute;
  top:0;
  left:0;
  height:78px;
  border-radius:30px;
  z-index:2;
  pointer-events:none;
  will-change:transform,width;
  box-shadow:0 14px 28px -10px rgba(0,0,0,0.65);
}
.lgt-clip{
  position:absolute;
  inset:0;
  border-radius:30px;
  overflow:hidden;
  background:linear-gradient(
    180deg,
    rgba(255,255,255,0.13) 0%,
    rgba(16,18,22,0.42) 16%,
    rgba(10,10,12,0.56) 50%,
    rgba(16,18,22,0.42) 84%,
    rgba(255,255,255,0.18) 100%
  );
  backdrop-filter:blur(14px) saturate(165%) brightness(1.08);
  -webkit-backdrop-filter:blur(14px) saturate(165%) brightness(1.08);
  box-shadow:inset 0 0 12px 1px rgba(0,0,0,0.22);
}

/* Inner black pill refraction body inside the overhanging glass lens */
.lgt-inner-body{
  position:absolute;
  left:0;
  right:0;
  top:10px;
  height:58px;
  background:rgba(10,10,12,0.84);
}

/* Top & bottom blue chromatic refraction fringes (exact signature from the component) */
.lgt-fr{
  position:absolute;
  left:10px;
  right:10px;
  box-shadow:
    inset 2.5px 0 2px -0.5px rgba(70,120,255,0.92),
    inset -2.5px 0 2px -0.5px rgba(70,120,255,0.92);
  -webkit-mask:linear-gradient(90deg,#000 0 14px,transparent 24px calc(100% - 24px),#000 calc(100% - 14px));
  mask:linear-gradient(90deg,#000 0 14px,transparent 24px calc(100% - 24px),#000 calc(100% - 14px));
}
.lgt-fr.t{
  top:0;
  height:12px;
  border-radius:16px 16px 8px 8px / 10px 10px 6px 6px;
}
.lgt-fr.b{
  bottom:0;
  height:12px;
  border-radius:8px 8px 16px 16px / 6px 6px 10px 10px;
}

/* Frosted silver side glow */
.lgt-glow{
  position:absolute;
  inset:0;
  border-radius:30px;
  box-shadow:inset 0 0 18px 4px rgba(175,182,190,0.58);
  -webkit-mask:linear-gradient(90deg,#000 0 20px,transparent 34px calc(100% - 34px),#000 calc(100% - 20px));
  mask:linear-gradient(90deg,#000 0 20px,transparent 34px calc(100% - 34px),#000 calc(100% - 20px));
}

/* Specular bright glass rim on top of items */
.lgt-rim{
  position:absolute;
  top:0;
  left:0;
  height:78px;
  border-radius:30px;
  z-index:4;
  pointer-events:none;
  will-change:transform,width;
  box-shadow:
    inset 0 0 0 1.25px rgba(236,240,242,0.56),
    inset 0 1.5px 1px -0.5px rgba(255,255,255,0.95),
    inset 0 -1.5px 1px -0.5px rgba(255,255,255,0.68);
}

/* Tab items */
.lgt-item{
  all:unset;
  box-sizing:border-box;
  cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  position:absolute;
  top:10px;
  height:58px;
  z-index:3;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  transform:translate3d(-50%, 0, 0);
  transition:transform .32s cubic-bezier(.2,.8,.2,1);
}
.lgt-item:active{
  transform:translate3d(-50%, 1px, 0) scale(0.95);
}
.lgt-item.on{
  transform:translate3d(-50%, -2px, 0);
}
.lgt-ic{
  display:flex;
  align-items:center;
  justify-content:center;
  color:#58585E;
  transform:translateY(7px);
  transition:color .24s ease, filter .24s ease, transform .32s cubic-bezier(.2,.8,.2,1);
}
.lgt-item.on .lgt-ic{
  color:#FFFFFF;
  transform:translateY(0);
  filter:drop-shadow(0 0 3px rgba(255,255,255,0.92)) drop-shadow(0 0 10px rgba(255,255,255,0.45));
}
.lgt-lbl{
  margin-top:4px;
  font-size:10.5px;
  line-height:11px;
  font-weight:500;
  letter-spacing:-0.01em;
  color:#FFFFFF;
  white-space:nowrap;
  opacity:0;
  transform:translateY(4px);
  transition:opacity .22s ease, transform .28s cubic-bezier(.2,.8,.2,1);
}
.lgt-item.on .lgt-lbl{
  opacity:1;
  transform:translateY(0);
}
`;

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

/**
 * Computes exact lens center X and gently repelled neighbor tab X positions
 * (replicating the Framer/21st.dev spring-pushed layout for any tab count).
 */
function computeTargets(dockWidth: number, count: number, activeIdx: number) {
  const padX = 12;
  const usable = Math.max(120, dockWidth - padX * 2);
  const slotW = usable / Math.max(1, count);
  const lensW = Math.min(114, Math.max(88, slotW + 14));

  const lensCenter = Math.max(
    lensW / 2 - 4,
    Math.min(dockWidth - lensW / 2 + 4, padX + (activeIdx + 0.5) * slotW)
  );

  const xs = Array.from({ length: count }, (_, j) => {
    const base = padX + (j + 0.5) * slotW;
    if (j === activeIdx) return lensCenter;
    // Slight liquid repulsion away from the enlarged overhanging lens
    const push = j < activeIdx ? -4 : 4;
    return base + push;
  });

  return { lens: lensCenter, lensW, x: xs };
}

export function LiquidGlassTabBar({
  items,
  activeIndex,
  onChange,
  className = "",
}: LiquidGlassTabBarProps) {
  const dockRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const rimRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const curRef = useRef<{ lens: number; lensW: number; x: number[] } | null>(null);
  const rafRef = useRef<number>(0);

  useLayoutEffect(() => {
    ensureStyles();
  }, []);

  const paint = (state: { lens: number; lensW: number; x: number[] }) => {
    const L = state.lens - state.lensW / 2;
    if (lensRef.current) {
      lensRef.current.style.width = `${state.lensW.toFixed(1)}px`;
      lensRef.current.style.transform = `translate3d(${L.toFixed(2)}px, 0, 0)`;
    }
    if (rimRef.current) {
      rimRef.current.style.width = `${state.lensW.toFixed(1)}px`;
      rimRef.current.style.transform = `translate3d(${L.toFixed(2)}px, 0, 0)`;
    }
    itemRefs.current.forEach((el, j) => {
      if (el && state.x[j] !== undefined) {
        el.style.left = `${state.x[j].toFixed(2)}px`;
      }
    });
  };

  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;

    const syncImmediate = () => {
      const w = dock.clientWidth || 356;
      const target = computeTargets(w, items.length, activeIndex);
      curRef.current = { lens: target.lens, lensW: target.lensW, x: [...target.x] };
      paint(curRef.current);
    };

    if (!curRef.current || curRef.current.x.length !== items.length) {
      syncImmediate();
    } else {
      // Exact damped spring from the original component: z = 0.53, wn = 11.1 (~14% overshoot, peak 0.33s)
      const w = dock.clientWidth || 356;
      const from = {
        lens: curRef.current.lens,
        lensW: curRef.current.lensW,
        x: [...curRef.current.x],
      };
      const to = computeTargets(w, items.length, activeIndex);
      cancelAnimationFrame(rafRef.current);

      const reduce =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        curRef.current = { lens: to.lens, lensW: to.lensW, x: [...to.x] };
        paint(curRef.current);
      } else {
        const z = 0.53;
        const wn = 11.1;
        const wd = wn * Math.sqrt(1 - z * z);
        const k = z / Math.sqrt(1 - z * z);
        const sp = (t: number) =>
          t <= 0
            ? 0
            : 1 - Math.exp(-z * wn * t) * (Math.cos(wd * t) + k * Math.sin(wd * t));

        const t0 = performance.now();
        const tick = (now: number) => {
          const t = (now - t0) / 1000;
          const p = t > 1.15 ? 1 : sp(t);
          curRef.current = {
            lens: from.lens + (to.lens - from.lens) * p,
            lensW: from.lensW + (to.lensW - from.lensW) * p,
            x: from.x.map((v, j) => v + (to.x[j] - v) * p),
          };
          paint(curRef.current);
          if (p !== 1) {
            rafRef.current = requestAnimationFrame(tick);
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    }

    const ro = new ResizeObserver(() => {
      if (!dockRef.current) return;
      const w = dockRef.current.clientWidth || 356;
      const target = computeTargets(w, items.length, activeIndex);
      curRef.current = { lens: target.lens, lensW: target.lensW, x: [...target.x] };
      paint(curRef.current);
    });
    ro.observe(dock);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, [activeIndex, items.length]);

  return (
    <nav
      ref={dockRef as any}
      className={`lgt-dock ${className}`}
      aria-label="Main"
    >
      {/* Jet-black pill base */}
      <div className="lgt-pill" aria-hidden="true" />

      {/* Overhanging 3D Liquid Glass Lens */}
      <div ref={lensRef} className="lgt-lens" aria-hidden="true">
        <div className="lgt-clip">
          <div className="lgt-inner-body" />
          <div className="lgt-fr t" />
          <div className="lgt-fr b" />
          <div className="lgt-glow" />
        </div>
      </div>

      {/* Interactive Tab Buttons */}
      {items.map((item, idx) => {
        const isOn = idx === activeIndex;
        return (
          <button
            key={item.id}
            type="button"
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            className={`lgt-item${isOn ? " on" : ""}`}
            aria-label={item.label}
            aria-current={isOn ? "page" : undefined}
            onClick={() => onChange?.(idx)}
            style={{ width: `${Math.floor(340 / Math.max(1, items.length))}px` }}
          >
            <span className="lgt-ic">{item.icon}</span>
            <span className="lgt-lbl">{item.label}</span>
          </button>
        );
      })}

      {/* Specular bright glass rim */}
      <div ref={rimRef} className="lgt-rim" aria-hidden="true" />
    </nav>
  );
}

export default LiquidGlassTabBar;
