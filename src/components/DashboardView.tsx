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
} from 'lucide-react';
import {
  DEFAULT_CURRENT_MONTH,
  formatMonthFullBn,
  formatTaka,
  toBanglaDigits,
} from '../data/banks';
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
  isSyncing,
  hasGoogleToken,
  seeding,
  onSeedRealData,
  onNavigate,
  onQuickPayMember,
  onTriggerSync,
  onReconnectGoogle,
}) => {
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

  return (
    <div className="space-y-6">
      {/* First-Run Exact Seed Prompt (Owner only) */}
      {isOwner && settings && !settings.seeded && members.length === 0 && (
        <section className="vs-glossy-option-active text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold">
              ৮ ডিসেম্বরের আসল IDS হিসাব লোড করুন
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
              ১৩ জন সদস্য · মোট সংগ্রহ ৳৬,৯৯,০০০ · ৬টি ইনভেস্টমেন্ট (৳৭,৮০,০০০) · ৬টি লাভ (৳২১,১০০) · হাতে নগদ ৳৮৯,৯৫০ সরাসরি ক্লাউড ডেটাবেজে যুক্ত হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onSeedRealData}
            disabled={seeding}
            className="vs-glossy-option min-h-[46px] px-5 py-2.5 rounded-xl text-emerald-950 font-bold text-sm flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
          >
            <DatabaseZap className="w-4 h-4" />
            <span>{seeding ? 'লোড হচ্ছে...' : 'আসল হিসাব লোড করুন'}</span>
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
                অ্যাকাউন্টস অনুমোদনের জন্য {toBanglaDigits(kpis.pendingApprovalCount)}টি জমা অপেক্ষমাণ আছে
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                সদস্যদের পাঠানো জমার তথ্য যাচাই করে অনুমোদন না দেওয়া পর্যন্ত এগুলো মোট হিসাবে যুক্ত হবে না।
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('accounts_queue')}
            className="vs-glossy-dark min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>যাচাই করুন</span>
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
                আপনার {toBanglaDigits(myPendingPayments.length)}টি জমার অনুরোধ Pending আছে
              </h2>
              <p className="text-xs text-amber-800 mt-0.5">
                অ্যাকাউন্টস যাচাই করে অনুমোদন দিলে আপনার জমাটি হিসাবে যুক্ত হয়ে যাবে।
              </p>
            </div>
          </div>
          {canSeePaymentTab && (
            <button
              type="button"
              onClick={() => onNavigate('payment')}
              className="vs-glossy-option min-h-[40px] px-4 rounded-xl text-xs font-semibold text-amber-950 whitespace-nowrap shrink-0"
            >
              অবস্থা দেখুন →
            </button>
          )}
        </section>
      )}

      {/* Hero Focal Anchor: Cash in Hand */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4">
            <img
              src="/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg"
              alt="Islampara Development Society (IDS) Logo"
              referrerPolicy="no-referrer"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-contain bg-white border border-slate-200 p-1 shrink-0 shadow-xs"
            />
            <div className="space-y-2">
              <p className="text-xs sm:text-sm text-slate-500">
                Islampara Development Society · Super Admin: {settings?.ownerName || 'Mehedy Hasan Suzon'} · {toBanglaDigits(kpis.memberCount)} জন সদস্য
              </p>
              <div>
                <p className="text-sm font-medium text-slate-600">
                  {isApprover ? 'হাতে থাকা নগদ (Cash in Hand)' : 'অনুমোদিত মোট সংগ্রহ / তহবিল'}
                </p>
                <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-slate-950 font-mono-num mt-1">
                  {formatTaka(isApprover ? kpis.cashInHand : kpis.totalCollection)}
                </h1>
              </div>
              {isApprover ? (
                <p className="text-xs text-slate-500 font-mono-num">
                  মোট সংগ্রহ {formatTaka(kpis.totalCollection)} + ফেরত {formatTaka(kpis.returnedInvestment)} + লাভ {formatTaka(kpis.totalProfit)} − ইনভেস্ট {formatTaka(kpis.totalInvested)} − ব্যয় {formatTaka(kpis.totalExpense)}
                </p>
              ) : (
                <p className="text-xs text-slate-500 font-mono-num">
                  হাতে নগদ {formatTaka(kpis.cashInHand)} · ইনভেস্টমেন্ট {formatTaka(kpis.activeInvestmentDue)} · লাভ {formatTaka(kpis.totalProfit)}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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
                className="vs-glossy-option-active min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>{isApprover ? 'নতুন জমা এন্ট্রি' : 'মাসিক জমা পাঠান'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">হাতে থাকা নগদ</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatTaka(kpis.cashInHand)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            অনুমোদিত বর্তমান তহবিল
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">চলমান বিনিয়োগ</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatTaka(kpis.activeInvestmentDue)}
          </p>
          <p className="text-xs text-slate-500 font-mono-num">
            মোট {formatTaka(kpis.totalInvested)} · ফেরত {formatTaka(kpis.returnedInvestment)}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">মোট লাভ / আয়</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-900 font-mono-num">
            {formatTaka(kpis.totalProfit)}
          </p>
          <p className="text-xs text-slate-500">ইনভেস্টমেন্ট কিস্তি থেকে আয়</p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">মোট ব্যয়</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono-num">
            {formatTaka(kpis.totalExpense)}
          </p>
          <p className="text-xs text-slate-500">সমিতি পরিচালন ব্যয়</p>
        </div>
      </section>

      {/* Interactive Analytics: Monthly Collection Trends & Expense Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7 min-w-0">
          <CollectionTrendChart
            members={members}
            payments={payments}
            isApprover={isApprover}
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
                {formatMonthFullBn(DEFAULT_CURRENT_MONTH)} — মাসিক জমার অবস্থা
              </h2>
              {isApprover ? (
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  {toBanglaDigits(kpis.currentMonthPaidCount)} জন Paid · {toBanglaDigits(kpis.currentMonthDueCount)} জন Due · বাকি {formatTaka(kpis.currentMonthRemainingAmount)}
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-0.5">
                  আপনার নিজস্ব অনুমোদিত ও অপেক্ষমাণ জমাগুলো জমা এন্ট্রি ট্যাবে দেখুন।
                </p>
              )}
            </div>
            {canSeeMembersTab && (
              <button
                type="button"
                onClick={() => onNavigate('members')}
                className="vs-glossy-option min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-emerald-900 self-start sm:self-center whitespace-nowrap"
              >
                সদস্য তালিকা →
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
                          <span>ডিসেম্বর ২০২৬ বাকি · ৳২,০০০</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickPayMember(member.recordId, DEFAULT_CURRENT_MONTH)}
                        className="vs-glossy-dark min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap"
                      >
                        জমা নিন
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-4 text-sm text-emerald-900 flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{formatMonthFullBn(DEFAULT_CURRENT_MONTH)}-এর সব সদস্যের জমা সম্পন্ন হয়েছে।</span>
                </div>
              )}

              {paidMembers.length > 0 && (
                <div className="border-t border-slate-200/70 pt-4">
                  <p className="text-xs font-semibold text-slate-500 mb-2">
                    {formatMonthFullBn(DEFAULT_CURRENT_MONTH)}-এ জমা দিয়েছেন ({toBanglaDigits(paidMembers.length)} জন)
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
                <p className="font-bold text-slate-900">সদস্য জমা দেওয়ার ধাপ:</p>
                <p>১. &ldquo;জমা এন্ট্রি&rdquo; ট্যাবে গিয়ে মাস ও পেমেন্ট মাধ্যম (bKash / Nagad / Bank / Cash) নির্বাচন করুন।</p>
                <p>২. Transaction ID ও Sender নম্বর দিয়ে সাবমিট করলে তা <strong>Pending</strong> অবস্থায় অ্যাকাউন্টসে যাবে।</p>
                <p>৩. অ্যাকাউন্টস যাচাই করে অনুমোদন দিলেই আপনার মোট জমার হিসাবে যুক্ত হবে।</p>
              </div>
              {canSeePaymentTab && (
                <button
                  type="button"
                  onClick={() => onNavigate('payment')}
                  className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-xs font-bold"
                >
                  আপনার জমা ও Pending ইতিহাস দেখুন →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Card: Google Sheets Sync (Owner/Accounts) OR Member Security Info */}
        {isApprover && settings ? (
          <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Google Sheet লাইভ সিঙ্ক</h2>
              <p className="text-xs text-slate-500">
                ৬টি ট্যাব: Members · Payments_Deposits · Investments · Expenses_Income · Summary · Sync_Log
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-3 text-sm">
              {settings.spreadsheetId ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">সংযুক্ত শিট</p>
                  <p className="text-sm font-semibold text-slate-900 break-words">
                    {settings.spreadsheetTitle || 'IDS Google Sheet'}
                  </p>
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${settings.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:underline"
                  >
                    <span>Google Sheet খুলুন</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  এখনো কোনো Google Sheet সংযুক্ত হয়নি। রিপোর্ট ট্যাব থেকে শিট তৈরি বা সংযুক্ত করুন।
                </p>
              )}

              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">অপেক্ষমাণ / ব্যর্থ সিঙ্ক</span>
                <span
                  className={`font-bold font-mono-num ${
                    kpis.pendingSyncCount > 0 ? 'text-amber-700' : 'text-emerald-800'
                  }`}
                >
                  {toBanglaDigits(kpis.pendingSyncCount)} টি এন্ট্রি
                </span>
              </div>

              {!hasGoogleToken && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="text-xs text-slate-600 flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>অটো-সিঙ্ক চালু রাখতে Google Sheets অনুমতি পুনরায় সক্রিয় করুন।</span>
                  </p>
                  <button
                    type="button"
                    onClick={onReconnectGoogle}
                    className="vs-glossy-option w-full min-h-[40px] rounded-xl text-xs font-semibold text-slate-900"
                  >
                    Google Sheets সক্রিয় করুন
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
                        ? 'সিঙ্ক হচ্ছে...'
                        : 'এখনই সব সিঙ্ক করুন'
                      : 'Google Sheet সেটআপ করুন'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-900 shrink-0" />
              <h2 className="text-base font-bold text-slate-900">সদস্য অ্যাকাউন্ট তথ্য</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              আপনার ব্যক্তিগত প্রোফাইল, ফোন নম্বর, রক্তের গ্রুপ ও ছবি &ldquo;প্রোফাইল&rdquo; ট্যাব থেকে আপডেট রাখতে পারেন।
            </p>
            {canSeeProfileTab && (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="vs-glossy-option w-full min-h-[42px] rounded-xl text-xs font-semibold text-slate-900"
              >
                আমার প্রোফাইল দেখুন
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
