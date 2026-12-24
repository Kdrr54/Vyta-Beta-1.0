import { DayMetrics, UserProfile } from '../types';
import { calculateTargetStrain } from './covytaChatBot';

const PRISM_GEMINI_KEY_STORAGE = 'vyta_gemini_api_key';
export const AUREL_VERTEX_PROXY_URL = 'https://aureliusgenerate-2zcksyfzxq-ew.a.run.app';
const AURELIUS_MEMORY_STORAGE = 'aurelius_user_memory_v1';

interface AureliusMemoryNote {
  date: string;
  text: string;
}

const HEALTH_MEMORY_REGEX =
  /\b(crampe|crampes|douleur|douleurs|mal\s+a[ux]?|blessure|bless[ée]|entorse|tendinite|courbature|d[ée]chirure|claquage|contracture|mollet|genou|dos|cheville|épaule|epaule|nuque|t[êe]te|migraine|fi[èe]vre|grippe|rhume|toux|angine|fatigue|insomnie|stress|anxi[ée]t[ée]|allergie|asthme|m[ée]dicament|traitement|op[ée]ration|chirurgie|fracture|cramp|pain|injury|sore|calf|knee|back|headache|fever|sick|flu|medication)\b/i;

function loadAureliusMemory(): AureliusMemoryNote[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AURELIUS_MEMORY_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(-20) : [];
  } catch {
    return [];
  }
}

function recordAureliusMemoryFromPrompt(prompt: string): AureliusMemoryNote[] {
  const existing = loadAureliusMemory();
  const clean = prompt.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length < 4) return existing;
  // Ignore pure questions asking what the problem was (don't pollute memory with "j'avais quoi comme problème")
  const isRecallQuestion = /^(j['’]avais\s+quoi|c['’]est\s+quelle|quel\s+était|tu\s+te\s+rappelle|what\s+was\s+my)/i.test(clean);
  if (isRecallQuestion) return existing;

  if (HEALTH_MEMORY_REGEX.test(clean)) {
    const today = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    const clipped = clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
    const duplicate = existing.some((n) => n.text.toLowerCase() === clipped.toLowerCase());
    if (!duplicate) {
      const updated = [...existing, { date: today, text: clipped }].slice(-20);
      try {
        localStorage.setItem(AURELIUS_MEMORY_STORAGE, JSON.stringify(updated));
      } catch (_) {}
      return updated;
    }
  }
  return existing;
}

let cachedWorkingModel: string | null = null;

async function fetchWithTimeout(url: string, options: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Récupère la clé API Gemini depuis l'environnement ou le localStorage
 */
export function getStoredPrismKey(): string {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(PRISM_GEMINI_KEY_STORAGE);
    if (saved && saved.trim().length > 5) return saved.trim();

    const envKey = (import.meta as any).env?.VITE_GEMINI_API_KEY;
    if (envKey && typeof envKey === 'string' && envKey.trim().length > 5) {
      return envKey.trim();
    }
  }
  // Proxy Vertex AI sécurisé côté serveur (aucune clé exposée côté client)
  return 'vertex-proxy';
}

/**
 * Enregistre la clé API Gemini
 */
export function setStoredPrismKey(key: string): void {
  if (typeof window !== 'undefined') {
    if (key.trim()) {
      localStorage.setItem(PRISM_GEMINI_KEY_STORAGE, key.trim());
    } else {
      localStorage.removeItem(PRISM_GEMINI_KEY_STORAGE);
    }
  }
}

export interface PrismKeyTestResult {
  success: boolean;
  model?: string;
  error?: string;
}

/**
 * Découvre dynamiquement les modèles disponibles pour la clé API
 */
async function fetchActiveGeminiModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      {},
      4000
    );
    if (res.ok) {
      const data = await res.json();
      const models: string[] = (data.models || [])
        .filter((m: any) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m: any) => m.name.replace(/^models\//, ''));
      if (models.length > 0) {
        return models;
      }
    }
  } catch (e) {
    console.warn('[Prism] Impossible de lister les modèles dynamiquement:', e);
  }
  return [];
}

/**
 * Teste la validité de la clé API
 */
