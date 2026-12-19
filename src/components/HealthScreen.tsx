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
          background: '#0B0C0E',
          border: '1px solid rgba(11, 12, 14, 0.10)',
          boxShadow: '0 18px 40px rgba(11, 12, 14, 0.16), 0 2px 10px rgba(11, 12, 14, 0.08)',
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
              filter: 'brightness(1.18) contrast(1.12)',
              transform: 'translateZ(0)',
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
            background: '#0B0C0E',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '24px',
            padding: '8px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: '#FFFFFF',
            fontSize: '12.5px',
            fontWeight: 500,
            boxShadow: '0 12px 32px rgba(11, 12, 14, 0.22)',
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
          2.5. AURELIUS BIOMETRIC INTELLIGENCE BANNER (SiteWeb Light Editorial)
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
            ? '#FFFFFF'
            : 'radial-gradient(ellipse at 50% 120%, rgba(168, 85, 247, 0.14) 0%, rgba(168, 85, 247, 0.03) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
          borderTop: '1px solid rgba(11, 12, 14, 0.08)',
          borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
          borderRight: '1px solid rgba(11, 12, 14, 0.08)',
          borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(147, 51, 234, 0.45)',
          boxShadow: isMono
            ? '0 10px 26px rgba(11, 12, 14, 0.06)'
            : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(147, 51, 234, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          transition: 'transform 0.18s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '11px', flex: 1, minWidth: 0 }}>
          {/* Circular Amethyst Icon Chip */}
          <div
            style={{
              position: 'relative',
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              background: isMono ? '#F5F5F7' : 'rgba(147, 51, 234, 0.10)',
              border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(147, 51, 234, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Sparkles size={16} color={isMono ? '#0B0C0E' : '#9333EA'} strokeWidth={1.9} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#0B0C0E', letterSpacing: '-0.2px' }}>
                Aurelius
              </span>
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  background: isMono ? '#F5F5F7' : 'rgba(147, 51, 234, 0.10)',
                  border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(147, 51, 234, 0.24)',
                  color: isMono ? '#0B0C0E' : '#7E22CE',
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
                color: '#667085',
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
              background: '#F5F5F7',
              border: '1px solid rgba(11, 12, 14, 0.08)',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              color: '#0B0C0E',
              cursor: 'pointer',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            <Camera size={12} strokeWidth={2} color={isMono ? '#0B0C0E' : '#9333EA'} />
            <span>
              {dayNutrition.calories > 0 ? `${fmtNum(dayNutrition.calories)} kcal` : 'Nutrition'}
            </span>
          </button>

          <div
            style={{
              padding: '5px 11px',
              borderRadius: '999px',
              background: '#111111',
              border: '1px solid #111111',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#FFFFFF' }}>
              {language === 'fr' ? 'Ouvrir' : 'Open'}
            </span>
            <ArrowUpRight size={12} color="#FFFFFF" />
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. WIDE "GENERAL STATE" ADVANCED SENSING BANNER CARD
             (Placé en haut à la place de la carte fréquence cardiaque)
          ===================================================================== */}
      <div
        onClick={() => openModal('general_state')}
        role="button"
        tabIndex={0}
        title="État général & dynamique hebdomadaire"
        style={{
          position: 'relative',
          width: '100%',
          minHeight: '132px',
          padding: '16px 18px',
          borderRadius: '26px',
          overflow: 'hidden',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: isMono
            ? '#0B0C0E'
            : 'radial-gradient(ellipse at 35% 100%, rgba(217, 249, 112, 0.25) 0%, rgba(82, 102, 42, 0.16) 48%, rgba(11, 12, 14, 0.98) 80%), #0B0C0E',
          borderTop: '1px solid rgba(11, 12, 14, 0.10)',
          borderLeft: '1px solid rgba(11, 12, 14, 0.10)',
          borderRight: '1px solid rgba(11, 12, 14, 0.10)',
          borderBottom: isMono ? '1.5px solid rgba(255, 255, 255, 0.28)' : '1.5px solid rgba(217, 249, 112, 0.45)',
          boxShadow: '0 16px 36px rgba(11, 12, 14, 0.15), 0 2px 8px rgba(11, 12, 14, 0.06)',
        }}
      >
        {/* Top-Left Sparkle + Titre "État général" + Sous-titre "+3 vs hier" */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', zIndex: 3 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Sparkles size={13} color="#FAF7F2" fill="#FAF7F2" />
            <span
              style={{
                fontSize: '13px',
                fontWeight: 600,
                color: '#FAF7F2',
                letterSpacing: '-0.2px',
              }}
            >
              {language === "fr" ? "État général" : "General State"}
            </span>
          </div>
          {selectedDay > 0 && dayData.score > 0 && scoreDiffYesterday !== 0 && (
            <span
              style={{
                fontSize: '11px',
                fontWeight: 500,
                color: isMono ? '#FAF7F2' : (scoreDiffYesterday >= 0 ? '#30D158' : '#FF453A'),
                paddingLeft: '20px',
                letterSpacing: '0.01em',
              }}
            >
              {scoreDiffYesterday >= 0 ? `+${scoreDiffYesterday}` : scoreDiffYesterday} {language === 'fr' ? 'vs hier' : 'vs yesterday'}
            </span>
          )}
        </div>

        {/* Bottom-Left: Score + Statut */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', zIndex: 3, marginTop: '8px' }}>
          <span
            style={{
              fontSize: '42px',
              fontWeight: 300,
              color: '#FAF7F2',
              lineHeight: 1,
              letterSpacing: '-1.2px',
            }}
          >
            {dayData.score > 0 ? dayData.score : '--'}
          </span>
          <span
            style={{
              fontSize: '13px',
              fontWeight: 400,
              color: 'rgba(250, 247, 242, 0.78)',
            }}
          >
            {isFirstLaunch || dayData.score === 0 ? (language === "fr" ? "En attente de données" : "Waiting for data") : (language === "fr" ? "Équilibré" : "Equilibrate")}
          </span>
        </div>

        {/* Right Side: Clean 3D Isometric Smart Ring (High-Res Transparent, No Text) */}
        <div
          style={{
            position: 'absolute',
            right: '-15px',
            bottom: '-28px',
            width: '205px',
            height: '165px',
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          <img
            src="/assets/ring/ring-iso-transparent.png"
            alt="Aurel Ring One Smart Ring Sensors"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: 'scale(1.12)',
              filter: `${currentFinish.imgFilter} contrast(1.08) drop-shadow(0 16px 32px rgba(0, 0, 0, 0.95))`,
            }}
          />
        </div>

        {/* Top-Right Circular Frosted Glass Arrow Button (↗) */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            openModal('general_state');
          }}
          style={{
            position: 'absolute',
            top: '14px',
            right: '14px',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 4,
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
          title="Ouvrir la vue détaillée de l'état général"
        >
          <ArrowUpRight size={16} color="#FAF7F2" strokeWidth={1.8} />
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
            background: '#F5F5F7',
            border: '1px solid rgba(11, 12, 14, 0.08)',
            marginTop: '4px',
            marginBottom: '4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px' }}>📅</span>
            <span style={{ fontSize: '12.5px', color: '#0B0C0E', fontWeight: 500 }}>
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
              borderRadius: '999px',
              background: '#111111',
              border: 'none',
              color: '#FFFFFF',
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
          4. SECTION HEADER: "Mon activité" (Centré)
          ===================================================================== */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '4px 0',
          marginTop: '6px',
          marginBottom: '2px',
        }}
      >
        <h2
          style={{
            fontSize: '17px',
            fontWeight: 600,
            color: '#0B0C0E',
            margin: 0,
            letterSpacing: '-0.028em',
            textAlign: 'center',
          }}
        >
          {language === 'fr' ? 'Mon activité' : 'My activity'}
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
            CARD 2: "Pas effectués" (Calories & Activité) - VIBRANT ORANGE
            ----------------------------------------------------------------- */}
        <div
          className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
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
            minHeight: '160px',
            padding: '16px 15px 14px 15px',
            borderRadius: '26px',
            overflow: 'hidden',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: isMono
              ? '#FFFFFF'
              : 'radial-gradient(ellipse at 50% 108%, rgba(249, 115, 22, 0.17) 0%, rgba(249, 115, 22, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
            borderTop: '1px solid rgba(11, 12, 14, 0.08)',
            borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
            borderRight: '1px solid rgba(11, 12, 14, 0.08)',
            borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(234, 88, 12, 0.55)',
            boxShadow: isMono
              ? '0 10px 26px rgba(11, 12, 14, 0.06)'
              : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(249, 115, 22, 0.09)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1.25 }}>
              {selectedDay === TODAY_INDEX && weekOffset === 0
                ? (language === 'fr' ? <>Pas effectués<br />aujourd'hui</> : <>Steps Taken<br />Today</>)
                : (language === 'fr' ? <>Pas effectués<br />{weekDays[selectedDay]?.long || ''}</> : <>Steps ·<br />{weekDays[selectedDay]?.long || ''}</>)}
            </span>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: isMono ? '#F5F5F7' : 'rgba(249, 115, 22, 0.12)',
                border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(249, 115, 22, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Flame size={16} color={isMono ? "#0B0C0E" : "#EA580C"} fill={isMono ? "transparent" : "rgba(249, 115, 22, 0.22)"} strokeWidth={1.9} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '4px 0 2px 0' }}>
            <span className="aurel-metric-num" style={{ fontSize: '34px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1 }}>
              {dayData.steps > 0 ? fmtNum(dayData.steps) : '--'}
            </span>
            <span style={{ fontSize: '10.5px', color: isMono ? '#667085' : '#EA580C', marginTop: '4px', fontWeight: 600 }}>
              {dayData.steps > 0 ? `${dayData.activeKcal} ${language === 'fr' ? 'kcal brûlées' : 'kcal burned'}` : (language === 'fr' ? '0 kcal brûlée' : '0 kcal burned')}
            </span>
          </div>

          <div style={{ position: 'relative', width: '100%', paddingTop: '8px', paddingBottom: '4px' }}>
            <div style={{ width: '100%', height: '3.5px', background: 'rgba(11, 12, 14, 0.08)', borderRadius: '3px', position: 'relative' }}>
              <div
                style={{
                  width: `${stepsProgress}%`,
                  height: '100%',
                  borderRadius: '3px',
                  background: isMono ? '#0B0C0E' : 'linear-gradient(90deg, #EA580C, #F59E0B)',
                  boxShadow: isMono ? 'none' : '0 0 8px rgba(249, 115, 22, 0.35)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: `${stepsProgress}%`,
                  top: '-3px',
                  transform: 'translateX(-50%) rotate(45deg)',
                  width: '8px',
                  height: '8px',
                  borderRadius: '1.5px',
                  background: isMono ? '#0B0C0E' : '#EA580C',
                  border: '1.5px solid #FFFFFF',
                  boxShadow: '0 2px 6px rgba(11, 12, 14, 0.18)',
                }}
              />
            </div>
          </div>
        </div>

        {/* -----------------------------------------------------------------
            CARD 3: "Équilibre nerveux" (VRC / HRV — à la place de la SpO2)
            ----------------------------------------------------------------- */}
        <div
          className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
          onClick={() => openMetricDetail('hrv')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de l'équilibre neuronal & VRC"
          style={{
            position: 'relative',
            minHeight: '160px',
            padding: '16px 15px 14px 15px',
            borderRadius: '26px',
            overflow: 'hidden',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: isMono
              ? '#FFFFFF'
              : 'radial-gradient(ellipse at 50% 108%, rgba(132, 204, 22, 0.19) 0%, rgba(132, 204, 22, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
            borderTop: '1px solid rgba(11, 12, 14, 0.08)',
            borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
            borderRight: '1px solid rgba(11, 12, 14, 0.08)',
            borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(101, 163, 13, 0.55)',
            boxShadow: isMono
              ? '0 10px 26px rgba(11, 12, 14, 0.06)'
              : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(132, 204, 22, 0.09)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1.25 }}>
              {language === 'fr' ? <>Équilibre nerveux<br />optimal</> : <>Optimal neural<br />balance</>}
            </span>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: isMono ? '#F5F5F7' : 'rgba(132, 204, 22, 0.15)',
                border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(101, 163, 13, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Brain size={16} color={isMono ? "#0B0C0E" : "#65A30D"} strokeWidth={1.9} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '4px 0 2px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline' }}>
              <span className="aurel-metric-num" style={{ fontSize: '34px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1 }}>
                {dayData.hrv && dayData.hrv > 0 ? dayData.hrv : '--'}
              </span>
              {dayData.hrv && dayData.hrv > 0 ? (
                <span style={{ fontSize: '14px', fontWeight: 600, color: isMono ? '#667085' : '#65A30D', marginLeft: '3px' }}>ms</span>
              ) : null}
            </div>
            <span style={{ fontSize: '10.5px', color: isMono ? '#667085' : '#65A30D', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
              {dayData.hrv && dayData.hrv > 0 ? (
                <span>{language === 'fr' ? 'VRC · Normal' : 'HRV · Normal'}</span>
              ) : (
                <span>--</span>
              )}
            </span>
          </div>

          <svg width="100%" height="26" viewBox="0 0 150 26" fill="none" style={{ overflow: 'visible', marginTop: '2px' }}>
            <path d={!dayData.hrv || dayData.hrv === 0 ? "M 0 13 L 150 13" : "M 0 13 Q 22 3, 45 13 T 90 13 T 135 13 T 150 9"} stroke={isMono ? "rgba(11, 12, 14, 0.16)" : "rgba(101, 163, 13, 0.25)"} strokeWidth="1.3" fill="none" />
            <path
              d={!dayData.hrv || dayData.hrv === 0 ? "M 0 13 L 150 13" : "M 0 13 Q 22 23, 45 13 T 90 13 T 135 13 T 150 17"}
              stroke={isMono ? '#0B0C0E' : '#84CC16'}
              strokeWidth="2"
              fill="none"
              style={{ filter: isMono ? 'none' : 'drop-shadow(0 0 4px rgba(132, 204, 22, 0.4))' }}
            />
          </svg>
        </div>

        {/* -----------------------------------------------------------------
            CARD 4: "Température cutanée" - LUMINOUS GOLD / AMBER
            ----------------------------------------------------------------- */}
        <div
          className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
          onClick={() => openMetricDetail('temp')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de la Température Cutanée"
          style={{
            position: 'relative',
            minHeight: '160px',
            padding: '16px 15px 14px 15px',
            borderRadius: '26px',
            overflow: 'hidden',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: isMono
              ? '#FFFFFF'
              : 'radial-gradient(ellipse at 50% 108%, rgba(245, 158, 11, 0.18) 0%, rgba(245, 158, 11, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
            borderTop: '1px solid rgba(11, 12, 14, 0.08)',
            borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
            borderRight: '1px solid rgba(11, 12, 14, 0.08)',
            borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(217, 119, 6, 0.55)',
            boxShadow: isMono
              ? '0 10px 26px rgba(11, 12, 14, 0.06)'
              : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(245, 158, 11, 0.09)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1.25 }}>
              {language === 'fr' ? <>Température<br />cutanée</> : <>Skin<br />Temperature</>}
            </span>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: isMono ? '#F5F5F7' : 'rgba(245, 158, 11, 0.13)',
                border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(217, 119, 6, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Thermometer size={16} color={isMono ? "#0B0C0E" : "#D97706"} strokeWidth={1.9} />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'baseline', margin: '2px 0' }}>
            <span className="aurel-metric-num" style={{ fontSize: '30px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1 }}>
              {skinTempAbs}
            </span>
            {skinTempAbs !== '--' && <span style={{ fontSize: '15px', fontWeight: 600, color: isMono ? '#667085' : '#D97706', marginLeft: '1px' }}>°c</span>}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <svg width="100%" height="20" viewBox="0 0 140 22" style={{ overflow: 'visible' }}>
              <path d={skinTempAbs === '--' ? "M 4 11 L 136 11" : "M 4 16 C 35 16, 55 4, 85 4 C 110 4, 125 10, 136 12"} fill="none" stroke={isMono ? "rgba(11, 12, 14, 0.16)" : "rgba(217, 119, 6, 0.24)"} strokeWidth="1.1" strokeDasharray="2 2.5" />
              <path
                d={skinTempAbs === '--' ? "M 4 11 L 136 11" : "M 4 18 C 35 18, 52 10, 74 10 C 96 10, 115 16, 136 16"}
                fill="none"
                stroke={isMono ? '#0B0C0E' : '#F59E0B'}
                strokeWidth="2"
                style={{ filter: isMono ? 'none' : 'drop-shadow(0 0 4px rgba(245, 158, 11, 0.35))' }}
              />
              {skinTempAbs !== '--' && (
                <>
                  <circle cx="74" cy="10" r="4.5" fill="#FFFFFF" stroke={isMono ? '#0B0C0E' : '#F59E0B'} strokeWidth="2.2" />
                  <circle cx="74" cy="10" r="1.6" fill={isMono ? '#0B0C0E' : '#D97706'} />
                </>
              )}
            </svg>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: isMono ? '#667085' : '#B45309', fontWeight: 600 }}>
              <span>{skinTempAbs !== '--' && dayData?.tempDelta !== undefined ? (language === 'fr' ? `Écart ${dayData.tempDelta > 0 ? '+' : ''}${dayData.tempDelta.toFixed(2)}°C vs 36,5°` : `Delta ${dayData.tempDelta > 0 ? '+' : ''}${dayData.tempDelta.toFixed(2)}°C vs 36.5°`) : (language === 'fr' ? 'Écart vs 36,5° --' : 'Delta vs 36.5° --')}</span>
              <span>{skinTempAbs !== '--' ? (language === 'fr' ? 'Stable' : 'Stable') : '--'}</span>
            </div>
          </div>
        </div>

        {/* -----------------------------------------------------------------
            CARD 5: "Niveau de Stress & Émotion" (SDK QC 0x73) - EMERALD MINT
            ----------------------------------------------------------------- */}
        <div
          className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
          onClick={() => openMetricDetail('stress')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé du stress et de l'équilibre émotionnel"
          style={{
            position: 'relative',
            minHeight: '160px',
            padding: '16px 15px 14px 15px',
            borderRadius: '26px',
            overflow: 'hidden',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: isMono
              ? '#FFFFFF'
              : 'radial-gradient(ellipse at 50% 108%, rgba(16, 185, 129, 0.17) 0%, rgba(16, 185, 129, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
            borderTop: '1px solid rgba(11, 12, 14, 0.08)',
            borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
            borderRight: '1px solid rgba(11, 12, 14, 0.08)',
            borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(5, 150, 105, 0.55)',
            boxShadow: isMono
              ? '0 10px 26px rgba(11, 12, 14, 0.06)'
              : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(16, 185, 129, 0.08)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1.25 }}>
              {language === 'fr' ? <>Niveau de<br />stress</> : <>Nervous<br />Stress</>}
            </span>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: isMono ? '#F5F5F7' : 'rgba(16, 185, 129, 0.12)',
                border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(16, 185, 129, 0.26)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Activity size={16} color={isMono ? "#0B0C0E" : "#059669"} strokeWidth={1.9} />
            </div>
          </div>

          {(() => {
            const hasStress = dayData.stress !== undefined && dayData.stress > 0;
            const sVal = hasStress ? dayData.stress : '--';
            const sLevel = hasStress
              ? `${dayData.stressLevel || (language === 'fr' ? 'Normal' : 'Normal')}${
                  dayData.stressAvg ? ` · Moy. ${dayData.stressAvg}` : ''
                }`
              : '--';

            return (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '2px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
                    <span className="aurel-metric-num" style={{ fontSize: '32px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1 }}>
                      {sVal}
                    </span>
                    {hasStress ? <span style={{ fontSize: '11px', color: isMono ? '#667085' : '#059669', fontWeight: 600 }}>/100</span> : null}
                  </div>
                  <span style={{ fontSize: '10.5px', color: isMono ? '#667085' : '#059669', marginTop: '2px', fontWeight: 600 }}>
                    {sLevel}
                  </span>
                </div>

                <svg width="100%" height="22" viewBox="0 0 140 22" fill="none" style={{ overflow: 'visible' }}>
                  <path d={!hasStress ? "M 0 11 L 140 11" : "M 0 11 Q 20 4, 40 11 T 80 11 T 120 11 T 140 11"} stroke={isMono ? "rgba(11, 12, 14, 0.16)" : "rgba(5, 150, 105, 0.24)"} strokeWidth="1.3" fill="none" />
                  <path
                    d={!hasStress ? "M 0 11 L 140 11" : "M 0 11 Q 20 18, 40 11 T 80 11 T 120 11 T 140 7"}
                    stroke={isMono ? '#0B0C0E' : '#10B981'}
                    strokeWidth="2"
                    fill="none"
                    style={{ filter: isMono ? 'none' : 'drop-shadow(0 0 4px rgba(16, 185, 129, 0.35))' }}
                  />
                </svg>
              </>
            );
          })()}
        </div>

        {/* -----------------------------------------------------------------
            CARD 6: "Fréquence Cardiaque" (BPM) - CRIMSON / ROSE
            ----------------------------------------------------------------- */}
        <div
          className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
          onClick={() => openMetricDetail('bpm')}
          role="button"
          tabIndex={0}
          title="Ouvrir le suivi détaillé 24h de la fréquence cardiaque"
          style={{
            position: 'relative',
            minHeight: '160px',
            padding: '16px 15px 14px 15px',
            borderRadius: '26px',
            overflow: 'hidden',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            background: isMono
              ? '#FFFFFF'
              : 'radial-gradient(ellipse at 50% 108%, rgba(239, 68, 68, 0.16) 0%, rgba(239, 68, 68, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
            borderTop: '1px solid rgba(11, 12, 14, 0.08)',
            borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
            borderRight: '1px solid rgba(11, 12, 14, 0.08)',
            borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(220, 38, 38, 0.55)',
            boxShadow: isMono
              ? '0 10px 26px rgba(11, 12, 14, 0.06)'
              : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(239, 68, 68, 0.09)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1.25 }}>
                {language === 'fr' ? <>Fréquence<br />cardiaque</> : <>Heart<br />Rate</>}
              </span>
            </div>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: isMono ? '#F5F5F7' : 'rgba(239, 68, 68, 0.12)',
                border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(239, 68, 68, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Heart size={16} color={isMono ? "#0B0C0E" : "#DC2626"} fill={isLiveHrActive ? "#DC2626" : (isMono ? "transparent" : "rgba(239, 68, 68, 0.20)")} strokeWidth={1.9} />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '2px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
              <span className="aurel-metric-num" style={{ fontSize: '32px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1 }}>
                {bpmValue > 0 ? bpmValue : '--'}
              </span>
              {bpmValue > 0 ? <span style={{ fontSize: '11px', color: isMono ? '#667085' : '#DC2626', fontWeight: 600 }}>bpm</span> : null}
            </div>
            <span style={{ fontSize: '10.5px', color: isMono ? '#667085' : '#DC2626', marginTop: '2px', fontWeight: 600 }}>
              {bpmValue > 0 ? (dayData.restingBpm ? (language === 'fr' ? `Repos · ${dayData.restingBpm} bpm` : `Resting · ${dayData.restingBpm} bpm`) : (language === 'fr' ? 'Pouls actif' : 'Active pulse')) : '--'}
            </span>
          </div>

          <svg width="100%" height="22" viewBox="0 0 140 22" fill="none" style={{ overflow: 'visible' }}>
            <path
              d={bpmValue === 0 ? "M 0 11 L 140 11" : "M 0 11 L 35 11 L 42 16 L 48 3 L 55 20 L 62 7 L 68 11 L 140 11"}
              stroke={isMono ? '#0B0C0E' : '#EF4444'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              style={{ filter: isMono ? 'none' : 'drop-shadow(0 0 4px rgba(239, 68, 68, 0.35))' }}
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
            className={`aurel-bento-card ${isMono ? 'aurel-bento-mono' : ''}`}
            onClick={() => setTab('sleep')}
            role="button"
            tabIndex={0}
            title={language === 'fr' ? "Ouvrir l’analyse détaillée du sommeil" : 'Open detailed sleep analysis'}
            style={{
              position: 'relative',
              width: '100%',
              padding: '16px 18px',
              borderRadius: '26px',
              overflow: 'hidden',
              cursor: 'pointer',
              background: isMono
                ? '#FFFFFF'
                : 'radial-gradient(ellipse at 50% 115%, rgba(99, 102, 241, 0.16) 0%, rgba(99, 102, 241, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
              borderTop: '1px solid rgba(11, 12, 14, 0.08)',
              borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
              borderRight: '1px solid rgba(11, 12, 14, 0.08)',
              borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(79, 70, 229, 0.55)',
              boxShadow: isMono
                ? '0 10px 26px rgba(11, 12, 14, 0.06)'
                : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(99, 102, 241, 0.09)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              userSelect: 'none',
              transition: 'transform 0.18s ease, box-shadow 0.18s ease',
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
                    background: isMono ? '#F5F5F7' : 'rgba(99, 102, 241, 0.12)',
                    border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(79, 70, 229, 0.26)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Moon size={16} color={isMono ? '#0B0C0E' : '#4F46E5'} strokeWidth={1.9} />
                </div>
                <div>
                  <span style={{ fontSize: '13.5px', fontWeight: 500, color: '#0B0C0E' }}>
                    {language === 'fr' ? 'Temps passé à dormir' : 'Time Asleep'}
                  </span>
                  <div style={{ fontSize: '11px', color: '#667085', marginTop: '1px' }}>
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
                  background: isMono ? '#F5F5F7' : 'rgba(99, 102, 241, 0.10)',
                  border: isMono ? '1px solid rgba(11, 12, 14, 0.08)' : '1px solid rgba(79, 70, 229, 0.24)',
                  fontSize: '11px',
                  color: isMono ? '#0B0C0E' : '#4F46E5',
                  fontWeight: 600,
                }}
              >
                <span>{language === 'fr' ? 'Détails' : 'Details'}</span>
                <ArrowUpRight size={13} color={isMono ? '#0B0C0E' : '#4F46E5'} />
              </div>
            </div>

            {/* Bottom Row: Big Sleep Duration Number & Complementary Badges */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: '2px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                <span
                  className="aurel-metric-num"
                  style={{
                    fontSize: '32px',
                    fontWeight: 500,
                    letterSpacing: '-1px',
                    color: '#0B0C0E',
                    lineHeight: 1,
                    fontFamily: 'var(--font-display, Inter, -apple-system, BlinkMacSystemFont)',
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
                        color: isMono ? '#0B0C0E' : '#4F46E5',
                        padding: '3px 8px',
                        borderRadius: '8px',
                        background: '#F5F5F7',
                        border: '1px solid rgba(11, 12, 14, 0.08)',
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
                        color: isMono ? '#0B0C0E' : '#4F46E5',
                        padding: '3px 8px',
                        borderRadius: '8px',
                        background: isMono ? '#F5F5F7' : 'rgba(99, 102, 241, 0.12)',
                        border: isMono ? '1px solid rgba(11, 12, 14, 0.08)' : '1px solid rgba(79, 70, 229, 0.25)',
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
