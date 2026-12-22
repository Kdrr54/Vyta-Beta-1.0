"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

export type OrbState =
  | "idle"
  | "thinking"
  | "searching"
  | "reading"
  | "writing"
  | "solving"
  | "listening"
  | "waiting"
  | "done"
  | "error";

export type ThinkingOrbsState = OrbState;
export type ThinkingOrbsFinish = "dots" | "links" | "halftone" | "trails" | "glyphs";
export type ThinkingOrbsTone = "auto" | "current" | "info" | "success" | "warning" | "destructive";

export const ORB_STATES: readonly OrbState[] = [
  "idle",
  "thinking",
  "searching",
  "reading",
  "writing",
  "solving",
  "listening",
  "waiting",
  "done",
  "error",
];

export const STRIDE = 5;
export const MORPH = 0.95;

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (value: number) => {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
};
const settle = (value: number) => {
  const x = clamp(value);
  const c = 1.12;
  return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2;
};

export const hash = (index: number) => {
  const x = Math.sin(index * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export function pointsFor(size: number): number {
  return Math.round(clamp(26 + size * 2.7, 54, 560));
}

interface Frame {
  time: number;
  level: number;
}

type Body = (out: Float32Array, index: number, count: number, frame: Frame) => void;

function put(out: Float32Array, index: number, x: number, y: number, z: number, ink: number, size = 1) {
  const at = index * STRIDE;
  out[at] = x;
  out[at + 1] = y;
  out[at + 2] = z;
  out[at + 3] = ink;
  out[at + 4] = size;
}

function putTurned(
  out: Float32Array,
  index: number,
  x: number,
  y: number,
  z: number,
  turn: number,
  tip: number,
  ink: number,
  size = 1
) {
  const cosT = Math.cos(turn);
  const sinT = Math.sin(turn);
  const x1 = x * cosT + z * sinT;
  const z1 = -x * sinT + z * cosT;
  const cosP = Math.cos(tip);
  const sinP = Math.sin(tip);
  put(out, index, x1, y * cosP - z1 * sinP, y * sinP + z1 * cosP, ink, size);
}

function spherePoint(index: number, count: number) {
  const y = 1 - (2 * (index + 0.5)) / count;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const a = index * GOLDEN;
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r };
}

const idle: Body = (out, index, count, { time }) => {
  const r = Math.sqrt((index + 0.5) / count) * 0.96;
  const a = index * GOLDEN + time * 0.16;
  const swell = Math.sin(r * 5.2 - time * 1.5);
  putTurned(
    out,
    index,
    Math.cos(a) * r,
    swell * 0.1,
    Math.sin(a) * r,
    0,
    -1.02,
    0.42 + swell * 0.26,
    0.95 + swell * 0.2
  );
};

const thinking: Body = (out, index, count, { time }) => {
  const p = spherePoint(index, count);
  const lift =
    Math.sin(p.x * 2.7 + time * 1.7) * 0.5 +
    Math.sin(p.y * 3.1 - time * 1.35 + 1.2) * 0.5 +
    Math.sin(p.z * 2.3 + time * 1.1 + p.x * 1.6) * 0.5;
  const r = 0.8 + lift * 0.13;
  putTurned(out, index, p.x * r, p.y * r, p.z * r, time * 0.55, 0.32, 0.5 + lift * 0.32, 1 + lift * 0.3);
};

const searching: Body = (out, index, count, { time }) => {
  const p = spherePoint(index, count);
  const turn = time * 0.3;
  const lon = Math.atan2(p.x, p.z) + turn;
  const beam = time * 2.1;
  const behind = (((beam - lon) % TAU) + TAU) % TAU;
  const ahead = TAU - behind;
  const lit = ahead < 0.25 ? smooth(1 - ahead / 0.25) : smooth(1 - behind / 1.5) ** 1.5;
  const glow = lit * Math.min(1, Math.hypot(p.x, p.z) * 1.6);
  const r = 0.84 + glow * 0.1;
  putTurned(out, index, p.x * r, p.y * r, p.z * r, turn, 0.36, 0.16 + glow * 0.84, 0.82 + glow * 0.73);
};

const READING_LINES = 7;

const reading: Body = (out, index, count, { time }) => {
  const perLine = Math.max(6, Math.floor(count / READING_LINES));
  const line = Math.min(READING_LINES - 1, Math.floor(index / perLine));
  const along = (index - line * perLine + 0.5) / perLine;
  const a = along * TAU;
  const y = 0.74 - (line / (READING_LINES - 1)) * 1.48;
  const gap = Math.sin(a * 5 + line * 2.4) + Math.sin(a * 3 - line * 1.7) < -0.95;
  const head = (time * 1.25) % READING_LINES;
  const isReading = Math.floor(head) === line;
  const reached = head - line;
  const lit = isReading ? (along < reached ? 1 : 0.3) : 0.3;
  const trailing = !isReading && reached > 0 && reached < 2 ? (1 - reached / 2) * 0.4 : 0;
  const r = 0.74;
  const turn = time * 0.32 * (line % 2 ? 1 : -1) * 0.5 + time * 0.18;
  putTurned(
    out,
    index,
    Math.sin(a) * r,
    y,
    Math.cos(a) * r,
    turn,
    0.2,
    gap ? 0 : clamp(lit + trailing),
    isReading && along < reached ? 1.25 : 0.95
  );
};

const writing: Body = (out, index, count, { time }) => {
  const head = (time * 0.5) % 1.3;
  const fade = head > 1 ? 1 - (head - 1) / 0.3 : 1;
  const onStrand = index % 5 < 3;
  let u: number;
  let across: number;
  if (onStrand) {
    const order = Math.floor(index / 5) * 3 + (index % 5);
    const total = Math.ceil((count * 3) / 5);
    u = Math.floor(order / 2) / Math.max(1, Math.ceil(total / 2) - 1);
    across = order % 2 ? 1 : -1;
  } else {
    const order = Math.floor(index / 5) * 2 + (index % 5) - 3;
    const total = Math.ceil((count * 2) / 5);
    const rungs = Math.max(5, Math.min(11, Math.round(total / 5)));
    const each = Math.max(1, Math.ceil(total / rungs));
    const rung = Math.floor(order / each);
    u = (rung + 0.5) / rungs;
    across = (((order % each) + 1) / (each + 1)) * 2 - 1;
  }
  const drawn = head - u;
  const a = u * Math.PI * 2.5 + time * 1.15;
  const near = drawn >= 0 ? Math.max(0, 1 - drawn / 0.16) : 0;
  const r = (0.52 + near * 0.08) * across;
  const rest = onStrand ? 0.46 : 0.24;
  const ink = drawn < 0 ? 0.07 : 0.07 + (rest + near * (0.9 - rest)) * Math.max(0.1, fade);
  put(out, index, Math.sin(a) * r, 0.88 - u * 1.76, Math.cos(a) * r, ink, (onStrand ? 1 : 0.8) + near * 0.6);
};

const solving: Body = (out, index, count, { time }) => {
  const face = index % 6;
  const perFace = Math.max(1, Math.floor(count / 6));
  const within = Math.floor(index / 6);
  const side = Math.max(2, Math.round(Math.sqrt(perFace)));
  const col = within % side;
  const row = Math.floor(within / side);
  const spare = row >= side;
  const half = 0.58;
  const at = (n: number) => -half + (2 * half * (n + 0.5)) / side;
  const u = at(col);
  const v = at(Math.min(row, side - 1));
  const point: [number, number, number] =
    face === 0
      ? [half, u, v]
      : face === 1
      ? [-half, u, v]
      : face === 2
      ? [u, half, v]
      : face === 3
      ? [u, -half, v]
      : face === 4
      ? [u, v, half]
      : [u, v, -half];
  const beat = time / 0.95;
  const step = Math.floor(beat);
  const axis = (step * 2 + Math.floor(step / 3)) % 3;
  const slice = (step * 5 + 1) % 3;
  const low = -half - 0.001 + (slice * 2 * half) / 3;
  const inSlice = point[axis]! >= low && point[axis]! <= low + (2 * half) / 3 + 0.002;
  if (inSlice) {
    const turned = settle(clamp((beat - step) / 0.72)) * (Math.PI / 2) * (step % 2 ? -1 : 1);
    const b = (axis + 1) % 3;
    const c = (axis + 2) % 3;
    const pb = point[b]!;
    const pc = point[c]!;
    point[b] = pb * Math.cos(turned) - pc * Math.sin(turned);
    point[c] = pb * Math.sin(turned) + pc * Math.cos(turned);
  }
  putTurned(
    out,
    index,
    point[0],
    point[1],
    point[2],
    0.65 + time * 0.32,
    0.5,
    spare ? 0 : inSlice ? 1 : 0.42,
    inSlice ? 1.15 : 0.95
  );
};

const LISTENING_RINGS = 9;

const listening: Body = (out, index, count, { time, level }) => {
  const ring = index % LISTENING_RINGS;
  const perRing = Math.max(1, Math.ceil(count / LISTENING_RINGS));
  const along = Math.floor(index / LISTENING_RINGS) / perRing;
  const k = ring / (LISTENING_RINGS - 1);
  const shape = Math.sin(Math.PI * (0.12 + k * 0.76));
  const beat = 0.5 + 0.5 * Math.sin(time * 7.3 + ring * 1.9) * Math.cos(time * 4.1 - ring * 0.8);
  const loud = level * (0.35 + 0.65 * beat);
  const r = shape * (0.4 + 0.52 * loud);
  const a = along * TAU + time * (0.5 + ring * 0.05) * (ring % 2 ? -1 : 1);
  putTurned(
    out,
    index,
    Math.sin(a) * r,
    0.78 - k * 1.56,
    Math.cos(a) * r,
    0,
    0.42,
    0.35 + loud * 0.65,
    0.9 + loud * 0.5
  );
};

const waiting: Body = (out, index, count, { time }) => {
  const u = (index + 0.5) / count;
  const a = u * TAU;
  const tube = hash(index) * TAU;
  const breath = 1 + Math.sin(time * 1.6) * 0.04;
  const r = (0.74 + Math.cos(tube) * 0.1) * breath;
  const behind = (((time * 1.1 - a) % TAU) + TAU) % TAU;
  const lit = smooth(1 - behind / 2.4);
  putTurned(
    out,
    index,
    Math.cos(a) * r,
    Math.sin(a) * r,
    Math.sin(tube) * 0.1,
    Math.sin(time * 0.6) * 0.5,
    0.18,
    0.2 + lit * 0.8,
    0.85 + lit * 0.4
  );
};

const TICK: readonly [number, number][] = [
  [-0.42, 0.02],
  [-0.13, 0.31],
  [0.44, -0.3],
];

function onTick(u: number, off: number): [number, number] {
  const [a, b, c] = TICK as [[number, number], [number, number], [number, number]];
  const normal = (p: [number, number], q: [number, number]) => {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[1] - p[1]) / length, -(q[0] - p[0]) / length] as const;
  };
  const n1 = normal(a, b);
  const n2 = normal(b, c);
  const mx = n1[0] + n2[0];
  const my = n1[1] + n2[1];
  const reach = (2 * off) / (mx * mx + my * my);
  const start = [a[0] + n1[0] * off, a[1] + n1[1] * off] as const;
  const foot = [b[0] + mx * reach, b[1] + my * reach] as const;
  const tip = [c[0] + n2[0] * off, c[1] + n2[1] * off] as const;
  const first = Math.hypot(foot[0] - start[0], foot[1] - start[1]);
  const second = Math.hypot(tip[0] - foot[0], tip[1] - foot[1]);
  const at = u * (first + second);
  if (at <= first) {
    const t = at / first;
    return [start[0] + (foot[0] - start[0]) * t, start[1] + (foot[1] - start[1]) * t];
  }
  const t = (at - first) / second;
  return [foot[0] + (tip[0] - foot[0]) * t, foot[1] + (tip[1] - foot[1]) * t];
}

