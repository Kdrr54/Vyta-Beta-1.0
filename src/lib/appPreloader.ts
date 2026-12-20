/**
 * Préchargeur complet de l'application pendant l'animation de lancement (AurelLaunchSplash).
 * Charge tous les chunks JS (onglets + modales), pré-décode les visuels en GPU
 * et attend les polices afin que chaque navigation soit instantanée dès la fin du splash.
 */

const CRITICAL_IMAGES = [
  '/apple-touch-icon.png',
  '/assets/focus-statue-no-o.jpg',
  '/assets/ring/ring-front-tight.png',
  '/assets/ring/ring-iso-transparent.png',
  '/assets/roman-pillar-horizontal.png',
  '/assets/aurel-logo-cutout.png',
];

let preloadPromise: Promise<void> | null = null;

function preloadImage(src: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().then(() => resolve()).catch(() => resolve());
    } else {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    }
  });
}

function preloadAllChunks(): Promise<void> {
  const loaders: Array<() => Promise<unknown>> = [
    () => import('../components/SleepScreen'),
    () => import('../components/CalAiModal'),
    () => import('../components/FitScreen'),
    () => import('../components/CycleScreen'),
    () => import('../components/SettingsModal'),
    () => import('../components/MetricDetailModal'),
    () => import('../components/ImmunityRadarModal'),
    () => import('../components/PrismModal'),
    () => import('../components/GeneralStateModal'),
    () => import('../components/StoryModal'),
    () => import('../components/FindMyRingModal'),
    () => import('../components/PairingModal'),
    () => import('../components/HealthKitSyncModal'),
    () => import('../components/NotificationCenterModal'),
    () => import('../components/NapModal'),
    () => import('../components/TestDateModal'),
    () => import('../components/OnboardingFlow'),
    () => import('@zxing/browser'),
    () => import('@zxing/library'),
  ];

  return Promise.allSettled(loaders.map((load) => load())).then(() => undefined);
}

function preloadFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  return Promise.race([
    document.fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
  ]);
}

/**
 * Déclenche une seule fois le préchargement global (chunks + images GPU + fonts).
 * Toujours borné par un plafond de sécurité pour ne jamais bloquer le splash.
 */
export function preloadEntireApp(maxWaitMs = 2600): Promise<void> {
  if (preloadPromise) return preloadPromise;

  const work = Promise.allSettled([
    preloadAllChunks(),
    Promise.allSettled(CRITICAL_IMAGES.map(preloadImage)),
    preloadFonts(),
  ]).then(() => undefined);

  preloadPromise = Promise.race([
    work,
    new Promise<void>((resolve) => {
      if (typeof window !== 'undefined') {
        window.setTimeout(resolve, maxWaitMs);
      } else {
        resolve();
      }
    }),
  ]);

  return preloadPromise;
}
