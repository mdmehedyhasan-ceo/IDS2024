import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  DatabaseZap,
  ClipboardCheck,
  ShieldCheck,
  CalendarClock,
} from 'lucide-react';
import { DEFAULT_CURRENT_MONTH } from '../data/banks';
import { useLanguage } from '../contexts/LanguageContext';
import { analyzeLatePayments } from '../lib/latePayments';
import { getMemberPaidMonths } from '../lib/security';
import {
  DEFAULT_MEMBER_TABS,
  type AppTab,
  type IncomeExpense,
  type Investment,
  type LedgerSettings,
  type Member,
  type MemberControllableTab,
  type Payment,
  type SocietyKPIs,
  type UserRole,
} from '../types/ids';
import { PWAInstallButton } from './NavigationChrome';
import { CollectionTrendChart } from './CollectionTrendChart';
import { ExpenseBreakdownChart } from './ExpenseBreakdownChart';

interface DashboardViewProps {
  userRole: UserRole;
  linkedMemberId?: string;
  memberAllowedTabs?: MemberControllableTab[];
  settings: LedgerSettings | null;
  kpis: SocietyKPIs;
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  summaryPendingSync?: boolean;
  publicMonthlyTotals?: Record<string, number> | null;
  publicLateCountsByMember?: Record<string, number> | null;
  isSyncing: boolean;
  hasGoogleToken: boolean;
  seeding: boolean;
  onSeedRealData: () => Promise<void>;
  onNavigate: (tab: AppTab) => void;
  onQuickPayMember: (memberId: string, monthKey: string) => void;
  onTriggerSync: () => void;
  onReconnectGoogle: () => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  userRole,
  linkedMemberId,
  memberAllowedTabs = DEFAULT_MEMBER_TABS,
  settings,
  kpis,
  members,
  payments,
  investments,
  transactions,
  summaryPendingSync = false,
  publicMonthlyTotals = null,
  publicLateCountsByMember = null,
  isSyncing,
  hasGoogleToken,
  seeding,
  onSeedRealData,
  onNavigate,
  onQuickPayMember,
  onTriggerSync,
  onReconnectGoogle,
}) => {
  const { tr, formatMoney, formatDigits, formatMonthFull } = useLanguage();
  const isOwner = userRole === 'owner';
  const isApprover = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
  const canSeePaymentTab = isApprover || memberAllowedTabs.includes('payment');
  const canSeeMembersTab = isApprover || memberAllowedTabs.includes('members');
  const canSeeProfileTab = isApprover || memberAllowedTabs.includes('profile');

  const activePayments = payments.filter((p) => p.status === 'active');
  const myPendingPayments = payments.filter((p) => p.status === 'pending_approval');

  const dueMembers = members.filter(
    (m) => !getMemberPaidMonths(m.recordId, activePayments).has(DEFAULT_CURRENT_MONTH)
  );
  const paidMembers = members.filter((m) =>
    getMemberPaidMonths(m.recordId, activePayments).has(DEFAULT_CURRENT_MONTH)
  );

  const progressPct =
    kpis.memberCount > 0
      ? Math.round((kpis.currentMonthPaidCount / kpis.memberCount) * 100)
      : 0;

  const totalFund =
    kpis.totalFund ?? kpis.totalCollection + kpis.totalProfit - kpis.totalExpense;

  const lateAnalysis = React.useMemo(
    () => analyzeLatePayments(members, payments),
    [members, payments]
  );

  const memberLateProfiles = React.useMemo(() => {
    const usePublic = !isApprover && publicLateCountsByMember !== null;
    const rows = members.map((m) => {
      const count = usePublic
        ? Number(publicLateCountsByMember?.[m.recordId] ?? 0)
        : lateAnalysis.lateCountsByMember[m.recordId] ?? 0;
      return {
        memberId: m.recordId,
        name: m.name,
        lateMonths: Number.isFinite(count) && count > 0 ? Math.round(count) : 0,
      };
    });
    return rows.sort((a, b) => {
      if (b.lateMonths !== a.lateMonths) return b.lateMonths - a.lateMonths;
      return a.name.localeCompare(b.name);
    });
  }, [members, isApprover, publicLateCountsByMember, lateAnalysis.lateCountsByMember]);

  const membersWithLateCount = memberLateProfiles.filter((x) => x.lateMonths > 0).length;

  return (
    <div className="space-y-6">
      {/* First-Run Exact Seed Prompt (Owner only) */}
      {isOwner && settings && !settings.seeded && members.length === 0 && (
        <section className="vs-glossy-option-active text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold">
              {tr('Google Sheet-এর আসল IDS হিসাব লোড করুন', 'Load Real IDS Google Sheet Data')}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              {tr(
                '১৩ জন সদস্য · মোট সংগ্রহ ৳৭,০৯,০০০ · ৬টি ইনভেস্টমেন্ট (৳৭,৮০,০০০) · লাভ ৳২৮,১০০ · হাতে নগদ ৳১,০৬,৯৫০ সরাসরি ক্লাউড ডেটাবেজে যুক্ত হবে।',
                '13 members · Collection ৳7,09,000 · 6 investments (৳7,80,000) · Profit ৳28,100 · Cash in Hand ৳1,06,950 will be saved to Firestore.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedRealData}
            disabled={seeding}
            className="vs-glossy-option min-h-[46px] px-5 py-2.5 rounded-xl text-emerald-950 font-bold text-sm flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
          >
            <DatabaseZap className="w-4 h-4" />
            <span>
              {seeding
                ? tr('লোড হচ্ছে...', 'Loading...')
                : tr('আসল হিসাব লোড করুন', 'Load Ledger Data')}
            </span>
          </button>
        </section>
      )}

      {/* Pending Approval Shortcut Banner for Accounts & Owner */}
      {isApprover && kpis.pendingApprovalCount > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <ClipboardCheck className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                {tr(
                  `অ্যাকাউন্টস অনুমোদনের জন্য ${formatDigits(kpis.pendingApprovalCount)}টি জমা অপেক্ষমাণ আছে`,
                  `${kpis.pendingApprovalCount} payment(s) pending Accounts approval`
                )}
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                {tr(
                  'সদস্যদের পাঠানো জমার তথ্য যাচাই করে অনুমোদন না দেওয়া পর্যন্ত এগুলো মোট হিসাবে যুক্ত হবে না।',
                  'Member submissions will not count toward totals until verified and approved.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('accounts_queue')}
            className="vs-glossy-dark min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>{tr('যাচাই করুন', 'Review')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Pending Submission Alert for Member Role */}
      {!isApprover && myPendingPayments.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/85 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                {tr(
                  `আপনার ${formatDigits(myPendingPayments.length)}টি জমার অনুরোধ Pending আছে`,
                  `You have ${myPendingPayments.length} pending payment submission(s)`
                )}
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                {tr(
                  'অ্যাকাউন্টস যাচাই করে অনুমোদন দিলে আপনার জমাটি হিসাবে যুক্ত হয়ে যাবে।',
                  'Once approved by Accounts, your deposit will be added to the ledger.'
                )}
              </p>
            </div>
          </div>
          {canSeePaymentTab && (
            <button
              type="button"
              onClick={() => onNavigate('payment')}
              className="vs-glossy-option min-h-[40px] px-4 rounded-xl text-xs font-semibold text-amber-950 whitespace-nowrap shrink-0"
            >
              {tr('অবস্থা দেখুন →', 'View Status →')}
            </button>
          )}
        </section>
      )}

      {/* Pending Summary Sync Notice (Member before first approver sync) */}
      {summaryPendingSync && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-amber-950">
              {tr('সমিতির মোট হিসাব সিঙ্ক অপেক্ষমাণ', 'Society totals pending sync')}
            </h2>
            <p className="text-xs text-amber-800 leading-relaxed">
              {tr(
                'গোপনীয়তা রক্ষার জন্য ব্যক্তিগত জমার তালিকা শুধু অ্যাকাউন্টস ও সুপার অ্যাডমিনের কাছে দৃশ্যমান। সুপার অ্যাডমিন বা অ্যাকাউন্টস একবার অ্যাপটি খুললেই মোট সংগ্রহ, মোট তহবিল ও হাতে থাকা নগদের সঠিক সারসংক্ষেপ এখানে স্বয়ংক্রিয়ভাবে দেখানো হবে।',
                'For privacy, individual payment records are visible only to Accounts and Super Admin. Once Super Admin or Accounts opens the app, the exact society totals will sync here automatically.'
              )}
            </p>
          </div>
        </section>
      )}

      {/* Dual Focal Highlights: Total Fund (Deposits + Profit - Expense) & Running Investment */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Highlight 1: Total Fund = Deposits + Profit - Expense */}
        <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 border border-emerald-300/80 bg-gradient-to-br from-emerald-50/95 via-white to-white flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <img
              src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
              alt="Islampara Development Society (IDS) Logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl object-contain bg-white border border-emerald-200 p-1 shrink-0 shadow-xs"
            />
            <div className="min-w-0 space-y-1.5">
              <p className="text-xs text-slate-600 truncate">
                {tr(
                  `Islampara Development Society · ${formatDigits(kpis.memberCount)} জন সদস্য`,
                  `Islampara Development Society · ${kpis.memberCount} Members`
                )}
              </p>
              <p className="text-xs sm:text-sm font-bold text-emerald-900">
                {tr(
                  'মোট তহবিল (জমা + লাভ − ব্যয়)',
                  'Total Fund (Deposits + Profit − Expense)'
                )}
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-emerald-950 font-mono-num">
                {summaryPendingSync ? '—' : formatMoney(totalFund)}
              </h1>
              <p className="text-xs text-slate-600 font-mono-num leading-relaxed">
                {summaryPendingSync
                  ? tr(
                      'সিঙ্ক অপেক্ষমাণ · লাভ ও ব্যয়ের হিসাব নিচে দেখুন',
                      'Pending sync · Profit and expense shown below'
                    )
                  : tr(
                      `জমা ${formatMoney(kpis.totalCollection)} + লাভ ${formatMoney(kpis.totalProfit)} − ব্যয় ${formatMoney(kpis.totalExpense)}`,
                      `Deposits ${formatMoney(kpis.totalCollection)} + Profit ${formatMoney(kpis.totalProfit)} − Expense ${formatMoney(kpis.totalExpense)}`
                    )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PWAInstallButton />
            {canSeePaymentTab && (isApprover || Boolean(linkedMemberId)) && (
              <button
                type="button"
                onClick={() => {
                  if (linkedMemberId) {
                    onQuickPayMember(linkedMemberId, DEFAULT_CURRENT_MONTH);
                  } else {
                    onNavigate('payment');
                  }
                }}
                className="vs-glossy-option-active min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>
                  {isApprover
                    ? tr('নতুন জমা এন্ট্রি', 'New Deposit Entry')
                    : tr('মাসিক জমা পাঠান', 'Submit Deposit')}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Highlight 2: Always Running Investment */}
        <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 border border-indigo-200/90 bg-gradient-to-br from-indigo-50/85 via-white to-white flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-600">
              {tr('সমিতির সক্রিয় বিনিয়োগ', 'Active Society Deployment')}
            </p>
            <p className="text-xs sm:text-sm font-bold text-indigo-900">
              {tr('চলমান বিনিয়োগ (Running Investment)', 'Running Investment')}
            </p>
            <p className="text-3xl sm:text-4xl font-display font-extrabold text-indigo-950 font-mono-num">
              {formatMoney(kpis.activeInvestmentDue)}
            </p>
            <p className="text-xs text-slate-600 font-mono-num leading-relaxed">
              {tr(
                `মোট বিনিয়োগ ${formatMoney(kpis.totalInvested)} · ফেরত ${formatMoney(kpis.returnedInvestment)}`,
                `Total Invested ${formatMoney(kpis.totalInvested)} · Returned ${formatMoney(kpis.returnedInvestment)}`
              )}
            </p>
          </div>

          <div className="border-t border-indigo-100/90 pt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <p className="text-xs text-slate-600 font-mono-num leading-relaxed">
              {summaryPendingSync
                ? tr(
                    'মোট তহবিল = হাতে নগদ + চলমান বিনিয়োগ',
                    'Total Fund = Cash in Hand + Running Investment'
                  )
                : tr(
                    `হাতে নগদ ${formatMoney(kpis.cashInHand)} + চলমান বিনিয়োগ ${formatMoney(kpis.activeInvestmentDue)} = ${formatMoney(totalFund)}`,
                    `Cash ${formatMoney(kpis.cashInHand)} + Running Inv. ${formatMoney(kpis.activeInvestmentDue)} = ${formatMoney(totalFund)}`
                  )}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('investments')}
              className="vs-glossy-option min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-indigo-950 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              {tr('বিনিয়োগ দেখুন →', 'View Investments →')}
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {tr('হাতে থাকা নগদ', 'Cash in Hand')}
          </p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {summaryPendingSync ? '—' : formatMoney(kpis.cashInHand)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            {summaryPendingSync
              ? tr('সিঙ্ক অপেক্ষমাণ', 'Pending sync')
              : tr('অনুমোদিত বর্তমান নগদ', 'Available approved cash')}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {tr('মোট সংগ্রহ / জমা', 'Total Deposits')}
          </p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {summaryPendingSync ? '—' : formatMoney(kpis.totalCollection)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            {summaryPendingSync
              ? tr('সিঙ্ক অপেক্ষমাণ', 'Pending sync')
              : tr(
                  `ভর্তি ${formatMoney(kpis.totalEntryFees)} · মাসিক ${formatMoney(kpis.totalMonthlyDeposits)}`,
                  `Entry ${formatMoney(kpis.totalEntryFees)} · Monthly ${formatMoney(kpis.totalMonthlyDeposits)}`
                )}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {tr('মোট লাভ / আয়', 'Total Profit / Earning')}
          </p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-900 font-mono-num">
            {formatMoney(kpis.totalProfit)}
          </p>
          <p className="text-xs text-slate-500">
            {tr('ইনভেস্টমেন্ট কিস্তি থেকে আয়', 'From investment returns')}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {tr('মোট ব্যয়', 'Total Expense')}
          </p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatMoney(kpis.totalExpense)}
          </p>
          <p className="text-xs text-slate-500">
            {tr('সমিতি পরিচালন ব্যয়', 'Society operating expenses')}
          </p>
        </div>
      </section>

      {/* Payment Deadline Request Banner & Name-wise Late Monthly Payment Profile Summary */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4 border border-amber-200/90">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-base font-bold text-slate-900">
                {tr(
                  'নাম অনুযায়ী লেট (বিলম্বিত) মাসিক পেমেন্ট',
                  'Late Monthly Payments by Member Name'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-amber-900 font-medium leading-relaxed">
                {tr(
                  'সকল সম্মানিত সদস্যের প্রতি প্রতি মাসের পেমেন্ট প্রতি মাসের ১৫ তারিখের মধ্যে করার জন্য বিনীত অনুরোধ করা হচ্ছে।',
                  'All members are kindly requested to pay each month’s deposit within the 15th of every month.'
                )}
              </p>
            </div>
          </div>

          {isApprover && (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="vs-glossy-option min-h-[40px] px-4 rounded-xl text-xs font-semibold text-amber-950 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              {tr('লেট রিপোর্ট দেখুন →', 'View Late Report →')}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-t border-slate-200/70 pt-3">
          <span>
            {summaryPendingSync
              ? tr(
                  'মোট সারসংক্ষেপ সিঙ্ক হলে সবার লেট মাসের হিসাব দেখাবে।',
                  'Full late-month counts will appear once summary syncs.'
                )
              : membersWithLateCount > 0
                ? tr(
                    `${formatDigits(membersWithLateCount)} জন সদস্যের বিলম্বিত (লেট) মাসিক পেমেন্ট রেকর্ড রয়েছে।`,
                    `${membersWithLateCount} member(s) have late monthly payment record(s).`
                  )
                : tr(
                    'বর্তমানে কোনো সদস্যের বিলম্বিত (লেট) মাসিক পেমেন্ট নেই — সবাই সময়মতো পরিশোধ করেছেন।',
                    'No late monthly payments recorded — everyone paid on time.'
                  )}
          </span>
        </div>

        {memberLateProfiles.length > 0 && !summaryPendingSync && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {memberLateProfiles.map((mp) => {
              const isMe = linkedMemberId && mp.memberId === linkedMemberId;
              return (
                <div
                  key={mp.memberId}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    mp.lateMonths > 0
                      ? 'bg-rose-50/75 border-rose-200/90'
                      : isMe
                        ? 'bg-emerald-50/90 border-emerald-300'
                        : 'bg-slate-50/80 border-slate-200/80'
                  }`}
                >
                  <span className="font-semibold text-slate-900 truncate">
                    {mp.name}
                    {isMe ? ` (${tr('আপনি', 'You')})` : ''}
                  </span>
                  {mp.lateMonths > 0 ? (
                    <span className="font-mono-num font-bold text-rose-800 whitespace-nowrap shrink-0">
                      {tr(`${formatDigits(mp.lateMonths)} মাস লেট`, `${mp.lateMonths} late`)}
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                      {tr('সময়মতো', 'On time')}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Analytics: Monthly Collection Trends & Expense Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 min-w-0">
          <CollectionTrendChart
            members={members}
            payments={payments}
            isApprover={isApprover}
            publicMonthlyTotals={publicMonthlyTotals}
          />
        </div>
        <div className="xl:col-span-5 min-w-0">
          <ExpenseBreakdownChart
            transactions={transactions}
            investments={investments}
            kpis={kpis}
          />
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Current Month Collection & Due Members */}
        <div className="lg:col-span-2 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {formatMonthFull(DEFAULT_CURRENT_MONTH)} —{' '}
                {tr('মাসিক জমার অবস্থা', 'Monthly Deposit Status')}
              </h2>
              {isApprover ? (
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  {tr(
                    `${formatDigits(kpis.currentMonthPaidCount)} জন Paid · ${formatDigits(kpis.currentMonthDueCount)} জন Due · বাকি ${formatMoney(kpis.currentMonthRemainingAmount)}`,
                    `${kpis.currentMonthPaidCount} Paid · ${kpis.currentMonthDueCount} Due · Remaining ${formatMoney(kpis.currentMonthRemainingAmount)}`
                  )}
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-0.5">
                  {tr(
                    'আপনার নিজস্ব অনুমোদিত ও অপেক্ষমাণ জমাগুলো জমা এন্ট্রি ট্যাবে দেখুন।',
                    'View your approved and pending deposits in the Payment Entry tab.'
                  )}
                </p>
              )}
            </div>
            {canSeeMembersTab && (
              <button
                type="button"
                onClick={() => onNavigate('members')}
                className="vs-glossy-option min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-emerald-900 self-start sm:self-center whitespace-nowrap"
              >
                {tr('সদস্য তালিকা →', 'Members List →')}
              </button>
            )}
          </div>

          {isApprover ? (
            <>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-800 rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {dueMembers.length > 0 ? (
                <div className="divide-y divide-slate-200/70">
                  {dueMembers.map((member) => (
                    <div
                      key={member.recordId}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-amber-800 flex items-center gap-1 mt-0.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {formatMonthFull(DEFAULT_CURRENT_MONTH)}{' '}
                            {tr(`বাকি · ${formatMoney(2000)}`, `Due · ${formatMoney(2000)}`)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickPayMember(member.recordId, DEFAULT_CURRENT_MONTH)}
                        className="vs-glossy-dark min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap"
                      >
                        {tr('জমা নিন', 'Collect')}
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-4 text-sm text-emerald-900 flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {tr(
                      `${formatMonthFull(DEFAULT_CURRENT_MONTH)}-এর সব সদস্যের জমা সম্পন্ন হয়েছে।`,
                      `All member deposits completed for ${formatMonthFull(DEFAULT_CURRENT_MONTH)}.`
                    )}
                  </span>
                </div>
              )}

              {paidMembers.length > 0 && (
                <div className="border-t border-slate-200/70 pt-4">
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    {tr(
                      `${formatMonthFull(DEFAULT_CURRENT_MONTH)}-এ জমা দিয়েছেন (${formatDigits(paidMembers.length)} জন)`,
                      `Paid in ${formatMonthFull(DEFAULT_CURRENT_MONTH)} (${paidMembers.length})`
                    )}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {paidMembers.map((m) => m.name).join(' · ')}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed space-y-1.5">
                <p className="font-bold text-slate-900">
                  {tr('সদস্য জমা দেওয়ার ধাপ:', 'How to submit your deposit:')}
                </p>
                <p>
                  {tr(
                    '১. "জমা এন্ট্রি" ট্যাবে গিয়ে মাস ও পেমেন্ট মাধ্যম (bKash / Nagad / Bank / Cash) নির্বাচন করুন।',
                    '1. Open the "Payment Entry" tab and select month & method (bKash / Nagad / Bank / Cash).'
                  )}
                </p>
                <p>
                  {tr(
                    '২. Transaction ID ও Sender নম্বর দিয়ে সাবমিট করলে তা Pending অবস্থায় অ্যাকাউন্টসে যাবে।',
                    '2. Submit with Transaction ID & Sender number — it goes to Accounts as Pending.'
                  )}
                </p>
                <p>
                  {tr(
                    '৩. অ্যাকাউন্টস যাচাই করে অনুমোদন দিলেই আপনার মোট জমার হিসাবে যুক্ত হবে।',
                    '3. Once verified and approved by Accounts, it adds to your total contribution.'
                  )}
                </p>
              </div>
              {canSeePaymentTab && (
                <button
                  type="button"
                  onClick={() => onNavigate('payment')}
                  className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-bold"
                >
                  {tr('আপনার জমা ও Pending ইতিহাস দেখুন →', 'View Your Deposit History →')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Card: Google Sheets Sync (Owner/Accounts) OR Member Security Info */}
        {isApprover && settings ? (
          <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">
                {tr('Google Sheet লাইভ সিঙ্ক', 'Google Sheet Live Sync')}
              </h2>
              <p className="text-xs text-slate-500">
                {tr(
                  '৬টি ট্যাব: Members · Payments_Deposits · Investments · Expenses_Income · Summary · Sync_Log',
                  '6 tabs: Members · Payments_Deposits · Investments · Expenses_Income · Summary · Sync_Log'
                )}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3 text-sm">
              {settings.spreadsheetId ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    {tr('সংযুক্ত শিট', 'Linked Sheet')}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 break-words">
                    {settings.spreadsheetTitle || 'IDS Google Sheet'}
                  </p>
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:underline"
                  >
                    <span>{tr('Google Sheet খুলুন', 'Open Google Sheet')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  {tr(
                    'এখনো কোনো Google Sheet সংযুক্ত হয়নি। রিপোর্ট ট্যাব থেকে শিট তৈরি বা সংযুক্ত করুন।',
                    'No Google Sheet linked yet. Create or connect one from the Reports tab.'
                  )}
                </p>
              )}

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">
                  {tr('অপেক্ষমাণ / ব্যর্থ সিঙ্ক', 'Pending / failed sync')}
                </span>
                <span
                  className={`font-bold font-mono-num ${
                    kpis.pendingSyncCount > 0 ? 'text-amber-700' : 'text-emerald-800'
                  }`}
                >
                  {tr(
                    `${formatDigits(kpis.pendingSyncCount)} টি এন্ট্রি`,
                    `${kpis.pendingSyncCount} items`
                  )}
                </span>
              </div>

              {!hasGoogleToken && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-xs text-slate-600 flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {tr(
                        'অটো-সিঙ্ক চালু রাখতে Google Sheets অনুমতি পুনরায় সক্রিয় করুন।',
                        'Reconnect Google Sheets permission to keep auto-sync active.'
                      )}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={onReconnectGoogle}
                    className="vs-glossy-option w-full min-h-[40px] rounded-xl text-xs font-semibold text-slate-900"
                  >
                    {tr('Google Sheets সক্রিয় করুন', 'Connect Google Sheets')}
                  </button>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={settings.spreadsheetId ? onTriggerSync : () => onNavigate('reports')}
                  disabled={isSyncing}
                  className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>
                    {settings.spreadsheetId
                      ? isSyncing
                        ? tr('সিঙ্ক হচ্ছে...', 'Syncing...')
                        : tr('এখনই সব সিঙ্ক করুন', 'Sync All Now')
                      : tr('Google Sheet সেটআপ করুন', 'Setup Google Sheet')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-900 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">
                {tr('সদস্য অ্যাকাউন্ট তথ্য', 'Member Account Info')}
              </h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'আপনার ব্যক্তিগত প্রোফাইল, ফোন নম্বর, রক্তের গ্রুপ ও ছবি "প্রোফাইল" ট্যাব থেকে আপডেট রাখতে পারেন।',
                'Keep your profile, phone number, blood group, and photo updated from the "Profile" tab.'
              )}
            </p>
            {canSeeProfileTab && (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="vs-glossy-option w-full min-h-[42px] rounded-xl text-xs font-semibold text-slate-900"
              >
                {tr('আমার প্রোফাইল দেখুন', 'View My Profile')}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
