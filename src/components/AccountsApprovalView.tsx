import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Landmark,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import {
  formatDateBn,
  formatMonthShortBn,
  formatTaka,
  toBanglaDigits,
} from '../data/banks';
import type { Payment } from '../types/ids';

interface AccountsApprovalViewProps {
  payments: Payment[];
  onApprovePayment: (payment: Payment) => Promise<void>;
  onRejectPayment: (payment: Payment, reason: string) => Promise<void>;
}

export const AccountsApprovalView: React.FC<AccountsApprovalViewProps> = ({
  payments,
  onApprovePayment,
  onRejectPayment,
}) => {
  const [filter, setFilter] = useState<'pending_approval' | 'approved' | 'rejected'>('pending_approval');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const pendingPayments = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'pending_approval')
        .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate)),
    [payments]
  );

  const approvedPayments = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'active' && Boolean(p.approvedAt))
        .sort((a, b) => (b.approvedAt || '').localeCompare(a.approvedAt || '')),
    [payments]
  );

  const rejectedPayments = useMemo(
    () =>
      payments
        .filter((p) => p.status === 'rejected')
        .sort((a, b) => (b.approvedAt || '').localeCompare(a.approvedAt || '')),
    [payments]
  );

  const totalPendingAmount = useMemo(
    () => pendingPayments.reduce((sum, p) => sum + p.amount, 0),
    [pendingPayments]
  );

  const displayedList =
    filter === 'pending_approval'
      ? pendingPayments
      : filter === 'approved'
        ? approvedPayments
        : rejectedPayments;

  const handleApprove = async (payment: Payment) => {
    setActionError(null);
    setBusyId(payment.recordId);
    try {
      await onApprovePayment(payment);
      if (rejectingId === payment.recordId) {
        setRejectingId(null);
        setRejectReason('');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'অনুমোদন করতে সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (payment: Payment) => {
    setActionError(null);
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setActionError('প্রত্যাখ্যানের কারণ উল্লেখ করুন (যেমন: Transaction ID মেলেনি)।');
      return;
    }
    setBusyId(payment.recordId);
    try {
      await onRejectPayment(payment, trimmed);
      setRejectingId(null);
      setRejectReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'প্রত্যাখ্যান করতে সমস্যা হয়েছে।');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary Strip */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">অ্যাকাউন্টস যাচাই ও অনুমোদন</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            সদস্যদের পাঠানো জমার এন্ট্রি এখানে <strong>Pending</strong> থাকে। তথ্য ও Transaction ID যাচাই করে অনুমোদন দিলে মূল হিসাবে এবং Google Sheet-এ যুক্ত হবে। সাধারণত <strong>অ্যাকাউন্টস</strong> এই অনুমোদন দেবেন; Super Admin সরাসরি অনুমোদন/প্রত্যাখ্যান করলে তাঁর নাম ও রোলসহ নোটিফিকেশন ও অ্যাক্টিভিটি লগে সংরক্ষিত হবে।
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 shrink-0">
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-center">
            <p className="text-[11px] font-medium text-amber-800">অপেক্ষমাণ এন্ট্রি</p>
            <p className="text-lg font-bold text-amber-950 font-mono-num">
              {toBanglaDigits(pendingPayments.length)} টি
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-center">
            <p className="text-[11px] font-medium text-emerald-800">অপেক্ষমাণ টাকা</p>
            <p className="text-lg font-bold text-emerald-950 font-mono-num">
              {formatTaka(totalPendingAmount)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="vs-glossy-segment flex items-center gap-2 p-1.5 rounded-2xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setFilter('pending_approval')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap ${
            filter === 'pending_approval'
              ? 'vs-glossy-option-active'
              : 'vs-glossy-option text-slate-700'
          }`}
        >
          অপেক্ষমাণ ({toBanglaDigits(pendingPayments.length)})
        </button>
        <button
          type="button"
          onClick={() => setFilter('approved')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap ${
            filter === 'approved'
              ? 'vs-glossy-option-active'
              : 'vs-glossy-option text-slate-700'
          }`}
        >
          অনুমোদিত ({toBanglaDigits(approvedPayments.length)})
        </button>
        <button
          type="button"
          onClick={() => setFilter('rejected')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap ${
            filter === 'rejected'
              ? 'vs-glossy-option-active'
              : 'vs-glossy-option text-slate-700'
          }`}
        >
          প্রত্যাখ্যাত ({toBanglaDigits(rejectedPayments.length)})
        </button>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Queue List */}
      {displayedList.length === 0 ? (
        <div className="vs-glossy-card rounded-2xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            {filter === 'pending_approval'
              ? 'কোনো অপেক্ষমাণ (Pending) জমা নেই'
              : filter === 'approved'
                ? 'এখনো কোনো সদস্য-এন্ট্রি অনুমোদিত হয়নি'
                : 'কোনো প্রত্যাখ্যাত এন্ট্রি নেই'}
          </p>
          <p className="text-xs text-slate-500">
            সদস্যরা নতুন জমার অনুরোধ পাঠালে স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {displayedList.map((p) => {
            const isBusy = busyId === p.recordId;
            const isRejectOpen = rejectingId === p.recordId;

            return (
              <article
                key={p.recordId}
                className="vs-glossy-card rounded-2xl p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-bold text-slate-900 truncate">
                        {p.memberName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                        {p.paymentId} · {formatDateBn(p.reflectDate || p.paymentDate)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-lg font-extrabold text-slate-950 font-mono-num">
                        {formatTaka(p.amount)}
                      </p>
                      <p className="text-[11px] font-semibold mt-0.5 flex items-center justify-end gap-1">
                        {p.status === 'pending_approval' ? (
                          <span className="text-amber-700 inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" /> অপেক্ষমাণ
                          </span>
                        ) : p.status === 'active' ? (
                          <span className="text-emerald-800 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদিত
                          </span>
                        ) : (
                          <span className="text-rose-700 inline-flex items-center gap-1">
                            <XCircle className="w-3.5 h-3.5" /> প্রত্যাখ্যাত
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">জমাদানকারী (User)</span>
                      <span className="font-semibold text-slate-900 flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-800" />
                        {p.submittedByName || p.memberName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">পেমেন্ট মাধ্যম</span>
                      <span className="font-semibold text-slate-900">
                        {p.method}
                        {p.transferType ? ` (${p.transferType})` : ''}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">মাস ({toBanglaDigits(p.months.length)}টি)</span>
                      <span className="font-medium text-slate-800 text-right">
                        {p.months.map(formatMonthShortBn).join(', ')}
                      </span>
                    </div>
                    {p.transactionId && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Transaction ID</span>
                        <span className="font-mono-num font-bold text-slate-900">
                          {p.transactionId}
                        </span>
                      </div>
                    )}
                    {p.senderNumber && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">প্রেরকের নম্বর</span>
                        <span className="font-mono-num font-semibold text-slate-900">
                          {p.senderNumber}
                        </span>
                      </div>
                    )}

                    {/* Bank Verification Block */}
                    {p.method === 'Bank' && (
                      <div className="pt-2 mt-1 border-t border-slate-200/70 space-y-1">
                        <p className="font-semibold text-slate-800 flex items-center gap-1">
                          <Landmark className="w-3.5 h-3.5 text-emerald-800" />
                          <span>ব্যাংক ট্রান্সফার তথ্য</span>
                        </p>
                        <p className="text-slate-700">
                          ব্যাংক: <strong>{p.bankName}</strong>
                        </p>
                        <p className="text-slate-700">
                          অ্যাকাউন্টধারী: <strong>{p.accountHolderName}</strong>
                        </p>
                        <p className="text-slate-700 font-mono-num">
                          হিসাব নম্বর: <strong>{p.fromAccountNumber}</strong> · {p.transferType}
                        </p>
                      </div>
                    )}

                    {p.notes && (
                      <div className="pt-1.5 border-t border-slate-200/70 text-slate-600">
                        নোট: {p.notes}
                      </div>
                    )}
                  </div>

                  {/* Audit Trail for Approved / Rejected */}
                  {p.approvedAt && (
                    <p className="text-[11px] text-slate-500">
                      {p.status === 'rejected' ? 'প্রত্যাখ্যান করেছেন' : 'অনুমোদন করেছেন'}:{' '}
                      <strong className="text-slate-700">{p.approvedByName || 'Accounts'}</strong> ·{' '}
                      {new Date(p.approvedAt).toLocaleString('bn-BD')}
                    </p>
                  )}

                  {p.status === 'rejected' && p.rejectionReason && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                      কারণ: {p.rejectionReason}
                    </div>
                  )}
                </div>

                {/* Actions for Pending Entries */}
                {p.status === 'pending_approval' && (
                  <div className="space-y-3 pt-2 border-t border-slate-200/70">
                    {isRejectOpen ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          maxLength={300}
                          placeholder="প্রত্যাখ্যানের কারণ লিখুন (যেমন: ট্রানজেকশন আইডি মেলেনি)..."
                          className="w-full min-h-[42px] px-3 rounded-xl border border-rose-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConfirmReject(p)}
                            className="vs-glossy-danger flex-1 min-h-[42px] px-3 rounded-xl text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                          >
                            {isBusy ? 'প্রক্রিয়া হচ্ছে...' : 'প্রত্যাখ্যান নিশ্চিত করুন'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason('');
                            }}
                            className="vs-glossy-option min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-slate-700 whitespace-nowrap"
                          >
                            বাতিল
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprove(p)}
                          className="vs-glossy-option-active min-h-[44px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{isBusy ? 'অনুমোদন হচ্ছে...' : 'অনুমোদন দিন'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingId(p.recordId);
                            setRejectReason('');
                            setActionError(null);
                          }}
                          className="vs-glossy-option min-h-[44px] px-3 rounded-xl text-xs font-semibold text-rose-700 flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                        >
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>প্রত্যাখ্যান</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
