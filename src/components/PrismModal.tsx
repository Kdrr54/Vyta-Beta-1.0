import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, useDragControls } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { useModalAnimation } from '../hooks/useModalAnimation';
import { queryPrismAI } from '../lib/prismService';
import { weekMetrics, TODAY_INDEX, emptyDayMetrics } from '../data/health';
import { ThinkingOrbs, type ThinkingOrbsState } from './ui/panel-thinking-orbs';
import { X, ArrowUp, RotateCcw, Copy, Check } from 'lucide-react';

interface PrismModalProps {
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'prism';
  text: string;
  time: string;
}

function pickSemanticColor(text: string): string {
  const lower = text.toLowerCase();
  const scoreMatch = lower.match(/(\d{1,3})\s*\/\s*100/);
  if (scoreMatch) {
    const val = parseInt(scoreMatch[1], 10);
    if (val >= 75) return '#34D399';
    if (val >= 50) return '#FBBF24';
    return '#FB923C';
  }
  if (/\bbpm\b|cardiaque|pouls|heart\s*rate/.test(lower)) return '#FF5A5F';
  if (/\bms\b|\bvrc\b|\bvfc\b|\bhrv\b|sommeil|sleep|\d+h\s*\d*/.test(lower)) return '#60A5FA';
  if (/°c|temp|kcal|pas\b|steps\b|énerg|energy/.test(lower)) return '#FBBF24';
  if (/spo2|oxyg|optimal|excellent|parfait|très bon|great/.test(lower)) return '#34D399';
  return '#FFFFFF';
}

function renderInlineRich(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, pi) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      const inner = part.slice(2, -2);
      const color = pickSemanticColor(inner);
      return (
        <strong
          key={pi}
          style={{
            fontWeight: 700,
            color,
            letterSpacing: '-0.1px',
          }}
        >
          {inner}
        </strong>
      );
    }
    return <React.Fragment key={pi}>{part}</React.Fragment>;
  });
}

function renderFormattedText(raw: string): React.ReactNode {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  return lines.map((line, li) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={li} style={{ height: '6px' }} />;
    }

    // Heading H1 / H2
    if (/^#{1,2}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{1,2}\s+/, '');
      return (
        <div
          key={li}
          style={{
            fontSize: '17px',
            fontWeight: 700,
            color: '#FFFFFF',
            letterSpacing: '-0.35px',
            lineHeight: 1.25,
            marginTop: li === 0 ? 0 : '8px',
            marginBottom: '2px',
          }}
        >
          {renderInlineRich(heading)}
        </div>
      );
    }

    // Heading H3 / H4
    if (/^#{3,4}\s+/.test(trimmed)) {
      const heading = trimmed.replace(/^#{3,4}\s+/, '');
      return (
        <div
          key={li}
          style={{
            fontSize: '15.5px',
            fontWeight: 700,
            color: '#FAF7F2',
            letterSpacing: '-0.25px',
            lineHeight: 1.3,
            marginTop: li === 0 ? 0 : '6px',
            marginBottom: '2px',
          }}
        >
          {renderInlineRich(heading)}
        </div>
      );
    }

    // Callout conseil (💡)
    if (trimmed.startsWith('💡')) {
      const body = trimmed.replace(/^💡\s*/, '');
      return (
        <div
          key={li}
          style={{
            marginTop: '8px',
            padding: '10px 12px',
            borderRadius: '13px',
            background: 'rgba(52, 211, 153, 0.08)',
            border: '1px solid rgba(52, 211, 153, 0.22)',
            borderLeft: '3px solid #34D399',
            fontSize: '13px',
            lineHeight: 1.45,
            color: 'rgba(250, 247, 242, 0.92)',
          }}
        >
          {renderInlineRich(body)}
        </div>
      );
    }

    // Bullet item with semantic color dot
    if (/^[-*•]\s+/.test(trimmed)) {
      const cleanLine = trimmed.replace(/^[-*•]\s+/, '');
      const dotColor = pickSemanticColor(cleanLine);
      return (
        <div
          key={li}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '9px',
            marginTop: '5px',
            fontSize: '13.5px',
            lineHeight: 1.48,
            color: 'rgba(250, 247, 242, 0.84)',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: dotColor === '#FFFFFF' ? 'rgba(250, 247, 242, 0.5)' : dotColor,
              marginTop: '7px',
              flexShrink: 0,
            }}
          />
          <span style={{ flex: 1 }}>{renderInlineRich(cleanLine)}</span>
        </div>
      );
    }

    return (
      <p
        key={li}
        style={{
          margin: li === 0 ? 0 : '4px 0 0 0',
          fontSize: '13.8px',
          lineHeight: 1.5,
          color: 'rgba(250, 247, 242, 0.86)',
        }}
      >
        {renderInlineRich(trimmed)}
      </p>
    );
  });
}

