import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUpDown,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  BANGLADESH_BANKS,
  MONTHLY_FEE_TAKA,
  formatDateBn,
  formatMonthShortBn,
  formatTaka,
  getSelectableMonths,
  toBanglaDigits,
} from '../data/banks';
import {
  findDuplicateMonths,
  getMemberPaidMonths,
  getMemberPendingMonths,
} from '../lib/security';
import type {
  Member,
  Payment,
  PaymentMethod,
  TransferType,
  UserRole,
} from '../types/ids';
import { ConfirmModal } from './ConfirmModal';
import {
  PaymentAccountsOverview,
  PaymentMethodIcon,
  SelectedMethodAccountCard,
} from './PaymentAccountsGuide';

interface PaymentEntryViewProps {
  userRole: UserRole;
  linkedMemberId?: string;
  members: Member[];
  payments: Payment[];
  preselectedMemberId?: string;
  preselectedMonth?: string;
  onSavePayment: (input: {
    memberId: string;
    memberName: string;
    months: string[];
    amount: number;
    method: PaymentMethod;
    senderNumber: string;
    transactionId: string;
    paymentDate: string;
    reflectDate: string;
    bankName: string;
    accountHolderName: string;
    transferType: TransferType;
    fromAccountNumber: string;
    notes: string;
  }) => Promise<void>;
  onRequestCancelPayment: (payment: Payment) => void;
}

const QUICK_MONTH_COUNTS = [1, 2, 3, 6, 12];

