import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Ban, CheckCircle2, Clock, XCircle } from 'lucide-react';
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
  const isApprover = userRole === 'owner' || userRole === 'admin' || userRole === 'accounts';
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
      b.paymentDate.localeCompare(a.paymentDate)
    );
    if (historyFilter === 'all') return sorted;
    return sorted.filter((p) => p.status === historyFilter);
  }, [payments, historyFilter]);

  return (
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
            <div className="vs-glossy-segment grid grid-cols-4 gap-2 p-1.5 rounded-2xl">
              {(['bKash', 'Nagad', 'Bank', 'Cash'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold whitespace-nowrap ${
                    method === m
                      ? 'vs-glossy-option-active'
                      : 'vs-glossy-option text-slate-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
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
                placeholder="যেমন: BK98X..."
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

        <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
          {filteredPayments.slice(0, 40).map((p) => (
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
                {isApprover && p.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => onRequestCancelPayment(p)}
                    className="vs-glossy-option px-2.5 rounded-lg text-rose-700 font-semibold flex items-center gap-1 shrink-0 min-h-[34px] whitespace-nowrap"
                  >
                    <Ban className="w-3 h-3" />
                    <span>বাতিল করুন</span>
                  </button>
                )}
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
