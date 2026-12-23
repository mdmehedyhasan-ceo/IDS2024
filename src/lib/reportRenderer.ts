import {
  DEFAULT_CURRENT_MONTH,
  MONTHLY_FEE_TAKA,
  formatDateBn,
  formatMonthFullBn,
  formatMonthShortBn,
  formatTaka,
  toBanglaDigits,
} from '../data/banks';
import type { AppLanguage } from '../contexts/LanguageContext';
import { getMemberPaidMonths, getMemberPendingMonths } from './security';
import type {
  IncomeExpense,
  Investment,
  InvestmentProjectType,
  Member,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from '../types/ids';

export type ReportMode = 'accounts' | 'monthly' | 'daily' | 'project' | 'custom';
export type ReportFormat = 'png' | 'jpg';

export interface ReportFilters {
  monthKey: string;
  dailyMode: 'single' | 'range';
  date: string;
  fromDate: string;
  toDate: string;
  projectId: string; // 'all' or investment recordId
  projectType: 'all' | InvestmentProjectType;
  projectStatus: 'all' | 'DUE' | 'Paid';
  memberId: string; // 'all' or member recordId
  memberStatus: 'all' | 'paid' | 'due' | 'pending';
  paymentStatus: 'all' | PaymentStatus;
  paymentMethod: 'all' | PaymentMethod;
  includeDeposits: boolean;
  includeInvestments: boolean;
  includeTransactions: boolean;
  includeMembersSummary: boolean;
  customTitle: string;
  customNote: string;
}

export interface ReportDataInput {
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  generatedByName: string;
  spreadsheetTitle?: string;
}

export interface ReportKpi {
  label: string;
  value: string;
  accent: 'emerald' | 'amber' | 'sky' | 'rose' | 'indigo' | 'slate';
  sub?: string;
}

export interface ReportColumn {
  label: string;
  widthRatio: number;
  align?: 'left' | 'right' | 'center';
}

export interface ReportCell {
  text: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose' | 'sky' | 'muted' | 'bold';
}

export interface ReportSection {
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: ReportCell[][];
  emptyText: string;
}

export interface ReportDocument {
  title: string;
  subtitle: string;
  criteriaLine: string;
  generatedAtLabel: string;
  preparedByLabel: string;
  kpis: ReportKpi[];
  sections: ReportSection[];
  noteText?: string;
  filenameBase: string;
  lang: AppLanguage;
}

export const PROJECT_TYPE_LABELS: Record<
  InvestmentProjectType,
  { bn: string; en: string }
> = {
  land: { bn: 'জমি কন্ডিশন', en: 'Land Condition' },
  land_purchase: { bn: 'জমি ক্রয়', en: 'Land Purchase' },
  business: { bn: 'ব্যবসা / বাণিজ্য', en: 'Business' },
  agriculture: { bn: 'কৃষি / ফসল', en: 'Agriculture' },
  shop_property: { bn: 'দোকান / সম্পত্তি', en: 'Shop / Property' },
  fishery_livestock: { bn: 'মৎস্য / খামার', en: 'Fishery / Livestock' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

const EN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const EN_MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function fmtDigits(val: string | number, lang: AppLanguage): string {
  return lang === 'en' ? String(val) : toBanglaDigits(val);
}

function fmtMoney(amount: number, lang: AppLanguage): string {
  if (lang === 'bn') return formatTaka(amount);
  const isNeg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  const s = String(abs);
  let out = s;
  if (s.length > 3) {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    out = `${rest},${last3}`;
  }
  return `${isNeg ? '-' : ''}৳${out}`;
}

function fmtMonthFull(ym: string, lang: AppLanguage): string {
  if (lang === 'bn') return formatMonthFullBn(ym);
  const [y, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${EN_MONTHS_FULL[m - 1]} ${y}`;
}

function fmtMonthShort(ym: string, lang: AppLanguage): string {
  if (lang === 'bn') return formatMonthShortBn(ym);
  const [y, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${EN_MONTHS_SHORT[m - 1]} ${y}`;
}

function fmtDate(isoDate: string, lang: AppLanguage): string {
  if (!isoDate) return lang === 'en' ? '—' : '—';
  if (lang === 'bn') return formatDateBn(isoDate);
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const idx = Number(m) - 1;
  if (idx < 0 || idx > 11) return isoDate;
  return `${Number(d)} ${EN_MONTHS_SHORT[idx]} ${y}`;
}

function paymentStatusLabel(status: PaymentStatus, lang: AppLanguage): { text: string; tone: ReportCell['tone'] } {
  if (status === 'active') {
    return { text: lang === 'en' ? 'Approved' : 'অনুমোদিত', tone: 'emerald' };
  }
  if (status === 'pending_approval') {
    return { text: lang === 'en' ? 'Pending' : 'অপেক্ষমাণ', tone: 'amber' };
  }
  if (status === 'rejected') {
    return { text: lang === 'en' ? 'Rejected' : 'প্রত্যাখ্যাত', tone: 'rose' };
  }
  return { text: lang === 'en' ? 'Cancelled' : 'বাতিল', tone: 'rose' };
}

function getEffectivePaymentDate(p: Payment): string {
  return p.reflectDate || p.paymentDate || '';
}

function matchesDateRange(dateStr: string, fromDate: string, toDate: string): boolean {
  if (!fromDate && !toDate) return true;
  if (!dateStr) return false;
  if (fromDate && dateStr < fromDate) return false;
  if (toDate && dateStr > toDate) return false;
  return true;
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/_+/g, '_').slice(0, 64);
}

export function buildReportDocument(
  mode: ReportMode,
  filters: ReportFilters,
  data: ReportDataInput,
  lang: AppLanguage
): ReportDocument {
  const tr = (bn: string, en: string) => (lang === 'en' ? en : bn);
  const now = new Date();
  const generatedAtLabel = now.toLocaleString(lang === 'en' ? 'en-US' : 'bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const { members, payments, investments, transactions, generatedByName } = data;
  const activePayments = payments.filter((p) => p.status === 'active');
  const activeTx = transactions.filter((t) => t.status === 'active');

  const basePreparedBy = `${tr('প্রস্তুতকারক:', 'Prepared by:')} ${generatedByName || 'IDS Accounts'}`;
  const noteText = filters.customNote.trim() || undefined;

  const filterPayments = (source: Payment[], ignoreDate = false) =>
    source.filter((p) => {
      if (filters.paymentStatus !== 'all' && p.status !== filters.paymentStatus) return false;
      if (filters.paymentMethod !== 'all' && p.method !== filters.paymentMethod) return false;
      if (filters.memberId !== 'all' && p.memberId !== filters.memberId) return false;
      if (!ignoreDate && mode !== 'monthly' && mode !== 'accounts' && mode !== 'project') {
        const d = getEffectivePaymentDate(p);
        if (mode === 'daily') {
          if (filters.dailyMode === 'single') {
            if (filters.date && d !== filters.date) return false;
          } else if (!matchesDateRange(d, filters.fromDate, filters.toDate)) {
            return false;
          }
        } else if (mode === 'custom') {
          if (!matchesDateRange(d, filters.fromDate, filters.toDate)) return false;
        }
      }
      return true;
    });

  // 1) ACCOUNTS / OVERALL SUMMARY REPORT
  if (mode === 'accounts') {
    const filteredPay = filterPayments(payments, true);
    const totalEntryFees = members.reduce(
      (sum, m) => sum + (m.entryFeePaid ? m.entryFeeAmount : 0),
      0
    );
    const totalMonthlyDeposits = activePayments.reduce((sum, p) => sum + p.amount, 0);
    const totalCollection = totalEntryFees + totalMonthlyDeposits;
    const totalInvested = investments.reduce((sum, i) => sum + i.amount, 0);
    const totalReturned = investments.reduce(
      (sum, i) => sum + (i.status === 'Paid' ? i.returnedAmount || i.amount : i.returnedAmount),
      0
    );
    const runningInvestment = Math.max(0, totalInvested - totalReturned);
    const totalProfit = activeTx
      .filter((t) => t.type === 'profit')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalExpense = activeTx
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + t.amount, 0);
    const cashInHand =
      totalCollection + totalReturned + totalProfit - totalInvested - totalExpense;
    const pendingApprovalCount = payments.filter((p) => p.status === 'pending_approval').length;

    const memberRows: ReportCell[][] = members.map((m) => {
      const paidMonths = getMemberPaidMonths(m.recordId, activePayments);
      const depositSum = activePayments
        .filter((p) => p.memberId === m.recordId)
        .reduce((s, p) => s + p.amount, 0);
      const entryAmt = m.entryFeePaid ? m.entryFeeAmount : 0;
      const curPaid = paidMonths.has(DEFAULT_CURRENT_MONTH);
      return [
        { text: m.name, tone: 'bold' },
        { text: fmtDigits(paidMonths.size, lang), align: undefined } as ReportCell,
        { text: fmtMoney(entryAmt, lang) },
        { text: fmtMoney(depositSum, lang) },
        { text: fmtMoney(entryAmt + depositSum, lang), tone: 'emerald' },
        {
          text: curPaid
            ? tr('পরিশোধিত', 'Paid')
            : tr('বাকি', 'Due'),
          tone: curPaid ? 'emerald' : 'amber',
        },
      ];
    });

    const recentPayRows: ReportCell[][] = filteredPay
      .slice()
      .sort((a, b) => getEffectivePaymentDate(b).localeCompare(getEffectivePaymentDate(a)))
      .slice(0, 20)
      .map((p) => {
        const st = paymentStatusLabel(p.status, lang);
        return [
          { text: fmtDate(getEffectivePaymentDate(p), lang) },
          { text: p.memberName, tone: 'bold' },
          { text: p.months.map((m) => fmtMonthShort(m, lang)).join(', ') },
          { text: p.method },
          { text: fmtMoney(p.amount, lang), tone: p.status === 'active' ? 'emerald' : 'default' },
          { text: st.text, tone: st.tone },
        ];
      });

    const criteriaParts: string[] = [
      tr('পূর্ণাঙ্গ সমিতির হিসাব', 'Full Society Ledger'),
      filters.paymentStatus !== 'all'
        ? `${tr('অবস্থা:', 'Status:')} ${paymentStatusLabel(filters.paymentStatus, lang).text}`
        : tr('সকল অবস্থা', 'All Status'),
      filters.paymentMethod !== 'all'
        ? `${tr('মাধ্যম:', 'Method:')} ${filters.paymentMethod}`
        : tr('সকল মাধ্যম', 'All Methods'),
    ];

    return {
      title: filters.customTitle.trim() || tr('সার্বিক অ্যাকাউন্টস প্রতিবেদন', 'Overall Accounts Report'),
      subtitle: tr(
        `মোট ${fmtDigits(members.length, lang)} জন সদস্য · চলতি মাস: ${fmtMonthFull(DEFAULT_CURRENT_MONTH, lang)}`,
        `${members.length} Members · Active Month: ${fmtMonthFull(DEFAULT_CURRENT_MONTH, lang)}`
      ),
      criteriaLine: criteriaParts.join('  •  '),
      generatedAtLabel,
      preparedByLabel: basePreparedBy,
      noteText,
      lang,
      filenameBase: sanitizeFilename(`IDS_Accounts_Report_${new Date().toISOString().slice(0, 10)}`),
      kpis: [
        { label: tr('মোট সংগ্রহ', 'Total Collection'), value: fmtMoney(totalCollection, lang), accent: 'emerald', sub: `${tr('ভর্তি ফি', 'Entry')}: ${fmtMoney(totalEntryFees, lang)}` },
        { label: tr('হাতে নগদ', 'Cash in Hand'), value: fmtMoney(cashInHand, lang), accent: 'sky', sub: `${tr('অপেক্ষমাণ', 'Pending')}: ${fmtDigits(pendingApprovalCount, lang)}` },
        { label: tr('মোট বিনিয়োগ', 'Total Invested'), value: fmtMoney(totalInvested, lang), accent: 'indigo', sub: `${tr('চলমান', 'Running')}: ${fmtMoney(runningInvestment, lang)}` },
        { label: tr('ফেরত আসল', 'Returned Capital'), value: fmtMoney(totalReturned, lang), accent: 'slate' },
        { label: tr('মোট লাভ', 'Total Profit'), value: fmtMoney(totalProfit, lang), accent: 'emerald' },
        { label: tr('মোট ব্যয়', 'Total Expense'), value: fmtMoney(totalExpense, lang), accent: 'rose' },
      ],
      sections: [
        {
          title: tr('সদস্যভিত্তিক মোট জমার হিসাব', 'Member-wise Contribution Summary'),
          columns: [
            { label: tr('সদস্যের নাম', 'Member Name'), widthRatio: 0.30, align: 'left' },
            { label: tr('মাস', 'Months'), widthRatio: 0.09, align: 'center' },
            { label: tr('ভর্তি ফি', 'Entry'), widthRatio: 0.14, align: 'right' },
            { label: tr('মাসিক জমা', 'Deposits'), widthRatio: 0.16, align: 'right' },
            { label: tr('মোট', 'Total'), widthRatio: 0.17, align: 'right' },
            { label: fmtMonthShort(DEFAULT_CURRENT_MONTH, lang), widthRatio: 0.14, align: 'center' },
          ],
          rows: memberRows,
          emptyText: tr('কোনো সদস্যের তথ্য পাওয়া যায়নি', 'No member records found'),
        },
        {
          title: tr('সাম্প্রতিক জমা ও পেমেন্ট তালিকা (সর্বোচ্চ ২০টি)', 'Recent Deposits & Payments (Latest 20)'),
          columns: [
            { label: tr('তারিখ', 'Date'), widthRatio: 0.15, align: 'left' },
            { label: tr('সদস্য', 'Member'), widthRatio: 0.24, align: 'left' },
            { label: tr('মাস', 'Months'), widthRatio: 0.22, align: 'left' },
            { label: tr('মাধ্যম', 'Method'), widthRatio: 0.11, align: 'center' },
            { label: tr('টাকা', 'Amount'), widthRatio: 0.15, align: 'right' },
            { label: tr('অবস্থা', 'Status'), widthRatio: 0.13, align: 'center' },
          ],
          rows: recentPayRows,
          emptyText: tr('নির্বাচিত শর্তে কোনো পেমেন্ট নেই', 'No payments match selected criteria'),
        },
      ],
    };
  }

  // 2) MONTHLY REPORT
  if (mode === 'monthly') {
    const ym = filters.monthKey || DEFAULT_CURRENT_MONTH;
    const monthLabel = fmtMonthFull(ym, lang);
    const rows: ReportCell[][] = [];
    let paidCount = 0;
    let dueCount = 0;
    let pendingCount = 0;
    let collectedAmount = 0;

    for (const m of members) {
      if (filters.memberId !== 'all' && m.recordId !== filters.memberId) continue;
      const paidSet = getMemberPaidMonths(m.recordId, activePayments);
      const pendingSet = getMemberPendingMonths(m.recordId, payments);
      const isPaid = paidSet.has(ym);
      const isPending = !isPaid && pendingSet.has(ym);
      const statusKey: 'paid' | 'due' | 'pending' = isPaid ? 'paid' : isPending ? 'pending' : 'due';

      if (isPaid) paidCount += 1;
      else if (isPending) pendingCount += 1;
      else dueCount += 1;

      const matchingPay = payments.find(
        (p) =>
          p.memberId === m.recordId &&
          p.months.includes(ym) &&
          (p.status === 'active' || p.status === 'pending_approval')
      );

      if (isPaid) {
        collectedAmount += MONTHLY_FEE_TAKA;
      }

      if (filters.memberStatus !== 'all' && filters.memberStatus !== statusKey) continue;
      if (filters.paymentMethod !== 'all' && matchingPay?.method !== filters.paymentMethod) {
        if (!(filters.memberStatus === 'due' && !matchingPay)) continue;
      }

      rows.push([
        { text: m.name, tone: 'bold' },
        {
          text: isPaid
            ? tr('পরিশোধিত', 'Paid')
            : isPending
              ? tr('অপেক্ষমাণ', 'Pending')
              : tr('বাকি (DUE)', 'DUE'),
          tone: isPaid ? 'emerald' : isPending ? 'amber' : 'rose',
        },
        {
          text: isPaid
            ? fmtMoney(MONTHLY_FEE_TAKA, lang)
            : isPending
              ? fmtMoney(MONTHLY_FEE_TAKA, lang)
              : fmtMoney(MONTHLY_FEE_TAKA, lang),
          tone: isPaid ? 'emerald' : isPending ? 'amber' : 'rose',
        },
        { text: matchingPay?.method || '—' },
        { text: matchingPay ? fmtDate(getEffectivePaymentDate(matchingPay), lang) : '—' },
        { text: matchingPay?.transactionId || matchingPay?.senderNumber || '—', tone: 'muted' },
      ]);
    }

    const monthProfit = activeTx
      .filter((t) => t.type === 'profit' && t.receiveDate.startsWith(ym))
      .reduce((s, t) => s + t.amount, 0);
    const monthExpense = activeTx
      .filter((t) => t.type === 'expense' && t.receiveDate.startsWith(ym))
      .reduce((s, t) => s + t.amount, 0);
    const monthTxList = activeTx.filter((t) => t.receiveDate.startsWith(ym));
    const txRows: ReportCell[][] = monthTxList.map((t) => [
      { text: fmtDate(t.receiveDate, lang) },
      { text: t.type === 'profit' ? tr('লাভ', 'Profit') : tr('ব্যয়', 'Expense'), tone: t.type === 'profit' ? 'emerald' : 'rose' },
      { text: t.title, tone: 'bold' },
      { text: t.handledBy || '—', tone: 'muted' },
      { text: fmtMoney(t.amount, lang), tone: t.type === 'profit' ? 'emerald' : 'rose' },
    ]);

    const remainingDueAmt = (dueCount + pendingCount) * MONTHLY_FEE_TAKA;
    const sections: ReportSection[] = [
      {
        title: tr(`${monthLabel} মাসের সদস্যভিত্তিক তালিকা`, `Member Status — ${monthLabel}`),
        columns: [
          { label: tr('সদস্যের নাম', 'Member Name'), widthRatio: 0.28, align: 'left' },
          { label: tr('অবস্থা', 'Status'), widthRatio: 0.14, align: 'center' },
          { label: tr('টাকা', 'Amount'), widthRatio: 0.14, align: 'right' },
          { label: tr('মাধ্যম', 'Method'), widthRatio: 0.12, align: 'center' },
          { label: tr('তারিখ', 'Date'), widthRatio: 0.14, align: 'center' },
          { label: tr('রেফারেন্স / TrxID', 'Ref / TrxID'), widthRatio: 0.18, align: 'left' },
        ],
        rows,
        emptyText: tr('নির্বাচিত ফিল্টারে কোনো সদস্য পাওয়া যায়নি', 'No members match selected filters'),
      },
    ];
    if (txRows.length > 0) {
      sections.push({
        title: tr(`${monthLabel} মাসের লাভ ও ব্যয়`, `Profit & Expense — ${monthLabel}`),
        columns: [
          { label: tr('তারিখ', 'Date'), widthRatio: 0.16, align: 'left' },
          { label: tr('ধরন', 'Type'), widthRatio: 0.14, align: 'center' },
          { label: tr('বিবরণ', 'Description'), widthRatio: 0.36, align: 'left' },
          { label: tr('দায়িত্বপ্রাপ্ত', 'Handled By'), widthRatio: 0.18, align: 'left' },
          { label: tr('টাকা', 'Amount'), widthRatio: 0.16, align: 'right' },
        ],
        rows: txRows,
        emptyText: tr('এই মাসে কোনো লাভ বা ব্যয় নেই', 'No profit or expense in this month'),
      });
    }

    return {
      title: filters.customTitle.trim() || tr(`মাসিক হিসাব প্রতিবেদন — ${monthLabel}`, `Monthly Report — ${monthLabel}`),
      subtitle: tr(
        `মাসিক চাঁদা ৳২,০০০ প্রতি সদস্য · ${monthLabel}`,
        `Monthly Deposit ৳2,000 / member · ${monthLabel}`
      ),
      criteriaLine: [
        `${tr('মাস:', 'Month:')} ${monthLabel}`,
        filters.memberStatus !== 'all'
          ? `${tr('অবস্থা:', 'Status:')} ${filters.memberStatus.toUpperCase()}`
          : tr('সকল সদস্য', 'All Status'),
        filters.paymentMethod !== 'all' ? `${tr('মাধ্যম:', 'Method:')} ${filters.paymentMethod}` : tr('সকল মাধ্যম', 'All Methods'),
      ].join('  •  '),
      generatedAtLabel,
      preparedByLabel: basePreparedBy,
      noteText,
      lang,
      filenameBase: sanitizeFilename(`IDS_Monthly_Report_${ym}`),
      kpis: [
        { label: tr('পরিশোধিত সদস্য', 'Paid Members'), value: fmtDigits(paidCount, lang), accent: 'emerald' },
        { label: tr('বাকি সদস্য (DUE)', 'Due Members'), value: fmtDigits(dueCount, lang), accent: 'rose', sub: pendingCount > 0 ? `${tr('অপেক্ষমাণ', 'Pending')}: ${fmtDigits(pendingCount, lang)}` : undefined },
        { label: tr('আদায়কৃত চাঁদা', 'Collected Amount'), value: fmtMoney(collectedAmount, lang), accent: 'emerald' },
        { label: tr('বাকি টাকা', 'Remaining Due'), value: fmtMoney(remainingDueAmt, lang), accent: 'amber' },
        { label: tr('মাসের লাভ', 'Monthly Profit'), value: fmtMoney(monthProfit, lang), accent: 'sky' },
        { label: tr('মাসের ব্যয়', 'Monthly Expense'), value: fmtMoney(monthExpense, lang), accent: 'rose' },
      ],
      sections,
    };
  }

  // 3) DAILY (OR DATE RANGE) REPORT
  if (mode === 'daily') {
    const isSingle = filters.dailyMode === 'single';
    const rangeLabel = isSingle
      ? fmtDate(filters.date, lang)
      : `${fmtDate(filters.fromDate, lang)} — ${fmtDate(filters.toDate, lang)}`;

    const dayMatch = (d: string) =>
      isSingle ? (!filters.date || d === filters.date) : matchesDateRange(d, filters.fromDate, filters.toDate);

    const dayPayments = filterPayments(payments, false);
    const dayTx = activeTx.filter((t) => dayMatch(t.receiveDate));
    const dayInvs = investments.filter(
      (i) => dayMatch(i.date) || (i.returnedDate && dayMatch(i.returnedDate))
    );

    const payInTotal = dayPayments
      .filter((p) => p.status === 'active')
      .reduce((s, p) => s + p.amount, 0);
    const profitTotal = dayTx
      .filter((t) => t.type === 'profit')
      .reduce((s, t) => s + t.amount, 0);
    const expenseTotal = dayTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const invOutTotal = dayInvs
      .filter((i) => dayMatch(i.date))
      .reduce((s, i) => s + i.amount, 0);
    const invReturnTotal = dayInvs
      .filter((i) => i.returnedDate && dayMatch(i.returnedDate))
      .reduce((s, i) => s + (i.returnedAmount || i.amount), 0);
    const netFlow = payInTotal + profitTotal + invReturnTotal - expenseTotal - invOutTotal;

    const depositRows: ReportCell[][] = dayPayments.map((p) => {
      const st = paymentStatusLabel(p.status, lang);
      return [
        { text: fmtDate(getEffectivePaymentDate(p), lang) },
        { text: p.memberName, tone: 'bold' },
        { text: p.months.map((m) => fmtMonthShort(m, lang)).join(', ') },
        { text: p.method },
        { text: fmtMoney(p.amount, lang), tone: p.status === 'active' ? 'emerald' : 'default' },
        { text: st.text, tone: st.tone },
      ];
    });

    const txRows: ReportCell[][] = [
      ...dayTx.map((t) => [
        { text: fmtDate(t.receiveDate, lang) },
        { text: t.type === 'profit' ? tr('লাভ', 'Profit') : tr('ব্যয়', 'Expense'), tone: (t.type === 'profit' ? 'emerald' : 'rose') as ReportCell['tone'] },
        { text: t.title, tone: 'bold' as ReportCell['tone'] },
        { text: t.handledBy || t.notes || '—', tone: 'muted' as ReportCell['tone'] },
        { text: fmtMoney(t.amount, lang), tone: (t.type === 'profit' ? 'emerald' : 'rose') as ReportCell['tone'] },
      ]),
      ...dayInvs.map((i) => {
        const isRet = i.returnedDate && dayMatch(i.returnedDate);
        return [
          { text: fmtDate(isRet ? i.returnedDate : i.date, lang) },
          { text: isRet ? tr('বিনিয়োগ ফেরত', 'Inv. Return') : tr('বিনিয়োগ', 'Invested'), tone: (isRet ? 'emerald' : 'amber') as ReportCell['tone'] },
          { text: i.title, tone: 'bold' as ReportCell['tone'] },
          { text: i.partyName || '—', tone: 'muted' as ReportCell['tone'] },
          { text: fmtMoney(isRet ? i.returnedAmount || i.amount : i.amount, lang), tone: (isRet ? 'emerald' : 'amber') as ReportCell['tone'] },
        ];
      }),
    ];

    return {
      title:
        filters.customTitle.trim() ||
        (isSingle
          ? tr(`দৈনিক হিসাব প্রতিবেদন — ${rangeLabel}`, `Daily Report — ${rangeLabel}`)
          : tr(`তারিখভিত্তিক প্রতিবেদন — ${rangeLabel}`, `Date Range Report — ${rangeLabel}`)),
      subtitle: tr(
        'জমা, লাভ, ব্যয় ও বিনিয়োগ লেনদেনের সারসংক্ষেপ',
        'Summary of deposits, profits, expenses, and investment flows'
      ),
      criteriaLine: [
        `${tr('সময়কাল:', 'Period:')} ${rangeLabel}`,
        filters.paymentStatus !== 'all'
          ? `${tr('অবস্থা:', 'Status:')} ${paymentStatusLabel(filters.paymentStatus, lang).text}`
          : tr('সকল অবস্থা', 'All Status'),
        filters.paymentMethod !== 'all' ? `${tr('মাধ্যম:', 'Method:')} ${filters.paymentMethod}` : tr('সকল মাধ্যম', 'All Methods'),
      ].join('  •  '),
      generatedAtLabel,
      preparedByLabel: basePreparedBy,
      noteText,
      lang,
      filenameBase: sanitizeFilename(
        isSingle
          ? `IDS_Daily_Report_${filters.date || 'today'}`
          : `IDS_Range_Report_${filters.fromDate || 'start'}_${filters.toDate || 'end'}`
      ),
      kpis: [
        { label: tr('অনুমোদিত জমা', 'Approved Deposits'), value: fmtMoney(payInTotal, lang), accent: 'emerald' },
        { label: tr('লাভ আয়', 'Profit Income'), value: fmtMoney(profitTotal, lang), accent: 'sky' },
        { label: tr('ব্যয়', 'Expenses'), value: fmtMoney(expenseTotal, lang), accent: 'rose' },
        { label: tr('বিনিয়োগ প্রদান', 'Invested Out'), value: fmtMoney(invOutTotal, lang), accent: 'amber' },
        { label: tr('বিনিয়োগ ফেরত', 'Returned In'), value: fmtMoney(invReturnTotal, lang), accent: 'indigo' },
        { label: tr('নিট ক্যাশ ফ্লো', 'Net Cashflow'), value: fmtMoney(netFlow, lang), accent: netFlow >= 0 ? 'emerald' : 'rose' },
      ],
      sections: [
        {
          title: tr('দৈনিক জমা ও পেমেন্ট এন্ট্রি', 'Deposits & Payment Entries'),
          columns: [
            { label: tr('তারিখ', 'Date'), widthRatio: 0.15, align: 'left' },
            { label: tr('সদস্য', 'Member'), widthRatio: 0.25, align: 'left' },
            { label: tr('মাস', 'Months'), widthRatio: 0.21, align: 'left' },
            { label: tr('মাধ্যম', 'Method'), widthRatio: 0.11, align: 'center' },
            { label: tr('টাকা', 'Amount'), widthRatio: 0.15, align: 'right' },
            { label: tr('অবস্থা', 'Status'), widthRatio: 0.13, align: 'center' },
          ],
          rows: depositRows,
          emptyText: tr('নির্বাচিত তারিখে কোনো জমার এন্ট্রি নেই', 'No deposits on selected date(s)'),
        },
        {
          title: tr('লাভ, ব্যয় ও বিনিয়োগ লেনদেন', 'Profit, Expense & Investment Activity'),
          columns: [
            { label: tr('তারিখ', 'Date'), widthRatio: 0.16, align: 'left' },
            { label: tr('ধরন', 'Type'), widthRatio: 0.16, align: 'center' },
            { label: tr('বিবরণ', 'Title'), widthRatio: 0.31, align: 'left' },
            { label: tr('পার্টি / নোট', 'Party / Note'), widthRatio: 0.21, align: 'left' },
            { label: tr('টাকা', 'Amount'), widthRatio: 0.16, align: 'right' },
          ],
          rows: txRows,
          emptyText: tr('নির্বাচিত তারিখে কোনো আয়/ব্যয় বা বিনিয়োগ লেনদেন নেই', 'No profit, expense, or investment entries'),
        },
      ],
    };
  }

  // 4) PROJECT-WISE / INVESTMENT REPORT
  if (mode === 'project') {
    const filteredInvs = investments.filter((inv) => {
      if (filters.projectId !== 'all' && inv.recordId !== filters.projectId) return false;
      if (filters.projectType !== 'all' && (inv.projectType || 'other') !== filters.projectType) {
        return false;
      }
      if (filters.projectStatus !== 'all' && inv.status !== filters.projectStatus) return false;
      return true;
    });

    const filteredInvIds = new Set(filteredInvs.map((i) => i.recordId));
    const linkedProfits = activeTx.filter(
      (t) => t.type === 'profit' && (filters.projectId === 'all' ? (t.investmentId ? filteredInvIds.has(t.investmentId) : true) : t.investmentId === filters.projectId)
    );

    const totalPrincipal = filteredInvs.reduce((s, i) => s + i.amount, 0);
    const totalReturned = filteredInvs.reduce(
      (s, i) => s + (i.status === 'Paid' ? i.returnedAmount || i.amount : i.returnedAmount),
      0
    );
    const runningCapital = Math.max(0, totalPrincipal - totalReturned);
    const totalProfit = linkedProfits.reduce((s, t) => s + t.amount, 0);
    const dueProjects = filteredInvs.filter((i) => i.status === 'DUE').length;
    const paidProjects = filteredInvs.filter((i) => i.status === 'Paid').length;

    const projectRows: ReportCell[][] = filteredInvs.map((inv) => {
      const pType = PROJECT_TYPE_LABELS[inv.projectType || 'other'];
      const invProfit = activeTx
        .filter((t) => t.type === 'profit' && t.investmentId === inv.recordId)
        .reduce((s, t) => s + t.amount, 0);
      const returned = inv.status === 'Paid' ? inv.returnedAmount || inv.amount : inv.returnedAmount;
      return [
        { text: inv.title, tone: 'bold' },
        { text: lang === 'en' ? pType.en : pType.bn, tone: 'muted' },
        { text: fmtDate(inv.date, lang) },
        { text: fmtMoney(inv.amount, lang) },
        { text: fmtMoney(returned, lang), tone: returned > 0 ? 'emerald' : 'muted' },
        { text: fmtMoney(invProfit, lang), tone: invProfit > 0 ? 'sky' : 'muted' },
        {
          text: inv.status === 'Paid' ? tr('ক্লোজড', 'Paid') : tr('চলমান', 'DUE'),
          tone: inv.status === 'Paid' ? 'emerald' : 'amber',
        },
      ];
    });

    const profitRows: ReportCell[][] = linkedProfits.map((t) => {
      const inv = investments.find((i) => i.recordId === t.investmentId);
      return [
        { text: fmtDate(t.receiveDate, lang) },
        { text: t.title, tone: 'bold' },
        { text: inv?.title || tr('সাধারণ লাভ', 'General'), tone: 'muted' },
        { text: t.handledBy || '—', tone: 'muted' },
        { text: fmtMoney(t.amount, lang), tone: 'emerald' },
      ];
    });

    const selectedProject =
      filters.projectId !== 'all'
        ? investments.find((i) => i.recordId === filters.projectId)
        : null;

    const criteriaParts: string[] = [
      selectedProject
        ? `${tr('প্রজেক্ট:', 'Project:')} ${selectedProject.title}`
        : tr(`মোট ${fmtDigits(filteredInvs.length, lang)}টি প্রজেক্ট`, `${filteredInvs.length} Projects`),
      filters.projectType !== 'all'
        ? PROJECT_TYPE_LABELS[filters.projectType][lang]
        : tr('সকল ক্যাটাগরি', 'All Categories'),
      filters.projectStatus !== 'all'
        ? filters.projectStatus === 'Paid'
          ? tr('ক্লোজড', 'Paid')
          : tr('চলমান (DUE)', 'DUE')
        : tr('সকল অবস্থা', 'All Status'),
    ];

    const detailSection: ReportSection[] = [];
    if (selectedProject) {
      detailSection.push({
        title: tr('নির্বাচিত প্রজেক্টের বিস্তারিত তথ্য', 'Selected Project Details'),
        columns: [
          { label: tr('বিবরণ', 'Field'), widthRatio: 0.30, align: 'left' },
          { label: tr('তথ্য', 'Details'), widthRatio: 0.70, align: 'left' },
        ],
        rows: [
          [{ text: tr('পার্টি / ব্যক্তির নাম', 'Party Name'), tone: 'muted' }, { text: selectedProject.partyName || '—', tone: 'bold' }],
          [{ text: tr('ফোন নম্বর', 'Phone'), tone: 'muted' }, { text: selectedProject.partyPhone || '—' }],
          [{ text: tr('অবস্থান / ঠিকানা', 'Location'), tone: 'muted' }, { text: selectedProject.locationAddress || '—' }],
          [{ text: tr('জমির পরিমাণ / দাগ', 'Area / Dag'), tone: 'muted' }, { text: [selectedProject.landArea, selectedProject.dagNumber].filter(Boolean).join(' · ') || '—' }],
          [{ text: tr('সাক্ষী / নোট', 'Witnesses / Notes'), tone: 'muted' }, { text: [selectedProject.witnesses, selectedProject.notes].filter(Boolean).join(' | ') || '—' }],
        ],
        emptyText: '—',
      });
    }

    return {
      title:
        filters.customTitle.trim() ||
        (selectedProject
          ? tr(`প্রজেক্ট প্রতিবেদন — ${selectedProject.title}`, `Project Report — ${selectedProject.title}`)
          : tr('প্রজেক্ট ও বিনিয়োগ ভিত্তিক প্রতিবেদন', 'Project-wise Investment Report')),
      subtitle: tr(
        'বিনিয়োগ মূলধন, ফেরত, চলমান স্থিতি ও অর্জিত লাভের পূর্ণাঙ্গ চিত্র',
        'Capital invested, returned amount, running balance, and profit earned'
      ),
      criteriaLine: criteriaParts.join('  •  '),
      generatedAtLabel,
      preparedByLabel: basePreparedBy,
      noteText,
      lang,
      filenameBase: sanitizeFilename(
        selectedProject ? `IDS_Project_${selectedProject.recordId}` : `IDS_Projects_Report_${new Date().toISOString().slice(0, 10)}`
      ),
      kpis: [
        { label: tr('মোট বিনিয়োগ', 'Principal Invested'), value: fmtMoney(totalPrincipal, lang), accent: 'indigo' },
        { label: tr('ফেরত আসল', 'Capital Returned'), value: fmtMoney(totalReturned, lang), accent: 'emerald' },
        { label: tr('চলমান স্থিতি', 'Running Balance'), value: fmtMoney(runningCapital, lang), accent: 'amber' },
        { label: tr('অর্জিত লাভ', 'Profit Earned'), value: fmtMoney(totalProfit, lang), accent: 'sky' },
        { label: tr('চলমান প্রজেক্ট', 'Active Projects'), value: fmtDigits(dueProjects, lang), accent: 'amber' },
        { label: tr('ক্লোজড প্রজেক্ট', 'Closed Projects'), value: fmtDigits(paidProjects, lang), accent: 'emerald' },
      ],
      sections: [
        ...detailSection,
        {
          title: tr('বিনিয়োগ প্রজেক্টের তালিকা', 'Investment Projects Breakdown'),
          columns: [
            { label: tr('প্রজেক্টের নাম', 'Project Title'), widthRatio: 0.24, align: 'left' },
            { label: tr('ধরন', 'Category'), widthRatio: 0.14, align: 'left' },
            { label: tr('তারিখ', 'Date'), widthRatio: 0.13, align: 'center' },
            { label: tr('মূলধন', 'Principal'), widthRatio: 0.13, align: 'right' },
            { label: tr('ফেরত', 'Returned'), widthRatio: 0.13, align: 'right' },
            { label: tr('লাভ', 'Profit'), widthRatio: 0.12, align: 'right' },
            { label: tr('অবস্থা', 'Status'), widthRatio: 0.11, align: 'center' },
          ],
          rows: projectRows,
          emptyText: tr('নির্বাচিত শর্তে কোনো বিনিয়োগ প্রজেক্ট নেই', 'No projects match selected criteria'),
        },
        {
          title: tr('প্রজেক্ট থেকে প্রাপ্ত লাভের তালিকা', 'Profit Installments Received'),
          columns: [
            { label: tr('তারিখ', 'Date'), widthRatio: 0.15, align: 'left' },
            { label: tr('লাভের বিবরণ', 'Profit Entry'), widthRatio: 0.30, align: 'left' },
            { label: tr('প্রজেক্ট', 'Project'), widthRatio: 0.23, align: 'left' },
            { label: tr('দায়িত্বপ্রাপ্ত', 'Handled By'), widthRatio: 0.16, align: 'left' },
            { label: tr('টাকা', 'Amount'), widthRatio: 0.16, align: 'right' },
          ],
          rows: profitRows,
          emptyText: tr('কোনো লাভের এন্ট্রি পাওয়া যায়নি', 'No profit installments found'),
        },
      ],
    };
  }

  // 5) CUSTOM / ALL-CRITERIA REPORT
  const cPayments = filterPayments(payments, false);
  const cInvs = investments.filter((inv) => {
    if (filters.projectId !== 'all' && inv.recordId !== filters.projectId) return false;
    if (filters.projectType !== 'all' && (inv.projectType || 'other') !== filters.projectType) return false;
    if (filters.projectStatus !== 'all' && inv.status !== filters.projectStatus) return false;
    if (!matchesDateRange(inv.date, filters.fromDate, filters.toDate)) return false;
    return true;
  });
  const cTx = activeTx.filter((t) => {
    if (filters.projectId !== 'all' && t.investmentId !== filters.projectId) return false;
    if (!matchesDateRange(t.receiveDate, filters.fromDate, filters.toDate)) return false;
    return true;
  });
  const cMembers = members.filter((m) => filters.memberId === 'all' || m.recordId === filters.memberId);

  const cPaySum = cPayments.filter((p) => p.status === 'active').reduce((s, p) => s + p.amount, 0);
  const cInvSum = cInvs.reduce((s, i) => s + i.amount, 0);
  const cProfitSum = cTx.filter((t) => t.type === 'profit').reduce((s, t) => s + t.amount, 0);
  const cExpenseSum = cTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  const sections: ReportSection[] = [];
  if (filters.includeMembersSummary) {
    sections.push({
      title: tr('সদস্য সারসংক্ষেপ', 'Members Summary'),
      columns: [
        { label: tr('সদস্যের নাম', 'Member'), widthRatio: 0.34, align: 'left' },
        { label: tr('মোট মাস', 'Months Paid'), widthRatio: 0.14, align: 'center' },
        { label: tr('ভর্তি ফি', 'Entry Fee'), widthRatio: 0.16, align: 'right' },
        { label: tr('ফিল্টারকৃত জমা', 'Filtered Paid'), widthRatio: 0.20, align: 'right' },
        { label: fmtMonthShort(DEFAULT_CURRENT_MONTH, lang), widthRatio: 0.16, align: 'center' },
      ],
      rows: cMembers.map((m) => {
        const paidSet = getMemberPaidMonths(m.recordId, activePayments);
        const filteredAmt = cPayments
          .filter((p) => p.memberId === m.recordId && p.status === 'active')
          .reduce((s, p) => s + p.amount, 0);
        const curPaid = paidSet.has(DEFAULT_CURRENT_MONTH);
        return [
          { text: m.name, tone: 'bold' },
          { text: fmtDigits(paidSet.size, lang) },
          { text: fmtMoney(m.entryFeePaid ? m.entryFeeAmount : 0, lang) },
          { text: fmtMoney(filteredAmt, lang), tone: 'emerald' },
          { text: curPaid ? tr('পরিশোধিত', 'Paid') : tr('বাকি', 'Due'), tone: curPaid ? 'emerald' : 'amber' },
        ];
      }),
      emptyText: tr('কোনো সদস্য নেই', 'No matching members'),
    });
  }

  if (filters.includeDeposits) {
    sections.push({
      title: tr(`পেমেন্ট / জমা তালিকা (${fmtDigits(cPayments.length, lang)}টি)`, `Deposits / Payments (${cPayments.length})`),
      columns: [
        { label: tr('তারিখ', 'Date'), widthRatio: 0.15, align: 'left' },
        { label: tr('সদস্য', 'Member'), widthRatio: 0.24, align: 'left' },
        { label: tr('মাস', 'Months'), widthRatio: 0.22, align: 'left' },
        { label: tr('মাধ্যম', 'Method'), widthRatio: 0.11, align: 'center' },
        { label: tr('টাকা', 'Amount'), widthRatio: 0.15, align: 'right' },
        { label: tr('অবস্থা', 'Status'), widthRatio: 0.13, align: 'center' },
      ],
      rows: cPayments.slice(0, 35).map((p) => {
        const st = paymentStatusLabel(p.status, lang);
        return [
          { text: fmtDate(getEffectivePaymentDate(p), lang) },
          { text: p.memberName, tone: 'bold' },
          { text: p.months.map((m) => fmtMonthShort(m, lang)).join(', ') },
          { text: p.method },
          { text: fmtMoney(p.amount, lang), tone: p.status === 'active' ? 'emerald' : 'default' },
          { text: st.text, tone: st.tone },
        ];
      }),
      emptyText: tr('নির্বাচিত শর্তে কোনো পেমেন্ট নেই', 'No deposits match selected criteria'),
    });
  }

  if (filters.includeInvestments) {
    sections.push({
      title: tr(`বিনিয়োগ তালিকা (${fmtDigits(cInvs.length, lang)}টি)`, `Investments (${cInvs.length})`),
      columns: [
        { label: tr('প্রজেক্ট', 'Project'), widthRatio: 0.30, align: 'left' },
        { label: tr('ক্যাটাগরি', 'Category'), widthRatio: 0.18, align: 'left' },
        { label: tr('তারিখ', 'Date'), widthRatio: 0.14, align: 'center' },
        { label: tr('মূলধন', 'Amount'), widthRatio: 0.14, align: 'right' },
        { label: tr('ফেরত', 'Returned'), widthRatio: 0.13, align: 'right' },
        { label: tr('অবস্থা', 'Status'), widthRatio: 0.11, align: 'center' },
      ],
      rows: cInvs.map((inv) => [
        { text: inv.title, tone: 'bold' },
        { text: PROJECT_TYPE_LABELS[inv.projectType || 'other'][lang], tone: 'muted' },
        { text: fmtDate(inv.date, lang) },
        { text: fmtMoney(inv.amount, lang) },
        { text: fmtMoney(inv.status === 'Paid' ? inv.returnedAmount || inv.amount : inv.returnedAmount, lang), tone: 'emerald' },
        { text: inv.status === 'Paid' ? tr('ক্লোজড', 'Paid') : tr('চলমান', 'DUE'), tone: inv.status === 'Paid' ? 'emerald' : 'amber' },
      ]),
      emptyText: tr('নির্বাচিত শর্তে কোনো বিনিয়োগ নেই', 'No investments match selected criteria'),
    });
  }

  if (filters.includeTransactions) {
    sections.push({
      title: tr(`লাভ ও ব্যয় (${fmtDigits(cTx.length, lang)}টি)`, `Profit & Expense (${cTx.length})`),
      columns: [
        { label: tr('তারিখ', 'Date'), widthRatio: 0.16, align: 'left' },
        { label: tr('ধরন', 'Type'), widthRatio: 0.14, align: 'center' },
        { label: tr('বিবরণ', 'Description'), widthRatio: 0.36, align: 'left' },
        { label: tr('দায়িত্বপ্রাপ্ত', 'Handled By'), widthRatio: 0.18, align: 'left' },
        { label: tr('টাকা', 'Amount'), widthRatio: 0.16, align: 'right' },
      ],
      rows: cTx.slice(0, 30).map((t) => [
        { text: fmtDate(t.receiveDate, lang) },
        { text: t.type === 'profit' ? tr('লাভ', 'Profit') : tr('ব্যয়', 'Expense'), tone: t.type === 'profit' ? 'emerald' : 'rose' },
        { text: t.title, tone: 'bold' },
        { text: t.handledBy || '—', tone: 'muted' },
        { text: fmtMoney(t.amount, lang), tone: t.type === 'profit' ? 'emerald' : 'rose' },
      ]),
      emptyText: tr('নির্বাচিত শর্তে কোনো লাভ বা ব্যয় নেই', 'No profit or expense entries'),
    });
  }

  const chosenMember = members.find((m) => m.recordId === filters.memberId);
  const criteriaTags = [
    chosenMember ? `${tr('সদস্য:', 'Member:')} ${chosenMember.name}` : tr('সকল সদস্য', 'All Members'),
    filters.fromDate || filters.toDate
      ? `${fmtDate(filters.fromDate || '2024-10-01', lang)} → ${fmtDate(filters.toDate || new Date().toISOString().slice(0, 10), lang)}`
      : tr('সকল তারিখ', 'All Dates'),
    filters.paymentStatus !== 'all' ? paymentStatusLabel(filters.paymentStatus, lang).text : tr('সকল অবস্থা', 'All Status'),
    filters.paymentMethod !== 'all' ? filters.paymentMethod : tr('সকল মাধ্যম', 'All Methods'),
  ];

  return {
    title: filters.customTitle.trim() || tr('কাস্টম ক্রাইটেরিয়া প্রতিবেদন', 'Custom Criteria Report'),
    subtitle: tr('নির্বাচিত সকল শর্ত অনুযায়ী তৈরি করা সমন্বিত রিপোর্ট', 'Combined report generated from your selected criteria'),
    criteriaLine: criteriaTags.join('  •  '),
    generatedAtLabel,
    preparedByLabel: basePreparedBy,
    noteText,
    lang,
    filenameBase: sanitizeFilename(`IDS_Custom_Report_${new Date().toISOString().slice(0, 10)}`),
    kpis: [
      { label: tr('অনুমোদিত জমা', 'Approved Deposits'), value: fmtMoney(cPaySum, lang), accent: 'emerald' },
      { label: tr('পেমেন্ট সংখ্যা', 'Payment Entries'), value: fmtDigits(cPayments.length, lang), accent: 'sky' },
      { label: tr('বিনিয়োগ মূলধন', 'Investments'), value: fmtMoney(cInvSum, lang), accent: 'indigo' },
      { label: tr('মোট লাভ', 'Profit'), value: fmtMoney(cProfitSum, lang), accent: 'emerald' },
      { label: tr('মোট ব্যয়', 'Expense'), value: fmtMoney(cExpenseSum, lang), accent: 'rose' },
      { label: tr('নিট ফলাফল', 'Net Balance'), value: fmtMoney(cPaySum + cProfitSum - cExpenseSum, lang), accent: 'slate' },
    ],
    sections,
  };
}

// --- HIGH-DPI CANVAS 2D RENDERER ---

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (!text) return '—';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

const ACCENT_HEX: Record<ReportKpi['accent'], { bar: string; text: string; bg: string }> = {
  emerald: { bar: '#059669', text: '#064e3b', bg: '#ecfdf5' },
  sky: { bar: '#0284c7', text: '#0c4a6e', bg: '#f0f9ff' },
  amber: { bar: '#d97706', text: '#78350f', bg: '#fffbeb' },
  rose: { bar: '#e11d48', text: '#881337', bg: '#fff1f2' },
  indigo: { bar: '#4f46e5', text: '#312e81', bg: '#eef2ff' },
  slate: { bar: '#334155', text: '#0f172a', bg: '#f8fafc' },
};

const CELL_TONE_HEX: Record<NonNullable<ReportCell['tone']>, string> = {
  default: '#1e293b',
  bold: '#0f172a',
  emerald: '#047857',
  amber: '#b45309',
  rose: '#be123c',
  sky: '#0369a1',
  muted: '#64748b',
};

export function renderReportToCanvas(
  canvas: HTMLCanvasElement,
  report: ReportDocument,
  logoImg?: HTMLImageElement | null
): void {
  const WIDTH = 1080;
  const PADDING = 40;
  const CONTENT_W = WIDTH - PADDING * 2;
  const SCALE = 2; // 2160px sharp Retina PNG / JPG
  const FONT = '"Noto Sans Bengali", "Hind Siliguri", system-ui, -apple-system, sans-serif';

  // Calculate exact height dynamically
  const HEADER_H = 166;
  const CRITERIA_H = 44;
  const KPI_COLS = 3;
  const KPI_CARD_H = 92;
  const KPI_GAP = 14;
  const kpiRows = Math.max(1, Math.ceil(report.kpis.length / KPI_COLS));
  const KPI_BLOCK_H = kpiRows * KPI_CARD_H + (kpiRows - 1) * KPI_GAP;
  const NOTE_BLOCK_H = report.noteText ? 68 : 0;

  let sectionsTotalH = 0;
  const SECTION_HEADER_H = 38;
  const TABLE_HEAD_H = 38;
  const ROW_H = 36;
  const SECTION_GAP = 26;

  for (const s of report.sections) {
    const bodyRows = Math.max(1, s.rows.length);
    sectionsTotalH += SECTION_HEADER_H + TABLE_HEAD_H + bodyRows * ROW_H + 14 + SECTION_GAP;
  }

  const FOOTER_H = 112;
  const totalHeight =
    HEADER_H + 22 + CRITERIA_H + 18 + KPI_BLOCK_H + 26 + (NOTE_BLOCK_H ? NOTE_BLOCK_H + 18 : 0) + sectionsTotalH + FOOTER_H;

  canvas.width = WIDTH * SCALE;
  canvas.height = totalHeight * SCALE;
  canvas.style.width = `${WIDTH}px`;
  canvas.style.height = `${totalHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

  // Page Background (solid white for crisp JPG export with no black alpha)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, WIDTH, totalHeight);

  // Header Masthead Gradient
  const grad = ctx.createLinearGradient(0, 0, WIDTH, HEADER_H);
  grad.addColorStop(0, '#022c22');
  grad.addColorStop(0.55, '#064e3b');
  grad.addColorStop(1, '#047857');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEADER_H);

  // Subtle decorative geometric accent on top-right
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  ctx.arc(WIDTH - 70, 20, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(WIDTH - 190, HEADER_H + 10, 95, 0, Math.PI * 2);
  ctx.fill();

  // Logo badge
  let textStartX = PADDING;
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    drawRoundRect(ctx, PADDING, 36, 68, 68, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.save();
    drawRoundRect(ctx, PADDING + 4, 40, 60, 60, 11);
    ctx.clip();
    ctx.drawImage(logoImg, PADDING + 4, 40, 60, 60);
    ctx.restore();
    textStartX = PADDING + 86;
  }

  // Society Brand Name
  ctx.fillStyle = '#a7f3d0';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('ISLAMPARA DEVELOPMENT SOCIETY (IDS)  •  ইসলামপাড়া ডেভেলপমেন্ট সোসাইটি', textStartX, 34);

  // Report Main Title
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText(fitText(ctx, report.title, CONTENT_W - (textStartX - PADDING) - 180), textStartX, 58);

  // Subtitle
  ctx.fillStyle = 'rgba(236, 253, 245, 0.9)';
  ctx.font = `500 14px ${FONT}`;
  ctx.fillText(fitText(ctx, report.subtitle, CONTENT_W - (textStartX - PADDING) - 180), textStartX, 98);

  // Top-right timestamp badge
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  drawRoundRect(ctx, WIDTH - PADDING - 196, 36, 196, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#a7f3d0';
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText(report.lang === 'en' ? 'GENERATED ON' : 'তৈরির তারিখ ও সময়', WIDTH - PADDING - 14, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(fitText(ctx, report.generatedAtLabel, 170), WIDTH - PADDING - 14, 66);

  // Thin emerald gold rule at bottom of header
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, HEADER_H - 4, WIDTH, 4);

  let y = HEADER_H + 22;

  // Criteria Bar
  drawRoundRect(ctx, PADDING, y, CONTENT_W, CRITERIA_H, 10);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#065f46';
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(fitText(ctx, report.criteriaLine, CONTENT_W - 28), PADDING + 16, y + CRITERIA_H / 2);

  y += CRITERIA_H + 18;

  // KPI Grid (3 columns)
  const kpiCardW = (CONTENT_W - KPI_GAP * (KPI_COLS - 1)) / KPI_COLS;
  report.kpis.forEach((kpi, idx) => {
    const col = idx % KPI_COLS;
    const row = Math.floor(idx / KPI_COLS);
    const kx = PADDING + col * (kpiCardW + KPI_GAP);
    const ky = y + row * (KPI_CARD_H + KPI_GAP);
    const pal = ACCENT_HEX[kpi.accent];

    drawRoundRect(ctx, kx, ky, kpiCardW, KPI_CARD_H, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Accent strip on top
    ctx.fillStyle = pal.bar;
    drawRoundRect(ctx, kx + 1, ky + 1, kpiCardW - 2, 5, 4);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#64748b';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(fitText(ctx, kpi.label, kpiCardW - 32), kx + 16, ky + 18);

    ctx.fillStyle = pal.text;
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText(fitText(ctx, kpi.value, kpiCardW - 32), kx + 16, ky + 40);

    if (kpi.sub) {
      ctx.fillStyle = '#64748b';
      ctx.font = `500 11px ${FONT}`;
      ctx.fillText(fitText(ctx, kpi.sub, kpiCardW - 32), kx + 16, ky + 70);
    }
  });

  y += KPI_BLOCK_H + 26;

  // Optional custom note box
  if (report.noteText) {
    drawRoundRect(ctx, PADDING, y, CONTENT_W, NOTE_BLOCK_H, 12);
    ctx.fillStyle = '#fffbeb';
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#92400e';
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(report.lang === 'en' ? 'Note / Remarks:' : 'মন্তব্য / নোট:', PADDING + 16, y + 12);
    ctx.fillStyle = '#78350f';
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText(fitText(ctx, report.noteText, CONTENT_W - 32), PADDING + 16, y + 34);
    y += NOTE_BLOCK_H + 18;
  }

  // Data Table Sections
  for (const section of report.sections) {
    const bodyRows = Math.max(1, section.rows.length);
    const cardH = SECTION_HEADER_H + TABLE_HEAD_H + bodyRows * ROW_H + 14;

    drawRoundRect(ctx, PADDING, y, CONTENT_W, cardH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Section Title
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(fitText(ctx, section.title, CONTENT_W - 32), PADDING + 16, y + SECTION_HEADER_H / 2 + 1);

    // Table Header Band
    const thY = y + SECTION_HEADER_H;
    ctx.fillStyle = '#064e3b';
    ctx.fillRect(PADDING + 1, thY, CONTENT_W - 2, TABLE_HEAD_H);

    let colX = PADDING + 10;
    const usableW = CONTENT_W - 20;
    section.columns.forEach((col) => {
      const colW = usableW * col.widthRatio;
      ctx.fillStyle = '#ecfdf5';
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = col.align || 'left';
      ctx.textBaseline = 'middle';
      const anchorX =
        col.align === 'right' ? colX + colW - 8 : col.align === 'center' ? colX + colW / 2 : colX + 8;
      ctx.fillText(fitText(ctx, col.label, colW - 14), anchorX, thY + TABLE_HEAD_H / 2);
      colX += colW;
    });

    // Table Body
    const tbY = thY + TABLE_HEAD_H;
    if (section.rows.length === 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#64748b';
      ctx.font = `500 13px ${FONT}`;
      ctx.fillText(section.emptyText, PADDING + CONTENT_W / 2, tbY + ROW_H / 2);
    } else {
      section.rows.forEach((row, rIdx) => {
        const ry = tbY + rIdx * ROW_H;
        if (rIdx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(PADDING + 1, ry, CONTENT_W - 2, ROW_H);
        }
        // Bottom row hairline
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(PADDING + 1, ry + ROW_H);
        ctx.lineTo(PADDING + CONTENT_W - 1, ry + ROW_H);
        ctx.stroke();

        let cx = PADDING + 10;
        section.columns.forEach((col, cIdx) => {
          const colW = usableW * col.widthRatio;
          const cell = row[cIdx] || { text: '—' };
          const tone = cell.tone || 'default';
          ctx.fillStyle = CELL_TONE_HEX[tone];
          ctx.font = `${tone === 'bold' || tone === 'emerald' ? 700 : 500} 12px ${FONT}`;
          ctx.textAlign = col.align || 'left';
          ctx.textBaseline = 'middle';
          const anchorX =
            col.align === 'right' ? cx + colW - 8 : col.align === 'center' ? cx + colW / 2 : cx + 8;
          ctx.fillText(fitText(ctx, cell.text, colW - 14), anchorX, ry + ROW_H / 2);
          cx += colW;
        });
      });
    }

    y += cardH + SECTION_GAP;
  }

  // Footer with Signature Lines & Branding
  const fy = totalHeight - FOOTER_H;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING, fy + 10);
  ctx.lineTo(WIDTH - PADDING, fy + 10);
  ctx.stroke();

  // Signature lines
  const sigY = fy + 58;
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(WIDTH - PADDING - 380, sigY);
  ctx.lineTo(WIDTH - PADDING - 210, sigY);
  ctx.moveTo(WIDTH - PADDING - 170, sigY);
  ctx.lineTo(WIDTH - PADDING, sigY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  ctx.font = `600 11px ${FONT}`;
  ctx.fillText(report.lang === 'en' ? 'Accounts Officer' : 'অ্যাকাউন্টস দায়িত্বপ্রাপ্ত', WIDTH - PADDING - 295, sigY + 6);
  ctx.fillText(report.lang === 'en' ? 'Super Admin' : 'Super Admin', WIDTH - PADDING - 85, sigY + 6);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 12px ${FONT}`;
  ctx.fillText(report.preparedByLabel, PADDING, fy + 28);
  ctx.fillStyle = '#64748b';
  ctx.font = `500 11px ${FONT}`;
  ctx.fillText(
    report.lang === 'en'
      ? 'Official report generated from IDS Digital Ledger App'
      : 'IDS ডিজিটাল হিসাব অ্যাপ থেকে স্বয়ংক্রিয়ভাবে প্রস্তুতকৃত প্রতিবেদন',
    PADDING,
    fy + 50
  );
  ctx.fillText(`© ${new Date().getFullYear()} Islampara Development Society (IDS)`, PADDING, fy + 70);
}

export function exportReportCanvas(
  canvas: HTMLCanvasElement,
  filenameBase: string,
  format: ReportFormat
): void {
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const dataUrl = format === 'jpg' ? canvas.toDataURL(mime, 0.94) : canvas.toDataURL(mime);

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${filenameBase}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
