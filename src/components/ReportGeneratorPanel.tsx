import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileImage,
  Download,
  Calendar,
  Briefcase,
  SlidersHorizontal,
  BarChart3,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  DEFAULT_CURRENT_MONTH,
  SOCIETY_START_MONTH,
  getSelectableMonths,
} from '../data/banks';
import { useLanguage } from '../contexts/LanguageContext';
import {
  PROJECT_TYPE_LABELS,
  buildReportDocument,
  exportReportCanvas,
  renderReportToCanvas,
  type ReportFilters,
  type ReportFormat,
  type ReportMode,
} from '../lib/reportRenderer';
import type {
  IncomeExpense,
  Investment,
  InvestmentProjectType,
  Member,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from '../types/ids';

interface ReportGeneratorPanelProps {
  members: Member[];
  payments: Payment[];
  investments: Investment[];
  transactions: IncomeExpense[];
  generatedByName: string;
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const ReportGeneratorPanel: React.FC<ReportGeneratorPanelProps> = ({
  members,
  payments,
  investments,
  transactions,
  generatedByName,
}) => {
  const { lang, tr, formatMonthFull } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoRef = useRef<HTMLImageElement | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);

  const [mode, setMode] = useState<ReportMode>('accounts');
  const [lastExportMsg, setLastExportMsg] = useState<string | null>(null);

  const selectableMonths = useMemo(
    () => getSelectableMonths(SOCIETY_START_MONTH, 6).reverse(),
    []
  );

  const latestPaymentDate = useMemo(() => {
    const dates = payments
      .map((p) => p.reflectDate || p.paymentDate)
      .filter(Boolean)
      .sort();
    return dates[dates.length - 1] || getTodayIso();
  }, [payments]);

  const [filters, setFilters] = useState<ReportFilters>(() => ({
    monthKey: DEFAULT_CURRENT_MONTH,
    dailyMode: 'single',
    date: getTodayIso(),
    fromDate: `${DEFAULT_CURRENT_MONTH}-01`,
    toDate: getTodayIso(),
    projectId: 'all',
    projectType: 'all',
    projectStatus: 'all',
    memberId: 'all',
    memberStatus: 'all',
    paymentStatus: 'all',
    paymentMethod: 'all',
    includeDeposits: true,
    includeInvestments: true,
    includeTransactions: true,
    includeMembersSummary: true,
    customTitle: '',
    customNote: '',
  }));

  // Load IDS logo once for canvas masthead
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      logoRef.current = img;
      setLogoLoaded(true);
    };
    img.onerror = () => {
      logoRef.current = null;
      setLogoLoaded(false);
    };
    img.src = '/assets/aistudio/IMG-20261209-WA0001_ce3c8589.jpg';
  }, []);

  const reportDoc = useMemo(
    () =>
      buildReportDocument(
        mode,
        filters,
        {
          members,
          payments,
          investments,
          transactions,
          generatedByName,
        },
        lang
      ),
    [mode, filters, members, payments, investments, transactions, generatedByName, lang]
  );

  // Re-render live preview canvas whenever report data, filters, language, or logo changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderReportToCanvas(canvas, reportDoc, logoLoaded ? logoRef.current : null);
  }, [reportDoc, logoLoaded]);

  const handleExport = (format: ReportFormat) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderReportToCanvas(canvas, reportDoc, logoLoaded ? logoRef.current : null);
    exportReportCanvas(canvas, reportDoc.filenameBase, format);
    const label = format === 'png' ? 'PNG' : 'JPG';
    setLastExportMsg(
      tr(
        `${reportDoc.filenameBase}.${format} (${label}) সফলভাবে ডাউনলোড হয়েছে।`,
        `${reportDoc.filenameBase}.${format} (${label}) downloaded successfully.`
      )
    );
    window.setTimeout(() => setLastExportMsg(null), 4000);
  };

  const modeButtons: Array<{
    id: ReportMode;
    bn: string;
    en: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'accounts', bn: 'অ্যাকাউন্টস (সার্বিক)', en: 'Accounts', icon: BarChart3 },
    { id: 'monthly', bn: 'মাসিক রিপোর্ট', en: 'Monthly', icon: Calendar },
    { id: 'daily', bn: 'দৈনিক / তারিখ', en: 'Daily / Range', icon: Clock },
    { id: 'project', bn: 'প্রজেক্ট ভিত্তিক', en: 'Project-wise', icon: Briefcase },
    { id: 'custom', bn: 'সকল শর্ত (Custom)', en: 'Custom Criteria', icon: SlidersHorizontal },
  ];

  const updateFilter = <K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="lg:col-span-12 space-y-5 min-w-0">
      {/* Header & Download Actions */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FileImage className="w-5 h-5 text-emerald-900 shrink-0" />
              <span>{tr('রিপোর্ট জেনারেটর (JPG / PNG)', 'Report Generator (JPG / PNG)')}</span>
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'অ্যাকাউন্টস, মাসিক, দৈনিক, প্রজেক্ট ভিত্তিক অথবা যেকোনো শর্ত নির্বাচন করে হাই-কোয়ালিটি ছবি (JPG / PNG) হিসেবে রিপোর্ট ডাউনলোড ও শেয়ার করুন।',
                'Generate and download crisp high-resolution JPG or PNG reports by accounts, month, day, project, or custom criteria.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleExport('png')}
              className="vs-glossy-option-active min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{tr('PNG ডাউনলোড', 'Download PNG')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('jpg')}
              className="vs-glossy-dark min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>{tr('JPG ডাউনলোড', 'Download JPG')}</span>
            </button>
          </div>
        </div>

        {lastExportMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-950 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{lastExportMsg}</span>
          </div>
        )}

        {/* Mode Selector */}
        <div className="vs-glossy-segment flex items-center gap-1.5 p-1.5 rounded-2xl overflow-x-auto">
          {modeButtons.map((btn) => {
            const Icon = btn.icon;
            const active = mode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setMode(btn.id)}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  active ? 'vs-glossy-option-active' : 'vs-glossy-option text-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tr(btn.bn, btn.en)}</span>
              </button>
            );
          })}
        </div>

        {/* Criteria Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {/* Monthly selector */}
          {mode === 'monthly' && (
            <>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('মাস নির্বাচন করুন', 'Select Month')}</span>
                <select
                  value={filters.monthKey}
                  onChange={(e) => updateFilter('monthKey', e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  {selectableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatMonthFull(ym)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('সদস্যের অবস্থা', 'Member Status')}</span>
                <select
                  value={filters.memberStatus}
                  onChange={(e) =>
                    updateFilter('memberStatus', e.target.value as ReportFilters['memberStatus'])
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল (Paid + Due)', 'All (Paid + Due)')}</option>
                  <option value="paid">{tr('শুধু পরিশোধিত (Paid)', 'Paid Only')}</option>
                  <option value="due">{tr('শুধু বাকি (DUE)', 'Due Only')}</option>
                  <option value="pending">{tr('শুধু অপেক্ষমাণ (Pending)', 'Pending Only')}</option>
                </select>
              </label>
            </>
          )}

          {/* Daily / Range selectors */}
          {mode === 'daily' && (
            <>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('তারিখের ধরন', 'Date Mode')}</span>
                <select
                  value={filters.dailyMode}
                  onChange={(e) =>
                    updateFilter('dailyMode', e.target.value as ReportFilters['dailyMode'])
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="single">{tr('একক দিন (Daily)', 'Single Day')}</option>
                  <option value="range">{tr('তারিখ থেকে তারিখ (Range)', 'Date Range')}</option>
                </select>
              </label>

              {filters.dailyMode === 'single' ? (
                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">{tr('তারিখ', 'Date')}</span>
                    <button
                      type="button"
                      onClick={() => updateFilter('date', latestPaymentDate)}
                      className="text-[11px] font-semibold text-emerald-800 hover:underline"
                    >
                      {tr('সর্বশেষ এন্ট্রি', 'Latest Entry')}
                    </button>
                  </div>
                  <input
                    type="date"
                    value={filters.date}
                    onChange={(e) => updateFilter('date', e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                  />
                </div>
              ) : (
                <>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">{tr('শুরু তারিখ', 'From Date')}</span>
                    <input
                      type="date"
                      value={filters.fromDate}
                      onChange={(e) => updateFilter('fromDate', e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-semibold text-slate-700">{tr('শেষ তারিখ', 'To Date')}</span>
                    <input
                      type="date"
                      value={filters.toDate}
                      onChange={(e) => updateFilter('toDate', e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                    />
                  </label>
                </>
              )}
            </>
          )}

          {/* Project selectors */}
          {(mode === 'project' || mode === 'custom') && (
            <>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('প্রজেক্ট / বিনিয়োগ', 'Project')}</span>
                <select
                  value={filters.projectId}
                  onChange={(e) => updateFilter('projectId', e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল প্রজেক্ট', 'All Projects')}</option>
                  {investments.map((inv) => (
                    <option key={inv.recordId} value={inv.recordId}>
                      {inv.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('ক্যাটাগরি', 'Category')}</span>
                <select
                  value={filters.projectType}
                  onChange={(e) =>
                    updateFilter(
                      'projectType',
                      e.target.value as 'all' | InvestmentProjectType
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল ক্যাটাগরি', 'All Categories')}</option>
                  {(Object.keys(PROJECT_TYPE_LABELS) as InvestmentProjectType[]).map((pt) => (
                    <option key={pt} value={pt}>
                      {PROJECT_TYPE_LABELS[pt][lang]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('প্রজেক্ট অবস্থা', 'Project Status')}</span>
                <select
                  value={filters.projectStatus}
                  onChange={(e) =>
                    updateFilter(
                      'projectStatus',
                      e.target.value as ReportFilters['projectStatus']
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল (চলমান + ক্লোজড)', 'All Status')}</option>
                  <option value="DUE">{tr('চলমান (DUE)', 'Active (DUE)')}</option>
                  <option value="Paid">{tr('ক্লোজড (Paid)', 'Closed (Paid)')}</option>
                </select>
              </label>
            </>
          )}

          {/* Member selector (monthly / daily / custom) */}
          {(mode === 'monthly' || mode === 'daily' || mode === 'custom') && (
            <label className="space-y-1 text-xs">
              <span className="font-semibold text-slate-700">{tr('সদস্য', 'Member')}</span>
              <select
                value={filters.memberId}
                onChange={(e) => updateFilter('memberId', e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
              >
                <option value="all">{tr('সকল সদস্য', 'All Members')}</option>
                {members.map((m) => (
                  <option key={m.recordId} value={m.recordId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Custom date range */}
          {mode === 'custom' && (
            <>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('শুরু তারিখ', 'From Date')}</span>
                <input
                  type="date"
                  value={filters.fromDate}
                  onChange={(e) => updateFilter('fromDate', e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('শেষ তারিখ', 'To Date')}</span>
                <input
                  type="date"
                  value={filters.toDate}
                  onChange={(e) => updateFilter('toDate', e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                />
              </label>
            </>
          )}

          {/* Payment status & method (all except pure project) */}
          {mode !== 'project' && (
            <>
              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('পেমেন্ট অবস্থা', 'Payment Status')}</span>
                <select
                  value={filters.paymentStatus}
                  onChange={(e) =>
                    updateFilter('paymentStatus', e.target.value as 'all' | PaymentStatus)
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল অবস্থা', 'All Status')}</option>
                  <option value="active">{tr('অনুমোদিত (Approved)', 'Approved')}</option>
                  <option value="pending_approval">{tr('অপেক্ষমাণ (Pending)', 'Pending')}</option>
                  <option value="rejected">{tr('প্রত্যাখ্যাত (Rejected)', 'Rejected')}</option>
                  <option value="cancelled">{tr('বাতিল (Cancelled)', 'Cancelled')}</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-semibold text-slate-700">{tr('পেমেন্ট মাধ্যম', 'Payment Method')}</span>
                <select
                  value={filters.paymentMethod}
                  onChange={(e) =>
                    updateFilter('paymentMethod', e.target.value as 'all' | PaymentMethod)
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-900"
                >
                  <option value="all">{tr('সকল মাধ্যম', 'All Methods')}</option>
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Bank">Bank</option>
                  <option value="Cash">Cash</option>
                </select>
              </label>
            </>
          )}

          {/* Custom Title & Note */}
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="font-semibold text-slate-700">
              {tr('কাস্টম শিরোনাম (ঐচ্ছিক)', 'Custom Report Title (Optional)')}
            </span>
            <input
              type="text"
              maxLength={80}
              value={filters.customTitle}
              onChange={(e) => updateFilter('customTitle', e.target.value)}
              placeholder={tr('যেমন: বিশেষ সাধারণ সভার হিসাব প্রতিবেদন', 'e.g., Special General Meeting Report')}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </label>

          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="font-semibold text-slate-700">
              {tr('রিপোর্টে নোট / মন্তব্য (ঐচ্ছিক)', 'Note / Remarks on Report (Optional)')}
            </span>
            <input
              type="text"
              maxLength={140}
              value={filters.customNote}
              onChange={(e) => updateFilter('customNote', e.target.value)}
              placeholder={tr('যেমন: সকল সদস্যের অবগতির জন্য প্রকাশিত', 'e.g., Published for all society members')}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
            />
          </label>
        </div>

        {/* Section checkboxes for Custom Mode */}
        {mode === 'custom' && (
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-200/70 text-xs font-semibold text-slate-700">
            <span className="text-slate-500">{tr('রিপোর্টে যুক্ত করুন:', 'Include sections:')}</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.includeMembersSummary}
                onChange={(e) => updateFilter('includeMembersSummary', e.target.checked)}
                className="accent-emerald-700 w-4 h-4"
              />
              <span>{tr('সদস্য সারসংক্ষেপ', 'Members')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.includeDeposits}
                onChange={(e) => updateFilter('includeDeposits', e.target.checked)}
                className="accent-emerald-700 w-4 h-4"
              />
              <span>{tr('জমা / পেমেন্ট', 'Deposits')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.includeInvestments}
                onChange={(e) => updateFilter('includeInvestments', e.target.checked)}
                className="accent-emerald-700 w-4 h-4"
              />
              <span>{tr('বিনিয়োগ / প্রজেক্ট', 'Investments')}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.includeTransactions}
                onChange={(e) => updateFilter('includeTransactions', e.target.checked)}
                className="accent-emerald-700 w-4 h-4"
              />
              <span>{tr('লাভ ও ব্যয়', 'Profit & Expense')}</span>
            </label>
          </div>
        )}
      </section>

      {/* Live Preview Canvas Card */}
      <section className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            {tr('রিপোর্ট প্রিভিউ (ঠিক এই ছবিটি ডাউনলোড হবে)', 'Live Report Preview (Exact Export Image)')}
          </h2>
          <span className="text-[11px] font-medium text-slate-500 font-mono-num">
            2160px HD · {reportDoc.filenameBase}.png / .jpg
          </span>
        </div>

        <div className="w-full overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-2 sm:p-3">
          <canvas
            ref={canvasRef}
            className="mx-auto block rounded-lg shadow-sm max-w-full h-auto"
          />
        </div>
      </section>
    </div>
  );
};
