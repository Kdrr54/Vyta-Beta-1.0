import React, { useState, useEffect, useMemo } from 'react';
import { useModalAnimation } from '../hooks/useModalAnimation';
import {
  generateStoryDataUrl,
  getAurelLogoDataUrl,
  getRunTrajectorySvgPath,
  StoryData,
  StoryTemplateVariant,
  convertGpsPointsToSvgPath,
  getRunnerPosition,
} from '../lib/story';
import { Copy, ArrowDownCircle, Link2, Share, Check } from 'lucide-react';

interface StoryModalProps {
  data: StoryData;
  onClose: () => void;
}

const SLIDE_VARIANTS: StoryTemplateVariant[] = [
  'transparent',
  'satellite',
  'dark_gold',
  'telemetry',
];

export const StoryModal: React.FC<StoryModalProps> = ({ data, onClose }) => {
  const { isClosing, handleClose } = useModalAnimation(onClose);
  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [dataUrl, setDataUrl] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [logoWhite, setLogoWhite] = useState<string | null>(null);
  const [logoBlack, setLogoBlack] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getAurelLogoDataUrl('white').then((u) => { if (alive && u) setLogoWhite(u); });
    getAurelLogoDataUrl('black').then((u) => { if (alive && u) setLogoBlack(u); });
    return () => { alive = false; };
  }, []);

  const distStat = data.stats[0] || { label: 'Distance', value: '4.15', unit: 'km' };
  const paceStat = data.stats[1] || { label: 'Pace', value: '5:09', unit: '/km' };
  const timeStat = data.stats[2] || { label: 'Time', value: '30m 0s', unit: '' };
  const hrStat = data.stats[3] || { label: 'FC Moyenne', value: '156', unit: 'bpm' };

  const routeSvgPath = useMemo(
    () => getRunTrajectorySvgPath(120, 80, 6, data.routeProgress ?? 1),
    [data.routeProgress]
  );

  const currentProg =
    typeof data.routeProgress === 'number' && data.routeProgress > 0.02
      ? Math.min(1, data.routeProgress)
      : 1;
  const runnerPos = getRunnerPosition(currentProg);

  const isIndoorRun = !!data.isIndoor;
  const hasRealRoute = !isIndoorRun && !!(data.realGpsPoints && data.realGpsPoints.length >= 2);
  const trajectoryInfo = useMemo(() => {
    if (!isIndoorRun && data.realGpsPoints && data.realGpsPoints.length >= 2) {
      return convertGpsPointsToSvgPath(data.realGpsPoints, 360, 230, 36);
    }
    return null;
  }, [data.realGpsPoints, isIndoorRun]);

  const renderTreadmillBadge = (fgColor: string, subColor: string, width = 128, height = 74) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
      <svg width={width} height={height} viewBox="-100 -50 200 110" fill="none">
        <path d="M -66 20 L 44 14" stroke={fgColor} strokeWidth="7" strokeLinecap="round" />
        <path d="M -64 11 L 44 5" stroke={fgColor} strokeWidth="5" strokeLinecap="round" />
        <circle cx="-65" cy="15.5" r="5" fill={fgColor} />
        <circle cx="44" cy="9.5" r="5.5" fill={fgColor} />
        <path d="M 42 10 L 58 -32 L 38 -36" stroke={fgColor} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 51 -14 L 28 -14" stroke={fgColor} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M -78 34 L -22 34 M -58 46 L -8 46" stroke={subColor} strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span
        style={{
          fontSize: '8.5px',
          fontWeight: 800,
          letterSpacing: '0.16em',
          color: subColor,
          textTransform: 'uppercase',
        }}
      >
        TAPIS DE COURSE
      </span>
    </div>
  );

  useEffect(() => {
    const variant = SLIDE_VARIANTS[activeSlide] || 'transparent';
    generateStoryDataUrl(data, variant).then((url) => setDataUrl(url));
  }, [data, activeSlide]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2200);
  };

  const dataUrlToBlob = (url: string): Blob => {
    const parts = url.split(',');
    const mimeMatch = parts[0]?.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    const u8 = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
    return new Blob([u8], { type: mime });
  };

  const handleSaveImage = async () => {
    if (!dataUrl) return;
    const variant = SLIDE_VARIANTS[activeSlide] || 'transparent';
    const filename = `aurel-${data.mode}-${variant}-${Date.now()}.png`;
    try {
      const blob = dataUrlToBlob(dataUrl);
      const file = new File([blob], filename, { type: 'image/png' });
      // Sur iOS WKWebView, <a download> est ignoré : navigator.share({ files }) ouvre la feuille native iOS ("Enregistrer l'image" dans Photos).
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          files: [file],
          title: data.title || 'Aurel Activity',
        });
        triggerToast('Image prête dans Photos');
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    triggerToast('Image enregistrée (PNG)');
  };

  const handleCopyToClipboard = async () => {
    if (!dataUrl) return;
    try {
      const blob = dataUrlToBlob(dataUrl);
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': blob,
          }),
        ]);
        triggerToast('Sticker copié dans le presse-papiers !');
      } else {
        await handleSaveImage();
      }
    } catch {
      await handleSaveImage();
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      triggerToast('Lien copié !');
    } catch {
      triggerToast('Lien copié !');
    }
  };

  const handleMoreShare = async () => {
    if (!dataUrl) return;
    try {
      if (navigator.share) {
        const blob = dataUrlToBlob(dataUrl);
        const file = new File([blob], 'aurel-activity.png', { type: 'image/png' });
        await navigator.share({
          title: 'Aurel Activity',
          text: `${data.title} — ${distStat.value} ${distStat.unit || ''}`,
          files: [file],
        });
      } else {
        await handleSaveImage();
      }
    } catch {
      // Ignored
    }
  };

  const handleInstagramStory = async () => {
    await handleCopyToClipboard();
    triggerToast('Sticker prêt pour Instagram Story !');
  };

  const renderCardContent = (variant: StoryTemplateVariant) => {
    const currentProg =
      typeof data.routeProgress === 'number' && data.routeProgress > 0.02
        ? Math.min(1, data.routeProgress)
        : 1;
    const runnerPos = getRunnerPosition(currentProg);

    if (variant === 'transparent') {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            position: 'relative',
            backgroundColor: '#1E1E21',
            backgroundImage: `
              linear-gradient(45deg, #2A2A2E 25%, transparent 25%),
              linear-gradient(-45deg, #2A2A2E 25%, transparent 25%),
              linear-gradient(45deg, transparent 75%, #2A2A2E 75%),
              linear-gradient(-45deg, transparent 75%, #2A2A2E 75%)
            `,
            backgroundSize: '24px 24px',
            backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 14px 22px 14px',
            boxSizing: 'border-box',
            userSelect: 'none',
          }}
        >
          {/* Top-left TRANSPARENT outlined badge */}
          <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-start' }}>
            <span
              style={{
                border: '1px solid rgba(255, 255, 255, 0.65)',
                color: '#FFFFFF',
                fontSize: '8.5px',
                fontWeight: 600,
                letterSpacing: '0.06em',
                padding: '2px 6px',
                textTransform: 'uppercase',
                background: 'rgba(0, 0, 0, 0.25)',
              }}
            >
              TRANSPARENT
            </span>
          </div>

          {/* 3 Stacked Stats (Distance, Pace, Time) */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              marginTop: '4px',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: 'rgba(255, 255, 255, 0.78)',
                  marginBottom: '1px',
                }}
              >
                {distStat.label}
              </span>
              <span
                style={{
                  display: 'block',
                  fontSize: '23px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                {distStat.value} {distStat.unit}
              </span>
            </div>

            <div style={{ textAlign: 'center' }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: 'rgba(255, 255, 255, 0.78)',
                  marginBottom: '1px',
                }}
              >
                {paceStat.label}
              </span>
              <span
                style={{
                  display: 'block',
                  fontSize: '23px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                {paceStat.value} {paceStat.unit}
              </span>
            </div>

            <div style={{ textAlign: 'center' }}>
              <span
                style={{
                  display: 'block',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: 'rgba(255, 255, 255, 0.78)',
                  marginBottom: '1px',
                }}
              >
                {timeStat.label}
              </span>
              <span
                style={{
                  display: 'block',
                  fontSize: '23px',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}
              >
                {timeStat.value}
              </span>
            </div>
          </div>

          {/* Trajectoire réelle OU Tapis de course (Course uniquement) */}
          {data.mode === 'run' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '4px 0' }}>
              {isIndoorRun ? (
                renderTreadmillBadge('#FFFFFF', 'rgba(255, 255, 255, 0.72)', 124, 68)
              ) : hasRealRoute && trajectoryInfo ? (
                <svg width="130" height="85" viewBox="0 0 360 230" fill="none">
                  <path
                    d={trajectoryInfo.pathD}
                    stroke="#FFFFFF"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: 'drop-shadow(0 2px 8px rgba(255,255,255,0.6))' }}
                  />
                  <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="7" fill="#FFFFFF" stroke="#000000" strokeWidth="2.5" />
                  <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="3" fill="#000000" />
                  <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="7" fill="#007AFF" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="3" fill="#FFFFFF" />
                </svg>
              ) : (
                <svg width="130" height="85" viewBox="0 0 360 230" fill="none">
                  <circle cx="180" cy="115" r="22" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
                  <circle cx="180" cy="115" r="8" fill="#FFFFFF" />
                </svg>
              )}
            </div>
          )}

          {/* Bottom Real Aurel Logo */}
          {logoWhite ? (
            <img
              src={logoWhite}
              alt="Aurel Labs"
              style={{ height: '30px', width: 'auto', objectFit: 'contain', display: 'block' }}
            />
          ) : (
            <div
              style={{
                fontSize: '17px',
                fontWeight: 900,
                color: '#FFFFFF',
                letterSpacing: '0.14em',
                fontFamily: 'var(--font-display), -apple-system, BlinkMacSystemFont, sans-serif',
              }}
            >
              AUREL
            </div>
          )}
        </div>
      );
    }

    if (variant === 'satellite') {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            position: 'relative',
            background: 'linear-gradient(165deg, #141417 0%, #1E1E22 45%, #0D0D10 100%)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '16px',
            boxSizing: 'border-box',
            overflow: 'hidden',
            userSelect: 'none',
          }}
        >
          {/* Monochrome Aerial Map Blocks & Streets (GPS uniquement, masqué sur tapis) */}
          {!isIndoorRun && (
            <svg
              viewBox="0 0 200 340"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                opacity: 0.5,
                pointerEvents: 'none',
              }}
              preserveAspectRatio="xMidYMid slice"
            >
              <g stroke="#3A3A3E" strokeWidth="1.5" fill="#18181B">
                <polygon points="10,45 85,38 92,85 15,92" />
                <polygon points="102,35 188,48 180,98 100,86" />
                <polygon points="18,105 90,98 84,165 12,158" />
                <polygon points="102,98 185,110 175,175 96,165" />
                <polygon points="15,178 88,175 82,248 10,240" />
                <polygon points="98,178 182,186 172,255 94,248" />
                <polygon points="14,258 175,266 168,330 12,325" />
              </g>
              <path
                d="M -10 95 Q 95 85 210 105 M 95 20 L 88 340"
                stroke="#525258"
                strokeWidth="3.5"
                fill="none"
              />
            </svg>
          )}

          <div style={{ position: 'relative', zIndex: 2 }} />

          {/* Center Route Trace OR Treadmill Visual (Course uniquement) */}
          {data.mode === 'run' && (
            <div style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'center' }}>
              {isIndoorRun ? (
                renderTreadmillBadge('#FFFFFF', 'rgba(255, 255, 255, 0.72)', 136, 76)
              ) : hasRealRoute && trajectoryInfo ? (
                <svg width="140" height="90" viewBox="0 0 360 230" fill="none">
                  <path
                    d={trajectoryInfo.pathD}
                    stroke="#FFFFFF"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ filter: 'drop-shadow(0 2px 10px rgba(255,255,255,0.6))' }}
                  />
                  <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="7" fill="#FFFFFF" stroke="#000000" strokeWidth="2.5" />
                  <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="3" fill="#000000" />
                  <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="7" fill="#007AFF" stroke="#FFFFFF" strokeWidth="2.5" />
                  <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="3" fill="#FFFFFF" />
                </svg>
              ) : (
                <svg width="140" height="90" viewBox="0 0 360 230" fill="none">
                  <circle cx="180" cy="115" r="24" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />
                  <circle cx="180" cy="115" r="9" fill="#FFFFFF" />
                </svg>
              )}
            </div>
          )}

          {/* Bottom Stats Overlay */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              background: 'rgba(10, 10, 12, 0.82)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '10px',
              padding: '10px 10px 8px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', textAlign: 'left' }}>
              <div>
                <span style={{ fontSize: '8px', color: 'rgba(255,255,255,0.65)', display: 'block' }}>
                  {distStat.label}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#FFFFFF' }}>
                  {distStat.value} {distStat.unit}
                </span>
              </div>
              <div>
                <span style={{ fontSize: '8px', color: 'rgba(255,255,255,0.65)', display: 'block' }}>
                  {paceStat.label}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#FFFFFF' }}>
                  {paceStat.value} {paceStat.unit}
                </span>
              </div>
              <div>
                <span style={{ fontSize: '8px', color: 'rgba(255,255,255,0.65)', display: 'block' }}>
                  {timeStat.label}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 800, color: '#FFFFFF' }}>
                  {timeStat.value}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              {logoWhite ? (
                <img
                  src={logoWhite}
                  alt="Aurel Labs"
                  style={{ height: '24px', width: 'auto', objectFit: 'contain', display: 'block' }}
                />
              ) : (
                <span style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.16em', color: '#FFFFFF' }}>
                  AUREL
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    const isLight = variant === 'telemetry';
    const fg = isLight ? '#000000' : '#FFFFFF';
    const subFg = isLight ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.65)';
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: isLight
            ? '#F5F5F7'
            : 'radial-gradient(circle at 50% 35%, #1C1C20 0%, #050507 75%)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '20px 14px 22px 14px',
          boxSizing: 'border-box',
          userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', marginTop: '10px' }}>
          <div style={{ textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: '10px', color: subFg }}>
              {distStat.label}
            </span>
            <span style={{ fontSize: '22px', fontWeight: 800, color: fg }}>
              {distStat.value} {distStat.unit}
            </span>
          </div>

          <div style={{ textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: '10px', color: subFg }}>
              {paceStat.label}
            </span>
            <span style={{ fontSize: '22px', fontWeight: 800, color: fg }}>
              {paceStat.value} {paceStat.unit}
            </span>
          </div>

          <div style={{ textAlign: 'center' }}>
            <span style={{ display: 'block', fontSize: '10px', color: subFg }}>
              {isLight ? hrStat.label : timeStat.label}
            </span>
            <span style={{ fontSize: '22px', fontWeight: 800, color: fg }}>
              {isLight ? `${hrStat.value} ${hrStat.unit || ''}` : timeStat.value}
            </span>
          </div>
        </div>

        {data.mode === 'run' && (
          isIndoorRun ? (
            renderTreadmillBadge(fg, subFg, 122, 68)
          ) : hasRealRoute && trajectoryInfo ? (
            <svg width="125" height="85" viewBox="0 0 360 230" fill="none">
              <path
                d={trajectoryInfo.pathD}
                stroke={fg}
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="7" fill={fg} stroke={isLight ? '#F5F5F7' : '#050507'} strokeWidth="2.5" />
              <circle cx={trajectoryInfo.startPoint.x} cy={trajectoryInfo.startPoint.y} r="3" fill={isLight ? '#F5F5F7' : '#050507'} />
              <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="7" fill={fg} stroke={isLight ? '#F5F5F7' : '#050507'} strokeWidth="2.5" />
              <circle cx={trajectoryInfo.endPoint.x} cy={trajectoryInfo.endPoint.y} r="3" fill={isLight ? '#F5F5F7' : '#050507'} />
            </svg>
          ) : (
            <svg width="125" height="85" viewBox="0 0 360 230" fill="none">
              <circle cx="180" cy="115" r="22" fill={isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)'} stroke={subFg} strokeWidth="2" />
              <circle cx="180" cy="115" r="8" fill={fg} />
            </svg>
          )
        )}

        {(isLight ? logoBlack : logoWhite) ? (
          <img
            src={(isLight ? logoBlack : logoWhite)!}
            alt="Aurel Labs"
            style={{ height: '30px', width: 'auto', objectFit: 'contain', display: 'block' }}
          />
        ) : (
          <div style={{ fontSize: '17px', fontWeight: 900, color: fg, letterSpacing: '0.14em' }}>
            AUREL
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={`modal-backdrop ${isClosing ? "is-closing" : ""}`}
      onClick={handleClose}
      style={{
        zIndex: 180,
        background: 'rgba(0, 0, 0, 0.72)',
        alignItems: 'flex-end',
      }}
    >
      <div
        className={`modal-sheet ${isClosing ? "is-closing" : ""}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxHeight: '94dvh',
          height: '94dvh',
          background: '#0D0D10',
          borderTop: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: '24px 24px 0 0',
          display: 'flex',
          flexDirection: 'column',
          color: '#FFFFFF',
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          overscrollBehaviorY: 'contain',
          boxShadow: '0 -20px 50px rgba(0, 0, 0, 0.85)',
          position: 'relative',
          paddingBottom: 'calc(max(36px, env(safe-area-inset-bottom)) + 30px)',
        }}
      >
        {/* 1. Top Navigation Header: Close | Share Activity */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '70px 1fr 70px',
            alignItems: 'center',
            padding: '15px 16px 13px 16px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              margin: 0,
              textAlign: 'left',
              fontSize: '14.5px',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Fermer
          </button>

          <span
            style={{
              textAlign: 'center',
              fontSize: '15.5px',
              fontWeight: 700,
              color: '#FFFFFF',
              letterSpacing: '-0.01em',
            }}
          >
            Partager l'activité
          </span>

          <div />
        </div>

        {/* Toast feedback banner */}
        {toastMsg && (
          <div
            style={{
              position: 'absolute',
              top: '56px',
              left: '50%',
              transform: 'translateX(-50%)',
              background: '#FFFFFF',
              color: '#000000',
              padding: '6px 14px',
              borderRadius: '999px',
              fontSize: '11.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              zIndex: 40,
              boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
              whiteSpace: 'nowrap',
            }}
          >
            <Check size={13} color="#000000" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* 2. Horizontal Card Carousel with right-card peek + 4 dots */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            width: '100%',
            overflow: 'hidden',
            paddingTop: '8px',
          }}
          onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchStartX === null) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            if (dx < -35 && activeSlide < SLIDE_VARIANTS.length - 1) {
              setActiveSlide(activeSlide + 1);
            } else if (dx > 35 && activeSlide > 0) {
              setActiveSlide(activeSlide - 1);
            }
            setTouchStartX(null);
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '352px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {SLIDE_VARIANTS.map((variant, idx) => {
              const offset = idx - activeSlide;
              const isCurrent = offset === 0;
              return (
                <div
                  key={variant}
                  onClick={() => setActiveSlide(idx)}
                  style={{
                    position: 'absolute',
                    width: '204px',
                    height: isCurrent ? '348px' : '296px',
                    transform: `translateX(${offset * 224}px)`,
                    transition: 'all 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                    boxShadow: isCurrent
                      ? '0 16px 36px rgba(0, 0, 0, 0.65)'
                      : '0 8px 20px rgba(0, 0, 0, 0.4)',
                    cursor: isCurrent ? 'default' : 'pointer',
                    overflow: 'hidden',
                    zIndex: isCurrent ? 10 : 5,
                    opacity: Math.abs(offset) > 1 ? 0 : 1,
                    pointerEvents: Math.abs(offset) > 1 ? 'none' : 'auto',
                  }}
                >
                  {renderCardContent(variant)}
                </div>
              );
            })}
          </div>

          {/* 4 Pagination Dots */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginTop: '16px',
            }}
          >
            {SLIDE_VARIANTS.map((v, idx) => (
              <button
                key={v}
                type="button"
                aria-label={`Modèle ${idx + 1}`}
                onClick={() => setActiveSlide(idx)}
                style={{
                  width: '6.5px',
                  height: '6.5px',
                  borderRadius: '50%',
                  border: 'none',
                  padding: 0,
                  background: idx === activeSlide ? '#FFFFFF' : 'rgba(255, 255, 255, 0.25)',
                  cursor: 'pointer',
                  transition: 'background 200ms ease',
                }}
              />
            ))}
          </div>
        </div>

        {/* 3. "Partager sur" Section at Bottom */}
        <div
          style={{
            width: '100%',
            padding: '16px 20px 12px 20px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontSize: '15px',
              fontWeight: 700,
              color: '#FFFFFF',
              letterSpacing: '-0.01em',
            }}
          >
            Partager sur
          </span>

          {/* Row 1: Instagram Story */}
          <div style={{ display: 'flex', alignItems: 'flex-start' }}>
            <button
              type="button"
              onClick={handleInstagramStory}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                width: '68px',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 14px rgba(255, 255, 255, 0.15)',
                }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </div>
              <span
                style={{
                  fontSize: '11px',
                  lineHeight: 1.15,
                  color: 'var(--text-secondary)',
                  fontWeight: 500,
                  textAlign: 'center',
                }}
              >
                Instagram
                <br />
                Story
              </span>
            </button>
          </div>

          {/* Row 2: Copier | Enregistrer | Copier le lien | Plus */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '8px',
              justifyItems: 'center',
              marginTop: '2px',
            }}
          >
            {/* Copier */}
            <button
              type="button"
              onClick={handleCopyToClipboard}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                }}
              >
                <Copy size={20} strokeWidth={1.9} />
              </div>
              <span
                style={{
                  fontSize: '11px',
                  lineHeight: 1.15,
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                }}
              >
                Copier
              </span>
            </button>

            {/* Enregistrer */}
            <button
              type="button"
              onClick={handleSaveImage}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                }}
              >
                <ArrowDownCircle size={21} strokeWidth={1.9} />
              </div>
              <span
                style={{
                  fontSize: '11px',
                  lineHeight: 1.15,
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                }}
              >
                Enregistrer
              </span>
            </button>

            {/* Copier le lien */}
            <button
              type="button"
              onClick={handleCopyLink}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                }}
              >
                <Link2 size={20} strokeWidth={1.9} />
              </div>
              <span
                style={{
                  fontSize: '11px',
                  lineHeight: 1.15,
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                }}
              >
                Copier le lien
              </span>
            </button>

            {/* Plus */}
            <button
              type="button"
              onClick={handleMoreShare}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                }}
              >
                <Share size={20} strokeWidth={1.9} />
              </div>
              <span
                style={{
                  fontSize: '11px',
                  lineHeight: 1.15,
                  color: 'var(--text-secondary)',
                  textAlign: 'center',
                }}
              >
                Plus
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
