import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  formatDateBn,
  formatMonthFullBn,
  formatMonthShortBn,
  formatTaka,
  toBanglaDigits,
} from '../data/banks';

export type AppLanguage = 'bn' | 'en';

const STORAGE_KEY = 'ids_app_language';

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const EN_MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatNumberWithIndianCommas(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  const s = String(abs);
  let formatted = s;
  if (s.length > 3) {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3);
    const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formatted = `${groupedRest},${last3}`;
  }
  return `${isNeg ? '-' : ''}৳${formatted}`;
}

function formatMonthShortEn(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || !m || m < 1 || m > 12) return ym;
  return `${EN_MONTHS_SHORT[m - 1]} ${yStr}`;
}

function formatMonthFullEn(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || !m || m < 1 || m > 12) return ym;
  return `${EN_MONTHS_FULL[m - 1]} ${yStr}`;
}

function formatDateEn(isoDate: string): string {
  if (!isoDate) return 'Date not set';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = Number(m) - 1;
  if (mIdx < 0 || mIdx > 11) return isoDate;
  return `${Number(d)} ${EN_MONTHS_SHORT[mIdx]} ${y}`;
}

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  tr: (bnText: string, enText: string) => string;
  formatDigits: (input: string | number) => string;
  formatMoney: (amount: number) => string;
  formatMonthShort: (ym: string) => string;
  formatMonthFull: (ym: string) => string;
  formatDate: (isoDate: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'bn';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(readInitialLanguage);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage quota / privacy mode issues
    }
  }, [lang]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'bn' ? 'en' : 'bn'));
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      toggleLang,
      tr: (bnText, enText) => (lang === 'en' ? enText : bnText),
      formatDigits: (input) => (lang === 'en' ? String(input) : toBanglaDigits(input)),
      formatMoney: (amount) =>
        lang === 'en' ? formatNumberWithIndianCommas(amount) : formatTaka(amount),
      formatMonthShort: (ym) =>
        lang === 'en' ? formatMonthShortEn(ym) : formatMonthShortBn(ym),
      formatMonthFull: (ym) =>
        lang === 'en' ? formatMonthFullEn(ym) : formatMonthFullBn(ym),
      formatDate: (isoDate) =>
        lang === 'en' ? formatDateEn(isoDate) : formatDateBn(isoDate),
    }),
    [lang, setLang, toggleLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

export const LanguageToggle: React.FC<{ compact?: boolean; className?: string }> = ({
  compact = false,
  className = '',
}) => {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label={lang === 'en' ? 'Select language' : 'ভাষা নির্বাচন করুন'}
      className={`vs-glossy-segment inline-flex items-center p-0.5 rounded-xl gap-0.5 shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('bn')}
        aria-pressed={lang === 'bn'}
        className={`${
          compact ? 'min-h-[30px] px-2 text-[11px]' : 'min-h-[32px] px-2.5 text-xs'
        } rounded-lg font-bold transition whitespace-nowrap ${
          lang === 'bn'
            ? 'vs-glossy-option-active'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        বাংলা
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`${
          compact ? 'min-h-[30px] px-2 text-[11px]' : 'min-h-[32px] px-2.5 text-xs'
        } rounded-lg font-bold transition whitespace-nowrap ${
          lang === 'en'
            ? 'vs-glossy-option-active'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
    </div>
  );
};
