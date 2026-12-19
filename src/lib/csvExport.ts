import type {
  IncomeExpense,
  Investment,
  Member,
  Payment,
  SocietyDocument,
} from '../types/ids';
import { getMemberPaidMonths, getMemberTotalContribution } from './security';

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadBlob(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportPaymentsCsv(payments: Payment[]) {
  const header = [
    'record_id',
    'payment_id',
    'member_id',
    'member_name',
    'months',
    'amount_bdt',
    'method',
    'transaction_id',
    'sender_number',
    'payment_date',
    'reflect_date',
    'bank_name',
    'account_holder_name',
    'transfer_type',
    'from_account_number',
    'status',
    'notes',
  ];

  const rows = payments.map((p) => [
    p.recordId,
    p.paymentId,
    p.memberId,
    p.memberName,
    p.months.join('; '),
    p.amount,
    p.method,
    p.transactionId,
    p.senderNumber,
    p.paymentDate,
    p.reflectDate,
    p.bankName,
    p.accountHolderName,
    p.transferType,
    p.fromAccountNumber,
    p.status,
    p.notes,
  ]);

  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `ids-payments-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportMembersSummaryCsv(members: Member[], payments: Payment[]) {
  const header = [
    'member_id',
    'name',
    'join_month',
    'entry_fee_bdt',
    'months_paid',
    'monthly_total_bdt',
    'grand_total_bdt',
    'dec_2026_status',
  ];
  const rows = members.map((m) => {
    const paid = getMemberPaidMonths(m.recordId, payments);
    const total = getMemberTotalContribution(m, payments);
    const entry = m.entryFeePaid ? m.entryFeeAmount : 0;
    return [
      m.recordId,
      m.name,
      m.joinMonth,
      entry,
      paid.size,
      total - entry,
      total,
      paid.has('2026-12') ? 'PAID' : 'DUE',
    ];
  });
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `ids-members-summary-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export function exportInvestmentsAndTxCsv(investments: Investment[], transactions: IncomeExpense[]) {
  const header = ['kind', 'record_id', 'title', 'date_or_receive_date', 'amount_bdt', 'returned_bdt', 'handled_by', 'status', 'notes'];
  const rows = [
    ...investments.map((i) => [
      'Investment',
      i.recordId,
      i.title,
      i.date,
      i.amount,
      i.returnedAmount,
      '',
      i.status,
      i.notes,
    ]),
    ...transactions.map((t) => [
      t.type === 'profit' ? 'Profit' : 'Expense',
      t.recordId,
      t.title,
      t.receiveDate,
      t.amount,
      0,
      t.handledBy || '',
      t.status,
      t.notes,
    ]),
  ];
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `ids-investments-ledger-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
}

export interface FullBackupFile {
  version: 1;
  exportedAt: string;
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  documents: SocietyDocument[];
}

export function exportFullBackupJson(data: Omit<FullBackupFile, 'version' | 'exportedAt'>) {
  const payload: FullBackupFile = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `ids-full-backup-${new Date().toISOString().slice(0, 10)}.json`,
    'application/json;charset=utf-8;'
  );
}