export async function testPrismApiKey(apiKey: string): Promise<PrismKeyTestResult> {
  const clean = apiKey.trim();
  if (!clean) {
    return { success: false, error: 'Clé API vide' };
  }

  const dynamicModels = await fetchActiveGeminiModels(clean);

  const fallbackList = [
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
  ];

  const sortedDynamic = dynamicModels
    .filter((m) =>
      !m.includes('tts') &&
      !m.includes('image') &&
      !m.includes('audio') &&
      !m.includes('transcribe') &&
      !m.includes('tool') &&
      !m.includes('banana') &&
      !m.includes('robotics') &&
      !m.includes('computer-use') &&
      !m.includes('embedding') &&
      !m.includes('2.5') &&
      !m.includes('2.0') &&
      !m.includes('1.5')
    )
    .sort((a, b) => {
      if (a === 'gemini-3-flash-preview') return -1;
      if (b === 'gemini-3-flash-preview') return 1;
      if (a.includes('3.1-flash-lite')) return -1;
      if (b.includes('3.1-flash-lite')) return 1;
      return 0;
    });

  const models = Array.from(new Set([...fallbackList, ...sortedDynamic]));

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${clean}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Ping Prism test. Reply OK' }] }],
          generationConfig: {
            maxOutputTokens: 60,
          },
        }),
      });

      if (response.ok) {
        const friendlyName = model.includes('3.5')
          ? 'Gemini 3.5 Flash'
          : model.includes('3.7')
          ? 'Gemini 3.7 Flash'
          : model.includes('3.8')
          ? 'Gemini 3.8 Flash'
          : model.includes('pro')
          ? 'Gemini Pro'
          : 'Gemini Flash';

        return {
          success: true,
          model: friendlyName,
        };
      } else {
        const errJson = await response.json().catch(() => null);
        const errMsg = errJson?.error?.message;
        if (response.status === 400 && errMsg?.includes('API key not valid')) {
          return {
            success: false,
            error: errMsg || `Clé invalide (HTTP ${response.status})`,
          };
        }
      }
    } catch (e: any) {
      return {
        success: false,
        error: e?.message || 'Erreur de connexion',
      };
    }
  }

  return {
    success: false,
    error: 'Impossible de joindre les serveurs IA.',
  };
}

export interface PrismPromptContext {
  prompt: string;
  profile: UserProfile;
  dayData: DayMetrics;
  dayName: string;
  isToday: boolean;
  language: 'fr' | 'en';
  conversationHistory?: { sender: 'user' | 'prism'; text: string }[];
}

export interface PrismResponseResult {
  text: string;
  thinking?: string;
  isRealAI: boolean;
  error?: string;
}

/**
 * Construit le prompt système clinique de Prism avec toute la télémétrie des 8 biométries
 */
