import React from 'react';
import { AlertTriangle, ShieldAlert, Trash2, X } from 'lucide-react';
import { formatDateBn, formatMonthShortBn, formatTaka, toBanglaDigits } from '../data/banks';
import type { Payment } from '../types/ids';

interface DeletePaymentConfirmModalProps {
  payment: Payment | null;
  busy?: boolean;
  onConfirmDelete: () => void;
  onCancel: () => void;
}

export const DeletePaymentConfirmModal: React.FC<DeletePaymentConfirmModalProps> = ({
  payment,
  busy = false,
  onConfirmDelete,
  onCancel,
}) => {
  if (!payment) return null;

  const effectiveDate = payment.reflectDate || payment.paymentDate;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-sm overflow-y-auto flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-payment-page-title"
    >
      <div className="vs-glossy-card w-full max-w-lg rounded-3xl bg-white border border-rose-200 shadow-2xl overflow-hidden">
        {/* Top Warning Header */}
        <div className="bg-gradient-to-r from-rose-700 to-rose-800 px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6 text-white" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-rose-100">
                Super Admin যাচাইকরণ
              </p>
              <h2 id="delete-payment-page-title" className="text-lg sm:text-xl font-bold mt-0.5">
                আপনি কি নিশ্চিতভাবে ডিলিট করতে চান?
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="বন্ধ করুন"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          <div className="rounded-2xl bg-rose-50/90 border border-rose-200 p-4 flex items-start gap-3 text-xs sm:text-sm text-rose-950 leading-relaxed">
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <p>
              এই অনুমোদিত পেমেন্টটি <strong>ডিলিট (বাতিল)</strong> করলে এটি সক্রিয় হিসাব ও মোট তহবিল থেকে বাদ যাবে। নিরাপত্তার জন্য মূল রেকর্ডটি ডেটাবেজে <strong>আর্কাইভ / বাতিলকৃত</strong> অবস্থায় সংরক্ষিত থাকবে।
            </p>
          </div>

          {/* Payment Receipt Details */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-2.5">
              <span className="text-slate-500 text-xs">সদস্যের নাম</span>
              <span className="font-bold text-slate-950 text-right">{payment.memberName}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 text-xs">পেমেন্টের পরিমাণ</span>
              <span className="text-lg font-extrabold text-rose-800 font-mono-num">
                {formatTaka(payment.amount)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 text-xs">পেমেন্টের তারিখ</span>
              <span className="font-semibold text-slate-800 font-mono-num">
                {effectiveDate ? formatDateBn(effectiveDate) : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 text-xs">পেমেন্ট আইডি</span>
              <span className="font-mono-num text-xs font-semibold text-slate-700">
                {payment.paymentId || payment.recordId}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 text-xs">মাধ্যম</span>
              <span className="font-semibold text-slate-800">
                {payment.method}
                {payment.transferType ? ` (${payment.transferType})` : ''}
              </span>
            </div>
            {payment.transactionId && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500 text-xs">Transaction ID</span>
                <span className="font-mono-num text-xs text-slate-800 break-all text-right">
                  {payment.transactionId}
                </span>
              </div>
            )}
            <div className="flex items-start justify-between gap-3 pt-1">
              <span className="text-slate-500 text-xs shrink-0">
                মাস ({toBanglaDigits(payment.months.length)}টি)
              </span>
              <span className="text-xs font-medium text-slate-800 text-right leading-relaxed">
                {payment.months.slice(0, 6).map(formatMonthShortBn).join(', ')}
                {payment.months.length > 6
                  ? ` (+${toBanglaDigits(payment.months.length - 6)} মাস)`
                  : ''}
              </span>
            </div>
            {payment.approvedByName && (
              <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 pt-2.5">
                <span className="text-slate-500 text-xs">অনুমোদনকারী</span>
                <span className="text-xs font-semibold text-emerald-900">
                  {payment.approvedByName}
                </span>
              </div>
            )}
          </div>

          <p className="text-center text-sm font-bold text-slate-900">
            আপনি কি সত্যিই এই পেমেন্ট রেকর্ডটি ডিলিট করতে চান?
          </p>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="vs-glossy-option min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-bold text-slate-800 disabled:opacity-50"
            >
              না, ফিরে যান (No)
            </button>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={busy}
              className="vs-glossy-danger min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              <span>{busy ? 'ডিলিট হচ্ছে...' : 'হ্যাঁ, ডিলিট করুন (Yes)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
