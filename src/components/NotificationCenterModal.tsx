import React, { useState } from 'react';
import { useModalAnimation } from '../hooks/useModalAnimation';
import {
  getStoredNotifications,
  saveNotifications,
  requestBrowserNotificationPermission,
  dispatchApplePush,
  getNotificationSettings,
  saveNotificationSettings,
  NotificationSettings,
  PushNotificationPayload,
} from '../lib/apnsService';
import { Bell, X, Battery, AlertTriangle, Shield } from 'lucide-react';

interface NotificationCenterModalProps {
  onClose: () => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({ onClose }) => {
  const { isClosing, handleClose } = useModalAnimation(onClose);
  const [notifs, setNotifs] = useState<PushNotificationPayload[]>(getStoredNotifications());
  const [settings, setSettings] = useState<NotificationSettings>(getNotificationSettings());
  const [permGranted, setPermGranted] = useState<boolean>(
    'Notification' in window && Notification.permission === 'granted'
  );

  const toggleSetting = (key: keyof NotificationSettings) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    saveNotificationSettings(next);
  };

  const handleAskPermission = async () => {
    const ok = await requestBrowserNotificationPermission();
    setPermGranted(ok);
  };

  const handleSendTest = (type: 'battery' | 'sleep' | 'vrc') => {
    if (type === 'battery') {
      dispatchApplePush('🔋 Bague Aurel Ring One', 'Charge à 100% — Prête pour 7 jours d\'autonomie continue.', 'battery');
    } else if (type === 'sleep') {
      dispatchApplePush('🌙 Préparation au Sommeil', 'Température corporelle en baisse. Fenêtre idéale dans 20 min.', 'sleep');
    } else {
      dispatchApplePush('⚡ Récupération VRC', 'VRC à 64 ms (+12%) : Score de vitalité optimal (91/100).', 'vrc');
    }
    setNotifs(getStoredNotifications());
  };

  const handleClear = () => {
    saveNotifications([]);
    setNotifs([]);
  };

  return (
    <div className={`modal-backdrop ${isClosing ? "is-closing" : ""}`} onClick={handleClose}>
      <div
        className={`modal-sheet ${isClosing ? "is-closing" : ""}`}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '420px', padding: '22px 18px', background: '#0D0E12', borderRadius: '24px' }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'rgba(255, 255, 255, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Bell size={18} color="#FFFFFF" />
            </div>
            <div>
              <h2 style={{ fontSize: '17px', fontWeight: 700, margin: 0, color: '#FFFFFF' }}>
                Centre d'Alertes Apple APNs
              </h2>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                Notifications push Apple sécurisées
              </span>
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: '50%', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#FFF' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Permission Banner */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: '16px',
          padding: '14px',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#FFF' }}>
              Autorisation Système
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
              {permGranted ? '🟢 Notifications système autorisées' : 'Activer les alertes sur votre appareil'}
            </div>
          </div>

          {!permGranted && (
            <button
              onClick={handleAskPermission}
              style={{
                background: '#FFFFFF',
                color: '#000',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '11.5px',
                cursor: 'pointer',
              }}
            >
              Activer
            </button>
          )}
        </div>

        {/* Alert Preferences */}
        <div style={{
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid rgba(255, 255, 255, 0.07)',
          borderRadius: '16px',
          padding: '10px 14px',
          marginBottom: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          {[
            {
              key: 'batteryEnabled' as const,
              icon: <Battery size={14} color="#FAF7F2" />,
              title: 'Batterie (≤ 20 % & 100 %)',
              desc: 'Inclut les rappels planifiés si l’app se ferme',
            },
            {
              key: 'anomalyEnabled' as const,
              icon: <AlertTriangle size={14} color="#FF5A52" />,
              title: 'Détection d’anomalies',
              desc: 'Température, VRC, SpO2 bas ou FC inhabituelle',
            },
          ].map((item) => {
            const active = settings[item.key];
            return (
              <div
                key={item.key}
                onClick={() => toggleSetting(item.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div style={{ flexShrink: 0 }}>{item.icon}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#FFF' }}>{item.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{item.desc}</div>
                  </div>
                </div>
                <div style={{
                  width: '40px',
                  height: '22px',
                  borderRadius: '999px',
                  background: active ? '#34C759' : 'rgba(255,255,255,0.16)',
                  position: 'relative',
                  transition: 'background 0.2s ease',
                  flexShrink: 0,
                }}>
                  <div style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: '#FFF',
                    position: 'absolute',
                    top: '2px',
                    left: active ? '20px' : '2px',
                    transition: 'left 0.2s ease',
                  }} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Notifications History List */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Historique des alertes
            </span>
            {notifs.length > 0 && (
              <button
                onClick={handleClear}
                style={{ background: 'transparent', border: 'none', color: '#888', fontSize: '11px', cursor: 'pointer' }}
              >
                Effacer tout
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
            {notifs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-tertiary)', fontSize: '12px' }}>
                Aucune alerte en attente
              </div>
            ) : (
              notifs.map(n => (
                <div
                  key={n.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '12px',
                    background: n.category === 'anomaly' ? 'rgba(255, 90, 82, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                    border: n.category === 'anomaly' ? '1px solid rgba(255, 90, 82, 0.25)' : '1px solid rgba(255, 255, 255, 0.06)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '10px',
                  }}
                >
                  <div style={{ marginTop: '2px', flexShrink: 0 }}>
                    {n.category === 'anomaly' ? (
                      <AlertTriangle size={14} color="#FF5A52" />
                    ) : n.category === 'battery' ? (
                      <Battery size={14} color="#FAF7F2" />
                    ) : (
                      <Bell size={14} color="var(--text-secondary)" />
                    )}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#FFF', marginBottom: '2px' }}>
                      {n.title}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                      {n.body}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Security badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--text-tertiary)', fontSize: '11px', marginTop: '16px' }}>
          <Shield size={12} />
          <span>Certifié Apple APNs • Chiffrement HTTP/2 Token-based</span>
        </div>
      </div>
    </div>
  );
};
