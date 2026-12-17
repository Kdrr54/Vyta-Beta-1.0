/**
 * Suivi temporaire d'autonomie batterie (Lab interne)
 * Enregistre l'heure de la dernière charge à 100 % et chaque chute de %
 * pour mesurer l'autonomie réelle jour/nuit sur la bague R21.
 */

export interface BatterySample {
  ts: number;
  pct: number;
  charging: boolean;
}

export interface BatteryTrackerState {
  startedAt: number;
  startPct: number;
  lastPct: number;
  wasCharging: boolean;
  samples: BatterySample[];
}

export interface BatteryTrackerStats {
  startedAt: number;
  startPct: number;
  currentPct: number;
  elapsedMs: number;
  dropPct: number;
  pctPerHour: number | null;
  estTotalDays: number | null;
  samples: BatterySample[];
}

const STORAGE_KEY = 'aurel_temp_battery_lab_v1';

export function loadBatteryTracker(): BatteryTrackerState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BatteryTrackerState;
    if (!parsed || typeof parsed.startedAt !== 'number' || !Array.isArray(parsed.samples)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveBatteryTracker(state: BatteryTrackerState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function resetBatteryTracker(currentPct = 100): BatteryTrackerState {
  const now = Date.now();
  const pct = currentPct > 0 && currentPct <= 100 ? Math.round(currentPct) : 100;
  const state: BatteryTrackerState = {
    startedAt: now,
    startPct: pct,
    lastPct: pct,
    wasCharging: false,
    samples: [{ ts: now, pct, charging: false }],
  };
  saveBatteryTracker(state);
  return state;
}

export function recordBatterySample(pctInput: number, isCharging: boolean): BatteryTrackerState | null {
  const pct = Math.round(pctInput);
  if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return null;

  const now = Date.now();
  const existing = loadBatteryTracker();

  // Premier démarrage ou débranchement du chargeur :
  // On cale TOUJOURS le chrono sur le vrai % hors chargeur (le socle surestime souvent à 99-100% ⚡).
  const reachedFullAfterDrain = existing && !isCharging && pct >= 99 && existing.lastPct <= 96;
  const unpluggedNow = existing && existing.wasCharging && !isCharging;

  if (!existing || reachedFullAfterDrain || unpluggedNow) {
    const fresh: BatteryTrackerState = {
      startedAt: now,
      startPct: pct,
      lastPct: pct,
      wasCharging: isCharging,
      samples: [{ ts: now, pct, charging: isCharging }],
    };
    saveBatteryTracker(fresh);
    return fresh;
  }

  // Si toujours sur le chargeur à 100%, décaler startedAt au moment où elle quitte le chargeur
  if (isCharging && pct >= 99) {
    existing.startedAt = now;
    existing.startPct = pct;
  }

  const lastSample = existing.samples[existing.samples.length - 1];
  const pctChanged = !lastSample || lastSample.pct !== pct || lastSample.charging !== isCharging;
  const timeElapsed = !lastSample || now - lastSample.ts >= 30 * 60 * 1000;

  if (pctChanged || timeElapsed) {
    existing.samples.push({ ts: now, pct, charging: isCharging });
    if (existing.samples.length > 120) {
      existing.samples = existing.samples.slice(-120);
    }
  }

  existing.lastPct = pct;
  existing.wasCharging = isCharging;
  saveBatteryTracker(existing);
  return existing;
}

export function getBatteryTrackerStats(livePct?: number): BatteryTrackerStats | null {
  const state = loadBatteryTracker();
  if (!state) return null;

  const currentPct =
    livePct && livePct > 0 && livePct <= 100 ? Math.round(livePct) : state.lastPct;
  const elapsedMs = Math.max(0, Date.now() - state.startedAt);
  const elapsedHours = elapsedMs / 3600000;
  const dropPct = Math.max(0, state.startPct - currentPct);

  const pctPerHour =
    elapsedHours >= 0.5 && dropPct >= 1
      ? parseFloat((dropPct / elapsedHours).toFixed(2))
      : null;

  const estTotalDays =
    pctPerHour && pctPerHour > 0
      ? parseFloat((100 / (pctPerHour * 24)).toFixed(1))
      : null;

  return {
    startedAt: state.startedAt,
    startPct: state.startPct,
    currentPct,
    elapsedMs,
    dropPct,
    pctPerHour,
    estTotalDays,
    samples: [...state.samples].reverse(),
  };
}

export function formatBatteryElapsed(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}j ${hours}h ${String(mins).padStart(2, '0')}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins} min`;
}
