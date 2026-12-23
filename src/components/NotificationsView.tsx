import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCheck,
  Clock,
  Send,
  ShieldCheck,
  UserPlus,
  CreditCard,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Activity,
  Smartphone,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  formatReminderHourLabel,
  getNotificationPermissionStatus,
  getNotificationTimestampMs,
  isDeviceShadeAlertsEnabled,
  requestMobileNotificationPermission,
  setDeviceShadeAlertsEnabled,
  showMobileNotification,
  type MobileNotificationPermission,
} from '../lib/notifications';
import type {
  AppTab,
  NotificationType,
  SocietyNotification,
  UserRole,
} from '../types/ids';

interface NotificationsViewProps {
  currentUid: string;
  userRole: UserRole;
  notificationsEnabled: boolean;
  dailyDueReminderHour: number;
  lastDueReminderDate?: string;
  runningMonthKey: string;
  runningMonthDueCount: number;
  notifications: SocietyNotification[];
  onToggleNotifications: (enabled: boolean) => Promise<void>;
  onUpdateReminderHour: (hour: number) => Promise<void>;
  onSendDueRemindersNow: () => Promise<{ createdCount: number; skippedCount: number }>;
  onMarkRead: (notification: SocietyNotification) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onNavigate: (tab: AppTab) => void;
}

type FilterKey = 'all' | 'unread' | 'due' | 'payments' | 'requests_activity';

const ROLE_BADGE_LABELS: Record<UserRole | '', { bn: string; en: string }> = {
  owner: { bn: 'Super Admin', en: 'Super Admin' },
  admin: { bn: 'Admin', en: 'Admin' },
  accounts: { bn: 'অ্যাকাউন্টস', en: 'Accounts' },
  member: { bn: 'সদস্য', en: 'Member' },
  '': { bn: 'সিস্টেম', en: 'System' },
};

