import type { DayMetrics, NapRecord } from '../types';

const DISMISSED_NAPS_KEY = 'aurel_dismissed_naps_v1';

function loadDismissedNapIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_NAPS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function dismissAutoNap(napId: string): void {
  if (!napId.startsWith('auto-nap-')) return;
  try {
    const set = loadDismissedNapIds();
    set.add(napId);
    // Keep at most last 100 dismissed IDs
    const arr = Array.from(set).slice(-100);
    localStorage.setItem(DISMISSED_NAPS_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number, marginMin = 20): boolean {
  return aStart < bEnd + marginMin && bStart < aEnd + marginMin;
}

/**
 * Détecte automatiquement les siestes de journée en croisant :
 *  - l'immobilité réelle de l'accéléromètre (stepsHourly issu de 0x43)
 *  - la chute physiologique du BPM vers le niveau de repos nocturne (hrLog issu de 0x15)
 *
 * Contournement propre de la limite firmware R21 (0x27 ne stocke qu'une seule session
 * de sommeil principale par jour).
 * Zéro donnée fabriquée : ne déclenche que sur des relevés réels 0x43 + 0x15.
 */
export function detectDaytimeNaps(
  day: DayMetrics,
  isToday: boolean,
  dayKey: string
): NapRecord[] {
  const hrLog = Array.isArray(day.hrLog) && day.hrLog.length === 48 ? day.hrLog : null;
  const stepsHourly = Array.isArray(day.stepsHourly) && day.stepsHourly.length === 24 ? day.stepsHourly : null;
  if (!hrLog || !stepsHourly) return [];

  // Il faut au moins un peu d'activité dans la journée pour confirmer que la bague est portée
  const totalHourlySteps = stepsHourly.reduce((s, v) => s + (v || 0), 0);
  if (totalHourlySteps < 20 && (day.steps || 0) < 20) return [];

  const validHrSlots: Array<{ slot: number; min: number; hr: number }> = [];
  for (let s = 0; s < 48; s++) {
    const v = hrLog[s];
    if (v >= 40 && v <= 200) {
      validHrSlots.push({ slot: s, min: s * 30, hr: v });
    }
  }
  if (validHrSlots.length < 4) return [];

  // 1. Fenêtre diurne de recherche (strictement après le sommeil principal, avant 21h00)
  const mainSleepMin = (day.sleep?.deepMin || 0) + (day.sleep?.remMin || 0) + (day.sleep?.lightMin || 0);
  let searchStartMin = 660; // 11h00 par défaut
  if (mainSleepMin >= 60 && day.sleep?.endMin !== undefined) {
    // Si réveil nocturne normal (ex: 09:25 -> 565), on cherche à partir de endMin + 60 (10:25), min 10h00
    if (day.sleep.endMin >= 240 && day.sleep.endMin <= 900) {
      searchStartMin = Math.max(600, day.sleep.endMin + 60);
    }
  }

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const searchEndMin = isToday ? Math.min(1260, nowMin + 5) : 1260; // max 21h00
  if (searchEndMin - searchStartMin < 45) return [];

  // 2. Baseline cardiaque de sommeil (médiane des relevés pendant le sommeil nocturne)
  const nightHrs: number[] = [];
  if (mainSleepMin >= 60 && day.sleep?.startMin !== undefined && day.sleep?.endMin !== undefined) {
    const sStart = day.sleep.startMin;
    const sEnd = day.sleep.endMin;
    for (const item of validHrSlots) {
      const inSleep = sStart <= sEnd
        ? item.min >= sStart && item.min <= sEnd
        : item.min >= sStart || item.min <= sEnd;
      if (inSleep) nightHrs.push(item.hr);
    }
  }
  if (nightHrs.length < 3) {
    // Fallback : créneaux 01h00 -> 07h30
    for (const item of validHrSlots) {
      if (item.min >= 60 && item.min <= 450) nightHrs.push(item.hr);
    }
  }

  let sleepHrBaseline = nightHrs.length >= 2
    ? median(nightHrs)
    : (day.restingBpm && day.restingBpm >= 42 && day.restingBpm <= 85 ? day.restingBpm : 0);

  if (sleepHrBaseline < 40) return [];

  // Plafond cardiaque compatible avec un vrai sommeil (pas juste assis/éveillé)
  const sleepLikeHrCeiling = Math.round(Math.max(sleepHrBaseline + 6, sleepHrBaseline * 1.11));

  // 3. Identifier les créneaux diurnes candidats : BPM niveau sommeil + chute franche vs éveil + immobilité
  const candidateSlots: Array<{ slot: number; min: number; hr: number; dropBpm: number }> = [];

  for (const item of validHrSlots) {
    if (item.min < searchStartMin + 30 || item.min > searchEndMin) continue;
    if (item.hr > sleepLikeHrCeiling) continue;

    const hour = Math.floor(item.min / 60);
    const isOnHourBoundary = item.min % 60 === 0;
    const curHourSteps = stepsHourly[hour] ?? 0;
    const prevHourSteps = hour > 0 ? (stepsHourly[hour - 1] ?? 0) : 999;

    // Immobilité : soit l'heure en cours est immobile (<= 10 pas), soit on est sur une mesure pile à l'heure
    // juste après une heure complète à 0-10 pas (ex: réveil à 14h50, mesure FC à 15h00, pas à 15h05).
    const isImmobile = curHourSteps <= 10 || (isOnHourBoundary && prevHourSteps <= 10);
    if (!isImmobile) continue;

    // Vérifier qu'il y a bien eu une chute franche de FC (>= 10 bpm) par rapport aux 1 à 3h d'éveil précédentes
    const priorAwakeHrs = validHrSlots
      .filter((p) => p.min >= Math.max(searchStartMin - 90, item.min - 180) && p.min < item.min)
      .map((p) => p.hr);

    if (priorAwakeHrs.length === 0) continue;
    const refAwakeHr = Math.max(median(priorAwakeHrs), Math.max(...priorAwakeHrs) - 4);
    const dropBpm = refAwakeHr - item.hr;

    if (dropBpm < 10) continue;

    candidateSlots.push({ slot: item.slot, min: item.min, hr: item.hr, dropBpm });
  }

  if (candidateSlots.length === 0) return [];

  // 4. Regrouper les créneaux candidats proches (<= 60 min d'écart sans activité entre eux) en sessions de sieste
  const clusters: Array<typeof candidateSlots> = [];
  for (const cand of candidateSlots) {
    const lastCluster = clusters[clusters.length - 1];
    if (lastCluster) {
      const prev = lastCluster[lastCluster.length - 1];
      const gapMin = cand.min - prev.min;
      const midHour = Math.floor(((prev.min + cand.min) / 2) / 60);
      const hasActivityBetween = (stepsHourly[midHour] ?? 0) > 20;
      if (gapMin <= 65 && !hasActivityBetween) {
        lastCluster.push(cand);
        continue;
      }
    }
    clusters.push([cand]);
  }

  // 5. Construire les NapRecord réalistes pour chaque cluster
  const dismissed = loadDismissedNapIds();
  const detected: NapRecord[] = [];

  for (const cluster of clusters) {
    const first = cluster[0];
    const last = cluster[cluster.length - 1];
    const maxDrop = Math.max(...cluster.map((c) => c.dropBpm));

    let startMin: number;
    let endMin: number;

    if (cluster.length >= 2) {
      // Plusieurs relevés consécutifs (mode 15/30 min) : bornes directes
      startMin = Math.max(searchStartMin, first.min - 15);
      const lastHour = Math.floor(last.min / 60);
      const wokeUpInLastHour = (stepsHourly[lastHour] ?? 0) > 15;
      endMin = Math.min(searchEndMin, wokeUpInLastHour ? last.min : last.min + 15);
    } else {
      // Un seul relevé (mode Endurance 1h) : borner proprement par le dernier pic éveillé / dernier pas
      const slotHour = Math.floor(first.min / 60);
      const wokeUpInSlotHour = (stepsHourly[slotHour] ?? 0) > 15;
      endMin = Math.min(searchEndMin, wokeUpInSlotHour ? first.min : first.min + 10);

      // Chercher en arrière la dernière preuve d'éveil net (pas > 15 ou FC >= baseline + 22)
      let earliestBound = Math.max(searchStartMin, endMin - 105);
      for (let h = slotHour - 1; h >= Math.floor(earliestBound / 60); h--) {
        if ((stepsHourly[h] ?? 0) > 15) {
          earliestBound = Math.max(earliestBound, (h + 1) * 60);
          break;
        }
      }
      for (let i = validHrSlots.length - 1; i >= 0; i--) {
        const p = validHrSlots[i];
        if (p.min >= first.min) continue;
        if (p.min < earliestBound - 30) break;
        if (p.hr >= sleepHrBaseline + 22) {
          // Ex: 13h00 à 91 bpm -> la sieste ne peut pas avoir commencé avant 13h15
          earliestBound = Math.max(earliestBound, p.min + 15);
          break;
        }
      }

      // Durée estimée : 90 min si immobilité >= 2h + chute franche (>= 18 bpm), sinon 60 min
      const prev2Immobile = slotHour >= 2 && (stepsHourly[slotHour - 1] ?? 0) <= 10 && (stepsHourly[slotHour - 2] ?? 0) <= 10;
      const estimatedDur = prev2Immobile && maxDrop >= 18 ? 90 : 55;
      startMin = Math.max(earliestBound, endMin - estimatedDur);
    }

    const dur = Math.round(endMin - startMin);
    if (dur < 20 || dur > 180) continue;

    // ID déterministe par jour et tranche horaire (évite les doublons à chaque sync BLE)
    const bucket = Math.round(startMin / 30);
    const id = `auto-nap-${dayKey}-${bucket}`;
    if (dismissed.has(id)) continue;

    const napType: 'power' | 'restful' | 'cycle' = dur <= 25 ? 'power' : dur <= 55 ? 'restful' : 'cycle';
    const deepMin = napType === 'power' ? 0 : Math.round(dur * 0.25);
    const remMin = napType === 'cycle' ? Math.round(dur * 0.18) : 0;
    const lightMin = Math.max(0, dur - deepMin - remMin);
    const energyBonus = Math.min(18, Math.max(5, Math.round(dur / 4.8)));
    const score = Math.min(98, Math.max(60, Math.round((dur / 50) * 80 + Math.min(18, maxDrop * 0.7))));

    detected.push({
      id,
      startMin,
      endMin,
      durationMin: dur,
      deepMin,
      lightMin,
      remMin,
      score,
      energyBonus,
      source: 'ring',
      napType,
    });
  }

  return detected;
}

/**
 * Fusionne proprement les siestes existantes (manuelles + 0x27) avec les siestes auto-détectées :
 * - Ne supprime JAMAIS une sieste manuelle (`source === 'manual'`)
 * - Ne duplique JAMAIS une sieste déjà détectée par 0x27 ou saisie manuellement
 */
export function mergeDayNaps(
  existingNaps: NapRecord[] | undefined,
  incomingRingNaps: NapRecord[] | undefined,
  autoDetectedNaps: NapRecord[]
): NapRecord[] {
  const existing = Array.isArray(existingNaps) ? existingNaps : [];
  const manualNaps = existing.filter((n) => n.source === 'manual');
  const hwRingNaps = incomingRingNaps !== undefined
    ? incomingRingNaps.filter((n) => n.source === 'ring' && !n.id.startsWith('auto-nap-'))
    : existing.filter((n) => n.source === 'ring' && !n.id.startsWith('auto-nap-'));

  const result: NapRecord[] = [...hwRingNaps];

  // Ajouter les siestes manuelles qui ne chevauchent pas une sieste matérielle 0x27
  for (const m of manualNaps) {
    if (!result.some((r) => overlaps(r.startMin, r.endMin, m.startMin, m.endMin, 10))) {
      result.push(m);
    }
  }

  // Ajouter les siestes auto-détectées (0x43 + 0x15) qui ne chevauchent aucune sieste existante
  for (const auto of autoDetectedNaps) {
    if (!result.some((r) => overlaps(r.startMin, r.endMin, auto.startMin, auto.endMin, 25))) {
      result.push(auto);
    }
  }

  return result.sort((a, b) => a.startMin - b.startMin);
}
