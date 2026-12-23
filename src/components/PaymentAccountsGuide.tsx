import React, { useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  Copy,
  MapPin,
  User,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  RECEIVING_ACCOUNT_MAP,
  SOCIETY_RECEIVING_ACCOUNTS,
  type ReceivingAccountInfo,
} from '../data/paymentAccounts';
import { formatTaka } from '../data/banks';
import type { PaymentMethod } from '../types/ids';

interface AccountTheme {
  iconWrap: string;
  accentText: string;
  activeRing: string;
  calloutWrap: string;
  badge: string;
  copyActive: string;
}

const ACCOUNT_THEMES: Record<Exclude<PaymentMethod, 'Cash'>, AccountTheme> = {
  bKash: {
    iconWrap: 'bg-pink-50 text-[#D12053] border-pink-200/80',
    accentText: 'text-[#C2185B]',
    activeRing: 'border-pink-400 bg-pink-50/60 ring-2 ring-pink-200/70',
    calloutWrap: 'border-pink-200 bg-gradient-to-br from-pink-50/90 via-white to-rose-50/60',
    badge: 'bg-[#D12053] text-white',
    copyActive: 'bg-pink-100 text-[#B01645] border-pink-300',
  },
  Nagad: {
    iconWrap: 'bg-orange-50 text-[#D95B16] border-orange-200/80',
    accentText: 'text-[#C2410C]',
    activeRing: 'border-orange-400 bg-orange-50/60 ring-2 ring-orange-200/70',
    calloutWrap: 'border-orange-200 bg-gradient-to-br from-orange-50/90 via-white to-amber-50/60',
    badge: 'bg-[#E36414] text-white',
    copyActive: 'bg-orange-100 text-[#B45309] border-orange-300',
  },
  Bank: {
    iconWrap: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    accentText: 'text-emerald-900',
    activeRing: 'border-emerald-500 bg-emerald-50/65 ring-2 ring-emerald-200/75',
    calloutWrap: 'border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/60',
    badge: 'bg-emerald-800 text-white',
    copyActive: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
};

export const PaymentMethodIcon: React.FC<{
  method: PaymentMethod;
  size?: 'sm' | 'md' | 'lg';
}> = ({ method, size = 'md' }) => {
  const boxClass =
    size === 'sm'
      ? 'w-5 h-5 rounded-md'
      : size === 'lg'
        ? 'w-11 h-11 rounded-xl'
        : 'w-9 h-9 rounded-lg';

  const svgClass =
    size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-7 h-7' : 'w-6 h-6';

  if (method === 'bKash') {
    return (
      <span
        className={`${boxClass} bg-[#E2136E] text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 36 36" fill="none" className={svgClass}>
          {/* Stylized origami bird mark */}
          <path d="M18.2 7.5L26.8 14.2L19.4 16.8L18.2 7.5Z" fill="#FFFFFF" />
          <path d="M18.2 7.5L13.1 17.6L19.4 16.8L18.2 7.5Z" fill="#FFD1E6" />
          <path d="M6.8 13.6L13.1 17.6L10.7 21.8L6.8 13.6Z" fill="#FFFFFF" />
          <path d="M13.1 17.6L19.4 16.8L16.3 25.4L13.1 17.6Z" fill="#FFFFFF" />
          <path d="M19.4 16.8L29.6 15.8L22.5 22.9L19.4 16.8Z" fill="#FFC2DE" />
          <path d="M16.3 25.4L22.5 22.9L17.9 29.2L16.3 25.4Z" fill="#FFB3D6" />
          <path d="M26.8 14.2L29.6 15.8L25.4 18.6L26.8 14.2Z" fill="#FFE6F1" />
        </svg>
      </span>
    );
  }

  if (method === 'Nagad') {
    return (
      <span
        className={`${boxClass} bg-gradient-to-br from-[#F7941D] via-[#F26522] to-[#E11D24] text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 36 36" fill="none" className={svgClass}>
          {/* Stylized circular flame / coin emblem */}
          <circle cx="18" cy="18.5" r="10.2" stroke="#FFFFFF" strokeWidth="2.4" fill="none" />
          <path
            d="M18 8.3C19.5 11.4 23.2 13.2 23.2 17.6C23.2 21 20.8 23.4 18 23.4C15.2 23.4 13.2 21.3 13.2 18.7C13.2 16.3 14.9 14.7 16.4 13.3C16.2 15.3 17.2 16.4 18.5 16.9C18.3 14.1 19.6 12.1 18 8.3Z"
            fill="#FFFFFF"
          />
          <circle cx="18" cy="19.1" r="2.1" fill="#F26522" />
        </svg>
      </span>
    );
  }

  if (method === 'Bank') {
    return (
      <span
        className={`${boxClass} bg-gradient-to-br from-[#007A43] to-[#00522D] text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
        aria-hidden="true"
      >
        <Building2
          className={size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-5.5 h-5.5' : 'w-4.5 h-4.5'}
        />
      </span>
    );
  }

  return (
    <span
      className={`${boxClass} bg-slate-700 text-white inline-flex items-center justify-center shrink-0 shadow-xs`}
      aria-hidden="true"
    >
      <Banknote
        className={size === 'sm' ? 'w-3 h-3' : size === 'lg' ? 'w-5.5 h-5.5' : 'w-4.5 h-4.5'}
      />
    </span>
  );
};

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below for iframe environments.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface PaymentAccountsOverviewProps {
  selectedMethod: PaymentMethod;
  onSelectMethod: (method: PaymentMethod) => void;
}

export const PaymentAccountsOverview: React.FC<PaymentAccountsOverviewProps> = ({
  selectedMethod,
  onSelectMethod,
}) => {
  const { tr } = useLanguage();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (e: React.MouseEvent, acc: ReceivingAccountInfo) => {
    e.stopPropagation();
    const ok = await copyTextSafely(acc.accountNumber);
    if (!ok) return;
    setCopiedKey(acc.method);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === acc.method ? null : prev));
    }, 1800);
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-900">
            {tr('পেমেন্ট পাঠানোর নির্ধারিত নম্বর ও ব্যাংক তথ্য', 'Official Payment Numbers & Bank Details')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {tr(
              'যেকোনো কার্ডে ট্যাপ করে পেমেন্ট মাধ্যম বাছুন অথবা কপি বাটনে চাপ দিয়ে নম্বর কপি করুন।',
              'Tap a card to select that method, or press copy to grab the number.'
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {SOCIETY_RECEIVING_ACCOUNTS.map((acc) => {
          const theme = ACCOUNT_THEMES[acc.method];
          const isSelected = selectedMethod === acc.method;
          const isCopied = copiedKey === acc.method;

          return (
            <div
              key={acc.method}
              role="button"
              tabIndex={0}
              onClick={() => onSelectMethod(acc.method)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectMethod(acc.method);
                }
              }}
              className={`rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2.5 text-left ${
                isSelected
                  ? theme.activeRing
                  : 'border-slate-200/90 bg-white hover:border-slate-300 shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <PaymentMethodIcon method={acc.method} size="md" />
                  <div className="min-w-0">
                    <p className={`text-xs font-bold truncate ${theme.accentText}`}>
                      {tr(acc.labelBn, acc.labelEn)}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {acc.branch ? 'Dutch-Bangla Bank' : tr('মোবাইল ব্যাংকিং', 'Mobile Banking')}
                    </p>
                  </div>
                </div>

                {isSelected && (
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${theme.badge}`}
                    aria-label={tr('নির্বাচিত', 'Selected')}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-950 font-mono-num tracking-tight break-all">
                    {acc.accountNumber}
                  </p>
                  <button
                    type="button"
                    onClick={(e) => handleCopy(e, acc)}
                    className={`shrink-0 inline-flex items-center gap-1 min-h-[28px] px-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                      isCopied
                        ? theme.copyActive
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>{tr('কপি', 'Done')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{tr('কপি', 'Copy')}</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-[11px] font-medium text-slate-700 truncate">
                  {acc.accountName}
                </p>
                {acc.branch && (
                  <p className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{acc.branch}</span>
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SelectedMethodAccountCardProps {
  method: PaymentMethod;
  totalAmount: number;
}

export const SelectedMethodAccountCard: React.FC<SelectedMethodAccountCardProps> = ({
  method,
  totalAmount,
}) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);

  if (method === 'Cash') {
    return (
      <div className="rounded-2xl border border-slate-200 bg-slate-50/85 p-3.5 sm:p-4 flex items-start gap-3">
        <PaymentMethodIcon method="Cash" size="md" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-bold text-slate-900">
            {tr('ক্যাশ (সরাসরি হাতে জমা)', 'Cash (Direct Handover)')}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            {tr(
              'ক্যাশ টাকা সরাসরি দায়িত্বপ্রাপ্ত কোষাধ্যক্ষের (Muhammad Israfil Mia) কাছে জমা দিয়ে তারিখ ও নোটসহ এন্ট্রি দিন।',
              'Hand cash directly to the treasurer (Muhammad Israfil Mia) and submit with the date and note.'
            )}
          </p>
        </div>
      </div>
    );
  }

  const acc = RECEIVING_ACCOUNT_MAP[method];
  const theme = ACCOUNT_THEMES[method];

  const handleCopy = async () => {
    const ok = await copyTextSafely(acc.accountNumber);
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`rounded-2xl border p-4 space-y-3 shadow-xs ${theme.calloutWrap}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <PaymentMethodIcon method={acc.method} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${theme.badge}`}>
                {tr(acc.shortTitleBn, acc.shortTitleEn)}
              </span>
              {totalAmount > 0 && (
                <span className="text-[11px] font-bold text-slate-700 font-mono-num">
                  {tr('প্রদেয়:', 'Amount:')} {formatTaka(totalAmount)}
                </span>
              )}
            </div>
            <p className="text-lg sm:text-xl font-extrabold text-slate-950 font-mono-num tracking-wide mt-1 break-all">
              {acc.accountNumber}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className={`shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border text-xs font-bold transition-colors ${
            copied
              ? theme.copyActive
              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-xs'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>{tr('কপি হয়েছে', 'Copied')}</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>{tr('নম্বর কপি করুন', 'Copy Number')}</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-xs">
        <div className="flex items-center gap-1.5 text-slate-800 min-w-0">
          <User className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className="text-slate-500 shrink-0">{tr('নাম:', 'Name:')}</span>
          <span className="font-semibold truncate">{acc.accountName}</span>
        </div>

        {acc.branch && (
          <div className="flex items-center gap-1.5 text-slate-800 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-slate-500 shrink-0">{tr('ব্রাঞ্চ:', 'Branch:')}</span>
            <span className="font-semibold truncate">{acc.branch}</span>
          </div>
        )}

        {acc.bankLabel && (
          <div className="flex items-center gap-1.5 text-slate-800 sm:col-span-2 min-w-0">
            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-slate-500 shrink-0">{tr('ব্যাংক:', 'Bank:')}</span>
            <span className="font-semibold truncate">{acc.bankLabel}</span>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-600 leading-relaxed">
        {tr(acc.instructionBn, acc.instructionEn)}
      </p>
    </div>
  );
};
