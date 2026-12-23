import { ENTRY_FEE_TAKA, MONTHLY_FEE_TAKA, SOCIETY_START_MONTH, generateMonthRange } from './banks';
import type { IncomeExpense, Investment, Member, Payment } from '../types/ids';

const MONTHS_26 = generateMonthRange(SOCIETY_START_MONTH, '2026-11'); // 26 months = ৳52,000
const MONTHS_27 = generateMonthRange(SOCIETY_START_MONTH, '2026-12'); // 27 months = ৳54,000

export interface InitialSeedBundle {
  members: Omit<Member, 'ownerUid' | 'createdAt' | 'updatedAt'>[];
  payments: Omit<Payment, 'ownerUid' | 'createdAt' | 'updatedAt'>[];
  investments: Omit<Investment, 'ownerUid' | 'createdAt' | 'updatedAt'>[];
  transactions: Omit<IncomeExpense, 'ownerUid' | 'createdAt' | 'updatedAt'>[];
}

export function buildIdsSeedBundle(): InitialSeedBundle {
  const memberSpecs: Array<{
    recordId: string;
    name: string;
    paidDec2026: boolean;
    decDate?: string;
  }> = [
    { recordId: 'mem_01', name: 'Israfil Mia', paidDec2026: true, decDate: '2026-12-05' },
    { recordId: 'mem_02', name: 'Azad Hassain', paidDec2026: true, decDate: '2026-12-06' },
    { recordId: 'mem_03', name: 'Abul Kalam Azad', paidDec2026: true, decDate: '2026-12-07' },
    { recordId: 'mem_04', name: 'Nayem Hasan', paidDec2026: true, decDate: '2026-12-05' },
    { recordId: 'mem_05', name: 'Rony Ahmed', paidDec2026: true, decDate: '2026-12-04' },
    { recordId: 'mem_06', name: 'Al Emran', paidDec2026: true, decDate: '2026-12-08' },
    { recordId: 'mem_07', name: 'M.A Kayum', paidDec2026: false },
    { recordId: 'mem_08', name: 'Mehedy Hasan Suzon', paidDec2026: true, decDate: '2026-12-08' },
    { recordId: 'mem_09', name: 'Amanullah Aman', paidDec2026: true, decDate: '2026-12-08' },
    { recordId: 'mem_10', name: 'Sahadat Hossan Shourave', paidDec2026: true, decDate: '2026-12-08' },
    { recordId: 'mem_11', name: 'Mazharul Islam Anik', paidDec2026: false },
    { recordId: 'mem_12', name: 'Nishat Parvez Topu', paidDec2026: false },
    { recordId: 'mem_13', name: 'Israfil Mia (2)', paidDec2026: true, decDate: '2026-12-08' },
  ];

  const members: InitialSeedBundle['members'] = memberSpecs.map((m) => ({
    recordId: m.recordId,
    name: m.name,
    phone: '',
    nid: '',
    address: '',
    photoUrl: '',
    entryFeePaid: true,
    entryFeeAmount: ENTRY_FEE_TAKA,
    joinMonth: SOCIETY_START_MONTH,
    notes: m.name === 'Mehedy Hasan Suzon' ? 'Super Admin' : '',
  }));

  const payments: InitialSeedBundle['payments'] = [];
  memberSpecs.forEach((m, index) => {
    // Historical ledger up to Nov 2026 (26 months = ৳52,000)
    payments.push({
      recordId: `pay_hist_${String(index + 1).padStart(2, '0')}`,
      paymentId: `IDS-HIST-${String(index + 1).padStart(2, '0')}`,
      memberId: m.recordId,
      memberName: m.name,
      months: MONTHS_26,
      amount: MONTHS_26.length * MONTHLY_FEE_TAKA,
      method: 'Cash',
      senderNumber: '',
      transactionId: `HIST-2024-2026-${index + 1}`,
      paymentDate: '2026-11-30',
      reflectDate: '2026-11-30',
      bankName: '',
      accountHolderName: '',
      transferType: '',
      fromAccountNumber: '',
      status: 'active',
      notes: 'অক্টোবর ২০২৪ – নভেম্বর ২০২৬ (২৬ মাস) প্রারম্ভিক হিসাব',
      syncStatus: 'pending',
      syncError: '',
    });

    // December 2026 payments for the 10 Paid members (per Google Sheet)
    if (m.paidDec2026) {
      const payDate = m.decDate ?? '2026-12-07';
      payments.push({
        recordId: `pay_dec26_${String(index + 1).padStart(2, '0')}`,
        paymentId: `IDS-202612-${String(index + 1).padStart(2, '0')}`,
        memberId: m.recordId,
        memberName: m.name,
        months: ['2026-12'],
        amount: MONTHLY_FEE_TAKA,
        method: 'bKash',
        senderNumber: '',
        transactionId: `DEC26-${index + 1}`,
        paymentDate: payDate,
        reflectDate: payDate,
        bankName: '',
        accountHolderName: '',
        transferType: '',
        fromAccountNumber: '',
        status: 'active',
        notes: 'ডিসেম্বর ২০২৬ মাসিক জমা (Google Sheet সমন্বয়)',
        syncStatus: 'pending',
        syncError: '',
      });
    }
  });

  // Sanity reference check: MONTHS_27 is 27 months
  void MONTHS_27;

  const investments: InitialSeedBundle['investments'] = [
    {
      recordId: 'inv_01',
      title: 'Arua',
      date: '2025-05-30',
      amount: 80000,
      status: 'DUE',
      returnedAmount: 0,
      returnedDate: '',
      notes: '৩০ মে ২০২৫ ইনভেস্টমেন্ট',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'inv_02',
      title: 'Md Kanai Mondol',
      date: '2025-07-27',
      amount: 150000,
      status: 'DUE',
      returnedAmount: 0,
      returnedDate: '',
      notes: '২৭ জুলাই ২০২৫ ইনভেস্টমেন্ট',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'inv_03',
      title: 'Amanullah',
      date: '2025-10-19',
      amount: 150000,
      status: 'Paid',
      returnedAmount: 150000,
      returnedDate: '2026-04-01',
      notes: 'আসল সম্পূর্ণ ফেরত পাওয়া গেছে (ক্লোজ বিনিয়োগ)',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'inv_04',
      title: 'Mojibor Chacha',
      date: '2026-02-17',
      amount: 100000,
      status: 'DUE',
      returnedAmount: 0,
      returnedDate: '',
      notes: '১৭ ফেব্রুয়ারি ২০২৬ ইনভেস্টমেন্ট',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'inv_05',
      title: 'Kader',
      date: '2026-07-27',
      amount: 150000,
      status: 'DUE',
      returnedAmount: 0,
      returnedDate: '',
      notes: '২৭ জুলাই ২০২৬ ইনভেস্টমেন্ট',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'inv_06',
      title: 'Anik',
      date: '2026-09-22',
      amount: 150000,
      status: 'DUE',
      returnedAmount: 0,
      returnedDate: '',
      notes: '২২ সেপ্টেম্বর ২০২৬ ইনভেস্টমেন্ট',
      syncStatus: 'pending',
      syncError: '',
    },
  ];

  // Brief warning: Receive Date is intentionally empty ("") for the 6 initial profit entries!
  const transactions: InitialSeedBundle['transactions'] = [
    {
      recordId: 'tx_prof_01',
      type: 'profit',
      title: 'Arua ১ম কিস্তি',
      investmentId: 'inv_01',
      amount: 4300,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_02',
      type: 'profit',
      title: 'Kanai Mondol ১ম কিস্তি',
      investmentId: 'inv_02',
      amount: 4000,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_03',
      type: 'profit',
      title: 'Kanai Mondol ২য় কিস্তি',
      investmentId: 'inv_02',
      amount: 4000,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_04',
      type: 'profit',
      title: 'Amanullah ২য় কিস্তি',
      investmentId: 'inv_03',
      amount: 4000,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_05',
      type: 'profit',
      title: 'Mojibor Chacha ২য় কিস্তি',
      investmentId: 'inv_04',
      amount: 2400,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_06',
      type: 'profit',
      title: 'Arua ২য় কিস্তি',
      investmentId: 'inv_01',
      amount: 2400,
      receiveDate: '',
      status: 'active',
      notes: 'Receive Date আসল শিটে খালি — পরে তারিখ বসানো যাবে',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_prof_07',
      type: 'profit',
      title: 'অতিরিক্ত লাভ / Earning (Google Sheet সমন্বয়)',
      investmentId: '',
      amount: 7000,
      receiveDate: '',
      status: 'active',
      notes: 'Google Sheet মোট লাভ ৳২৮,১০০ এর সাথে সমন্বয় (আগের ৳২১,১০০ + ৳৭,০০০)',
      syncStatus: 'pending',
      syncError: '',
    },
    {
      recordId: 'tx_exp_01',
      type: 'expense',
      title: 'সমিতি আনুষঙ্গিক ব্যয়',
      investmentId: '',
      amount: 150,
      receiveDate: '2026-12-01',
      status: 'active',
      notes: '৮ ডিসেম্বরের আসল হিসাব অনুযায়ী ব্যয়',
      syncStatus: 'pending',
      syncError: '',
    },
  ];

  return { members, payments, investments, transactions };
}
