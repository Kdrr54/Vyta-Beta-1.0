import React from 'react';
import { useApp } from '../context/AppContext';
import { weekMetrics, statusFor, finishes, emptyDayMetrics, TODAY_INDEX, WEEK } from '../data/health';
import { WeekSelector } from './WeekSelector';
import { BodyEnergyGauge } from './BodyEnergyGauge';
import { ImmunityRadar } from './ImmunityRadar';
import { CardioAge } from './CardioAge';
import { Brain, Flame, Sparkles, ArrowUpRight, Activity, Droplets, Thermometer, Moon, RefreshCw, Wind, Heart, Camera } from 'lucide-react';
import { fmtNum, fmtDuration } from '../lib/format';
import { qringBle } from '../lib/qringBleService';
import { getDailyNutritionSummary } from '../lib/calAiService';

export const HealthScreen: React.FC = () => {
  const { selectedDay, setSelectedDay, selectedDateKey, setTab, openModal, openMetricDetail, ring, finish, language, weekData, isFirstLaunch, isSimulating, toggleSimulation, cardThemeMode, setCardThemeMode, liveBpm, isLiveHrActive, toggleLiveHr, weekOffset, goToCurrentWeek, weekDays } = useApp();
  const isMono = cardThemeMode === 'monochrome';
  const handleSetThemeMode = (mode: 'monochrome' | 'colored') => setCardThemeMode(mode);
  const currentFinish = finishes.find((f) => f.id === finish) || finishes[1];

  const [isSyncingRing, setIsSyncingRing] = React.useState(false);
  const [syncFeedback, setSyncFeedback] = React.useState<string | null>(null);
  const [dayNutrition, setDayNutrition] = React.useState(() => getDailyNutritionSummary(selectedDateKey));

  React.useEffect(() => {
    setDayNutrition(getDailyNutritionSummary(selectedDateKey));
    const onMealsUpdated = () => setDayNutrition(getDailyNutritionSummary(selectedDateKey));
    window.addEventListener('aurel-meals-updated', onMealsUpdated);
    return () => window.removeEventListener('aurel-meals-updated', onMealsUpdated);
  }, [selectedDateKey]);

  const handleSyncRing = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!ring.isConnected) {
      openModal('settings');
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try { navigator.vibrate([15, 20, 25]); } catch (_) {}
    }
    setIsSyncingRing(true);
    setSyncFeedback(language === 'fr' ? 'Synchronisation de la bague...' : 'Syncing ring data...');
    try {
      await qringBle.syncAllRingData(true);
      setSyncFeedback(language === 'fr' ? '✓ Données de la bague synchronisées' : '✓ Ring data synchronized');
    } catch (_) {
      setSyncFeedback(language === 'fr' ? 'Échec de synchronisation' : 'Sync failed');
    } finally {
      setIsSyncingRing(false);
      setTimeout(() => setSyncFeedback(null), 2400);
    }
  };

  // Synchroniser automatiquement avec cooldown (20s géré dans syncAllRingData)
  React.useEffect(() => {
    if (qringBle.isConnected()) {
      qringBle.syncAllRingData(false);
    }
  }, []);

  React.useEffect(() => {
    if (ring.isConnected && qringBle.isConnected()) {
      qringBle.syncAllRingData(false);
    }
  }, [ring.isConnected]);

  const dayData = (weekData && weekData[selectedDay]) || (isFirstLaunch ? emptyDayMetrics : (weekMetrics[selectedDay] || weekMetrics[3]));
  const batteryPct = ring.batteryRing || 0;
  const isLowBattery = batteryPct <= 20;
  const batteryAccent = isMono ? '#FAF7F2' : (isLowBattery ? '#FF5A52' : '#D9F970');
  const batteryAccentSoft = isMono ? 'rgba(255, 255, 255, 0.78)' : (isLowBattery ? 'rgba(255, 90, 82, 0.78)' : 'rgba(228, 255, 142, 0.78)');
  const neuralPct = dayData?.pillars?.recovery && dayData.pillars.recovery > 0 ? dayData.pillars.recovery : 0;
  const skinTempAbs =
    dayData?.skinTemp && dayData.skinTemp >= 30
      ? dayData.skinTemp.toFixed(1)
      : dayData?.tempDelta !== undefined && dayData.tempDelta !== 0
      ? (36.5 + dayData.tempDelta).toFixed(1)
      : '--';
  const [stepsGoal, setStepsGoal] = React.useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('vyta_steps_goal'));
      if (Number.isFinite(saved) && saved >= 1000 && saved <= 50000) return Math.round(saved);
    } catch (_) {}
    return 10000;
  });

  React.useEffect(() => {
    const onGoalChanged = (e: Event) => {
      const next = Number((e as CustomEvent<number>)?.detail);
      if (Number.isFinite(next) && next >= 1000) setStepsGoal(next);
    };
    window.addEventListener('vyta:steps-goal-changed', onGoalChanged);
    return () => window.removeEventListener('vyta:steps-goal-changed', onGoalChanged);
  }, []);

  const stepsProgress = Math.min(100, Math.round(((dayData.steps || 0) / stepsGoal) * 100));
  const prevDayData = selectedDay > 0 ? (weekData && weekData[selectedDay - 1]) : null;
  const scoreDiffYesterday =
    prevDayData && prevDayData.score > 0 && prevDayData.sleep?.score > 0 && dayData.score > 0
      ? dayData.score - prevDayData.score
      : 0;

  const isToday = selectedDay === TODAY_INDEX;
  const bpmValue = (isToday && liveBpm > 0)
    ? liveBpm
    : (dayData.bpm && dayData.bpm > 0 ? dayData.bpm : (dayData.restingBpm && dayData.restingBpm > 0 ? dayData.restingBpm : 0));

  // Generate 60 radial tick marks for the circular HUD around the ring
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const angleDeg = i * 6;
    const isMajor = i % 5 === 0;
    return { angleDeg, isMajor };
  });

  return (
    <div className="screen-content" style={{ paddingTop: '4px', gap: '14px' }}>
      {/* =====================================================================
          1. HORIZONTAL WEEK SELECTOR (At the top of all tabs)
          ===================================================================== */}
      <WeekSelector />

      {/* =====================================================================
          2. EDITORIAL HERO STAGE: Greek Statue "FOCUS" with Smart Ring as "O"
          ===================================================================== */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1024 / 640',
          maxHeight: '250px',
          borderRadius: '28px',
          overflow: 'hidden',
          cursor: 'default',
          background: '#000000',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 20px 48px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
        }}
      >
        {/* Background Photo: Statue with "F  CUS" */}
        <img
          src="/assets/focus-statue-no-o.jpg"
          alt="Focus Statue"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center center',
          }}
        />

        {/* Cinematic Vignette Overlay */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 50% 50%, transparent 65%, rgba(0,0,0,0.35) 100%), linear-gradient(180deg, rgba(0,0,0,0.3) 0%, transparent 35%, transparent 65%, rgba(0,0,0,0.55) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* 3D Smart Ring embedded as the "O" of FOCUS with Battery inside - Tap to Synchronize */}
        <div
          onClick={handleSyncRing}
          role="button"
          tabIndex={0}
          title={language === 'fr' ? 'Toucher pour synchroniser les données de la bague' : 'Tap to sync ring data'}
          style={{
            position: 'absolute',
            left: '34.38%',
            top: '45.0%',
            transform: isSyncingRing ? 'translate(-50%, -50%) scale(1.08)' : 'translate(-50%, -50%)',
            width: '13.09%',
            height: '20.94%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 3,
            cursor: 'pointer',
            transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          {/* Smart Ring Front Render */}
          <img
            src="/assets/ring/ring-front-tight.png"
            alt="Smart Ring as O"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              filter:
                'brightness(1.18) contrast(1.12) drop-shadow(0 2px 8px rgba(0,0,0,0.85))',
              transition: 'transform 0.25s ease',
            }}
          />

          {/* Battery readout centered INSIDE the ring opening */}
          <div
            style={{
              position: 'relative',
              zIndex: 4,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              userSelect: 'none',
              transform: 'translateY(-1px)',
            }}
          >
            {ring.isConnected && batteryPct > 0 ? (
              <>
                <span
                  style={{
                    fontSize: '17px',
                    fontWeight: 300,
                    color: '#FAF7F2',
                    lineHeight: 1,
                    letterSpacing: '-0.5px',
                    fontFamily: 'var(--font-display, -apple-system, sans-serif)',
                  }}
                >
                  {batteryPct}
                </span>
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 600,
                    color: isLowBattery ? '#FF5A52' : '#D9F970',
                    marginLeft: '1px',
                    lineHeight: 1,
                    fontFamily: 'var(--font-mono, monospace)',
                  }}
                >
                  %
                </span>
              </>
            ) : (
              <span
                style={{
                  fontSize: '15px',
                  fontWeight: 300,
                  color: 'rgba(250, 247, 242, 0.35)',
                  lineHeight: 1,
                  letterSpacing: '0.5px',
                  fontFamily: 'var(--font-display, -apple-system, sans-serif)',
                }}
              >
                --
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Floating Synchronization Toast Feedback */}
      {syncFeedback && (
        <div
          style={{
            position: 'fixed',
            top: '64px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 9999,
            background: 'rgba(20, 20, 22, 0.94)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(217, 249, 112, 0.35)',
            borderRadius: '24px',
            padding: '8px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#FAF7F2',
            fontSize: '12.5px',
            fontWeight: 500,
            boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#D9F970',
              boxShadow: '0 0 10px #D9F970',
            }}
          />
          {syncFeedback}
        </div>
      )}



      <div key={selectedDay} className="day-view-transition" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* =====================================================================
          2.5. PRISM AI BIOMETRIC INTELLIGENCE BANNER (Apple Intelligence Liquid Glass)
          ===================================================================== */}
      <div
        onClick={() => openModal('prism')}
        role="button"
        tabIndex={0}
        title="Ouvrir Aurelius · Intelligence Biologique"
        style={{
          position: 'relative',
          padding: '14px 16px',
          borderRadius: '26px',
          overflow: 'hidden',
          cursor: 'pointer',
          background: isMono
            ? '#050506'
            : 'radial-gradient(ellipse at 50% 120%, rgba(192, 132, 252, 0.24) 0%, rgba(168, 85, 247, 0.07) 42%, rgba(0, 0, 0, 0.98) 78%), #000000',
          backdropFilter: 'blur(26px)',
          WebkitBackdropFilter: 'blur(26px)',
          borderTop: '1px solid rgba(255, 248, 240, 0.16)',
          borderLeft: '1px solid rgba(255, 248, 240, 0.12)',
          borderRight: '1px solid rgba(255, 248, 240, 0.12)',
          borderBottom: isMono ? '1.5px solid rgba(255, 255, 255, 0.45)' : '1.5px solid rgba(192, 132, 252, 0.65)',
          boxShadow: isMono
            ? '0 14px 32px rgba(0, 0, 0, 0.55), 0 4px 18px rgba(255, 255, 255, 0.06)'
            : '0 14px 32px rgba(0, 0, 0, 0.55), 0 4px 20px rgba(192, 132, 252, 0.14)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          transition: 'transform 0.18s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '11px', flex: 1, minWidth: 0 }}>
          {/* Circular Obsidian + Amethyst Icon Chip matching all activity cards */}
          <div
            style={{
              position: 'relative',
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: isMono ? 'rgba(255, 255, 255, 0.08)' : 'rgba(192, 132, 252, 0.16)',
              border: isMono ? '1px solid rgba(255, 255, 255, 0.2)' : '1px solid rgba(192, 132, 252, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: isMono ? 'none' : '0 0 10px rgba(192, 132, 252, 0.25)',
            }}
          >
            <Sparkles size={16} color={isMono ? '#FAF7F2' : '#C084FC'} strokeWidth={1.8} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#FAF7F2', letterSpacing: '-0.2px' }}>
                Aurelius
              </span>
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  background: isMono ? 'rgba(255, 255, 255, 0.08)' : 'rgba(192, 132, 252, 0.14)',
                  border: isMono ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid rgba(192, 132, 252, 0.35)',
                  color: isMono ? '#FAF7F2' : '#D8B4FE',
                  letterSpacing: '0.2px',
                }}
              >
                ACTIF
              </span>
            </div>
            <p
              style={{
                margin: '2px 0 0 0',
                fontSize: '11px',
                color: 'rgba(250, 247, 242, 0.58)',
                lineHeight: 1.35,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {language === 'fr' ? 'Intelligence biologique & analyse clinique en direct' : 'Live biological intelligence & clinical insights'}
            </p>
          </div>
        </div>

        {/* Action Button Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openModal('calai');
            }}
            title={language === 'fr' ? 'Aurelius Nutrition · Scanner un repas' : 'Aurelius Nutrition · Scan meal'}
            style={{
              padding: '5px 10px',
              borderRadius: '999px',
              background: isMono ? 'rgba(255, 255, 255, 0.07)' : 'rgba(192, 132, 252, 0.12)',
              border: isMono ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid rgba(192, 132, 252, 0.3)',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              color: '#FAF7F2',
              cursor: 'pointer',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            <Camera size={12} strokeWidth={2} color={isMono ? '#FAF7F2' : '#D8B4FE'} />
            <span>
              {dayNutrition.calories > 0 ? `${fmtNum(dayNutrition.calories)} kcal` : 'Nutrition'}
            </span>
          </button>

          <div
            style={{
              padding: '5px 10px',
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#FAF7F2' }}>
              {language === 'fr' ? 'Ouvrir' : 'Open'}
            </span>
            <ArrowUpRight size={12} color="#FAF7F2" />
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. GENERAL STATE BANNER CARD (Apple Health HIG)
          ===================================================================== */}
      <div
        className="aurel-bento-card aurel-bento-mono"
        onClick={() => openModal('general_state')}
        role="button"
        tabIndex={0}
        title="État général & dynamique hebdomadaire"
        style={{
          position: 'relative',
          width: '100%',
          minHeight: '124px',
          padding: '16px 18px',
          borderRadius: '20px',
          overflow: 'hidden',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', zIndex: 3 }}>
          <span
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'rgba(235, 235, 245, 0.68)',
              letterSpacing: '-0.01em',
            }}
          >
            {language === "fr" ? "État général" : "General State"}
          </span>
          {selectedDay > 0 && dayData.score > 0 && scoreDiffYesterday !== 0 && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 600,
                color: scoreDiffYesterday >= 0 ? '#30D158' : '#FF453A',
              }}
            >
              {scoreDiffYesterday >= 0 ? `+${scoreDiffYesterday}` : scoreDiffYesterday} {language === 'fr' ? 'vs hier' : 'vs yesterday'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', zIndex: 3, marginTop: '10px' }}>
          <span
            className="aurel-metric-num"
            style={{
              fontSize: '40px',
              fontWeight: 600,
              color: '#FFFFFF',
              lineHeight: 1,
            }}
          >
            {dayData.score > 0 ? dayData.score : '--'}
          </span>
          <span
            style={{
              fontSize: '13.5px',
              fontWeight: 500,
              color: 'rgba(235, 235, 245, 0.56)',
            }}
          >
            {isFirstLaunch || dayData.score === 0 ? (language === "fr" ? "En attente" : "Waiting") : (language === "fr" ? "Équilibré" : "Balanced")}
          </span>
        </div>

        <div
          style={{
            position: 'absolute',
            right: '-14px',
            bottom: '-26px',
            width: '190px',
            height: '154px',
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          <img
            src="/assets/ring/ring-iso-transparent.png"
            alt="Aurel Ring One"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: 'scale(1.08)',
              filter: `${currentFinish.imgFilter} contrast(1.05)`,
            }}
          />
        </div>

        <div
          onClick={(e) => {
            e.stopPropagation();
            openModal('general_state');
          }}
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            width: '30px',
            height: '30px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 4,
            cursor: 'pointer',
          }}
          title="Ouvrir la vue détaillée de l'état général"
        >
          <ArrowUpRight size={15} color="rgba(255,255,255,0.75)" strokeWidth={2} />
        </div>
      </div>

      {/* Bannière visuelle claire si un jour passé est sélectionné, avec bouton de retour instantané à Aujourd'hui */}
      {(weekOffset !== 0 || selectedDay !== TODAY_INDEX) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderRadius: '16px',
            background: 'rgba(217, 249, 112, 0.08)',
            border: '1px solid rgba(217, 249, 112, 0.28)',
            marginTop: '4px',
            marginBottom: '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px' }}>📅</span>
            <span style={{ fontSize: '12.5px', color: '#FAF7F2', fontWeight: 500 }}>
              {language === 'fr'
                ? `Relevés du ${weekDays[selectedDay]?.long || ''} ${weekDays[selectedDay]?.date || ''} ${weekDays[selectedDay]?.month || ''}`
                : `Records for ${weekDays[selectedDay]?.long || ''} ${weekDays[selectedDay]?.date || ''} ${weekDays[selectedDay]?.month || ''}`}
            </span>
          </div>
          <button
            type="button"
            onClick={goToCurrentWeek}
            style={{
              padding: '5px 12px',
              borderRadius: '12px',
              background: '#D9F970',
              border: 'none',
              color: '#0A0A0C',
              fontSize: '11.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {language === 'fr' ? "Aujourd'hui" : 'Today'}
          </button>
        </div>
      )}

      {/* =====================================================================
          4. SECTION HEADER: "Résumé" / "Mon activité" (Left-aligned Apple Health)
          ===================================================================== */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 2px 2px 2px',
          marginTop: '4px',
        }}
      >
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '20px',
            fontWeight: 700,
            color: '#FFFFFF',
            margin: 0,
            letterSpacing: '-0.025em',
          }}
        >
          {language === 'fr' ? 'Mon activité' : 'Summary'}
        </h2>
      </div>

      {/* =====================================================================
          5. EIGHT HARMONIZED BIOMETRIC CARDS (2-Column Symmetry, Identical Size & Vibrant Signature Colors)
          ===================================================================== */}
      <div className="metrics-grid-2" style={{ gap: '12px' }}>
        {/* -----------------------------------------------------------------
            CARD 1: "Radar d'Immunité" (en haut à gauche des Pas effectués)
            ----------------------------------------------------------------- */}
        <ImmunityRadar
          compact
          anomaly={dayData.anomaly}
          hasHrv={dayData.hrv > 0}
          hasTemp={(dayData.skinTemp ?? 0) > 0 || dayData.tempDelta !== 0}
        />

        {/* -----------------------------------------------------------------
            CARD 2: "Pas effectués" — Apple Health HIG
            ----------------------------------------------------------------- */}
        <div
          className="aurel-bento-card aurel-bento-mono"
          onClick={() => {
            try { sessionStorage.setItem('vyta_pending_fit_subtab', 'steps'); } catch (_) {}
            window.dispatchEvent(new CustomEvent('vyta:open-fit-subtab', { detail: 'steps' }));
            setTab('fit');
          }}
          role="button"
          tabIndex={0}
          title="Voir le suivi complet des pas de la journée"
          style={{
            position: 'relative',
            minHeight: '148px',
            padding: '15px 15px 14px 15px',
            borderRadius: '20px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(235, 235, 245, 0.68)', lineHeight: 1.25 }}>
              {selectedDay === TODAY_INDEX && weekOffset === 0
                ? (language === 'fr' ? 'Pas' : 'Steps')
                : (language === 'fr' ? `Pas · ${weekDays[selectedDay]?.short || ''}` : `Steps · ${weekDays[selectedDay]?.short || ''}`)}
            </span>
            <Flame size={16} color="#FF9F0A" strokeWidth={2} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', margin: '8px 0 6px 0' }}>
            <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 600, color: '#FFFFFF', lineHeight: 1 }}>
              {dayData.steps > 0 ? fmtNum(dayData.steps) : '--'}
            </span>
            <span style={{ fontSize: '11.5px', color: 'rgba(235, 235, 245, 0.5)', marginTop: '4px', fontWeight: 500 }}>
              {dayData.steps > 0 ? `${dayData.activeKcal} kcal` : '0 kcal'}
            </span>
          </div>

          <div style={{ width: '100%', height: '3px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '99px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${stepsProgress}%`,
                height: '100%',
                borderRadius: '99px',
                background: '#FF9F0A',
              }}
            />
          </div>
        </div>

        {/* -----------------------------------------------------------------
            CARD 3: "VRC" (HRV) — Apple Health HIG
            ----------------------------------------------------------------- */}
        <div
          className="aurel-bento-card aurel-bento-mono"
          onClick={() => openMetricDetail('hrv')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de la VRC"
          style={{
            position: 'relative',
            minHeight: '148px',
            padding: '15px 15px 14px 15px',
            borderRadius: '20px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(235, 235, 245, 0.68)', lineHeight: 1.25 }}>
              {language === 'fr' ? 'VRC' : 'HRV'}
            </span>
            <Brain size={16} color="#64D2FF" strokeWidth={2} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', margin: '8px 0 6px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
              <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 600, color: '#FFFFFF', lineHeight: 1 }}>
                {dayData.hrv && dayData.hrv > 0 ? dayData.hrv : '--'}
              </span>
              {dayData.hrv && dayData.hrv > 0 ? (
                <span style={{ fontSize: '13px', fontWeight: 500, color: 'rgba(235, 235, 245, 0.5)' }}>ms</span>
              ) : null}
            </div>
            <span style={{ fontSize: '11.5px', color: 'rgba(235, 235, 245, 0.5)', marginTop: '4px', fontWeight: 500 }}>
              {dayData.hrv && dayData.hrv > 0 ? (language === 'fr' ? 'Équilibre normal' : 'Normal balance') : '--'}
            </span>
          </div>

          <svg width="100%" height="18" viewBox="0 0 150 22" fill="none">
            <path
              d={!dayData.hrv || dayData.hrv === 0 ? "M 0 11 L 150 11" : "M 0 11 Q 22 19, 45 11 T 90 11 T 135 11 T 150 14"}
              stroke="rgba(100, 210, 255, 0.72)"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>

        {/* -----------------------------------------------------------------
            CARD 4: "Température" — Apple Health HIG
            ----------------------------------------------------------------- */}
        <div
          className="aurel-bento-card aurel-bento-mono"
          onClick={() => openMetricDetail('temp')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de la Température Cutanée"
          style={{
            position: 'relative',
            minHeight: '148px',
            padding: '15px 15px 14px 15px',
            borderRadius: '20px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(235, 235, 245, 0.68)', lineHeight: 1.25 }}>
              {language === 'fr' ? 'Température' : 'Temperature'}
            </span>
            <Thermometer size={16} color="#FFD60A" strokeWidth={2} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', margin: '8px 0 6px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
              <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 600, color: '#FFFFFF', lineHeight: 1 }}>
                {skinTempAbs}
              </span>
              {skinTempAbs !== '--' && <span style={{ fontSize: '14px', fontWeight: 500, color: 'rgba(235, 235, 245, 0.5)' }}>°C</span>}
            </div>
            <span style={{ fontSize: '11.5px', color: 'rgba(235, 235, 245, 0.5)', marginTop: '4px', fontWeight: 500 }}>
              {skinTempAbs !== '--' && dayData?.tempDelta !== undefined
                ? `${dayData.tempDelta > 0 ? '+' : ''}${dayData.tempDelta.toFixed(1)}°C vs moy.`
                : '--'}
            </span>
          </div>

          <svg width="100%" height="18" viewBox="0 0 140 20" fill="none">
            <path
              d={skinTempAbs === '--' ? "M 2 10 L 138 10" : "M 2 14 C 35 14, 52 8, 74 8 C 96 8, 115 13, 138 13"}
              stroke="rgba(255, 214, 10, 0.72)"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>

        {/* -----------------------------------------------------------------
            CARD 5: "Stress" — Apple Health HIG
            ----------------------------------------------------------------- */}
        <div
          className="aurel-bento-card aurel-bento-mono"
          onClick={() => openMetricDetail('stress')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé du stress"
          style={{
            position: 'relative',
            minHeight: '148px',
            padding: '15px 15px 14px 15px',
            borderRadius: '20px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(235, 235, 245, 0.68)', lineHeight: 1.25 }}>
              {language === 'fr' ? 'Stress' : 'Stress'}
            </span>
            <Activity size={16} color="#30D158" strokeWidth={2} />
          </div>

          {(() => {
            const hasStress = dayData.stress !== undefined && dayData.stress > 0;
            const sVal = hasStress ? dayData.stress : '--';
            const sLevel = hasStress
              ? `${dayData.stressLevel || 'Normal'}${dayData.stressAvg ? ` · moy. ${dayData.stressAvg}` : ''}`
              : '--';

            return (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', margin: '8px 0 6px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                    <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 600, color: '#FFFFFF', lineHeight: 1 }}>
                      {sVal}
                    </span>
                    {hasStress ? <span style={{ fontSize: '12px', color: 'rgba(235, 235, 245, 0.45)', fontWeight: 500 }}>/100</span> : null}
                  </div>
                  <span style={{ fontSize: '11.5px', color: 'rgba(235, 235, 245, 0.5)', marginTop: '4px', fontWeight: 500 }}>
                    {sLevel}
                  </span>
                </div>

                <svg width="100%" height="18" viewBox="0 0 140 20" fill="none">
                  <path
                    d={!hasStress ? "M 0 10 L 140 10" : "M 0 10 Q 20 16, 40 10 T 80 10 T 120 10 T 140 7"}
                    stroke="rgba(48, 209, 88, 0.72)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </>
            );
          })()}
        </div>

        {/* -----------------------------------------------------------------
            CARD 6: "Fréquence cardiaque" (BPM) — Apple Health HIG
            ----------------------------------------------------------------- */}
        <div
          className="aurel-bento-card aurel-bento-mono"
          onClick={() => openMetricDetail('bpm')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de la fréquence cardiaque"
          style={{
            position: 'relative',
            minHeight: '148px',
            padding: '15px 15px 14px 15px',
            borderRadius: '20px',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: 'rgba(235, 235, 245, 0.68)', lineHeight: 1.25 }}>
              {language === 'fr' ? 'Fréquence' : 'Heart Rate'}
            </span>
            <Heart size={16} color="#FF453A" fill="#FF453A" strokeWidth={1.8} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', margin: '8px 0 6px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
              <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 600, color: '#FFFFFF', lineHeight: 1 }}>
                {bpmValue > 0 ? bpmValue : '--'}
              </span>
              {bpmValue > 0 ? <span style={{ fontSize: '12.5px', color: 'rgba(235, 235, 245, 0.5)', fontWeight: 500 }}>bpm</span> : null}
            </div>
            <span style={{ fontSize: '11.5px', color: 'rgba(235, 235, 245, 0.5)', marginTop: '4px', fontWeight: 500 }}>
              {bpmValue > 0 ? (dayData.restingBpm ? (language === 'fr' ? `Repos · ${dayData.restingBpm} bpm` : `Resting · ${dayData.restingBpm}`) : (language === 'fr' ? 'Pouls actif' : 'Active')) : '--'}
            </span>
          </div>

          <svg width="100%" height="18" viewBox="0 0 140 22" fill="none">
            <path
              d={bpmValue === 0 ? "M 0 11 L 140 11" : "M 0 11 L 35 11 L 42 15 L 48 4 L 55 19 L 62 8 L 68 11 L 140 11"}
              stroke="rgba(255, 69, 58, 0.78)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </div>
      </div>

      {/* =====================================================================
          7. COMPLEMENTARY BIOMETRIC MODULES
          ===================================================================== */}
      {(() => {
        const sleep = dayData.sleep;
        const prevSleep = selectedDay > 0 && weekData[selectedDay - 1] ? weekData[selectedDay - 1].sleep : undefined;
        const wakeEndMin =
          sleep && typeof sleep.endMin === 'number' && sleep.endMin > 0
            ? sleep.endMin
            : (!sleep || !(sleep.deepMin + sleep.remMin + sleep.lightMin > 0)) &&
              prevSleep &&
              typeof prevSleep.endMin === 'number' &&
              prevSleep.endMin > 0
            ? prevSleep.endMin
            : 0;
        const wakeTimeStr = wakeEndMin > 0
          ? `${String(Math.floor((((wakeEndMin % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String((((wakeEndMin % 1440) + 1440) % 1440) % 60).padStart(2, '0')}`
          : '--:--';
        return (
          <BodyEnergyGauge
            energy={dayData.bodyEnergy}
            wake={dayData.bodyEnergyWake}
            wakeTime={wakeTimeStr}
          />
        );
      })()}

      {/* =====================================================================
          COMPACT SLEEP DURATION CARD ("Temps passé à dormir")
          Direct tap-through to the dedicated Sleep tab
          ===================================================================== */}
      {(() => {
        const sleep = dayData.sleep;
        const totalMin = sleep ? (sleep.deepMin + sleep.remMin + sleep.lightMin + sleep.awakeMin) : 0;
        const effectiveMin = totalMin > 0 ? (totalMin - sleep.awakeMin) : 0;
        const efficiencyPct = totalMin > 0 ? Math.round((effectiveMin / totalMin) * 100) : 0;
        const sleepScore = sleep?.score || 0;
        const hasSleepData = totalMin > 0;

        return (
          <div
            className="aurel-bento-card aurel-bento-mono"
            onClick={() => setTab('sleep')}
            role="button"
            tabIndex={0}
            title={language === 'fr' ? "Ouvrir l’analyse détaillée du sommeil" : 'Open detailed sleep analysis'}
            style={{
              position: 'relative',
              width: '100%',
              padding: '16px 18px',
              borderRadius: '20px',
              overflow: 'hidden',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              userSelect: 'none',
            }}
          >
            {/* Top row: Title + Moon Chip + Details Pill */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: isMono ? 'rgba(255, 255, 255, 0.08)' : 'rgba(129, 140, 248, 0.18)',
                    border: isMono ? '1px solid rgba(255, 255, 255, 0.2)' : '1px solid rgba(129, 140, 248, 0.4)',
                    boxShadow: isMono ? 'none' : '0 0 10px rgba(129, 140, 248, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Moon size={16} color={isMono ? '#FAF7F2' : '#818CF8'} strokeWidth={1.8} />
                </div>
                <div>
                  <span style={{ fontSize: '13.5px', fontWeight: 500, color: 'rgba(250, 247, 242, 0.95)' }}>
                    {language === 'fr' ? 'Temps passé à dormir' : 'Time Asleep'}
                  </span>
                  <div style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.55)', marginTop: '1px' }}>
                    {hasSleepData
                      ? (language === 'fr' ? 'Nuit de récupération' : 'Restorative night')
                      : (language === 'fr' ? 'En attente de la nuit' : 'Waiting for sleep data')}
                  </div>
                </div>
              </div>

              {/* Top-Right Pill to direct to Sleep tab */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  background: isMono ? 'rgba(255, 255, 255, 0.08)' : 'rgba(129, 140, 248, 0.15)',
                  border: isMono ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid rgba(129, 140, 248, 0.35)',
                  fontSize: '11px',
                  color: isMono ? '#FAF7F2' : '#C7D2FE',
                  fontWeight: 600,
                }}
              >
                <span>{language === 'fr' ? 'Détails' : 'Details'}</span>
                <ArrowUpRight size={13} color={isMono ? '#FAF7F2' : '#818CF8'} />
              </div>
            </div>

            {/* Bottom Row: Big Sleep Duration Number & Complementary Badges */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: '2px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                <span
                  style={{
                    fontSize: '32px',
                    fontWeight: 300,
                    letterSpacing: '-1px',
                    color: '#FAF7F2',
                    lineHeight: 1,
                    fontFamily: 'var(--font-display, -apple-system, BlinkMacSystemFont)',
                  }}
                >
                  {hasSleepData ? fmtDuration(totalMin) : '--'}
                </span>
              </div>

              {hasSleepData && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {efficiencyPct > 0 && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: isMono ? '#FAF7F2' : '#A5B4FC',
                        padding: '3px 8px',
                        borderRadius: '8px',
                        background: 'rgba(255, 255, 255, 0.06)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                      }}
                    >
                      {efficiencyPct}% {language === 'fr' ? 'efficace' : 'eff.'}
                    </span>
                  )}
                  {sleepScore > 0 && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: isMono ? '#FAF7F2' : '#818CF8',
                        padding: '3px 8px',
                        borderRadius: '8px',
                        background: isMono ? 'rgba(255, 255, 255, 0.08)' : 'rgba(129, 140, 248, 0.18)',
                        border: isMono ? '1px solid rgba(255, 255, 255, 0.18)' : '1px solid rgba(129, 140, 248, 0.4)',
                      }}
                    >
                      {sleepScore}/100
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      <CardioAge score={dayData.hrv > 0 && dayData.restingBpm > 0 ? dayData.score : 0} />
      </div>
    </div>
  );
};
