import type { Member, Payment, PaymentMethod } from '../types/ids';

export const PAYMENT_DEADLINE_DAY = 15;

export type LatePaymentKind = 'cross_month' | 'after_15th';

export interface LatePaymentEntry {
  key: string;
  paymentRecordId: string;
  paymentId: string;
  memberId: string;
  memberName: string;
  monthKey: string; // YYYY-MM owed
  dueDate: string; // YYYY-MM-15
  paidDate: string; // YYYY-MM-DD actual payment/reflect date
  paidMonthKey: string; // YYYY-MM actual payment month
  daysLate: number;
  kind: LatePaymentKind;
  method: PaymentMethod;
  transactionId: string;
  paymentAmount: number;
  perMonthAmount: number;
}

export interface MemberLateStat {
  memberId: string;
  memberName: string;
  totalDatedMonths: number;
  onTimeMonths: number;
  lateMonths: number;
  crossMonthLate: number;
  after15thLate: number;
  maxDaysLate: number;
  latestLateDate: string;
  latestLateMonth: string;
  lateEntries: LatePaymentEntry[];
}

export interface LatePaymentAnalysis {
  entries: LatePaymentEntry[];
  memberStats: MemberLateStat[];
  lateCountsByMember: Record<string, number>;
  totals: {
    totalLateMonths: number;
    membersWithLate: number;
    crossMonthCount: number;
    after15thCount: number;
    totalDatedMonths: number;
    onTimeMonths: number;
  };
  hasSkippedHistoricalBulk: boolean;
}

const ISO_DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Bulk opening-balance entries migrated from the initial ledger sheet (e.g. Oct 2024 – Nov 2026)
 * share a single consolidation date (2026-11-30). Excluding them prevents falsely flagging all
 * members as late for historical opening balances.
 */
export function isBulkHistoricalOpeningPayment(p: Payment): boolean {
  if (p.recordId.startsWith('pay_hist_')) return true;
  if ((p.paymentId || '').startsWith('IDS-HIST-')) return true;
  if ((p.transactionId || '').startsWith('HIST-')) return true;
  return false;
}

function parseIsoUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function diffDays(fromIso: string, toIso: string): number {
  return Math.max(0, Math.round((parseIsoUtcMs(toIso) - parseIsoUtcMs(fromIso)) / 86400000));
}

export function getEffectivePaymentDate(p: Payment): string {
  const reflect = (p.reflectDate || '').trim();
  if (ISO_DATE_RE.test(reflect)) return reflect;
  const pay = (p.paymentDate || '').trim();
  if (ISO_DATE_RE.test(pay)) return pay;
  return '';
}

