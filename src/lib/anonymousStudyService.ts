/**
 * Études anonymes de progression Aurel (RGPD / Apple Guideline 5.1.3)
 * - Opt-in strict (DÉSACTIVÉ par défaut).
 * - UUID v4 aléatoire purement local (jamais lié à l'e-mail, Shopify, IDFA ou HealthKit PII).
 * - Envoie uniquement des moyennes hebdomadaires anonymisées 1x/semaine vers Firebase.
 */

import type { DayMetrics } from '../types';

const OPT_IN_KEY = 'aurel_anon_study_optin_v1';
const ANON_ID_KEY = 'aurel_anon_study_uuid_v1';
const LAST_SENT_WEEK_KEY = 'aurel_anon_study_last_week_v1';
const SUBMIT_ENDPOINT = 'https://submitanonymousstudy-2zcksyfzxq-ew.a.run.app';

export function isAnonymousStudyEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(OPT_IN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAnonymousStudyEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OPT_IN_KEY, enabled ? '1' : '0');
    if (enabled && !localStorage.getItem(ANON_ID_KEY)) {
      localStorage.setItem(ANON_ID_KEY, generateAnonUuid());
    }
  } catch (_) {}
}

function generateAnonUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getOrCreateAnonId(): string {
  if (typeof window === 'undefined') return generateAnonUuid();
  try {
    const existing = localStorage.getItem(ANON_ID_KEY);
    if (existing && existing.length >= 16) return existing;
    const fresh = generateAnonUuid();
    localStorage.setItem(ANON_ID_KEY, fresh);
    return fresh;
  } catch {
    return generateAnonUuid();
  }
}

function getCurrentIsoWeekIndex(): number {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const days = Math.floor((now.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000));
  const week = Math.ceil((days + startOfYear.getDay() + 1) / 7);
  return now.getFullYear() * 100 + week;
}

/**
 * Envoie au plus 1x par semaine les moyennes anonymes si et seulement si l'utilisateur a activé l'opt-in.
 */
export async function submitWeeklyAnonymousStudyIfOptedIn(weekData: DayMetrics[]): Promise<boolean> {
  if (!isAnonymousStudyEnabled() || !Array.isArray(weekData) || weekData.length === 0) {
    return false;
  }

  const weekIndex = getCurrentIsoWeekIndex();
  try {
    if (localStorage.getItem(LAST_SENT_WEEK_KEY) === String(weekIndex)) {
      return false;
    }
  } catch (_) {}

  const validDays = weekData.filter((d) => d && (d.score > 0 || d.hrv > 0 || d.restingBpm > 0));
  if (validDays.length === 0) return false;

  const avg = (vals: number[]): number | null => {
    const filtered = vals.filter((v) => Number.isFinite(v) && v > 0);
    if (filtered.length === 0) return null;
    return Math.round((filtered.reduce((a, b) => a + b, 0) / filtered.length) * 10) / 10;
  };

  const payload = {
    anonId: getOrCreateAnonId(),
    weekIndex,
    avgSleepMin: avg(validDays.map((d) => (d.sleep?.deepMin || 0) + (d.sleep?.remMin || 0) + (d.sleep?.lightMin || 0))),
    avgHrv: avg(validDays.map((d) => d.hrv)),
    avgRestingBpm: avg(validDays.map((d) => d.restingBpm)),
    avgRecovery: avg(validDays.map((d) => d.score)),
  };

  try {
    const res = await fetch(SUBMIT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      try {
        localStorage.setItem(LAST_SENT_WEEK_KEY, String(weekIndex));
      } catch (_) {}
      return true;
    }
  } catch (_) {}
  return false;
}