const done: Body = (out, index, count, { time }) => {
  if (index % 4 === 0) {
    const total = Math.ceil(count / 4);
    const order = index / 4;
    const rows = Math.max(1, Math.min(4, Math.round(total / 18)));
    const perRow = Math.floor(total / rows);
    const row = Math.min(rows - 1, Math.floor(order / Math.max(1, perRow)));
    const inRow = row === rows - 1 ? total - perRow * (rows - 1) : perRow;
    const u = (order - row * perRow) / Math.max(1, inRow - 1);
    const [x, y] = onTick(Math.min(1, u), (row - (rows - 1) / 2) * 0.078);
    const reached = smooth((time - 0.35 - u * 0.4) / 0.2);
    put(out, index, x * 0.94, y * 0.94, 0.4, 0.3 + reached * 0.7, 1.05 + (1 - reached) * 0.25);
    return;
  }
  const order = index - Math.ceil(index / 4);
  const total = Math.max(1, count - Math.ceil(count / 4));
  const ring = order % 3;
  const a = (order / total) * TAU - Math.PI / 2 + time * (ring === 2 ? -0.1 : 0.12);
  const pulse = Math.max(0, 1 - Math.abs(time - 0.8) / 0.35) * 0.06;
  const r = 0.76 + ring * 0.095 + pulse * (ring + 1) * 0.5;
  put(out, index, Math.cos(a) * r, Math.sin(a) * r, 0, [0.5, 0.32, 0.18][ring]!, 0.82);
};

