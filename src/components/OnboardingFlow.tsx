import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { useApp } from '../context/AppContext';
import { BiologicalSex, PrimaryGoal } from '../types';
import { qringBle, DiscoveredBleDevice, formatRingDisplayName } from '../lib/qringBleService';
import {
  AccountMembershipStatus,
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
  ShieldCheck,
  Bluetooth,
  Mail,
  RefreshCw,
  CheckCircle2,
  Radio,
  Heart,
  Bell,
  Minus,
  Plus,
  Check,
  Moon,
  Activity,
  Flame,
  Wind,
  Award,
  Sparkles,
} from 'lucide-react';

interface OnboardingFlowProps {
  onComplete: () => void;
}

type OnboardingStep = 'welcome' | 'account' | 'pairing' | 'profile' | 'health';

const PROGRESS_STEPS: OnboardingStep[] = ['account', 'pairing', 'profile', 'health'];

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 24 : -24,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -20 : 20,
  }),
};

const SLIDE_TRANSITION = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 34,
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
    subtitle: 'Phases, qualité & SpO2',
    icon: <Moon size={16} strokeWidth={1.8} />,
  },
  {
    id: 'recovery',
    title: 'Récupération',
    subtitle: 'VRC, immunité & énergie',
    icon: <Activity size={16} strokeWidth={1.8} />,
  },
  {
    id: 'sport',
    title: 'Sport',
    subtitle: 'Course GPS & musculation',
    icon: <Flame size={16} strokeWidth={1.8} />,
  },
  {
    id: 'stress',
    title: 'Stress',
    subtitle: 'Équilibre nerveux & calme',
    icon: <Wind size={16} strokeWidth={1.8} />,
  },
];

