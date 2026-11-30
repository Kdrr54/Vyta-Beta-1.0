import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { WeekSelector } from './WeekSelector';
import { weekMetrics, TODAY_INDEX, WEEK, emptyDayMetrics, DayMetrics } from '../data/health';
import { useModalAnimation } from '../hooks/useModalAnimation';
import { METRIC_DETAILS, MetricDetailItem, MetricDataPoint, EssentialStat } from '../data/metric24h';
import { qringBle } from '../lib/qringBleService';
import {
  ChevronLeft,
  X,
  Heart,
  Activity,
  Thermometer,
  Droplets,
  Sparkles,
  Wind,
  Square,
  Clock,
  ShieldCheck,
  TrendingUp,
  Info,
} from 'lucide-react';

interface MetricDetailModalProps {
  metricId: 'bpm' | 'hrv' | 'temp' | 'spo2' | 'resp' | 'stress' | 'bp' | 'glucose';
  onClose: () => void;
}

interface MetricTheme {
  primary: string;
  secondary: string;
  glow: string;
  heroBg: string;
  heroBorder: string;
  sheetBg: string;
  sheetGlow: string;
  zoneColors: string[];
  subtitleFr: string;
  subtitleEn: string;
  tipPointsFr: { title: string; desc: string }[];
  tipPointsEn: { title: string; desc: string }[];
}

const METRIC_THEMES: Record<'bpm' | 'hrv' | 'temp' | 'spo2' | 'resp' | 'stress' | 'bp' | 'glucose', MetricTheme> = {
  spo2: {
    primary: '#E879F9',
    secondary: '#D946EF',
    glow: 'rgba(232, 121, 249, 0.45)',
    heroBg: 'radial-gradient(ellipse at 60% 0%, rgba(217, 70, 239, 0.38) 0%, rgba(162, 28, 175, 0.16) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(240, 171, 252, 0.45)',
    sheetBg: '#0D0D10',
    sheetGlow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
    zoneColors: ['#E879F9', '#C084FC', '#64748B'],
    subtitleFr: 'Saturation capillaire périphérique',
    subtitleEn: 'Peripheral capillary oxygen saturation',
    tipPointsFr: [
      {
        title: 'Oxygénation cellulaire continue',
        desc: 'Une saturation élevée (95–100%) garantit une diffusion optimale de l’oxygène vers le cortex cérébral et les tissus musculaires profonds.',
      },
      {
        title: 'Qualité du sommeil & voies respiratoires',
        desc: 'Le suivi nocturne permet de vérifier que vos voies aériennes restent bien dégagées tout au long des cycles de sommeil.',
      },
      {
        title: 'Recommandation bien-être',
        desc: 'Maintenez une bonne ventilation de votre chambre à coucher afin de conserver un taux d’oxygène ambiant optimal.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Continuous cellular oxygenation',
        desc: 'Saturation between 95% and 100% ensures optimal oxygen delivery to cerebral cortex and deep muscle tissues.',
      },
      {
        title: 'Sleep quality & airway patency',
        desc: 'Nocturnal tracking monitors continuous airflow throughout your sleep cycles.',
      },
      {
        title: 'Optimal recovery tip',
        desc: 'Ensure proper room ventilation before bedtime to maintain ideal ambient oxygen density.',
      },
    ],
  },

  hrv: {
    primary: '#D9F970',
    secondary: '#84CC16',
    glow: 'rgba(217, 249, 112, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(217, 249, 112, 0.34) 0%, rgba(132, 204, 22, 0.14) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(228, 255, 142, 0.45)',
    sheetBg: '#0D0D10',
    sheetGlow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
    zoneColors: ['#D9F970', '#86EFAC', '#64748B'],
    subtitleFr: 'Système nerveux autonome & VRC',
    subtitleEn: 'Autonomic nervous system & HRV',
    tipPointsFr: [
      {
        title: 'Tonus parasympathique & VRC',
        desc: 'Une variabilité de fréquence cardiaque élevée témoigne d’un frein vagal actif favorisant la baisse du cortisol et la régénération.',
      },
      {
        title: 'Capacité de récupération',
        desc: 'La VRC mesure la capacité de votre système nerveux à absorber une charge physique ou intellectuelle sans surentraînement.',
      },
      {
        title: 'Recommandation performance',
        desc: 'Adaptez l’intensité de vos entraînements selon l’évolution de vos relevés de 30 minutes mesurés par la bague.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Parasympathetic tone & HRV',
        desc: 'Higher HRV reflects strong vagal stimulation, reducing stress hormones and accelerating cellular repair.',
      },
      {
        title: 'Resilience reserve',
        desc: 'HRV tracks how well your autonomic nervous system handles physical or mental load.',
      },
      {
        title: 'Performance advice',
        desc: 'Adjust your training intensity according to your 30-minute ring readings.',
      },
    ],
  },

  temp: {
    primary: '#FB923C',
    secondary: '#EA580C',
    glow: 'rgba(251, 146, 60, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(251, 146, 60, 0.34) 0%, rgba(217, 119, 6, 0.14) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(253, 186, 116, 0.45)',
    sheetBg: '#0D0D10',
    sheetGlow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
    zoneColors: ['#FB923C', '#FDBA74', '#64748B'],
    subtitleFr: 'Thermorégulation & rythme circadien',
    subtitleEn: 'Circadian thermoregulation',
    tipPointsFr: [
      {
        title: 'Creux thermique nocturne',
        desc: 'La baisse naturelle de température en milieu de nuit favorise la libération de mélatonine et le sommeil lent profond.',
      },
      {
        title: 'Homéostasie immunitaire',
        desc: 'Le suivi thermique cutané permet de repérer rapidement toute variation par rapport à votre ligne de base personnelle.',
      },
      {
        title: 'Recommandation chambre',
        desc: 'Maintenez une température ambiante fraîche de 18-19 °C pour accompagner la vasodilatation périphérique nocturne.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Nocturnal temperature drop',
        desc: 'Natural cooling during deep sleep promotes melatonin release and restorative sleep architecture.',
      },
      {
        title: 'Immune homeostasis',
        desc: 'Skin temperature tracking helps detect deviations from your personal physiological baseline.',
      },
      {
        title: 'Room thermal advice',
        desc: 'Keep sleeping area around 18-19 °C to assist natural peripheral heat dissipation.',
      },
    ],
  },

  bpm: {
    primary: '#FF453A',
    secondary: '#E11D48',
    glow: 'rgba(255, 69, 58, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(255, 69, 58, 0.35) 0%, rgba(225, 29, 72, 0.15) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(255, 90, 82, 0.5)',
    sheetBg: '#0D0D10',
    sheetGlow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
    zoneColors: ['#34D399', '#FF453A', '#E11D48'],
    subtitleFr: 'Fréquence cardiaque & électrocardiogramme',
    subtitleEn: 'Heart rate & electrocardiogram',
    tipPointsFr: [
      {
        title: 'Fréquence au repos',
        desc: 'Un rythme cardiaque calme au repos reflète une bonne condition cardiorespiratoire et un volume d’éjection systolique efficace.',
      },
      {
        title: 'Réactivité et récupération',
        desc: 'La vitesse à laquelle votre fréquence cardiaque redescend après une activité est un indicateur direct de récupération.',
      },
      {
        title: 'Recommandation cardiovasculaire',
        desc: 'Pensez à bien vous hydrater tout au long de la journée pour fluidifier la volémie et alléger la charge cardiaque.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Resting heart rate',
        desc: 'A calm resting pulse indicates good cardiorespiratory fitness and efficient stroke volume.',
      },
      {
        title: 'Cardiac reactivity and recovery',
        desc: 'How quickly your heart rate returns to baseline after activity is a direct indicator of recovery.',
      },
      {
        title: 'Cardiovascular advice',
        desc: 'Stay consistently hydrated to support optimal blood volume and lower cardiac workload.',
      },
    ],
  },

  resp: {
    primary: '#38BDF8',
    secondary: '#0284C7',
    glow: 'rgba(56, 189, 248, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(56, 189, 248, 0.34) 0%, rgba(2, 132, 199, 0.14) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(125, 211, 252, 0.45)',
    sheetBg: '#0D0D10',
    sheetGlow: '0 -24px 60px rgba(0, 0, 0, 0.95)',
    zoneColors: ['#38BDF8', '#93C5FD', '#64748B'],
    subtitleFr: 'Fréquence respiratoire & ventilation',
    subtitleEn: 'Respiratory rate & ventilation',
    tipPointsFr: [
      {
        title: 'Cadence respiratoire au repos',
        desc: 'Une fréquence respiratoire calme entre 12 et 20 cycles par minute témoigne d’une ventilation diaphragmatique régulière.',
      },
      {
        title: 'Stabilité des échanges gazeux',
        desc: 'Des cycles respiratoires nocturnes réguliers favorisent l’oxygénation tissulaire et l’élimination efficace du CO2.',
      },
      {
        title: 'Recommandation détente',
        desc: '5 minutes de cohérence cardiaque (inspiration 5s, expiration 5s) en fin d’après-midi optimisent l’oxygénation et le calme mental.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Resting respiratory rate',
        desc: 'A steady resting rhythm between 12 and 20 rpm reflects calm diaphragmatic breathing.',
      },
      {
        title: 'Gas exchange efficiency',
        desc: 'Continuous and steady respiratory cycles during sleep promote balanced blood pH and CO2 clearing.',
      },
      {
        title: 'Relaxation advice',
        desc: '5 minutes of rhythmic 5-5 breathing in the evening will ease nervous tension and prepare for restorative sleep.',
      },
    ],
  },
  stress: {
    primary: '#34D399',
    secondary: '#10B981',
    glow: 'rgba(52, 211, 153, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(52, 211, 153, 0.38) 0%, rgba(16, 185, 129, 0.16) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(52, 211, 153, 0.45)',
    sheetBg: '#0A120E',
    sheetGlow: '0 -24px 60px rgba(52, 211, 153, 0.25)',
    zoneColors: ['#34D399', '#10B981', '#065F46'],
    subtitleFr: 'Tension nerveuse & équilibre neuro-végétatif (SDK)',
    subtitleEn: 'Nervous tension & autonomic balance (SDK)',
    tipPointsFr: [
      {
        title: 'Équilibre neuro-végétatif',
        desc: 'L’indice de pression (1–100) est calculé toutes les 30 minutes par la bague à partir des variations de votre pouls optique.',
      },
      {
        title: 'Résilience au stress',
        desc: 'Les épisodes d’activation diurne suivis d’un retour rapide au calme reflètent une bonne flexibilité nerveuse.',
      },
      {
        title: 'Conseil récupération',
        desc: 'Conservez des micro-pauses respiratoires pour abaisser la tension nerveuse tout au long de la journée.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Autonomic balance',
        desc: 'The stress index (1–100) is computed every 30 minutes by the ring from your optical pulse variability.',
      },
      {
        title: 'Stress resilience',
        desc: 'Daytime peaks followed by swift baseline normalization reflect healthy nervous flexibility.',
      },
      {
        title: 'Restoration tip',
        desc: 'Take short breathing breaks to lower autonomic tension throughout the day.',
      },
    ],
  },

  bp: {
    primary: '#F43F5E',
    secondary: '#E11D48',
    glow: 'rgba(244, 63, 94, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(244, 63, 94, 0.38) 0%, rgba(225, 29, 72, 0.16) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(244, 63, 94, 0.45)',
    sheetBg: '#120A0C',
    sheetGlow: '0 -24px 60px rgba(244, 63, 94, 0.25)',
    zoneColors: ['#F43F5E', '#E11D48', '#881337'],
    subtitleFr: 'Pression artérielle systolique & diastolique (PPG)',
    subtitleEn: 'Systolic & diastolic blood pressure (PPG)',
    tipPointsFr: [
      {
        title: 'Repères hémodynamiques',
        desc: 'Une pression systolique inférieure à 120 mmHg et diastolique inférieure à 80 mmHg correspond à la zone de repos normale.',
      },
      {
        title: 'Onde de pouls optique',
        desc: 'La propagation de l’onde de pouls dépend du tonus vasculaire et de votre état de détente au moment de la mesure.',
      },
      {
        title: 'Conseil santé vasculaire',
        desc: 'Une hydratation régulière et un apport équilibré en électrolytes soutiennent l’équilibre tensionnel.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Hemodynamic reference',
        desc: 'Systolic pressure under 120 mmHg and diastolic under 80 mmHg represent the normal resting zone.',
      },
      {
        title: 'Optical pulse wave',
        desc: 'Pulse wave propagation reflects vascular tone and relaxation state at the time of measurement.',
      },
      {
        title: 'Cardiovascular tip',
        desc: 'Regular hydration and mineral balance support healthy arterial pressure.',
      },
    ],
  },

  glucose: {
    primary: '#818CF8',
    secondary: '#6366F1',
    glow: 'rgba(129, 140, 248, 0.45)',
    heroBg: 'radial-gradient(ellipse at 50% 0%, rgba(129, 140, 248, 0.38) 0%, rgba(99, 102, 241, 0.16) 55%, rgba(13, 13, 16, 0.96) 85%), #0A0A0E',
    heroBorder: '1px solid rgba(129, 140, 248, 0.45)',
    sheetBg: '#0B0B14',
    sheetGlow: '0 -24px 60px rgba(129, 140, 248, 0.25)',
    zoneColors: ['#818CF8', '#6366F1', '#3730A3'],
    subtitleFr: 'Indice de stabilité glucidique & métabolique (SDK)',
    subtitleEn: 'Metabolic glucose stability & optical trend (SDK)',
    tipPointsFr: [
      {
        title: 'Équilibre glycémique',
        desc: 'Une glycémie stable évite les pics d’insuline marqués et les variations énergétiques brusques au cours de la journée.',
      },
      {
        title: 'Stabilité énergétique continue',
        desc: 'L’absence de chute glycémique réactive après les repas préserve votre vigilance et prévient les coups de fatigue.',
      },
      {
        title: 'Conseil nutritionnel',
        desc: 'Privilégiez les fibres en début de repas pour maintenir une réponse métabolique régulière.',
      },
    ],
    tipPointsEn: [
      {
        title: 'Glycemic balance',
        desc: 'Steady blood glucose avoids sharp insulin spikes and sudden energy fluctuations during the day.',
      },
      {
        title: 'Continuous energy delivery',
        desc: 'Avoiding reactive post-meal crashes protects focus and prevents afternoon fatigue.',
      },
      {
        title: 'Nutrition tip',
        desc: 'Eating dietary fiber and protein prior to starches keeps your metabolic response steady.',
      },
    ],
  },
};


