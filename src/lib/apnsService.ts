// Apple Push Notification Service (APNs) & Smart Ring Alert Engine

export interface PushNotificationPayload {
  id: string;
  title: string;
  body: string;
  category: 'battery' | 'sleep' | 'vrc' | 'workout' | 'anomaly';
  timestamp: number;
  read: boolean;
}

const STORAGE_KEY = 'vyta_push_notifications';
const SETTINGS_KEY = 'aurel_notif_settings';

export interface NotificationSettings {
  batteryEnabled: boolean;
  anomalyEnabled: boolean;
}

const DEFAULT_SETTINGS: NotificationSettings = {
  batteryEnabled: true,
  anomalyEnabled: true,
};

export const getNotificationSettings = (): NotificationSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    return {
      batteryEnabled: parsed.batteryEnabled ?? true,
      anomalyEnabled: parsed.anomalyEnabled ?? true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const saveNotificationSettings = (next: NotificationSettings) => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('aurel:notif-settings-changed', { detail: next }));
  } catch (_) {}
};

const DEFAULT_NOTIFICATIONS: PushNotificationPayload[] = [];

export const getStoredNotifications = (): PushNotificationPayload[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATIONS;
    return JSON.parse(raw);
  } catch {
    return DEFAULT_NOTIFICATIONS;
  }
};

export const saveNotifications = (notifs: PushNotificationPayload[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifs.slice(0, 50)));
  } catch (_) {}
};

function postNativeNotificationMessage(payload: Record<string, unknown>): boolean {
  try {
    const webkit = (window as unknown as {
      webkit?: { messageHandlers?: { vytaNotification?: { postMessage: (msg: unknown) => void } } };
    }).webkit;
    if (webkit?.messageHandlers?.vytaNotification) {
      webkit.messageHandlers.vytaNotification.postMessage(payload);
      return true;
    }
  } catch (_) {}
  return false;
}

export const requestBrowserNotificationPermission = async (): Promise<boolean> => {
  const sentNative = postNativeNotificationMessage({ action: 'requestPermission' });
  if (!('Notification' in window)) return sentNative;
  try {
    const res = await Notification.requestPermission();
    return res === 'granted' || sentNative;
  } catch {
    return sentNative;
  }
};

export const isCategoryEnabled = (category: PushNotificationPayload['category']): boolean => {
  const settings = getNotificationSettings();
  if (category === 'battery') return settings.batteryEnabled;
  if (category === 'anomaly') return settings.anomalyEnabled;
  return true;
};

export const schedulePlannedPush = (
  identifier: string,
  title: string,
  body: string,
  delaySeconds: number,
  category: PushNotificationPayload['category'] = 'battery'
) => {
  if (!isCategoryEnabled(category)) return;
  postNativeNotificationMessage({
    action: 'schedulePlanned',
    identifier,
    title,
    body,
    delaySeconds: Math.max(1, Math.round(delaySeconds)),
    category,
  });
};

export const scheduleDailyPush = (
  identifier: string,
  title: string,
  body: string,
  hour: number,
  minute: number,
  category: PushNotificationPayload['category'] = 'sleep'
) => {
  if (!isCategoryEnabled(category)) return;
  postNativeNotificationMessage({
    action: 'scheduleDaily',
    identifier,
    title,
    body,
    hour,
    minute,
    category,
  });
};

export const cancelPlannedPush = (identifiers: string | string[]) => {
  const list = Array.isArray(identifiers) ? identifiers : [identifiers];
  if (list.length === 0) return;
  postNativeNotificationMessage({
    action: 'cancelPlanned',
    identifiers: list,
  });
};

export const dispatchApplePush = (
  title: string,
  body: string,
  category: PushNotificationPayload['category'] = 'battery'
) => {
  if (!isCategoryEnabled(category)) return;
  const notifs = getStoredNotifications();
  const newNotif: PushNotificationPayload = {
    id: `notif-${Date.now()}`,
    title,
    body,
    category,
    timestamp: Date.now(),
    read: false,
  };
  saveNotifications([newNotif, ...notifs]);

  // Native iOS UNUserNotificationCenter local alert
  postNativeNotificationMessage({
    action: 'schedule',
    title,
    body,
    category,
  });

  // Web Notification API fallback when running outside native iOS shell
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/assets/ring/ring-gold.png',
        badge: '/assets/ring/ring-gold.png',
      });
    } catch (e) {
      console.warn('Native notification dispatch fallback:', e);
    }
  }
};