export const PaymentEntryView: React.FC<PaymentEntryViewProps> = ({
  userRole,
  linkedMemberId,
  members,
  payments,
  preselectedMemberId,
  preselectedMonth,
  onSavePayment,
  onRequestCancelPayment,
}) => {
  const isOwner = userRole === 'owner';
  const isApprover = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
  const ledgerSectionRef = useRef<HTMLElement | null>(null);
  const allMonths = useMemo(() => getSelectableMonths('2024-10', 18), []);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [memberId, setMemberId] = useState<string>(
    isApprover ? preselectedMemberId || linkedMemberId || members[0]?.recordId || '' : linkedMemberId || ''
  );
  const [selectedMonths, setSelectedMonths] = useState<string[]>(
    preselectedMonth ? [preselectedMonth] : []
  );
  const [method, setMethod] = useState<PaymentMethod>('bKash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [reflectDate, setReflectDate] = useState(todayIso);
  const [bankName, setBankName] = useState('');
  const [bankSearch, setBankSearch] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [transferType, setTransferType] = useState<TransferType>('BEFTN');
  const [fromAccountNumber, setFromAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<
    'all' | 'active' | 'pending_approval' | 'rejected' | 'cancelled'
  >('all');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<
    'active' | 'all' | 'pending_approval' | 'rejected' | 'cancelled'
  >('active');
  const [ledgerYearFilter, setLedgerYearFilter] = useState<string>('all');
  const [ledgerSortOrder, setLedgerSortOrder] = useState<'asc' | 'desc'>('asc');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [confirmClearMonths, setConfirmClearMonths] = useState(false);

  useEffect(() => {
    if (!isApprover) {
      setMemberId(linkedMemberId || '');
      return;
    }
    if (preselectedMemberId) setMemberId(preselectedMemberId);
  }, [preselectedMemberId, isApprover, linkedMemberId]);

  useEffect(() => {
    if (!isApprover) {
      setMemberId(linkedMemberId || '');
      return;
    }
    if (!memberId) {
      if (linkedMemberId) setMemberId(linkedMemberId);
      else if (members.length > 0) setMemberId(members[0].recordId);
    }
  }, [members, memberId, linkedMemberId, isApprover]);

  const ownLinkedMember = useMemo(
    () => (linkedMemberId ? members.find((m) => m.recordId === linkedMemberId) || null : null),
    [members, linkedMemberId]
  );

  const paidMonthsSet = useMemo(
    () => (memberId ? getMemberPaidMonths(memberId, payments) : new Set<string>()),
    [memberId, payments]
  );

  const pendingMonthsSet = useMemo(
    () => (memberId ? getMemberPendingMonths(memberId, payments) : new Set<string>()),
    [memberId, payments]
  );

  useEffect(() => {
    if (
      preselectedMonth &&
      !paidMonthsSet.has(preselectedMonth) &&
      !pendingMonthsSet.has(preselectedMonth)
    ) {
      setSelectedMonths([preselectedMonth]);
    }
  }, [preselectedMonth, paidMonthsSet, pendingMonthsSet]);

  useEffect(() => {
    setSelectedMonths((prev) =>
      prev.filter((m) => !paidMonthsSet.has(m) && !pendingMonthsSet.has(m))
    );
  }, [paidMonthsSet, pendingMonthsSet]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return BANGLADESH_BANKS;
    return BANGLADESH_BANKS.filter((b) => b.toLowerCase().includes(q));
  }, [bankSearch]);

  const selectableUnpaidMonths = useMemo(
    () => allMonths.filter((m) => !paidMonthsSet.has(m) && !pendingMonthsSet.has(m)),
    [allMonths, paidMonthsSet, pendingMonthsSet]
  );

  const totalAmount = selectedMonths.length * MONTHLY_FEE_TAKA;

  const handleQuickCount = (count: number) => {
    setSelectedMonths(selectableUnpaidMonths.slice(0, count));
    setFormError(null);
  };

  const toggleMonth = (m: string) => {
    if (paidMonthsSet.has(m) || pendingMonthsSet.has(m)) return;
    setFormError(null);
    setSelectedMonths((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m].sort()
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!isApprover) {
      if (!linkedMemberId || memberId !== linkedMemberId) {
        setFormError('সদস্য অ্যাকাউন্ট থেকে শুধুমাত্র নিজের মাসিক জমা এন্ট্রি দেওয়া যাবে।');
        return;
      }
    }

    const member = members.find((m) => m.recordId === memberId);
    if (!member) {
      setFormError('একজন সদস্য নির্বাচন করুন।');
      return;
    }

    if (selectedMonths.length === 0) {
      setFormError('অন্তত ১টি বকেয়া মাস নির্বাচন করুন।');
      return;
    }

    const dupes = findDuplicateMonths(member.recordId, selectedMonths, payments);
    if (dupes.length > 0) {
      setFormError(
        `সতর্কতা: ${member.name}-এর ${dupes.map(formatMonthShortBn).join(', ')} মাস ইতিমধ্যেই জমা হয়েছে অথবা অ্যাকাউন্টস অনুমোদনের অপেক্ষায় আছে।`
      );
      return;
    }

    if (method === 'Bank') {
      if (!bankName.trim() || !accountHolderName.trim() || !transferType || !fromAccountNumber.trim()) {
        setFormError(
          'ব্যাংক পেমেন্টের জন্য ৪টি বাধ্যতামূলক ফিল্ড (Bank Name, Account Holder Name, Transfer Type ও From Account Number) পূরণ করুন।'
        );
        return;
      }
      if (transferType === 'BEFTN' && !reflectDate) {
        setFormError('BEFTN ট্রান্সফারের জন্য Reflect Date অবশ্যই নির্বাচন করুন।');
        return;
      }
    }

    const effectiveDate =
      method === 'Bank' && transferType === 'BEFTN' ? reflectDate : paymentDate;

    setSaving(true);
    try {
      await onSavePayment({
        memberId: member.recordId,
        memberName: member.name,
        months: [...selectedMonths].sort(),
        amount: totalAmount,
        method,
        senderNumber: senderNumber.trim(),
        transactionId: transactionId.trim(),
        paymentDate: effectiveDate,
        reflectDate: method === 'Bank' ? reflectDate : effectiveDate,
        bankName: method === 'Bank' ? bankName.trim() : '',
        accountHolderName: method === 'Bank' ? accountHolderName.trim() : '',
        transferType: method === 'Bank' ? transferType : '',
        fromAccountNumber: method === 'Bank' ? fromAccountNumber.trim() : '',
        notes: notes.trim(),
      });

      setFormSuccess(
        isApprover
          ? `${member.name}-এর ${toBanglaDigits(selectedMonths.length)} মাসের (${formatTaka(totalAmount)}) জমা অনুমোদিত হয়ে হিসাবভুক্ত হয়েছে।`
          : `${member.name}-এর ${toBanglaDigits(selectedMonths.length)} মাসের (${formatTaka(totalAmount)}) জমা অনুরোধ অ্যাকাউন্টসে পাঠানো হয়েছে। অ্যাকাউন্টস অনুমোদন না দেওয়া পর্যন্ত এটি Pending অবস্থায় থাকবে।`
      );
      setSelectedMonths([]);
      setSenderNumber('');
      setTransactionId('');
      setFromAccountNumber('');
      setAccountHolderName('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'জমা সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const filteredPayments = useMemo(() => {
    const sorted = [...payments].sort((a, b) =>
      (b.reflectDate || b.paymentDate).localeCompare(a.reflectDate || a.paymentDate)
    );
    if (historyFilter === 'all') return sorted;
    return sorted.filter((p) => p.status === historyFilter);
  }, [payments, historyFilter]);

  // Deterministic sort key (date-wise from 2024 start to latest)
  const getPaymentSortDate = (p: Payment): string => {
    const raw = (p.reflectDate || p.paymentDate || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const firstMonth = [...p.months].sort()[0];
    if (firstMonth && /^\d{4}-\d{2}$/.test(firstMonth)) return `${firstMonth}-01`;
    return '2024-01-01';
  };

  // All payments ordered strictly oldest -> newest with society-wide running cumulative total
  const chronologicalLedger = useMemo(() => {
    const asc = [...payments].sort((a, b) => {
      const da = getPaymentSortDate(a);
      const db = getPaymentSortDate(b);
      if (da !== db) return da.localeCompare(db);
      const ma = [...a.months].sort()[0] || '';
      const mb = [...b.months].sort()[0] || '';
      if (ma !== mb) return ma.localeCompare(mb);
      return a.recordId.localeCompare(b.recordId);
    });

    let runningActiveTotal = 0;
    return asc.map((p, idx) => {
      const sortDate = getPaymentSortDate(p);
      if (p.status === 'active') {
        runningActiveTotal += p.amount;
      }
      return {
        payment: p,
        serial: idx + 1,
        sortDate,
        year: sortDate.slice(0, 4),
        runningTotal: runningActiveTotal,
      };
    });
  }, [payments]);

  const availableYears = useMemo(() => {
    const years = new Set<string>(['2024', '2025', '2026']);
    for (const row of chronologicalLedger) {
      if (/^\d{4}$/.test(row.year)) years.add(row.year);
    }
    return Array.from(years).sort();
  }, [chronologicalLedger]);

  const ledgerRows = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    const filtered = chronologicalLedger.filter((row) => {
      const p = row.payment;
      if (ledgerStatusFilter !== 'all' && p.status !== ledgerStatusFilter) return false;
      if (ledgerYearFilter !== 'all' && row.year !== ledgerYearFilter) return false;
      if (q) {
        const hay = `${p.memberName} ${p.paymentId} ${p.transactionId} ${p.method} ${p.senderNumber} ${p.bankName} ${p.notes} ${row.sortDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return ledgerSortOrder === 'asc' ? filtered : [...filtered].reverse();
  }, [chronologicalLedger, ledgerStatusFilter, ledgerYearFilter, ledgerSearch, ledgerSortOrder]);

  const ledgerStats = useMemo(() => {
    const activeRows = ledgerRows.filter((r) => r.payment.status === 'active');
    const totalActiveAmount = activeRows.reduce((s, r) => s + r.payment.amount, 0);
    const totalAllAmount = ledgerRows.reduce((s, r) => s + r.payment.amount, 0);
    const sortedDates = ledgerRows.map((r) => r.sortDate).sort();
    return {
      count: ledgerRows.length,
      activeCount: activeRows.length,
      totalActiveAmount,
      totalAllAmount,
      firstDate: sortedDates[0] || '',
      lastDate: sortedDates[sortedDates.length - 1] || '',
    };
  }, [ledgerRows]);

  return (
    <div className="space-y-6">
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Payment Entry Form */}
      <section className="lg:col-span-7 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {isApprover ? 'সরাসরি মাসিক জমা এন্ট্রি' : 'মাসিক জমা এন্ট্রি (অনুমোদনের জন্য)'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            {isApprover
              ? 'Super Admin, Admin বা অ্যাকাউন্টস এন্ট্রি দিলেই তা সরাসরি অনুমোদিত হয়ে মূল হিসাবে যোগ হবে এবং Google Sheet-এ সিঙ্ক হবে।'
              : 'আপনি জমা এন্ট্রি পাঠালে তা Pending অবস্থায় অ্যাকাউন্টসে যাবে। অ্যাকাউন্টস যাচাই করে অনুমোদন দিলে মূল হিসাবে যোগ হবে।'}
          </p>
        </div>

        {!isApprover && (
          <div className="rounded-xl bg-amber-50/90 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              সদস্য এন্ট্রি নিয়ম: টাকা পাঠানোর পর সঠিক Transaction ID, Sender নম্বর বা ব্যাংক তথ্য দিন। অ্যাকাউন্টস অনুমোদনের আগ পর্যন্ত স্ট্যাটাস <strong>Pending</strong> দেখাবে।
            </span>
          </div>
        )}

        <PaymentAccountsOverview
          selectedMethod={method}
          onSelectMethod={(m) => {
            setMethod(m);
            setFormError(null);
          }}
        />

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Member Picker (Approvers see dropdown; Members locked to own linked member) */}
          {isApprover ? (
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                সদস্য নির্বাচন করুন
              </label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="vs-glossy-select w-full min-h-[48px] px-4 rounded-xl text-sm font-medium text-slate-900"
              >
                {members.map((m) => (
                  <option key={m.recordId} value={m.recordId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          ) : ownLinkedMember ? (
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-4 py-3 space-y-0.5">
              <p className="text-[11px] font-semibold text-emerald-800">
                সদস্য অ্যাকাউন্ট (শুধু নিজস্ব মাসিক জমা)
              </p>
              <p className="text-sm font-bold text-emerald-950">{ownLinkedMember.name}</p>
            </div>
          ) : (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 leading-relaxed">
              আপনার অ্যাকাউন্টটি এখনো কোনো সদস্যের নামের সাথে যুক্ত করা হয়নি। নিজস্ব মাসিক জমা পাঠাতে Super Admin-এর সাথে যোগাযোগ করুন।
            </div>
          )}

          {/* Quick Multi-Month Buttons */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-semibold text-slate-800">
                মাস বাছাই (প্রতি মাস ৳২,০০০)
              </label>
              {selectedMonths.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearMonths(true)}
                  className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-xs font-semibold text-slate-700"
                >
                  মুছুন
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_MONTH_COUNTS.map((cnt) => {
                const isCountMatch = selectedMonths.length === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleQuickCount(cnt)}
                    className={`min-h-[42px] px-4 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                      isCountMatch
                        ? 'vs-glossy-option-active'
                        : 'vs-glossy-option text-slate-800'
                    }`}
                  >
                    {toBanglaDigits(cnt)} মাস
                  </button>
                );
              })}
            </div>

            {/* Tappable Month Grid (only unpaid & non-pending months shown) */}
            {selectableUnpaidMonths.length > 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-56 overflow-y-auto p-2 border border-slate-200/70 rounded-2xl bg-slate-100/60">
                {selectableUnpaidMonths.map((ym) => {
                  const isSelected = selectedMonths.includes(ym);
                  return (
                    <button
                      key={ym}
                      type="button"
                      onClick={() => toggleMonth(ym)}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1 ${
                        isSelected
                          ? 'vs-glossy-option-active font-semibold'
                          : 'vs-glossy-option text-slate-800'
                      }`}
                    >
                      <span className="truncate">{formatMonthShortBn(ym)}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 px-4 py-3.5 text-xs font-medium text-emerald-950">
                এই সদস্যের নির্ধারিত সব মাসের পেমেন্ট সম্পন্ন হয়েছে অথবা অ্যাকাউন্টস অনুমোদনের অপেক্ষায় আছে।
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl bg-emerald-50/90 border border-emerald-200 px-4 py-3">
              <span className="text-xs font-medium text-emerald-950">
                নির্বাচিত: {toBanglaDigits(selectedMonths.length)} মাস
              </span>
              <span className="text-base font-bold text-emerald-950 font-mono-num">
                মোট: {formatTaka(totalAmount)}
              </span>
            </div>
          </div>

          {/* Method Segmented Buttons */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800">পেমেন্ট মাধ্যম</label>
            <div className="vs-glossy-segment grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl">
              {(['bKash', 'Nagad', 'Bank', 'Cash'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                    method === m
                      ? 'vs-glossy-option-active'
                      : 'vs-glossy-option text-slate-700'
                  }`}
                >
                  <PaymentMethodIcon method={m} size="sm" />
                  <span>{m}</span>
                </button>
              ))}
            </div>
            <SelectedMethodAccountCard method={method} totalAmount={totalAmount} />
          </div>

          {/* Conditional Bank Fields (4 mandatory fields) */}
          {method === 'Bank' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
              <p className="text-xs font-semibold text-slate-800">
                ব্যাংক পেমেন্টের বাধ্যতামূলক তথ্য (৪টি ফিল্ড)
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  ১. Bank Name (বাংলাদেশ ব্যাংকের ৬৮টি ব্যাংক) *
                </label>
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="ব্যাংকের নাম খুঁজুন..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                />
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                  className="vs-glossy-select w-full min-h-[44px] px-3 rounded-xl text-sm text-slate-900"
                >
                  <option value="">-- ব্যাংক নির্বাচন করুন --</option>
                  {filteredBanks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ২. Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="অ্যাকাউন্টধারীর নাম"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ৩. Transfer Type *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['BEFTN', 'NPSB'] as TransferType[]).map((tt) => (
                      <button
                        key={tt}
                        type="button"
                        onClick={() => setTransferType(tt)}
                        className={`min-h-[44px] rounded-xl text-xs font-semibold ${
                          transferType === tt
                            ? 'vs-glossy-option-active'
                            : 'vs-glossy-option text-slate-700'
                        }`}
                      >
                        {tt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ৪. From Account Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={fromAccountNumber}
                    onChange={(e) => setFromAccountNumber(e.target.value)}
                    placeholder="যে অ্যাকাউন্ট থেকে এসেছে"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-mono-num text-slate-900"
                  />
                </div>
              </div>

              {transferType === 'BEFTN' && (
                <div>
                  <label className="block text-xs font-semibold text-emerald-900 mb-1">
                    BEFTN Reflect Date (এই তারিখই পেমেন্টের তারিখ হবে) *
                  </label>
                  <input
                    type="date"
                    required
                    value={reflectDate}
                    onChange={(e) => setReflectDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-mono-num text-slate-900"
                  />
                </div>
              )}
            </div>
          )}

          {/* Transaction & Date Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Transaction ID / রেফারেন্স
              </label>
              <input
                type="text"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder={
                  method === 'bKash'
                    ? 'যেমন: BK98X...'
                    : method === 'Nagad'
                      ? 'যেমন: 73ABCD12'
                      : method === 'Bank'
                        ? 'BEFTN / NPSB রেফারেন্স'
                        : 'রশিদ নম্বর (ঐচ্ছিক)'
                }
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono-num text-slate-900 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                প্রেরকের নম্বর (Sender Number)
              </label>
              <input
                type="tel"
                value={senderNumber}
                onChange={(e) => setSenderNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono-num text-slate-900 focus:bg-white"
              />
            </div>
          </div>

          {!(method === 'Bank' && transferType === 'BEFTN') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                পেমেন্টের তারিখ
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono-num text-slate-900 focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              মন্তব্য (ঐচ্ছিক)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="প্রয়োজনীয় নোট লিখুন"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white"
            />
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formSuccess}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={saving || selectedMonths.length === 0 || (!isApprover && !ownLinkedMember)}
            className="vs-glossy-option-active w-full min-h-[48px] rounded-xl text-sm font-bold disabled:opacity-50"
          >
            {saving
              ? 'সংরক্ষণ হচ্ছে...'
              : isApprover
                ? 'সরাসরি জমা সেভ করুন'
                : 'অ্যাকাউন্টস অনুমোদনের জন্য পাঠান'}
          </button>
        </form>
      </section>

      {/* Right: Recent Payments & Approval Status */}
      <section className="lg:col-span-5 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            {isApprover ? 'জমার ইতিহাস' : 'আপনার জমার ইতিহাস'}
          </h2>
          <span className="text-xs text-slate-500 font-mono-num">
            {toBanglaDigits(filteredPayments.length)} টি
          </span>
        </div>

        <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl overflow-x-auto">
          {(
            [
              { id: 'all', label: 'সব' },
              { id: 'pending_approval', label: 'Pending' },
              { id: 'active', label: 'অনুমোদিত' },
              { id: 'rejected', label: 'প্রত্যাখ্যাত' },
              { id: 'cancelled', label: 'বাতিল' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setHistoryFilter(f.id)}
              className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap ${
                historyFilter === f.id
                  ? 'vs-glossy-option-active'
                  : 'vs-glossy-option text-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
          {filteredPayments.slice(0, 12).map((p) => (
            <div key={p.recordId} className="py-3.5 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {p.memberName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {p.method}
                    {p.transferType ? ` (${p.transferType})` : ''} ·{' '}
                    {formatDateBn(p.reflectDate || p.paymentDate)} ·{' '}
                    {toBanglaDigits(p.months.length)} মাস
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-bold font-mono-num ${
                      p.status === 'cancelled' || p.status === 'rejected'
                        ? 'text-slate-400 line-through'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatTaka(p.amount)}
                  </p>
                  <p className="text-[11px] flex items-center justify-end gap-1 mt-0.5">
                    {p.status === 'pending_approval' ? (
                      <span className="text-amber-700 font-semibold flex items-center gap-0.5">
                        <Clock className="w-3 h-3" /> Pending (অ্যাকাউন্টস)
                      </span>
                    ) : p.status === 'rejected' ? (
                      <span className="text-rose-700 font-semibold flex items-center gap-0.5">
                        <XCircle className="w-3 h-3" /> প্রত্যাখ্যাত
                      </span>
                    ) : p.status === 'cancelled' ? (
                      <span className="text-rose-700 font-semibold">বাতিলকৃত</span>
                    ) : p.syncStatus === 'synced' ? (
                      <span className="text-emerald-700 flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> অনুমোদিত ও সিঙ্কড
                      </span>
                    ) : (
                      <span className="text-emerald-800 flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> অনুমোদিত
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="truncate">
                  {p.months.slice(0, 3).map(formatMonthShortBn).join(', ')}
                  {p.months.length > 3 ? ` (+${toBanglaDigits(p.months.length - 3)} মাস)` : ''}
                </span>
                {p.status === 'active' &&
                  (isOwner ? (
                    <button
                      type="button"
                      onClick={() => onRequestCancelPayment(p)}
                      className="vs-glossy-option px-2.5 rounded-lg text-rose-700 font-semibold flex items-center gap-1 shrink-0 min-h-[34px] whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ডিলিট</span>
                    </button>
                  ) : (
                    <span
                      className="text-[11px] text-emerald-800/80 font-medium inline-flex items-center gap-1 shrink-0"
                      title="অনুমোদিত পেমেন্ট সুরক্ষিত — ডিলিট করা যাবে না"
                    >
                      <Lock className="w-3 h-3" /> সুরক্ষিত
                    </span>
                  ))}
              </div>

              {p.status === 'rejected' && p.rejectionReason && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  কারণ: {p.rejectionReason}
                </p>
              )}
            </div>
          ))}

          {filteredPayments.length === 0 && (
            <p className="py-8 text-center text-xs text-slate-500">
              এই ফিল্টারে কোনো পেমেন্ট রেকর্ড নেই।
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            ledgerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
          className="vs-glossy-option w-full min-h-[42px] rounded-xl text-xs font-bold text-emerald-950 flex items-center justify-center gap-1.5"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          <span>২০২৪ থেকে সম্পূর্ণ তারিখভিত্তিক লেজার দেখুন</span>
        </button>
      </section>
    </div>

    {/* Full-Width Chronological Date-Wise Payment Ledger (2024 to Present) */}
    <section
      ref={ledgerSectionRef}
      className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-emerald-900 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              তারিখ অনুযায়ী সম্পূর্ণ পেমেন্ট লেজার (২০২৪ – বর্তমান)
            </h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
            <span>
              {isOwner
                ? 'অনুমোদিত পেমেন্ট স্থায়ীভাবে সংরক্ষিত থাকে। শুধু Super Admin যাচাইকরণ পেজের মাধ্যমে ডিলিট করতে পারবেন।'
                : 'অনুমোদিত পেমেন্ট স্থায়ীভাবে সংরক্ষিত ও সুরক্ষিত — অ্যাকাউন্টস বা সদস্য এটি ডিলিট করতে পারবে না।'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLedgerSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="vs-glossy-option min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-800" />
            <span>
              {ledgerSortOrder === 'asc'
                ? 'ক্রম: প্রথম থেকে শেষ (২০২৪ →)'
                : 'ক্রম: নতুন থেকে পুরোনো'}
            </span>
          </button>
        </div>
      </div>

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 border-y border-slate-200/80 py-3.5">
        <div>
          <p className="text-xs text-slate-500">মোট রেকর্ড</p>
          <p className="text-lg font-bold text-slate-950 font-mono-num mt-0.5">
            {toBanglaDigits(ledgerStats.count)} টি
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">অনুমোদিত জমার মোট</p>
          <p className="text-lg font-bold text-emerald-950 font-mono-num mt-0.5">
            {formatTaka(ledgerStats.totalActiveAmount)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">শুরুর তারিখ</p>
          <p className="text-sm font-bold text-slate-900 font-mono-num mt-1">
            {ledgerStats.firstDate ? formatDateBn(ledgerStats.firstDate) : '—'}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">সর্বশেষ তারিখ</p>
          <p className="text-sm font-bold text-slate-900 font-mono-num mt-1">
            {ledgerStats.lastDate ? formatDateBn(ledgerStats.lastDate) : '—'}
          </p>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={ledgerSearch}
            onChange={(e) => setLedgerSearch(e.target.value)}
            placeholder="সদস্যের নাম, Payment ID, TrxID, মাধ্যম বা তারিখ দিয়ে খুঁজুন..."
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 focus:bg-white"
          />
        </div>

        {/* Year Filter */}
        <div className="vs-glossy-segment inline-flex items-center gap-1 p-1 rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setLedgerYearFilter('all')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              ledgerYearFilter === 'all' ? 'vs-glossy-dark' : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            সব বছর
          </button>
          {availableYears.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setLedgerYearFilter(yr)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap font-mono-num ${
                ledgerYearFilter === yr ? 'vs-glossy-dark' : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {toBanglaDigits(yr)}
            </button>
          ))}
        </div>

        {/* Status Filter */}
        <select
          value={ledgerStatusFilter}
          onChange={(e) =>
            setLedgerStatusFilter(
              e.target.value as 'active' | 'all' | 'pending_approval' | 'rejected' | 'cancelled'
            )
          }
          className="vs-glossy-select min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-800"
        >
          <option value="active">অনুমোদিত (সক্রিয়)</option>
          <option value="all">সব স্ট্যাটাস</option>
          <option value="pending_approval">Pending (অপেক্ষমাণ)</option>
          <option value="rejected">প্রত্যাখ্যাত</option>
          {isOwner && <option value="cancelled">বাতিলকৃত (আর্কাইভ)</option>}
        </select>
      </div>

      {/* Desktop Date-Wise Table */}
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <th className="py-3 px-3 whitespace-nowrap">#</th>
              <th className="py-3 px-3 whitespace-nowrap">তারিখ</th>
              <th className="py-3 px-3">সদস্যের নাম</th>
              <th className="py-3 px-3">মাসসমূহ</th>
              <th className="py-3 px-3">মাধ্যম ও রেফারেন্স</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">পরিমাণ</th>
              <th className="py-3 px-3 text-right whitespace-nowrap">ক্রমবর্ধমান মোট</th>
              <th className="py-3 px-3 whitespace-nowrap">স্ট্যাটাস</th>
              <th className="py-3 px-3 text-center whitespace-nowrap">
                {isOwner ? 'অ্যাকশন' : 'সুরক্ষা'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ledgerRows.map((row) => {
              const p = row.payment;
              const isInactive = p.status === 'cancelled' || p.status === 'rejected';
              return (
                <tr
                  key={p.recordId}
                  className={isInactive ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-emerald-50/35'}
                >
                  <td className="py-3 px-3 font-mono-num text-slate-500 whitespace-nowrap">
                    {toBanglaDigits(row.serial)}
                  </td>
                  <td className="py-3 px-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                    {formatDateBn(row.sortDate)}
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-900">
                    <div>{p.memberName}</div>
                    <div className="text-[11px] font-mono-num font-normal text-slate-500">
                      {p.paymentId || p.recordId}
                    </div>
                  </td>
                  <td className="py-3 px-3 max-w-[200px]">
                    <span className="text-slate-700 leading-relaxed">
                      {p.months.length > 3
                        ? `${formatMonthShortBn([...p.months].sort()[0])} – ${formatMonthShortBn([...p.months].sort()[p.months.length - 1])} (${toBanglaDigits(p.months.length)} মাস)`
                        : p.months.map(formatMonthShortBn).join(', ')}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-slate-800">
                      {p.method}
                      {p.transferType ? ` (${p.transferType})` : ''}
                    </div>
                    {(p.transactionId || p.senderNumber) && (
                      <div className="text-[11px] font-mono-num text-slate-500 truncate max-w-[170px]">
                        {p.transactionId || p.senderNumber}
                      </div>
                    )}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono-num font-bold whitespace-nowrap ${
                      isInactive ? 'line-through text-slate-400' : 'text-slate-950'
                    }`}
                  >
                    {formatTaka(p.amount)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num font-semibold text-emerald-900 whitespace-nowrap">
                    {p.status === 'active' ? formatTaka(row.runningTotal) : '—'}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {p.status === 'active' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত
                      </span>
                    ) : p.status === 'pending_approval' ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <Clock className="w-3.5 h-3.5" /> Pending
                      </span>
                    ) : p.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        <XCircle className="w-3.5 h-3.5" /> প্রত্যাখ্যাত
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                        বাতিলকৃত
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center whitespace-nowrap">
                    {p.status === 'active' ? (
                      isOwner ? (
                        <button
                          type="button"
                          onClick={() => onRequestCancelPayment(p)}
                          className="vs-glossy-option min-h-[34px] px-2.5 rounded-lg text-rose-700 font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ডিলিট</span>
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-emerald-800/80 font-medium"
                          title="স্থায়ীভাবে সংরক্ষিত ও সুরক্ষিত"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>সুরক্ষিত</span>
                        </span>
                      )
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {ledgerRows.length === 0 && (
          <p className="py-10 text-center text-xs text-slate-500">
            নির্বাচিত ফিল্টার অনুযায়ী কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।
          </p>
        )}
      </div>

      {/* Mobile Date-Wise Cards */}
      <div className="md:hidden divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
        {ledgerRows.map((row) => {
          const p = row.payment;
          const isInactive = p.status === 'cancelled' || p.status === 'rejected';
          return (
            <div key={p.recordId} className="p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono-num text-slate-500">
                    #{toBanglaDigits(row.serial)} · {formatDateBn(row.sortDate)}
                  </p>
                  <p className="text-sm font-bold text-slate-900 truncate">{p.memberName}</p>
                </div>
                <div className="text-right shrink-0">
                  <p
                    className={`text-sm font-extrabold font-mono-num ${
                      isInactive ? 'line-through text-slate-400' : 'text-slate-950'
                    }`}
                  >
                    {formatTaka(p.amount)}
                  </p>
                  {p.status === 'active' && (
                    <p className="text-[11px] font-mono-num text-emerald-900">
                      মোট: {formatTaka(row.runningTotal)}
                    </p>
                  )}
                </div>
              </div>

              <p className="text-xs text-slate-600">
                {p.months.length > 3
                  ? `${formatMonthShortBn([...p.months].sort()[0])} – ${formatMonthShortBn([...p.months].sort()[p.months.length - 1])} (${toBanglaDigits(p.months.length)} মাস)`
                  : p.months.map(formatMonthShortBn).join(', ')}
                {' · '}
                {p.method}
                {p.transactionId ? ` (${p.transactionId})` : ''}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold">
                  {p.status === 'active' ? (
                    <span className="text-emerald-800 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত
                    </span>
                  ) : p.status === 'pending_approval' ? (
                    <span className="text-amber-700 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> Pending
                    </span>
                  ) : p.status === 'rejected' ? (
                    <span className="text-rose-700 inline-flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" /> প্রত্যাখ্যাত
                    </span>
                  ) : (
                    <span className="text-rose-700">বাতিলকৃত</span>
                  )}
                </span>

                {p.status === 'active' &&
                  (isOwner ? (
                    <button
                      type="button"
                      onClick={() => onRequestCancelPayment(p)}
                      className="vs-glossy-option min-h-[36px] px-3 rounded-lg text-xs font-semibold text-rose-700 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ডিলিট</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-emerald-800/80 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" /> সুরক্ষিত
                    </span>
                  ))}
              </div>
            </div>
          );
        })}
        {ledgerRows.length === 0 && (
          <p className="py-8 text-center text-xs text-slate-500">
            নির্বাচিত ফিল্টার অনুযায়ী কোনো পেমেন্ট রেকর্ড পাওয়া যায়নি।
          </p>
        )}
      </div>
    </section>

      <ConfirmModal
        open={confirmClearMonths}
        title="বাছাই করা মাস রিমোভ করবেন?"
        description="আপনি কি নির্বাচিত সব মাস তালিকা থেকে রিমোভ করতে চাচ্ছেন?"
        confirmLabel="হ্যাঁ, রিমোভ করুন"
        destructive
        onConfirm={() => {
          setSelectedMonths([]);
          setConfirmClearMonths(false);
        }}
        onCancel={() => setConfirmClearMonths(false)}
      />
    </div>
  );
};