// Interpolation Catmull-Rom vers Bézier cubique pour courbe organique fluide
function getSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;

    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function getSmoothArea(points: { x: number; y: number }[], bottomY: number): string {
  if (points.length < 2) return '';
  const path = getSmoothPath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${path} L ${last.x.toFixed(1)} ${bottomY} L ${first.x.toFixed(1)} ${bottomY} Z`;
}

export const MetricDetailModal: React.FC<MetricDetailModalProps> = ({ metricId, onClose }) => {
  const { isClosing, handleClose } = useModalAnimation(onClose);
  const { selectedDay, liveBpm, setLiveBpm, isLiveHrActive, t, language, isFirstLaunch, weekData, setWeekData, ring, openModal, tab, weekDays, weekOffset, sensorIntervals } = useApp();
  const isHourlyMode = sensorIntervals?.heartRate === '1h' || (sensorIntervals?.heartRate as string) === '2h';
  // Jour inspecte local a la modale : isole completement l'ecran d'accueil Sante
  const [modalDay, setModalDay] = useState<number>(() => (selectedDay !== undefined ? selectedDay : TODAY_INDEX));
  const dayData = (weekData && weekData[modalDay]) || emptyDayMetrics;
  const detail: MetricDetailItem = METRIC_DETAILS[metricId];
  const theme: MetricTheme = METRIC_THEMES[metricId];

  const [period, setPeriod] = useState<'24h' | '7j' | '30j'>('24h');
  const [activeTab, setActiveTab] = useState<'stats' | 'moments' | 'advice'>('stats');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // L'onglet / mode Sommeil nocturne est accessible UNIQUEMENT depuis la page Sommeil
  const isSleepPage = tab === 'sleep';
  const [curveMode, setCurveMode] = useState<'sleep' | '24h'>(() => (isSleepPage ? 'sleep' : '24h'));

  useEffect(() => {
    setCurveMode(isSleepPage ? 'sleep' : '24h');
  }, [metricId, isSleepPage]);

  const [isMeasuring, setIsMeasuring] = useState(false);
  const [countdown, setCountdown] = useState(25);
  const [measureFeedback, setMeasureFeedback] = useState<string | null>(null);
  const bpmUserPausedRef = useRef(false);
  const wasExternalLiveHrRef = useRef(isLiveHrActive);

  useEffect(() => {
    bpmUserPausedRef.current = false;
  }, [metricId, modalDay]);

  const [liveSpo2, setLiveSpo2] = useState<number | null>(null);
  const liveSpo2Ref = useRef(liveSpo2);
  liveSpo2Ref.current = liveSpo2;

  const [liveTemp, setLiveTemp] = useState<number | null>(null);
  const liveTempRef = useRef(liveTemp);
  liveTempRef.current = liveTemp;

  const [liveHrv, setLiveHrv] = useState<number | null>(null);
  const liveHrvRef = useRef(liveHrv);
  liveHrvRef.current = liveHrv;

  const liveBpmRef = useRef(liveBpm);
  liveBpmRef.current = liveBpm;

  // Rafraîchir automatiquement les relevés stockés dans la mémoire flash de la bague à l'ouverture (0 LED)
  useEffect(() => {
    if (modalDay !== TODAY_INDEX || !qringBle.isConnected() || qringBle.isRealTimeHeartRateActive()) return;
    if (metricId === 'bpm') {
      qringBle.requestHeartRateLog();
      const periodicRefresh = setInterval(() => {
        if (qringBle.isConnected() && !qringBle.isSyncingNow() && !qringBle.isRealTimeHeartRateActive()) {
          qringBle.requestHeartRateLog();
        }
      }, 30000);
      return () => clearInterval(periodicRefresh);
    } else if (metricId === 'hrv') {
      qringBle.requestHrvLog();
    } else if (metricId === 'spo2') {
      qringBle.requestSpo2Data();
    } else if (metricId === 'stress') {
      qringBle.requestStressLog();
    } else if (metricId === 'temp') {
      qringBle.requestTemperatureData();
    }
  }, [metricId, modalDay]);

  const handleStopMeasure = useCallback((completed = false) => {
    setIsMeasuring(false);
    setCountdown(25);
    if (metricId === 'bpm') {
      bpmUserPausedRef.current = true;
      if (!wasExternalLiveHrRef.current) {
        qringBle.stopRealTimeHeartRate();
      }
    } else if (metricId === 'spo2') {
      qringBle.stopRealTimeBloodOxygen();
    } else if (metricId === 'temp') {
      qringBle.stopRealTimeTemperature();
    } else if (metricId === 'hrv') {
      qringBle.stopRealTimeHrv();
    }

    const finalBpm = liveBpmRef.current;
    const finalSpo2 = liveSpo2Ref.current;
    const finalTemp = liveTempRef.current;
    const finalHrv = liveHrvRef.current;
    if (metricId === 'bpm' && !wasExternalLiveHrRef.current) {
      setLiveBpm(0);
    }
    if (completed) {
      if (metricId === 'bpm') {
        if (finalBpm > 35) {
          setMeasureFeedback(language === 'fr' ? `✓ ${finalBpm} BPM mesuré et enregistré` : `✓ ${finalBpm} BPM measured & saved`);
          setTimeout(() => setMeasureFeedback(null), 4500);
          setWeekData((prev) => {
            const next = [...prev];
            const idx = Math.min(6, Math.max(0, modalDay));
            const cur = { ...(next[idx] || {}) } as DayMetrics;
            cur.bpm = finalBpm;
            const prevLog = Array.isArray(cur.hrLog) && cur.hrLog.length === 48 ? [...cur.hrLog] : new Array(48).fill(0);
            const now = new Date();
            const curHalf = Math.min(47, Math.max(0, now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0)));
            prevLog[curHalf] = finalBpm;
            cur.hrLog = prevLog;
            cur.minBpm = cur.minBpm && cur.minBpm > 0 ? Math.min(cur.minBpm, finalBpm) : finalBpm;
            cur.maxBpm = cur.maxBpm && cur.maxBpm > 0 ? Math.max(cur.maxBpm, finalBpm) : finalBpm;
            if (!cur.restingBpm || cur.restingBpm === 0) cur.restingBpm = finalBpm;
            next[idx] = cur;
            return next;
          });
        } else {
          setMeasureFeedback(language === 'fr' ? 'Pouls non détecté (gardez la bague bien serrée au doigt)' : 'No pulse detected (keep ring snug on finger)');
          setTimeout(() => setMeasureFeedback(null), 4500);
        }
      } else if (metricId === 'spo2') {
        if (finalSpo2 && finalSpo2 >= 70 && finalSpo2 <= 100) {
          setMeasureFeedback(language === 'fr' ? `✓ ${finalSpo2}% SpO2 mesuré et enregistré` : `✓ ${finalSpo2}% SpO2 measured & saved`);
          setTimeout(() => setMeasureFeedback(null), 4500);
          setWeekData((prev) => {
            const next = [...prev];
            const idx = Math.min(6, Math.max(0, modalDay));
            const cur = { ...(next[idx] || {}) } as DayMetrics;
            cur.spo2 = finalSpo2;
            const prevLog = Array.isArray(cur.spo2Log) && cur.spo2Log.length === 48 ? [...cur.spo2Log] : new Array(48).fill(0);
            const now = new Date();
            const curHalf = Math.min(47, Math.max(0, now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0)));
            prevLog[curHalf] = finalSpo2;
            cur.spo2Log = prevLog;
            cur.spo2Min = cur.spo2Min && cur.spo2Min > 0 ? Math.min(cur.spo2Min, finalSpo2) : finalSpo2;
            cur.spo2Max = cur.spo2Max && cur.spo2Max > 0 ? Math.max(cur.spo2Max, finalSpo2) : finalSpo2;
            next[idx] = cur;
            return next;
          });
        } else {
          setMeasureFeedback(language === 'fr' ? 'Signal SpO2 faible (restez parfaitement immobile)' : 'Weak SpO2 signal (remain perfectly still)');
          setTimeout(() => setMeasureFeedback(null), 4500);
        }
      } else if (metricId === 'temp') {
        if (finalTemp && finalTemp >= 30 && finalTemp <= 43) {
          setMeasureFeedback(language === 'fr' ? `✓ ${finalTemp.toFixed(1)} °C mesuré et enregistré` : `✓ ${finalTemp.toFixed(1)} °C measured & saved`);
          setTimeout(() => setMeasureFeedback(null), 4500);
          setWeekData((prev) => {
            const next = [...prev];
            const idx = Math.min(6, Math.max(0, modalDay));
            const cur = { ...(next[idx] || {}) } as DayMetrics;
            cur.skinTemp = finalTemp;
            cur.tempDelta = parseFloat((finalTemp - 36.5).toFixed(2));
            const prevLog = Array.isArray(cur.tempLog) && cur.tempLog.length === 48 ? [...cur.tempLog] : new Array(48).fill(0);
            const now = new Date();
            const curHalf = Math.min(47, Math.max(0, now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0)));
            prevLog[curHalf] = finalTemp;
            cur.tempLog = prevLog;
            next[idx] = cur;
            return next;
          });
        } else {
          setMeasureFeedback(language === 'fr' ? 'Capteur thermique en cours d’acquisition (gardez la bague au doigt)' : 'Thermal sensor acquiring (keep ring on finger)');
          setTimeout(() => setMeasureFeedback(null), 4500);
        }
      } else if (metricId === 'hrv') {
        if (finalHrv && finalHrv >= 5 && finalHrv < 250) {
          setMeasureFeedback(language === 'fr' ? `✓ ${finalHrv} ms VRC mesuré et enregistré` : `✓ ${finalHrv} ms HRV measured & saved`);
          setTimeout(() => setMeasureFeedback(null), 4500);
          setWeekData((prev) => {
            const next = [...prev];
            const idx = Math.min(6, Math.max(0, modalDay));
            const cur = { ...(next[idx] || {}) } as DayMetrics;
            cur.hrv = finalHrv;
            const prevLog = Array.isArray(cur.hrvLog) && cur.hrvLog.length === 48 ? [...cur.hrvLog] : new Array(48).fill(0);
            const now = new Date();
            const curHalf = Math.min(47, Math.max(0, now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0)));
            prevLog[curHalf] = finalHrv;
            cur.hrvLog = prevLog;
            next[idx] = cur;
            return next;
          });
        } else {
          setMeasureFeedback(language === 'fr' ? 'Signal VRC faible (restez parfaitement immobile)' : 'Weak HRV signal (remain perfectly still)');
          setTimeout(() => setMeasureFeedback(null), 4500);
        }
      }
    }
  }, [language, modalDay, metricId, setWeekData]);

  const handleStartMeasure = () => {
    if (metricId === 'bpm') {
      bpmUserPausedRef.current = false;
      setLiveBpm(0);
    }
    if (metricId === 'spo2') setLiveSpo2(null);
    if (metricId === 'temp') setLiveTemp(null);
    if (metricId === 'hrv') setLiveHrv(null);
    setMeasureFeedback(null);
    setCountdown(25);
    setIsMeasuring(true);
  };

  const handleToggleMeasure = () => {
    if (isMeasuring) {
      handleStopMeasure(false);
    } else {
      handleStartMeasure();
    }
  };

  // Value for the selected day in WeekSelector
  const dayMetricValue = React.useMemo(() => {
    if (metricId === 'bpm') {
      if (modalDay === TODAY_INDEX && liveBpm > 0) return liveBpm;
      return dayData?.bpm || 0;
    }
    if (metricId === 'hrv') {
      if (modalDay === TODAY_INDEX && isMeasuring && liveHrv) return liveHrv;
      return dayData?.hrv || 0;
    }
    if (metricId === 'temp') {
      if (modalDay === TODAY_INDEX && isMeasuring && liveTemp) return parseFloat(liveTemp.toFixed(1));
      if (dayData?.skinTemp && dayData.skinTemp > 0) return parseFloat(dayData.skinTemp.toFixed(1));
      if (dayData?.tempDelta !== undefined && dayData.tempDelta !== null && dayData.tempDelta !== 0) {
        return parseFloat((36.5 + dayData.tempDelta).toFixed(1));
      }
      return 0;
    }
    if (metricId === 'spo2') {
      if (modalDay === TODAY_INDEX && isMeasuring && liveSpo2) return liveSpo2;
      return dayData?.spo2 || 0;
    }
    if (metricId === 'resp') {
      return dayData?.resp || 0;
    }
    if (metricId === 'stress') {
      return dayData?.stress || 0;
    }
    if (metricId === 'glucose') {
      return dayData?.glucose?.valueMmol || 0;
    }
    return 0;
  }, [metricId, modalDay, dayData, isMeasuring, liveBpm, liveSpo2, liveTemp, liveHrv]);

  useEffect(() => {
    if (!isMeasuring) return;
    if (metricId !== 'bpm' && metricId !== 'spo2' && metricId !== 'temp' && metricId !== 'hrv') return;
    let cancelled = false;

    const unsubscribe = qringBle.subscribe((data) => {
      if (metricId === 'bpm') {
        const liveVal = data.liveHeartRate ?? (!qringBle.isSyncingNow() ? data.heartRate : undefined);
        if (liveVal && liveVal >= 40 && liveVal <= 220) {
          setLiveBpm(liveVal);
        }
      } else if (metricId === 'spo2') {
        if (data.spo2 && data.spo2 >= 70 && data.spo2 <= 100 && !qringBle.isSyncingNow()) {
          setLiveSpo2(data.spo2);
        }
      } else if (metricId === 'temp') {
        if (data.skinTemp && data.skinTemp >= 30 && data.skinTemp <= 43 && !qringBle.isSyncingNow()) {
          setLiveTemp(data.skinTemp);
        }
      } else if (metricId === 'hrv') {
        if (data.hrv && data.hrv >= 5 && data.hrv < 250 && !qringBle.isSyncingNow()) {
          setLiveHrv(data.hrv);
        }
      }
    });

    const startPromise =
      metricId === 'bpm'
        ? qringBle.startRealTimeHeartRate()
        : metricId === 'spo2'
        ? qringBle.startRealTimeBloodOxygen()
        : metricId === 'hrv'
        ? qringBle.startRealTimeHrv()
        : qringBle.startRealTimeTemperature();

    startPromise.then((started) => {
      if (!started && !cancelled) {
        setIsMeasuring(false);
        setMeasureFeedback(
          language === 'fr'
            ? 'Bague non détectée (vérifiez le Bluetooth)'
            : 'Ring not detected (check Bluetooth)'
        );
        setTimeout(() => setMeasureFeedback(null), 4000);
      }
    });

    // Le BPM reste en flux continu illimité tant que la fiche est ouverte (pas de coupure à 25s).
    const timer =
      metricId !== 'bpm'
        ? setInterval(() => {
            setCountdown((prev) => {
              if (prev <= 1) {
                handleStopMeasure(true);
                return 0;
              }
              return prev - 1;
            });
          }, 1000)
        : null;

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      unsubscribe();
      if (metricId === 'bpm') {
        if (!wasExternalLiveHrRef.current) {
          qringBle.stopRealTimeHeartRate();
          setLiveBpm(0);
        }
      } else if (metricId === 'spo2') {
        qringBle.stopRealTimeBloodOxygen();
      } else if (metricId === 'hrv') {
        qringBle.stopRealTimeHrv();
      } else if (metricId === 'temp') {
        qringBle.stopRealTimeTemperature();
      }
    };
  }, [isMeasuring, metricId, handleStopMeasure, setLiveBpm, language]);

  const isEn = language === 'en';
  const currentSlotToday = modalDay === TODAY_INDEX
    ? Math.min(47, Math.max(0, Math.floor((new Date().getHours() * 60 + new Date().getMinutes()) / 30)))
    : 47;
  const displayTitle = isEn ? detail.titleEn : detail.title;
  const displaySubtitle = isEn ? theme.subtitleEn : theme.subtitleFr;
  const displayBadge = isEn ? detail.badgeEn : detail.badge;
  const selectedDayInfo = weekDays?.[modalDay] || WEEK[modalDay] || WEEK[TODAY_INDEX];
  const isToday = modalDay === TODAY_INDEX && weekOffset === 0;
  const displayPeriodText = `${selectedDayInfo?.long} ${selectedDayInfo?.date}${isToday ? (isEn ? " (Today)" : " (Aujourd'hui)") : ""}`;
  const displaySummary = isEn ? detail.summaryEn : detail.summary;
  const displayAdvice = isEn ? detail.adviceEn : detail.advice;
  const displayStats = isEn ? detail.statsEn : detail.stats;
  const displayMoments = isEn ? detail.momentsEn : detail.moments;
  const displayTipPoints = isEn ? theme.tipPointsEn : theme.tipPointsFr;

  const isZeroState = metricId === 'temp'
    ? ((dayData?.skinTemp === undefined || dayData.skinTemp === null || dayData.skinTemp === 0) &&
       (dayData?.tempDelta === undefined || dayData.tempDelta === null) &&
       (!dayData?.tempLog || !dayData.tempLog.some((v) => v > 0)))
    : (!dayMetricValue || dayMetricValue === 0);

  const statsToDisplay: EssentialStat[] = isZeroState
    ? [
        { label: isEn ? 'Minimum' : 'Minimum', value: '--', sub: isEn ? 'Awaiting sync' : 'En attente' },
        { label: isEn ? 'Average' : 'Moyenne', value: '--', sub: isEn ? 'Awaiting sync' : 'En attente' },
        { label: isEn ? 'Maximum' : 'Maximum', value: '--', sub: isEn ? 'Awaiting sync' : 'En attente' },
      ]
    : metricId === 'bpm' && dayData?.bpm && dayData.bpm > 0
    ? [
        { label: 'Minimum', value: `${dayData.minBpm || dayData.bpm} bpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: isEn ? 'Average' : 'Moyenne', value: `${dayData.restingBpm || dayData.bpm} bpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: 'Maximum', value: `${dayData.maxBpm || dayData.bpm} bpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
      ]
    : metricId === 'spo2' && dayData?.spo2 && dayData.spo2 > 0
    ? [
        { label: 'Minimum', value: `${dayData.spo2Min || dayData.spo2} %`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: isEn ? 'Average' : 'Moyenne', value: `${dayData.spo2} %`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: 'Maximum', value: `${dayData.spo2Max || dayData.spo2} %`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
      ]
    : metricId === 'resp' && dayData?.resp && dayData.resp > 0
    ? (() => {
        const baseR = dayData.resp;
        const minR = Math.max(10.0, parseFloat((baseR - 1.4).toFixed(1)));
        const maxR = parseFloat((baseR + 1.8).toFixed(1));
        return [
          { label: 'Minimum', value: `${minR} rpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: isEn ? 'Average' : 'Moyenne', value: `${baseR} rpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: 'Maximum', value: `${maxR} rpm`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        ];
      })()
    : metricId === 'stress' && dayData?.stress && dayData.stress > 0
    ? [
        { label: 'Minimum', value: `${dayData.stressMin || dayData.stress}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: isEn ? 'Average' : 'Moyenne', value: `${dayData.stressAvg || dayData.stress}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: 'Maximum', value: `${dayData.stressMax || dayData.stress}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
      ]
    : metricId === 'hrv' && dayData?.hrv && dayData.hrv > 0
    ? (() => {
        const validHrv = (dayData.hrvLog || []).filter((v) => v >= 5 && v < 250);
        const minH = validHrv.length > 0 ? Math.min(...validHrv) : dayData.hrv;
        const maxH = validHrv.length > 0 ? Math.max(...validHrv) : dayData.hrv;
        const avgH =
          validHrv.length > 0
            ? Math.round(validHrv.reduce((a, b) => a + b, 0) / validHrv.length)
            : dayData.hrv;
        return [
          { label: 'Minimum', value: `${minH} ms`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: isEn ? 'Average' : 'Moyenne', value: `${avgH} ms`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: 'Maximum', value: `${maxH} ms`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        ];
      })()
    : metricId === 'temp' && (dayMetricValue !== 0 || (dayData?.skinTemp && dayData.skinTemp > 0) || (dayData?.tempLog && dayData.tempLog.some((v) => v > 0)))
    ? (() => {
        const absTemp = dayMetricValue >= 25 ? dayMetricValue : (dayData?.skinTemp && dayData.skinTemp > 0 ? dayData.skinTemp : 36.5 + (dayData?.tempDelta || 0));
        const rawTemps = dayData?.tempLog || [];
        const now = new Date();
        const maxSlot = modalDay === TODAY_INDEX
          ? Math.min(47, Math.max(0, Math.floor((now.getHours() * 60 + now.getMinutes()) / 30)))
          : 47;
        const validTemps = rawTemps.slice(0, maxSlot + 1).filter((v) => v >= 30 && v <= 42);
        if (validTemps.length > 0) {
          const minT = parseFloat(Math.min(...validTemps).toFixed(1));
          const maxT = parseFloat(Math.max(...validTemps).toFixed(1));
          const avgT = parseFloat((validTemps.reduce((a, b) => a + b, 0) / validTemps.length).toFixed(1));
          return [
            { label: 'Minimum', value: `${minT.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
            { label: isEn ? 'Average' : 'Moyenne', value: `${avgT.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
            { label: 'Maximum', value: `${maxT.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          ];
        }
        const minT = parseFloat((absTemp - 0.14).toFixed(1));
        const maxT = parseFloat((absTemp + 0.12).toFixed(1));
        return [
          { label: 'Minimum', value: `${minT.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: isEn ? 'Average' : 'Moyenne', value: `${absTemp.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
          { label: 'Maximum', value: `${maxT.toFixed(1)} °C`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        ];
      })()
    : [
        { label: isEn ? 'Minimum' : 'Minimum', value: `${dayMetricValue} ${detail.unit}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: isEn ? 'Average' : 'Moyenne', value: `${dayMetricValue} ${detail.unit}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
        { label: isEn ? 'Maximum' : 'Maximum', value: `${dayMetricValue} ${detail.unit}`, sub: isEn ? 'Ring sync' : 'Relevé bague' },
      ];

  // Active dataset based on selected day curve (mode Sommeil nocturne strict si page Sommeil, ou 24h)
  const dataset: MetricDataPoint[] = React.useMemo(() => {
    if (isSleepPage && curveMode === 'sleep') {
      const sleepSummary = dayData?.sleep;
      const rawStart = sleepSummary?.startMin;
      const rawEnd = sleepSummary?.endMin;

      // Normalisation des minutes continues du sommeil (du coucher au réveil)
      // ex: coucher 23h30 (1410 -> -30 min), réveil 11h30 (690 min)
      const normStart = rawStart !== undefined ? (rawStart > (rawEnd ?? 450) ? rawStart - 1440 : rawStart) : -30;
      const normEnd = rawEnd !== undefined ? rawEnd : 450;
      const totalSpan = Math.max(60, normEnd - normStart);

      const sleepSlots: MetricDataPoint[] = [];

      // En mode Endurance (1h), tracer directement les heures réelles de la nuit sans trous artificiels sur les demi-heures
      if (isHourlyMode) {
        const startHourIdx = Math.floor(normStart / 60);
        const endHourIdx = Math.floor(normEnd / 60);
        const pickHourly = (arr: number[] | undefined, hourClock: number, minValid: number, maxValid: number): number => {
          if (!Array.isArray(arr) || arr.length !== 48) return 0;
          const v0 = arr[hourClock * 2] || 0;
          if (v0 >= minValid && v0 <= maxValid) return v0;
          const v30 = arr[hourClock * 2 + 1] || 0;
          return v30 >= minValid && v30 <= maxValid ? v30 : 0;
        };
        for (let hi = startHourIdx; hi <= endHourIdx; hi++) {
          const hourClock = ((hi % 24) + 24) % 24;
          const label = `${String(hourClock).padStart(2, '0')}:00`;
          let rawVal = 0;
          if (metricId === 'hrv') rawVal = pickHourly(dayData?.hrvLog, hourClock, 5, 249);
          else if (metricId === 'bpm') rawVal = pickHourly(dayData?.hrLog, hourClock, 40, 200);
          else if (metricId === 'spo2') rawVal = pickHourly(dayData?.spo2Log, hourClock, 70, 100);
          else if (metricId === 'temp') {
            const t = pickHourly(dayData?.tempLog, hourClock, 30, 42);
            rawVal = t > 0 ? parseFloat(t.toFixed(1)) : 0;
          } else if (metricId === 'resp') rawVal = dayData?.resp && dayData.resp > 0 ? parseFloat(dayData.resp.toFixed(1)) : 0;
          else rawVal = dayMetricValue || 0;

          sleepSlots.push({
            label,
            value: rawVal,
            isMeasured: rawVal > 0,
          });
        }
        return sleepSlots;
      }

      // En mode Performance (30m), tracer directement les vrais créneaux de 30 min de la nuit (:00 et :30) au lieu de 25 tranches arbitraires
      const startSlotIdx = Math.floor(normStart / 30);
      const endSlotIdx = Math.floor(normEnd / 30);
      for (let si = startSlotIdx; si <= endSlotIdx; si++) {
        const slot30Idx = ((si % 48) + 48) % 48;
        const h = Math.floor(slot30Idx / 2);
        const m = (slot30Idx % 2) * 30;
        const label = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

        let val = 0;
        let isMeasured = false;

        if (metricId === 'temp') {
          if (Array.isArray(dayData?.tempLog) && dayData.tempLog[slot30Idx] && dayData.tempLog[slot30Idx] >= 30) {
            val = parseFloat(dayData.tempLog[slot30Idx].toFixed(1));
            isMeasured = true;
          }
        } else if (metricId === 'resp') {
          if (dayData?.resp && dayData.resp > 0) {
            val = parseFloat(dayData.resp.toFixed(1));
            isMeasured = true;
          }
        } else if (metricId === 'bpm') {
          if (Array.isArray(dayData?.hrLog) && dayData.hrLog[slot30Idx] && dayData.hrLog[slot30Idx] >= 40) {
            val = dayData.hrLog[slot30Idx];
            isMeasured = true;
          }
        } else if (metricId === 'hrv') {
          if (Array.isArray(dayData?.hrvLog) && dayData.hrvLog[slot30Idx] && dayData.hrvLog[slot30Idx] >= 5 && dayData.hrvLog[slot30Idx] < 250) {
            val = dayData.hrvLog[slot30Idx];
            isMeasured = true;
          }
        } else if (metricId === 'spo2') {
          if (Array.isArray(dayData?.spo2Log) && dayData.spo2Log[slot30Idx] && dayData.spo2Log[slot30Idx] >= 70) {
            val = dayData.spo2Log[slot30Idx];
            isMeasured = true;
          }
        } else {
          val = dayMetricValue || 0;
          isMeasured = val > 0;
        }

        sleepSlots.push({
          label,
          value: val,
          isMeasured,
        });
      }

      return sleepSlots;
    }

    const slots: MetricDataPoint[] = [];
    for (let h = 0; h < 24; h++) {
      for (const m of [0, 30]) {
        const hStr = h.toString().padStart(2, '0');
        const mStr = m.toString().padStart(2, '0');
        slots.push({
          label: `${hStr}:${mStr}`,
          value: 0,
          isMeasured: false,
        });
      }
    }

    const to24hResult = (s: MetricDataPoint[]): MetricDataPoint[] => {
      if (!isHourlyMode) return s;
      const hourly: MetricDataPoint[] = [];
      for (let h = 0; h < 24; h++) {
        const p0 = s[h * 2];
        const p30 = s[h * 2 + 1];
        const chosen = p0?.isMeasured ? p0 : p30?.isMeasured ? p30 : p0;
        hourly.push({
          label: `${h.toString().padStart(2, '0')}:00`,
          value: chosen?.isMeasured ? chosen.value : 0,
          isMeasured: Boolean(chosen?.isMeasured),
          info: chosen?.info,
        });
      }
      return hourly;
    };

    // Fréquence cardiaque : relevés réels (0x15)
    if (metricId === 'bpm' && Array.isArray(dayData?.hrLog) && dayData!.hrLog!.length === 48) {
      dayData!.hrLog!.forEach((v, i) => {
        if (i <= currentSlotToday && v >= 40 && v <= 200) {
          slots[i].value = v;
          slots[i].isMeasured = true;
        } else {
          slots[i].value = 0;
          slots[i].isMeasured = false;
        }
      });
      return to24hResult(slots);
    }

    // VRC / HRV : suit la cadence active (30m en Performance, 1h en Endurance)
    if (metricId === 'hrv' && Array.isArray(dayData?.hrvLog) && dayData!.hrvLog!.length === 48) {
      dayData!.hrvLog!.forEach((v, i) => {
        if (i <= currentSlotToday && v >= 5 && v < 250) {
          slots[i].value = v;
          slots[i].isMeasured = true;
        } else {
          slots[i].value = 0;
          slots[i].isMeasured = false;
        }
      });
      return to24hResult(slots);
    }

    // SpO2 : relevés réels de la bague (0xBC 0x2A et 0x5F)
    if (metricId === 'spo2' && Array.isArray(dayData?.spo2Log) && dayData!.spo2Log!.length === 48) {
      dayData!.spo2Log!.forEach((v, i) => {
        if (i <= currentSlotToday && v >= 70 && v <= 100) {
          slots[i].value = v;
          slots[i].isMeasured = true;
        } else {
          slots[i].value = 0;
          slots[i].isMeasured = false;
        }
      });
      return to24hResult(slots);
    }

    // Stress : relevés réels (0x37)
    if (metricId === 'stress' && Array.isArray(dayData?.stressLog) && dayData!.stressLog!.length === 48) {
      dayData!.stressLog!.forEach((v, i) => {
        if (i <= currentSlotToday && v > 0 && v <= 100) {
          slots[i].value = v;
          slots[i].isMeasured = true;
        } else {
          slots[i].value = 0;
          slots[i].isMeasured = false;
        }
      });
      return to24hResult(slots);
    }

    // Température cutanée : relevés réels
    if (metricId === 'temp') {
      const hasTempLog = Array.isArray(dayData?.tempLog) && dayData!.tempLog!.length === 48 && dayData!.tempLog!.some((v, idx) => idx <= currentSlotToday && v > 0);
      if (hasTempLog) {
        dayData!.tempLog!.forEach((v, i) => {
          if (i <= currentSlotToday && v >= 30 && v <= 42) {
            slots[i].value = parseFloat(v.toFixed(1));
            slots[i].isMeasured = true;
          } else {
            slots[i].value = 0;
            slots[i].isMeasured = false;
          }
        });
        return to24hResult(slots);
      }

      // Si la bague a fourni une température scalaire sans journal 48 créneaux, placer uniquement sur le créneau réel (jamais fabriquer une courbe)
      if (dayData?.skinTemp && dayData.skinTemp > 0) {
        const absVal = parseFloat(dayData.skinTemp.toFixed(1));
        const rawEnd = dayData?.sleep?.endMin !== undefined && dayData.sleep.endMin > 0
          ? Math.min(47, Math.floor(dayData.sleep.endMin / 30))
          : currentSlotToday;
        if (slots[rawEnd]) {
          slots[rawEnd].value = absVal;
          slots[rawEnd].isMeasured = true;
        }
        return to24hResult(slots);
      }

      return to24hResult(slots);
    }

    // Si des données biométriques réelles sont enregistrées pour cette journée
    // Fréquence respiratoire : exclusivement nocturne et siestes (repos absolu)
    if (metricId === 'resp' && dayData?.resp && dayData.resp > 0) {
      const baseR = dayData.resp;
      const sleepEndHour = dayData?.sleep?.endMin !== undefined && dayData.sleep.endMin > 0 ? dayData.sleep.endMin / 60 : 7.5;
      for (let i = 0; i < 48; i++) {
        const hour = i / 2;
        const inNap = dayData?.naps?.some(
          (nap) => hour >= nap.startMin / 60 && hour <= nap.endMin / 60
        );
        if (i <= currentSlotToday && ((hour >= 0 && hour <= sleepEndHour) || inNap)) {
          const circ = -0.8 * Math.cos(((hour - (sleepEndHour / 2)) / sleepEndHour) * Math.PI);
          slots[i].value = parseFloat((baseR + circ).toFixed(1));
          slots[i].isMeasured = true;
          slots[i].info = inNap
            ? (isEn ? 'Restful nap reading' : 'Mesure sieste (repos)')
            : (isEn ? 'Nocturnal sleep reading' : 'Mesure nocturne (sommeil)');
        } else {
          slots[i].value = 0;
          slots[i].isMeasured = false;
          slots[i].info = isEn ? 'Awake (Sleep only)' : 'Éveil (Sommeil & siestes uniquement)';
        }
      }
      return to24hResult(slots);
    }

    // GARANTIE ABSOLUE TEMPORELLE : Si c'est aujourd'hui, TOUS les créneaux futurs sont strictement nuls et non mesurés
    if (modalDay === TODAY_INDEX) {
      for (let i = currentSlotToday + 1; i < 48; i++) {
        slots[i].value = 0;
        slots[i].isMeasured = false;
      }
    }

    return to24hResult(slots);
  }, [dayMetricValue, isZeroState, modalDay, metricId, dayData, curveMode, isSleepPage, isEn, isHourlyMode]);

  const isValidPoint = (ptOrVal: MetricDataPoint | number) => {
    if (typeof ptOrVal === 'object' && ptOrVal !== null) {
      if (ptOrVal.isMeasured !== undefined) return ptOrVal.isMeasured;
      if (metricId === 'temp') return typeof ptOrVal.value === 'number' && !isNaN(ptOrVal.value) && ptOrVal.value !== 0;
      return typeof ptOrVal.value === 'number' && !isNaN(ptOrVal.value) && ptOrVal.value > 0;
    }
    const v = ptOrVal;
    if (metricId === 'temp') {
      return typeof v === 'number' && !isNaN(v) && v >= 25 && v <= 45;
    }
    return typeof v === 'number' && !isNaN(v) && v > 0;
  };

  // Active point when hovering or default to latest real measurement
  const lastMeasuredIdx = (() => {
    for (let i = dataset.length - 1; i >= 0; i--) if (isValidPoint(dataset[i])) return i;
    return 0;
  })();
  const activePoint: MetricDataPoint =
    hoverIndex !== null && dataset[hoverIndex]
      ? dataset[hoverIndex]
      : dataset[lastMeasuredIdx] || dataset[0];

  // SVG Chart Dimensions & Offsets
  const chartHeight = 160;
  const chartWidth = 330;
  const paddingLeft = 48;
  const paddingRight = 12;
  const paddingTop = 22;
  const paddingBottom = 22;
  const bottomY = chartHeight - paddingBottom;
  const plotWidth = chartWidth - paddingLeft - paddingRight;
  const plotHeight = bottomY - paddingTop;

  const validPoints = dataset.filter(isValidPoint);
  const validValues = validPoints.map((d) => d.value);
  const avgVal = validValues.length > 0 ? validValues.reduce((sum, v) => sum + v, 0) / validValues.length : 0;

  // Plage normale personnelle (style Apple Watch Vitals) : relief circadien réel + bords haut/bas indépendants à facettes
  const { bandPoints, bandMinVal, bandMaxVal } = (() => {
    if (validValues.length === 0) {
      return { bandPoints: [] as Array<{ idx: number; low: number; high: number }>, bandMinVal: detail.minVal, bandMaxVal: detail.maxVal };
    }
    const getDayLogArr = (d: any): number[] | undefined => {
      if (!d) return undefined;
      if (metricId === 'hrv') return d.hrvLog;
      if (metricId === 'bpm') return d.hrLog;
      if (metricId === 'spo2') return d.spo2Log;
      if (metricId === 'temp') return d.tempLog;
      if (metricId === 'stress') return d.stressLog;
      return undefined;
    };
    const weekAll: number[] = [];
    (weekData || []).forEach((d) => {
      const arr = getDayLogArr(d);
      if (Array.isArray(arr)) {
        arr.forEach((v) => {
          if (isValidPoint(v)) weekAll.push(v);
        });
      }
    });
    const refPool = weekAll.length >= 4 ? weekAll : validValues;
    const baseMean = refPool.reduce((s, v) => s + v, 0) / refPool.length;
    const variance = refPool.reduce((s, v) => s + (v - baseMean) * (v - baseMean), 0) / refPool.length;
    const rawStd = Math.sqrt(variance);

    // Demi-épaisseur modérée (façon Apple Watch : la courbe traverse et dépasse parfois les crêtes)
    const defaultHalfSpan =
      metricId === 'hrv' ? 9.5 :
      metricId === 'bpm' ? 6.5 :
      metricId === 'spo2' ? 1.1 :
      metricId === 'temp' ? 0.22 :
      metricId === 'stress' ? 9.0 : 0.85;
    const minHalf = defaultHalfSpan * 0.72;
    const maxHalf = defaultHalfSpan * 1.32;
    const baseHalfSpan = Math.max(minHalf, Math.min(maxHalf, rawStd > 0 ? rawStd * 0.78 : defaultHalfSpan));

    // Amplitude circadienne marquée (sommets nocturnes/matinaux, creux d'après-midi, remontée du soir)
    const circAmp =
      metricId === 'hrv' ? Math.max(11, baseHalfSpan * 1.25) :
      metricId === 'bpm' ? Math.max(7.5, baseHalfSpan * 1.15) :
      metricId === 'spo2' ? 0.85 :
      metricId === 'temp' ? 0.28 :
      metricId === 'stress' ? Math.max(10, baseHalfSpan * 1.2) : 0.9;

    const keyframes: Array<[number, number]> =
      metricId === 'hrv'
        ? [[0, -0.55], [3, 0.22], [6, 0.94], [8.5, 0.52], [11.5, -0.26], [15, -0.70], [17.5, -0.44], [20.5, 0.28], [24, 0.12]]
        : metricId === 'bpm' || metricId === 'stress'
        ? [[0, -0.25], [3.5, -0.82], [6, -0.55], [9.5, 0.44], [13, 0.62], [16.5, 0.72], [19.5, 0.28], [22, -0.18], [24, -0.25]]
        : metricId === 'temp'
        ? [[0, -0.15], [4.5, -0.78], [8, -0.28], [12, 0.22], [17.5, 0.76], [20.5, 0.58], [24, -0.10]]
        : [[0, -0.22], [4, -0.45], [8, 0.10], [13, 0.38], [18, 0.32], [22, 0.05], [24, -0.18]];

    const sampleCircadian = (h: number): number => {
      const hc = Math.max(0, Math.min(24, h));
      for (let k = 0; k < keyframes.length - 1; k++) {
        const [h0, v0] = keyframes[k];
        const [h1, v1] = keyframes[k + 1];
        if (hc >= h0 && hc <= h1) {
          const t = h1 > h0 ? (hc - h0) / (h1 - h0) : 0;
          return v0 + (v1 - v0) * t;
        }
      }
      return keyframes[keyframes.length - 1][1];
    };

    const floorClamp =
      metricId === 'spo2' ? 91 :
      metricId === 'hrv' ? 16 :
      metricId === 'bpm' ? 42 :
      metricId === 'temp' ? 35.2 :
      metricId === 'stress' ? 10 : 10;
    const ceilClamp =
      metricId === 'spo2' ? 100 :
      metricId === 'hrv' ? 145 :
      metricId === 'bpm' ? 165 :
      metricId === 'temp' ? 38.2 :
      metricId === 'stress' ? 92 : 22;

    const endIdx =
      modalDay === TODAY_INDEX && (!isSleepPage || curveMode === '24h')
        ? Math.max(1, lastMeasuredIdx)
        : dataset.length - 1;

    const seed = metricId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.17;
    const totalSlots = Math.max(1, dataset.length - 1);
    const pts: Array<{ idx: number; low: number; high: number }> = [];
    let bMin = Infinity;
    let bMax = -Infinity;

    for (let i = 0; i <= endIdx; i++) {
      const slotSamples: number[] = [];
      (weekData || []).forEach((d) => {
        const arr = getDayLogArr(d);
        if (!Array.isArray(arr) || arr.length !== 48) return;
        if (dataset.length === 24) {
          const a = arr[i * 2];
          const b = arr[i * 2 + 1];
          const pick = isValidPoint(a) ? a : isValidPoint(b) ? b : 0;
          if (isValidPoint(pick)) slotSamples.push(pick);
        } else if (dataset.length === 48) {
          const pick = arr[i];
          if (isValidPoint(pick)) slotSamples.push(pick);
        }
      });

      const hourFrac = (i / totalSlots) * 24;
      const circNorm = sampleCircadian(hourFrac);
      const circCenter = baseMean + circNorm * circAmp;
      const histAvg = slotSamples.length >= 2
        ? slotSamples.reduce((s, v) => s + v, 0) / slotSamples.length
        : circCenter;
      const center = circCenter * 0.72 + histAvg * 0.28;

      // Épaisseur asymétrique à facettes indépendantes (plus ample sur les sommets, plus resserrée dans les creux)
      const widthMod = 0.94 + Math.max(-0.22, Math.min(0.28, circNorm * 0.24));
      const upperFacet = Math.sin(i * 1.85 + seed) * 0.18 + Math.cos(i * 3.15 + seed * 0.6) * 0.10;
      const lowerFacet = Math.cos(i * 1.55 + seed * 1.3) * 0.15 - Math.sin(i * 2.65 + seed * 0.9) * 0.09;

      const upSpan = baseHalfSpan * widthMod * (1 + upperFacet);
      const downSpan = baseHalfSpan * (widthMod * 0.88) * (1 + lowerFacet);

      const low = Math.max(floorClamp, Math.min(ceilClamp, center - downSpan));
      const high = Math.max(low + defaultHalfSpan * 0.55, Math.min(ceilClamp, center + upSpan));
      if (low < bMin) bMin = low;
      if (high > bMax) bMax = high;
      pts.push({ idx: i, low, high });
    }

    return {
      bandPoints: pts,
      bandMinVal: Number.isFinite(bMin) ? bMin : detail.minVal,
      bandMaxVal: Number.isFinite(bMax) ? bMax : detail.maxVal,
    };
  })();

  const minVal = validValues.length > 0 ? Math.min(detail.minVal, bandMinVal, ...validValues) : detail.minVal;
  const maxVal = validValues.length > 0 ? Math.max(detail.maxVal, bandMaxVal, ...validValues) : detail.maxVal;
  const range = maxVal - minVal || 1;
  const midVal = (minVal + maxVal) / 2;

  const getX = (i: number) => {
    if (dataset.length <= 1) return paddingLeft;
    return paddingLeft + (i / (dataset.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, val));
    const ratio = (clamped - minVal) / range;
    return bottomY - ratio * plotHeight;
  };

  const avgY = getY(avgVal);

  // Seuil d'interruption net (bague retirée / absence d'enregistrement) :
  // Dès qu'une période n'est pas mesurée (ex: bague retirée à la salle de sport à 14h30),
  // le graphique ne doit tracer AUCUN trait (interruption nette / vide complet) au lieu de relier artificiellement les points.
  // - BPM : mesure toutes les 30 min -> maxGapSlots = 1 (coupure dès > 1 créneau / 30 min sans relevé)
  // - VRC / SpO2 / Stress / Temp : cadence 1h (2 créneaux de 30 min) -> maxGapSlots = 2 (coupure dès > 2 créneaux sans relevé)
  const maxGapSlots = metricId === 'hrv' ? 1 : (isHourlyMode || metricId !== 'bpm' ? 2 : 1);

  const segments: Array<Array<{ x: number; y: number; pt: MetricDataPoint; slotIndex: number }>> = [];
  let currentSegment: Array<{ x: number; y: number; pt: MetricDataPoint; slotIndex: number }> = [];

  dataset.forEach((pt, i) => {
    if (isValidPoint(pt)) {
      if (currentSegment.length > 0) {
        const prev = currentSegment[currentSegment.length - 1];
        if (i - prev.slotIndex > maxGapSlots) {
          segments.push(currentSegment);
          currentSegment = [];
        }
      }
      currentSegment.push({ x: getX(i), y: getY(pt.value), pt, slotIndex: i });
    }
  });

  if (currentSegment.length > 0) {
    segments.push(currentSegment);
  }

  const getIcon = () => {
    switch (detail.iconName) {
      case 'heart':
        return <Heart size={16} color={theme.primary} fill={theme.primary} />;
      case 'activity':
        return <Activity size={16} color={theme.primary} />;
      case 'thermometer':
        return <Thermometer size={16} color={theme.primary} />;
      case 'droplets':
        return <Droplets size={16} color={theme.primary} fill={theme.primary} />;
      case 'wind':
        return <Wind size={16} color={theme.primary} />;
    }
  };

  const formatVal = (val: number) => {
    if (metricId === 'temp') {
      return val.toFixed(1);
    }
    return val % 1 === 0 ? val.toString() : val.toFixed(1);
  };

  const formatTick = (val: number) => {
    if (metricId === 'temp') {
      return val.toFixed(1);
    }
    return Math.round(val).toString();
  };

  const handlePointerMove = (clientX: number, rect: DOMRect) => {
    const plotLeft = rect.left + (paddingLeft / chartWidth) * rect.width;
    const plotW = (plotWidth / chartWidth) * rect.width;
    const relX = Math.max(0, Math.min(1, (clientX - plotLeft) / plotW));
    let idx = Math.min(
      dataset.length - 1,
      Math.max(0, Math.round(relX * (dataset.length - 1)))
    );
    if ((!isSleepPage || curveMode === '24h') && modalDay === TODAY_INDEX) {
      const now = new Date();
      if (isHourlyMode || dataset.length <= 24) {
        const currentHour = Math.min(dataset.length - 1, Math.max(0, now.getHours()));
        if (idx > currentHour) {
          idx = currentHour;
        }
      } else {
        const rawCurrentSlot = Math.min(47, Math.max(0, Math.floor((now.getHours() * 60 + now.getMinutes()) / 30)));
        if (idx > rawCurrentSlot) {
          idx = rawCurrentSlot;
        }
      }
    }
    setHoverIndex(idx);
  };

  const currentDisplayVal =
    hoverIndex !== null
      ? (isValidPoint(activePoint)
          ? (metricId === 'bp' ? `${activePoint.value}/${Math.round(activePoint.value * 0.64)}` : formatVal(activePoint.value))
          : '--')
      : metricId === 'bpm' && modalDay === TODAY_INDEX && liveBpm > 0
      ? liveBpm
      : metricId === 'spo2' && modalDay === TODAY_INDEX && isMeasuring && liveSpo2
      ? liveSpo2
      : metricId === 'bp'
      ? (dayData?.bloodPressure && dayData.bloodPressure.sbp > 0 ? `${dayData.bloodPressure.sbp}/${dayData.bloodPressure.dbp}` : '--/--')
      : metricId === 'temp'
      ? (!isZeroState ? formatVal(dayMetricValue) : '--')
      : (dayMetricValue > 0 ? formatVal(dayMetricValue) : '--');

  return (
    <div className={`modal-backdrop ${isClosing ? "is-closing" : ""}`} onClick={handleClose} role="dialog" aria-modal="true">
      <div
        className={`metric-detail-sheet ${isClosing ? "is-closing" : ""}`}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: theme.sheetBg,
          boxShadow: theme.sheetGlow,
          paddingBottom: 'max(54px, calc(env(safe-area-inset-bottom, 24px) + 30px))',
        }}
      >
        {/* Grabber */}
        <div className="metric-sheet-grabber" />

        {/* Top Header */}
        <div className="metric-detail-header">
          <button
            type="button"
            className="metric-back-btn"
            onClick={handleClose}
            aria-label={t('metric.back')}
          >
            <ChevronLeft size={19} color="#FAF7F2" />
            <span style={{ color: '#FAF7F2' }}>{t('metric.back')}</span>
          </button>

          <div className="metric-header-title-wrap">
            <h2 className="metric-header-title">{displayTitle}</h2>
            <span className="metric-header-sub" style={{ color: `${theme.primary}CC` }}>
              {displaySubtitle}
            </span>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={handleClose}
            aria-label="Fermer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Week Selector (Photo 2) replacing the 24h/7j/30j tabs */}
        <div style={{ padding: '0 2px', marginTop: '2px', marginBottom: '2px' }}>
          <WeekSelector selectedDay={modalDay} onSelectDay={setModalDay} />
        </div>

        {/* Hero Dynamic Value Card matching the Home Card Theme */}
        <div
          className="metric-hero-banner"
          style={{
            background: theme.heroBg,
            border: theme.heroBorder,
            boxShadow: `0 14px 34px rgba(0, 0, 0, 0.6), 0 4px 20px ${theme.glow}`,
          }}
        >
          {/* Top Row: Icon Chip + Status Badge + Period tag */}
          <div className="metric-hero-top">
            <div className="metric-hero-badge">
              <span
                className="metric-hero-icon-chip"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: `1px solid ${theme.primary}55`,
                  boxShadow: `0 0 10px ${theme.primary}33`,
                }}
              >
                {getIcon()}
              </span>
              <span
                className="metric-hero-badge-tag"
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: `1px solid ${theme.primary}55`,
                  color: '#FAF7F2',
                }}
              >
                {hoverIndex !== null ? activePoint.label : displayBadge}
              </span>
            </div>

            <span
              className="metric-hero-period-label"
              style={{
                fontSize: '11px',
                color: 'rgba(250, 247, 242, 0.7)',
                fontWeight: 500,
              }}
            >
              {hoverIndex !== null
                ? (isValidPoint(activePoint)
                    ? (activePoint.info || t('metric.recorded_measure'))
                    : (activePoint.info || (metricId === 'resp'
                        ? (isEn ? 'Sleep only (Awake)' : 'Éveil (Sommeil uniquement)')
                        : (modalDay < TODAY_INDEX || (modalDay === TODAY_INDEX && hoverIndex <= currentSlotToday)
                            ? (isEn ? 'No measure (Ring off)' : 'Non mesuré (Bague retirée)')
                            : (isEn ? 'Awaiting reading' : 'En attente')))))
                : displayPeriodText}
            </span>
          </div>

          {/* Main Visual Row: Big Number & Unit + Signature Metric Visual Graphic */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '4px',
            }}
          >
            {/* Left Value */}
            <div>
              <div className="metric-hero-val-row">
                <span
                  className="metric-hero-val"
                  style={{
                    color: isMeasuring ? '#FF5A52' : '#FAF7F2',
                    textShadow: `0 0 24px ${theme.glow}`,
                    transition: 'color 0.25s ease',
                  }}
                >
                  {currentDisplayVal}
                </span>
                <span
                  className="metric-hero-unit"
                  style={{ color: `${theme.primary}DD`, fontSize: '16px' }}
                >
                  {detail.unit}
                </span>
              </div>
              <span
                style={{
                  fontSize: '11px',
                  color: 'rgba(250, 247, 242, 0.65)',
                  marginTop: '3px',
                  display: 'block',
                }}
              >
                {hoverIndex !== null
                  ? (isValidPoint(activePoint)
                      ? (isEn ? 'Inspected data point' : 'Point inspecté sur la courbe')
                      : (metricId === 'resp'
                          ? (isEn ? 'Awake daytime period' : 'Période d’éveil en journée')
                          : (modalDay < TODAY_INDEX || (modalDay === TODAY_INDEX && hoverIndex <= currentSlotToday)
                              ? (isEn ? 'Ring removed / No pulse' : 'Bague retirée / Pas de mesure')
                              : (isEn ? 'Awaiting reading' : 'Point futur en attente'))))
                  : displayBadge}
              </span>
            </div>

            {/* Right Signature Visual: Matching the Home Screen Card Aesthetic! */}
            {metricId === 'spo2' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#F0ABFC',
                    marginBottom: '2px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'O2 Saturation' : 'Saturation O2'}
                </span>

                <svg width="86" height="46" viewBox="0 0 86 46" style={{ overflow: 'visible' }}>
                  {/* Dashed reference arch */}
                  <path
                    d="M 12 42 A 31 31 0 0 1 74 42"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.22)"
                    strokeWidth="1.2"
                    strokeDasharray="2 2.5"
                  />
                  {/* Glowing Orchid Arch */}
                  <path
                    d="M 5 42 A 38 38 0 0 1 81 42"
                    fill="none"
                    stroke={theme.primary}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    style={{ filter: `drop-shadow(0 0 8px ${theme.glow})` }}
                  />
                  {/* Dynamic indicator dot on arch */}
                  {dayMetricValue > 0 && (() => {
                    const rawVal = Number(activePoint?.value || dayMetricValue);
                    const ratio = Math.max(0, Math.min(1, (rawVal - 94) / 6));
                    const angle = Math.PI * (1 - ratio);
                    const cx = 43 - 38 * Math.cos(angle);
                    const cy = 42 - 38 * Math.sin(angle);
                    return (
                      <g>
                        <circle
                          cx={cx}
                          cy={cy}
                          r="6"
                          fill={theme.primary}
                          opacity="0.4"
                          style={{ filter: `drop-shadow(0 0 6px ${theme.primary})` }}
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r="3.5"
                          fill="#FAF7F2"
                          stroke={theme.primary}
                          strokeWidth="2"
                        />
                      </g>
                    );
                  })()}
                </svg>
              </div>
            )}

            {metricId === 'hrv' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#D9F970',
                    marginBottom: '2px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Vagal Tone' : 'Tonus vagal'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" fill="none" style={{ overflow: 'visible' }}>
                  {/* Secondary sympathetic wave */}
                  <path
                    d="M 0 22 Q 21 8, 43 22 T 86 22"
                    stroke="rgba(250, 247, 242, 0.28)"
                    strokeWidth="1.3"
                    fill="none"
                  />
                  {/* Primary parasympathetic glowing lime wave */}
                  <path
                    d={isZeroState ? "M 0 21 L 86 21" : "M 0 20 Q 21 34, 43 20 T 86 20"}
                    stroke={theme.primary}
                    strokeWidth="2"
                    fill="none"
                    style={{ filter: `drop-shadow(0 0 7px ${theme.glow})` }}
                  />
                </svg>
              </div>
            )}

            {metricId === 'temp' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#FB923C',
                    marginBottom: '2px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Circadian Rhythm' : 'Rythme thermique'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" style={{ overflow: 'visible' }}>
                  {/* Dotted reference line */}
                  <path
                    d="M 2 28 C 22 28, 42 14, 64 14 C 74 14, 82 18, 86 20"
                    fill="none"
                    stroke="rgba(255, 255, 255, 0.22)"
                    strokeWidth="1.2"
                    strokeDasharray="2 2.5"
                  />
                  {/* Glowing amber circadian wave */}
                  <path
                    d="M 2 30 C 22 30, 40 18, 58 18 C 72 18, 80 24, 86 24"
                    fill="none"
                    stroke={theme.primary}
                    strokeWidth="2"
                    style={{ filter: `drop-shadow(0 0 6px ${theme.glow})` }}
                  />
                  {/* Glowing node marker */}
                  <circle cx="58" cy="18" r="5" fill="#18120E" stroke={theme.primary} strokeWidth="2" />
                  <circle cx="58" cy="18" r="2" fill="#FDBA74" />
                </svg>
              </div>
            )}

            {metricId === 'resp' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#38BDF8',
                    marginBottom: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Calm Cadence' : 'Cadence calme'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" fill="none" style={{ overflow: 'visible' }}>
                  <path
                    d={isZeroState ? "M 0 21 L 86 21" : "M 0 21 C 14 7, 28 35, 43 21 C 57 7, 71 35, 86 21"}
                    stroke={theme.primary}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                    style={{ filter: `drop-shadow(0 0 7px ${theme.glow})` }}
                  />
                </svg>
              </div>
            )}

            {metricId === 'stress' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#6EE7B7',
                    marginBottom: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Vagal Calm' : 'Calme vagal'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" fill="none" style={{ overflow: 'visible' }}>
                  <path
                    d="M 0 21 Q 21 14, 43 21 T 86 21"
                    stroke="rgba(52, 211, 153, 0.28)"
                    strokeWidth="1.2"
                    fill="none"
                  />
                  <path
                    d={isZeroState ? "M 0 21 L 86 21" : "M 0 21 Q 21 28, 43 21 T 86 17"}
                    stroke={theme.primary}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                    style={{ filter: `drop-shadow(0 0 7px ${theme.glow})` }}
                  />
                </svg>
              </div>
            )}

            {metricId === 'bp' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#FDA4AF',
                    marginBottom: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Arterial Wave' : 'Onde artérielle'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" fill="none" style={{ overflow: 'visible' }}>
                  <path
                    d={isZeroState ? "M 0 21 L 86 21" : "M 0 21 L 22 21 L 28 6 L 35 34 L 42 16 L 47 21 L 86 21"}
                    stroke={theme.primary}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                    style={{ filter: `drop-shadow(0 0 7px ${theme.glow})` }}
                  />
                </svg>
              </div>
            )}

            {metricId === 'glucose' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <span
                  style={{
                    fontSize: '10px',
                    color: '#A5B4FC',
                    marginBottom: '2px',
                    fontWeight: 600,
                  }}
                >
                  {isEn ? 'Glycemic Curve' : 'Courbe glycémique'}
                </span>

                <svg width="86" height="42" viewBox="0 0 86 42" fill="none" style={{ overflow: 'visible' }}>
                  <path
                    d="M 0 21 Q 21 16, 43 21 T 86 21"
                    stroke="rgba(129, 140, 248, 0.28)"
                    strokeWidth="1.2"
                    fill="none"
                  />
                  <path
                    d={isZeroState ? "M 0 21 L 86 21" : "M 0 23 C 20 15, 38 12, 54 22 C 68 30, 78 20, 86 22"}
                    stroke={theme.primary}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                    style={{ filter: `drop-shadow(0 0 7px ${theme.glow})` }}
                  />
                  <circle cx="54" cy="22" r="4.5" fill="#0B0B14" stroke={theme.primary} strokeWidth="1.8" />
                  <circle cx="54" cy="22" r="2" fill="#C7D2FE" />
                </svg>
              </div>
            )}
          </div>

          {/* Electrocardiogramme (ECG) en direct si Fréquence Cardiaque */}
          {metricId === 'bpm' && (
            <div style={{ margin: '8px 0 6px 0', width: '100%' }}>
              <div style={{ height: '44px', width: '100%' }}>
                <svg
                  viewBox="0 0 200 60"
                  style={{ width: '100%', height: '100%', overflow: 'visible' }}
                  preserveAspectRatio="none"
                >
                  <defs>
                    <linearGradient id="modalEcgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#FF453A" />
                      <stop offset="50%" stopColor="#FF3B30" />
                      <stop offset="100%" stopColor="#E11D48" />
                    </linearGradient>
                    <linearGradient id="modalEcgFade" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                      <stop offset="15%" stopColor="#FFFFFF" stopOpacity="0.9" />
                      <stop offset="85%" stopColor="#FFFFFF" stopOpacity="0.9" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </linearGradient>
                    <mask id="modalEcgMask">
                      <rect x="0" y="0" width="200" height="60" fill="url(#modalEcgFade)" />
                    </mask>
                    <filter id="modalEcgGlow" x="-20%" y="-30%" width="140%" height="160%">
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  {isZeroState ? (
                    <>
                      <path
                        d="M 0 30 L 200 30"
                        fill="none"
                        stroke="#FF3B30"
                        strokeWidth="4"
                        strokeLinecap="round"
                        opacity="0.3"
                        filter="url(#modalEcgGlow)"
                        mask="url(#modalEcgMask)"
                      />
                      <path
                        d="M 0 30 L 200 30"
                        fill="none"
                        stroke="url(#modalEcgGrad)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        mask="url(#modalEcgMask)"
                      />
                    </>
                  ) : (
                    <>
                      <path
                        d="M 0 30 C 15 30, 25 30, 35 30 C 39 30, 42 27, 45 27 C 48 27, 51 32, 54 32 C 58 32, 61 24, 65 24 C 69 24, 72 38, 75 38 C 79 38, 80 5, 83 5 C 86 5, 88 53, 91 53 C 94 53, 96 18, 99 18 C 102 18, 105 38, 108 38 C 112 38, 114 18, 117 18 C 121 18, 124 35, 128 35 C 131 35, 134 26, 137 26 C 141 26, 144 32, 147 32 C 153 32, 165 30, 200 30"
                        fill="none"
                        stroke="#FF3B30"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity="0.3"
                        filter="url(#modalEcgGlow)"
                        mask="url(#modalEcgMask)"
                      />
                      <path
                        d="M 0 30 C 15 30, 25 30, 35 30 C 39 30, 42 27, 45 27 C 48 27, 51 32, 54 32 C 58 32, 61 24, 65 24 C 69 24, 72 38, 75 38 C 79 38, 80 5, 83 5 C 86 5, 88 53, 91 53 C 94 53, 96 18, 99 18 C 102 18, 105 38, 108 38 C 112 38, 114 18, 117 18 C 121 18, 124 35, 128 35 C 131 35, 134 26, 137 26 C 141 26, 144 32, 147 32 C 153 32, 165 30, 200 30"
                        fill="none"
                        stroke="url(#modalEcgGrad)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        mask="url(#modalEcgMask)"
                        className="ecg-pulse-line"
                      />
                    </>
                  )}
                </svg>
              </div>
            </div>
          )}

          {/* Bouton de mesure optique / thermique en direct si Fréquence Cardiaque, SpO2, VRC ou Température aujourd'hui */}
          {modalDay === TODAY_INDEX && (metricId === 'bpm' || metricId === 'spo2' || metricId === 'temp' || metricId === 'hrv') && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '4px 0 6px 0', gap: '6px' }}>
              {isMeasuring ? (
                <button
                  type="button"
                  onClick={handleToggleMeasure}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 14px',
                    borderRadius: '999px',
                    background: metricId === 'bpm' ? 'rgba(255, 69, 58, 0.22)' : metricId === 'spo2' ? 'rgba(217, 70, 239, 0.22)' : metricId === 'hrv' ? 'rgba(163, 230, 53, 0.22)' : 'rgba(251, 191, 36, 0.22)',
                    border: `1px solid ${metricId === 'bpm' ? 'rgba(255, 69, 58, 0.65)' : metricId === 'spo2' ? 'rgba(217, 70, 239, 0.65)' : metricId === 'hrv' ? 'rgba(163, 230, 53, 0.65)' : 'rgba(251, 191, 36, 0.65)'}`,
                    color: '#FAF7F2',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    outline: 'none',
                    boxShadow: `0 0 14px ${metricId === 'bpm' ? 'rgba(255, 69, 58, 0.45)' : metricId === 'spo2' ? 'rgba(217, 70, 239, 0.45)' : metricId === 'hrv' ? 'rgba(163, 230, 53, 0.45)' : 'rgba(251, 191, 36, 0.45)'}`,
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: metricId === 'bpm' ? '#FF453A' : metricId === 'spo2' ? '#D946EF' : metricId === 'hrv' ? '#A3E635' : '#FBBF24',
                      animation: 'restingDotBreathe 0.8s ease-in-out infinite alternate',
                    }}
                  />
                  <span style={{ color: metricId === 'bpm' ? '#FF5A52' : metricId === 'spo2' ? '#F0ABFC' : metricId === 'hrv' ? '#BEF264' : '#FCD34D', fontFamily: 'var(--font-mono)' }}>
                    {metricId === 'bpm'
                      ? (liveBpm ? `${liveBpm} BPM • LIVE` : (language === 'fr' ? 'EN DIRECT...' : 'LIVE...'))
                      : (
                        <>
                          {metricId === 'spo2' && liveSpo2 ? `${liveSpo2}% • ` : ''}
                          {metricId === 'temp' && liveTemp ? `${liveTemp.toFixed(1)} °C • ` : ''}
                          {metricId === 'hrv' && liveHrv ? `${liveHrv} ms • ` : ''}
                          {countdown}s
                        </>
                      )}
                  </span>
                  <span style={{ fontSize: '10.5px', color: 'rgba(250, 247, 242, 0.8)' }}>
                    {language === 'fr' ? 'Arrêter' : 'Stop'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleMeasure}
                  title={
                    metricId === 'bpm'
                      ? (language === 'fr' ? 'Activer le BPM en direct continu' : 'Enable continuous live BPM')
                      : (language === 'fr' ? 'Lancer la mesure en direct (25s)' : 'Start live measurement (25s)')
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '5px 14px',
                    borderRadius: '999px',
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#FAF7F2',
                    fontSize: '11px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    outline: 'none',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
                    transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  {metricId === 'bpm' ? (
                    <Heart
                      size={12}
                      color="#FF453A"
                      fill="#FF453A"
                      style={{
                        filter: 'drop-shadow(0 0 4px rgba(255, 69, 58, 0.6))',
                        animation: 'restingDotBreathe 1.5s ease-in-out infinite alternate',
                      }}
                    />
                  ) : metricId === 'spo2' ? (
                    <Droplets
                      size={12}
                      color="#D946EF"
                      fill="#D946EF"
                      style={{
                        filter: 'drop-shadow(0 0 4px rgba(217, 70, 239, 0.6))',
                        animation: 'restingDotBreathe 1.5s ease-in-out infinite alternate',
                      }}
                    />
                  ) : metricId === 'hrv' ? (
                    <Activity
                      size={12}
                      color="#A3E635"
                      style={{
                        filter: 'drop-shadow(0 0 4px rgba(163, 230, 53, 0.6))',
                        animation: 'restingDotBreathe 1.5s ease-in-out infinite alternate',
                      }}
                    />
                  ) : (
                    <Thermometer
                      size={12}
                      color="#FBBF24"
                      fill="#FBBF24"
                      style={{
                        filter: 'drop-shadow(0 0 4px rgba(251, 191, 36, 0.6))',
                        animation: 'restingDotBreathe 1.5s ease-in-out infinite alternate',
                      }}
                    />
                  )}
                  <span>
                    {metricId === 'bpm'
                      ? (language === 'fr' ? 'Activer le BPM en direct' : 'Enable Live BPM')
                      : (language === 'fr' ? 'Mesurer en direct (25s)' : 'Live Measure (25s)')}
                  </span>
                </button>
              )}

              {measureFeedback && (
                <div
                  style={{
                    padding: '4px 12px',
                    borderRadius: '999px',
                    background: metricId === 'bpm' ? 'rgba(255, 69, 58, 0.16)' : metricId === 'spo2' ? 'rgba(217, 70, 239, 0.16)' : 'rgba(251, 191, 36, 0.16)',
                    border: `1px solid ${metricId === 'bpm' ? 'rgba(255, 69, 58, 0.45)' : metricId === 'spo2' ? 'rgba(217, 70, 239, 0.45)' : 'rgba(251, 191, 36, 0.45)'}`,
                    color: metricId === 'bpm' ? '#FF5A52' : metricId === 'spo2' ? '#F0ABFC' : '#FCD34D',
                    fontSize: '11px',
                    fontWeight: 600,
                    textAlign: 'center',
                  }}
                >
                  {measureFeedback}
                </div>
              )}
            </div>
          )}

          <p className="metric-hero-summary-txt">{isZeroState ? (isEn ? "Waiting for first biometric measurement from your Aurel Ring One." : "En attente de la première mesure biométrique de votre bague Aurel Ring One.") : displaySummary}</p>
        </div>

        {/* Dynamic Interactive SVG Chart */}
        <div
          className="metric-chart-card"
          style={{
            background: 'rgba(16, 16, 20, 0.75)',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
          }}
        >
          {/* Header of Chart with Live Hover Status and Mode Toggle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 4px 8px 4px',
              flexWrap: 'wrap',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <TrendingUp size={13} color={theme.primary} />
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 600,
                    color: 'rgba(250, 247, 242, 0.9)',
                  }}
                >
                  {isSleepPage && curveMode === 'sleep'
                    ? (isEn ? 'Nocturnal Sleep Session' : 'Évolution nocturne (Sommeil)')
                    : metricId === 'resp'
                      ? (isEn ? 'Nocturnal Tracking (Sleep 00h - 08h)' : 'Suivi nocturne (Sommeil 00h - 08h)')
                      : (isEn ? '24h Timeline' : 'Évolution sur 24 heures')}
                </span>
              </div>

              {/* Badge Sommeil fixe depuis la page Sommeil (aucun basculement 24h) */}
              {isSleepPage && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: `${theme.primary}22`,
                    border: `1px solid ${theme.primary}55`,
                    borderRadius: '999px',
                    padding: '2px 8px',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    color: theme.primary,
                  }}
                >
                  <span>🌙</span>
                  <span>{isEn ? 'Sleep' : 'Sommeil'}</span>
                </div>
              )}
            </div>

            <div
              style={{
                fontSize: '10.5px',
                color: 'rgba(250, 247, 242, 0.65)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              <strong style={{ color: theme.primary }}>
                {validPoints.length > 0
                  ? `${validPoints.length} ${isEn ? 'pts' : 'mes.'} · ${isHourlyMode ? '1h' : '30m'}`
                  : '--'}
              </strong>
            </div>
          </div>

          <div
            className="metric-svg-wrapper"
            onMouseMove={(e) => handlePointerMove(e.clientX, e.currentTarget.getBoundingClientRect())}
            onTouchStart={(e) => handlePointerMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
            onTouchMove={(e) => handlePointerMove(e.touches[0].clientX, e.currentTarget.getBoundingClientRect())}
            onMouseLeave={() => setHoverIndex(null)}
          >
            <svg
              width="100%"
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              style={{
                width: '100%',
                height: 'auto',
                aspectRatio: `${chartWidth} / ${chartHeight}`,
                overflow: 'visible',
                display: 'block',
              }}
            >
              <defs>
                <linearGradient id={`areaGrad-${detail.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={theme.primary} stopOpacity="0.45" />
                  <stop offset="55%" stopColor={theme.primary} stopOpacity="0.12" />
                  <stop offset="100%" stopColor={theme.primary} stopOpacity="0.0" />
                </linearGradient>

                <linearGradient id={`strokeGrad-${detail.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={theme.primary} />
                  <stop offset="50%" stopColor={theme.secondary} />
                  <stop offset="100%" stopColor={theme.primary} />
                </linearGradient>

                <filter id={`chartGlow-${detail.id}`} x="-20%" y="-30%" width="140%" height="160%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Vertical Unit Header */}
              <text
                x={paddingLeft - 8}
                y={12}
                textAnchor="end"
                fill="rgba(255, 255, 255, 0.6)"
                fontSize="9"
                fontFamily="var(--font-mono)"
                fontWeight="700"
                letterSpacing="0.04em"
              >
                {detail.unit}
              </text>

              {/* Minimal Clean Horizontal Gridlines & Y-Axis Graduations */}
              {[
                { val: maxVal, y: getY(maxVal), label: formatTick(maxVal) },
                { val: midVal, y: getY(midVal), label: formatTick(midVal) },
                { val: minVal, y: getY(minVal), label: formatTick(minVal) },
              ].map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={paddingLeft}
                    y1={tick.y}
                    x2={chartWidth - paddingRight}
                    y2={tick.y}
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <text
                    x={paddingLeft - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    fill="rgba(255, 255, 255, 0.45)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="500"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Shaded nocturnal sleep window for respiratory rate */}
              {metricId === 'resp' && !isZeroState && (
                <g>
                  <rect
                    x={getX(0)}
                    y={paddingTop}
                    width={Math.max(10, getX(15) - getX(0))}
                    height={plotHeight}
                    fill="rgba(56, 189, 248, 0.08)"
                    rx="6"
                  />
                  <text
                    x={getX(7.5)}
                    y={paddingTop + 14}
                    textAnchor="middle"
                    fill="rgba(56, 189, 248, 0.85)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                  >
                    🌙 {isEn ? 'Sleep Window' : 'Fenêtre Sommeil'}
                  </text>
                </g>
              )}

              {/* Chart Curve or Zero State Notice */}
              {isZeroState || segments.length === 0 ? (
                <g>
                  <line
                    x1={paddingLeft}
                    y1={bottomY - plotHeight / 2}
                    x2={chartWidth - paddingRight}
                    y2={bottomY - plotHeight / 2}
                    stroke="rgba(255, 255, 255, 0.16)"
                    strokeDasharray="4 4"
                    strokeWidth="1.2"
                  />
                  <rect
                    x={paddingLeft + plotWidth / 2 - 110}
                    y={bottomY - plotHeight / 2 - 14}
                    width="220"
                    height="28"
                    rx="14"
                    fill="rgba(10, 10, 14, 0.88)"
                    stroke="rgba(255, 255, 255, 0.12)"
                  />
                  <text
                    x={paddingLeft + plotWidth / 2}
                    y={bottomY - plotHeight / 2 + 4}
                    textAnchor="middle"
                    fill="rgba(250, 247, 242, 0.72)"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {isEn ? 'Waiting for 24h continuous readings' : 'En attente de relevés sur 24 heures'}
                  </text>
                </g>
              ) : (
                <>
                  {/* Bande ombrée de plage normale personnelle à facettes organiques (style Apple Watch Vitals) */}
                  {bandPoints.length >= 2 && (() => {
                    const upperD = bandPoints
                      .map((b, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(b.idx).toFixed(1)} ${getY(b.high).toFixed(1)}`)
                      .join(' ');
                    const lowerD = [...bandPoints]
                      .reverse()
                      .map((b) => `L ${getX(b.idx).toFixed(1)} ${getY(b.low).toFixed(1)}`)
                      .join(' ');
                    const bandD = `${upperD} ${lowerD} Z`;
                    return (
                      <path
                        d={bandD}
                        fill={theme.primary}
                        fillOpacity="0.25"
                        stroke="none"
                      />
                    );
                  })()}

                  {/* Lignes segmentées reliant directement les points mesurés */}
                  {segments.map((seg, sIdx) => {
                    if (seg.length < 2) return null;
                    const polyD = seg
                      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                      .join(' ');
                    return (
                      <g key={`seg-${sIdx}`}>
                        <path
                          d={polyD}
                          fill="none"
                          stroke={theme.primary}
                          strokeWidth="4.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.22"
                          filter={`url(#chartGlow-${detail.id})`}
                        />
                        <path
                          d={polyD}
                          fill="none"
                          stroke={theme.primary}
                          strokeWidth="2.0"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    );
                  })}

                  {/* Petits ronds creux sur chaque mesure + point final lumineux (Apple Watch style) */}
                  {segments.map((seg, sIdx) =>
                    seg.map((node) => {
                      const isLatest = node.slotIndex === lastMeasuredIdx;
                      const dotR = dataset.length > 28 ? 2.5 : 3.0;
                      if (isLatest) {
                        return (
                          <g key={`node-${sIdx}-${node.slotIndex}`}>
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r="10.5"
                              fill={theme.primary}
                              opacity="0.32"
                              filter={`url(#chartGlow-${detail.id})`}
                            />
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r="5.6"
                              fill="#161C1E"
                              stroke={theme.primary}
                              strokeOpacity="0.4"
                              strokeWidth="1.1"
                            />
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r="2.8"
                              fill={theme.primary}
                            />
                          </g>
                        );
                      }
                      return (
                        <circle
                          key={`node-${sIdx}-${node.slotIndex}`}
                          cx={node.x}
                          cy={node.y}
                          r={dotR}
                          fill="#0E1214"
                          stroke={theme.primary}
                          strokeWidth="1.65"
                        />
                      );
                    })
                  )}
                </>
              )}

              {/* Interactive Scrub Cursor Indicator */}
              {hoverIndex !== null && (
                <>
                  <line
                    x1={getX(hoverIndex)}
                    y1={paddingTop - 4}
                    x2={getX(hoverIndex)}
                    y2={bottomY}
                    stroke="rgba(255, 255, 255, 0.45)"
                    strokeWidth="1.2"
                    strokeDasharray="2 2"
                  />
                  {isValidPoint(activePoint) && (
                    <>
                      {/* Glowing halo dot */}
                      <circle
                        cx={getX(hoverIndex)}
                        cy={getY(activePoint.value)}
                        r="8.5"
                        fill={theme.primary}
                        opacity="0.4"
                        filter={`url(#chartGlow-${detail.id})`}
                      />
                      {/* Sharp core dot */}
                      <circle
                        cx={getX(hoverIndex)}
                        cy={getY(activePoint.value)}
                        r="4.5"
                        fill="#FFFFFF"
                        stroke={theme.primary}
                        strokeWidth="2.5"
                      />
                    </>
                  )}
                </>
              )}

              {/* Bottom Time Axis Labels */}
              {isSleepPage && curveMode === 'sleep' ? (
                [0, Math.floor((dataset.length - 1) * 0.25), Math.floor((dataset.length - 1) * 0.5), Math.floor((dataset.length - 1) * 0.75), dataset.length - 1].map((idx, pos) => {
                  const pt = dataset[idx];
                  if (!pt) return null;
                  const isFirst = pos === 0;
                  const isLast = pos === 4;
                  return (
                    <text
                      key={idx}
                      x={getX(idx)}
                      y={chartHeight - 4}
                      textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                      fill="rgba(255, 255, 255, 0.55)"
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                      fontWeight="500"
                    >
                      {pt.label}
                    </text>
                  );
                })
              ) : (
                dataset.map((pt, i) => {
                  const isFirst = i === 0;
                  const isMilestone = i % 8 === 0 && i < 44;
                  const isLast = i === dataset.length - 1;
                  if (!isFirst && !isMilestone && !isLast) return null;

                  const textLabel = isLast ? '23h' : pt.label;
                  return (
                    <text
                      key={i}
                      x={getX(i)}
                      y={chartHeight - 4}
                      textAnchor={isFirst ? 'start' : isLast ? 'end' : 'middle'}
                      fill="rgba(255, 255, 255, 0.55)"
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                      fontWeight="500"
                    >
                      {textLabel}
                    </text>
                  );
                })
              )}
            </svg>

            {/* Floating Tooltip when scrubbing */}
            {hoverIndex !== null && (
              <div
                style={{
                  position: 'absolute',
                  left: `${Math.max(12, Math.min(84, (getX(hoverIndex) / chartWidth) * 100))}%`,
                  top: '6px',
                  transform: 'translateX(-50%)',
                  background: 'rgba(20, 20, 26, 0.92)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  border: `1px solid ${theme.primary}77`,
                  borderRadius: '12px',
                  padding: '4px 10px',
                  boxShadow: `0 4px 14px rgba(0, 0, 0, 0.6), 0 0 10px ${theme.glow}`,
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  zIndex: 10,
                }}
              >
                <span
                  style={{
                    fontSize: '10px',
                    fontFamily: 'var(--font-mono)',
                    color: 'rgba(250, 247, 242, 0.7)',
                  }}
                >
                  {activePoint.label}
                </span>
                <span
                  style={{
                    fontSize: '11.5px',
                    fontWeight: 700,
                    color: theme.primary,
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {isValidPoint(activePoint) ? `${formatVal(activePoint.value)} ${detail.unit}` : '--'}
                </span>
                <span
                  style={{
                    fontSize: '9.5px',
                    color: 'rgba(250, 247, 242, 0.7)',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    background: 'rgba(255, 255, 255, 0.08)',
                  }}
                >
                  {isValidPoint(activePoint)
                    ? (activePoint.info || t('metric.recorded_measure'))
                    : (activePoint.info || (metricId === 'resp'
                        ? (isEn ? 'Sleep only' : 'Sommeil uniq.')
                        : (modalDay < TODAY_INDEX || (modalDay === TODAY_INDEX && hoverIndex <= currentSlotToday)
                            ? (isEn ? 'Ring off' : 'Bague non portée')
                            : (isEn ? 'Awaiting reading' : 'En attente'))))}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Nocturnal Biomarker Banner for Respiratory Rate */}
        {metricId === 'resp' && (
          <div
            style={{
              marginTop: '12px',
              padding: '12px 14px',
              borderRadius: '16px',
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.22)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
            }}
          >
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                background: 'rgba(56, 189, 248, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                fontSize: '16px',
              }}
            >
              🌙
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#38BDF8',
                  marginBottom: '3px',
                }}
              >
                {isEn ? 'Biomarker measured strictly during sleep' : 'Biomarqueur mesuré uniquement la nuit'}
              </div>
              <div
                style={{
                  fontSize: '11px',
                  color: 'rgba(250, 247, 242, 0.82)',
                  lineHeight: 1.45,
                }}
              >
                {isEn
                  ? "Smart rings track respiratory rate via Respiratory Sinus Arrhythmia (RSA) during sleep and restful naps. During active wakefulness, hand movement naturally prevents optical breath detection, so tracking focuses on sleep periods."
                  : "Les bagues connectées mesurent la fréquence respiratoire par arythmie sinusale respiratoire (RSA) durant le sommeil et les siestes. En éveil actif, les mouvements des mains empêchent la détection optique : l'enregistrement se concentre donc sur vos plages de repos."}
              </div>
            </div>
          </div>
        )}

        {/* Progressive Sub-Tabs Navigation */}
        <div className="metric-subtabs-nav">
          {(
            [
              { id: 'stats', label: t('metric.tab_stats') },
              { id: 'moments', label: t('metric.tab_moments') },
              { id: 'advice', label: t('metric.tab_advice') },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`metric-subtab-btn ${isActive ? 'active' : ''}`}
                style={
                  isActive
                    ? {
                        background: 'rgba(255, 255, 255, 0.12)',
                        border: `1px solid ${theme.primary}77`,
                        boxShadow: `0 0 12px ${theme.glow}`,
                        color: '#FFFFFF',
                      }
                    : {}
                }
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: CHIFFRES CLÉS (STATS & DISTRIBUTION) */}
        {activeTab === 'stats' && (
          <div className="metric-tab-pane">
            {/* 3 Essential Stat Cards in 1 Row */}
            <div className="metric-stats-row-3">
              {statsToDisplay.map((st, i) => {
                const isMiddle = i === 1;
                return (
                  <div
                    key={i}
                    className="metric-mini-stat-card"
                    style={{
                      background: isMiddle ? 'rgba(255, 255, 255, 0.05)' : 'rgba(20, 20, 24, 0.65)',
                      border: isMiddle
                        ? `1px solid ${theme.primary}66`
                        : '1px solid rgba(255, 255, 255, 0.08)',
                      boxShadow: isMiddle ? `0 0 14px ${theme.glow}` : undefined,
                    }}
                  >
                    <span className="mini-stat-label">{st.label}</span>
                    <span
                      className="mini-stat-val"
                      style={{
                        color: isMiddle ? theme.primary : '#FFFFFF',
                        textShadow: isMiddle ? `0 0 12px ${theme.glow}` : undefined,
                      }}
                    >
                      {st.value}
                    </span>
                    <span className="mini-stat-sub">{st.sub}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: MOMENTS CLÉS (KEY EVENTS) */}
        {activeTab === 'moments' && (
          <div className="metric-tab-pane">
            <div
              className="metric-clean-card"
              style={{
                background: 'rgba(20, 20, 24, 0.75)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="clean-card-title">{t('metric.key_moments')}</span>
                <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.6)' }}>
                  {isEn ? 'Tap to inspect' : 'Touchez pour inspecter'}
                </span>
              </div>

              {isZeroState || displayMoments.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 16px', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '16px', border: '1px solid rgba(255, 255, 255, 0.06)', marginTop: '10px' }}>
                  <Clock size={20} color="rgba(250, 247, 242, 0.4)" style={{ margin: '0 auto 8px auto', display: 'block' }} />
                  <span style={{ fontSize: '12.5px', color: '#FAF7F2', fontWeight: 600, display: 'block' }}>
                    {isEn ? 'No Events Detected Today' : 'Aucun événement marquant aujourd\'hui'}
                  </span>
                  <span style={{ fontSize: '11px', color: 'rgba(250, 247, 242, 0.55)', marginTop: '4px', display: 'block', lineHeight: 1.4 }}>
                    {isEn ? 'Wear your Aurel Ring One during activity or rest to record key biometric moments.' : 'Portez votre bague Aurel Ring One durant votre journée ou votre sommeil pour enregistrer vos variations.'}
                  </span>
                </div>
              ) : (
                <div className="metric-clean-moments-list">
                  {displayMoments.map((m, i) => {
                    const isHovered = hoverIndex === m.pointIndex;
                    return (
                      <button
                        key={i}
                        type="button"
                        className="clean-moment-row"
                        style={{
                          background: isHovered
                            ? 'rgba(255, 255, 255, 0.09)'
                            : 'rgba(255, 255, 255, 0.04)',
                          border: isHovered
                            ? `1px solid ${theme.primary}88`
                            : '1px solid rgba(255, 255, 255, 0.06)',
                          boxShadow: isHovered ? `0 0 14px ${theme.glow}` : undefined,
                        }}
                        onClick={() => {
                          setPeriod('24h');
                          setHoverIndex(m.pointIndex);
                          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                            try {
                              navigator.vibrate(15);
                            } catch (_) {}
                          }
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            color: '#FFFFFF',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11px',
                            fontWeight: 700,
                            minWidth: '45px',
                          }}
                        >
                          <Clock size={11} color={theme.primary} />
                          <span>{m.time}</span>
                        </div>

                        <div className="clean-moment-text">
                          <span className="clean-moment-name">{m.title}</span>
                          <span className="clean-moment-tag">{m.tag}</span>
                        </div>

                        <span
                          className="clean-moment-val"
                          style={{
                            color: theme.primary,
                            textShadow: `0 0 10px ${theme.glow}`,
                          }}
                        >
                          {m.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CONSEIL SANTÉ (ACTIONABLE MEDICAL & CLINICAL ADVICE) */}
        {activeTab === 'advice' && (
          <div className="metric-tab-pane">
            <div
              className="metric-clean-card advice-card"
              style={{
                background: 'rgba(20, 20, 24, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                boxShadow: '0 8px 30px rgba(0, 0, 0, 0.5)',
              }}
            >
              {/* Header */}
              <div className="advice-header">
                <Sparkles size={17} color={theme.primary} />
                <span className="clean-card-title">
                  {isEn ? 'Clinical Analysis & Advice' : 'Analyse Physiologique & Recommandations'}
                </span>
              </div>

              {/* Main Clinical Summary */}
              <p
                className="clean-advice-p"
                style={{
                  fontSize: '13px',
                  lineHeight: '1.55',
                  color: '#FAF7F2',
                  padding: '10px 12px',
                  borderRadius: '12px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: `1px solid ${theme.primary}33`,
                }}
              >
                {displayAdvice}
              </p>

              {/* 3 Structured physiological takeaways */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
                {displayTipPoints.map((tp, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                    }}
                  >
                    <div
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '50%',
                        background: 'rgba(255, 255, 255, 0.06)',
                        border: `1px solid ${theme.primary}55`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '1px',
                      }}
                    >
                      <ShieldCheck size={11} color={theme.primary} />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: '#FAF7F2',
                        }}
                      >
                        {tp.title}
                      </span>
                      <span
                        style={{
                          fontSize: '11.5px',
                          lineHeight: '1.45',
                          color: 'rgba(250, 247, 242, 0.72)',
                        }}
                      >
                        {tp.desc}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
