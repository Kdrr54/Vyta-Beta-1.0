import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { WeekSelector } from './WeekSelector';
import { useModalAnimation } from '../hooks/useModalAnimation';
import { evaluateDailyImmunity, IMMUNITY_MIN_DAY_SAMPLES } from '../lib/immunityRadar';
import {
  ChevronLeft,
  X,
  ShieldCheck,
  AlertTriangle,
  Thermometer,
  Activity,
  Sparkles,
  CheckCircle2,
  Clock,
  Info,
} from 'lucide-react';

interface ImmunityRadarModalProps {
  onClose: () => void;
}

export const ImmunityRadarModal: React.FC<ImmunityRadarModalProps> = ({ onClose }) => {
  const { isClosing, handleClose } = useModalAnimation(onClose);
  const { weekData, selectedDay, language, t, isFirstLaunch, openMetricDetail } = useApp();
  const isEn = language === 'en';
  const [chartMode, setChartMode] = useState<'temp' | 'hrv'>('temp');

  const curDay = weekData && weekData[selectedDay] ? weekData[selectedDay] : null;
  const dailyEval = useMemo(
    () => evaluateDailyImmunity(curDay, weekData, selectedDay),
    [curDay, weekData, selectedDay]
  );

  const hasData = !isFirstLaunch && dailyEval.sampleCount > 0;
  const isAnomaly = hasData && dailyEval.status === 'anomaly' && !!dailyEval.anomaly;
  const isCollecting = hasData && dailyEval.status === 'collecting';
  const isOptimal = hasData && dailyEval.status === 'optimal';

  const primaryColor = isAnomaly ? '#FF453A' : isCollecting ? '#F59E0B' : '#34D399';
  const heroBg = isAnomaly
    ? 'radial-gradient(ellipse at 50% 0%, rgba(255, 69, 58, 0.34) 0%, rgba(255, 45, 85, 0.12) 52%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E'
    : isCollecting
      ? 'radial-gradient(ellipse at 50% 0%, rgba(245, 158, 11, 0.28) 0%, rgba(217, 119, 6, 0.1) 52%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E'
      : 'radial-gradient(ellipse at 50% 0%, rgba(52, 211, 153, 0.32) 0%, rgba(16, 185, 129, 0.12) 52%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E';
  const heroBorder = isAnomaly
    ? '1px solid rgba(255, 69, 58, 0.45)'
    : isCollecting
      ? '1px solid rgba(245, 158, 11, 0.4)'
      : '1px solid rgba(52, 211, 153, 0.42)';

  // Points réels 24h pour la courbe (Température ou VRC)
  const chartData = useMemo(() => {
    const isTemp = chartMode === 'temp';
    const rawLog = isTemp ? curDay?.tempLog : curDay?.hrvLog;
    const minValid = isTemp ? 30 : 5;
    const maxValid = isTemp ? 42 : 240;

    const pts: Array<{ slot: number; value: number }> = [];
    if (Array.isArray(rawLog) && rawLog.length === 48) {
      rawLog.forEach((v, idx) => {
        if (typeof v === 'number' && v >= minValid && v <= maxValid) {
          pts.push({ slot: idx, value: v });
        }
      });
    }

    const baseline = isTemp
      ? dailyEval.tempBaseline
      : (dailyEval.hrvBaseline ?? (pts.length > 0 ? Math.round(pts.reduce((s, p) => s + p.value, 0) / pts.length) : 55));

    const bandHalf = isTemp ? 0.45 : 12;
    const bandLow = baseline - bandHalf;
    const bandHigh = baseline + bandHalf;

    const vals = pts.map((p) => p.value);
    const minVal = isTemp
      ? Math.min(bandLow - 0.35, ...(vals.length ? vals : [bandLow])) - 0.15
      : Math.max(10, Math.min(bandLow - 10, ...(vals.length ? vals : [bandLow])) - 5);
    const maxVal = isTemp
      ? Math.max(bandHigh + 0.35, ...(vals.length ? vals : [bandHigh])) + 0.15
      : Math.max(bandHigh + 12, ...(vals.length ? vals : [bandHigh])) + 5;

    return { pts, baseline, bandLow, bandHigh, minVal, maxVal, unit: isTemp ? '°C' : 'ms' };
  }, [chartMode, curDay, dailyEval]);

  const W = 320;
  const H = 144;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (slot: number) => padL + (slot / 47) * plotW;
  const toY = (val: number) => {
    const span = Math.max(0.1, chartData.maxVal - chartData.minVal);
    const ratio = (val - chartData.minVal) / span;
    return padT + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const linePath = useMemo(() => {
    if (chartData.pts.length < 2) return '';
    return chartData.pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.slot).toFixed(1)} ${toY(p.value).toFixed(1)}`)
      .join(' ');
  }, [chartData]);

  const bandTopY = toY(chartData.bandHigh);
  const bandBotY = toY(chartData.bandLow);
  const bandHeight = Math.max(8, bandBotY - bandTopY);

  const statusTitle = !hasData
    ? '--'
    : isAnomaly
      ? (isEn ? 'Alert' : 'Alerte')
      : isCollecting
        ? `${dailyEval.sampleCount}/${IMMUNITY_MIN_DAY_SAMPLES}`
        : (isEn ? 'Optimal' : 'Optimal');

  const statusBadgeText = !hasData
    ? (isEn ? 'Waiting for ring' : 'En attente de la bague')
    : isAnomaly
      ? (isEn ? 'Anomaly detected' : 'Anomalie détectée')
      : isCollecting
        ? (isEn ? 'Day scan in progress' : 'Analyse journée en cours')
        : (isEn ? 'Immune Shield Active' : 'Bouclier Immunitaire Actif');

  const progressPct = !hasData
    ? 0
    : isAnomaly || isOptimal
      ? 100
      : Math.min(100, Math.round((dailyEval.sampleCount / IMMUNITY_MIN_DAY_SAMPLES) * 100));

  const tempDeltaStr =
    dailyEval.avgTemp !== null
      ? `${dailyEval.tempDelta >= 0 ? '+' : ''}${dailyEval.tempDelta.toFixed(1)}°C`
      : '--';

  const hrvDeltaStr =
    dailyEval.avgHrv !== null && dailyEval.hasPersonalHrvBaseline
      ? `${dailyEval.hrvDelta >= 0 ? '+' : ''}${dailyEval.hrvDelta} ms`
      : dailyEval.avgHrv !== null
        ? `${dailyEval.avgHrv} ms`
        : '--';

  return (
    <div
      className={`modal-backdrop ${isClosing ? 'is-closing' : ''}`}
      onClick={handleClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: 'rgba(0, 0, 0, 0.82)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        className={`modal-sheet ${isClosing ? 'is-closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '430px',
          height: '92dvh',
          background: '#08080A',
          borderTopLeftRadius: '30px',
          borderTopRightRadius: '30px',
          borderTop: '1px solid rgba(255, 255, 255, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
        }}
      >
        {/* Top Grabber */}
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '10px', paddingBottom: '4px', flexShrink: 0 }}>
          <div style={{ width: '38px', height: '4px', borderRadius: '99px', background: 'rgba(255, 255, 255, 0.2)' }} />
        </div>

        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 16px 12px 16px',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={handleClose}
            aria-label={isEn ? 'Back' : 'Retour'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#FAF7F2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#FAF7F2', letterSpacing: '-0.01em' }}>
              {isEn ? 'Immunity Radar' : "Radar d'Immunité"}
            </div>
            <div style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.5)', marginTop: '1px' }}>
              {isEn ? 'Thermal & Vagal Shield' : 'Bouclier thermique & VRC'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label={isEn ? 'Close' : 'Fermer'}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#FAF7F2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            padding: '0 16px calc(max(24px, env(safe-area-inset-bottom)) + 20px) 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Week Selector */}
          <WeekSelector />

          {/* 1. Hero Card (style identique à BPM / VRC / SpO2) */}
          <div
            style={{
              padding: '20px 18px 18px 18px',
              borderRadius: '26px',
              background: heroBg,
              border: heroBorder,
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 11px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: `1px solid ${primaryColor}55`,
                  fontSize: '11px',
                  fontWeight: 700,
                  color: primaryColor,
                }}
              >
                {isAnomaly ? <AlertTriangle size={12} /> : <ShieldCheck size={13} />}
                <span>{statusBadgeText}</span>
              </div>

              <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.55)', fontFamily: 'var(--font-mono)' }}>
                {dailyEval.sampleCount} {isEn ? 'pts' : 'relevés'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <div
                  className="aurel-metric-num"
                  style={{
                    fontSize: '42px',
                    fontWeight: 300,
                    color: isAnomaly ? '#FF6961' : '#FAF7F2',
                    lineHeight: 1.05,
                  }}
                >
                  {statusTitle}
                </div>
                <div style={{ fontSize: '12px', color: 'rgba(250, 247, 242, 0.65)', marginTop: '4px' }}>
                  {!hasData
                    ? (isEn ? 'Sync your ring to activate daily immunity analysis.' : 'Synchronisez votre bague pour activer le radar.')
                    : isAnomaly
                      ? (isEn ? 'Sustained deviation from your personal baseline.' : 'Écart durable détecté par rapport à votre habitude.')
                      : isCollecting
                        ? (isEn ? `Confirming after ${IMMUNITY_MIN_DAY_SAMPLES} real readings today.` : `Confirmation après ${IMMUNITY_MIN_DAY_SAMPLES} relevés réels sur la journée.`)
                        : (isEn ? 'Temperature and HRV are aligned with your baseline.' : 'Température et VRC alignées avec votre habitude.')}
                </div>
              </div>
            </div>

            {/* Barre de progression du scan journalier */}
            <div style={{ width: '100%', height: '4px', borderRadius: '99px', background: 'rgba(255, 255, 255, 0.1)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${progressPct}%`,
                  height: '100%',
                  borderRadius: '99px',
                  background: primaryColor,
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
          </div>

          {/* 2. 3-Column Essential Stats */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
            <button
              type="button"
              onClick={() => openMetricDetail('temp')}
              style={{
                padding: '13px 12px',
                borderRadius: '20px',
                background: 'rgba(255, 255, 255, 0.035)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '4px',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.55)' }}>
                <Thermometer size={12} color="#38BDF8" />
                <span>{isEn ? 'Temp Δ' : 'Écart Temp.'}</span>
              </div>
              <div
                className="aurel-metric-num"
                style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: dailyEval.tempDelta >= 0.55 ? '#FF6961' : '#FAF7F2',
                }}
              >
                {tempDeltaStr}
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.45)' }}>
                {dailyEval.avgTemp !== null ? `${dailyEval.avgTemp}°C moy.` : `Base ${dailyEval.tempBaseline}°C`}
              </div>
            </button>

            <button
              type="button"
              onClick={() => openMetricDetail('hrv')}
              style={{
                padding: '13px 12px',
                borderRadius: '20px',
                background: 'rgba(255, 255, 255, 0.035)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '4px',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.55)' }}>
                <Activity size={12} color="#D9F970" />
                <span>{isEn ? 'HRV Δ' : 'Écart VRC'}</span>
              </div>
              <div
                className="aurel-metric-num"
                style={{
                  fontSize: '18px',
                  fontWeight: 600,
                  color: dailyEval.hasPersonalHrvBaseline && dailyEval.hrvDelta <= -14 ? '#FF6961' : '#FAF7F2',
                }}
              >
                {hrvDeltaStr}
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.45)' }}>
                {dailyEval.hrvBaseline !== null ? `Base ${dailyEval.hrvBaseline} ms` : (isEn ? 'Building base' : 'Calibrage')}
              </div>
            </button>

            <div
              style={{
                padding: '13px 12px',
                borderRadius: '20px',
                background: 'rgba(255, 255, 255, 0.035)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.55)' }}>
                <Clock size={12} color={primaryColor} />
                <span>{isEn ? 'Readings' : 'Relevés'}</span>
              </div>
              <div className="aurel-metric-num" style={{ fontSize: '18px', fontWeight: 600, color: '#FAF7F2' }}>
                {dailyEval.sampleCount}
              </div>
              <div style={{ fontSize: '10px', color: 'rgba(250, 247, 242, 0.45)' }}>
                {dailyEval.tempCount}T · {dailyEval.hrvCount}VRC
              </div>
            </div>
          </div>

          {/* 3. Évolution sur 24h avec Bande Habitude (00h -> 24h) */}
          <div
            style={{
              padding: '16px',
              borderRadius: '24px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <div>
                <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#FAF7F2' }}>
                  {isEn ? '24h Evolution' : 'Évolution sur 24h'}
                </div>
                <div style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.5)' }}>
                  {isEn ? 'vs. your personal habit band' : 'vs. votre bande d’habitude personnelle'}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  padding: '3px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setChartMode('temp')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: chartMode === 'temp' ? '#FAF7F2' : 'transparent',
                    color: chartMode === 'temp' ? '#08080A' : 'rgba(250, 247, 242, 0.65)',
                  }}
                >
                  Temp
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('hrv')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: 'none',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: chartMode === 'hrv' ? '#FAF7F2' : 'transparent',
                    color: chartMode === 'hrv' ? '#08080A' : 'rgba(250, 247, 242, 0.65)',
                  }}
                >
                  VRC
                </button>
              </div>
            </div>

            <div style={{ width: '100%' }}>
              <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
                {/* Bande d'habitude sur toute la journée (00h -> 24h) */}
                <rect
                  x={padL}
                  y={bandTopY}
                  width={plotW}
                  height={bandHeight}
                  rx="6"
                  fill={`${primaryColor}1A`}
                  stroke={`${primaryColor}38`}
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                {/* Ligne centrale de baseline */}
                <line
                  x1={padL}
                  y1={toY(chartData.baseline)}
                  x2={W - padR}
                  y2={toY(chartData.baseline)}
                  stroke="rgba(255, 255, 255, 0.16)"
                  strokeDasharray="2 4"
                  strokeWidth="1"
                />

                {/* Courbe réelle (1 seul trait net) */}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke={chartMode === 'temp' ? '#38BDF8' : '#D9F970'}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Points réels mesurés */}
                {chartData.pts.map((p) => (
                  <circle
                    key={p.slot}
                    cx={toX(p.slot)}
                    cy={toY(p.value)}
                    r="3.2"
                    fill={chartMode === 'temp' ? '#38BDF8' : '#D9F970'}
                    stroke="#08080A"
                    strokeWidth="1.2"
                  />
                ))}

                {/* Repères horaires 00h / 06h / 12h / 18h / 24h */}
                {[
                  { label: '00h', x: padL + 8 },
                  { label: '06h', x: padL + plotW * 0.25 },
                  { label: '12h', x: padL + plotW * 0.5 },
                  { label: '18h', x: padL + plotW * 0.75 },
                  { label: '24h', x: W - padR - 10 },
                ].map((tick) => (
                  <text
                    key={tick.label}
                    x={tick.x}
                    y={H - 4}
                    textAnchor="middle"
                    fill="rgba(250, 247, 242, 0.42)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {tick.label}
                  </text>
                ))}
              </svg>

              {chartData.pts.length === 0 && (
                <div style={{ textAlign: 'center', fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.45)', marginTop: '4px' }}>
                  {isEn ? 'No real readings recorded for this day yet.' : 'Aucun relevé réel enregistré sur cette journée.'}
                </div>
              )}
            </div>
          </div>

          {/* 4. Analyse & Protocole */}
          <div
            style={{
              padding: '16px',
              borderRadius: '24px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {isAnomaly ? <Sparkles size={15} color="#FF6961" /> : <Info size={15} color={primaryColor} />}
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#FAF7F2' }}>
                {isAnomaly
                  ? (isEn ? 'Action Protocol' : 'Protocole recommandé')
                  : (isEn ? 'Biological Signals' : 'Signaux biologiques')}
              </span>
            </div>

            {isAnomaly && dailyEval.anomaly ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: 'rgba(250, 247, 242, 0.85)', lineHeight: 1.45 }}>
                <div style={{ padding: '10px 12px', borderRadius: '14px', background: 'rgba(255, 69, 58, 0.1)', border: '1px solid rgba(255, 69, 58, 0.25)' }}>
                  {t('immunity.diag_factor_temp')} (<strong>+{dailyEval.anomaly.tempDelta}°C</strong>) · {t('immunity.diag_factor_hrv')} (<strong>{dailyEval.anomaly.hrvDelta} ms</strong>)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div><strong style={{ color: '#34D399' }}>1. {t('immunity.diag_step1_title')}</strong> {t('immunity.diag_step1_desc')}</div>
                  <div><strong style={{ color: '#34D399' }}>2. {t('immunity.diag_step2_title')}</strong> {t('immunity.diag_step2_desc')}</div>
                  <div><strong style={{ color: '#34D399' }}>3. {t('immunity.diag_step3_title')}</strong> {t('immunity.diag_step3_desc')}</div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '12.5px', color: 'rgba(250, 247, 242, 0.78)', lineHeight: 1.45 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <CheckCircle2 size={15} color={primaryColor} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    {isEn
                      ? 'Skin temperature is tracked continuously vs. your 7-day personal baseline to catch early thermal elevation (+0.55°C).'
                      : 'Votre température cutanée est comparée à votre habitude sur 7 jours pour repérer toute hausse précoce (+0,55 °C).'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <CheckCircle2 size={15} color={primaryColor} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    {isEn
                      ? 'Nocturnal HRV confirms autonomic stability and flags hidden fatigue or recovery drops (-14 ms).'
                      : 'Votre VRC nocturne vérifie la stabilité du système nerveux et signale une baisse de récupération (-14 ms).'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <CheckCircle2 size={15} color={primaryColor} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    {isEn
                      ? 'Alerts trigger only on sustained multi-sample deviations to eliminate false alarms.'
                      : 'Aucune alerte isolée : le radar confirme toujours sur plusieurs relevés réels pour éviter les fausses alertes.'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
