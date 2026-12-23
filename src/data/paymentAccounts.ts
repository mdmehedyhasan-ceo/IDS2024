import type { PaymentMethod } from '../types/ids';

export interface ReceivingAccountInfo {
  method: Exclude<PaymentMethod, 'Cash'>;
  labelBn: string;
  labelEn: string;
  shortTitleBn: string;
  shortTitleEn: string;
  accountNumber: string;
  accountName: string;
  bankLabel?: string;
  branch?: string;
  accountTypeBn: string;
  accountTypeEn: string;
  instructionBn: string;
  instructionEn: string;
}

export const SOCIETY_RECEIVING_ACCOUNTS: ReceivingAccountInfo[] = [
  {
    method: 'bKash',
    labelBn: 'বিকাশ (bKash)',
    labelEn: 'bKash',
    shortTitleBn: 'বিকাশ নম্বর',
    shortTitleEn: 'bKash Number',
    accountNumber: '01609686471',
    accountName: 'Muhammad Israfil Mia',
    accountTypeBn: 'বিকাশ অ্যাকাউন্ট',
    accountTypeEn: 'bKash Account',
    instructionBn: 'এই বিকাশ নম্বরে টাকা পাঠিয়ে নিচে Sender নম্বর ও Transaction ID লিখুন।',
    instructionEn: 'Send money to this bKash number, then enter your sender number and Transaction ID below.',
  },
  {
    method: 'Nagad',
    labelBn: 'নগদ (Nagad)',
    labelEn: 'Nagad',
    shortTitleBn: 'নগদ নম্বর',
    shortTitleEn: 'Nagad Number',
    accountNumber: '01609686471',
    accountName: 'Muhammad Israfil Mia',
    accountTypeBn: 'নগদ অ্যাকাউন্ট',
    accountTypeEn: 'Nagad Account',
    instructionBn: 'এই নগদ নম্বরে টাকা পাঠিয়ে নিচে Sender নম্বর ও Transaction ID লিখুন।',
    instructionEn: 'Send money to this Nagad number, then enter your sender number and Transaction ID below.',
  },
  {
    method: 'Bank',
    labelBn: 'ব্যাংক (DBBL)',
    labelEn: 'Bank (DBBL)',
    shortTitleBn: 'ডিবিবিএল ব্যাংক অ্যাকাউন্ট',
    shortTitleEn: 'DBBL Bank Account',
    accountNumber: '1011031026742',
    accountName: 'Muhammad Israfil Mia',
    bankLabel: 'Dutch-Bangla Bank PLC (DBBL)',
    branch: 'Santinagar, Dhaka',
    accountTypeBn: 'DBBL ব্যাংক অ্যাকাউন্ট',
    accountTypeEn: 'DBBL Bank Account',
    instructionBn: 'এই DBBL অ্যাকাউন্টে BEFTN / NPSB করে নিচের ৪টি বাধ্যতামূলক ব্যাংক তথ্য পূরণ করুন।',
    instructionEn: 'Transfer via BEFTN / NPSB to this DBBL account, then complete the 4 required bank fields below.',
  },
];

export const RECEIVING_ACCOUNT_MAP: Record<
  Exclude<PaymentMethod, 'Cash'>,
  ReceivingAccountInfo
> = {
  bKash: SOCIETY_RECEIVING_ACCOUNTS[0],
  Nagad: SOCIETY_RECEIVING_ACCOUNTS[1],
  Bank: SOCIETY_RECEIVING_ACCOUNTS[2],
};
