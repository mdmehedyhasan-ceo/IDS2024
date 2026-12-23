export type MobileNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export function getNotificationPermissionStatus(): MobileNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as MobileNotificationPermission;
}

export async function requestMobileNotificationPermission(): Promise<MobileNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result as MobileNotificationPermission;
  } catch {
    return getNotificationPermissionStatus();
  }
}

export async function showMobileNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || `ids_${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
      const readyReg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (readyReg) {
        await readyReg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification constructor below
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalCompactDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function isAtOrPastReminderHour(hour = 10, now = new Date()): boolean {
  const clamped = Math.max(0, Math.min(23, Math.round(hour)));
  return now.getHours() >= clamped;
}

export function formatReminderHourLabel(hour: number, lang: 'bn' | 'en'): string {
  const h = Math.max(0, Math.min(23, Math.round(hour)));
  const isPM = h >= 12;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  if (lang === 'en') {
    return `${h12}:00 ${isPM ? 'PM' : 'AM'}`;
  }
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  const bnH = String(h12).replace(/\d/g, (d) => bnDigits[Number(d)] ?? d);
  const period =
    h < 6 ? 'রাত' : h < 12 ? 'সকাল' : h < 16 ? 'দুপুর' : h < 19 ? 'বিকাল' : 'রাত';
  return `${period} ${bnH}:০০`;
}

export function getNotificationTimestampMs(createdAt: unknown): number {
  if (!createdAt) return 0;
  if (typeof createdAt === 'object' && createdAt !== null) {
    const maybe = createdAt as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        return maybe.toMillis();
      } catch {
        return 0;
      }
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const ms = new Date(createdAt).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export function getDeviceShadePreferenceKey(): string {
  return 'ids_mobile_shade_alerts_enabled';
}

export function isDeviceShadeAlertsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const saved = window.localStorage.getItem(getDeviceShadePreferenceKey());
  return saved === null ? true : saved === 'true';
}

export function setDeviceShadeAlertsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getDeviceShadePreferenceKey(), enabled ? 'true' : 'false');
}
