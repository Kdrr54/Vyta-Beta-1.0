import React, { useState, useMemo } from 'react';
import { AnimatedSheet } from './ui/AnimatedSheet';
import { useApp } from '../context/AppContext';
import { weekMetrics, TODAY_INDEX, buildHypnogram, statusFor, emptyDayMetrics } from '../data/health';
import { WeekSelector } from './WeekSelector';
import { fmtDuration } from '../lib/format';
import {
  Moon,
  Sparkles,
  Heart,
  Droplets,
  Thermometer,
  Activity,
  Clock,
  Zap,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Sun,
  Plus,
  Trash2,
  X,
  Layers,
  Info,
  Wind,
  Edit3,
  Check,
} from 'lucide-react';

export const SleepScreen: React.FC = () => {
  const { selectedDay, language, setTab, openMetricDetail, weekData, isFirstLaunch, deleteNap, openModal, updateSleepSession } = useApp();
  const dayData = (weekData && weekData[selectedDay]) || (isFirstLaunch ? emptyDayMetrics : (weekMetrics[selectedDay] || weekMetrics[TODAY_INDEX]));
  const sleep = dayData.sleep;
  const naps = dayData.naps || [];

  const [activeStageId, setActiveStageId] = useState<string | null>(null);
  const [hoverBlockIndex, setHoverBlockIndex] = useState<number | null>(null);
  const [showClinicalRatioModal, setShowClinicalRatioModal] = useState<boolean>(false);
  const [showAdjustSleepModal, setShowAdjustSleepModal] = useState<boolean>(false);
  const [modalBedtime, setModalBedtime] = useState<string>(() => {
    if (sleep.startMin !== undefined && sleep.startMin > 0) {
      const h = Math.floor(sleep.startMin / 60);
      const m = sleep.startMin % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return '23:30';
  });
  const [modalWakeup, setModalWakeup] = useState<string>(() => {
    if (sleep.endMin !== undefined && sleep.endMin > 0) {
      const h = Math.floor(sleep.endMin / 60);
      const m = sleep.endMin % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return '07:30';
  });

  const isEn = language === 'en';

  const parseTimeToMin = (t: string): number => {
    const parts = t.split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    return h * 60 + m;
  };

  const calculatedDurationMin = useMemo(() => {
    const s = parseTimeToMin(modalBedtime);
    const e = parseTimeToMin(modalWakeup);
    let diff = e - s;
    if (diff <= 0) diff += 1440;
    return diff;
  }, [modalBedtime, modalWakeup]);

  const calculatedDurationStr = useMemo(() => {
    const h = Math.floor(calculatedDurationMin / 60);
    const m = calculatedDurationMin % 60;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }, [calculatedDurationMin]);

  const calculatedScore = useMemo(() => {
    const durationRatio = Math.min(1, Math.max(0, calculatedDurationMin) / 480);
    const durScore = Math.round(durationRatio * 92);
    const qualityBonus = Math.round(7 * durationRatio);
    return Math.min(99, Math.max(1, durScore + qualityBonus));
  }, [calculatedDurationMin]);

  const handleSaveSleepSession = () => {
    const s = parseTimeToMin(modalBedtime);
    const e = parseTimeToMin(modalWakeup);
    updateSleepSession(selectedDay, s, e);
    setShowAdjustSleepModal(false);
  };

  // Calculs mémoïsés pour garantir 60 FPS constants sans saccades
  const totalMin = useMemo(() => {
    return (sleep.deepMin || 0) + (sleep.remMin || 0) + (sleep.lightMin || 0) + (sleep.awakeMin || 0);
  }, [sleep.deepMin, sleep.remMin, sleep.lightMin, sleep.awakeMin]);

  const effectiveMin = useMemo(() => {
    return Math.max(0, totalMin - (sleep.awakeMin || 0));
  }, [totalMin, sleep.awakeMin]);

  const hasSlept = useMemo(() => {
    return !isFirstLaunch && totalMin >= 45 && (sleep.score || 0) > 0;
  }, [isFirstLaunch, totalMin, sleep.score]);

  const deepPct = useMemo(() => (hasSlept && totalMin > 0 ? Math.round((sleep.deepMin / totalMin) * 100) : 0), [hasSlept, totalMin, sleep.deepMin]);
  const remPct = useMemo(() => (hasSlept && totalMin > 0 ? Math.round((sleep.remMin / totalMin) * 100) : 0), [hasSlept, totalMin, sleep.remMin]);
  const lightPct = useMemo(() => (hasSlept && totalMin > 0 ? Math.round((sleep.lightMin / totalMin) * 100) : 0), [hasSlept, totalMin, sleep.lightMin]);
  const awakePct = useMemo(() => (hasSlept && totalMin > 0 ? Math.max(1, 100 - (deepPct + remPct + lightPct)) : 0), [hasSlept, totalMin, deepPct, remPct, lightPct]);
  const efficiency = useMemo(() => (hasSlept && totalMin > 0 ? Math.round((effectiveMin / totalMin) * 100) : 0), [hasSlept, totalMin, effectiveMin]);

  // Synchronise les heures lors de l'ouverture ou du changement de jour
  React.useEffect(() => {
    if (hasSlept && sleep.startMin !== undefined && sleep.startMin > 0) {
      const h = Math.floor(sleep.startMin / 60);
      const m = sleep.startMin % 60;
      setModalBedtime(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    } else {
      setModalBedtime('23:30');
    }
    if (hasSlept && sleep.endMin !== undefined && sleep.endMin > 0) {
      const h = Math.floor(sleep.endMin / 60);
      const m = sleep.endMin % 60;
      setModalWakeup(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    } else {
      setModalWakeup('07:30');
    }
  }, [selectedDay, hasSlept, sleep.startMin, sleep.endMin]);

  const fmtClockMin = (min?: number) => {
    if (min === undefined || min === null || isNaN(min)) return '--:--';
    const norm = ((Math.round(min) % 1440) + 1440) % 1440;
    const h = Math.floor(norm / 60);
    const m = norm % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const bedtimeStr = hasSlept && sleep.startMin !== undefined ? fmtClockMin(sleep.startMin) : '--:--';
  const wakeStr = hasSlept && sleep.endMin !== undefined ? fmtClockMin(sleep.endMin) : '--:--';
  const cycleCount = hasSlept && totalMin > 0 ? Math.max(1, Math.round(totalMin / 90)) : 0;

  const hypnogramTimeLabels = useMemo(() => {
    if (!hasSlept || sleep.startMin === undefined || sleep.endMin === undefined) {
      return ['--:--', '--:--', '--:--', '--:--', '--:--'];
    }
    const s = sleep.startMin > sleep.endMin ? sleep.startMin - 1440 : sleep.startMin;
    const e = sleep.endMin;
    return [0, 0.25, 0.5, 0.75, 1].map((t) => fmtClockMin(s + (e - s) * t));
  }, [hasSlept, sleep.startMin, sleep.endMin]);

  const stages = useMemo(() => [
    {
      id: 'deep',
      label: isEn ? 'Deep Sleep' : 'Sommeil Profond',
      target: '20 – 25%',
      targetRange: [20, 25],
      minutes: sleep.deepMin,
      pct: deepPct,
      color: '#6366F1',
      tag: isEn ? 'Physical Repair' : 'Régénération physique',
      desc: isEn
        ? 'Physical repair, muscle growth, cellular rejuvenation and growth hormone release.'
        : 'Réparation physique, régénération musculaire et sécrétion d’hormone de croissance.',
      status: !hasSlept ? (isEn ? 'Pending' : 'En attente') : (deepPct >= 20 ? (isEn ? 'Optimal' : 'Optimal') : (isEn ? 'Low' : 'À améliorer')),
    },
    {
      id: 'rem',
      label: isEn ? 'REM Sleep' : 'Sommeil Paradoxal',
      target: '20 – 25%',
      targetRange: [20, 25],
      minutes: sleep.remMin,
      pct: remPct,
      color: '#A855F7',
      tag: isEn ? 'Memory & Brain' : 'Mémoire & Plasticité',
      desc: isEn
        ? 'Memory consolidation, creative synthesis, emotional regulation, and vivid dreams.'
        : 'Consolidation de la mémoire, régulation des émotions et clarté mentale.',
      status: !hasSlept ? (isEn ? 'Pending' : 'En attente') : (remPct >= 20 ? (isEn ? 'Ideal' : 'Idéal') : (isEn ? 'Low' : 'À améliorer')),
    },
    {
      id: 'light',
      label: isEn ? 'Light Sleep' : 'Sommeil Léger',
      target: '45 – 55%',
      targetRange: [45, 55],
      minutes: sleep.lightMin,
      pct: lightPct,
      color: '#38BDF8',
      tag: isEn ? 'Nervous Rest' : 'Détente nerveuse',
      desc: isEn
        ? 'Neuromuscular transition and core body temperature reduction.'
        : 'Transition neuromusculaire, stabilisation du rythme cardiaque et détente corporelle.',
      status: !hasSlept ? (isEn ? 'Pending' : 'En attente') : (isEn ? 'Balanced' : 'Équilibré'),
    },
    {
      id: 'awake',
      label: isEn ? 'Awake & Arousals' : 'Éveil & Micro-réveils',
      target: '< 10%',
      targetRange: [0, 10],
      minutes: sleep.awakeMin,
      pct: awakePct,
      color: 'rgba(226, 232, 240, 0.65)',
      tag: isEn ? 'Micro-transitions' : 'Micro-transitions',
      desc: isEn
        ? 'Natural physiological micro-arousals during ultradian 90-min cycle transitions.'
        : 'Micro-éveils physiologiques naturels lors des transitions de cycle de 90 min.',
      status: !hasSlept ? (isEn ? 'Pending' : 'En attente') : (awakePct <= 10 ? (isEn ? 'Calm' : 'Calme') : (isEn ? 'Restless' : 'Agité')),
    },
  ], [isEn, sleep.deepMin, sleep.remMin, sleep.lightMin, sleep.awakeMin, deepPct, remPct, lightPct, awakePct, hasSlept]);

  // Hypnogramme uniquement calculé si du sommeil nocturne réel existe
  const hypnogram = useMemo(() => (hasSlept ? buildHypnogram(sleep) : []), [hasSlept, sleep]);

  // Biomarqueurs strictement nocturnes
  const nocturnalBpmVal = hasSlept && dayData.minBpm && dayData.minBpm >= 40 ? dayData.minBpm : (hasSlept && dayData.restingBpm ? dayData.restingBpm : null);
  const nocturnalHrvVal = hasSlept && dayData.hrv && dayData.hrv > 0 ? dayData.hrv : null;
  const nocturnalRespVal = hasSlept && dayData.resp && dayData.resp > 0 ? dayData.resp : null;
  const nocturnalSpo2Val = hasSlept && dayData.spo2 && dayData.spo2 >= 70 ? Math.round(dayData.spo2) : null;
  const nocturnalTempDeltaVal = hasSlept && dayData.tempDelta !== undefined && dayData.tempDelta !== 0
    ? (dayData.tempDelta > 0 ? `+${dayData.tempDelta}` : `${dayData.tempDelta}`)
    : (hasSlept && dayData.skinTemp ? `${(dayData.skinTemp - 36.5).toFixed(1)}` : null);

  return (
    <div
      className="screen-container sleep-screen-view"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        padding: '0 16px 24px 16px',
      }}
    >
      {/* 0. RETOUR VERS SANTÉ */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '6px',
        }}
      >
        <button
          type="button"
          onClick={() => setTab('health')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 13px 7px 9px',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(255, 248, 240, 0.12)',
            color: '#FAF7F2',
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <ChevronLeft size={16} strokeWidth={2.2} />
          <span>{isEn ? 'Health' : 'Santé'}</span>
        </button>

        <span
          style={{
            fontSize: '12px',
            fontWeight: 600,
            color: 'rgba(250, 247, 242, 0.55)',
            letterSpacing: '0.02em',
          }}
        >
          {isEn ? 'Sleep & Recovery' : 'Sommeil & Récupération'}
        </span>
      </div>

      {/* 1. SÉLECTEUR DE JOUR (SEMAINE) */}
      <WeekSelector />

      <div
        key={selectedDay}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {!hasSlept ? (
          /* État compact quand aucune nuit n'est encore enregistrée (Évite le grand trou noir et le défilement inutile) */
          <div
            className="aurel-bento-card"
            style={{
              width: '100%',
              padding: '18px 20px',
              borderRadius: '26px',
              background: 'radial-gradient(ellipse at 50% 115%, rgba(129, 140, 248, 0.26) 0%, rgba(99, 102, 241, 0.08) 45%, rgba(10, 10, 12, 0.96) 78%), #0A0A0C',
              borderTop: '1px solid rgba(255, 248, 240, 0.16)',
              borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
              borderRight: '1px solid rgba(255, 248, 240, 0.12)',
              borderBottom: '1.5px solid rgba(129, 140, 248, 0.65)',
              boxShadow: '0 14px 32px rgba(0, 0, 0, 0.55), 0 4px 20px rgba(129, 140, 248, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: 'rgba(167, 139, 250, 0.16)',
                    border: '1px solid rgba(167, 139, 250, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Moon size={14} color="#A78BFA" />
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: '#FAF7F2' }}>
                  {isEn ? 'Sleep Architecture' : 'Score de Sommeil'}
                </span>
              </div>

              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  color: '#A78BFA',
                  background: 'rgba(167, 139, 250, 0.12)',
                  border: '1px solid rgba(167, 139, 250, 0.35)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {isEn ? 'Awaiting night' : 'En attente'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: '#FAF7F2', display: 'block' }}>
                  {isEn ? 'No sleep recorded yet' : 'Aucune nuit enregistrée'}
                </span>
                <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.55)', lineHeight: 1.35, display: 'block', marginTop: '2px' }}>
                  {isEn ? 'Wear your ring tonight or adjust hours manually.' : 'Portez votre bague cette nuit ou ajustez vos horaires.'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowAdjustSleepModal(true)}
                style={{
                  background: 'linear-gradient(135deg, rgba(167, 139, 250, 0.25) 0%, rgba(129, 140, 248, 0.15) 100%)',
                  border: '1px solid rgba(167, 139, 250, 0.45)',
                  borderRadius: '12px',
                  padding: '8px 14px',
                  color: '#A78BFA',
                  fontSize: '11px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  cursor: 'pointer',
                  flexShrink: 0,
                  boxShadow: '0 2px 10px rgba(167, 139, 250, 0.15)',
                }}
              >
                <Edit3 size={12} />
                <span>{isEn ? 'Log Sleep' : 'Renseigner'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* 2. HERO SCORE & SOMMEIL RÉPARATEUR (STYLE ÉPURÉ OURA / APPLE HEALTH) */}
            <div
              className="aurel-bento-card"
              style={{
                position: 'relative',
                width: '100%',
                padding: '20px 22px',
                borderRadius: '26px',
                background: 'radial-gradient(ellipse at 50% 115%, rgba(129, 140, 248, 0.30) 0%, rgba(99, 102, 241, 0.10) 45%, rgba(10, 10, 12, 0.96) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(129, 140, 248, 0.72)',
                boxShadow: '0 16px 36px rgba(0, 0, 0, 0.58), 0 4px 22px rgba(129, 140, 248, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
                userSelect: 'none',
              }}
            >
          {/* Top Row: Pill Tag + Status */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: 'rgba(167, 139, 250, 0.16)',
                  border: '1px solid rgba(167, 139, 250, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Moon size={14} color="#A78BFA" />
              </span>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#FAF7F2' }}>
                {isEn ? 'Sleep Architecture' : 'Score de Sommeil'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setShowAdjustSleepModal(true)}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  borderRadius: '999px',
                  padding: '3px 9px',
                  color: 'rgba(250, 247, 242, 0.85)',
                  fontSize: '10px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                }}
                title={isEn ? 'Adjust sleep hours' : 'Ajuster les heures de sommeil'}
              >
                <Edit3 size={11} />
                <span>{isEn ? 'Adjust' : 'Ajuster'}</span>
              </button>

              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  color: '#A78BFA',
                  background: 'rgba(167, 139, 250, 0.12)',
                  border: '1px solid rgba(167, 139, 250, 0.35)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {!hasSlept
                  ? (isEn ? 'Awaiting night' : 'En attente')
                  : (sleep.score >= 85
                      ? (isEn ? 'Restful Sleep' : 'Sommeil Réparateur')
                      : statusFor(sleep.score))}
              </span>
            </div>
          </div>

          {/* Center Main: Score Ring & Effective Duration */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {/* Circular Gauge Score */}
              <div style={{ position: 'relative', width: '64px', height: '64px' }}>
                <svg width="64" height="64" viewBox="0 0 64 64" style={{ transform: 'rotate(-90deg)' }}>
                  <circle
                    cx="32"
                    cy="32"
                    r="27"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="5"
                  />
                  {hasSlept && (
                    <circle
                      cx="32"
                      cy="32"
                      r="27"
                      fill="none"
                      stroke="#A78BFA"
                      strokeWidth="5"
                      strokeDasharray="169.6"
                      strokeDashoffset={169.6 * (1 - (sleep.score || 0) / 100)}
                      strokeLinecap="round"
                      style={{ transition: 'stroke-dashoffset 0.6s ease' }}
                    />
                  )}
                </svg>
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <span
                    style={{
                      fontSize: '20px',
                      fontWeight: 800,
                      color: '#FAF7F2',
                      lineHeight: 1,
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    {!hasSlept ? '--' : sleep.score}
                  </span>
                </div>
              </div>

              <div>
                <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.6)', display: 'block' }}>
                  {isEn ? 'Restful Sleep' : 'Sommeil effectif'}
                </span>
                <span
                  style={{
                    fontSize: '26px',
                    fontWeight: 700,
                    color: '#FAF7F2',
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '-0.5px',
                  }}
                >
                  {!hasSlept ? '--' : fmtDuration(effectiveMin)}
                </span>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.55)', display: 'block' }}>
                {isEn ? 'Time in bed' : 'Temps au lit'}
              </span>
              <span
                style={{
                  fontSize: '15px',
                  fontWeight: 600,
                  color: 'rgba(250, 247, 242, 0.85)',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {hasSlept && totalMin > 0 ? fmtDuration(totalMin) : '--'}
              </span>
            </div>
          </div>

          {/* Bottom Hairline Stats: Coucher • Réveil • Efficacité */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '8px',
              paddingTop: '12px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9.5px', color: 'rgba(250, 247, 242, 0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {isEn ? 'Bedtime' : 'Coucher'}
              </span>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#FAF7F2', fontFamily: 'var(--font-mono)' }}>
                {bedtimeStr}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'center' }}>
              <span style={{ fontSize: '9.5px', color: 'rgba(250, 247, 242, 0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {isEn ? 'Wake-Up' : 'Réveil'}
              </span>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#FAF7F2', fontFamily: 'var(--font-mono)' }}>
                {wakeStr}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-end' }}>
              <span style={{ fontSize: '9.5px', color: 'rgba(250, 247, 242, 0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {isEn ? 'Efficiency' : 'Efficacité'}
              </span>
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: !hasSlept ? '#FAF7F2' : efficiency >= 85 ? '#30D158' : efficiency >= 75 ? '#FFD60A' : '#FF453A',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                {!hasSlept ? '--' : `${efficiency}%`}
              </span>
            </div>
          </div>
        </div>

        {/* 3. CARTE REDESIGNÉE : HYPNOGRAMME CONNECTÉ & 4 PHASES DE SOMMEIL */}
        <div
          style={{
            background: '#050506',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '26px',
            padding: '18px 18px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
              <span
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.14)',
                  border: '1px solid rgba(99, 102, 241, 0.32)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Layers size={14} color="#818CF8" />
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#FAF7F2', letterSpacing: '-0.01em' }}>
                  {isEn ? 'Sleep Cycles & Phases' : 'Cycles & Phases Nocturnes'}
                </span>
                <span style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.48)', fontFamily: 'var(--font-mono)' }}>
                  {!hasSlept
                    ? (isEn ? '0 cycle recorded' : '0 cycle enregistré')
                    : `${cycleCount} ${isEn ? 'cycles • ~90 min' : 'cycles • ~90 min'}`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowClinicalRatioModal(!showClinicalRatioModal)}
              style={{
                background: showClinicalRatioModal ? 'rgba(168, 85, 247, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                border: showClinicalRatioModal ? '1px solid rgba(168, 85, 247, 0.42)' : '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '999px',
                padding: '4px 9px',
                color: showClinicalRatioModal ? '#E9D5FF' : 'rgba(250, 247, 242, 0.8)',
                fontSize: '10px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Info size={11} color="#A855F7" />
              <span>{isEn ? 'Targets' : 'Repères'}</span>
            </button>
          </div>

          {/* Clinical Ratio Info Dropdown */}
          {showClinicalRatioModal && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '14px',
                background: 'rgba(168, 85, 247, 0.08)',
                border: '1px solid rgba(168, 85, 247, 0.24)',
                fontSize: '11px',
                color: 'rgba(250, 247, 242, 0.85)',
                lineHeight: 1.45,
              }}
            >
              <strong style={{ color: '#C084FC' }}>{isEn ? 'Biometric Reference Standards:' : 'Standards biométriques de référence :'}</strong>{' '}
              {isEn
                ? 'Deep (20-25%) for muscle and tissue repair, REM (20-25%) for neural plasticity, Light (45-55%) for nervous rest, Awake (<10%) for micro-transitions.'
                : 'Profond (20-25%) régénération musculaire, Paradoxal (20-25%) plasticité cérébrale, Léger (45-55%) détente nerveuse, Éveil (<10%) micro-transitions normales.'}
            </div>
          )}

          {/* Selected Hypnogram Block Pill (Tap / Hover) */}
          {hasSlept && hoverBlockIndex !== null && hypnogram[hoverBlockIndex] && (() => {
            const blk = hypnogram[hoverBlockIndex];
            const baseStart = sleep.startMin ?? 0;
            const stageObj = stages.find((s) => s.id === blk.stage);
            const blkStartStr = fmtClockMin(baseStart + blk.startMin);
            const blkEndStr = fmtClockMin(baseStart + blk.startMin + blk.durationMin);
            return (
              <div
                onClick={() => setHoverBlockIndex(null)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 11px',
                  borderRadius: '12px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${stageObj?.color || 'rgba(255,255,255,0.16)'}`,
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#FAF7F2' }}>
                  <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: stageObj?.color }} />
                  {stageObj?.label}
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.78)' }}>
                  {blkStartStr} → {blkEndStr} ({Math.round(blk.durationMin)} min)
                </span>
              </div>
            );
          })()}

          {/* Connected Apple Health-Style Hypnogram */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.05)',
              borderRadius: '16px',
              padding: '10px 10px 8px',
            }}
          >
            <svg
              width="100%"
              viewBox="0 0 340 116"
              style={{ display: 'block', overflow: 'visible', touchAction: 'pan-y', userSelect: 'none' }}
              onTouchStart={(e) => {
                if (!hasSlept || hypnogram.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.touches[0].clientX;
                const plotLeft = rect.left + (52 / 340) * rect.width;
                const plotW = (280 / 340) * rect.width;
                const rel = Math.max(0, Math.min(1, (x - plotLeft) / Math.max(1, plotW)));
                const targetMin = rel * Math.max(1, totalMin);
                let found = hypnogram.findIndex((b) => targetMin >= b.startMin && targetMin <= b.startMin + b.durationMin);
                if (found < 0) found = rel > 0.5 ? hypnogram.length - 1 : 0;
                setHoverBlockIndex(found);
              }}
              onTouchMove={(e) => {
                if (!hasSlept || hypnogram.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.touches[0].clientX;
                const plotLeft = rect.left + (52 / 340) * rect.width;
                const plotW = (280 / 340) * rect.width;
                const rel = Math.max(0, Math.min(1, (x - plotLeft) / Math.max(1, plotW)));
                const targetMin = rel * Math.max(1, totalMin);
                let found = hypnogram.findIndex((b) => targetMin >= b.startMin && targetMin <= b.startMin + b.durationMin);
                if (found < 0) found = rel > 0.5 ? hypnogram.length - 1 : 0;
                setHoverBlockIndex(found);
              }}
              onMouseMove={(e) => {
                if (!hasSlept || hypnogram.length === 0) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const plotLeft = rect.left + (52 / 340) * rect.width;
                const plotW = (280 / 340) * rect.width;
                const rel = Math.max(0, Math.min(1, (e.clientX - plotLeft) / Math.max(1, plotW)));
                const targetMin = rel * Math.max(1, totalMin);
                let found = hypnogram.findIndex((b) => targetMin >= b.startMin && targetMin <= b.startMin + b.durationMin);
                if (found < 0) found = rel > 0.5 ? hypnogram.length - 1 : 0;
                setHoverBlockIndex(found);
              }}
              onMouseLeave={() => setHoverBlockIndex(null)}
            >
              <defs>
                <linearGradient id="wash-deep" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wash-rem" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A855F7" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wash-light" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="wash-awake" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#E2E8F0" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Horizontal level grid lines */}
              {[
                { label: isEn ? 'Awake' : 'Éveil', y: 16, color: 'rgba(226, 232, 240, 0.6)' },
                { label: isEn ? 'REM' : 'REM', y: 44, color: '#C084FC' },
                { label: isEn ? 'Light' : 'Léger', y: 72, color: '#38BDF8' },
                { label: isEn ? 'Deep' : 'Profond', y: 100, color: '#818CF8' },
              ].map((lvl, i) => (
                <g key={i}>
                  <line
                    x1="50"
                    y1={lvl.y}
                    x2="334"
                    y2={lvl.y}
                    stroke="rgba(255, 255, 255, 0.06)"
                    strokeDasharray="2 3"
                  />
                  <text
                    x="44"
                    y={lvl.y + 3}
                    textAnchor="end"
                    fill={lvl.color}
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {lvl.label}
                  </text>
                </g>
              ))}

              {/* Connected Step Hypnogram Blocks */}
              {hasSlept && (() => {
                const chartLeft = 52;
                const chartW = 280;
                const yMap: Record<string, { y: number; center: number; h: number; color: string; wash: string }> = {
                  awake: { y: 11, center: 16, h: 10, color: 'rgba(226, 232, 240, 0.72)', wash: 'url(#wash-awake)' },
                  rem: { y: 39, center: 44, h: 10, color: '#A855F7', wash: 'url(#wash-rem)' },
                  light: { y: 67, center: 72, h: 10, color: '#38BDF8', wash: 'url(#wash-light)' },
                  deep: { y: 95, center: 100, h: 10, color: '#6366F1', wash: 'url(#wash-deep)' },
                };

                return hypnogram.map((block, idx) => {
                  const xStart = chartLeft + (block.startMin / Math.max(1, totalMin)) * chartW;
                  const blockWidth = Math.max(3, (block.durationMin / Math.max(1, totalMin)) * chartW);
                  const meta = yMap[block.stage];
                  const isHovered = hoverBlockIndex === idx;
                  const prevBlock = idx > 0 ? hypnogram[idx - 1] : null;
                  const prevMeta = prevBlock ? yMap[prevBlock.stage] : null;

                  return (
                    <g
                      key={idx}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setHoverBlockIndex(isHovered ? null : idx)}
                      onMouseEnter={() => setHoverBlockIndex(idx)}
                      onMouseLeave={() => setHoverBlockIndex(null)}
                    >
                      {/* Subtle vertical column glow */}
                      <rect
                        x={xStart}
                        y={meta.y + 5}
                        width={blockWidth}
                        height={Math.max(4, 112 - (meta.y + 5))}
                        fill={meta.wash}
                        opacity={hoverBlockIndex === null ? 0.85 : isHovered ? 1 : 0.25}
                      />

                      {/* Vertical connector between consecutive stage transitions */}
                      {prevMeta && prevMeta.center !== meta.center && (
                        <line
                          x1={xStart}
                          y1={prevMeta.center}
                          x2={xStart}
                          y2={meta.center}
                          stroke="rgba(255, 255, 255, 0.24)"
                          strokeWidth="1.25"
                        />
                      )}

                      {/* Stage Capsule */}
                      <rect
                        x={xStart}
                        y={meta.y}
                        width={blockWidth}
                        height={meta.h}
                        rx="4"
                        fill={meta.color}
                        style={{
                          opacity: hoverBlockIndex === null ? 0.95 : isHovered ? 1 : 0.35,
                          filter: isHovered ? `drop-shadow(0 0 6px ${meta.color})` : undefined,
                          transition: 'opacity 150ms ease',
                        }}
                      />

                      {/* Active vertical cursor line when scrubbing */}
                      {isHovered && (
                        <line
                          x1={xStart + blockWidth / 2}
                          y1={6}
                          x2={xStart + blockWidth / 2}
                          y2={114}
                          stroke={meta.color}
                          strokeWidth="1.2"
                          strokeDasharray="2 2"
                          opacity="0.85"
                        />
                      )}
                    </g>
                  );
                });
              })()}
            </svg>

            {/* Time axis below chart */}
            {!hasSlept ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '8px 0 4px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '7px',
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    color: 'rgba(250, 247, 242, 0.45)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {isEn ? 'No sleep cycle recorded by ring' : 'Aucun cycle enregistré par la bague'}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdjustSleepModal(true)}
                  style={{
                    background: 'rgba(168, 85, 247, 0.14)',
                    border: '1px solid rgba(168, 85, 247, 0.35)',
                    borderRadius: '999px',
                    padding: '5px 13px',
                    color: '#E9D5FF',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <Moon size={11} color="#C084FC" />
                  <span>{isEn ? 'Log sleep hours' : 'Renseigner mes heures de sommeil'}</span>
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingLeft: '50px',
                  paddingRight: '4px',
                  fontSize: '9px',
                  color: 'rgba(250, 247, 242, 0.42)',
                  fontFamily: 'var(--font-mono)',
                  marginTop: '6px',
                }}
              >
                {hypnogramTimeLabels.map((lbl, idx) => (
                  <span key={idx}>{lbl}</span>
                ))}
              </div>
            )}
          </div>

          {/* Unified Proportional Segmented Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            <div
              style={{
                width: '100%',
                height: '8px',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.05)',
                display: 'flex',
                overflow: 'hidden',
                gap: '2px',
              }}
            >
              {hasSlept ? (
                <>
                  {deepPct > 0 && <div style={{ width: `${deepPct}%`, height: '100%', background: '#6366F1', borderRadius: '999px' }} />}
                  {remPct > 0 && <div style={{ width: `${remPct}%`, height: '100%', background: '#A855F7', borderRadius: '999px' }} />}
                  {lightPct > 0 && <div style={{ width: `${lightPct}%`, height: '100%', background: '#38BDF8', borderRadius: '999px' }} />}
                  {awakePct > 0 && <div style={{ width: `${awakePct}%`, height: '100%', background: 'rgba(226, 232, 240, 0.55)', borderRadius: '999px' }} />}
                </>
              ) : (
                <>
                  <div style={{ width: '22%', height: '100%', background: 'rgba(99, 102, 241, 0.25)', borderRadius: '999px' }} />
                  <div style={{ width: '22%', height: '100%', background: 'rgba(168, 85, 247, 0.25)', borderRadius: '999px' }} />
                  <div style={{ width: '48%', height: '100%', background: 'rgba(56, 189, 248, 0.25)', borderRadius: '999px' }} />
                  <div style={{ width: '8%', height: '100%', background: 'rgba(226, 232, 240, 0.16)', borderRadius: '999px' }} />
                </>
              )}
            </div>
          </div>

          {/* 4 Refined Stage Cards (2x2 Grid) with Clinical Target Progress */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '8px' }}>
            {stages.map((st) => {
              const isSelected = activeStageId === st.id;
              const barPct = hasSlept ? Math.min(100, Math.max(6, st.pct)) : 0;
              return (
                <div
                  key={st.id}
                  onClick={() => setActiveStageId(isSelected ? null : st.id)}
                  style={{
                    minWidth: 0,
                    overflow: 'hidden',
                    background: isSelected ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                    border: isSelected ? `1px solid ${st.color}` : '1px solid rgba(255, 255, 255, 0.06)',
                    borderRadius: '16px',
                    padding: '11px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    cursor: 'pointer',
                    transition: 'border-color 0.2s ease, background 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: st.color,
                          boxShadow: `0 0 6px ${st.color}`,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#FAF7F2', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {st.label}
                      </span>
                    </div>
                    <span style={{ fontSize: '9.5px', color: st.color, fontWeight: 700, flexShrink: 0 }}>
                      {hasSlept ? `${st.pct}%` : '--'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '16px', fontWeight: 800, color: '#FAF7F2', fontFamily: 'var(--font-mono)', letterSpacing: '-0.02em' }}>
                      {hasSlept ? fmtDuration(st.minutes) : '--'}
                    </span>
                    <span style={{ fontSize: '9px', color: 'rgba(250, 247, 242, 0.45)', fontWeight: 600 }}>
                      {st.target}
                    </span>
                  </div>

                  {/* Mini Progress Bar */}
                  <div
                    style={{
                      width: '100%',
                      height: '3px',
                      borderRadius: '999px',
                      background: 'rgba(255, 255, 255, 0.07)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${barPct}%`,
                        height: '100%',
                        borderRadius: '999px',
                        background: st.color,
                        transition: 'width 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Stage Explanation (Inline & Discreet) */}
          {activeStageId && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '14px',
                background: 'rgba(255, 255, 255, 0.04)',
                border: `1px solid ${stages.find((s) => s.id === activeStageId)?.color || 'rgba(255,255,255,0.1)'}`,
                animation: 'fadeIn 160ms ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#FAF7F2' }}>
                  {stages.find((s) => s.id === activeStageId)?.label}
                </span>
                <span style={{ fontSize: '9.5px', color: stages.find((s) => s.id === activeStageId)?.color, fontWeight: 700 }}>
                  {stages.find((s) => s.id === activeStageId)?.status}
                </span>
              </div>
              <p style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.75)', lineHeight: 1.45, margin: 0 }}>
                {stages.find((s) => s.id === activeStageId)?.desc}
              </p>
            </div>
          )}
        </div>
        </>
      )}

        {/* 4. BIOMARQUEURS NOCTURNES (ÉPURÉ, STYLE APPLE HEALTH) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.75)', paddingLeft: '4px' }}>
            {isEn ? 'Nocturnal Biometrics' : 'Biomarqueurs Nocturnes'}
          </span>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {/* Creux Cardiaque — Crimson Glow */}
            <div
              className="aurel-bento-card"
              onClick={() => openMetricDetail('bpm')}
              role="button"
              tabIndex={0}
              style={{
                borderRadius: '24px',
                padding: '15px 15px 14px 15px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
                background: 'radial-gradient(ellipse at 50% 112%, rgba(255, 69, 58, 0.30) 0%, rgba(220, 38, 38, 0.10) 45%, rgba(10, 10, 12, 0.95) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(255, 69, 58, 0.68)',
                boxShadow: '0 12px 26px rgba(0, 0, 0, 0.5), 0 4px 16px rgba(255, 69, 58, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.78)', fontWeight: 600, letterSpacing: '0.01em' }}>
                  {isEn ? 'Resting Nadir' : 'Creux Cardiaque'}
                </span>
                <div className="aurel-icon-orb" style={{ width: '28px', height: '28px', background: 'rgba(255, 69, 58, 0.16)', border: '1px solid rgba(255, 69, 58, 0.38)' }}>
                  <Heart size={13} color="#FF453A" fill="rgba(255, 69, 58, 0.3)" />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span className="aurel-metric-num" style={{ fontSize: '28px', fontWeight: 300, color: '#FAF7F2', lineHeight: 1 }}>
                    {nocturnalBpmVal !== null ? nocturnalBpmVal : '--'}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#FF453A', fontWeight: 600 }}>BPM</span>
                </div>
                <span style={{ fontSize: '10px', color: 'rgba(255, 162, 154, 0.78)', marginTop: '4px', display: 'block', fontWeight: 500 }}>
                  {nocturnalBpmVal !== null ? (isEn ? 'Lowest BPM' : 'Minimum au repos') : (isEn ? 'Awaiting night' : 'En attente')}
                </span>
              </div>
            </div>

            {/* VRC Nocturne — Lime Glow */}
            <div
              className="aurel-bento-card"
              onClick={() => openMetricDetail('hrv')}
              role="button"
              tabIndex={0}
              style={{
                borderRadius: '24px',
                padding: '15px 15px 14px 15px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
                background: 'radial-gradient(ellipse at 50% 112%, rgba(217, 249, 112, 0.30) 0%, rgba(132, 204, 22, 0.10) 45%, rgba(10, 10, 12, 0.95) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(217, 249, 112, 0.68)',
                boxShadow: '0 12px 26px rgba(0, 0, 0, 0.5), 0 4px 16px rgba(217, 249, 112, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.78)', fontWeight: 600, letterSpacing: '0.01em' }}>
                  {isEn ? 'Nightly HRV' : 'VRC Nocturne'}
                </span>
                <div className="aurel-icon-orb" style={{ width: '28px', height: '28px', background: 'rgba(217, 249, 112, 0.15)', border: '1px solid rgba(217, 249, 112, 0.38)' }}>
                  <Activity size={13} color="#D9F970" />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span className="aurel-metric-num" style={{ fontSize: '28px', fontWeight: 300, color: '#FAF7F2', lineHeight: 1 }}>
                    {nocturnalHrvVal !== null ? nocturnalHrvVal : '--'}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#D9F970', fontWeight: 600 }}>ms</span>
                </div>
                <span style={{ fontSize: '10px', color: 'rgba(217, 249, 112, 0.78)', marginTop: '4px', display: 'block', fontWeight: 500 }}>
                  {nocturnalHrvVal !== null ? (isEn ? 'Parasympathetic' : 'Équilibre nerveux') : (isEn ? 'Awaiting night' : 'En attente')}
                </span>
              </div>
            </div>

            {/* Fréquence Respiratoire Nocturne — Sky Glow */}
            <div
              className="aurel-bento-card"
              onClick={() => openMetricDetail('resp')}
              role="button"
              tabIndex={0}
              style={{
                borderRadius: '24px',
                padding: '15px 15px 14px 15px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
                background: 'radial-gradient(ellipse at 50% 112%, rgba(56, 189, 248, 0.28) 0%, rgba(14, 165, 233, 0.10) 45%, rgba(10, 10, 12, 0.95) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(56, 189, 248, 0.65)',
                boxShadow: '0 12px 26px rgba(0, 0, 0, 0.5), 0 4px 16px rgba(56, 189, 248, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.78)', fontWeight: 600, letterSpacing: '0.01em' }}>
                  {isEn ? 'Respiratory Rate' : 'Fréquence Resp.'}
                </span>
                <div className="aurel-icon-orb" style={{ width: '28px', height: '28px', background: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.38)' }}>
                  <Wind size={13} color="#38BDF8" />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                  <span className="aurel-metric-num" style={{ fontSize: '28px', fontWeight: 300, color: '#FAF7F2', lineHeight: 1 }}>
                    {nocturnalRespVal !== null ? nocturnalRespVal : '--'}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#38BDF8', fontWeight: 600 }}>RPM</span>
                </div>
                <span style={{ fontSize: '10px', color: 'rgba(125, 211, 252, 0.78)', marginTop: '4px', display: 'block', fontWeight: 500 }}>
                  {nocturnalRespVal !== null ? (isEn ? 'Nocturnal RSA' : 'Ventilation calme') : (isEn ? 'Awaiting night' : 'En attente')}
                </span>
              </div>
            </div>

            {/* SpO2 Nocturne — Fuchsia Glow */}
            <div
              className="aurel-bento-card"
              onClick={() => openMetricDetail('spo2')}
              role="button"
              tabIndex={0}
              style={{
                borderRadius: '24px',
                padding: '15px 15px 14px 15px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
                background: 'radial-gradient(ellipse at 50% 112%, rgba(232, 121, 249, 0.28) 0%, rgba(192, 38, 211, 0.10) 45%, rgba(10, 10, 12, 0.95) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(232, 121, 249, 0.65)',
                boxShadow: '0 12px 26px rgba(0, 0, 0, 0.5), 0 4px 16px rgba(232, 121, 249, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.78)', fontWeight: 600, letterSpacing: '0.01em' }}>
                  {isEn ? 'Oxygenation' : 'SpO2 Nocturne'}
                </span>
                <div className="aurel-icon-orb" style={{ width: '28px', height: '28px', background: 'rgba(232, 121, 249, 0.15)', border: '1px solid rgba(232, 121, 249, 0.38)' }}>
                  <Droplets size={13} color="#E879F9" fill="rgba(232, 121, 249, 0.3)" />
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                  <span className="aurel-metric-num" style={{ fontSize: '28px', fontWeight: 300, color: '#FAF7F2', lineHeight: 1 }}>
                    {nocturnalSpo2Val !== null ? nocturnalSpo2Val : '--'}
                  </span>
                  <span style={{ fontSize: '10.5px', color: '#E879F9', fontWeight: 600 }}>%</span>
                </div>
                <span style={{ fontSize: '10px', color: 'rgba(240, 171, 252, 0.78)', marginTop: '4px', display: 'block', fontWeight: 500 }}>
                  {nocturnalSpo2Val !== null ? (isEn ? 'Normal saturation' : 'Oxygénation calme') : (isEn ? 'Awaiting night' : 'En attente')}
                </span>
              </div>
            </div>

            {/* Creux Thermique — Amber Glow */}
            <div
              className="aurel-bento-card"
              onClick={() => openMetricDetail('temp')}
              role="button"
              tabIndex={0}
              style={{
                gridColumn: 'span 2',
                borderRadius: '24px',
                padding: '15px 17px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'radial-gradient(ellipse at 50% 118%, rgba(251, 191, 36, 0.28) 0%, rgba(217, 119, 6, 0.10) 45%, rgba(10, 10, 12, 0.95) 78%), #0A0A0C',
                borderTop: '1px solid rgba(255, 248, 240, 0.16)',
                borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
                borderRight: '1px solid rgba(255, 248, 240, 0.12)',
                borderBottom: '1.5px solid rgba(251, 191, 36, 0.65)',
                boxShadow: '0 12px 26px rgba(0, 0, 0, 0.5), 0 4px 16px rgba(251, 191, 36, 0.14)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    background: 'rgba(251, 146, 60, 0.14)',
                    border: '1px solid rgba(251, 146, 60, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Thermometer size={14} color="#FB923C" />
                </div>
                <div>
                  <span style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.55)', fontWeight: 600, textTransform: 'uppercase', display: 'block' }}>
                    {isEn ? 'Nightly Skin Temp' : 'Écart Thermique Cutané'}
                  </span>
                  <span style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.45)' }}>
                    {nocturnalTempDeltaVal !== null ? (isEn ? 'Circadian dip' : 'Baisse circadienne normale') : (isEn ? 'Awaiting night' : 'En attente')}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                <span style={{ fontSize: '22px', fontWeight: 700, color: '#FAF7F2', fontFamily: 'var(--font-display)' }}>
                  {nocturnalTempDeltaVal !== null ? nocturnalTempDeltaVal : '--'}
                </span>
                <span style={{ fontSize: '10px', color: '#FB923C', fontWeight: 600 }}>°C</span>
              </div>
            </div>
          </div>
        </div>

        {/* 5. SIESTES & RÉCUPÉRATION (DESIGN SOBRE, NOCTURNE AVEC ACCENT AMBRE CHAUD) */}
        <div
          style={{
            background: '#11121A',
            border: '1px solid rgba(245, 158, 11, 0.18)',
            borderRadius: '24px',
            padding: '16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '50%',
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sun size={13} color="#F59E0B" />
              </span>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#FAF7F2' }}>
                {isEn ? 'Naps & Daytime Rest' : 'Siestes & Récupération'}
              </span>
              {naps.length > 0 && (
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '8px',
                    background: 'rgba(245, 158, 11, 0.15)',
                    color: '#F59E0B',
                  }}
                >
                  {naps.length}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => openModal('nap', 'power')}
              style={{
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                borderRadius: '12px',
                padding: '4px 9px',
                fontSize: '11px',
                fontWeight: 600,
                color: '#F59E0B',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
              }}
            >
              <Plus size={12} color="#F59E0B" />
              <span>{isEn ? 'Log' : 'Ajouter'}</span>
            </button>
          </div>

          {naps.length === 0 ? (
            /* État minimaliste avec les 3 raccourcis */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
              <button
                type="button"
                onClick={() => openModal('nap', 'power')}
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '12px',
                  padding: '8px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Zap size={11} color="#F59E0B" />
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#FAF7F2' }}>Power</span>
                </div>
                <span style={{ fontSize: '9px', color: 'rgba(250, 247, 242, 0.5)' }}>20 min • +6%</span>
              </button>

              <button
                type="button"
                onClick={() => openModal('nap', 'restful')}
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '12px',
                  padding: '8px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Sun size={11} color="#F59E0B" />
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#FAF7F2' }}>
                    {isEn ? 'Rest' : 'Récup'}
                  </span>
                </div>
                <span style={{ fontSize: '9px', color: 'rgba(250, 247, 242, 0.5)' }}>35 min • +10%</span>
              </button>

              <button
                type="button"
                onClick={() => openModal('nap', 'cycle')}
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '12px',
                  padding: '8px 6px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '2px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Moon size={11} color="#F59E0B" />
                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#FAF7F2' }}>Cycle</span>
                </div>
                <span style={{ fontSize: '9px', color: 'rgba(250, 247, 242, 0.5)' }}>90 min • +16%</span>
              </button>
            </div>
          ) : (
            /* Liste épurée des siestes */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {naps.map((nap) => {
                const startStr = fmtClockMin(nap.startMin);
                const endStr = fmtClockMin(nap.endMin);

                return (
                  <div
                    key={nap.id}
                    style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.07)',
                      borderRadius: '14px',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#FAF7F2', fontFamily: 'var(--font-mono)' }}>
                          {fmtDuration(nap.durationMin)}
                        </span>
                        <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.5)' }}>
                          ({startStr} – {endStr})
                        </span>
                      </div>
                      <span style={{ fontSize: '9.5px', color: '#F59E0B', fontWeight: 600 }}>
                        +{nap.energyBonus}% Body Energy
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteNap(nap.id)}
                      style={{
                        background: 'rgba(255, 59, 48, 0.1)',
                        border: 'none',
                        borderRadius: '8px',
                        color: '#FF453A',
                        cursor: 'pointer',
                        padding: '6px 8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      title={isEn ? 'Delete' : 'Supprimer'}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 6. CONSEIL CIRCADIEN (ÉPURÉ) */}
        <div
          style={{
            background: '#11121A',
            border: '1px solid rgba(167, 139, 250, 0.16)',
            borderRadius: '20px',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
          }}
        >
          <Sparkles size={16} color="#A78BFA" style={{ flexShrink: 0, marginTop: '2px' }} />
          <p style={{ fontSize: '11.5px', lineHeight: 1.45, color: 'rgba(250, 247, 242, 0.8)', margin: 0 }}>
            {!hasSlept
              ? (isEn
                  ? 'Wear your Aurel Ring One tonight to analyze your sleep architecture, resting nadir and circadian recovery.'
                  : 'Portez votre Aurel Ring One cette nuit pour mesurer votre architecture de sommeil, vos creux cardiaques et votre récupération.')
              : (isEn
                  ? `Night session measured with ${deepPct}% deep sleep and ${remPct}% REM sleep (${efficiency}% efficiency). Aim for a consistent bedtime to stabilize circadian rhythm.`
                  : `Nuit mesurée avec ${deepPct}% de sommeil profond et ${remPct}% de paradoxal (${efficiency}% d'efficacité). Gardez une heure de coucher régulière pour ancrer votre rythme biologique.`)}
          </p>
        </div>
      </div>

      {/* Modal / Bottom Sheet : Ajuster les heures de sommeil (AnimatedSheet) */}
      <AnimatedSheet
        isOpen={showAdjustSleepModal}
        onClose={() => setShowAdjustSleepModal(false)}
        backdropStyle={{
          zIndex: 10002,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        }}
        sheetStyle={{
          background: '#121218',
          border: '1px solid rgba(167, 139, 250, 0.25)',
          borderBottom: 'none',
          padding: '16px 20px calc(24px + env(safe-area-inset-bottom, 0px)) 20px',
          gap: '16px',
          boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.85)',
        }}
      >
        {/* Grabber */}
        <div data-sheet-drag-handle="true" style={{ display: 'flex', justifyContent: 'center', marginTop: '-4px' }}>
          <div style={{ width: '40px', height: '4px', borderRadius: '999px', background: 'rgba(255, 255, 255, 0.25)' }} />
        </div>

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#FAF7F2' }}>
                  {isEn ? 'Adjust Sleep Hours' : 'Ajuster les heures de sommeil'}
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: 'rgba(250, 247, 242, 0.6)' }}>
                  {isEn ? 'Automatic 24/7 sleep recalculation' : 'Recalcul automatique des cycles et du score 24h/24'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdjustSleepModal(false)}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Time Pickers */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.7)' }}>
                  {isEn ? 'Bedtime' : 'Heure de coucher'}
                </label>
                <input
                  type="time"
                  value={modalBedtime}
                  onChange={(e) => setModalBedtime(e.target.value)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(167, 139, 250, 0.35)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    color: '#FAF7F2',
                    fontSize: '16px',
                    fontFamily: 'var(--font-mono)',
                    outline: 'none',
                    textAlign: 'center',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.7)' }}>
                  {isEn ? 'Wake-up' : 'Heure de réveil'}
                </label>
                <input
                  type="time"
                  value={modalWakeup}
                  onChange={(e) => setModalWakeup(e.target.value)}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(167, 139, 250, 0.35)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    color: '#FAF7F2',
                    fontSize: '16px',
                    fontFamily: 'var(--font-mono)',
                    outline: 'none',
                    textAlign: 'center',
                  }}
                />
              </div>
            </div>

            {/* Calculated Preview Card */}
            <div
              style={{
                background: 'rgba(167, 139, 250, 0.08)',
                border: '1px solid rgba(167, 139, 250, 0.25)',
                borderRadius: '16px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: '11px', color: '#A78BFA', fontWeight: 600, textTransform: 'uppercase' }}>
                  {isEn ? 'Calculated Duration' : 'Durée calculée'}
                </div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#FAF7F2', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                  {calculatedDurationStr}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11px', color: '#A78BFA', fontWeight: 600, textTransform: 'uppercase' }}>
                  {isEn ? 'Estimated Score' : 'Score estimé'}
                </div>
                <div
                  style={{
                    fontSize: '18px',
                    fontWeight: 800,
                    color: calculatedScore >= 75 ? '#30D158' : calculatedScore >= 50 ? '#F59E0B' : '#FF5A52',
                    fontFamily: 'var(--font-mono)',
                    marginTop: '2px',
                  }}
                >
                  {calculatedScore} / 100
                </div>
              </div>
            </div>

            {/* Quick Preset buttons */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setModalBedtime('23:30');
                  setModalWakeup('07:30');
                }}
                style={{
                  padding: '9px 10px',
                  borderRadius: '12px',
                  background: modalBedtime === '23:30' && modalWakeup === '07:30' ? 'rgba(167, 139, 250, 0.22)' : 'rgba(255, 255, 255, 0.06)',
                  border: modalBedtime === '23:30' && modalWakeup === '07:30' ? '1px solid rgba(167, 139, 250, 0.45)' : '1px solid rgba(255, 255, 255, 0.12)',
                  color: 'rgba(250, 247, 242, 0.9)',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Moon size={12} color="#A78BFA" />
                <span>23:30 – 07:30 (8h)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalBedtime('00:00');
                  setModalWakeup('08:00');
                }}
                style={{
                  padding: '9px 10px',
                  borderRadius: '12px',
                  background: modalBedtime === '00:00' && modalWakeup === '08:00' ? 'rgba(167, 139, 250, 0.22)' : 'rgba(255, 255, 255, 0.06)',
                  border: modalBedtime === '00:00' && modalWakeup === '08:00' ? '1px solid rgba(167, 139, 250, 0.45)' : '1px solid rgba(255, 255, 255, 0.12)',
                  color: 'rgba(250, 247, 242, 0.9)',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Moon size={12} color="#A78BFA" />
                <span>00:00 – 08:00 (8h)</span>
              </button>
            </div>

            {/* Submit button */}
            <button
              type="button"
              onClick={handleSaveSleepSession}
              style={{
                width: '100%',
                padding: '14px',
                borderRadius: '14px',
                background: '#A78BFA',
                border: 'none',
                color: '#000000',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 16px rgba(167, 139, 250, 0.35)',
              }}
            >
              <Check size={16} />
              <span>{isEn ? 'Save & Calculate Cycles' : 'Valider et Calculer les Cycles'}</span>
            </button>
      </AnimatedSheet>
    </div>
  );
};