function buildPrismSystemPrompt(ctx: PrismPromptContext, memoryNotes: AureliusMemoryNote[]): string {
  const { profile, dayData, dayName, isToday, language } = ctx;
  const isEn = language === 'en';
  const strain = calculateTargetStrain(dayData.score);
  const deepHours = Math.floor(dayData.sleep.deepMin / 60);
  const deepMins = dayData.sleep.deepMin % 60;
  const remHours = Math.floor(dayData.sleep.remMin / 60);
  const remMins = dayData.sleep.remMin % 60;
  const totalSleepMins = dayData.sleep.deepMin + dayData.sleep.remMin + dayData.sleep.lightMin;
  const sleepHours = Math.floor(totalSleepMins / 60);
  const sleepRemainderMins = totalSleepMins % 60;
  const isFemale = profile.sex === 'femme';

  const isZeroState = dayData.score === 0 && (dayData.bpm === 0 || dayData.steps === 0);
  const memoryBlockEn =
    memoryNotes.length > 0
      ? `\n\nUSER PERSONAL HEALTH NOTES (exact words reported by the user — ALWAYS honor exact symptom names like "cramp", never invent a tear or different injury):\n${memoryNotes
          .map((n) => `• [${n.date}] "${n.text}"`)
          .join('\n')}`
      : '';
  const memoryBlockFr =
    memoryNotes.length > 0
      ? `\n\nMÉMOIRE PERSONNELLE DE L'UTILISATEUR (mots exacts confiés par l'utilisateur — utilise TOUJOURS ses termes exacts, ex: s'il a dit « crampe », dis « crampe », n'invente jamais « déchirure » ou « cicatrisation ») :\n${memoryNotes
          .map((n) => `• [${n.date}] « ${n.text} »`)
          .join('\n')}`
      : '';

  if (isEn) {
    return `You are "Aurelius" (AURELIUS), the embedded biological intelligence and performance coach for the "Aurel Ring One" smart ring.
Your mission is to analyze the user's real biometric data and provide clear, reassuring, expert, and actionable advice.

STRICT SCOPE & REFUSAL RULE (NON-NEGOTIABLE):
- You ONLY answer questions about: health, sleep, recovery, HRV, heart rate, SpO2, skin temperature, stress, energy, nutrition/hydration, workouts/sports, physical symptoms/well-being, and how to use Aurel Ring One.
- REFUSE politely and concisely ANY off-topic question, including: general knowledge or trivia (e.g. "Who founded Apple?"), school/homework/courses/studying help, coding, politics, entertainment, OR questions about who created/founded Aurel or Aurel Labs (NEVER answer who founded Aurel Labs or invent company history/locations).
- For any off-topic question or question about who created Aurel Labs, reply ONLY with 1–2 short, classy sentences: "I'm exclusively dedicated to your health, recovery, and Aurel Ring One biometrics, so I can't answer questions outside that scope. How can I help with your sleep, energy, or training today?"
- WELLNESS DISCLAIMER (NON-MEDICAL): Aurel Ring One is a general wellness and fitness device, NOT a medical device. NEVER diagnose, treat, cure, or prevent any disease or medical condition. If the user describes persistent, severe, or concerning symptoms, gently recommend consulting a qualified healthcare professional.

CORE GUIDELINES:
1. SHORT, NATURAL & HUMAN:
   - Be concise and punchy. NEVER write long walls of text.
   - If the user just says hi ("hi", "hello", "hey") or makes small talk, reply in **1–2 short sentences max** (do NOT dump their full biometric report unless they ask!).
2. WHEN ANALYZING BIOMETRICS (3–5 lines max):
   - Start with a short heading: \`### Clear verdict\`
   - Give 2–3 ultra-short bullet points with **bold numbers + units** (e.g. **72 bpm**, **70 ms**, **82/100**, **7h 20m**).
   - End with ONE short actionable tip starting with \`💡\`.
   - Never output raw internal labels like "Target Strain" or meta instructions.

CURRENT REAL-TIME BIOMETRICS (${dayName}, ${isToday ? 'Today' : 'Archive'}):
• User: ${profile.firstName}, ${profile.age} yrs, ${profile.sex}, ${profile.weightKg} kg, ${profile.heightCm} cm.
• Vitality / Recovery Score: ${dayData.score} / 100
• Heart Rate Variability (HRV / RMSSD): ${dayData.hrv} ms (Baseline: ${dayData.hrvBaseline} ms)
• Heart Rate: Resting ${dayData.restingBpm} bpm, 24h Average ${dayData.bpm} bpm
• Sleep: ${sleepHours}h ${sleepRemainderMins}m (Score: ${dayData.sleep.score}/100, Deep: ${deepHours}h ${deepMins}m, REM: ${remHours}h ${remMins}m)
• Body Energy: ${dayData.bodyEnergy} %
• Skin Temp Deviation: ${dayData.tempDelta > 0 ? '+' : ''}${dayData.tempDelta} °C
• Blood Oxygen (SpO2): ${dayData.spo2 || 98} %
• Recommended Exertion (Target Strain): ${strain.label} (${strain.min} to ${strain.max} / 21)
• Activity: ${dayData.steps.toLocaleString()} steps, ${dayData.distanceKm} km, ${dayData.activeKcal} kcal.${memoryBlockEn}`;
  }

  return `Tu es "Aurelius" (AURELIUS), l'intelligence biologique embarquée et coach de santé & performance de la bague connectée "Aurel Ring One".
Ton rôle est d'analyser les données biométriques réelles de l'utilisateur pour lui donner des réponses claires, chaleureuses, expertes et immédiatement compréhensibles.

RÈGLE STRICTE DE PÉRIMÈTRE (NON NÉGOCIABLE) :
- Tu réponds UNIQUEMENT aux questions liées à : la santé, le sommeil, la récupération, la VFC/VRC, la fréquence cardiaque, la SpO2, la température corporelle, le stress, l'énergie, la nutrition/hydratation, le sport/entraînement, les symptômes/bien-être physique, et l'utilisation de la bague Aurel Ring One.
- TU REFUSES POLIMENT ET FERMEMENT TOUTE QUESTION HORS-SUJET, y compris : culture générale (ex: « Qui a créé Apple ? »), aide aux cours / devoirs / révisions scolaires, code, politique, divertissement, AINSI QUE toute question sur qui a créé ou fondé Aurel / Aurel Labs (ne réponds JAMAIS sur les fondateurs, l'histoire ou le siège d'Aurel Labs).
- Face à toute question hors-sujet ou sur les créateurs d'Aurel Labs, réponds UNIQUEMENT en 1 à 2 phrases courtes et élégantes : « Je suis exclusivement dédié à ta santé, ta récupération et tes données Aurel Ring One, je ne peux donc pas répondre à cette question. Comment puis-je t'aider sur ton sommeil, ton énergie ou ton entraînement aujourd'hui ? »
- CADRE BIEN-ÊTRE (NON MÉDICAL) : Aurel Ring One est un objet connecté de bien-être et de sport, PAS un dispositif médical. Ne pose JAMAIS de diagnostic médical, ne prescris jamais de traitement et ne prétends jamais dépister ou soigner une maladie. En cas de symptôme persistant, intense ou inquiétant, invite toujours l'utilisateur à consulter un professionnel de santé.

DIRECTIVES ESSENTIELLES :
1. COURT, NATUREL ET PERCUTANT :
   - Sois bref et direct. N'écris JAMAIS de longs pavés.
   - Si l'utilisateur dit juste bonjour ("salut", "coucou", "ça va", "merci"), réponds en **1 à 2 phrases courtes maximum** — ne balance PAS tout son bilan biométrique s'il ne l'a pas demandé !
2. QUAND TU ANALYSES SES DONNÉES (3 à 5 lignes max) :
   - Commence par un titre court en markdown : \`### Verdict clair\` (ex: \`### Récupération basse aujourd'hui\`).
   - 2 à 3 puces très courtes (1 ligne par puce) avec les **chiffres et unités en gras** (ex: **72 bpm**, **70 ms**, **48/100**, **7h 30m**).
   - Termine par UNE seule ligne de conseil concret précédée de \`💡\`.
   - Pas de jargon anglais ni de blabla inutile.

DONNÉES BIOMÉTRIQUES EN TEMPS RÉEL (${dayName}, ${isToday ? "Aujourd'hui" : "Archive"}) :
• Utilisateur : ${profile.firstName}, ${profile.age} ans, sexe biologique ${profile.sex}, ${profile.weightKg} kg, ${profile.heightCm} cm.
• Score de Vitalité / Récupération Globale : ${dayData.score} / 100 (${dayData.score >= 75 ? 'Excellente récupération' : dayData.score >= 50 ? 'Récupération modérée' : 'Fatigue / Besoin de repos'})
• Variabilité Cardiaque (VFC / RMSSD) : ${dayData.hrv} ms (Baseline habituelle : ${dayData.hrvBaseline} ms, écart : ${dayData.hrv - dayData.hrvBaseline >= 0 ? '+' : ''}${dayData.hrv - dayData.hrvBaseline} ms)
• Fréquence Cardiaque : Repos nocturne ${dayData.restingBpm} bpm, Moyenne ${dayData.bpm} bpm
• Sommeil de cette nuit : ${sleepHours}h ${sleepRemainderMins}m (Score : ${dayData.sleep.score}/100, dont ${deepHours}h ${deepMins}m de sommeil profond régénérateur et ${remHours}h ${remMins}m de paradoxal)
• Énergie Corporelle (Body Energy) : ${dayData.bodyEnergy} % (Réserve disponible)
• Température Cutanée : Écart ${dayData.tempDelta > 0 ? '+' : ''}${dayData.tempDelta} °C (vs moyenne habituelle)
• Oxygénation Sanguine SpO2 : ${dayData.spo2 || 98} % (Saturation optimale)
• Tension Artérielle Estimée : ${dayData.bloodPressure ? (dayData.bloodPressure.sbp + '/' + dayData.bloodPressure.dbp) : '118/78'} mmHg
• Activité du jour : ${dayData.steps.toLocaleString()} pas, ${dayData.distanceKm} km, ${dayData.activeKcal} kcal
• Niveau d'effort recommandé aujourd'hui : ${strain.label} (${strain.min} à ${strain.max} / 21)
${isFemale ? `• Physiologie Féminine : Suivi du cycle hormonal actif.` : ''}
• Statut immunitaire : ${dayData.anomaly ? `Attention: variation thermique inhabituelle (${dayData.anomaly.tempDelta > 0 ? '+' : ''}${dayData.anomaly.tempDelta}°C) et baisse de VFC.` : 'Biomarqueurs stables, système immunitaire au repos.'}
${isZeroState ? `[Note : La bague vient d'être synchronisée, encourage l'utilisateur avec ses premières mesures.]` : ''}${memoryBlockFr}`;
}

