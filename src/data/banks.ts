// Bangladesh Bank Scheduled Banks (68 Banks List)
export const BANGLADESH_BANKS: string[] = [
  'Sonali Bank PLC',
  'Janata Bank PLC',
  'Agrani Bank PLC',
  'Rupali Bank PLC',
  'BASIC Bank Limited',
  'Bangladesh Development Bank PLC (BDBL)',
  'Bangladesh Krishi Bank',
  'Rajshahi Krishi Unnayan Bank (RAKUB)',
  'Probashi Kallyan Bank',
  'Grameen Bank',
  'AB Bank PLC',
  'Bangladesh Commerce Bank Limited',
  'Bank Asia PLC',
  'Bengal Commercial Bank PLC',
  'BRAC Bank PLC',
  'Citizens Bank PLC',
  'City Bank PLC',
  'Community Bank Bangladesh PLC',
  'Dhaka Bank PLC',
  'Dutch-Bangla Bank PLC (DBBL)',
  'Eastern Bank PLC (EBL)',
  'IFIC Bank PLC',
  'Jamuna Bank PLC',
  'Meghna Bank PLC',
  'Mercantile Bank PLC',
  'Midland Bank PLC',
  'Modhumoti Bank PLC',
  'Mutual Trust Bank PLC (MTB)',
  'National Bank Limited',
  'National Credit and Commerce Bank PLC (NCC)',
  'NRB Bank PLC',
  'NRBC Bank PLC',
  'One Bank PLC',
  'Padma Bank PLC',
  'Prime Bank PLC',
  'Pubali Bank PLC',
  'Shimanto Bank PLC',
  'South Bangla Agriculture & Commerce Bank PLC (SBAC)',
  'Southeast Bank PLC',
  'Trust Bank PLC',
  'United Commercial Bank PLC (UCB)',
  'Uttara Bank PLC',
  'Al-Arafah Islami Bank PLC',
  'EXIM Bank PLC',
  'First Security Islami Bank PLC',
  'Global Islami Bank PLC',
  'ICB Islamic Bank Limited',
  'Islami Bank Bangladesh PLC (IBBL)',
  'Shahjalal Islami Bank PLC',
  'Social Islami Bank PLC (SIBL)',
  'Standard Bank PLC',
  'Union Bank PLC',
  'Bank Al-Falah Limited',
  'Citibank N.A.',
  'Commercial Bank of Ceylon PLC',
  'Habib Bank Limited',
  'HSBC Bangladesh',
  'National Bank of Pakistan',
  'Standard Chartered Bank Bangladesh',
  'State Bank of India',
  'Woori Bank',
  'Ansar-VDP Unnayan Bank',
  'Karmashangosthan Bank',
  'Palli Sanchay Bank',
  'Jubilee Bank',
  'Bangladesh Municipal Development Fund',
  'Bangladesh Samabaya Bank Limited',
  'Trust Islami / Digital Bank',
];

export const MONTHLY_FEE_TAKA = 2000;
export const ENTRY_FEE_TAKA = 1000;
export const SOCIETY_START_MONTH = '2024-10';
export const DEFAULT_CURRENT_MONTH = '2026-12';

const BN_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

const BN_MONTHS_FULL = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBanglaDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatTaka(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.abs(Math.round(amount));
  // Indian/Bangladeshi comma grouping: 6,99,000
  const s = String(abs);
  let formatted = s;
  if (s.length > 3) {
    const last3 = s.slice(-3);
    const rest = s.slice(0, -3);
    const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formatted = `${groupedRest},${last3}`;
  }
  return `${isNeg ? '-' : ''}৳${toBanglaDigits(formatted)}`;
}

export function formatMonthShortBn(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || !m || m < 1 || m > 12) return ym;
  return `${BN_MONTHS[m - 1]} ${toBanglaDigits(yStr)}`;
}

export function formatMonthFullBn(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || !m || m < 1 || m > 12) return ym;
  return `${BN_MONTHS_FULL[m - 1]} ${toBanglaDigits(yStr)}`;
}

export function formatDateBn(isoDate: string): string {
  if (!isoDate) return 'তারিখ নির্ধারিত হয়নি';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = Number(m) - 1;
  if (mIdx < 0 || mIdx > 11) return isoDate;
  return `${toBanglaDigits(Number(d))} ${BN_MONTHS[mIdx]} ${toBanglaDigits(y)}`;
}

export function generateMonthRange(startYm: string, endYm: string): string[] {
  const [sy, sm] = startYm.split('-').map(Number);
  const [ey, em] = endYm.split('-').map(Number);
  const out: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export function getSelectableMonths(fromYm = SOCIETY_START_MONTH, countForwardMonths = 18): string[] {
  const baseMonths = generateMonthRange(fromYm, DEFAULT_CURRENT_MONTH);
  const [ey, em] = DEFAULT_CURRENT_MONTH.split('-').map(Number);
  let y = ey;
  let m = em;
  for (let i = 0; i < countForwardMonths; i++) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    baseMonths.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return baseMonths;
}
