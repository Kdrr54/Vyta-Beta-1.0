import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { useApp } from '../context/AppContext';
import { BiologicalSex, PrimaryGoal } from '../types';
import { qringBle, DiscoveredBleDevice, formatRingDisplayName } from '../lib/qringBleService';
import {
  getAccountEmail,
  lookupAccountMembership,
  setAccountEmail,
} from '../lib/warrantyService';
import {
  isShopifyNativeAuthSupported,
  loginWithShopifyOtp,
} from '../lib/shopifyAuthService';
import { requestBrowserNotificationPermission } from '../lib/apnsService';
import { setHealthKitAuthorization, syncWithHealthKit } from '../lib/appleHealthKit';
import { computeRecommendedDailyTargets, saveDailyTargets } from '../lib/calAiService';
import {
  ArrowRight,
  ChevronLeft,
  Bluetooth,
  Mail,
  RefreshCw,
  CheckCircle2,
  Radio,
  Heart,
  Bell,
  Check,
  Moon,
  Activity,
  Flame,
  Wind,
  User,
} from 'lucide-react';

interface OnboardingFlowProps {
  onComplete: () => void;
}

type OnboardingStep =
  | 'welcome'
  | 'account'
  | 'code'
  | 'pairing'
  | 'sex'
  | 'age'
  | 'height'
  | 'weight'
  | 'goal'
  | 'health'
  | 'calibrating';

const PROGRESS_STEPS: OnboardingStep[] = [
  'account',
  'code',
  'pairing',
  'sex',
  'age',
  'height',
  'weight',
  'goal',
  'health',
];

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -24 : 24,
  }),
};

const SLIDE_TRANSITION = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.85,
};

const GOALS: Array<{
  id: PrimaryGoal;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'sleep',
    title: 'Sommeil',
    subtitle: 'Améliorer la qualité et les phases de sommeil',
    icon: <Moon size={18} strokeWidth={1.8} />,
  },
  {
    id: 'recovery',
    title: 'Récupération',
    subtitle: 'Suivre la VRC, l’immunité et l’énergie',
    icon: <Activity size={18} strokeWidth={1.8} />,
  },
  {
    id: 'sport',
    title: 'Sport',
    subtitle: 'Suivre les courses GPS et séances de musculation',
    icon: <Flame size={18} strokeWidth={1.8} />,
  },
  {
    id: 'stress',
    title: 'Stress',
    subtitle: 'Mesurer la charge nerveuse au fil de la journée',
    icon: <Wind size={18} strokeWidth={1.8} />,
  },
];

const SYNCED_METRICS = [
  'Fréquence cardiaque',
  'VRC (HRV)',
  'Sommeil',
  'SpO2 nocturne',
  'Température cutanée',
  'Pas & Calories',
];

function triggerHaptic(ms = 10) {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(ms);
    } catch (_) {}
  }
}

/**
 * Rolling slot-machine digit readout (Cal AI / Apple Fitness style)
 */