export function analyzeLatePayments(
  members: Member[],
  payments: Payment[]
): LatePaymentAnalysis {
  const activePayments = payments.filter((p) => p.status === 'active');
  let hasSkippedHistoricalBulk = false;

  const memberNameMap = new Map<string, string>();
  const statsMap = new Map<string, MemberLateStat>();

  for (const m of members) {
    memberNameMap.set(m.recordId, m.name);
    statsMap.set(m.recordId, {
      memberId: m.recordId,
      memberName: m.name,
      totalDatedMonths: 0,
      onTimeMonths: 0,
      lateMonths: 0,
      crossMonthLate: 0,
      after15thLate: 0,
      maxDaysLate: 0,
      latestLateDate: '',
      latestLateMonth: '',
      lateEntries: [],
    });
  }

  const seenMemberMonth = new Set<string>();
  const entries: LatePaymentEntry[] = [];

  // Process chronologically so deterministic duplicates never skew counts
  const sortedPayments = [...activePayments].sort((a, b) =>
    getEffectivePaymentDate(a).localeCompare(getEffectivePaymentDate(b))
  );

  for (const p of sortedPayments) {
    if (isBulkHistoricalOpeningPayment(p)) {
      hasSkippedHistoricalBulk = true;
      continue;
    }

    const paidDate = getEffectivePaymentDate(p);
    if (!paidDate) continue;

    const validMonths = p.months.filter((m) => YM_RE.test(m));
    if (validMonths.length === 0) continue;

    const perMonthAmount = Math.round(p.amount / validMonths.length);
    const paidMonthKey = paidDate.slice(0, 7);
    const paidDay = Number(paidDate.slice(8, 10));

    let stat = statsMap.get(p.memberId);
    if (!stat) {
      stat = {
        memberId: p.memberId,
        memberName: p.memberName || memberNameMap.get(p.memberId) || 'সদস্য',
        totalDatedMonths: 0,
        onTimeMonths: 0,
        lateMonths: 0,
        crossMonthLate: 0,
        after15thLate: 0,
        maxDaysLate: 0,
        latestLateDate: '',
        latestLateMonth: '',
        lateEntries: [],
      };
      statsMap.set(p.memberId, stat);
    }

    for (const monthKey of validMonths) {
      const dedupeKey = `${p.memberId}__${monthKey}`;
      if (seenMemberMonth.has(dedupeKey)) continue;
      seenMemberMonth.add(dedupeKey);

      const dueDate = `${monthKey}-${String(PAYMENT_DEADLINE_DAY).padStart(2, '0')}`;
      stat.totalDatedMonths += 1;

      const isCrossMonth = paidMonthKey > monthKey;
      const isAfter15th = paidMonthKey === monthKey && paidDay > PAYMENT_DEADLINE_DAY;

      if (!isCrossMonth && !isAfter15th) {
        stat.onTimeMonths += 1;
        continue;
      }

      const kind: LatePaymentKind = isCrossMonth ? 'cross_month' : 'after_15th';
      const daysLate = diffDays(dueDate, paidDate);
      const entry: LatePaymentEntry = {
        key: `${p.recordId}__${monthKey}`,
        paymentRecordId: p.recordId,
        paymentId: p.paymentId || p.recordId,
        memberId: p.memberId,
        memberName: p.memberName || stat.memberName,
        monthKey,
        dueDate,
        paidDate,
        paidMonthKey,
        daysLate,
        kind,
        method: p.method,
        transactionId: p.transactionId || '',
        paymentAmount: p.amount,
        perMonthAmount,
      };

      entries.push(entry);
      stat.lateEntries.push(entry);
      stat.lateMonths += 1;
      if (isCrossMonth) stat.crossMonthLate += 1;
      else stat.after15thLate += 1;

      if (daysLate > stat.maxDaysLate) stat.maxDaysLate = daysLate;
      if (!stat.latestLateDate || paidDate > stat.latestLateDate) {
        stat.latestLateDate = paidDate;
        stat.latestLateMonth = monthKey;
      }
    }
  }

  entries.sort((a, b) => {
    if (a.paidDate !== b.paidDate) return b.paidDate.localeCompare(a.paidDate);
    if (a.monthKey !== b.monthKey) return b.monthKey.localeCompare(a.monthKey);
    return a.memberName.localeCompare(b.memberName);
  });

  const memberStats = Array.from(statsMap.values()).sort((a, b) => {
    if (b.lateMonths !== a.lateMonths) return b.lateMonths - a.lateMonths;
    if (b.crossMonthLate !== a.crossMonthLate) return b.crossMonthLate - a.crossMonthLate;
    if (b.maxDaysLate !== a.maxDaysLate) return b.maxDaysLate - a.maxDaysLate;
    return a.memberName.localeCompare(b.memberName);
  });

  const lateCountsByMember: Record<string, number> = {};
  let totalLateMonths = 0;
  let membersWithLate = 0;
  let crossMonthCount = 0;
  let after15thCount = 0;
  let totalDatedMonths = 0;
  let onTimeMonths = 0;

  for (const s of memberStats) {
    lateCountsByMember[s.memberId] = s.lateMonths;
    totalLateMonths += s.lateMonths;
    if (s.lateMonths > 0) membersWithLate += 1;
    crossMonthCount += s.crossMonthLate;
    after15thCount += s.after15thLate;
    totalDatedMonths += s.totalDatedMonths;
    onTimeMonths += s.onTimeMonths;
  }

  return {
    entries,
    memberStats,
    lateCountsByMember,
    totals: {
      totalLateMonths,
      membersWithLate,
      crossMonthCount,
      after15thCount,
      totalDatedMonths,
      onTimeMonths,
    },
    hasSkippedHistoricalBulk,
  };
}
