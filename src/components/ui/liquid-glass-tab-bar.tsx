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

const STYLE_ID = "aurel-lgt-3d-css-v2";

const CSS = `
.lgt-dock{
  position:relative;
  width:min(368px, calc(100vw - 24px));
  height:78px;
  display:block;
  isolation:isolate;
  font-family:Inter,-apple-system,"SF Pro Text",system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;
  user-select:none;
  -webkit-user-select:none;
  -webkit-tap-highlight-color:transparent;
  touch-action:manipulation;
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
  will-change:transform;
  box-shadow:0 14px 28px -10px rgba(0,0,0,0.65);
}
.lgt-clip{
  position:absolute;
  inset:0;
  border-radius:30px;
  overflow:hidden;
  isolation:isolate;
  -webkit-mask-image:-webkit-radial-gradient(white, black);
  transform:translateZ(0);
  -webkit-transform:translateZ(0);
  background:linear-gradient(
    180deg,
    rgba(255,255,255,0.14) 0%,
    rgba(16,18,22,0.44) 16%,
    rgba(10,10,12,0.58) 50%,
    rgba(16,18,22,0.44) 84%,
    rgba(255,255,255,0.19) 100%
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

/* Top & bottom blue chromatic refraction fringes */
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
  will-change:transform;
  box-shadow:
    inset 0 0 0 1.25px rgba(236,240,242,0.56),
    inset 0 1.5px 1px -0.5px rgba(255,255,255,0.95),
    inset 0 -1.5px 1px -0.5px rgba(255,255,255,0.68);
}

/* Tab items — 100% GPU composited via CSS vars (zero layout reflow at 60/120fps) */
.lgt-item{
  appearance:none;
  -webkit-appearance:none;
  background:transparent;
  border:0;
  padding:0;
  margin:0;
  font:inherit;
  outline:none;
  box-sizing:border-box;
  cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  touch-action:manipulation;
  position:absolute;
  top:10px;
  left:0;
  height:58px;
  z-index:3;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  will-change:transform;
  transform:translate3d(calc(var(--lgt-x, 0px) - 50%), 0, 0);
}
.lgt-item-inner{
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  transition:transform .28s cubic-bezier(.2,.8,.2,1);
}
.lgt-item:active .lgt-item-inner{
  transform:translateY(1px) scale(0.94);
}
.lgt-item.on .lgt-item-inner{
  transform:translateY(-2px);
}
.lgt-ic{
  display:flex;
  align-items:center;
  justify-content:center;
  color:#58585E;
  transform:translateY(7px);
  transition:color .22s ease, filter .22s ease, transform .3s cubic-bezier(.2,.8,.2,1);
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
  transition:opacity .2s ease, transform .26s cubic-bezier(.2,.8,.2,1);
}
.lgt-item.on .lgt-lbl{
  opacity:1;
  transform:translateY(0);
}
`;

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const old = document.getElementById("aurel-lgt-3d-css");
  if (old) old.remove();
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

