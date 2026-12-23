import { DEFAULT_CURRENT_MONTH, MONTHLY_FEE_TAKA, toBanglaDigits } from '../data/banks';
import type {
  IncomeExpense,
  Investment,
  Member,
  Payment,
  SocietyKPIs,
} from '../types/ids';

export async function hashPin(pin: string, saltUid: string): Promise<string> {
  const normalized = `${saltUid}:${pin.trim()}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '');
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(raw));
}

export function deriveDefaultUsername(email?: string | null, displayName?: string | null): string {
  const local = (email || '').split('@')[0] || '';
  const source = local || (displayName || '');
  const cleaned = source
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 28);
  if (cleaned.length >= 3) return cleaned;
  return `ids_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizePhoneDigits(raw: string): string {
  let digits = raw.replace(/\D+/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    digits = digits.slice(2); // 01XXXXXXXXX
  } else if (digits.startsWith('88') && digits.length === 13) {
    digits = digits.slice(2);
  }
  return digits;
}

export function isLikelyPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  if (!/^[+\d\s()-]+$/.test(trimmed)) return false;
  const digits = normalizePhoneDigits(trimmed);
  return digits.length >= 7 && digits.length <= 15;
}

export function maskEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const parts = trimmed.split('@');
  if (parts.length !== 2) return '';
  const [local, domain] = parts;
  if (!local || !domain) return '';
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  if (local.length <= 5) {
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-2)}@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '';
  if (digits.length <= 5) {
    return `${digits.slice(0, 2)}***`;
  }
  const start = digits.slice(0, 3);
  const end = digits.slice(-2);
  const maskedLen = Math.max(4, digits.length - 5);
  return `${start}${'*'.repeat(maskedLen)}${end}`;
}

export async function hashLookupKey(namespace: 'phone' | 'email', rawValue: string): Promise<string> {
  const value =
    namespace === 'phone' ? normalizePhoneDigits(rawValue) : rawValue.trim().toLowerCase();
  const payload = `ids_${namespace}_v1:${value}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface MathChallenge {
  question: string;
  answer: number;
}

export function createMathChallenge(): MathChallenge {
  const a = Math.floor(Math.random() * 9) + 2; // 2..10
  const b = Math.floor(Math.random() * 9) + 1; // 1..9
  return {
    question: `${toBanglaDigits(a)} + ${toBanglaDigits(b)} = কত?`,
    answer: a + b,
  };
}

export function getMemberPaidMonths(memberId: string, payments: Payment[]): Set<string> {
  const set = new Set<string>();
  for (const p of payments) {
    if (p.memberId === memberId && p.status === 'active') {
      for (const m of p.months) {
        set.add(m);
      }
    }
  }
  return set;
}

export function getMemberPendingMonths(memberId: string, payments: Payment[]): Set<string> {
  const set = new Set<string>();
  for (const p of payments) {
    if (p.memberId === memberId && p.status === 'pending_approval') {
      for (const m of p.months) {
        set.add(m);
      }
    }
  }
  return set;
}

export function getMemberTotalContribution(member: Member, payments: Payment[]): number {
  const entry = member.entryFeePaid ? member.entryFeeAmount : 0;
  const monthly = payments
    .filter((p) => p.memberId === member.recordId && p.status === 'active')
    .reduce((sum, p) => sum + p.amount, 0);
  return entry + monthly;
}

export function findDuplicateMonths(
  memberId: string,
  candidateMonths: string[],
  payments: Payment[]
): string[] {
  const paid = getMemberPaidMonths(memberId, payments);
  const pending = getMemberPendingMonths(memberId, payments);
  return candidateMonths.filter((m) => paid.has(m) || pending.has(m));
}

export function computeKPIs(
  members: Member[],
  payments: Payment[],
  investments: Investment[],
  transactions: IncomeExpense[],
  currentMonthKey = DEFAULT_CURRENT_MONTH
): SocietyKPIs {
  const memberCount = members.length;
  const totalEntryFees = members.reduce(
    (sum, m) => sum + (m.entryFeePaid ? m.entryFeeAmount : 0),
    0
  );

  const activePayments = payments.filter((p) => p.status === 'active');
  const totalMonthlyDeposits = activePayments.reduce((sum, p) => sum + p.amount, 0);
  const totalCollection = totalEntryFees + totalMonthlyDeposits;

  const totalInvested = investments.reduce((sum, inv) => sum + inv.amount, 0);
  const returnedInvestment = investments.reduce(
    (sum, inv) => sum + (inv.status === 'Paid' ? inv.returnedAmount || inv.amount : inv.returnedAmount),
    0
  );
  const activeInvestmentDue = Math.max(0, totalInvested - returnedInvestment);

  const activeTx = transactions.filter((t) => t.status === 'active');
  const totalProfit = activeTx
    .filter((t) => t.type === 'profit')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = activeTx
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const cashInHand =
    totalCollection + returnedInvestment + totalProfit - totalInvested - totalExpense;
  const totalFund = totalCollection + totalProfit - totalExpense;

  let currentMonthPaidCount = 0;
  for (const m of members) {
    const paidSet = getMemberPaidMonths(m.recordId, activePayments);
    if (paidSet.has(currentMonthKey)) {
      currentMonthPaidCount += 1;
    }
  }
  const currentMonthDueCount = Math.max(0, memberCount - currentMonthPaidCount);
  const currentMonthRemainingAmount = currentMonthDueCount * MONTHLY_FEE_TAKA;

  const pendingSyncCount =
    payments.filter(
      (p) => (p.status === 'active' || p.status === 'cancelled') && p.syncStatus !== 'synced'
    ).length +
    investments.filter((i) => i.syncStatus !== 'synced').length +
    transactions.filter((t) => t.syncStatus !== 'synced').length;

  const pendingApprovalCount = payments.filter((p) => p.status === 'pending_approval').length;

  return {
    memberCount,
    totalEntryFees,
    totalMonthlyDeposits,
    totalCollection,
    totalInvested,
    returnedInvestment,
    activeInvestmentDue,
    totalProfit,
    totalExpense,
    totalFund,
    cashInHand,
    currentMonthKey,
    currentMonthPaidCount,
    currentMonthDueCount,
    currentMonthRemainingAmount,
    pendingSyncCount,
    pendingApprovalCount,
  };
}