const error: Body = (out, index, count, { time }) => {
  const shake = Math.sin(time * 26) * 0.09 * Math.exp(-time * 3.2);
  if (index % 4 === 0) {
    const total = Math.ceil(count / 4);
    const order = index / 4;
    const wide = count > 200 ? 3 : 2;
    const rows = Math.ceil(total / wide);
    const row = Math.floor(order / wide);
    const u = row / Math.max(1, rows - 1);
    const across = ((order % wide) - (wide - 1) / 2) / (wide / 2);
    const bar = u < 0.8;
    const x = across * (bar ? 0.15 - (u / 0.8) * 0.045 : 0.12);
    const y = bar ? -0.56 + (u / 0.8) * 0.74 : 0.36 + ((u - 0.8) / 0.2) * 0.16;
    put(out, index, x + shake, y, 0.4, 1, 1.05);
    return;
  }
  const p = spherePoint(index, count);
  const drift = 0.84 + Math.sin(time * 1.3 + hash(index) * TAU) * 0.1;
  putTurned(out, index, p.x * drift + shake * 0.5, p.y * drift, p.z * drift, time * 0.18, 0.3, 0.28, 0.85);
};

const BODIES: Record<OrbState, Body> = {
  idle,
  thinking,
  searching,
  reading,
  writing,
  solving,
  listening,
  waiting,
  done,
  error,
};