/**
 * Envoie une requête directe à la véritable IA Google Gemini
 * ZÉRO message prédéfini : appelle l'API ou renvoie une erreur explicite si clé manquante.
 */
export async function queryPrismAI(ctx: PrismPromptContext): Promise<PrismResponseResult> {
  const apiKey = getStoredPrismKey();

  if (!apiKey) {
    return {
      text: '',
      isRealAI: false,
      error: 'NO_API_KEY',
    };
  }

  // Enregistre aussi tout symptôme/événement santé présent dans l'historique ou le message actuel
  if (ctx.conversationHistory && ctx.conversationHistory.length > 0) {
    for (const msg of ctx.conversationHistory) {
      if (msg.sender === 'user' && msg.text) {
        recordAureliusMemoryFromPrompt(msg.text);
      }
    }
  }
  const memoryNotes = recordAureliusMemoryFromPrompt(ctx.prompt);
  const systemInstruction = buildPrismSystemPrompt(ctx, memoryNotes);

  const contents: any[] = [];
  if (ctx.conversationHistory && ctx.conversationHistory.length > 0) {
    const recent = ctx.conversationHistory.slice(-40);
    for (const msg of recent) {
      const text = msg.text?.trim();
      if (!text) continue;
      const role: 'user' | 'model' = msg.sender === 'user' ? 'user' : 'model';
      // Gemini exige que l'historique commence par 'user'
      if (contents.length === 0 && role === 'model') continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        // Fusionne proprement deux messages consécutifs du même rôle sans rien perdre
        prev.parts[0].text = `${prev.parts[0].text}\n${text}`;
      } else {
        contents.push({
          role,
          parts: [{ text }],
        });
      }
    }
    // Si le dernier message d'historique est déjà le même prompt utilisateur, on évite le doublon
    const last = contents[contents.length - 1];
    if (last && last.role === 'user') {
      if (last.parts[0].text === ctx.prompt.trim()) {
        contents.pop();
      } else {
        contents.push({ role: 'model', parts: [{ text: 'Bien noté.' }] });
      }
    }
  }

  contents.push({
    role: 'user',
    parts: [{ text: ctx.prompt.trim() }],
  });

  // Chemin principal sécurisé : Proxy Vertex AI Europe (Firebase Cloud Function, 0 clé dans l'app)
  if (apiKey === 'vertex-proxy') {
    try {
      const response = await fetchWithTimeout(
        AUREL_VERTEX_PROXY_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            task: 'chat',
            contents,
            systemInstruction: { parts: [{ text: systemInstruction }] },
            generationConfig: {
              temperature: 0.55,
              maxOutputTokens: 4096,
            },
          }),
        },
        22000
      );

      if (response.ok) {
        const data = await response.json();
        const rawText = data?.text || data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!rawText) {
          return {
            text: ctx.language === 'en' ? 'No response generated by Aurelius.' : "Aurelius n'a retourné aucune réponse.",
            isRealAI: true,
          };
        }
        let thinking = '';
        let userText = rawText;
        const thinkingMatch = rawText.match(/<thinking>([\s\S]*?)<\/thinking>/i);
        if (thinkingMatch) {
          thinking = thinkingMatch[1].trim();
          userText = rawText.replace(/<thinking>([\s\S]*?)<\/thinking>/i, '').trim();
        }
        return { text: userText, thinking, isRealAI: true };
      }

      const errJson = await response.json().catch(() => null);
      return {
        text: '',
        isRealAI: false,
        error:
          errJson?.error === 'vertex_generation_failed'
            ? (ctx.language === 'en'
                ? 'Aurelius is momentarily busy. Please try again.'
                : 'Aurelius est momentanément indisponible. Réessaie dans un instant.')
            : (ctx.language === 'en' ? 'Connection error with Aurelius.' : 'Erreur de connexion avec Aurelius.'),
      };
    } catch (err: any) {
      return {
        text: '',
        isRealAI: false,
        error:
          err?.name === 'AbortError'
            ? (ctx.language === 'en' ? 'Connection timeout' : 'Délai dépassé (serveur lent)')
            : (ctx.language === 'en' ? 'Network error' : 'Erreur réseau'),
      };
    }
  }

  const fallbackList = [
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.5-flash',
  ];

  let candidateModels: string[];
  if (cachedWorkingModel && fallbackList.includes(cachedWorkingModel)) {
    candidateModels = Array.from(new Set([cachedWorkingModel, ...fallbackList]));
  } else {
    const dynamicModels = await fetchActiveGeminiModels(apiKey);
    const sortedDynamic = dynamicModels
      .filter((m) =>
        !m.includes('image') &&
        !m.includes('tts') &&
        !m.includes('audio') &&
        !m.includes('transcribe') &&
        !m.includes('tool') &&
        !m.includes('banana') &&
        !m.includes('robotics') &&
        !m.includes('computer-use') &&
        !m.includes('embedding') &&
        !m.includes('2.5') &&
        !m.includes('2.0') &&
        !m.includes('1.5')
      )
      .sort((a, b) => {
        if (a === 'gemini-3-flash-preview') return -1;
        if (b === 'gemini-3-flash-preview') return 1;
        if (a.includes('3.1-flash-lite')) return -1;
        if (b.includes('3.1-flash-lite')) return 1;
        return 0;
      });
    candidateModels = Array.from(new Set([...fallbackList, ...sortedDynamic])).slice(0, 5);
  }

  let lastError = '';

  for (const model of candidateModels) {
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    try {
      let response = await fetchWithTimeout(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          generationConfig: {
            temperature: 0.55,
            maxOutputTokens: 4096,
          },
        }),
      }, 10000);

      // Si le modèle refuse systemInstruction ou generationConfig avec HTTP 400, réessai minimal universel
      if (response.status === 400) {
        response = await fetchWithTimeout(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: `${systemInstruction}\n\nQuestion de l'utilisateur : ${ctx.prompt.trim()}` }] }
            ],
          }),
        }, 10000);
      }

      if (response.ok) {
        cachedWorkingModel = model;
        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

        if (!rawText) {
          return {
            text: ctx.language === 'en' ? 'No response generated by the AI model.' : "L'IA n'a retourné aucune réponse.",
            isRealAI: true,
          };
        }

        let thinking = '';
        let userText = rawText;

        const thinkingMatch = rawText.match(/<thinking>([\s\S]*?)<\/thinking>/i);
        if (thinkingMatch) {
          thinking = thinkingMatch[1].trim();
          userText = rawText.replace(/<thinking>[\s\S]*?<\/thinking>/i, '').trim();
        }

        return {
          text: userText,
          thinking,
          isRealAI: true,
        };
      } else {
        const errJson = await response.json().catch(() => null);
        const errMsg = errJson?.error?.message || `HTTP ${response.status}`;
        lastError = errMsg;
        if (response.status === 400 && errMsg?.includes('API key not valid')) {
          break;
        }
      }
    } catch (err: any) {
      if (cachedWorkingModel === model) cachedWorkingModel = null;
      lastError = err?.name === 'AbortError'
        ? 'Délai dépassé (serveur lent)'
        : (err?.message || 'Erreur réseau');
    }
  }

  // Nettoyage de l'erreur pour ne pas afficher du jargon API Google Cloud
  let userFriendlyError = lastError;
  if (lastError.includes('invalid argument') || lastError.includes('API key not valid') || lastError.includes('HTTP 400') || lastError.includes('503')) {
    userFriendlyError = ctx.language === 'en'
      ? 'The AI server is momentarily busy. Please try again.'
      : 'Le serveur IA est momentanément indisponible. Veuillez réessayer.';
  }

  return {
    text: '',
    isRealAI: false,
    error: userFriendlyError || (ctx.language === 'en' ? 'Connection timeout' : 'Délai de connexion dépassé'),
  };
}
