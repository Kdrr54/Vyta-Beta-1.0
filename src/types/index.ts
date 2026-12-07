export type TabType = 'health' | 'sleep' | 'nutrition' | 'cycle' | 'fit' | 'covyta';
export type AppTheme = 'dark' | 'ceramic' | 'alpine';
export type CoachingPersona = 'analyst' | 'commander' | 'guardian';
export type RingFinish = 'champagne' | 'gunmetal' | 'silver' | 'rose';
export type BiologicalSex = 'femme' | 'homme';
export type PrimaryGoal = 'sleep' | 'recovery' | 'sport' | 'stress';
export type SleepStage = 'awake' | 'rem' | 'light' | 'deep';

export interface Pt {
  x: number;
  y: number;
}

export interface UserProfile {
  firstName: string;
  age: number;
  heightCm: number;
  weightKg: number;
  sex: BiologicalSex;
  primaryGoal?: PrimaryGoal;
}

export interface HypnogramBlock {
  stage: SleepStage;
  startMin: number;
  durationMin: number;
}

export interface SleepSummary {
  score: number;
  deepMin: number;
  remMin: number;
  lightMin: number;
  awakeMin: number;
  startMin?: number;
  endMin?: number;
}

export interface NapRecord {
  id: string;
  startMin: number; // Minute dans la journée (0-1439, ex: 850 pour 14h10)
  endMin: number;   // Minute dans la journée (ex: 885 pour 14h45)
  durationMin: number; // Durée en minutes (ex: 35)
  deepMin: number;
  lightMin: number;
  remMin?: number;
  score: number;       // Score de récupération (ex: 85/100)
  energyBonus: number; // Gain en % de Body Energy (ex: +8%)
  source: 'ring' | 'manual';
  napType?: 'power' | 'restful' | 'cycle' | 'custom';
}

export interface DayMetrics {
  score: number;
  pillars: { sleep: number; recovery: number; activity: number };
  steps: number;
  /** 24 relevés horaires réels (00h -> 23h) issus des blocs 15 min 0x43 ou variations en direct. */
  stepsHourly?: number[];
  distanceKm: number;
  activeKcal: number;
  bodyEnergy: number;
  bodyEnergyWake: number;
  bodyEnergyBedtime: number;
  bpm: number;
  restingBpm: number;
  minBpm?: number;
  maxBpm?: number;
  /** 48 releves reels de la bague, un par demi-heure (00:00 -> 23:30). 0 = pas de mesure. */
  hrLog?: number[];
  hrv: number;
  hrvLog?: number[];
  hrvBaseline: number;
  tempDelta: number;
  skinTemp?: number;
  tempLog?: number[];
  spo2: number;
  spo2Min?: number;
  spo2Max?: number;
  spo2Log?: number[];
  anomaly: { tempDelta: number; hrvDelta: number; detectedAtTs?: number } | null;
  sleep: SleepSummary;
  naps?: NapRecord[];
  stress?: number;
  stressAvg?: number;
  stressMin?: number;
  stressMax?: number;
  stressLog?: number[];
  stressLevel?: string;
  bloodPressure?: { sbp: number; dbp: number };
  glucose?: { valueMmol: number; stabilityScore: number };
  resp?: number;
}

export type SensorIntervalOption = '15min' | '30min' | '1h' | '2h' | 'pause';

export interface SensorIntervals {
  heartRate: SensorIntervalOption;
  hrv: SensorIntervalOption;
  spo2: SensorIntervalOption;
  temperature: SensorIntervalOption;
  stress: SensorIntervalOption;
  bloodPressure: SensorIntervalOption;
  glucose: SensorIntervalOption;
  respiratory: SensorIntervalOption;
}

export interface FinishOption {
  id: RingFinish;
  label: string;
  swatch: string;
  tint: string | null;
  imgFilter: string;
}

export interface RingDevice {
  batteryRing: number;
  batteryCase: number;
  bluetooth: string;
  firmware: string;
  serial: string;
  macAddress?: string;
  ringSize: number;
  isConnected?: boolean;
  isCharging?: boolean;
  aurelCareActive?: boolean;
  aurelCareExpires?: string;
  sensorIntervals?: SensorIntervals;
  wearCalibrationScore?: number;
  wearCalibrationDate?: string;
}