export function bodyAt(out: Float32Array, state: OrbState, count: number, time: number, level = 0.5): Float32Array {
  const body = BODIES[state];
  const frame = { time, level };
  for (let index = 0; index < count; index += 1) body(out, index, count, frame);
  return out;
}

export class Swarm {
  readonly count: number;
  readonly points: Float32Array;
  private readonly target: Float32Array;
  private readonly from: Float32Array;
  private state: OrbState;
  private since: number;
  private moving = false;

  constructor(count: number, state: OrbState, now: number) {
    this.count = count;
    this.points = new Float32Array(count * STRIDE);
    this.target = new Float32Array(count * STRIDE);
    this.from = new Float32Array(count * STRIDE);
    this.state = state;
    this.since = now;
    bodyAt(this.points, state, count, 0);
  }

  set(state: OrbState, now: number, instant = false) {
    if (state === this.state) return;
    this.from.set(this.points);
    this.state = state;
    this.since = now;
    this.moving = !instant;
  }

  step(now: number, level = 0.5): Float32Array {
    const time = Math.max(0, now - this.since);
    bodyAt(this.target, this.state, this.count, time, level);
    if (!this.moving || time >= MORPH) {
      this.moving = false;
      this.points.set(this.target);
      return this.points;
    }
    for (let index = 0; index < this.count; index += 1) {
      const at = index * STRIDE;
      const wait = hash(index + 3) * 0.32;
      const e = smooth((time / MORPH - wait) / (1 - wait));
      const swing = Math.sin(e * Math.PI);
      const turn = swing * 0.55 * (hash(index + 71) > 0.5 ? 1 : -1);
      const x = this.from[at]! + (this.target[at]! - this.from[at]!) * e;
      const y = this.from[at + 1]! + (this.target[at + 1]! - this.from[at + 1]!) * e;
      const z = this.from[at + 2]! + (this.target[at + 2]! - this.from[at + 2]!) * e;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const out = 1 + swing * 0.1;
      this.points[at] = (x * cos + z * sin) * out;
      this.points[at + 1] = y * out;
      this.points[at + 2] = (-x * sin + z * cos) * out;
      for (let k = 3; k < STRIDE; k += 1) {
        this.points[at + k] = this.from[at + k]! + (this.target[at + k]! - this.from[at + k]!) * e;
      }
    }
    return this.points;
  }
}

/* Shared animation clock */
type Tick = (seconds: number) => void;
const ticks = new Set<Tick>();
let frameId = 0;

