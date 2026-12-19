import { formatMonthShortBn, MONTHLY_FEE_TAKA } from '../data/banks';
import type {
  IncomeExpense,
  Investment,
  Member,
  Payment,
  SocietyKPIs,
  SyncLogEntry,
} from '../types/ids';
import { getMemberPaidMonths, getMemberTotalContribution } from './security';

export const REQUIRED_SHEET_TABS = [
  'Members',
  'Payments_Deposits',
  'Investments',
  'Expenses_Income',
  'Summary',
  'Sync_Log',
] as const;

export const TAB_HEADERS: Record<(typeof REQUIRED_SHEET_TABS)[number], string[]> = {
  Members: [
    'record_id',
    'member_name',
    'join_month',
    'entry_fee_paid',
    'entry_fee_bdt',
    'months_paid_count',
    'monthly_deposit_bdt',
    'total_deposit_bdt',
    'dec_2026_status',
  ],
  Payments_Deposits: [
    'record_id',
    'payment_id',
    'member_id',
    'member_name',
    'for_month',
    'for_month_bn',
    'month_amount_bdt',
    'total_payment_bdt',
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
  ],
  Investments: [
    'record_id',
    'title',
    'invest_date',
    'amount_bdt',
    'status',
    'returned_amount_bdt',
    'due_amount_bdt',
    'returned_date',
    'notes',
  ],
  Expenses_Income: [
    'record_id',
    'type',
    'title',
    'investment_id',
    'amount_bdt',
    'receive_date',
    'handled_by',
    'status',
    'notes',
  ],
  Summary: ['metric_key', 'metric_label_bn', 'value_bdt_or_count', 'updated_at'],
  Sync_Log: ['record_id', 'action', 'target_tab', 'target_record_id', 'status', 'message'],
};

export interface GoogleDriveSheetItem {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink: string;
  ownerEmail: string;
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function isUnauthorizedSheetsError(error: unknown): boolean {
  return error instanceof SheetsApiError && error.status === 401;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match?.[1]) return match[1];
  return trimmed;
}

function toSafeHttpsUrl(raw: unknown, fallbackId: string): string {
  if (typeof raw === 'string' && raw.startsWith('https://')) {
    return raw;
  }
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(fallbackId)}/edit`;
}

async function googleApiFetch(url: string, accessToken: string, options: RequestInit = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    let msg = `Google API error (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) msg = parsed.error.message;
    } catch {
      // ignore parse failure
    }
    throw new SheetsApiError(msg, res.status);
  }
  return res.json();
}

export async function listUserGoogleSheets(accessToken: string): Promise<GoogleDriveSheetItem[]> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const fields = encodeURIComponent(
    'files(id,name,modifiedTime,webViewLink,owners(emailAddress))'
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=modifiedTime desc&pageSize=50&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const data = (await googleApiFetch(url, accessToken)) as {
    files?: Array<{
      id?: string;
      name?: string;
      modifiedTime?: string;
      webViewLink?: string;
      owners?: Array<{ emailAddress?: string }>;
    }>;
  };

  if (!Array.isArray(data.files)) return [];

  return data.files
    .filter((f): f is { id: string; name?: string; modifiedTime?: string; webViewLink?: string; owners?: Array<{ emailAddress?: string }> } =>
      typeof f.id === 'string' && f.id.length > 0
    )
    .map((f) => ({
      id: f.id,
      name: f.name?.trim() || 'Untitled Spreadsheet',
      modifiedTime: f.modifiedTime || '',
      webViewLink: toSafeHttpsUrl(f.webViewLink, f.id),
      ownerEmail: f.owners?.[0]?.emailAddress || '',
    }));
}

async function initializeMissingTabHeaders(
  accessToken: string,
  spreadsheetId: string,
  tabs: readonly (typeof REQUIRED_SHEET_TABS)[number][]
): Promise<void> {
  if (tabs.length === 0) return;
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: tabs.map((tab) => ({
          range: `${tab}!A1`,
          values: [TAB_HEADERS[tab]],
        })),
      }),
    }
  );
}

export async function createIdsSpreadsheet(
  accessToken: string,
  ownerName: string,
  customTitle?: string
): Promise<{ spreadsheetId: string; title: string }> {
  const safeCustomTitle = customTitle?.trim();
  const title =
    safeCustomTitle && safeCustomTitle.length > 0
      ? safeCustomTitle.slice(0, 120)
      : `IDS — Islampara Development Society (${ownerName})`;

  const body = {
    properties: { title },
    sheets: REQUIRED_SHEET_TABS.map((tabTitle) => ({
      properties: { title: tabTitle },
    })),
  };

  const created = await googleApiFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );

  const spreadsheetId = created.spreadsheetId as string;

  // Populate exact IDS column headers in all 6 tabs right away
  await initializeMissingTabHeaders(accessToken, spreadsheetId, REQUIRED_SHEET_TABS);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
  };
}