export const PrismModal: React.FC<PrismModalProps> = ({ onClose }) => {
  const { profile, selectedDay, language, weekData, isFirstLaunch } = useApp();
  const { isClosing, handleClose } = useModalAnimation(onClose);
  const isEn = language === 'en';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sheetDragControls = useDragControls();

  const [thinkingStagePlan, setThinkingStagePlan] = useState<Array<{ state: ThinkingOrbsState; label: string }>>([]);

  const buildThinkingPlan = (promptText: string): Array<{ state: ThinkingOrbsState; label: string }> => {
    const lower = promptText.toLowerCase();
    const isMemoryOrSymptom =
      /crampe|douleur|mal|blessure|mollet|genou|dos|sommeil|nuit|rappelle|probl[èe]me|hier|sleep|pain|cramp|remember/.test(lower);
    const isBiometricQuery =
      /bpm|vrc|hrv|temp|pas|score|énergie|energie|stress|spo2|forme|bilan|état|etat|heart|recovery/.test(lower);

    if (isMemoryOrSymptom) {
      return isEn
        ? [
            { state: 'reading', label: 'Reading your history & notes…' },
            { state: 'searching', label: 'Cross-checking biometrics…' },
            { state: 'solving', label: 'Evaluating recovery impact…' },
            { state: 'writing', label: 'Composing advice…' },
          ]
        : [
            { state: 'reading', label: 'Lecture de ton historique…' },
            { state: 'searching', label: 'Vérification de tes biométries…' },
            { state: 'solving', label: 'Analyse biométrique en cours…' },
            { state: 'writing', label: 'Rédaction de la réponse…' },
          ];
    }

    if (isBiometricQuery) {
      return isEn
        ? [
            { state: 'searching', label: 'Scanning your biometrics…' },
            { state: 'solving', label: 'Calculating physiological load…' },
            { state: 'writing', label: 'Composing response…' },
          ]
        : [
            { state: 'searching', label: 'Scan de tes biométries…' },
            { state: 'solving', label: 'Calcul physiologique…' },
            { state: 'writing', label: 'Rédaction de la réponse…' },
          ];
    }

    return isEn
      ? [
          { state: 'thinking', label: 'Thinking…' },
          { state: 'searching', label: 'Checking your ring data…' },
          { state: 'solving', label: 'Working it out…' },
          { state: 'writing', label: 'Writing response…' },
        ]
      : [
          { state: 'thinking', label: 'Réflexion…' },
          { state: 'searching', label: 'Lecture de ta bague…' },
          { state: 'solving', label: 'Analyse en cours…' },
          { state: 'writing', label: 'Rédaction…' },
        ];
  };

  useEffect(() => {
    if (!isThinking || thinkingStagePlan.length === 0) {
      setThinkingStep(0);
      return;
    }
    const id = window.setInterval(() => {
      setThinkingStep((s) => (s + 1 < thinkingStagePlan.length ? s + 1 : s));
    }, 1250);
    return () => window.clearInterval(id);
  }, [isThinking, thinkingStagePlan.length]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    });
  }, [messages.length, isThinking]);

  const dayData =
    (weekData && weekData[selectedDay]) ||
    (isFirstLaunch ? emptyDayMetrics : weekMetrics[selectedDay] || weekMetrics[TODAY_INDEX]);
  const dayName = isEn ? 'Today' : "Aujourd'hui";

  const telemetryLine = useMemo(() => {
    const parts: string[] = [];
    if (dayData?.bpm > 0) parts.push(`${dayData.bpm} bpm`);
    if (dayData?.hrv > 0) parts.push(`VRC ${dayData.hrv} ms`);
    if (dayData?.score > 0) parts.push(`${dayData.score}/100`);
    return parts.length > 0 ? parts.join(' · ') : 'Aurel Ring One';
  }, [dayData?.bpm, dayData?.hrv, dayData?.score]);

  const quickSuggestions = useMemo(
    () =>
      isEn
        ? [
            { title: 'Recovery check', prompt: 'How is my recovery today?' },
            { title: 'Sleep analysis', prompt: 'Analyze my sleep quality last night.' },
            { title: 'Training advice', prompt: 'Can I train hard today?' },
            { title: 'HR & HRV', prompt: 'What do my heart rate and HRV say?' },
          ]
        : [
            { title: 'Ma récupération', prompt: 'Comment est ma récupération aujourd’hui ?' },
            { title: 'Analyse du sommeil', prompt: 'Analyse ma nuit et mon sommeil.' },
            { title: 'Conseil séance', prompt: 'Puis-je m’entraîner intensément aujourd’hui ?' },
            { title: 'FC & VRC', prompt: 'Que disent ma fréquence cardiaque et ma VRC ?' },
          ],
    [isEn]
  );

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isThinking) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
      time: nowTime,
    };

    const historyForApi = messages.map((m) => ({ sender: m.sender, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.blur();
    }
    setIsFocused(false);
    setThinkingStagePlan(buildThinkingPlan(text));
    setThinkingStep(0);
    setIsThinking(true);

    try {
      const response = await queryPrismAI({
        prompt: text,
        profile,
        dayData,
        dayName,
        isToday: selectedDay === TODAY_INDEX,
        language,
        conversationHistory: historyForApi,
      });

      const replyText =
        response?.text?.trim() ||
        (isEn
          ? 'Unable to respond right now. Please try again.'
          : 'Impossible de répondre pour le moment. Réessaie.');

      setMessages((prev) => [
        ...prev,
        {
          id: `p-${Date.now()}`,
          sender: 'prism',
          text: replyText,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: 'prism',
          text: isEn
            ? 'Connection interrupted. Please try again.'
            : 'Connexion interrompue. Réessaie dans un instant.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {}
  };

  const handleReset = () => {
    if (isThinking) return;
    setMessages([]);
    setInput('');
  };

  const hasMessages = messages.length > 0;
  const compactIdle = false;
  const canSend = input.trim().length > 0 && !isThinking;

  return (
    <div
      className={`modal-backdrop aurelius-backdrop ${isClosing ? 'is-closing' : ''}`}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      style={{
        zIndex: 9100,
        position: 'fixed',
        inset: 0,
        height: '100%',
        paddingTop: 'max(54px, calc(env(safe-area-inset-top, 44px) + 6px))',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        alignItems: 'center',
        background: 'rgba(0, 0, 0, 0.74)',
      }}
    >
      <style>{`
        @keyframes aureliusBackdropIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes aureliusBackdropOut {
          from { opacity: 1; }
          to { opacity: 0; }
        }
        .aurelius-backdrop {
          animation: aureliusBackdropIn 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: opacity;
        }
        .aurelius-backdrop.is-closing {
          animation: aureliusBackdropOut 180ms cubic-bezier(0.32, 0, 0.67, 0) forwards;
        }
        @keyframes aureliusSheetSlideUp {
          0% { transform: translate3d(0, 100%, 0); opacity: 0.85; }
          100% { transform: translate3d(0, 0, 0); opacity: 1; }
        }
        @keyframes aureliusSheetSlideDown {
          0% { transform: translate3d(0, 0, 0); opacity: 1; }
          100% { transform: translate3d(0, 100%, 0); opacity: 0; }
        }
        @keyframes aureliusMsgIn {
          from { opacity: 0; transform: translate3d(0, 8px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        .aurelius-sheet {
          animation: aureliusSheetSlideUp 280ms cubic-bezier(0.22, 1, 0.36, 1) both;
          will-change: transform, opacity;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
        .aurelius-sheet.is-closing {
          animation: aureliusSheetSlideDown 200ms cubic-bezier(0.32, 0, 0.67, 0) forwards;
        }
        .aurelius-msg {
          animation: aureliusMsgIn 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
      `}</style>

      <motion.div
        className={`aurelius-sheet ${isClosing ? 'is-closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
        drag="y"
        dragControls={sheetDragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.03, bottom: 0.42 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 105 || info.velocity.y > 420) {
            handleClose();
          }
        }}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '430px',
          height: '100%',
          maxHeight: '860px',
          borderRadius: '30px 30px 0 0',
          background: '#000000',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 -20px 56px rgba(0, 0, 0, 0.92)',
          borderTop: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        {/* Grab handle (drag 1:1 vers le bas pour fermer) */}
        <div
          onPointerDown={(e) => sheetDragControls.start(e)}
          style={{ width: '100%', display: 'flex', justifyContent: 'center', padding: '12px 0 6px 0', flexShrink: 0, cursor: 'grab', touchAction: 'none' }}
        >
          <div style={{ width: '36px', height: '4px', borderRadius: '999px', background: 'rgba(255, 255, 255, 0.18)' }} />
        </div>

        {/* Header sobre Noir & Blanc */}
        <div
          style={{
            height: '54px',
            flexShrink: 0,
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.07)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span
              style={{
                fontSize: '15.5px',
                fontWeight: 700,
                color: '#FAF7F2',
                letterSpacing: '-0.3px',
                lineHeight: 1.15,
              }}
            >
              Aurelius
            </span>
            <span
              style={{
                fontSize: '11px',
                color: 'rgba(250, 247, 242, 0.45)',
                fontWeight: 500,
                marginTop: '2px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {telemetryLine}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {hasMessages && (
              <button
                type="button"
                onClick={handleReset}
                disabled={isThinking}
                aria-label={isEn ? 'New conversation' : 'Nouvelle conversation'}
                title={isEn ? 'New conversation' : 'Nouvelle conversation'}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  color: 'rgba(250, 247, 242, 0.8)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  opacity: isThinking ? 0.4 : 1,
                }}
              >
                <RotateCcw size={14} strokeWidth={1.9} />
              </button>
            )}

            <button
              type="button"
              onClick={handleClose}
              aria-label={isEn ? 'Close' : 'Fermer'}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.06)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#FAF7F2',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Corps principal : Accueil Orbe + Suggestions OU Fil de conversation */}
        <div
          ref={scrollRef}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            WebkitOverflowScrolling: 'touch',
            padding: hasMessages ? '16px 16px 12px 16px' : '12px 18px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: hasMessages ? 'flex-start' : 'center',
            gap: hasMessages ? '16px' : compactIdle ? '10px' : '18px',
          }}
        >
          {!hasMessages ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: compactIdle ? '10px' : '16px',
                paddingBottom: compactIdle ? '4px' : '24px',
              }}
            >
              {/* Orbe Aurelius 3D dot-swarm au repos */}
              <div style={{ marginBottom: compactIdle ? '-6px' : '-2px' }}>
                <ThinkingOrbs
                  state="idle"
                  size={compactIdle ? 68 : 114}
                  tone="current"
                  interactive
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxWidth: '300px' }}>
                <h2
                  style={{
                    margin: 0,
                    fontSize: compactIdle ? '18px' : '22px',
                    fontWeight: 700,
                    color: '#FAF7F2',
                    letterSpacing: '-0.45px',
                  }}
                >
                  {isEn
                    ? `Hello ${profile.firstName || 'Aurel'}`
                    : `Bonjour ${profile.firstName || 'Aurel'}`}
                </h2>
                {!compactIdle && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: '13px',
                      color: 'rgba(250, 247, 242, 0.5)',
                      lineHeight: 1.4,
                    }}
                  >
                    {isEn
                      ? 'Ask anything about your sleep, recovery, or daily metrics.'
                      : 'Pose une question sur ton sommeil, ta récupération ou ta forme.'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) =>
                msg.sender === 'user' ? (
                  <div
                    key={msg.id}
                    className="aurelius-msg"
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: '82%',
                        padding: '10px 14px',
                        borderRadius: '20px 20px 6px 20px',
                        background: '#FAF7F2',
                        color: '#040605',
                        fontSize: '14px',
                        fontWeight: 500,
                        lineHeight: 1.4,
                        letterSpacing: '-0.1px',
                        wordBreak: 'break-word',
                      }}
                    >
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="aurelius-msg"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: '6px',
                      maxWidth: '94%',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '11px',
                        fontWeight: 600,
                        color: 'rgba(250, 247, 242, 0.45)',
                        letterSpacing: '0.02em',
                      }}
                    >
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          background: '#FAF7F2',
                          display: 'inline-block',
                        }}
                      />
                      <span>Aurelius</span>
                      <span style={{ fontWeight: 400, opacity: 0.65 }}>· {msg.time}</span>
                    </div>

                    <div
                      style={{
                        fontSize: '14px',
                        color: 'rgba(250, 247, 242, 0.9)',
                        lineHeight: 1.55,
                        letterSpacing: '-0.08px',
                        wordBreak: 'break-word',
                      }}
                    >
                      {renderFormattedText(msg.text)}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(msg.id, msg.text)}
                      style={{
                        marginTop: '2px',
                        padding: '4px 8px',
                        borderRadius: '8px',
                        background: 'transparent',
                        border: 'none',
                        color: 'rgba(250, 247, 242, 0.4)',
                        fontSize: '11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                      }}
                    >
                      {copiedId === msg.id ? <Check size={12} color="#FAF7F2" /> : <Copy size={12} />}
                      <span>{copiedId === msg.id ? (isEn ? 'Copied' : 'Copié') : (isEn ? 'Copy' : 'Copier')}</span>
                    </button>
                  </div>
                )
              )}

              {/* Indicateur de réflexion dynamique (ThinkingOrbs qui morph selon l'étape) */}
              {isThinking && (() => {
                const currentStage = thinkingStagePlan[thinkingStep] || {
                  state: 'thinking' as ThinkingOrbsState,
                  label: isEn ? 'Thinking…' : 'Réflexion…',
                };
                return (
                  <div
                    className="aurelius-msg"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      padding: '6px 2px',
                    }}
                  >
                    <ThinkingOrbs state={currentStage.state} size={42} tone="current" interactive={false}>
                      <ThinkingOrbs.Label shimmer>{currentStage.label}</ThinkingOrbs.Label>
                    </ThinkingOrbs>
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* Bandeau de suggestions rapides ancré juste au-dessus de la barre de saisie */}
        {!hasMessages && (
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              gap: '8px',
              overflowX: 'auto',
              WebkitOverflowScrolling: 'touch',
              scrollbarWidth: 'none',
              padding: '4px 16px 6px 16px',
            }}
          >
            {quickSuggestions.map((s) => (
              <button
                key={s.title}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => sendMessage(s.prompt)}
                style={{
                  flexShrink: 0,
                  padding: '9px 14px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.055)',
                  border: '1px solid rgba(255, 255, 255, 0.11)',
                  color: 'rgba(250, 247, 242, 0.9)',
                  fontSize: '12.5px',
                  fontWeight: 500,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  transition: 'background 150ms ease, transform 120ms ease',
                  WebkitTapHighlightColor: 'transparent',
                }}
              >
                {s.title}
              </button>
            ))}
          </div>
        )}

        {/* Barre de saisie en bas façon iOS natif */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          style={{
            flexShrink: 0,
            padding: isFocused
              ? '8px 14px 10px 14px'
              : '8px 14px max(16px, env(safe-area-inset-bottom, 16px)) 14px',
            background: 'linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, #000000 26%)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '8px',
              padding: '6px 6px 6px 15px',
              borderRadius: '26px',
              background: '#0A0A0B',
              border: isFocused
                ? '1px solid rgba(255, 255, 255, 0.26)'
                : '1px solid rgba(255, 255, 255, 0.1)',
              transition: 'border-color 160ms ease',
            }}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              maxLength={400}
              enterKeyHint="send"
              placeholder={isEn ? 'Ask Aurelius…' : 'Écrire à Aurelius…'}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(100, e.target.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  sendMessage(input);
                }
              }}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#FAF7F2',
                fontSize: '16px',
                lineHeight: 1.38,
                padding: '7px 0',
                resize: 'none',
                maxHeight: '100px',
                fontFamily: 'inherit',
              }}
            />

            <button
              type="submit"
              disabled={!canSend}
              aria-label={isEn ? 'Send' : 'Envoyer'}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                flexShrink: 0,
                background: canSend ? '#FAF7F2' : 'rgba(255, 255, 255, 0.08)',
                border: 'none',
                color: canSend ? '#040605' : 'rgba(250, 247, 242, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: canSend ? 'pointer' : 'default',
                transition: 'background 150ms ease, color 150ms ease, transform 120ms ease',
              }}
            >
              <ArrowUp size={18} strokeWidth={2.2} />
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