function getTypeMeta(type: NotificationType) {
  switch (type) {
    case 'due_reminder':
      return {
        icon: Clock,
        tone: 'text-amber-700 bg-amber-50 border-amber-200',
        labelBn: 'ডিউ রিমাইন্ডার',
        labelEn: 'Due Reminder',
      };
    case 'payment_submitted':
      return {
        icon: CreditCard,
        tone: 'text-sky-700 bg-sky-50 border-sky-200',
        labelBn: 'জমা এন্ট্রি',
        labelEn: 'Payment Entry',
      };
    case 'payment_approved':
      return {
        icon: CheckCircle2,
        tone: 'text-emerald-800 bg-emerald-50 border-emerald-200',
        labelBn: 'অনুমোদিত',
        labelEn: 'Approved',
      };
    case 'payment_rejected':
      return {
        icon: XCircle,
        tone: 'text-rose-700 bg-rose-50 border-rose-200',
        labelBn: 'প্রত্যাখ্যাত',
        labelEn: 'Rejected',
      };
    case 'payment_cancelled':
      return {
        icon: AlertCircle,
        tone: 'text-rose-700 bg-rose-50 border-rose-200',
        labelBn: 'বাতিল',
        labelEn: 'Cancelled',
      };
    case 'member_request':
      return {
        icon: UserPlus,
        tone: 'text-indigo-700 bg-indigo-50 border-indigo-200',
        labelBn: 'সদস্য অনুরোধ',
        labelEn: 'Member Request',
      };
    default:
      return {
        icon: Activity,
        tone: 'text-slate-700 bg-slate-100 border-slate-200',
        labelBn: 'অ্যাক্টিভিটি',
        labelEn: 'Activity',
      };
  }
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  currentUid,
  userRole,
  notificationsEnabled,
  dailyDueReminderHour,
  lastDueReminderDate,
  runningMonthKey,
  runningMonthDueCount,
  notifications,
  onToggleNotifications,
  onUpdateReminderHour,
  onSendDueRemindersNow,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
}) => {
  const { lang, tr, formatDigits, formatMonthFull } = useLanguage();
  const canControlSystem = userRole === 'owner' || userRole === 'accounts';
  const canOpenQueue = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';

  const [permission, setPermission] = useState<MobileNotificationPermission>(() =>
    getNotificationPermissionStatus()
  );
  const [deviceAlertsOn, setDeviceAlertsOn] = useState<boolean>(() =>
    isDeviceShadeAlertsEnabled()
  );
  const [filter, setFilter] = useState<FilterKey>('all');
  const [busyToggle, setBusyToggle] = useState(false);
  const [busyHour, setBusyHour] = useState(false);
  const [busySendDue, setBusySendDue] = useState(false);
  const [busyMarkAll, setBusyMarkAll] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.readByUids.includes(currentUid)).length,
    [notifications, currentUid]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !n.readByUids.includes(currentUid);
      if (filter === 'due') return n.type === 'due_reminder';
      if (filter === 'payments') {
        return (
          n.type === 'payment_submitted' ||
          n.type === 'payment_approved' ||
          n.type === 'payment_rejected' ||
          n.type === 'payment_cancelled'
        );
      }
      if (filter === 'requests_activity') {
        return n.type === 'member_request' || n.type === 'activity';
      }
      return true;
    });
  }, [notifications, filter, currentUid]);

  const handleEnableMobileAlerts = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const nextPerm = await requestMobileNotificationPermission();
    setPermission(nextPerm);
    if (nextPerm === 'granted') {
      setDeviceShadeAlertsEnabled(true);
      setDeviceAlertsOn(true);
      setStatusMsg(
        tr(
          'মোবাইল নোটিফিকেশন চালু হয়েছে — এখন নতুন বার্তা ফোনের নোটিফিকেশন বারে দেখা যাবে।',
          'Mobile notifications enabled — new alerts will appear in your notification shade.'
        )
      );
      await showMobileNotification(
        tr('IDS নোটিফিকেশন চালু হয়েছে', 'IDS Notifications Enabled'),
        tr(
          'ডিউ রিমাইন্ডার, জমা ও অনুমোদনের সব বার্তা এখন এখানে দেখা যাবে।',
          'Due reminders, deposit entries, and approvals will now appear here.'
        ),
        'ids_enabled_test'
      );
    } else if (nextPerm === 'denied') {
      setErrorMsg(
        tr(
          'ব্রাউজার বা ফোনের সেটিংস থেকে নোটিফিকেশন ব্লক করা আছে। অনুগ্রহ করে সাইট সেটিংসে গিয়ে Allow করুন।',
          'Notifications are blocked in your browser/phone settings. Please allow them in site settings.'
        )
      );
    } else {
      setErrorMsg(
        tr(
          'এই ব্রাউজারটি মোবাইল নোটিফিকেশন সাপোর্ট করে না, তবে অ্যাপের ভেতরে সব নোটিফিকেশন জমা থাকবে।',
          'This browser does not support mobile shade alerts, but all notifications will remain inside the app.'
        )
      );
    }
  };

  const handleToggleDeviceAlerts = () => {
    const next = !deviceAlertsOn;
    setDeviceShadeAlertsEnabled(next);
    setDeviceAlertsOn(next);
    setStatusMsg(
      next
        ? tr('এই ডিভাইসে নোটিফিকেশন বার অ্যালার্ট চালু হয়েছে।', 'Notification shade alerts enabled on this device.')
        : tr('এই ডিভাইসে নোটিফিকেশন বার অ্যালার্ট বন্ধ রাখা হয়েছে।', 'Notification shade alerts muted on this device.')
    );
  };

  const handleSendTestAlert = async () => {
    setErrorMsg(null);
    const ok = await showMobileNotification(
      tr('IDS টেস্ট নোটিফিকেশন', 'IDS Test Notification'),
      tr(
        'আপনার ফোনের নোটিফিকেশন বার (শাটার) সঠিকভাবে কাজ করছে।',
        'Your device notification shade is working properly.'
      ),
      `ids_test_${Date.now()}`
    );
    if (ok) {
      setStatusMsg(
        tr('টেস্ট নোটিফিকেশন ফোনের শাটারে পাঠানো হয়েছে।', 'Test alert sent to your notification shade.')
      );
    } else {
      setErrorMsg(
        tr(
          'প্রথমে উপরের বাটন থেকে নোটিফিকেশন অনুমতি (Allow) দিন।',
          'Please allow notification permission first using the button above.'
        )
      );
    }
  };

  const handleSystemToggle = async () => {
    if (!canControlSystem) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyToggle(true);
    try {
      await onToggleNotifications(!notificationsEnabled);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tr('আপডেট করা যায়নি।', 'Failed to update.'));
    } finally {
      setBusyToggle(false);
    }
  };

  const handleHourChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (!canControlSystem) return;
    const hour = Number(e.target.value);
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyHour(true);
    try {
      await onUpdateReminderHour(hour);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tr('সময় আপডেট করা যায়নি।', 'Failed to update hour.'));
    } finally {
      setBusyHour(false);
    }
  };

  const handleTriggerDueNow = async () => {
    if (!canControlSystem) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusySendDue(true);
    try {
      const res = await onSendDueRemindersNow();
      if (res.createdCount > 0) {
        setStatusMsg(
          tr(
            `${formatDigits(res.createdCount)} জন বাকি সদস্যের জন্য ডিউ নোটিফিকেশন পাঠানো হয়েছে।`,
            `Sent due notifications for ${res.createdCount} member(s).`
          )
        );
      } else {
        setStatusMsg(
          tr(
            'আজকের ডিউ নোটিফিকেশন ইতিমধ্যেই পাঠানো হয়েছে অথবা কোনো সদস্য বাকি নেই।',
            'Today’s due reminders have already been sent or no members are due.'
          )
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tr('ডিউ নোটিফিকেশন পাঠানো যায়নি।', 'Failed to send due reminders.'));
    } finally {
      setBusySendDue(false);
    }
  };

  const handleMarkAll = async () => {
    if (unreadCount === 0) return;
    setBusyMarkAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setBusyMarkAll(false);
    }
  };

  const formatCreatedAt = (createdAt: unknown) => {
    const ms = getNotificationTimestampMs(createdAt);
    if (!ms) return tr('এইমাত্র', 'Just now');
    try {
      return new Date(ms).toLocaleString(lang === 'en' ? 'en-US' : 'bn-BD', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const hourOptions = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20];

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-900 shrink-0" />
            <span>{tr('নোটিফিকেশন বার ও রিমাইন্ডার', 'Notifications & Reminders')}</span>
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            {tr(
              'চলতি মাসের ডিউ রিমাইন্ডার, জমা এন্ট্রি, অনুমোদন/প্রত্যাখ্যান এবং নতুন সদস্য অনুরোধ সব এখানে জমা থাকে।',
              'Running-month due reminders, deposit entries, approvals, rejections, and member requests are logged here.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-center min-w-[88px]">
            <p className="text-[11px] font-medium text-emerald-800">{tr('অপঠিত', 'Unread')}</p>
            <p className="text-lg font-bold text-emerald-950 font-mono-num">
              {formatDigits(unreadCount)}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              disabled={busyMarkAll}
              className="vs-glossy-option min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <CheckCheck className="w-4 h-4 text-emerald-800" />
              <span>{tr('সব পড়া হয়েছে', 'Mark all read')}</span>
            </button>
          )}
        </div>
      </section>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-950 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Control Grid: Device Mobile Shade + System Controls (Accounts & Super Admin only) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Mobile Notification Shade Card (Every user) */}
        <section className="vs-glossy-card rounded-2xl p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-1.5">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-900 shrink-0" />
              <span>{tr('মোবাইল শাটার (Notification Bar) অ্যালার্ট', 'Mobile Notification Shade Alerts')}</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'এটি চালু থাকলে নতুন বার্তা আসার সাথে সাথে মোবাইলের উপর থেকে শাটার নামালেই নোটিফিকেশন দেখা যাবে।',
                'When enabled, new alerts appear directly in your phone’s pull-down notification shade.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {permission !== 'granted' ? (
              <button
                type="button"
                onClick={handleEnableMobileAlerts}
                className="vs-glossy-option-active min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-2"
              >
                <BellRing className="w-4 h-4" />
                <span>{tr('ফোনে নোটিফিকেশন চালু করুন', 'Enable Phone Alerts')}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleToggleDeviceAlerts}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 ${
                    deviceAlertsOn ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
                  }`}
                >
                  {deviceAlertsOn ? <BellRing className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                  <span>
                    {deviceAlertsOn
                      ? tr('এই ডিভাইসে চালু', 'On for this device')
                      : tr('এই ডিভাইসে বন্ধ', 'Muted on this device')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  className="vs-glossy-option min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5 text-emerald-800" />
                  <span>{tr('টেস্ট অ্যালার্ট পাঠান', 'Send Test Alert')}</span>
                </button>
              </>
            )}
          </div>
          {permission === 'denied' && (
            <p className="text-[11px] text-rose-700">
              {tr(
                'বর্তমানে ব্লক করা আছে — ব্রাউজারের Lock/Settings আইকন থেকে Notifications Allow করুন।',
                'Currently blocked — allow Notifications from your browser site settings.'
              )}
            </p>
          )}
        </section>

        {/* System Controls Card — Editable ONLY by Accounts & Super Admin */}
        <section className="vs-glossy-card rounded-2xl p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-900 shrink-0" />
                <span>{tr('নোটিফিকেশন সিস্টেম কন্ট্রোল', 'Notification System Control')}</span>
              </h2>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border shrink-0 ${
                  notificationsEnabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {notificationsEnabled ? tr('চালু', 'ON') : tr('বন্ধ', 'OFF')}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {canControlSystem
                ? tr(
                    'শুধুমাত্র অ্যাকাউন্টস ও Super Admin এই সিস্টেম চালু/বন্ধ এবং প্রতিদিনের ডিউ রিমাইন্ডার নিয়ন্ত্রণ করতে পারবেন।',
                    'Only Accounts and Super Admin can turn notifications ON/OFF and manage daily due reminders.'
                  )
                : tr(
                    'এই সিস্টেম চালু/বন্ধ করার ক্ষমতা শুধুমাত্র অ্যাকাউন্টস ও Super Admin-এর কাছে সংরক্ষিত।',
                    'Only Accounts and Super Admin can turn the notification system ON or OFF.'
                  )}
            </p>
          </div>

          {canControlSystem ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSystemToggle}
                  disabled={busyToggle}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-60 ${
                    notificationsEnabled
                      ? 'vs-glossy-option text-rose-700'
                      : 'vs-glossy-option-active'
                  }`}
                >
                  {notificationsEnabled ? (
                    <>
                      <BellOff className="w-4 h-4" />
                      <span>{tr('সিস্টেম বন্ধ করুন', 'Turn System OFF')}</span>
                    </>
                  ) : (
                    <>
                      <BellRing className="w-4 h-4" />
                      <span>{tr('সিস্টেম চালু করুন', 'Turn System ON')}</span>
                    </>
                  )}
                </button>

                <label className="flex items-center gap-2 text-xs text-slate-700 font-semibold">
                  <span>{tr('দৈনিক সময়:', 'Daily time:')}</span>
                  <select
                    value={dailyDueReminderHour}
                    onChange={handleHourChange}
                    disabled={busyHour}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                  >
                    {hourOptions.map((h) => (
                      <option key={h} value={h}>
                        {formatReminderHourLabel(h, lang)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                <div className="text-[11px] text-slate-600 leading-snug">
                  <p>
                    {tr(
                      `চলতি মাস (${formatMonthFull(runningMonthKey)}): বাকি ${formatDigits(runningMonthDueCount)} জন সদস্য`,
                      `Running month (${formatMonthFull(runningMonthKey)}): ${runningMonthDueCount} member(s) due`
                    )}
                  </p>
                  {lastDueReminderDate && (
                    <p className="text-slate-500">
                      {tr(
                        `সর্বশেষ দৈনিক রিমাইন্ডার: ${formatDigits(lastDueReminderDate)}`,
                        `Last daily dispatch: ${lastDueReminderDate}`
                      )}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleTriggerDueNow}
                  disabled={busySendDue || !notificationsEnabled || runningMonthDueCount === 0}
                  className="vs-glossy-option-active min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {busySendDue
                      ? tr('পাঠানো হচ্ছে...', 'Sending...')
                      : tr('এখনই ডিউ নোটিফিকেশন পাঠান', 'Send Due Reminders Now')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
              {tr(
                `দৈনিক ডিউ রিমাইন্ডার নির্ধারিত: প্রতিদিন ${formatReminderHourLabel(dailyDueReminderHour, 'bn')}`,
                `Daily due reminder schedule: ${formatReminderHourLabel(dailyDueReminderHour, 'en')} daily`
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            {tr(
              'নোট: অনুমোদনের মূল দায়িত্ব অ্যাকাউন্টসের। Super Admin সরাসরি কোনো কাজ করলে তাঁর নাম ও রোল নোটিফিকেশনে উল্লেখ থাকবে। অ্যাপ/PWA চালু থাকলে প্রতিদিন নির্ধারিত সময়ে (সকাল ১০টায়) অটো রিমাইন্ডার যায়; অ্যাপ পুরোপুরি বন্ধ থাকা অবস্থায় পুশ পাঠাতে ব্যাকএন্ড FCM/Cloud Scheduler প্রয়োজন।',
              'Note: Accounts normally approves deposits; any direct Super Admin action records their name and role. Daily 10:00 AM reminders fire automatically when the app/PWA is open or resumed (true background push while fully closed requires FCM + Cloud Scheduler).'
            )}
          </p>
        </section>
      </div>

      {/* Filter Tabs */}
      <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl overflow-x-auto">
        {(
          [
            { id: 'all', bn: `সব (${formatDigits(notifications.length)})`, en: `All (${notifications.length})` },
            { id: 'unread', bn: `অপঠিত (${formatDigits(unreadCount)})`, en: `Unread (${unreadCount})` },
            { id: 'due', bn: 'ডিউ রিমাইন্ডার', en: 'Due Reminders' },
            { id: 'payments', bn: 'জমা ও অনুমোদন', en: 'Deposits & Approvals' },
            { id: 'requests_activity', bn: 'অনুরোধ ও অ্যাক্টিভিটি', en: 'Requests & Activity' },
          ] as Array<{ id: FilterKey; bn: string; en: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
              filter === tab.id ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
            }`}
          >
            {tr(tab.bn, tab.en)}
          </button>
        ))}
      </div>

      {/* Notification List */}
      {filteredNotifications.length === 0 ? (
        <section className="vs-glossy-card rounded-2xl p-10 text-center space-y-2">
          <Bell className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            {tr('এখনো কোনো নোটিফিকেশন নেই', 'No notifications yet')}
          </p>
          <p className="text-xs text-slate-500">
            {tr(
              'নতুন ডিউ রিমাইন্ডার, জমা এন্ট্রি, অনুমোদন বা অনুরোধ এলে এখানে জমা হবে।',
              'New due reminders, deposit entries, approvals, and requests will appear here.'
            )}
          </p>
        </section>
      ) : (
        <section className="space-y-2.5">
          {filteredNotifications.map((item) => {
            const isRead = item.readByUids.includes(currentUid);
            const meta = getTypeMeta(item.type);
            const Icon = meta.icon;
            const actorRoleLabel =
              lang === 'en'
                ? ROLE_BADGE_LABELS[item.actorRole || ''].en
                : ROLE_BADGE_LABELS[item.actorRole || ''].bn;
            const isSuperAdminAction = item.actorRole === 'owner';

            const handleOpen = async () => {
              if (!isRead) {
                await onMarkRead(item);
              }
              if (item.type === 'member_request' && (userRole === 'owner' || userRole === 'admin')) {
                onNavigate('roles');
              } else if (item.type === 'payment_submitted' && canOpenQueue) {
                onNavigate('accounts_queue');
              } else if (
                item.type === 'due_reminder' ||
                item.type === 'payment_approved' ||
                item.type === 'payment_rejected' ||
                item.type === 'payment_cancelled'
              ) {
                onNavigate('payment');
              }
            };

            return (
              <article
                key={item.recordId}
                className={`vs-glossy-card rounded-2xl p-4 sm:p-5 transition border ${
                  isRead ? 'border-slate-200/70 opacity-90' : 'border-emerald-300 bg-emerald-50/35'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.tone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleOpen}
                        className="text-left min-w-0 flex items-center gap-2 group"
                      >
                        {!isRead && (
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"
                          />
                        )}
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-900 truncate">
                          {item.title}
                        </h3>
                      </button>
                      <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0">
                        {formatCreatedAt(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {item.message}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-slate-600">
                          {tr(meta.labelBn, meta.labelEn)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`font-semibold ${
                            isSuperAdminAction ? 'text-indigo-800' : 'text-slate-700'
                          }`}
                        >
                          {tr('করেছেন:', 'By:')} {item.actorName} ({actorRoleLabel})
                        </span>
                        {item.forMonth && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-500 font-mono-num">
                              {formatMonthFull(item.forMonth)}
                            </span>
                          </>
                        )}
                      </div>

                      {!isRead && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(item)}
                          className="vs-glossy-option min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold text-emerald-900 whitespace-nowrap"
                        >
                          {tr('পড়া হয়েছে', 'Mark read')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
};
