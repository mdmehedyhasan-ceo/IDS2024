import React, { useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Users,
  Briefcase,
  FileSpreadsheet,
  Download,
  RefreshCw,
  Lock,
  LogOut,
  WifiOff,
  PanelLeftOpen,
  PanelLeftClose,
  UserCircle,
  ClipboardCheck,
  UserCog,
  Bell,
} from 'lucide-react';
import type { AppTab, MemberControllableTab, UserRole } from '../types/ids';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { LanguageToggle, useLanguage } from '../contexts/LanguageContext';

interface NavigationChromeProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  userRole: UserRole;
  memberAllowedTabs?: MemberControllableTab[];
  pendingSyncCount: number;
  pendingApprovalCount: number;
  unreadNotificationCount: number;
  hasGoogleToken: boolean;
  isSyncing: boolean;
  onQuickSync: () => void;
  onLockOrSignOut: () => void;
  ownerPhotoUrl?: string;
  ownerName?: string;
  isGoogleAuth?: boolean;
}

const ROLE_LABELS: Record<UserRole, { bn: string; en: string }> = {
  owner: { bn: 'Super Admin', en: 'Super Admin' },
  admin: { bn: 'Admin', en: 'Admin' },
  accounts: { bn: 'অ্যাকাউন্টস', en: 'Accounts' },
  member: { bn: 'সদস্য', en: 'Member' },
};

const ALL_NAV_ITEMS: Array<{
  id: AppTab;
  labelBn: string;
  labelEn: string;
  shortBn: string;
  shortEn: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', shortBn: 'হোম', shortEn: 'Home', roles: ['owner', 'admin', 'accounts', 'member'], icon: LayoutDashboard },
  { id: 'payment', labelBn: 'জমা এন্ট্রি', labelEn: 'Payment Entry', shortBn: 'জমা', shortEn: 'Pay', roles: ['owner', 'admin', 'accounts', 'member'], icon: PlusCircle },
  { id: 'accounts_queue', labelBn: 'অনুমোদন', labelEn: 'Approvals', shortBn: 'অনুমোদন', shortEn: 'Approve', roles: ['owner', 'admin', 'accounts'], icon: ClipboardCheck },
  { id: 'notifications', labelBn: 'নোটিফিকেশন', labelEn: 'Notifications', shortBn: 'নোটিফাই', shortEn: 'Alerts', roles: ['owner', 'admin', 'accounts', 'member'], icon: Bell },
  { id: 'members', labelBn: 'সদস্য', labelEn: 'Members', shortBn: 'সদস্য', shortEn: 'Members', roles: ['owner', 'admin', 'accounts', 'member'], icon: Users },
  { id: 'investments', labelBn: 'বিনিয়োগ', labelEn: 'Investments', shortBn: 'বিনিয়োগ', shortEn: 'Invest', roles: ['owner', 'admin', 'accounts', 'member'], icon: Briefcase },
  { id: 'reports', labelBn: 'রিপোর্ট', labelEn: 'Reports & Sync', shortBn: 'রিপোর্ট', shortEn: 'Reports', roles: ['owner', 'admin', 'accounts'], icon: FileSpreadsheet },
  { id: 'roles', labelBn: 'কন্ট্রোল প্যানেল', labelEn: 'Control Panel', shortBn: 'কন্ট্রোল', shortEn: 'Roles', roles: ['owner', 'admin'], icon: UserCog },
  { id: 'profile', labelBn: 'প্রোফাইল', labelEn: 'Profile', shortBn: 'প্রোফাইল', shortEn: 'Profile', roles: ['owner', 'admin', 'accounts', 'member'], icon: UserCircle },
];

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { tr } = useLanguage();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="vs-glossy-option-active min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
      >
        <Download className="w-4 h-4" />
        <span>{tr('অ্যাপ ইনস্টল করুন', 'Install App')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="vs-glossy-option min-h-[44px] px-3.5 py-2 rounded-xl text-slate-800 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{tr('ফোনে ইনস্টল', 'Install')}</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="vs-glossy-card w-full max-w-sm rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                {tr('iPhone / iPad-এ ইনস্টল করুন', 'Install on iPhone / iPad')}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {tr(
                  '১. Safari-র নিচে Share আইকনে ট্যাপ করুন।',
                  '1. Tap the Share icon at the bottom of Safari.'
                )}
                <br />
                {tr(
                  '২. নিচে স্ক্রল করে Add to Home Screen নির্বাচন করুন।',
                  '2. Scroll down and select Add to Home Screen.'
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="vs-glossy-dark w-full min-h-[44px] rounded-xl text-sm font-semibold"
              >
                {tr('বুঝেছি', 'Got it')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { tr } = useLanguage();
  if (isOnline) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-900 flex items-center justify-center gap-2">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {tr(
          'অফলাইন মোড — সংরক্ষিত হিসাব দেখানো হচ্ছে; অনলাইনে ফিরলে Google Sheet সিঙ্ক হবে।',
          'Offline mode — showing saved records; Google Sheet will sync when back online.'
        )}
      </span>
    </div>
  );
};

