import React from 'react';
import { useApp } from '../context/AppContext';
import { Heart } from 'lucide-react';

interface CardioAgeProps {
  score: number;
}

export const CardioAge: React.FC<CardioAgeProps> = ({ score }) => {
  const { profile, t, isFirstLaunch, cardThemeMode } = useApp();
  const isMono = cardThemeMode === 'monochrome';
  const isZeroState = isFirstLaunch || score === 0;

  const delta = score >= 90 ? -4 : score >= 80 ? -2 : 0;
  const estimatedAge = Math.max(18, profile.age + delta);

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
          : 'radial-gradient(ellipse at 50% 115%, rgba(132, 204, 22, 0.16) 0%, rgba(132, 204, 22, 0.04) 48%, rgba(255, 255, 255, 0) 78%), #FFFFFF',
        borderTop: '1px solid rgba(11, 12, 14, 0.08)',
        borderLeft: '1px solid rgba(11, 12, 14, 0.08)',
        borderRight: '1px solid rgba(11, 12, 14, 0.08)',
        borderBottom: isMono ? '1.5px solid rgba(11, 12, 14, 0.22)' : '1.5px solid rgba(101, 163, 13, 0.52)',
        boxShadow: isMono
          ? '0 10px 26px rgba(11, 12, 14, 0.06)'
          : '0 10px 26px rgba(11, 12, 14, 0.06), 0 4px 16px rgba(132, 204, 22, 0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        userSelect: 'none',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13.5px', fontWeight: 500, color: '#0B0C0E' }}>
            {t('cardio.title')}
          </span>
        </div>
        <span style={{ fontSize: '11px', color: '#667085' }}>
          {isZeroState ? 'En attente de données cardio' : 'Indice basé sur la VRC et le cardio au repos'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span className="aurel-metric-num" style={{ fontSize: '36px', fontWeight: 500, color: '#0B0C0E', lineHeight: 1, letterSpacing: '-1px' }}>
            {isZeroState ? '--' : estimatedAge}
          </span>
          <span style={{ fontSize: '14px', fontWeight: 500, color: '#667085', marginLeft: '3px' }}>
            {t('cardio.years')}
          </span>
        </div>

        <div
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: isMono ? '#F5F5F7' : 'rgba(132, 204, 22, 0.14)',
            border: isMono ? '1px solid rgba(11, 12, 14, 0.10)' : '1px solid rgba(101, 163, 13, 0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Heart size={15} color={isMono ? "#0B0C0E" : "#65A30D"} strokeWidth={1.9} />
        </div>
      </div>
    </div>
  );
};
