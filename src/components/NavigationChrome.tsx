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
} from 'lucide-react';
import type { AppTab, MemberControllableTab, UserRole } from '../types/ids';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { toBanglaDigits } from '../data/banks';

interface NavigationChromeProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  userRole: UserRole;
  memberAllowedTabs?: MemberControllableTab[];
  pendingSyncCount: number;
  pendingApprovalCount: number;
  hasGoogleToken: boolean;
  isSyncing: boolean;
  onQuickSync: () => void;
  onLockOrSignOut: () => void;
  ownerPhotoUrl?: string;
  ownerName?: string;
  isGoogleAuth?: boolean;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Super Admin',
  admin: 'Admin',
  accounts: 'অ্যাকাউন্টস',
  member: 'সদস্য',
};

const ALL_NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  roles: UserRole[];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'ড্যাশবোর্ড', shortLabel: 'হোম', roles: ['owner', 'admin', 'accounts', 'member'], icon: LayoutDashboard },
  { id: 'payment', label: 'জমা এন্ট্রি', shortLabel: 'জমা', roles: ['owner', 'admin', 'accounts', 'member'], icon: PlusCircle },
  { id: 'accounts_queue', label: 'অনুমোদন', shortLabel: 'অনুমোদন', roles: ['owner', 'admin', 'accounts'], icon: ClipboardCheck },
  { id: 'members', label: 'সদস্য', shortLabel: 'সদস্য', roles: ['owner', 'admin', 'accounts', 'member'], icon: Users },
  { id: 'investments', label: 'বিনিয়োগ', shortLabel: 'বিনিয়োগ', roles: ['owner', 'admin', 'accounts', 'member'], icon: Briefcase },
  { id: 'reports', label: 'রিপোর্ট', shortLabel: 'রিপোর্ট', roles: ['owner', 'admin', 'accounts'], icon: FileSpreadsheet },
  { id: 'roles', label: 'কন্ট্রোল প্যানেল', shortLabel: 'কন্ট্রোল', roles: ['owner', 'admin'], icon: UserCog },
  { id: 'profile', label: 'প্রোফাইল', shortLabel: 'প্রোফাইল', roles: ['owner', 'admin', 'accounts', 'member'], icon: UserCircle },
];

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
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
        <span>অ্যাপ ইনস্টল করুন</span>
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
          <span>ফোনে ইনস্টল</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div className="vs-glossy-card w-full max-w-sm rounded-2xl p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900">iPhone / iPad-এ ইনস্টল করুন</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                ১. Safari-র নিচে <strong>Share</strong> আইকনে ট্যাপ করুন।
                <br />
                ২. নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন।
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="vs-glossy-dark w-full min-h-[44px] rounded-xl text-sm font-semibold"
              >
                বুঝেছি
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
  if (isOnline) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-900 flex items-center justify-center gap-2">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>অফলাইন মোড — সংরক্ষিত হিসাব দেখানো হচ্ছে; অনলাইনে ফিরলে Google Sheet সিঙ্ক হবে।</span>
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
  isSyncing,
  onQuickSync,
  onLockOrSignOut,
  ownerPhotoUrl,
  ownerName,
  isGoogleAuth = false,
}) => {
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
    <header className="sticky top-0 z-30 h-[54px] bg-white/85 backdrop-blur-xl border-b border-slate-200/80 px-3 sm:px-6 flex items-center justify-between gap-4">
      <button
        type="button"
        onClick={() => onChangeTab(memberHomeTab)}
        className="flex items-center gap-2.5 text-base sm:text-lg font-display font-extrabold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
      >
        <img
          src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
          alt="IDS Logo"
          referrerPolicy="no-referrer"
          className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white shrink-0"
        />
        <span>IDS · আইডিএস</span>
        <span className="hidden sm:inline text-xs font-semibold text-emerald-800">
          · {ROLE_LABELS[userRole]}
        </span>
      </button>

      <div className="flex items-center gap-2 shrink-0">
        {canSyncOrApprove && pendingApprovalCount > 0 && (
          <button
            type="button"
            onClick={() => onChangeTab('accounts_queue')}
            className="vs-glossy-option min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold text-amber-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>অনুমোদন ({toBanglaDigits(pendingApprovalCount)})</span>
          </button>
        )}

        {canSyncOrApprove && (
          <button
            type="button"
            onClick={onQuickSync}
            disabled={isSyncing}
            className="vs-glossy-option-active min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>
              {isSyncing
                ? 'সিঙ্ক হচ্ছে'
                : pendingSyncCount > 0
                  ? `সিঙ্ক (${toBanglaDigits(pendingSyncCount)})`
                  : 'Sheet সিঙ্ক'}
            </span>
          </button>
        )}

        {canOpenProfile && (
          <button
            type="button"
            onClick={() => onChangeTab('profile')}
            aria-label="ব্যক্তিগত প্রোফাইল"
            title={ownerName || 'ব্যক্তিগত প্রোফাইল'}
            className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${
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
                className="w-8 h-8 rounded-lg object-cover"
              />
            ) : (
              <UserCircle className="w-5 h-5" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onLockOrSignOut}
          aria-label={showPinLock ? 'অ্যাপ লক করুন' : 'লগআউট করুন'}
          className="vs-glossy-option min-w-[40px] min-h-[40px] rounded-xl text-slate-700 flex items-center justify-center shrink-0"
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
  onQuickSync,
  onLockOrSignOut,
  isGoogleAuth = false,
}) => {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const visibleItems = ALL_NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(userRole) &&
      (userRole !== 'member' ||
        !memberAllowedTabs ||
        memberAllowedTabs.includes(item.id as MemberControllableTab))
  );
  const canSync = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
  const showPinLock = userRole === 'owner' && !isGoogleAuth;

  return (
    <aside
      aria-label="সাইড নেভিগেশন"
      className={`vs-glossy-rail sticky top-[54px] h-[calc(100dvh-54px)] shrink-0 z-20 flex flex-col justify-between py-3 px-2 sm:px-3 transition-[width] duration-200 overflow-y-auto ${
        mobileExpanded ? 'w-52 lg:w-60' : 'w-[74px] lg:w-60'
      }`}
    >
      <div className="space-y-2">
        {/* Mobile expand/collapse toggle */}
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-label={mobileExpanded ? 'সাইডবার ছোট করুন' : 'সাইডবার বড় করুন'}
          className="lg:hidden vs-glossy-option w-full min-h-[40px] rounded-xl flex items-center justify-center gap-2 text-slate-600 text-xs font-semibold"
        >
          {mobileExpanded ? (
            <>
              <PanelLeftClose className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">সংক্ষিপ্ত</span>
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
                  : 0;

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
                    {mobileExpanded ? item.label : item.shortLabel}
                    {!mobileExpanded && (
                      <span className="hidden lg:inline">
                        {item.shortLabel !== item.label ? ` · ${item.label}` : ''}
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
                    ({toBanglaDigits(badgeCount)})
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
              {pendingSyncCount > 0 ? `কিউ (${toBanglaDigits(pendingSyncCount)})` : 'সিঙ্ক'}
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
            {showPinLock ? 'লক' : 'লগআউট'}
          </span>
        </button>
      </div>
    </aside>
  );
};