function runClock(milliseconds: number) {
  frameId = requestAnimationFrame(runClock);
  for (const tick of ticks) tick(milliseconds / 1000);
}

function joinClock(tick: Tick) {
  ticks.add(tick);
  if (ticks.size === 1) frameId = requestAnimationFrame(runClock);
  return () => {
    ticks.delete(tick);
    if (ticks.size === 0) cancelAnimationFrame(frameId);
  };
}

function useClock(canvas: { current: HTMLCanvasElement | null }, draw: Tick, changed: unknown) {
  const latest = useRef(draw);
  latest.current = draw;
  const [still, setStill] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setStill(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  useEffect(() => {
    const node = canvas.current;
    if (!node || still) return;
    let leave: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      leave?.();
      leave = entry?.isIntersecting ? joinClock((seconds) => latest.current(seconds)) : undefined;
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      leave?.();
    };
  }, [canvas, still]);

  useEffect(() => {
    if (!still) return;
    latest.current(performance.now() / 1000);
  }, [still, changed]);

  return still;
}

function contextOf(node: HTMLCanvasElement, width: number, height: number) {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(width * ratio);
  const h = Math.round(height * ratio);
  if (node.width !== w || node.height !== h) {
    node.width = w;
    node.height = h;
  }
  const context = node.getContext("2d");
  if (!context) return null;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  return context;
}

const TAIL = 12;
const TAIL_EVERY = 1 / 26;
const STILL_AT = 1.45;
const GLYPHS = ["\u00b7", ":", "+", "=", "x", "*", "%", "#", "@"];
const screenBuf = new Float32Array(48 * 48);

interface Trail {
  places: Float32Array;
  newest: number;
  filled: number;
  at: number;
}

const makeTrail = (count: number): Trail => ({
  places: new Float32Array(count * 3 * TAIL),
  newest: 0,
  filled: 0,
  at: -1,
});

function remember(trail: Trail, points: Float32Array, count: number, now: number) {
  if (now - trail.at < TAIL_EVERY && trail.filled > 0) return;
  trail.at = now;
  trail.newest = (trail.newest + 1) % TAIL;
  trail.filled = Math.min(TAIL, trail.filled + 1);
  const base = trail.newest * count * 3;
  for (let index = 0; index < count; index += 1) {
    trail.places[base + index * 3] = points[index * STRIDE]!;
    trail.places[base + index * 3 + 1] = points[index * STRIDE + 1]!;
    trail.places[base + index * 3 + 2] = points[index * STRIDE + 2]!;
  }
}

interface PaintArgs {
  context: CanvasRenderingContext2D;
  points: Float32Array;
  count: number;
  cx: number;
  cy: number;
  reach: number;
  size: number;
  finish: ThinkingOrbsFinish;
  colour: string;
  strength?: number;
  past?: Trail;
  lean?: { x: number; y: number; by: number };
}

