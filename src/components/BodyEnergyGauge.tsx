import React from 'react';
import { useApp } from '../context/AppContext';
import { Zap } from 'lucide-react';

interface BodyEnergyGaugeProps {
  energy: number;
  wake: number;
  wakeTime?: string;
}

export const BodyEnergyGauge: React.FC<BodyEnergyGaugeProps> = ({ energy, wake, wakeTime = '07:00' }) => {
  const { t, isFirstLaunch, cardThemeMode } = useApp();
  const isMono = cardThemeMode === 'monochrome';
  const isZeroState = isFirstLaunch || energy === 0;

  const r = 44;
  const strokeLen = Math.PI * r;
  const fillLen = (energy / 100) * strokeLen;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        padding: '16px 18px',
        borderRadius: '26px',
        overflow: 'hidden',
        background: isMono
          ? '#FFFFFF'
          : 'radial-gradient(ellipse at 50% 115%, rgba(14, 165, 233, 0.16) 0%, rgba(14, 165, 233, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
        borderTop: '1px solid rgba(11, 12, 14, 0.08)',
        borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
        borderRight: '1px solid rgba(11, 12, 14, 0.08)',
        borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(14, 165, 233, 0.55)',
        boxShadow: isMono
          ? '0 10px 26px rgba(11, 12, 14, 0.06)'
          : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(14, 165, 233, 0.08)',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        userSelect: 'none',
      }}
    >
      {/* Top Row: Title + Circular Zap Orb + Status Badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13.5px', fontWeight: 500, color: '#0B0C0E' }}>
            {t('energy.title')}
          </span>
          <span
            style={{
              fontSize: '9.5px',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: '999px',
              color: isMono ? '#0B0C0E' : '#0284C7',
              background: isMono ? '#F5F5F7' : 'rgba(14, 165, 233, 0.10)',
              border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(14, 165, 233, 0.24)',
            }}
          >
            {isZeroState ? 'En attente de nuit' : (energy >= 70 ? t('energy.recharged') : t('energy.moderate'))}
          </span>
        </div>

        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: isMono ? '#F5F5F7' : 'rgba(14, 165, 233, 0.11)',
            border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(14, 165, 233, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Zap size={15} color={isMono ? "#0B0C0E" : "#0284C7"} strokeWidth={1.9} />
        </div>
      </div>

      {/* Main Content: Semicircle Arch + Large Numeral + Breakdown */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', zIndex: 2 }}>
        {/* Left: Semicircle Gauge */}
        <div style={{ position: 'relative', width: '110px', height: '60px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <svg width="110" height="60" viewBox="0 0 110 60" style={{ position: 'absolute', top: 0, left: 0, overflow: 'visible' }}>
            <path
              d="M 10 54 A 45 45 0 0 1 100 54"
              fill="none"
              stroke="rgba(11, 12, 14, 0.08)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M 10 54 A 45 45 0 0 1 100 54"
              fill="none"
              stroke={isMono ? '#0B0C0E' : '#0EA5E9'}
              strokeWidth="7"
              strokeDasharray={`${strokeLen}`}
              strokeDashoffset={`${strokeLen - fillLen}`}
              strokeLinecap="round"
              style={{
                filter: isMono ? 'none' : 'drop-shadow(0 0 6px rgba(14, 165, 233, 0.35))',
                transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </svg>
          <div style={{ display: 'flex', alignItems: 'baseline', marginBottom: '2px', zIndex: 2 }}>
            <span className="aurel-metric-num" style={{ fontSize: '32px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1, letterSpacing: '-0.8px' }}>
              {isZeroState ? '--' : energy}
            </span>
            {!isZeroState && <span style={{ fontSize: '15px', fontWeight: 500, color: '#667085', marginLeft: '1px' }}>%</span>}
          </div>
        </div>

        {/* Right: Exactly 2 Key Metrics (At Wake with actual wake time & At Now) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, minWidth: 0, justifyContent: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11.5px', color: '#667085', whiteSpace: 'nowrap' }}>
              {`${t('energy.wake')} (${wakeTime})`}
            </span>
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#0B0C0E', whiteSpace: 'nowrap' }}>
              {isZeroState ? '--' : `${wake}%`}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11.5px', color: '#667085', whiteSpace: 'nowrap' }}>
              {t('energy.current')}
            </span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: isMono ? '#0B0C0E' : '#0284C7', whiteSpace: 'nowrap' }}>
              {isZeroState ? '--' : `${energy}%`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