const SYNCED_METRICS = [
  'Fréquence cardiaque',
  'VRC (HRV)',
  'Phases de sommeil',
  'SpO2 nocturne',
  'Température cutanée',
  'Pas & Calories',
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({ onComplete }) => {
  const { profile, updateProfile, updateRing, setIsPaired, isSimulating, toggleSimulation } = useApp();

  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [direction, setDirection] = useState<number>(1);

  // Step 1: Client Email & Founder / Aurelius / Aurel Care status
  const [email, setEmail] = useState<string>(() => getAccountEmail() || '');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState<boolean>(false);
  const [membership, setMembership] = useState<AccountMembershipStatus | null>(null);

  // Step 2: Ring BLE Pairing (or Demo mode)
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredBleDevice[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [connectingDeviceId, setConnectingDeviceId] = useState<string | null>(null);
  const [connectedDeviceName, setConnectedDeviceName] = useState<string | null>(null);
  const [bleError, setBleError] = useState<string | null>(null);
  const [isDemoExploration, setIsDemoExploration] = useState<boolean>(false);

  // Step 3: Profile & Primary Goal
  const [sex, setSex] = useState<BiologicalSex>(profile.sex || 'homme');
  const [age, setAge] = useState<number>(profile.age || 26);
  const [heightCm, setHeightCm] = useState<number>(profile.heightCm || 176);
  const [weightKg, setWeightKg] = useState<number>(profile.weightKg || 72);
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>(profile.primaryGoal || 'recovery');

  // Step 4: Health Sync & Notifications
  const [healthEnabled, setHealthEnabled] = useState<boolean>(true);
  const [notifEnabled, setNotifEnabled] = useState<boolean>(true);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);

  const isAndroid =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

  const triggerHaptic = (ms = 14) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  };

  const navigateTo = (nextStep: OnboardingStep, dir = 1) => {
    triggerHaptic();
    setDirection(dir);
    setStep(nextStep);
  };

  const stepIndex = PROGRESS_STEPS.indexOf(step);
  const progressPct = stepIndex >= 0 ? ((stepIndex + 1) / PROGRESS_STEPS.length) * 100 : 0;

  // Auto-scan Bluetooth on Step 2 ('pairing')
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

  // Step 1 handler: live Shopify OTP (6-digit email) on iOS -> Founder badge + Aurelius + Aurel Care
  const handleEmailLookup = async (e: React.FormEvent) => {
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

      if (isShopifyNativeAuthSupported()) {
        const res = await loginWithShopifyOtp(cleaned);
        if (res.cancelled) {
          setIsCheckingEmail(false);
          return;
        }
        if (res.ok && res.membership) {
          if (res.firstName) {
            updateProfile({ firstName: res.firstName });
          } else if (!profile.firstName) {
            const rawFirst = (res.email || cleaned).split('@')[0].split(/[._-]/)[0] || 'Membre';
            updateProfile({ firstName: rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1) });
          }
          if (res.email) {
            setEmail(res.email);
            setAccountEmail(res.email);
          }
          setMembership(res.membership);
          updateRing({
            aurelCareActive: res.membership.aurelCareActive,
            aurelCareExpires: res.membership.aurelCareExpiresAt || '',
          });
          setIsCheckingEmail(false);
          return;
        }
        if (res.error) {
          setAuthError(res.error);
          setIsCheckingEmail(false);
          return;
        }
      }

      if (!profile.firstName) {
        const rawFirst = cleaned.split('@')[0].split(/[._-]/)[0] || 'Membre';
        updateProfile({
          firstName: rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1),
        });
      }
      const status = await lookupAccountMembership(cleaned);
      setMembership(status);
      updateRing({
        aurelCareActive: status.aurelCareActive,
        aurelCareExpires: status.aurelCareExpiresAt || '',
      });
    } catch (_) {
      setAuthError('Vérification indisponible pour le moment.');
    } finally {
      setIsCheckingEmail(false);
    }
  };

  // Step 2 handlers: BLE scan, connect, or "No ring yet" demo exploration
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
        setIsPaired(true);
        setTimeout(() => {
          navigateTo('profile', 1);
        }, 700);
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
        setIsPaired(true);
        setTimeout(() => {
          navigateTo('profile', 1);
        }, 700);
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
    if (!isSimulating) {
      toggleSimulation();
    }
    navigateTo('profile', 1);
  };

  // Step 3 handler: save morphology & primary goal
  const handleSaveProfileAndContinue = () => {
    triggerHaptic();
    updateProfile({
      sex,
      age,
      heightCm,
      weightKg,
      primaryGoal,
    });
    try {
      const targets = computeRecommendedDailyTargets({
        sex,
        age,
        heightCm,
        weightKg,
      });
      saveDailyTargets(targets);
    } catch (_) {}
    navigateTo('health', 1);
  };

  // Step 4 handler: activate Apple Health / Google Health Connect + Notifications & enter app
  const handleFinishOnboarding = async (skipSync = false) => {
    if (isFinishing) return;
    setIsFinishing(true);
    triggerHaptic(25);
    try {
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
    } finally {
      setIsFinishing(false);
      onComplete();
    }
  };

  const handleBack = () => {
    if (step === 'account') navigateTo('welcome', -1);
    else if (step === 'pairing') navigateTo('account', -1);
    else if (step === 'profile') navigateTo('pairing', -1);
    else if (step === 'health') navigateTo('profile', -1);
  };

  const founderLabel = membership?.founderNumber
    ? `N° ${String(membership.founderNumber).padStart(3, '0')} / ${membership.founderTotal}`
    : membership?.ringOwner
      ? 'Édition Fondateur'
      : 'N° — / 200';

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
        paddingBottom: 'max(env(safe-area-inset-bottom, 20px), 20px)',
        overflow: 'hidden',
      }}
    >
      {/* Subtle ambient OLED top glow */}
      <div
        style={{
          position: 'absolute',
          top: '-140px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '360px',
          height: '260px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(250, 247, 242, 0.08) 0%, rgba(0, 0, 0, 0) 72%)',
          pointerEvents: 'none',
        }}
      />

      {/* Top Navigation & Progress Bar (hidden on welcome) */}
      {step !== 'welcome' && (
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            padding: '8px 20px 10px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={handleBack}
            aria-label="Retour"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#FAF7F2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <ChevronLeft size={18} />
          </button>

          <div style={{ flex: 1, height: '3px', borderRadius: '99px', background: 'rgba(255, 255, 255, 0.1)', overflow: 'hidden' }}>
            <motion.div
              animate={{ width: `${progressPct}%` }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              style={{
                height: '100%',
                borderRadius: '99px',
                background: '#FAF7F2',
              }}
            />
          </div>

          <span
            className="aurel-metric-num"
            style={{
              fontSize: '11.5px',
              fontWeight: 600,
              color: 'rgba(250, 247, 242, 0.48)',
              minWidth: '28px',
              textAlign: 'right',
            }}
          >
            {stepIndex + 1}/{PROGRESS_STEPS.length}
          </span>
        </div>
      )}

      {/* Main Animated Step Container */}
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
              STEP 0: WELCOME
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
                paddingTop: '48px',
                paddingBottom: '10px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <div
                  style={{
                    width: '84px',
                    height: '84px',
                    borderRadius: '26px',
                    background: 'linear-gradient(160deg, rgba(255,255,255,0.12) 0%, rgba(12,12,14,0.96) 100%)',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                    boxShadow: '0 24px 50px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '26px',
                  }}
                >
                  <img
                    src="/apple-touch-icon.png"
                    alt="Aurel"
                    style={{ width: '52px', height: '52px', objectFit: 'contain', borderRadius: '14px' }}
                  />
                </div>

                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.18em',
                    textTransform: 'uppercase',
                    color: 'rgba(250, 247, 242, 0.5)',
                    marginBottom: '10px',
                  }}
                >
                  Aurel Ring One · Édition Fondateur
                </span>

                <h1
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '34px',
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    lineHeight: 1.1,
                    color: '#FAF7F2',
                    margin: '0 0 14px 0',
                  }}
                >
                  Bienvenue chez Aurel
                </h1>

                <p
                  style={{
                    fontSize: '15px',
                    lineHeight: 1.5,
                    color: 'rgba(250, 247, 242, 0.62)',
                    maxWidth: '300px',
                    margin: 0,
                  }}
                >
                  Sommeil, récupération, sport et nutrition réunis dans une seule expérience — sans abonnement obligatoire.
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', margin: '28px 0' }}>
                {[
                  { icon: <Award size={15} />, text: 'Badge Édition Fondateur & garantie Aurel Care' },
                  { icon: <Bluetooth size={15} />, text: 'Appairage instantané de votre Aurel Ring One' },
                  { icon: <Heart size={15} />, text: 'Sync Apple Santé / Health Connect gratuite à vie' },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="aurel-bento-card aurel-bento-mono"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '13px 16px',
                      borderRadius: '18px',
                    }}
                  >
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: 'rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FAF7F2',
                        flexShrink: 0,
                      }}
                    >
                      {item.icon}
                    </div>
                    <span style={{ fontSize: '13.5px', color: 'rgba(250, 247, 242, 0.86)', fontWeight: 500 }}>
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => navigateTo('account', 1)}
                style={{
                  width: '100%',
                  height: '54px',
                  borderRadius: '18px',
                  background: '#FAF7F2',
                  color: '#000000',
                  border: 'none',
                  fontSize: '15.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  boxShadow: '0 12px 30px rgba(250, 247, 242, 0.14)',
                }}
              >
                <span>Commencer</span>
                <ArrowRight size={17} />
              </button>
            </motion.div>
          )}

          {/* ===============================================================
              STEP 1: CONNEXION E-MAIL (Badge Fondateur + Aurelius + Aurel Care)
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
                paddingTop: '18px',
                paddingBottom: '10px',
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'rgba(250, 247, 242, 0.48)',
                  }}
                >
                  Étape 1 · Connexion client
                </span>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '28px',
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    margin: '8px 0 8px 0',
                  }}
                >
                  Votre e-mail d’achat
                </h2>
                <p
                  style={{
                    fontSize: '14px',
                    lineHeight: 1.5,
                    color: 'rgba(250, 247, 242, 0.6)',
                    margin: '0 0 22px 0',
                  }}
                >
                  Saisissez l’adresse utilisée sur aurelring.com pour récupérer votre badge{' '}
                  <strong style={{ color: '#FAF7F2', fontWeight: 600 }}>Édition Fondateur</strong> ainsi que vos statuts{' '}
                  <strong style={{ color: '#FAF7F2', fontWeight: 600 }}>Aurelius</strong> et{' '}
                  <strong style={{ color: '#FAF7F2', fontWeight: 600 }}>Aurel Care</strong>.
                </p>

                <form onSubmit={handleEmailLookup} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '0 14px',
                      height: '52px',
                      borderRadius: '16px',
                      background: '#08080A',
                      border: authError
                        ? '1px solid rgba(255, 69, 58, 0.65)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                    }}
                  >
                    <Mail size={17} color="rgba(250, 247, 242, 0.5)" />
                    <input
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      placeholder="prenom@exemple.com"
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
                        color: '#FAF7F2',
                        fontSize: '16px',
                      }}
                    />
                  </div>

                  {authError && (
                    <span style={{ fontSize: '12.5px', color: '#FF6961' }}>{authError}</span>
                  )}

                  {!membership && (
                    <button
                      type="submit"
                      disabled={isCheckingEmail}
                      style={{
                        width: '100%',
                        height: '50px',
                        borderRadius: '16px',
                        background: '#FAF7F2',
                        color: '#000000',
                        border: 'none',
                        fontSize: '15px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        cursor: 'pointer',
                        opacity: isCheckingEmail ? 0.7 : 1,
                      }}
                    >
                      {isCheckingEmail ? (
                        <>
                          <RefreshCw size={16} style={{ animation: 'spin 1s linear infinite' }} />
                          <span>Vérification en cours…</span>
                        </>
                      ) : (
                        <>
                          <span>{isShopifyNativeAuthSupported() ? 'Recevoir mon code à 6 chiffres' : 'Récupérer mes avantages'}</span>
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>
                  )}
                </form>

                {/* Founder & Membership Status Card */}
                {membership && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SLIDE_TRANSITION}
                    className="aurel-bento-card aurel-bento-mono"
                    style={{
                      marginTop: '18px',
                      padding: '18px',
                      borderRadius: '22px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '14px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div className="aurel-icon-orb" style={{ background: 'rgba(255, 255, 255, 0.09)', border: '1px solid rgba(255,255,255,0.16)' }}>
                          <Award size={16} color="#FAF7F2" />
                        </div>
                        <div>
                          <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(250, 247, 242, 0.48)', fontWeight: 600 }}>
                            Édition Fondateur
                          </div>
                          <div className="aurel-metric-num" style={{ fontSize: '17px', fontWeight: 600, color: '#FAF7F2' }}>
                            {founderLabel}
                          </div>
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '5px 10px',
                          borderRadius: '99px',
                          background: membership.founderNumber ? 'rgba(48, 209, 88, 0.16)' : 'rgba(255, 255, 255, 0.08)',
                          color: membership.founderNumber ? '#30D158' : 'rgba(250, 247, 242, 0.72)',
                          border: membership.founderNumber
                            ? '1px solid rgba(48, 209, 88, 0.35)'
                            : '1px solid rgba(255, 255, 255, 0.12)',
                        }}
                      >
                        {membership.founderNumber ? 'Vérifié' : 'Compte lié'}
                      </span>
                    </div>

                    <div style={{ height: '1px', background: 'rgba(255, 255, 255, 0.08)' }} />

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div
                        style={{
                          padding: '11px 12px',
                          borderRadius: '14px',
                          background: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <Sparkles size={13} color="rgba(250, 247, 242, 0.7)" />
                          <span style={{ fontSize: '11px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.65)' }}>
                            Aurelius
                          </span>
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 600, color: membership.aureliusActive ? '#30D158' : '#FAF7F2' }}>
                          {membership.aureliusActive
                            ? membership.aureliusPlan === 'trial_3m'
                              ? '3 mois offerts'
                              : 'Actif'
                            : 'Synchro commande'}
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '11px 12px',
                          borderRadius: '14px',
                          background: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <ShieldCheck size={13} color="rgba(250, 247, 242, 0.7)" />
                          <span style={{ fontSize: '11px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.65)' }}>
                            Aurel Care
                          </span>
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 600, color: membership.aurelCareActive ? '#30D158' : '#FAF7F2' }}>
                          {membership.aurelCareActive ? 'Protection active' : 'Garantie légale 2 ans'}
                        </div>
                      </div>
                    </div>

                    <span style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.48)', lineHeight: 1.4 }}>
                      {membership.source === 'none'
                        ? 'Votre adresse est enregistrée. Vos badges et statuts se synchroniseront automatiquement dès validation de votre commande aurelring.com.'
                        : `Synchronisé avec ${membership.email}`}
                    </span>
                  </motion.div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
                {membership && (
                  <button
                    type="button"
                    onClick={() => navigateTo('pairing', 1)}
                    style={{
                      width: '100%',
                      height: '52px',
                      borderRadius: '18px',
                      background: '#FAF7F2',
                      color: '#000000',
                      border: 'none',
                      fontSize: '15px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                    }}
                  >
                    <span>Continuer vers ma bague</span>
                    <ArrowRight size={17} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => navigateTo('pairing', 1)}
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '14px',
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(250, 247, 242, 0.5)',
                    fontSize: '13.5px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Passer cette étape pour l’instant
                </button>
              </div>
            </motion.div>
          )}

          {/* ===============================================================
              STEP 2: APPAIRAGE BAGUE (BLE Scan + Mode Démo sans bague)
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
                paddingTop: '14px',
                paddingBottom: '10px',
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'rgba(250, 247, 242, 0.48)',
                  }}
                >
                  Étape 2 · Connexion Bluetooth
                </span>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '28px',
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    margin: '8px 0 8px 0',
                  }}
                >
                  Appairer votre Aurel Ring One
                </h2>
                <p
                  style={{
                    fontSize: '14px',
                    lineHeight: 1.48,
                    color: 'rgba(250, 247, 242, 0.6)',
                    margin: '0 0 18px 0',
                  }}
                >
                  Approchez votre bague de votre téléphone. Elle apparaît automatiquement ci-dessous.
                </p>

                {/* Ring Radar Visual */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '14px 0 18px 0',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: '124px',
                      height: '124px',
                      borderRadius: '50%',
                      background: 'radial-gradient(circle, rgba(255,255,255,0.09) 0%, rgba(10,10,12,0.96) 70%)',
                      border: connectedDeviceName
                        ? '1.5px solid rgba(48, 209, 88, 0.65)'
                        : '1px solid rgba(255, 255, 255, 0.14)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                    }}
                  >
                    <img
                      src="/assets/ring/ring-front-tight.png"
                      alt="Aurel Ring One"
                      style={{
                        width: '74px',
                        height: '74px',
                        objectFit: 'contain',
                        filter: 'brightness(1.15) contrast(1.08)',
                      }}
                    />
                  </div>

                  <div
                    style={{
                      marginTop: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12.5px',
                      color: connectedDeviceName ? '#30D158' : 'rgba(250, 247, 242, 0.62)',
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
                        <span>Recherche Bluetooth en cours…</span>
                      </>
                    ) : (
                      <span>Scan en pause</span>
                    )}
                  </div>
                </div>

                {/* Discovered Rings List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {discoveredDevices.map((dev) => {
                    const isConnecting = connectingDeviceId === dev.deviceId;
                    const displayName = formatRingDisplayName(dev.name, true);
                    return (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => handleSelectDevice(dev)}
                        className="aurel-bento-card aurel-bento-mono"
                        style={{
                          width: '100%',
                          padding: '14px 16px',
                          borderRadius: '18px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: 'pointer',
                          textAlign: 'left',
                          color: '#FAF7F2',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <div className="aurel-icon-orb" style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)' }}>
                            <Bluetooth size={15} color="#FAF7F2" />
                          </div>
                          <div>
                            <div style={{ fontSize: '14.5px', fontWeight: 600 }}>{displayName}</div>
                            <div style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.5)' }}>
                              {dev.rssi ? `Signal ${dev.rssi} dBm` : 'Prête à appairer'}
                            </div>
                          </div>
                        </div>

                        <span
                          style={{
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '6px 12px',
                            borderRadius: '99px',
                            background: '#FAF7F2',
                            color: '#000000',
                          }}
                        >
                          {isConnecting ? 'Connexion…' : 'Connecter'}
                        </span>
                      </button>
                    );
                  })}

                  {discoveredDevices.length === 0 && !connectedDeviceName && (
                    <div
                      className="aurel-bento-mono"
                      style={{
                        padding: '14px 16px',
                        borderRadius: '18px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <span style={{ fontSize: '12.5px', color: 'rgba(250, 247, 242, 0.55)' }}>
                        {bleError || 'Placez la bague près du téléphone ou sur son socle.'}
                      </span>
                      <button
                        type="button"
                        onClick={Capacitor.isNativePlatform() ? handleRefreshScan : handleWebFallbackConnect}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '99px',
                          background: 'rgba(255, 255, 255, 0.1)',
                          border: '1px solid rgba(255, 255, 255, 0.16)',
                          color: '#FAF7F2',
                          fontSize: '12px',
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        <RefreshCw size={12} />
                        <span>Scanner</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* "No ring yet" Demo Mode CTA */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '18px' }}>
                <button
                  type="button"
                  onClick={handleExploreWithoutRing}
                  className="aurel-bento-card"
                  style={{
                    width: '100%',
                    height: '52px',
                    borderRadius: '18px',
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                    color: '#FAF7F2',
                    fontSize: '14.5px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                  }}
                >
                  <span>Je n’ai pas encore reçu ma bague</span>
                </button>
                <span style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.44)', textAlign: 'center' }}>
                  Explorez toute l’application en mode démo — vous pourrez connecter votre bague à tout moment.
                </span>
              </div>
            </motion.div>
          )}

          {/* ===============================================================
              STEP 3: PROFIL & OBJECTIF (Taille, Poids, Âge + Objectif Principal)
              =============================================================== */}
          {step === 'profile' && (
            <motion.div
              key="profile"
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
                paddingTop: '12px',
                paddingBottom: '10px',
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'rgba(250, 247, 242, 0.48)',
                  }}
                >
                  Étape 3 · Calibration
                </span>
                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '26px',
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    margin: '6px 0 14px 0',
                  }}
                >
                  Profil & Objectif
                </h2>

                {/* Biological Sex Segmented Control */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px',
                    padding: '4px',
                    borderRadius: '14px',
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.09)',
                    marginBottom: '12px',
                  }}
                >
                  {(
                    [
                      { id: 'homme', label: 'Homme' },
                      { id: 'femme', label: 'Femme' },
                    ] as const
                  ).map((opt) => {
                    const active = sex === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic();
                          setSex(opt.id);
                        }}
                        style={{
                          height: '38px',
                          borderRadius: '11px',
                          border: 'none',
                          background: active ? '#FAF7F2' : 'transparent',
                          color: active ? '#000000' : 'rgba(250, 247, 242, 0.65)',
                          fontSize: '13.5px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.18s ease',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Age, Height, Weight Steppers */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '18px' }}>
                  {[
                    {
                      label: 'Âge',
                      value: age,
                      unit: 'ans',
                      dec: () => setAge((v) => Math.max(14, v - 1)),
                      inc: () => setAge((v) => Math.min(99, v + 1)),
                    },
                    {
                      label: 'Taille',
                      value: heightCm,
                      unit: 'cm',
                      dec: () => setHeightCm((v) => Math.max(130, v - 1)),
                      inc: () => setHeightCm((v) => Math.min(220, v + 1)),
                    },
                    {
                      label: 'Poids',
                      value: weightKg,
                      unit: 'kg',
                      dec: () => setWeightKg((v) => Math.max(35, v - 1)),
                      inc: () => setWeightKg((v) => Math.min(180, v + 1)),
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="aurel-bento-mono"
                      style={{
                        padding: '12px 10px',
                        borderRadius: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'rgba(250, 247, 242, 0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        {m.label}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
                        <span className="aurel-metric-num" style={{ fontSize: '24px', fontWeight: 400, color: '#FAF7F2', lineHeight: 1 }}>
                          {m.value}
                        </span>
                        <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.5)' }}>{m.unit}</span>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            m.dec();
                          }}
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '50%',
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid rgba(255, 255, 255, 0.14)',
                            color: '#FAF7F2',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <Minus size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            m.inc();
                          }}
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '50%',
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: '1px solid rgba(255, 255, 255, 0.14)',
                            color: '#FAF7F2',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Primary Goal 2x2 Grid */}
                <div style={{ marginBottom: '10px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'rgba(250, 247, 242, 0.48)',
                      display: 'block',
                      marginBottom: '10px',
                    }}
                  >
                    Votre objectif principal
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    {GOALS.map((g) => {
                      const active = primaryGoal === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic();
                            setPrimaryGoal(g.id);
                          }}
                          className="aurel-bento-card"
                          style={{
                            padding: '14px',
                            borderRadius: '20px',
                            textAlign: 'left',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            background: active
                              ? 'linear-gradient(160deg, rgba(250, 247, 242, 0.16) 0%, rgba(20, 20, 24, 0.96) 100%)'
                              : 'linear-gradient(168deg, rgba(20, 20, 24, 0.72) 0%, rgba(7, 7, 9, 0.96) 100%)',
                            border: active
                              ? '1.5px solid rgba(250, 247, 242, 0.75)'
                              : '1px solid rgba(255, 255, 255, 0.1)',
                            color: '#FAF7F2',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div
                              style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                background: active ? '#FAF7F2' : 'rgba(255, 255, 255, 0.08)',
                                color: active ? '#000000' : '#FAF7F2',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {g.icon}
                            </div>
                            {active && <Check size={15} color="#FAF7F2" />}
                          </div>
                          <div>
                            <div style={{ fontSize: '14.5px', fontWeight: 600 }}>{g.title}</div>
                            <div style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.55)', marginTop: '2px' }}>
                              {g.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveProfileAndContinue}
                style={{
                  width: '100%',
                  height: '52px',
                  borderRadius: '18px',
                  background: '#FAF7F2',
                  color: '#000000',
                  border: 'none',
                  fontSize: '15px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  marginTop: '14px',
                }}
              >
                <span>Continuer</span>
                <ArrowRight size={17} />
              </button>
            </motion.div>
          )}

          {/* ===============================================================
              STEP 4: SYNC SANTÉ (Apple Health / Google Health Connect — Gratuit à vie)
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
                paddingTop: '14px',
                paddingBottom: '10px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: 'rgba(250, 247, 242, 0.48)',
                    }}
                  >
                    Étape 4 · Sync Santé
                  </span>
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 700,
                      padding: '3px 9px',
                      borderRadius: '99px',
                      background: 'rgba(48, 209, 88, 0.14)',
                      border: '1px solid rgba(48, 209, 88, 0.32)',
                      color: '#30D158',
                    }}
                  >
                    Gratuit à vie
                  </span>
                </div>

                <h2
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: '27px',
                    fontWeight: 600,
                    letterSpacing: '-0.03em',
                    margin: '0 0 8px 0',
                  }}
                >
                  {isAndroid ? 'Google Health Connect' : 'Apple Santé'}
                </h2>
                <p
                  style={{
                    fontSize: '14px',
                    lineHeight: 1.5,
                    color: 'rgba(250, 247, 242, 0.6)',
                    margin: '0 0 18px 0',
                  }}
                >
                  Synchronisez automatiquement vos données biométriques avec{' '}
                  <strong style={{ color: '#FAF7F2', fontWeight: 600 }}>Apple Santé</strong> et{' '}
                  <strong style={{ color: '#FAF7F2', fontWeight: 600 }}>Google Health Connect</strong> — inclus gratuitement à vie, sans abonnement.
                </p>

                {/* Health Sync Toggle Card */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setHealthEnabled((v) => !v);
                    }}
                    className="aurel-bento-card aurel-bento-mono"
                    style={{
                      width: '100%',
                      padding: '16px',
                      borderRadius: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      color: '#FAF7F2',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div className="aurel-icon-orb" style={{ background: 'rgba(255, 69, 58, 0.14)', border: '1px solid rgba(255, 69, 58, 0.35)' }}>
                        <Heart size={16} color="#FF453A" fill="#FF453A" />
                      </div>
                      <div>
                        <div style={{ fontSize: '14.5px', fontWeight: 600 }}>
                          {isAndroid ? 'Google Health Connect' : 'Apple Santé · HealthKit'}
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.52)' }}>
                          Synchro bidirectionnelle · Gratuit à vie
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: healthEnabled ? '#30D158' : 'rgba(255, 255, 255, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {healthEnabled && <Check size={14} color="#000000" strokeWidth={2.6} />}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic();
                      setNotifEnabled((v) => !v);
                    }}
                    className="aurel-bento-card aurel-bento-mono"
                    style={{
                      width: '100%',
                      padding: '16px',
                      borderRadius: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      color: '#FAF7F2',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div className="aurel-icon-orb" style={{ background: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.16)' }}>
                        <Bell size={16} color="#FAF7F2" />
                      </div>
                      <div>
                        <div style={{ fontSize: '14.5px', fontWeight: 600 }}>Notifications intelligentes</div>
                        <div style={{ fontSize: '11.5px', color: 'rgba(250, 247, 242, 0.52)' }}>
                          Bilan sommeil du matin & alerte batterie faible
                        </div>
                      </div>
                    </div>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: notifEnabled ? '#FAF7F2' : 'rgba(255, 255, 255, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {notifEnabled && <Check size={14} color="#000000" strokeWidth={2.6} />}
                    </div>
                  </button>
                </div>

                {/* Synced Metrics Pills */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                  {SYNCED_METRICS.map((label) => (
                    <span
                      key={label}
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 500,
                        padding: '6px 11px',
                        borderRadius: '99px',
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.09)',
                        color: 'rgba(250, 247, 242, 0.72)',
                      }}
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
                <button
                  type="button"
                  disabled={isFinishing}
                  onClick={() => handleFinishOnboarding(false)}
                  style={{
                    width: '100%',
                    height: '54px',
                    borderRadius: '18px',
                    background: '#FAF7F2',
                    color: '#000000',
                    border: 'none',
                    fontSize: '15.5px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    opacity: isFinishing ? 0.7 : 1,
                  }}
                >
                  <span>{isFinishing ? 'Configuration…' : 'Activer et accéder à Aurel'}</span>
                  <ArrowRight size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => handleFinishOnboarding(true)}
                  style={{
                    width: '100%',
                    height: '40px',
                    borderRadius: '14px',
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(250, 247, 242, 0.48)',
                    fontSize: '13.5px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  Configurer plus tard
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