export const TopBar: React.FC<NavigationChromeProps> = ({
  activeTab,
  onChangeTab,
  userRole,
  memberAllowedTabs,
  pendingSyncCount,
  pendingApprovalCount,
  unreadNotificationCount,
  isSyncing,
  onQuickSync,
  onLockOrSignOut,
  ownerPhotoUrl,
  ownerName,
  isGoogleAuth = false,
}) => {
  const { lang, tr, formatDigits } = useLanguage();
  const canSyncOrApprove = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
  const showPinLock = userRole === 'owner' && !isGoogleAuth;
  const memberHomeTab: AppTab =
    userRole === 'member' && memberAllowedTabs && memberAllowedTabs.length > 0
      ? memberAllowedTabs.includes('dashboard')
        ? 'dashboard'
        : memberAllowedTabs[0]
      : 'dashboard';
  const canOpenProfile =
    userRole !== 'member' || !memberAllowedTabs || memberAllowedTabs.includes('profile');

  return (
    <header className="sticky top-0 z-30 h-[54px] bg-white/85 backdrop-blur-xl border-b border-slate-200/80 px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
      <button
        type="button"
        onClick={() => onChangeTab(memberHomeTab)}
        className="flex items-center gap-2 text-sm sm:text-lg font-display font-extrabold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
      >
        <img
          src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
          alt="IDS Logo"
          referrerPolicy="no-referrer"
          className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white shrink-0"
        />
        <span>{tr('IDS · আইডিএস', 'IDS')}</span>
        <span className="hidden sm:inline text-xs font-semibold text-emerald-800">
          · {lang === 'en' ? ROLE_LABELS[userRole].en : ROLE_LABELS[userRole].bn}
        </span>
      </button>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <LanguageToggle compact />

        <button
          type="button"
          onClick={() => onChangeTab('notifications')}
          aria-label={tr('নোটিফিকেশন বার', 'Notifications')}
          title={tr('নোটিফিকেশন বার', 'Notifications')}
          className={`relative min-w-[38px] min-h-[38px] px-2 rounded-xl flex items-center justify-center gap-1 shrink-0 ${
            activeTab === 'notifications'
              ? 'vs-glossy-option-active'
              : 'vs-glossy-option text-slate-700'
          }`}
        >
          <Bell className="w-4 h-4 shrink-0" />
          {unreadNotificationCount > 0 && (
            <span
              className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold font-mono-num flex items-center justify-center leading-none ${
                activeTab === 'notifications'
                  ? 'bg-amber-300 text-emerald-950'
                  : 'bg-rose-600 text-white'
              }`}
            >
              {unreadNotificationCount > 99
                ? formatDigits('99+')
                : formatDigits(unreadNotificationCount)}
            </span>
          )}
        </button>

        {canSyncOrApprove && pendingApprovalCount > 0 && (
          <button
            type="button"
            onClick={() => onChangeTab('accounts_queue')}
            className="vs-glossy-option min-h-[38px] px-2.5 sm:px-3 py-1 rounded-xl text-xs font-bold text-amber-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {tr(
                `অনুমোদন (${formatDigits(pendingApprovalCount)})`,
                `Approve (${pendingApprovalCount})`
              )}
            </span>
          </button>
        )}

        {canSyncOrApprove && (
          <button
            type="button"
            onClick={onQuickSync}
            disabled={isSyncing}
            className="vs-glossy-option-active min-h-[38px] px-2.5 sm:px-3.5 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {isSyncing
                ? tr('সিঙ্ক হচ্ছে', 'Syncing')
                : pendingSyncCount > 0
                  ? tr(`সিঙ্ক (${formatDigits(pendingSyncCount)})`, `Sync (${pendingSyncCount})`)
                  : tr('Sheet সিঙ্ক', 'Sheet Sync')}
            </span>
          </button>
        )}

        {canOpenProfile && (
          <button
            type="button"
            onClick={() => onChangeTab('profile')}
            aria-label={tr('ব্যক্তিগত প্রোফাইল', 'Personal Profile')}
            title={ownerName || tr('ব্যক্তিগত প্রোফাইল', 'Personal Profile')}
            className={`min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${
              activeTab === 'profile'
                ? 'vs-glossy-option-active p-0.5'
                : 'vs-glossy-option text-slate-700'
            }`}
          >
            {ownerPhotoUrl ? (
              <img
                src={ownerPhotoUrl}
                alt={ownerName || 'Profile'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover"
              />
            ) : (
              <UserCircle className="w-5 h-5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onLockOrSignOut}
          aria-label={
            showPinLock ? tr('অ্যাপ লক করুন', 'Lock app') : tr('লগআউট করুন', 'Sign out')
          }
          className="vs-glossy-option min-w-[38px] min-h-[38px] rounded-xl text-slate-700 flex items-center justify-center shrink-0"
        >
          {showPinLock ? <Lock className="w-4 h-4" /> : <LogOut className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

export const SideNav: React.FC<{
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  userRole: UserRole;
  memberAllowedTabs?: MemberControllableTab[];
  pendingSyncCount: number;
  pendingApprovalCount: number;
  pendingUsersCount: number;
  unreadNotificationCount: number;
  onQuickSync: () => void;
  onLockOrSignOut: () => void;
  isGoogleAuth?: boolean;
}> = ({
  activeTab,
  onChangeTab,
  userRole,
  memberAllowedTabs,
  pendingSyncCount,
  pendingApprovalCount,
  pendingUsersCount,
  unreadNotificationCount,
  onQuickSync,
  onLockOrSignOut,
  isGoogleAuth = false,
}) => {
  const { lang, tr, formatDigits } = useLanguage();
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const visibleItems = ALL_NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(userRole) &&
      (item.id === 'notifications' ||
        userRole !== 'member' ||
        !memberAllowedTabs ||
        memberAllowedTabs.includes(item.id as MemberControllableTab))
  );
  const canSync = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
  const showPinLock = userRole === 'owner' && !isGoogleAuth;

  return (
    <aside
      aria-label={tr('সাইড নেভিগেশন', 'Side Navigation')}
      className={`vs-glossy-rail sticky top-[54px] h-[calc(100dvh-54px)] shrink-0 z-20 flex flex-col justify-between py-3 px-2 sm:px-3 transition-[width] duration-200 overflow-y-auto ${
        mobileExpanded ? 'w-52 lg:w-60' : 'w-[74px] lg:w-60'
      }`}
    >
      <div className="space-y-2">
        {/* Mobile expand/collapse toggle */}
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-label={
            mobileExpanded
              ? tr('সাইডবার ছোট করুন', 'Collapse sidebar')
              : tr('সাইডবার বড় করুন', 'Expand sidebar')
          }
          className="lg:hidden vs-glossy-option w-full min-h-[40px] rounded-xl flex items-center justify-center gap-2 text-slate-600 text-xs font-semibold"
        >
          {mobileExpanded ? (
            <>
              <PanelLeftClose className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">{tr('সংক্ষিপ্ত', 'Collapse')}</span>
            </>
          ) : (
            <PanelLeftOpen className="w-4 h-4 shrink-0" />
          )}
        </button>

        <nav className="space-y-2">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'accounts_queue'
                ? pendingApprovalCount
                : item.id === 'roles'
                  ? pendingUsersCount
                  : item.id === 'notifications'
                    ? unreadNotificationCount
                    : 0;
            const fullLabel = lang === 'en' ? item.labelEn : item.labelBn;
            const shortLabel = lang === 'en' ? item.shortEn : item.shortBn;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeTab(item.id);
                  if (mobileExpanded) setMobileExpanded(false);
                }}
                className={`w-full min-h-[48px] rounded-2xl flex items-center transition-all ${
                  mobileExpanded
                    ? 'px-3.5 gap-3 justify-between'
                    : 'flex-col justify-center gap-1 px-1 py-2 lg:flex-row lg:justify-between lg:px-4'
                } ${
                  active
                    ? 'vs-glossy-option-active font-semibold'
                    : 'vs-glossy-option text-slate-700 font-medium'
                }`}
              >
                <span
                  className={`flex items-center ${
                    mobileExpanded ? 'gap-3' : 'flex-col gap-1 lg:flex-row lg:gap-3'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span
                    className={`${
                      mobileExpanded ? 'text-xs' : 'text-[10px] leading-tight lg:text-sm'
                    } whitespace-nowrap`}
                  >
                    {mobileExpanded ? fullLabel : shortLabel}
                    {!mobileExpanded && (
                      <span className="hidden lg:inline">
                        {shortLabel !== fullLabel ? ` · ${fullLabel}` : ''}
                      </span>
                    )}
                  </span>
                </span>

                {badgeCount > 0 && (
                  <span
                    className={`text-[11px] font-bold font-mono-num ${
                      active ? 'text-amber-200' : 'text-amber-700'
                    }`}
                  >
                    ({formatDigits(badgeCount)})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom quick utility options inside Side Rail */}
      <div className="space-y-2 pt-3 border-t border-slate-200/70">
        {canSync && (
          <button
            type="button"
            onClick={onQuickSync}
            className={`vs-glossy-option w-full min-h-[44px] rounded-2xl flex items-center text-slate-700 font-semibold ${
              mobileExpanded
                ? 'px-3.5 gap-2.5 justify-start text-xs'
                : 'flex-col justify-center gap-0.5 px-1 py-1.5 lg:flex-row lg:justify-start lg:px-4 lg:gap-2.5 lg:text-xs'
            }`}
          >
            <RefreshCw className="w-4 h-4 shrink-0 text-emerald-800" />
            <span className={mobileExpanded ? 'text-xs whitespace-nowrap' : 'text-[10px] lg:text-xs whitespace-nowrap'}>
              {pendingSyncCount > 0
                ? tr(`কিউ (${formatDigits(pendingSyncCount)})`, `Queue (${pendingSyncCount})`)
                : tr('সিঙ্ক', 'Sync')}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onLockOrSignOut}
          className={`vs-glossy-dark w-full min-h-[44px] rounded-2xl flex items-center font-semibold ${
            mobileExpanded
              ? 'px-3.5 gap-2.5 justify-start text-xs'
              : 'flex-col justify-center gap-0.5 px-1 py-1.5 lg:flex-row lg:justify-start lg:px-4 lg:gap-2.5 lg:text-xs'
          }`}
        >
          {showPinLock ? (
            <Lock className="w-4 h-4 shrink-0" />
          ) : (
            <LogOut className="w-4 h-4 shrink-0" />
          )}
          <span className={mobileExpanded ? 'text-xs whitespace-nowrap' : 'text-[10px] lg:text-xs whitespace-nowrap'}>
            {showPinLock ? tr('লক', 'Lock') : tr('লগআউট', 'Logout')}
          </span>
        </button>
      </div>
    </aside>
  );
};
