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
      className="aurel-bento-mono"
      style={{
        position: 'relative',
        width: '100%',
        padding: '16px 18px',
        borderRadius: '20px',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        userSelect: 'none',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13.5px', fontWeight: 400, color: 'rgba(250, 247, 242, 0.9)' }}>
            {t('cardio.title')}
          </span>
        </div>
        <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.6)' }}>
          {isZeroState ? 'En attente de données cardio' : 'Indice basé sur la VRC et le cardio au repos'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', zIndex: 2 }}>
        <div style={{ display: 'flex', alignItems: 'baseline' }}>
          <span style={{ fontSize: '38px', fontWeight: 300, color: '#FAF7F2', lineHeight: 1, letterSpacing: '-1px' }}>
            {isZeroState ? '--' : estimatedAge}
          </span>
          <span style={{ fontSize: '15px', fontWeight: 300, color: 'rgba(250, 247, 242, 0.75)', marginLeft: '2px' }}>
            {t('cardio.years')}
          </span>
        </div>

        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.06)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Heart size={14} color={isMono ? "#FAF7F2" : "#D9F970"} strokeWidth={1.8} />
        </div>
      </div>
    </div>
  );
};