/**
 * Computes exact lens center X, button slot width, and gently repelled neighbor tab X positions.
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
    const push = j < activeIdx ? -4 : 4;
    return base + push;
  });

  return { lens: lensCenter, lensW, slotW, x: xs };
}

export function LiquidGlassTabBar({
  items,
  activeIndex,
  onChange,
  className = "",
}: LiquidGlassTabBarProps) {
  const dockRef = useRef<HTMLElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const rimRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const curRef = useRef<{ lens: number; lensW: number; slotW: number; x: number[] } | null>(null);
  const rafRef = useRef<number>(0);
  const lastWidthRef = useRef<number>(0);
  const activeIndexRef = useRef<number>(activeIndex);
  const countRef = useRef<number>(items.length);

  activeIndexRef.current = activeIndex;
  countRef.current = items.length;

  const paint = (state: { lens: number; lensW: number; slotW: number; x: number[] }) => {
    const L = state.lens - state.lensW / 2;
    const widthStr = `${state.lensW.toFixed(1)}px`;
    const tx = `translate3d(${L.toFixed(2)}px, 0, 0)`;

    if (lensRef.current) {
      if (lensRef.current.style.width !== widthStr) lensRef.current.style.width = widthStr;
      lensRef.current.style.transform = tx;
    }
    if (rimRef.current) {
      if (rimRef.current.style.width !== widthStr) rimRef.current.style.width = widthStr;
      rimRef.current.style.transform = tx;
    }
    const btnW = `${Math.floor(state.slotW)}px`;
    itemRefs.current.forEach((el, j) => {
      if (el && state.x[j] !== undefined) {
        if (el.style.width !== btnW) el.style.width = btnW;
        el.style.setProperty("--lgt-x", `${state.x[j].toFixed(2)}px`);
      }
    });
  };

  // Synchronous style injection + frame-0 initial layout before first paint (zero flash/jump)
  useLayoutEffect(() => {
    ensureStyles();
    const dock = dockRef.current;
    if (!dock) return;
    const w = dock.clientWidth || 356;
    lastWidthRef.current = w;
    if (!curRef.current || curRef.current.x.length !== items.length) {
      const target = computeTargets(w, items.length, activeIndex);
      curRef.current = { lens: target.lens, lensW: target.lensW, slotW: target.slotW, x: [...target.x] };
      paint(curRef.current);
    }
  }, [items.length]);

  // Dedicated ResizeObserver — ONLY snaps when dock width actually changes (never kills spring on tab switch)
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => {
      const el = dockRef.current;
      if (!el) return;
      const w = el.clientWidth || 356;
      if (Math.abs(w - lastWidthRef.current) < 1) return;
      lastWidthRef.current = w;
      cancelAnimationFrame(rafRef.current);
      const target = computeTargets(w, countRef.current, activeIndexRef.current);
      curRef.current = { lens: target.lens, lensW: target.lensW, slotW: target.slotW, x: [...target.x] };
      paint(curRef.current);
    });
    ro.observe(dock);
    return () => ro.disconnect();
  }, []);

  // Damped spring animation when activeIndex changes (z = 0.53, wn = 11.1, ~14% overshoot)
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;

    const w = dock.clientWidth || lastWidthRef.current || 356;
    lastWidthRef.current = w;
    const to = computeTargets(w, items.length, activeIndex);

    if (!curRef.current || curRef.current.x.length !== items.length) {
      curRef.current = { lens: to.lens, lensW: to.lensW, slotW: to.slotW, x: [...to.x] };
      paint(curRef.current);
      return;
    }

    // Already at target — skip animation
    if (Math.abs(curRef.current.lens - to.lens) < 0.25) {
      curRef.current = { lens: to.lens, lensW: to.lensW, slotW: to.slotW, x: [...to.x] };
      paint(curRef.current);
      return;
    }

    const from = {
      lens: curRef.current.lens,
      lensW: curRef.current.lensW,
      slotW: curRef.current.slotW,
      x: [...curRef.current.x],
    };
    cancelAnimationFrame(rafRef.current);

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      curRef.current = { lens: to.lens, lensW: to.lensW, slotW: to.slotW, x: [...to.x] };
      paint(curRef.current);
      return;
    }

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
        lensW: to.lensW,
        slotW: to.slotW,
        x: from.x.map((v, j) => v + (to.x[j] - v) * p),
      };
      paint(curRef.current);
      if (p !== 1) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [activeIndex, items.length]);

  return (
    <nav
      ref={dockRef}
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
          >
            <span className="lgt-item-inner">
              <span className="lgt-ic">{item.icon}</span>
              <span className="lgt-lbl">{item.label}</span>
            </span>
          </button>
        );
      })}

      {/* Specular bright glass rim */}
      <div ref={rimRef} className="lgt-rim" aria-hidden="true" />
    </nav>
  );
}

export default LiquidGlassTabBar;