export async function verifyAndPrepareSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{ spreadsheetId: string; title: string }> {
  const meta = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,properties.title,sheets.properties.title`,
    accessToken
  );

  const existingTabs = new Set<string>(
    (meta.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
  );

  const missingTabs = REQUIRED_SHEET_TABS.filter((tab) => !existingTabs.has(tab));
  if (missingTabs.length > 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    await initializeMissingTabHeaders(accessToken, meta.spreadsheetId || spreadsheetId, missingTabs);
  }

  return {
    spreadsheetId: meta.spreadsheetId || spreadsheetId,
    title: meta.properties?.title || 'IDS Google Sheet',
  };
}

export interface FullLedgerExportPayload {
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  syncLogs: SyncLogEntry[];
  kpis: SocietyKPIs;
}

export async function syncFullLedgerToSheets(
  accessToken: string,
  spreadsheetId: string,
  payload: FullLedgerExportPayload
): Promise<string> {
  await verifyAndPrepareSpreadsheet(accessToken, spreadsheetId);

  const { members, payments, investments, transactions, syncLogs, kpis } = payload;

  // 1. Members tab — STRICTLY NO PII (no phone, NID, address, photoUrl, PIN hash)
  const membersRows: (string | number)[][] = [
    TAB_HEADERS.Members,
    ...members.map((m) => {
      const paidSet = getMemberPaidMonths(m.recordId, payments);
      const total = getMemberTotalContribution(m, payments);
      const monthly = total - (m.entryFeePaid ? m.entryFeeAmount : 0);
      return [
        m.recordId,
        m.name,
        m.joinMonth,
        m.entryFeePaid ? 'Yes' : 'No',
        m.entryFeeAmount,
        paidSet.size,
        monthly,
        total,
        paidSet.has(kpis.currentMonthKey) ? 'PAID' : 'DUE',
      ];
    }),
  ];

  // 2. Payments_Deposits tab — Multi-month payment expands into 1 row per month with same payment_id
  const paymentRows: (string | number)[][] = [TAB_HEADERS.Payments_Deposits];

  const sheetEligiblePayments = payments.filter(
    (p) => p.status === 'active' || p.status === 'cancelled'
  );

  for (const p of sheetEligiblePayments) {
    const perMonthAmount =
      p.months.length > 0 ? Math.round(p.amount / p.months.length) : MONTHLY_FEE_TAKA;
    for (const month of p.months) {
      paymentRows.push([
        `${p.recordId}_${month}`,
        p.paymentId,
        p.memberId,
        p.memberName,
        month,
        formatMonthShortBn(month),
        perMonthAmount,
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
    }
  }

  // 3. Investments tab
  const investmentRows: (string | number)[][] = [
    TAB_HEADERS.Investments,
    ...investments.map((inv) => [
      inv.recordId,
      inv.title,
      inv.date,
      inv.amount,
      inv.status,
      inv.returnedAmount,
      Math.max(0, inv.amount - inv.returnedAmount),
      inv.returnedDate,
      inv.notes,
    ]),
  ];

  // 4. Expenses_Income tab (Receive Date preserved as "" when empty!)
  const txRows: (string | number)[][] = [
    TAB_HEADERS.Expenses_Income,
    ...transactions.map((tx) => [
      tx.recordId,
      tx.type,
      tx.title,
      tx.investmentId,
      tx.amount,
      tx.receiveDate,
      tx.handledBy || '',
      tx.status,
      tx.notes,
    ]),
  ];

  // 5. Summary tab
  const nowIso = new Date().toISOString();
  const summaryRows: (string | number)[][] = [
    TAB_HEADERS.Summary,
    ['total_members', 'মোট সদস্য', kpis.memberCount, nowIso],
    ['total_entry_fees', 'এন্ট্রি ফি (১৩ × ৳১,০০০)', kpis.totalEntryFees, nowIso],
    ['total_monthly_deposits', 'মাসিক জমা', kpis.totalMonthlyDeposits, nowIso],
    ['total_collection', 'মোট সংগ্রহ', kpis.totalCollection, nowIso],
    ['total_invested', 'মোট ইনভেস্ট', kpis.totalInvested, nowIso],
    ['returned_investment', 'ফেরত পাওয়া ইনভেস্ট', kpis.returnedInvestment, nowIso],
    ['active_investment_due', 'চলমান বিনিয়োগ', kpis.activeInvestmentDue, nowIso],
    ['total_profit', 'মোট লাভ / আয়', kpis.totalProfit, nowIso],
    ['total_expense', 'মোট ব্যয়', kpis.totalExpense, nowIso],
    ['cash_in_hand', 'হাতে থাকা নগদ (Cash in Hand)', kpis.cashInHand, nowIso],
    ['current_month', 'চলতি মাস', kpis.currentMonthKey, nowIso],
    ['current_month_paid', 'চলতি মাস Paid সদস্য', kpis.currentMonthPaidCount, nowIso],
    ['current_month_due', 'চলতি মাস Due সদস্য', kpis.currentMonthDueCount, nowIso],
    ['current_month_remaining', 'চলতি মাস বাকি টাকা', kpis.currentMonthRemainingAmount, nowIso],
  ];

  // 6. Sync_Log tab
  const logRows: (string | number)[][] = [
    TAB_HEADERS.Sync_Log,
    ...syncLogs.slice(0, 100).map((l) => [
      l.recordId,
      l.action,
      l.targetTab,
      l.targetRecordId,
      l.status,
      l.message,
    ]),
    [`sync_${Date.now()}`, 'FULL_SYNC', 'ALL_TABS', spreadsheetId, 'success', `Synced at ${nowIso}`],
  ];

  // Clear existing ranges first so cancelled/updated rows match cleanly without duplicates
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: REQUIRED_SHEET_TABS.map((tab) => `${tab}!A:Z`),
      }),
    }
  );

  // Batch update all 6 tabs atomically
  await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Members!A1', values: membersRows },
          { range: 'Payments_Deposits!A1', values: paymentRows },
          { range: 'Investments!A1', values: investmentRows },
          { range: 'Expenses_Income!A1', values: txRows },
          { range: 'Summary!A1', values: summaryRows },
          { range: 'Sync_Log!A1', values: logRows },
        ],
      }),
    }
  );

  return nowIso;
}
