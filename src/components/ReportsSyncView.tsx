import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertTriangle,
  KeyRound,
  LogOut,
  Smartphone,
  Copy,
  Check,
  Globe,
  Search,
  Plus,
  FolderOpen,
  FileImage,
  CalendarClock,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { ReportGeneratorPanel } from './ReportGeneratorPanel';
import { LatePaymentReportPanel } from './LatePaymentReportPanel';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  exportFullBackupJson,
  exportInvestmentsAndTxCsv,
  exportMembersSummaryCsv,
  exportPaymentsCsv,
  type FullBackupFile,
} from '../lib/csvExport';
import {
  extractSpreadsheetId,
  isUnauthorizedSheetsError,
  listUserGoogleSheets,
  REQUIRED_SHEET_TABS,
  type GoogleDriveSheetItem,
} from '../lib/sheetsSync';
import { toBanglaDigits } from '../data/banks';
import type {
  IncomeExpense,
  Investment,
  LedgerSettings,
  Member,
  Payment,
  SocietyDocument,
  SyncLogEntry,
} from '../types/ids';
import { PWAInstallButton } from './NavigationChrome';

interface ReportsSyncViewProps {
  isOwner?: boolean;
  canManageApk?: boolean;
  isGoogleAuth?: boolean;
  generatedByName?: string;
  settings: LedgerSettings;
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  documents: SocietyDocument[];
  syncLogs: SyncLogEntry[];
  hasGoogleToken: boolean;
  googleAccountEmail?: string | null;
  workspaceConnectError?: string | null;
  isSyncing: boolean;
  onGetAccessToken: () => string | null;
  onWorkspaceUnauthorized: () => void;
  onClearWorkspaceError?: () => void;
  onCreateNewSheet: (customTitle?: string) => Promise<void>;
  onConnectExistingSheet: (spreadsheetId: string) => Promise<void>;
  onRequestSyncNow: () => void;
  onApplySheetSnapshot?: () => Promise<void>;
  onReconnectGoogle: () => Promise<void>;
  onRequestRestoreBackup: (backup: FullBackupFile) => void;
  onChangePin: (newPin: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const ReportsSyncView: React.FC<ReportsSyncViewProps> = ({
  isOwner = true,
  canManageApk = false,
  isGoogleAuth = false,
  generatedByName,
  settings,
  members,
  payments,
  investments,
  transactions,
  documents,
  syncLogs,
  hasGoogleToken,
  googleAccountEmail = null,
  workspaceConnectError = null,
  isSyncing,
  onGetAccessToken,
  onWorkspaceUnauthorized,
  onClearWorkspaceError,
  onCreateNewSheet,
  onConnectExistingSheet,
  onRequestSyncNow,
  onApplySheetSnapshot,
  onReconnectGoogle,
  onRequestRestoreBackup,
  onChangePin,
  onSignOut,
}) => {
  const { tr } = useLanguage();
  const [sectionTab, setSectionTab] = useState<'generator' | 'late' | 'sync'>('generator');
  const [sheetInput, setSheetInput] = useState(settings.spreadsheetId || '');
  const [newSheetTitle, setNewSheetTitle] = useState(
    `IDS — Islampara Development Society (${settings.ownerName || 'Ledger'})`
  );
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [connectingSheet, setConnectingSheet] = useState(false);
  const [selectingSheetId, setSelectingSheetId] = useState<string | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [reconcilingSheet, setReconcilingSheet] = useState(false);
  const [driveSheets, setDriveSheets] = useState<GoogleDriveSheetItem[]>([]);
  const [loadingDriveSheets, setLoadingDriveSheets] = useState(false);
  const [driveSheetsError, setDriveSheetsError] = useState<string | null>(null);
  const [driveSearch, setDriveSearch] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sha256Input, setSha256Input] = useState('');

  const loadDriveSheets = React.useCallback(async () => {
    const token = onGetAccessToken();
    if (!token) {
      setDriveSheets([]);
      return;
    }
    setLoadingDriveSheets(true);
    setDriveSheetsError(null);
    try {
      const files = await listUserGoogleSheets(token);
      setDriveSheets(files);
    } catch (err) {
      if (isUnauthorizedSheetsError(err)) {
        setDriveSheets([]);
        onWorkspaceUnauthorized();
        return;
      }
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Google Sheet তালিকা লোড করা যায়নি।';
      setDriveSheetsError(msg);
    } finally {
      setLoadingDriveSheets(false);
    }
  }, [onGetAccessToken, onWorkspaceUnauthorized]);

  React.useEffect(() => {
    if (hasGoogleToken) {
      void loadDriveSheets();
    } else {
      setDriveSheets([]);
      setDriveSheetsError(null);
    }
  }, [hasGoogleToken, googleAccountEmail, loadDriveSheets]);

  const firebaseProjectId = firebaseConfig.projectId;
  const hostingUrl = `https://${firebaseProjectId}.web.app`;
  const packageId = 'com.ids.ledger';
  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const isLiveFirebaseHost =
    currentHost === `${firebaseProjectId}.web.app` ||
    currentHost === `${firebaseProjectId}.firebaseapp.com`;

  const normalizedSha256 = sha256Input.trim().toUpperCase();
  const isValidSha256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(normalizedSha256);
  const generatedAssetLinksJson = JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageId,
          sha256_cert_fingerprints: isValidSha256 ? [normalizedSha256] : [],
        },
      },
    ],
    null,
    2
  );

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setErrorMsg('ক্লিপবোর্ডে কপি করা যায়নি। অনুগ্রহ করে ম্যানুয়ালি কপি করুন।');
    }
  };

  const handleConnectGoogleClick = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    onClearWorkspaceError?.();
    setConnectingGoogle(true);
    try {
      await onReconnectGoogle();
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleApplySheetSnapshotClick = async () => {
    if (!onApplySheetSnapshot) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setReconcilingSheet(true);
    try {
      await onApplySheetSnapshot();
      setStatusMsg('Google Sheet-এর হিসাব অ্যাপে যাচাই ও সমন্বয় করা হয়েছে।');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'হিসাব আপডেট করতে সমস্যা হয়েছে।');
    } finally {
      setReconcilingSheet(false);
    }
  };

  const handleCreateSheet = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    onClearWorkspaceError?.();
    setCreatingSheet(true);
    try {
      await onCreateNewSheet(newSheetTitle);
      setStatusMsg(
        'নতুন IDS Google Sheet (৬টি ট্যাব ও হেডার ফরম্যাটসহ) তৈরি হয়েছে। এখন সিঙ্ক নিশ্চিত করুন।'
      );
      if (onGetAccessToken()) {
        void loadDriveSheets();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Sheet তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setCreatingSheet(false);
    }
  };

  const handleSelectDriveSheet = async (sheet: GoogleDriveSheetItem) => {
    setErrorMsg(null);
    setStatusMsg(null);
    onClearWorkspaceError?.();
    setSelectingSheetId(sheet.id);
    try {
      await onConnectExistingSheet(sheet.id);
      setSheetInput(`https://docs.google.com/spreadsheets/d/${sheet.id}/edit`);
      setStatusMsg(`"${sheet.name}" সফলভাবে সংযুক্ত হয়েছে। এখন সিঙ্ক নিশ্চিত করুন।`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sheet সংযুক্ত করতে সমস্যা হয়েছে।');
    } finally {
      setSelectingSheetId(null);
    }
  };

  const handleConnectSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractSpreadsheetId(sheetInput);
    if (!id) return;
    setErrorMsg(null);
    setStatusMsg(null);
    onClearWorkspaceError?.();
    setConnectingSheet(true);
    try {
      await onConnectExistingSheet(id);
      setStatusMsg('Google Sheet সফলভাবে সংযুক্ত হয়েছে। এখন সিঙ্ক নিশ্চিত করুন।');
      if (onGetAccessToken()) {
        void loadDriveSheets();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sheet সংযুক্ত করতে সমস্যা হয়েছে।');
    } finally {
      setConnectingSheet(false);
    }
  };

  const filteredDriveSheets = driveSheets.filter((sheet) => {
    const q = driveSearch.trim().toLowerCase();
    if (!q) return true;
    return sheet.name.toLowerCase().includes(q) || sheet.id.toLowerCase().includes(q);
  });

  const handleRestoreFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupFile;
      if (!Array.isArray(parsed.members) || !Array.isArray(parsed.payments)) {
        throw new Error('বৈধ IDS ব্যাকআপ JSON ফাইল নয়।');
      }
      onRequestRestoreBackup(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ব্যাকআপ ফাইল পড়তে সমস্যা হয়েছে।');
    } finally {
      e.target.value = '';
    }
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) {
      setPinMsg('অন্তত ৪ সংখ্যার PIN দিন।');
      return;
    }
    await onChangePin(newPin.trim());
    setNewPin('');
    setPinMsg('নতুন PIN সফলভাবে আপডেট হয়েছে।');
  };

  const pendingPayments = payments.filter(
    (p) => (p.status === 'active' || p.status === 'cancelled') && p.syncStatus !== 'synced'
  ).length;
  const pendingInvs = investments.filter((i) => i.syncStatus !== 'synced').length;
  const pendingTx = transactions.filter((t) => t.syncStatus !== 'synced').length;
  const totalPending = pendingPayments + pendingInvs + pendingTx;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Top Switcher: Report Generator (JPG/PNG) | Late Payment Report | Google Sheet Sync & Backup */}
      <div className="lg:col-span-12 vs-glossy-segment flex items-center gap-2 p-1.5 rounded-2xl overflow-x-auto">
        <button
          type="button"
          onClick={() => setSectionTab('generator')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap ${
            sectionTab === 'generator' ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
          }`}
        >
          <FileImage className="w-4 h-4 shrink-0" />
          <span>{tr('রিপোর্ট জেনারেটর (JPG / PNG)', 'Report Generator (JPG / PNG)')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('late')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap ${
            sectionTab === 'late' ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
          }`}
        >
          <CalendarClock className="w-4 h-4 shrink-0" />
          <span>{tr('লেট পেমেন্ট রিপোর্ট', 'Late Payment Report')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('sync')}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 whitespace-nowrap ${
            sectionTab === 'sync' ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 shrink-0" />
          <span>{tr('Google Sheet সিঙ্ক ও ব্যাকআপ', 'Google Sheet Sync & Backup')}</span>
        </button>
      </div>

      {sectionTab === 'generator' && (
        <ReportGeneratorPanel
          members={members}
          payments={payments}
          investments={investments}
          transactions={transactions}
          generatedByName={generatedByName || settings.ownerName || 'IDS Accounts'}
        />
      )}

      {sectionTab === 'late' && (
        <LatePaymentReportPanel
          members={members}
          payments={payments}
          generatedByName={generatedByName || settings.ownerName || 'IDS Accounts'}
        />
      )}

      {sectionTab === 'sync' && (
        <>
          {/* Left: Google Sheet Setup & Sync Queue */}
          <section className="lg:col-span-7 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Google Sheet সিঙ্ক সেটআপ</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              অ্যাপের হিসাব সুপার অ্যাডমিনের প্রাইভেট Google Sheet-এ ৬টি ট্যাবে লাইভ সেভ থাকে। পাসওয়ার্ড বা NID কখনো Sheet-এ পাঠানো হয় না।
            </p>
          </div>
          <FileSpreadsheet className="w-6 h-6 text-emerald-900 shrink-0" />
        </div>

        {/* Uploaded Google Sheet Snapshot Reconciliation */}
        <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-bold text-emerald-950">
                আপলোড করা Google Sheet রেফারেন্স হিসাব (IDS)
              </p>
              <p className="text-[11px] text-emerald-900 leading-relaxed font-mono-num">
                মোট সংগ্রহ ৳৭,০৯,০০০ · মোট লাভ ৳২৮,১০০ · ব্যয় ৳১৫০ · হাতে নগদ ৳১,০৬,৯৫০ · ডিসেম্বর&apos;২৬ Paid ১০ জন
              </p>
            </div>
            {isOwner && onApplySheetSnapshot && (
              <button
                type="button"
                onClick={handleApplySheetSnapshotClick}
                disabled={reconcilingSheet}
                className="vs-glossy-option-active min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reconcilingSheet ? 'animate-spin' : ''}`} />
                <span>
                  {reconcilingSheet
                    ? 'আপডেট হচ্ছে...'
                    : 'Google Sheet-এর হিসাব অ্যাপে আপডেট করুন'}
                </span>
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            আপনার বিদ্যমান IDS Google Sheet যুক্ত করলে শুধুমাত্র ৬টি রেফারেন্স ট্যাব (<span className="font-mono-num text-slate-800">{REQUIRED_SHEET_TABS.join(', ')}</span>) আপডেট হবে — <span className="font-medium text-slate-800">App_Dashboard, Overall Report, Monthly Invest, Entry Fee Info, Investment, Expense, Earning</span> ও <span className="font-medium text-slate-800">Account Info</span> সম্পূর্ণ নিরাপদ থাকবে।
          </p>
        </div>

        {!hasGoogleToken ? (
          <div className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-3">
            <p className="text-xs text-amber-950 flex items-start gap-2 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                আপনার Gmail অ্যাকাউন্টের <strong>Google Sheet তালিকা</strong> দেখতে, সিলেক্ট করতে বা নতুন শিট তৈরি করতে নিচের বাটনে ক্লিক করে Google Drive ও Sheets অনুমোদন করুন। এতে আপনার বর্তমান অ্যাপ লগইন পরিবর্তন হবে না।
              </span>
            </p>
            <button
              type="button"
              onClick={handleConnectGoogleClick}
              disabled={connectingGoogle}
              className="inline-flex items-center gap-3 min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.99] transition shadow-sm text-sm font-semibold text-slate-800 disabled:opacity-60"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>
                {connectingGoogle
                  ? 'Google অনুমোদন খোলা হচ্ছে...'
                  : 'Google অ্যাকাউন্ট সংযুক্ত করুন (Drive ও Sheets)'}
              </span>
            </button>
            <p className="text-[11px] text-amber-800">
              পপ-আপে আপনার Gmail বেছে নেওয়ার পর <strong>Google Sheets</strong> ও <strong>Google Drive</strong> অনুমতির চেকবক্সে টিক দিয়ে Continue করুন।
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-xs text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate font-semibold">
                {googleAccountEmail
                  ? `সংযুক্ত: ${googleAccountEmail}`
                  : 'Google Drive ও Sheets সংযুক্ত'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleConnectGoogleClick}
              disabled={connectingGoogle}
              className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-[11px] font-semibold text-slate-800 shrink-0 disabled:opacity-50"
            >
              {connectingGoogle ? 'খুলছে...' : 'অন্য Gmail / পুনরায় অনুমোদন'}
            </button>
          </div>
        )}

        {workspaceConnectError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 flex items-start justify-between gap-2">
            <span>{workspaceConnectError}</span>
            <button
              type="button"
              onClick={handleConnectGoogleClick}
              className="text-xs font-bold text-rose-900 underline shrink-0"
            >
              আবার চেষ্টা
            </button>
          </div>
        )}

        {/* Currently linked Google Sheet */}
        {settings.spreadsheetId && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-emerald-800">বর্তমানে সংযুক্ত শিট</p>
                <p className="text-sm font-bold text-emerald-950 truncate">
                  {settings.spreadsheetTitle || 'IDS Google Sheet'}
                </p>
              </div>
              <a
                href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(settings.spreadsheetId)}/edit`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-emerald-900 inline-flex items-center gap-1 hover:underline shrink-0"
              >
                <span>খুলুন</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
            <p className="text-[11px] text-slate-600 font-mono-num break-all">
              Sheet ID: {settings.spreadsheetId}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {settings.lastSyncedAt ? (
                <p className="text-xs text-slate-500">
                  সর্বশেষ সিঙ্ক: {new Date(settings.lastSyncedAt).toLocaleString('bn-BD')}
                </p>
              ) : (
                <p className="text-xs text-amber-800">এখনো ডেটা সিঙ্ক করা হয়নি</p>
              )}
              <button
                type="button"
                onClick={onRequestSyncNow}
                disabled={isSyncing || !hasGoogleToken}
                className="vs-glossy-option-active min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {isSyncing
                    ? 'সিঙ্ক হচ্ছে...'
                    : `সব ট্যাব সিঙ্ক করুন (${toBanglaDigits(totalPending)} টি বাকি)`}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Option 1: Select from User's Google Drive Spreadsheet List */}
        {hasGoogleToken && (
          <div className="rounded-2xl border border-slate-200/90 bg-white/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-emerald-900 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900">
                  আপনার Gmail-এর Google Sheet তালিকা থেকে সিলেক্ট করুন
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void loadDriveSheets()}
                disabled={loadingDriveSheets}
                className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingDriveSheets ? 'animate-spin' : ''}`}
                />
                <span>রিফ্রেশ</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="শিটের নাম দিয়ে খুঁজুন..."
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
              />
            </div>

            {driveSheetsError && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-2">
                <p>{driveSheetsError}</p>
                <button
                  type="button"
                  onClick={handleConnectGoogleClick}
                  className="vs-glossy-option min-h-[34px] px-3 rounded-lg text-[11px] font-semibold text-slate-900"
                >
                  Google Drive অনুমতি দিয়ে আবার চেষ্টা করুন
                </button>
              </div>
            )}

            {loadingDriveSheets ? (
              <div className="space-y-2 py-1">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-12 rounded-xl bg-slate-100 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredDriveSheets.length > 0 ? (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto rounded-xl border border-slate-100 bg-white">
                {filteredDriveSheets.map((sheet) => {
                  const isLinked = settings.spreadsheetId === sheet.id;
                  const isSelecting = selectingSheetId === sheet.id;
                  const formattedDate = sheet.modifiedTime
                    ? new Date(sheet.modifiedTime).toLocaleDateString('bn-BD', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '';
                  return (
                    <div
                      key={sheet.id}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2.5 ${
                        isLinked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {sheet.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {formattedDate ? `আপডেট: ${formattedDate}` : 'Google Sheet'}
                            {sheet.ownerEmail ? ` · ${sheet.ownerEmail}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={sheet.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${sheet.name} খুলুন`}
                          className="p-2 rounded-lg text-slate-500 hover:text-emerald-900 hover:bg-slate-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        {isLinked ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                            <Check className="w-3 h-3" />
                            <span>সংযুক্ত</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleSelectDriveSheet(sheet)}
                            disabled={selectingSheetId !== null}
                            className="vs-glossy-dark min-h-[34px] px-3 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                          >
                            {isSelecting ? 'যুক্ত হচ্ছে...' : 'সিলেক্ট'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              !driveSheetsError && (
                <p className="text-xs text-slate-500 py-4 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
                  {driveSearch.trim()
                    ? 'এই নামে কোনো Google Sheet পাওয়া যায়নি।'
                    : 'এই Google অ্যাকাউন্টে এখনো কোনো Google Sheet নেই। নিচে ক্লিক করে নতুন একটি তৈরি করুন।'}
                </p>
              )
            )}
          </div>
        )}

        {/* Option 2: One-Click Create New IDS Spreadsheet in App Storage Format */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-900 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900">
              নতুন IDS Google Sheet তৈরি করুন (অ্যাপের ডেটা ফরম্যাটে)
            </h2>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            স্বয়ংক্রিয়ভাবে ৬টি ট্যাব ও কলাম হেডার তৈরি হবে:{' '}
            <span className="font-mono-num text-slate-800">
              {REQUIRED_SHEET_TABS.join(', ')}
            </span>
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              placeholder="নতুন শিটের নাম লিখুন..."
              maxLength={120}
              className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={handleCreateSheet}
              disabled={creatingSheet}
              className="vs-glossy-option-active min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingSheet ? 'তৈরি হচ্ছে...' : 'নতুন IDS Google Sheet তৈরি করুন'}</span>
            </button>
          </div>
        </div>

        {/* Option 3: Fallback Direct URL / ID Input */}
        <form onSubmit={handleConnectSheet} className="space-y-2 pt-2 border-t border-slate-200/70">
          <label className="block text-xs font-semibold text-slate-700">
            অথবা সরাসরি Google Sheet URL / ID দিন
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white/85 text-xs font-mono-num text-slate-900"
            />
            <button
              type="submit"
              disabled={connectingSheet || !sheetInput.trim()}
              className="vs-glossy-dark min-h-[44px] px-4 rounded-xl text-xs font-semibold disabled:opacity-50 shrink-0"
            >
              {connectingSheet ? 'সংযুক্ত হচ্ছে...' : 'সংযুক্ত করুন'}
            </button>
          </div>
        </form>

        {statusMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Sync Logs */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <h2 className="text-sm font-bold text-slate-900">সাম্প্রতিক সিঙ্ক লগ</h2>
          <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
            {syncLogs.slice(0, 15).map((log) => (
              <div key={log.recordId} className="py-2 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">{log.message}</p>
                  <p className="text-slate-500">
                    {log.action} · {log.targetTab}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-semibold inline-flex items-center gap-1 ${
                    log.status === 'success'
                      ? 'text-emerald-800'
                      : log.status === 'failed'
                        ? 'text-rose-700'
                        : 'text-amber-700'
                  }`}
                >
                  {log.status === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  {log.status === 'success' ? 'সফল' : log.status === 'failed' ? 'ব্যর্থ' : 'কিউ'}
                </span>
              </div>
            ))}
            {syncLogs.length === 0 && (
              <p className="py-4 text-xs text-slate-500">এখনো কোনো সিঙ্ক লগ নেই।</p>
            )}
          </div>
        </div>
      </section>

      {/* Right: CSV Export, Backup/Restore, PIN & PWA Install */}
      <section className="lg:col-span-5 space-y-5">
        {/* CSV Exports */}
        <div className="vs-glossy-card rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">CSV রিপোর্ট ডাউনলোড</h2>
          <p className="text-xs text-slate-500">
            পেমেন্ট CSV-তে ব্যাংকের ৪টি তথ্য (Bank Name, Holder, Transfer Type, Account No) অন্তর্ভুক্ত থাকে।
          </p>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => exportPaymentsCsv(payments)}
              className="vs-glossy-option w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-900 flex items-center justify-between"
            >
              <span>পেমেন্ট ও ব্যাংক বিস্তারিত CSV</span>
              <Download className="w-4 h-4 text-slate-600" />
            </button>

            <button
              type="button"
              onClick={() => exportMembersSummaryCsv(members, payments)}
              className="vs-glossy-option w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-900 flex items-center justify-between"
            >
              <span>সদস্যভিত্তিক মোট জমার CSV</span>
              <Download className="w-4 h-4 text-slate-600" />
            </button>

            <button
              type="button"
              onClick={() => exportInvestmentsAndTxCsv(investments, transactions)}
              className="vs-glossy-option w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-900 flex items-center justify-between"
            >
              <span>ইনভেস্টমেন্ট, লাভ ও ব্যয়ের CSV</span>
              <Download className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>

        {/* Backup & Restore (§7 & §9) */}
        <div className="vs-glossy-card rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900">পূর্ণ ব্যাকআপ ও রিস্টোর</h2>
          <p className="text-xs text-slate-500">
            নিয়মিত JSON ব্যাকআপ ফোনে সেভ রাখুন; প্রয়োজনে ব্যাকআপ থেকে সব হিসাব পুনরুদ্ধার করতে পারবেন।
          </p>

          <div className={`grid grid-cols-1 ${isOwner ? 'sm:grid-cols-2' : ''} gap-2.5`}>
            <button
              type="button"
              onClick={() =>
                exportFullBackupJson({
                  members,
                  payments,
                  investments,
                  transactions,
                  documents,
                })
              }
              className="vs-glossy-dark min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>ব্যাকআপ নিন</span>
            </button>

            {isOwner && (
              <label className="vs-glossy-option min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-slate-900 flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>ব্যাকআপ রিস্টোর</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreFilePick}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* Security & PWA */}
        <div className="vs-glossy-card rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-900" />
            <span>নিরাপত্তা ও মোবাইল অ্যাপ</span>
          </h2>

          {isOwner && isGoogleAuth && (
            <p className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3 leading-relaxed">
              আপনি Google অ্যাকাউন্টের মাধ্যমে নিরাপদে সাইন ইন করেছেন — কোনো অতিরিক্ত পাসওয়ার্ড বা পিনের প্রয়োজন নেই।
            </p>
          )}

          {isOwner && !isGoogleAuth && (
            <form onSubmit={handleUpdatePin} className="space-y-2">
              <label className="block text-xs text-slate-600">Super Admin PIN পরিবর্তন করুন</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="নতুন PIN (৪+ সংখ্যা)"
                  className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white/85 text-sm font-mono-num"
                />
                <button
                  type="submit"
                  className="vs-glossy-option-active min-h-[42px] px-4 rounded-xl text-xs font-semibold"
                >
                  বদলান
                </button>
              </div>
              {pinMsg && <p className="text-xs text-emerald-800">{pinMsg}</p>}
            </form>
          )}

          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onSignOut}
              className="vs-glossy-option min-h-[42px] px-3.5 rounded-xl text-rose-700 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>লগআউট</span>
            </button>
          </div>
        </div>
      </section>

      {canManageApk && (
        <section className="lg:col-span-12 min-w-0 vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-900 shrink-0" />
                <span>Android APK ও Firebase Hosting</span>
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {packageId} · ফ্রি Spark প্ল্যান (কার্ড ছাড়া) · GitHub Actions অটো APK বিল্ড
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0">
              <Globe
                className={`w-4 h-4 shrink-0 ${
                  isLiveFirebaseHost ? 'text-emerald-700' : 'text-amber-700'
                }`}
              />
              <span className={isLiveFirebaseHost ? 'text-emerald-900' : 'text-amber-900'}>
                {isLiveFirebaseHost
                  ? 'Firebase Hosting লাইভ ডোমেইনে চালু'
                  : 'প্রিভিউ ডোমেইন · প্রোডাকশনে হোস্ট করুন'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white/80 p-3.5 space-y-2">
              <div className="text-xs text-slate-500 font-semibold">
                Firebase Hosting URL · প্রজেক্ট {firebaseProjectId}
              </div>
              <div className="flex items-center justify-between gap-2 min-w-0">
                <code className="min-w-0 text-xs font-mono-num text-slate-900 truncate">
                  {hostingUrl}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyText('hostingUrl', hostingUrl)}
                  className="vs-glossy-option min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'hostingUrl' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>URL কপি</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-white/80 p-3.5 space-y-2">
              <div className="text-xs text-slate-500 font-semibold">
                Android Package ID · TWA মোড (Google লগইন সাপোর্টেড)
              </div>
              <div className="flex items-center justify-between gap-2 min-w-0">
                <code className="min-w-0 text-xs font-mono-num text-slate-900 truncate">
                  {packageId}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopyText('packageId', packageId)}
                  className="vs-glossy-option min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'packageId' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>ID কপি</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-xs text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-900">বিনামূল্যে .apk তৈরি ও সদস্যদের পাঠানোর ধাপ:</p>
            <p>
              ১. GitHub-এ কোড পুশ করে <span className="font-semibold">Firebase Hosting</span>-এ লাইভ করুন (Spark প্ল্যানে কোনো কার্ড লাগবে না)।
            </p>
            <p>
              ২. GitHub রিপোজিটরির <span className="font-semibold">Actions → Build IDS Android APK → Run workflow</span> চালালে সরাসরি ডাউনলোডযোগ্য <span className="font-mono-num">IDS-app-release.apk</span> তৈরি হবে।
            </p>
            <p>
              ৩. সেই <span className="font-mono-num">.apk</span> ফাইলটি শুধুমাত্র নির্বাচিত সদস্যদের WhatsApp বা ড্রাইভে পাঠিয়ে দিন — Play Store-এর প্রয়োজন হবে না।
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="sha256-input"
                className="text-xs font-semibold text-slate-800"
              >
                পূর্ণ-স্ক্রিন TWA ভেরিফিকেশন (GitHub Actions সামারির SHA-256 দিন)
              </label>
              <button
                type="button"
                onClick={() => handleCopyText('assetlinks', generatedAssetLinksJson)}
                className="vs-glossy-option-active min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copiedKey === 'assetlinks' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>JSON কপি হয়েছে</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>AssetLinks JSON কপি</span>
                  </>
                )}
              </button>
            </div>
            <input
              id="sha256-input"
              type="text"
              value={sha256Input}
              onChange={(e) => setSha256Input(e.target.value)}
              placeholder="উদাহরণ: AB:CD:EF:12:34:... (৩২ জোড়া হেক্স)"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num text-slate-900"
            />
            {sha256Input.trim().length > 0 && !isValidSha256 && (
              <p className="text-xs text-rose-700">
                সঠিক SHA-256 ফরম্যাট নয় — GitHub Actions সামারি থেকে কোলনসহ সম্পূর্ণ ৬৪-অক্ষরের SHA-256 পেস্ট করুন।
              </p>
            )}
            {isValidSha256 && (
              <p className="text-xs text-emerald-800">
                ভ্যালিড SHA-256! কপি করা JSON ফাইলটি হোস্টিংয়ে আপডেট করলে অ্যাপে ব্রাউজারের ঠিকানা বার আর দেখাবে না।
              </p>
            )}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
};