function paint({ context, points, count, cx, cy, reach, size, finish, colour, strength = 1, lean, past }: PaintArgs) {
  context.fillStyle = colour;
  context.strokeStyle = colour;
  const radius = 0.42 + size * 0.0112;
  const lift = size >= 48 ? 1 : 0.62 + (Math.max(16, size) - 16) * (0.38 / 32);

  const px = (index: number) => {
    const at = index * STRIDE;
    const z = points[at + 2]!;
    const near = 1 / (1 - z * 0.16);
    let x = points[at]! * reach * near;
    let y = points[at + 1]! * reach * near;
    if (lean && lean.by > 0.01) {
      const dx = x - lean.x;
      const dy = y - lean.y;
      const distance = Math.hypot(dx, dy) || 1;
      const push = Math.exp(-((distance / (reach * 0.42)) ** 2)) * reach * 0.24 * lean.by;
      x += (dx / distance) * push;
      y += (dy / distance) * push;
    }
    return { x, y, z, ink: points[at + 3]! ** lift, size: points[at + 4]! };
  };
  const depthOf = (z: number) => Math.min(1, Math.max(0, (z + 1) / 2));

  if (finish === "halftone" || finish === "glyphs") {
    const typed = finish === "glyphs";
    const cells = typed
      ? Math.min(34, Math.max(7, Math.round(5 + size / 7.6)))
      : Math.min(48, Math.max(9, Math.round(7 + size / 5.2)));
    const span = reach * 2.3;
    const cell = span / cells;
    screenBuf.fill(0);
    const each = (cells * cells) / (count * 0.95);
    for (let index = 0; index < count; index += 1) {
      const p = px(index);
      const gx = (p.x + span / 2) / cell - 0.5;
      const gy = (p.y + span / 2) / cell - 0.5;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const value = p.ink * (0.15 + 0.85 * depthOf(p.z)) * p.size * Math.max(0.9, each * 0.8);
      for (let oy = 0; oy < 2; oy += 1) {
        for (let ox = 0; ox < 2; ox += 1) {
          const x = ix + ox;
          const y = iy + oy;
          if (x < 0 || y < 0 || x >= cells || y >= cells) continue;
          const share = (ox ? gx - ix : 1 - gx + ix) * (oy ? gy - iy : 1 - gy + iy);
          screenBuf[y * cells + x]! += value * share;
        }
      }
    }
    if (typed) {
      context.font = `600 ${cell * 1.18}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      for (let y = 0; y < cells; y += 1) {
        for (let x = 0; x < cells; x += 1) {
          const value = screenBuf[y * cells + x]!;
          if (value < 0.06) continue;
          const weight = Math.min(1, value);
          const glyph = GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(weight * GLYPHS.length))]!;
          context.globalAlpha = strength * (0.28 + 0.72 * weight);
          context.fillText(glyph, cx - span / 2 + (x + 0.5) * cell, cy - span / 2 + (y + 0.5) * cell);
        }
      }
      context.globalAlpha = 1;
      return;
    }
    context.globalAlpha = strength;
    context.beginPath();
    for (let y = 0; y < cells; y += 1) {
      for (let x = 0; x < cells; x += 1) {
        const value = screenBuf[y * cells + x]!;
        if (value < 0.05) continue;
        const r = cell * 0.56 * Math.sqrt(Math.min(1, value));
        const dx = cx - span / 2 + (x + 0.5 + (y % 2 ? 0.25 : -0.25)) * cell;
        const dy = cy - span / 2 + (y + 0.5) * cell;
        context.moveTo(dx + r, dy);
        context.arc(dx, dy, r, 0, Math.PI * 2);
      }
    }
    context.fill();
    context.globalAlpha = 1;
    return;
  }

  if (finish === "trails" && past && past.filled > 1) {
    context.lineCap = "round";
    for (let index = 0; index < count; index += 1) {
      const ink = points[index * STRIDE + 3]! ** lift;
      if (ink < 0.05) continue;
      const depth = depthOf(points[index * STRIDE + 2]!);
      let x0 = 0;
      let y0 = 0;
      for (let back = 0; back < past.filled; back += 1) {
        const at = ((past.newest - back + TAIL) % TAIL) * count * 3 + index * 3;
        const z = past.places[at + 2]!;
        const near = 1 / (1 - z * 0.16);
        const x = cx + past.places[at]! * reach * near;
        const y = cy + past.places[at + 1]! * reach * near;
        if (back > 0) {
          const fade = 1 - back / TAIL;
          context.globalAlpha = strength * Math.min(1, ink * (0.2 + 0.8 * depth)) * fade * 0.7;
          context.lineWidth = radius * 1.5 * (0.35 + 0.65 * fade) * points[index * STRIDE + 4]!;
          context.beginPath();
          context.moveTo(x0, y0);
          context.lineTo(x, y);
          context.stroke();
        }
        x0 = x;
        y0 = y;
      }
    }
  }

  if (finish === "links") {
    const limit = reach * 0.3;
    context.lineWidth = Math.max(0.5, size * 0.006);
    const shown = [];
    for (let index = 0; index < count; index += 1) shown.push(px(index));
    for (let a = 0; a < shown.length; a += 1) {
      const p = shown[a]!;
      if (p.ink < 0.06) continue;
      for (let b = a + 1; b < shown.length; b += 1) {
        const q = shown[b]!;
        if (q.ink < 0.06) continue;
        const dx = p.x - q.x;
        if (dx > limit || dx < -limit) continue;
        const dy = p.y - q.y;
        if (dy > limit || dy < -limit) continue;
        const dz = (p.z - q.z) * reach;
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (distance > limit) continue;
        context.globalAlpha =
          strength * (1 - distance / limit) * 0.75 * (p.ink + q.ink) * 0.5 * (0.2 + 0.8 * depthOf((p.z + q.z) / 2));
        context.beginPath();
        context.moveTo(cx + p.x, cy + p.y);
        context.lineTo(cx + q.x, cy + q.y);
        context.stroke();
      }
    }
  }

  for (let index = 0; index < count; index += 1) {
    const p = px(index);
    if (p.ink < 0.02) continue;
    const depth = depthOf(p.z);
    const r = radius * (0.6 + 0.6 * depth) * p.size * (finish === "links" ? 0.8 : finish === "trails" ? 0.72 : 1);
    context.globalAlpha = strength * Math.min(1, p.ink * (0.22 + 0.9 * depth));
    context.beginPath();
    context.arc(cx + p.x, cy + p.y, r, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

const SWEEP_STYLE_ID = "aurel-thinking-orbs-css";
const SWEEP_CSS = `
@keyframes aurel-orbs-sweep{from{background-position:100% 0}to{background-position:-150% 0}}
.aurel-orbs-shimmer{
  background:linear-gradient(90deg,rgba(250,247,242,0.50) 0%,rgba(250,247,242,0.50) 40%,#FFFFFF 50%,rgba(250,247,242,0.50) 60%,rgba(250,247,242,0.50) 100%);
  background-size:250% 100%;
  -webkit-background-clip:text;
  background-clip:text;
  color:transparent;
  animation:aurel-orbs-sweep 2.1s linear infinite;
}
@media (prefers-reduced-motion:reduce){
  .aurel-orbs-shimmer{animation:none;background:none;color:rgba(250,247,242,0.72)}
}
`;

function ensureOrbsStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(SWEEP_STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = SWEEP_STYLE_ID;
  el.textContent = SWEEP_CSS;
  document.head.appendChild(el);
}

const TONE_COLOR: Record<ThinkingOrbsTone, string> = {
  auto: "#FAF7F2",
  current: "currentColor",
  info: "#60A5FA",
  success: "#34D399",
  warning: "#FBBF24",
  destructive: "#FF453A",
};

const STATE_TONE: Partial<Record<OrbState, string>> = {
  done: "#34D399",
  error: "#FF453A",
  waiting: "#FBBF24",
};

const resolveColour = (tone: ThinkingOrbsTone, state: OrbState) =>
  tone === "auto" ? (STATE_TONE[state] ?? "#FAF7F2") : TONE_COLOR[tone];

interface OrbsContextValue {
  state: OrbState;
}
const OrbsContext = createContext<OrbsContextValue | null>(null);

export interface ThinkingOrbsProps {
  state?: ThinkingOrbsState;
  size?: number;
  finish?: ThinkingOrbsFinish;
  tone?: ThinkingOrbsTone;
  level?: number | { current: number };
  speed?: number;
  count?: number;
  interactive?: boolean;
  label?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

function ThinkingOrbsRoot({
  state = "thinking",
  size = 40,
  finish = "dots",
  tone = "auto",
  level = 0.5,
  speed = 1,
  count: countProp,
  interactive = size >= 40,
  label,
  className,
  style,
  children,
}: ThinkingOrbsProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const natural = Math.max(8, countProp ?? pointsFor(size));
  const count =
    finish === "links"
      ? Math.min(natural, 190)
      : finish === "trails"
      ? Math.max(24, Math.round(natural * 0.6))
      : natural;
  const swarm = useRef<Swarm | null>(null);
  const trail = useRef<Trail | null>(null);
  const clock = useRef({ last: 0, time: 0 });
  const lean = useRef({ x: 0, y: 0, by: 0, inside: false });

  useEffect(() => {
    ensureOrbsStyles();
  }, []);

  const draw = (seconds: number) => {
    const node = canvas.current;
    if (!node) return;
    const since = clock.current.last ? Math.min(0.1, seconds - clock.current.last) : 0;
    clock.current.last = seconds;
    clock.current.time += since * speed;
    const now = still ? seconds : clock.current.time;

    if (!swarm.current || swarm.current.count !== count) {
      swarm.current = new Swarm(count, state, still ? now - STILL_AT : now);
    }
    if (still) swarm.current.set(state, now - STILL_AT, true);
    else swarm.current.set(state, now);

    const context = contextOf(node, size, size);
    if (!context) return;
    const from = lean.current;
    from.by += ((from.inside ? 1 : 0) - from.by) * Math.min(1, since * 9);
    const loud = typeof level === "number" ? level : level.current;
    const points = swarm.current.step(now, Math.min(1, Math.max(0, loud)));
    if (finish === "trails") {
      if (!trail.current || trail.current.places.length !== count * 3 * TAIL) trail.current = makeTrail(count);
      remember(trail.current, points, count, now);
    }
    paint({
      context,
      points,
      past: finish === "trails" ? (trail.current ?? undefined) : undefined,
      count,
      cx: size / 2,
      cy: size / 2,
      reach: size * 0.43,
      size,
      finish,
      colour: getComputedStyle(node).color || "#FAF7F2",
      lean: interactive && !still ? from : undefined,
    });
  };

  const still = useClock(canvas, (seconds) => draw(seconds), `${state}${size}${finish}${tone}${count}`);

  return (
    <OrbsContext.Provider value={useMemo(() => ({ state }), [state])}>
      <span
        role="status"
        aria-label={label}
        data-state={state}
        className={className}
        style={{
          display: "inline-flex",
          minWidth: 0,
          alignItems: "center",
          gap: "10px",
          verticalAlign: "middle",
          color: "#FAF7F2",
          ...style,
        }}
      >
        <canvas
          ref={canvas}
          aria-hidden="true"
          style={{
            display: "block",
            flexShrink: 0,
            width: `${size}px`,
            height: `${size}px`,
            color: resolveColour(tone, state),
            transition: "color 600ms ease",
          }}
          onPointerMove={(event) => {
            if (!interactive) return;
            const box = event.currentTarget.getBoundingClientRect();
            lean.current.x = event.clientX - box.left - box.width / 2;
            lean.current.y = event.clientY - box.top - box.height / 2;
            lean.current.inside = true;
          }}
          onPointerLeave={() => {
            lean.current.inside = false;
          }}
        />
        {children}
      </span>
    </OrbsContext.Provider>
  );
}

const RESTING: ReadonlySet<OrbState> = new Set(["idle", "waiting", "done", "error"]);

export interface ThinkingOrbsLabelProps {
  children?: string;
  shimmer?: boolean;
  style?: CSSProperties;
}

function ThinkingOrbsLabel({ children, shimmer, style }: ThinkingOrbsLabelProps) {
  const orbs = useContext(OrbsContext);
  if (!orbs) throw new Error("ThinkingOrbs.Label must be used inside <ThinkingOrbs>.");
  const text = children ?? "";
  const [lines, setLines] = useState({ now: text, before: "" });
  const [turning, setTurning] = useState(false);
  const shown = useRef(text);

  useEffect(() => {
    if (text === shown.current) return;
    setLines({ now: text, before: shown.current });
    shown.current = text;
    setTurning(true);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setTurning(false));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [text]);

  const sweep = shimmer ?? !RESTING.has(orbs.state);

  return (
    <span
      style={{
        position: "relative",
        display: "grid",
        minWidth: 0,
        overflow: "hidden",
        fontSize: "13px",
        lineHeight: "20px",
        fontWeight: 500,
        letterSpacing: "-0.1px",
        ...style,
      }}
    >
      {lines.before ? (
        <span
          key={`out-${lines.before}`}
          aria-hidden="true"
          style={{
            gridColumnStart: 1,
            gridRowStart: 1,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            color: "rgba(250, 247, 242, 0.45)",
            transform: turning ? "translateY(0)" : "translateY(-100%)",
            opacity: turning ? 1 : 0,
            transition: "transform 420ms cubic-bezier(0.23,1,0.32,1), opacity 420ms cubic-bezier(0.23,1,0.32,1)",
          }}
        >
          {lines.before}
        </span>
      ) : null}
      <span
        key={`in-${lines.now}`}
        className={sweep ? "aurel-orbs-shimmer" : undefined}
        style={{
          gridColumnStart: 1,
          gridRowStart: 1,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          color: sweep ? undefined : "#FAF7F2",
          transform: turning ? "translateY(100%)" : "translateY(0)",
          opacity: turning ? 0 : 1,
          transition: turning
            ? "none"
            : "transform 420ms cubic-bezier(0.23,1,0.32,1), opacity 420ms cubic-bezier(0.23,1,0.32,1)",
        }}
      >
        {lines.now}
      </span>
    </span>
  );
}

export const ThinkingOrbs = Object.assign(ThinkingOrbsRoot, {
  Label: ThinkingOrbsLabel,
});

export { ThinkingOrbsLabel };
export default ThinkingOrbs;