const RollingValue: React.FC<{
  text: string;
  unit?: string;
  direction?: number;
  fontSize?: number;
}> = ({ text, unit, direction = 1, fontSize = 46 }) => {
  const chars = text.split('');
  return (
    <div
      className="aurel-metric-num"
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        justifyContent: 'center',
        fontSize: `${fontSize}px`,
        fontWeight: 700,
        color: '#FFFFFF',
        lineHeight: 1.05,
        letterSpacing: '-0.03em',
      }}
    >
      {chars.map((ch, idx) => (
        <span
          key={`slot-${idx}`}
          style={{
            position: 'relative',
            display: 'inline-block',
            overflow: 'hidden',
            height: `${Math.round(fontSize * 1.15)}px`,
            minWidth: ch === '.' || ch === ',' || ch === "'" || ch === ' ' ? '0.32em' : '0.62em',
            textAlign: 'center',
          }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${idx}-${ch}`}
              initial={{ y: direction >= 0 ? 18 : -18, opacity: 0, filter: 'blur(2px)' }}
              animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
              exit={{ y: direction >= 0 ? -18 : 18, opacity: 0, filter: 'blur(2px)' }}
              transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.55 }}
              style={{ display: 'inline-block' }}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
      {unit && (
        <span
          style={{
            fontSize: `${Math.round(fontSize * 0.48)}px`,
            fontWeight: 600,
            color: 'rgba(250, 247, 242, 0.72)',
            marginLeft: '6px',
          }}
        >
          {unit}
        </span>
      )}
    </div>
  );
};

/**
 * 120fps native momentum Horizontal Tick Ruler (Weight & Height)
 */
const HorizontalRuler: React.FC<{
  min: number;
  max: number;
  step: number;
  majorEvery: number;
  value: number;
  onChange: (next: number, dir: number) => void;
}> = ({ min, max, step, majorEvery, value, onChange }) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const lastStepIdxRef = useRef<number>(-1);
  const isProgrammaticRef = useRef<boolean>(false);
  const TICK_PX = 10;
  const totalSteps = Math.round((max - min) / step);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const idx = Math.round((value - min) / step);
    const targetLeft = idx * TICK_PX;
    if (Math.abs(el.scrollLeft - targetLeft) > 2) {
      isProgrammaticRef.current = true;
      el.scrollLeft = targetLeft;
      lastStepIdxRef.current = idx;
      requestAnimationFrame(() => {
        isProgrammaticRef.current = false;
      });
    }
  }, [min, max, step]);

  const handleScroll = () => {
    if (isProgrammaticRef.current) return;
    const el = scrollerRef.current;
    if (!el) return;
    const rawIdx = Math.round(el.scrollLeft / TICK_PX);
    const clampedIdx = Math.max(0, Math.min(totalSteps, rawIdx));
    if (clampedIdx !== lastStepIdxRef.current) {
      const dir = clampedIdx >= lastStepIdxRef.current ? 1 : -1;
      lastStepIdxRef.current = clampedIdx;
      const nextVal = Number((min + clampedIdx * step).toFixed(step < 1 ? 1 : 0));
      triggerHaptic(6);
      onChange(nextVal, dir);
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '104px', userSelect: 'none' }}>
      {/* Soft edge fade masks */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 3,
          background:
            'linear-gradient(90deg, #000000 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 82%, #000000 100%)',
        }}
      />

      {/* Fixed Center Needle */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '6px',
          bottom: '16px',
          width: '2.5px',
          transform: 'translateX(-50%)',
          borderRadius: '99px',
          background: '#FAF7F2',
          boxShadow: '0 0 12px rgba(250, 247, 242, 0.45)',
          zIndex: 4,
          pointerEvents: 'none',
        }}
      />

      {/* Native iOS Momentum Scroll Track */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        style={{
          width: '100%',
          height: '100%',
          overflowX: 'auto',
          overflowY: 'hidden',
          WebkitOverflowScrolling: 'touch',
          display: 'flex',
          alignItems: 'flex-end',
          paddingBottom: '18px',
        }}
      >
        <div style={{ flex: '0 0 50%' }} />
        <div style={{ display: 'flex', alignItems: 'flex-end', position: 'relative' }}>
          {Array.from({ length: totalSteps + 1 }).map((_, idx) => {
            const isMajor = idx % majorEvery === 0;
            const isMid = !isMajor && majorEvery >= 10 && idx % (majorEvery / 2) === 0;
            return (
              <div
                key={idx}
                style={{
                  width: `${TICK_PX}px`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  flexShrink: 0,
                }}
              >
                <div
                  style={{
                    width: isMajor ? '1.6px' : '1px',
                    height: isMajor ? '52px' : isMid ? '38px' : '26px',
                    borderRadius: '2px',
                    background: isMajor
                      ? 'rgba(250, 247, 242, 0.58)'
                      : isMid
                        ? 'rgba(250, 247, 242, 0.34)'
                        : 'rgba(250, 247, 242, 0.18)',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div style={{ flex: '0 0 50%' }} />
      </div>
    </div>
  );
};

/**
 * Tactile Vertical Wheel Picker for Age (momentum scroll + snap + fade)
 */
const VerticalAgeWheel: React.FC<{
  min: number;
  max: number;
  value: number;
  onChange: (next: number, dir: number) => void;
}> = ({ min, max, value, onChange }) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const lastValRef = useRef<number>(value);
  const ITEM_H = 54;
  const count = max - min + 1;

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = (value - min) * ITEM_H;
    lastValRef.current = value;
  }, []);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const idx = Math.max(0, Math.min(count - 1, Math.round(el.scrollTop / ITEM_H)));
    const nextVal = min + idx;
    if (nextVal !== lastValRef.current) {
      const dir = nextVal > lastValRef.current ? 1 : -1;
      lastValRef.current = nextVal;
      triggerHaptic(7);
      onChange(nextVal, dir);
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: `${ITEM_H * 5}px`, overflow: 'hidden' }}>
      {/* Center selection band */}
      <div
        style={{
          position: 'absolute',
          left: '16%',
          right: '16%',
          top: '50%',
          height: `${ITEM_H}px`,
          transform: 'translateY(-50%)',
          borderRadius: '16px',
          background: 'rgba(255, 255, 255, 0.07)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />
      {/* Top/Bottom fade mask */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 3,
          background:
            'linear-gradient(180deg, #000000 0%, rgba(0,0,0,0.65) 22%, rgba(0,0,0,0) 42%, rgba(0,0,0,0) 58%, rgba(0,0,0,0.65) 78%, #000000 100%)',
        }}
      />
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        style={{
          width: '100%',
          height: '100%',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          scrollSnapType: 'y mandatory',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ height: `${ITEM_H * 2}px` }} />
        {Array.from({ length: count }).map((_, idx) => {
          const yr = min + idx;
          const dist = Math.abs(yr - value);
          const isSelected = dist === 0;
          return (
            <div
              key={yr}
              onClick={() => {
                if (scrollerRef.current) {
                  scrollerRef.current.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
                }
              }}
              className="aurel-metric-num"
              style={{
                height: `${ITEM_H}px`,
                scrollSnapAlign: 'center',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                fontSize: isSelected ? '32px' : dist === 1 ? '23px' : '18px',
                fontWeight: isSelected ? 700 : 400,
                color: isSelected ? '#FFFFFF' : 'rgba(250, 247, 242, 0.42)',
                transition: 'font-size 140ms ease, color 140ms ease',
                cursor: 'pointer',
              }}
            >
              <span>{yr}</span>
              {isSelected && (
                <span style={{ fontSize: '15px', fontWeight: 500, color: 'rgba(250, 247, 242, 0.6)' }}>
                  ans
                </span>
              )}
            </div>
          );
        })}
        <div style={{ height: `${ITEM_H * 2}px` }} />
      </div>
    </div>
  );
};

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const { profile, updateProfile, updateRing, setIsPaired, isSimulating, toggleSimulation } = useApp();

  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [direction, setDirection] = useState<number>(1);

  // Email & 6-digit in-app code
  const [email, setEmail] = useState<string>(() => getAccountEmail() || '');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState<boolean>(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // BLE Ring Pairing
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredBleDevice[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [connectingDeviceId, setConnectingDeviceId] = useState<string | null>(null);
  const [connectedDeviceName, setConnectedDeviceName] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);
  const [isDemoExploration, setIsDemoExploration] = useState<boolean>(false);

  // Interactive Quiz Answers
  const [sex, setSex] = useState<BiologicalSex>(profile.sex || 'homme');
  const [age, setAge] = useState<number>(profile.age || 25);
  const [heightCm, setHeightCm] = useState<number>(profile.heightCm || 176);
  const [heightUnit, setHeightUnit] = useState<'cm' | 'ft'>('cm');
  const [heightRollDir, setHeightRollDir] = useState<number>(1);

  const [weightKg, setWeightKg] = useState<number>(profile.weightKg || 72.5);
  const [weightUnit, setWeightUnit] = useState<'kg' | 'lbs'>('kg');
  const [weightRollDir, setWeightRollDir] = useState<number>(1);

  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>(profile.primaryGoal || 'recovery');

  // Health Sync & Calibration
  const [healthEnabled, setHealthEnabled] = useState<boolean>(true);
  const [notifEnabled, setNotifEnabled] = useState<boolean>(true);
  const [calibPct, setCalibPct] = useState<number>(0);

  const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

  const navigateTo = (nextStep: OnboardingStep, dir = 1) => {
    triggerHaptic(12);
    setDirection(dir);
    setStep(nextStep);
  };

  const stepIndex = PROGRESS_STEPS.indexOf(step);
  const progressPct = stepIndex >= 0 ? ((stepIndex + 1) / PROGRESS_STEPS.length) * 100 : 0;

  // Cooldown timer for OTP resend
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // Auto-scan Bluetooth on 'pairing'
  useEffect(() => {
    if (step !== 'pairing') return;
    let isMounted = true;
    setBleError(null);
    setIsScanning(true);
    setDiscoveredDevices([]);

    const unsub = qringBle.onDeviceDiscovered((dev) => {
      if (!isMounted) return;
      setDiscoveredDevices((prev) => {
        const exists = prev.find((d) => d.deviceId === dev.deviceId);
        if (exists) {
          return prev.map((d) => (d.deviceId === dev.deviceId ? dev : d));
        }
        return [...prev, dev].sort((a, b) => (b.rssi ?? -99) - (a.rssi ?? -99));
      });
    });

    qringBle.startDiscoveryScan().then((res) => {
      if (!isMounted) return;
      if (!res.success && res.error) {
        setBleError(res.error);
        setIsScanning(false);
      }
    });

    return () => {
      isMounted = false;
      unsub();
      qringBle.stopScan().catch(() => {});
    };
  }, [step]);

  // Calibration animation on final step
  useEffect(() => {
    if (step !== 'calibrating') return;
    setCalibPct(0);
    let pct = 0;
    const iv = setInterval(() => {
      pct += 4;
      if (pct >= 100) {
        setCalibPct(100);
        clearInterval(iv);
        triggerHaptic(25);
        setTimeout(() => {
          onComplete();
        }, 480);
      } else {
        setCalibPct(pct);
      }
    }, 55);
    return () => clearInterval(iv);
  }, [step, onComplete]);

  // Step 1: Email submit (100% Shopify Customer Account API natif via CapacitorHttp sur iOS)
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      setAuthError('Veuillez saisir une adresse e-mail valide.');
      return;
    }

    triggerHaptic();
    setIsCheckingEmail(true);
    try {
      setAccountEmail(cleaned);
      if (!profile.firstName) {
        const rawFirst = cleaned.split('@')[0].split(/[._-]/)[0] || 'Membre';
        updateProfile({
          firstName: rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1),
        });
      }

      // 100% Shopify + App natif iOS (HTTP natif Swift, zéro CORS, zéro serveur tiers)
      if (isShopifyNativeAuthSupported()) {
        const res = await loginWithShopifyOtp(cleaned);
        if (res.cancelled) {
          setIsCheckingEmail(false);
          return;
        }
        if (!res.ok) {
          setAuthError(res.error || 'Connexion Shopify impossible. Réessayez.');
          setIsCheckingEmail(false);
          return;
        }
        if (res.firstName) {
          updateProfile({ firstName: res.firstName });
        }
        if (res.membership) {
          updateRing({
            aurelCareActive: Boolean(res.membership.aurelCareActive),
            aurelCareExpires: res.membership.aurelCareExpiresAt || '',
            ...(res.membership.ringSize ? { ringSize: res.membership.ringSize } : {}),
          });
        }
        navigateTo('pairing', 1);
        return;
      }

      // Fallback Web / Preview
      const authApiBase =
        (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_AUREL_AUTH_API) ||
        (typeof window !== 'undefined' ? localStorage.getItem('aurel_auth_api_url') : null);

      if (authApiBase && /^https?:\/\//i.test(authApiBase)) {
        const res = await fetch(`${authApiBase.replace(/\/$/, '')}/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleaned }),
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          setAuthError(payload?.error || 'Aucun compte trouvé pour cet e-mail.');
          setIsCheckingEmail(false);
          return;
        }
      }

      setOtpDigits(['', '', '', '', '', '']);
      setOtpError(null);
      setResendCooldown(45);
      navigateTo('code', 1);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 320);
    } catch (_) {
      setAuthError('Connexion au serveur impossible. Réessayez.');
    } finally {
      setIsCheckingEmail(false);
    }
  };

  // Step 2: Verify 6-digit code in-app
  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otpDigits.join('')).replace(/\D/g, '');
    if (code.length !== 6) {
      setOtpError('Saisissez les 6 chiffres du code reçu par e-mail.');
      return;
    }

    triggerHaptic();
    setOtpError(null);
    setIsVerifyingOtp(true);
    const cleaned = email.trim().toLowerCase();

    try {
      const authApiBase =
        (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_AUREL_AUTH_API) ||
        (typeof window !== 'undefined' ? localStorage.getItem('aurel_auth_api_url') : null);

      if (authApiBase && /^https?:\/\//i.test(authApiBase)) {
        const res = await fetch(`${authApiBase.replace(/\/$/, '')}/auth/otp/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleaned, code }),
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          setOtpError(payload?.error || 'Code incorrect ou expiré.');
          setIsVerifyingOtp(false);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (data?.user?.firstName) {
          updateProfile({ firstName: data.user.firstName });
        }
        if (data?.membership) {
          try {
            localStorage.setItem('aurel_membership_status', JSON.stringify(data.membership));
          } catch (_) {}
          updateRing({
            aurelCareActive: Boolean(data.membership.aurelCareActive),
            aurelCareExpires: data.membership.aurelCareExpiresAt || '',
          });
        }
      } else {
        const status = await lookupAccountMembership(cleaned);
        updateRing({
          aurelCareActive: status.aurelCareActive,
          aurelCareExpires: status.aurelCareExpiresAt || '',
        });
      }

      navigateTo('pairing', 1);
    } catch (_) {
      setOtpError('Vérification impossible pour le moment.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleOtpInputChange = (index: number, rawVal: string) => {
    setOtpError(null);
    const digitsOnly = rawVal.replace(/\D/g, '');
    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) next[i] = digitsOnly[i] || '';
      setOtpDigits(next);
      otpInputRefs.current[Math.min(5, digitsOnly.length)]?.focus();
      if (digitsOnly.length >= 6) void handleVerifyOtp(digitsOnly.slice(0, 6));
      return;
    }
    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    if (digitsOnly && index < 5) otpInputRefs.current[index + 1]?.focus();
    const joined = next.join('');
    if (joined.length === 6) void handleVerifyOtp(joined);
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  // Step 3: BLE pairing
  const handleRefreshScan = async () => {
    triggerHaptic();
    setBleError(null);
    setIsScanning(true);
    setDiscoveredDevices([]);
    const res = await qringBle.startDiscoveryScan();
    if (!res.success && res.error) {
      setBleError(res.error);
      setIsScanning(false);
    }
  };

  const handleSelectDevice = async (dev: DiscoveredBleDevice) => {
    if (connectingDeviceId || connectedDeviceName) return;
    triggerHaptic();
    setBleError(null);
    setConnectingDeviceId(dev.deviceId);
    try {
      await qringBle.stopScan();
      const res = await qringBle.connectDirectly(dev.deviceId, dev.name);
      if (res.success) {
        setConnectedDeviceName(formatRingDisplayName(res.deviceName || dev.name, true));
        setConnectingDeviceId(null);
        setIsDemoExploration(false);
        triggerHaptic(30);
        updateRing({
          isConnected: true,
          ...(res.battery && res.battery > 0 ? { batteryRing: res.battery } : {}),
        });
        setTimeout(() => navigateTo('sex', 1), 650);
      } else {
        setConnectingDeviceId(null);
        setBleError(res.error || 'Connexion impossible à cette bague.');
      }
    } catch (_) {
      setConnectingDeviceId(null);
      setBleError('Erreur lors de la connexion Bluetooth.');
    }
  };

  const handleWebFallbackConnect = async () => {
    triggerHaptic();
    setBleError(null);
    setIsScanning(true);
    try {
      const res = await qringBle.requestAndConnect();
      if (res.success) {
        setConnectedDeviceName(formatRingDisplayName(res.deviceName, true));
        setIsDemoExploration(false);
        updateRing({
          isConnected: true,
          ...(res.battery && res.battery > 0 ? { batteryRing: res.battery } : {}),
        });
        setTimeout(() => navigateTo('sex', 1), 650);
      } else {
        setIsScanning(false);
        if (res.error) setBleError(res.error);
      }
    } catch (_) {
      setIsScanning(false);
      setBleError('Bluetooth non disponible sur ce navigateur.');
    }
  };

  const handleExploreWithoutRing = () => {
    triggerHaptic();
    qringBle.stopScan().catch(() => {});
    setIsDemoExploration(true);
    if (!isSimulating) toggleSimulation();
    navigateTo('sex', 1);
  };

  // Final Health Sync -> Save profile -> Calibrating animation -> Dashboard
  const handleStartCalibration = async (skipSync = false) => {
    triggerHaptic(20);
    const roundedWeight = Math.round(weightKg);
    updateProfile({
      sex,
      age,
      heightCm,
      weightKg: roundedWeight,
      primaryGoal,
    });
    try {
      const targets = computeRecommendedDailyTargets({
        sex,
        age,
        heightCm,
        weightKg: roundedWeight,
      });
      saveDailyTargets(targets);
    } catch (_) {}

    if (!skipSync && healthEnabled) {
      setHealthKitAuthorization(true);
      syncWithHealthKit();
    }
    if (!skipSync && notifEnabled) {
      await requestBrowserNotificationPermission().catch(() => {});
    }
    if (connectedDeviceName || isDemoExploration) {
      setIsPaired(true);
    }
    navigateTo('calibrating', 1);
  };

  const handleBack = () => {
    const order: OnboardingStep[] = [
      'welcome',
      'account',
      'code',
      'pairing',
      'sex',
      'age',
      'height',
      'weight',
      'goal',
      'health',
    ];
    const i = order.indexOf(step);
    if (i > 0) navigateTo(order[i - 1], -1);
  };

  // Display helpers for Height & Weight units
  const formattedHeight =
    heightUnit === 'cm'
      ? `${heightCm}`
      : (() => {
          const totalIn = Math.round(heightCm / 2.54);
          const ft = Math.floor(totalIn / 12);
          const inch = totalIn % 12;
          return `${ft}'${inch}`;
        })();

  const formattedWeight =
    weightUnit === 'kg'
      ? weightKg.toFixed(1)
      : (weightKg * 2.20462).toFixed(1);

  const primaryBtnStyle: React.CSSProperties = {
    width: '100%',
    height: '56px',
    borderRadius: '999px',
    background: '#FAF7F2',
    color: '#000000',
    border: 'none',
    fontSize: '16px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    cursor: 'pointer',
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 900,
        background: '#000000',
        color: '#FAF7F2',
        display: 'flex',
        flexDirection: 'column',
        paddingTop: 'max(env(safe-area-inset-top, 16px), 16px)',
        paddingBottom: 'max(env(safe-area-inset-bottom, 22px), 22px)',
        overflow: 'hidden',
      }}
    >
      {/* Top Progress Bar */}
      {step !== 'welcome' && step !== 'calibrating' && (
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '8px 22px 12px 22px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <button
            type="button"
            onClick={handleBack}
            aria-label="Retour"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#FAF7F2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <ChevronLeft size={19} />
          </button>

          <div
            style={{
              flex: 1,
              height: '3.5px',
              borderRadius: '99px',
              background: 'rgba(255, 255, 255, 0.12)',
              overflow: 'hidden',
            }}
          >
            <motion.div
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 30 }}
              style={{
                height: '100%',
                borderRadius: '99px',
                background: '#FAF7F2',
              }}
            />
          </div>
        </div>
      )}

      {/* Animated Step Body */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          padding: '0 22px',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <AnimatePresence mode="wait" custom={direction}>
          {/* ===============================================================
              0. WELCOME
              =============================================================== */}
          {step === 'welcome' && (
            <motion.div
              key="welcome"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '115px',
                paddingBottom: '12px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <motion.div
                  initial={{ scale: 0.88, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                  style={{
                    width: '84px',
                    height: '84px',
                    borderRadius: '24px',
                    background: '#0F0F12',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '28px',
                  }}
                >
                  <img
                    src="/apple-touch-icon.png"
                    alt="Aurel"
                    style={{ width: '54px', height: '54px', objectFit: 'contain', borderRadius: '14px' }}
                  />
                </motion.div>

                <h1
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '34px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    lineHeight: 1.1,
                    color: '#FFFFFF',
                    margin: '0 0 12px 0',
                  }}
                >
                  Bienvenue chez Aurel
                </h1>

                <p
                  style={{
                    fontSize: '15px',
                    lineHeight: 1.5,
                    color: 'rgba(235, 235, 245, 0.56)',
                    maxWidth: '275px',
                    margin: 0,
                  }}
                >
                  Configurons votre bague et vos repères physiologiques en quelques instants.
                </p>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('account', 1)}
                style={primaryBtnStyle}
              >
                <span>Commencer</span>
                <ArrowRight size={17} />
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              1. E-MAIL
              =============================================================== */}
          {step === 'account' && (
            <motion.div
              key="account"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Connexion
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 28px 0' }}>
                  Saisissez votre e-mail d’achat pour recevoir votre code à 6 chiffres.
                </p>

                <form id="aurel-email-form" onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '0 16px',
                      height: '54px',
                      borderRadius: '16px',
                      background: '#101013',
                      border: authError ? '1px solid rgba(255, 69, 58, 0.7)' : '1px solid rgba(255, 255, 255, 0.12)',
                    }}
                  >
                    <Mail size={17} color="rgba(235, 235, 245, 0.45)" />
                    <input
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoFocus
                      placeholder="nom@exemple.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setAuthError(null);
                      }}
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: '#FFFFFF',
                        fontSize: '16px',
                      }}
                    />
                  </div>
                  {authError && <span style={{ fontSize: '13px', color: '#FF453A' }}>{authError}</span>}
                </form>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="submit"
                  form="aurel-email-form"
                  disabled={isCheckingEmail}
                  style={{ ...primaryBtnStyle, opacity: isCheckingEmail ? 0.65 : 1 }}
                >
                  {isCheckingEmail ? (
                    <>
                      <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} />
                      <span>Envoi…</span>
                    </>
                  ) : (
                    <span>Continuer</span>
                  )}
                </motion.button>
                <button
                  type="button"
                  onClick={() => navigateTo('pairing', 1)}
                  style={{
                    width: '100%',
                    height: '40px',
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(235, 235, 245, 0.45)',
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  Plus tard
                </button>
              </div>
            </motion.div>
          )}

          {/* ===============================================================
              2. CODE À 6 CHIFFRES (100% dans l'app)
              =============================================================== */}
          {step === 'code' && (
            <motion.div
              key="code"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Code à 6 chiffres
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 28px 0' }}>
                  Entrez le code envoyé à{' '}
                  <strong style={{ color: '#FFFFFF', fontWeight: 600 }}>{email.trim().toLowerCase()}</strong>.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px', marginBottom: '14px' }}>
                  {otpDigits.map((digit, idx) => (
                    <motion.input
                      key={idx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.035, type: 'spring', stiffness: 420, damping: 28 }}
                      ref={(el) => {
                        otpInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpInputChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="aurel-metric-num"
                      style={{
                        width: '100%',
                        height: '58px',
                        borderRadius: '14px',
                        background: '#101013',
                        border: otpError
                          ? '1px solid rgba(255, 69, 58, 0.7)'
                          : digit
                            ? '1.5px solid rgba(250, 247, 242, 0.55)'
                            : '1px solid rgba(255, 255, 255, 0.12)',
                        color: '#FFFFFF',
                        fontSize: '24px',
                        fontWeight: 600,
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                  ))}
                </div>

                {otpError && <span style={{ fontSize: '13px', color: '#FF453A', display: 'block', marginBottom: '10px' }}>{otpError}</span>}

                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={() => {
                    triggerHaptic();
                    setResendCooldown(45);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: '4px 0',
                    color: resendCooldown > 0 ? 'rgba(235, 235, 245, 0.35)' : 'rgba(235, 235, 245, 0.72)',
                    fontSize: '13.5px',
                    fontWeight: 500,
                    cursor: resendCooldown > 0 ? 'default' : 'pointer',
                  }}
                >
                  {resendCooldown > 0 ? `Renvoyer dans ${resendCooldown} s` : 'Renvoyer le code'}
                </button>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                disabled={isVerifyingOtp || otpDigits.join('').length < 6}
                onClick={() => handleVerifyOtp()}
                style={{
                  ...primaryBtnStyle,
                  opacity: isVerifyingOtp || otpDigits.join('').length < 6 ? 0.4 : 1,
                }}
              >
                <span>{isVerifyingOtp ? 'Vérification…' : 'Continuer'}</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              3. APPAIRAGE BAGUE (Radar pulsant + Mode démo)
              =============================================================== */}
          {step === 'pairing' && (
            <motion.div
              key="pairing"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '18px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 8px 0',
                  }}
                >
                  Connecter ta bague
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 20px 0' }}>
                  Approche ton Aurel Ring One du téléphone pour l’appairer automatiquement.
                </p>

                {/* Animated Concentric Radar */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '18px 0 22px 0', position: 'relative' }}>
                  <div style={{ position: 'relative', width: '144px', height: '144px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {!connectedDeviceName && (
                      <>
                        <motion.div
                          animate={{ scale: [0.85, 1.45], opacity: [0.35, 0] }}
                          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: '50%',
                            border: '1px solid rgba(250, 247, 242, 0.4)',
                          }}
                        />
                        <motion.div
                          animate={{ scale: [0.85, 1.45], opacity: [0.35, 0] }}
                          transition={{ duration: 2.2, delay: 1.1, repeat: Infinity, ease: 'easeOut' }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: '50%',
                            border: '1px solid rgba(250, 247, 242, 0.35)',
                          }}
                        />
                      </>
                    )}
                    <div
                      style={{
                        width: '116px',
                        height: '116px',
                        borderRadius: '50%',
                        background: '#0F0F12',
                        border: connectedDeviceName
                          ? '1.5px solid #30D158'
                          : '1px solid rgba(255, 255, 255, 0.14)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 2,
                      }}
                    >
                      <img
                        src="/assets/ring/ring-front-tight.png"
                        alt="Aurel Ring One"
                        style={{ width: '70px', height: '70px', objectFit: 'contain' }}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: '14px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '13px',
                      color: connectedDeviceName ? '#30D158' : 'rgba(250, 247, 242, 0.6)',
                      fontWeight: 500,
                    }}
                  >
                    {connectedDeviceName ? (
                      <>
                        <CheckCircle2 size={15} color="#30D158" />
                        <span>{connectedDeviceName} connectée</span>
                      </>
                    ) : isScanning ? (
                      <>
                        <Radio size={14} style={{ animation: 'spin 2.2s linear infinite' }} />
                        <span>Recherche Bluetooth…</span>
                      </>
                    ) : (
                      <span>Scan en pause</span>
                    )}
                  </div>
                </div>

                {/* Discovered Rings */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {discoveredDevices.map((dev) => (
                    <motion.button
                      key={dev.deviceId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => handleSelectDevice(dev)}
                      style={{
                        width: '100%',
                        padding: '14px 16px',
                        borderRadius: '18px',
                        background: '#101013',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        color: '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Bluetooth size={17} color="#FAF7F2" />
                        <div style={{ textAlign: 'left' }}>
                          <div style={{ fontSize: '15px', fontWeight: 600 }}>{formatRingDisplayName(dev.name, true)}</div>
                          <div style={{ fontSize: '12px', color: 'rgba(235, 235, 245, 0.5)' }}>
                            {dev.rssi ? `Signal ${dev.rssi} dBm` : 'Prête à connecter'}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          padding: '6px 13px',
                          borderRadius: '99px',
                          background: '#FAF7F2',
                          color: '#000000',
                          fontSize: '12.5px',
                          fontWeight: 700,
                        }}
                      >
                        {connectingDeviceId === dev.deviceId ? 'Connexion…' : 'Connecter'}
                      </span>
                    </motion.button>
                  ))}

                  {discoveredDevices.length === 0 && !connectedDeviceName && (
                    <div
                      style={{
                        padding: '14px 16px',
                        borderRadius: '16px',
                        background: '#0F0F12',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <span style={{ fontSize: '12.5px', color: 'rgba(235, 235, 245, 0.52)' }}>
                        {bleError || 'Place la bague sur son socle ou près du téléphone.'}
                      </span>
                      <button
                        type="button"
                        onClick={Capacitor.isNativePlatform() ? handleRefreshScan : handleWebFallbackConnect}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '99px',
                          background: 'rgba(255, 255, 255, 0.1)',
                          border: 'none',
                          color: '#FAF7F2',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Scanner
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '16px' }}>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleExploreWithoutRing}
                  style={{
                    width: '100%',
                    height: '54px',
                    borderRadius: '999px',
                    background: 'rgba(255, 255, 255, 0.09)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    color: '#FAF7F2',
                    fontSize: '15px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Je n’ai pas encore reçu ma bague
                </motion.button>
              </div>
            </motion.div>
          )}

          {/* ===============================================================
              4. QUESTION : SEXE (2 cartes spring)
              =============================================================== */}
          {step === 'sex' && (
            <motion.div
              key="sex"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Quel est ton sexe ?
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 36px 0' }}>
                  Cela permet de calibrer précisément ta dépense calorique et tes repères cardiaques.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(
                    [
                      { id: 'homme', label: 'Homme' },
                      { id: 'femme', label: 'Femme' },
                    ] as const
                  ).map((opt, idx) => {
                    const active = sex === opt.id;
                    return (
                      <motion.button
                        key={opt.id}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.07, type: 'spring', stiffness: 360, damping: 28 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          setSex(opt.id);
                        }}
                        style={{
                          width: '100%',
                          height: '68px',
                          padding: '0 20px',
                          borderRadius: '20px',
                          background: active ? '#FAF7F2' : '#101013',
                          border: active ? '1.5px solid #FAF7F2' : '1px solid rgba(255, 255, 255, 0.1)',
                          color: active ? '#000000' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                          transition: 'background 0.2s ease, color 0.2s ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <User size={19} strokeWidth={2} />
                          <span style={{ fontSize: '17px', fontWeight: 600 }}>{opt.label}</span>
                        </div>
                        {active && (
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                          >
                            <Check size={19} strokeWidth={2.6} />
                          </motion.div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('age', 1)}
                style={primaryBtnStyle}
              >
                <span>Continuer</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              5. QUESTION : ÂGE (Roue verticale tactile)
              =============================================================== */}
          {step === 'age' && (
            <motion.div
              key="age"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Quel âge as-tu ?
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 24px 0' }}>
                  Utilisé pour calculer tes zones de fréquence cardiaque et ta récupération.
                </p>

                <VerticalAgeWheel
                  min={14}
                  max={85}
                  value={age}
                  onChange={(next) => setAge(next)}
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('height', 1)}
                style={primaryBtnStyle}
              >
                <span>Continuer</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              6. QUESTION : TAILLE (Règle graduée glissante + chiffres qui roulent)
              =============================================================== */}
          {step === 'height' && (
            <motion.div
              key="height"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Quelle est ta taille ?
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 28px 0' }}>
                  Cela calibre la longueur de foulée et la distance mesurée par la bague.
                </p>

                {/* Unit Toggle (ft / cm) */}
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '34px' }}>
                  <div
                    style={{
                      display: 'inline-grid',
                      gridTemplateColumns: '1fr 1fr',
                      padding: '4px',
                      borderRadius: '999px',
                      background: '#141417',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      width: '188px',
                    }}
                  >
                    {(['ft', 'cm'] as const).map((u) => {
                      const active = heightUnit === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            triggerHaptic();
                            setHeightUnit(u);
                          }}
                          style={{
                            height: '34px',
                            borderRadius: '999px',
                            border: 'none',
                            background: active ? '#FAF7F2' : 'transparent',
                            color: active ? '#000000' : 'rgba(250, 247, 242, 0.55)',
                            fontSize: '13.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          {u}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rolling Readout */}
                <div style={{ textAlign: 'center', marginBottom: '18px' }}>
                  <div style={{ fontSize: '13px', color: 'rgba(235, 235, 245, 0.5)', marginBottom: '6px' }}>
                    Taille actuelle
                  </div>
                  <RollingValue
                    text={formattedHeight}
                    unit={heightUnit === 'cm' ? 'cm' : ''}
                    direction={heightRollDir}
                    fontSize={44}
                  />
                </div>

                <HorizontalRuler
                  min={130}
                  max={220}
                  step={1}
                  majorEvery={10}
                  value={heightCm}
                  onChange={(next, dir) => {
                    setHeightRollDir(dir);
                    setHeightCm(next);
                  }}
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('weight', 1)}
                style={primaryBtnStyle}
              >
                <span>Continuer</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              7. QUESTION : POIDS (Règle graduée 0.1kg + chiffres qui roulent — style vidéo!)
              =============================================================== */}
          {step === 'weight' && (
            <motion.div
              key="weight"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Quel est ton poids ?
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 28px 0' }}>
                  Cela sera pris en compte lors du calcul de tes objectifs quotidiens.
                </p>

                {/* Unit Toggle (lbs / kg) */}
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '34px' }}>
                  <div
                    style={{
                      display: 'inline-grid',
                      gridTemplateColumns: '1fr 1fr',
                      padding: '4px',
                      borderRadius: '999px',
                      background: '#141417',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      width: '188px',
                    }}
                  >
                    {(['lbs', 'kg'] as const).map((u) => {
                      const active = weightUnit === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => {
                            triggerHaptic();
                            setWeightUnit(u);
                          }}
                          style={{
                            height: '34px',
                            borderRadius: '999px',
                            border: 'none',
                            background: active ? '#FAF7F2' : 'transparent',
                            color: active ? '#000000' : 'rgba(250, 247, 242, 0.55)',
                            fontSize: '13.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                          }}
                        >
                          {u}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rolling Readout */}
                <div style={{ textAlign: 'center', marginBottom: '18px' }}>
                  <div style={{ fontSize: '13px', color: 'rgba(235, 235, 245, 0.5)', marginBottom: '6px' }}>
                    Poids actuel
                  </div>
                  <RollingValue
                    text={formattedWeight}
                    unit={weightUnit}
                    direction={weightRollDir}
                    fontSize={44}
                  />
                </div>

                <HorizontalRuler
                  min={35}
                  max={160}
                  step={0.1}
                  majorEvery={10}
                  value={weightKg}
                  onChange={(next, dir) => {
                    setWeightRollDir(dir);
                    setWeightKg(next);
                  }}
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('goal', 1)}
                style={primaryBtnStyle}
              >
                <span>Continuer</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              8. QUESTION : OBJECTIF PRINCIPAL (Cartes empilées animées)
              =============================================================== */}
          {step === 'goal' && (
            <motion.div
              key="goal"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Quel est ton objectif principal ?
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 24px 0' }}>
                  Aurel mettra en avant les indicateurs les plus utiles pour toi.
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {GOALS.map((g, idx) => {
                    const active = primaryGoal === g.id;
                    return (
                      <motion.button
                        key={g.id}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.055, type: 'spring', stiffness: 360, damping: 28 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          setPrimaryGoal(g.id);
                        }}
                        style={{
                          width: '100%',
                          padding: '16px 18px',
                          borderRadius: '20px',
                          background: active ? '#FAF7F2' : '#101013',
                          border: active ? '1.5px solid #FAF7F2' : '1px solid rgba(255, 255, 255, 0.1)',
                          color: active ? '#000000' : '#FFFFFF',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          textAlign: 'left',
                          cursor: 'pointer',
                          transition: 'background 0.2s ease, color 0.2s ease',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                          <div
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '50%',
                              background: active ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.08)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {g.icon}
                          </div>
                          <div>
                            <div style={{ fontSize: '16px', fontWeight: 600 }}>{g.title}</div>
                            <div
                              style={{
                                fontSize: '12.5px',
                                color: active ? 'rgba(0, 0, 0, 0.62)' : 'rgba(235, 235, 245, 0.52)',
                                marginTop: '2px',
                              }}
                            >
                              {g.subtitle}
                            </div>
                          </div>
                        </div>
                        {active && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}>
                            <Check size={18} strokeWidth={2.6} />
                          </motion.div>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => navigateTo('health', 1)}
                style={primaryBtnStyle}
              >
                <span>Continuer</span>
              </motion.button>
            </motion.div>
          )}

          {/* ===============================================================
              9. SYNC SANTÉ (Apple Santé / Google Health Connect — sobre)
              =============================================================== */}
          {step === 'health' && (
            <motion.div
              key="health"
              custom={direction}
              variants={SLIDE_VARIANTS}
              initial="enter"
              animate="center"
              exit="exit"
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingTop: '24px',
                paddingBottom: '12px',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '30px',
                    fontWeight: 700,
                    letterSpacing: '-0.03em',
                    color: '#FFFFFF',
                    margin: '0 0 10px 0',
                  }}
                >
                  Synchronisation Santé
                </h2>
                <p style={{ fontSize: '15px', lineHeight: 1.48, color: 'rgba(235, 235, 245, 0.56)', margin: '0 0 24px 0' }}>
                  Envoie automatiquement toutes les données mesurées par ta bague vers{' '}
                  <strong style={{ color: '#FFFFFF', fontWeight: 600 }}>
                    {isAndroid ? 'Google Health Connect' : 'Apple Santé'}
                  </strong>
                  .
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setHealthEnabled((v) => !v);
                    }}
                    style={{
                      width: '100%',
                      padding: '16px',
                      borderRadius: '20px',
                      background: '#101013',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      color: '#FFFFFF',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'rgba(255, 69, 58, 0.14)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Heart size={17} color="#FF453A" fill="#FF453A" />
                      </div>
                      <div>
                        <div style={{ fontSize: '15px', fontWeight: 600 }}>
                          {isAndroid ? 'Google Health Connect' : 'Apple Santé'}
                        </div>
                        <div style={{ fontSize: '12px', color: 'rgba(235, 235, 245, 0.5)' }}>
                          FC, VRC, Sommeil, SpO2, Température, Pas
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: healthEnabled ? '#30D158' : 'rgba(255, 255, 255, 0.12)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {healthEnabled && <Check size={14} color="#000000" strokeWidth={2.6} />}
                    </div>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setNotifEnabled((v) => !v);
                    }}
                    style={{
                      width: '100%',
                      padding: '16px',
                      borderRadius: '20px',
                      background: '#101013',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      color: '#FFFFFF',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          background: 'rgba(255, 255, 255, 0.08)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Bell size={17} color="#FAF7F2" />
                      </div>
                      <div>
                        <div style={{ fontSize: '15px', fontWeight: 600 }}>Notifications</div>
                        <div style={{ fontSize: '12px', color: 'rgba(235, 235, 245, 0.5)' }}>
                          Bilan sommeil du matin & batterie faible
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: notifEnabled ? '#FAF7F2' : 'rgba(255, 255, 255, 0.12)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {notifEnabled && <Check size={14} color="#000000" strokeWidth={2.6} />}
                    </div>
                  </motion.button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                  {SYNCED_METRICS.map((label) => (
                    <span
                      key={label}
                      style={{
                        fontSize: '12px',
                        fontWeight: 500,
                        padding: '6px 11px',
                        borderRadius: '99px',
                        background: 'rgba(255, 255, 255, 0.06)',
                        color: 'rgba(250, 247, 242, 0.72)',
                      }}
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => handleStartCalibration(false)}
                  style={primaryBtnStyle}
                >
                  <span>Continuer</span>
                </motion.button>
                <button
                  type="button"
                  onClick={() => handleStartCalibration(true)}
                  style={{
                    width: '100%',
                    height: '40px',
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(235, 235, 245, 0.45)',
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  Plus tard
                </button>
              </div>
            </motion.div>
          )}

          {/* ===============================================================
              10. CALIBRATION ANIMÉE (Anneau 0 -> 100%)
              =============================================================== */}
          {step === 'calibrating' && (
            <motion.div
              key="calibrating"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={SLIDE_TRANSITION}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: '24px',
              }}
            >
              <div style={{ position: 'relative', width: '148px', height: '148px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="148" height="148" viewBox="0 0 148 148" style={{ transform: 'rotate(-90deg)' }}>
                  <circle cx="74" cy="74" r="64" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
                  <circle
                    cx="74"
                    cy="74"
                    r="64"
                    fill="none"
                    stroke="#FAF7F2"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 64}
                    strokeDashoffset={2 * Math.PI * 64 * (1 - calibPct / 100)}
                    style={{ transition: 'stroke-dashoffset 60ms linear' }}
                  />
                </svg>
                <span className="aurel-metric-num" style={{ position: 'absolute', fontSize: '30px', fontWeight: 700, color: '#FFFFFF' }}>
                  {calibPct}%
                </span>
              </div>

              <div>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '24px', fontWeight: 700, margin: '0 0 8px 0' }}>
                  Préparation de ton espace
                </h2>
                <p style={{ fontSize: '14px', color: 'rgba(235, 235, 245, 0.56)', margin: 0 }}>
                  {calibPct < 35
                    ? 'Calibration morphologique…'
                    : calibPct < 70
                      ? 'Calcul de tes repères sommeil & VRC…'
                      : 'Finalisation des objectifs quotidiens…'}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
