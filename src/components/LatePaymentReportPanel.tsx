import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Search,
} from 'lucide-react';
import {
  formatDateBn,
  formatMonthShortBn,
  formatTaka,
  toBanglaDigits,
} from '../data/banks';
import { useLanguage } from '../contexts/LanguageContext';
import { analyzeLatePayments, type LatePaymentKind } from '../lib/latePayments';
import {
  exportReportCanvas,
  renderReportToCanvas,
  type ReportDocument,
  type ReportFormat,
} from '../lib/reportRenderer';
import type { Member, Payment } from '../types/ids';

interface LatePaymentReportPanelProps {
  members: Member[];
  payments: Payment[];
  generatedByName: string;
}

export const LatePaymentReportPanel: React.FC<LatePaymentReportPanelProps> = ({
  members,
  payments,
  generatedByName,
}) => {
  const { lang, tr } = useLanguage();
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [kindFilter, setKindFilter] = useState<'all' | LatePaymentKind>('all');
  const [search, setSearch] = useState('');
  const [exportingFormat, setExportingFormat] = useState<ReportFormat | null>(null);

  const analysis = useMemo(() => analyzeLatePayments(members, payments), [members, payments]);

  const availableYears = useMemo(() => {
    const set = new Set<string>(['2024', '2025', '2026']);
    for (const e of analysis.entries) {
      if (/^\d{4}$/.test(e.monthKey.slice(0, 4))) set.add(e.monthKey.slice(0, 4));
      if (/^\d{4}$/.test(e.paidDate.slice(0, 4))) set.add(e.paidDate.slice(0, 4));
    }
    return Array.from(set).sort();
  }, [analysis.entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analysis.entries.filter((e) => {
      if (memberFilter !== 'all' && e.memberId !== memberFilter) return false;
      if (yearFilter !== 'all' && !e.monthKey.startsWith(yearFilter)) return false;
      if (kindFilter !== 'all' && e.kind !== kindFilter) return false;
      if (q) {
        const hay = `${e.memberName} ${e.paymentId} ${e.monthKey} ${e.paidDate} ${e.method} ${e.transactionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [analysis.entries, memberFilter, yearFilter, kindFilter, search]);

  const filteredSummary = useMemo(() => {
    const lateCounts = new Map<string, { cross: number; after15: number; maxDays: number; latest: string }>();
    for (const e of filteredEntries) {
      const cur = lateCounts.get(e.memberId) || { cross: 0, after15: 0, maxDays: 0, latest: '' };
      if (e.kind === 'cross_month') cur.cross += 1;
      else cur.after15 += 1;
      if (e.daysLate > cur.maxDays) cur.maxDays = e.daysLate;
      if (!cur.latest || e.paidDate > cur.latest) cur.latest = e.paidDate;
      lateCounts.set(e.memberId, cur);
    }

    const q = search.trim().toLowerCase();
    return analysis.memberStats
      .filter((m) => {
        if (memberFilter !== 'all' && m.memberId !== memberFilter) return false;
        if (q && !m.memberName.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((m) => {
        const filtered = lateCounts.get(m.memberId) || {
          cross: 0,
          after15: 0,
          maxDays: 0,
          latest: '',
        };
        const hasActiveFilter = yearFilter !== 'all' || kindFilter !== 'all';
        const cross = hasActiveFilter ? filtered.cross : m.crossMonthLate;
        const after15 = hasActiveFilter ? filtered.after15 : m.after15thLate;
        return {
          ...m,
          shownLate: cross + after15,
          shownCross: cross,
          shownAfter15: after15,
          shownMaxDays: hasActiveFilter ? filtered.maxDays : m.maxDaysLate,
          shownLatest: hasActiveFilter ? filtered.latest : m.latestLateDate,
        };
      })
      .sort((a, b) => {
        if (b.shownLate !== a.shownLate) return b.shownLate - a.shownLate;
        return a.memberName.localeCompare(b.memberName);
      });
  }, [analysis.memberStats, filteredEntries, memberFilter, yearFilter, kindFilter, search]);

  const handleExportImage = async (format: ReportFormat) => {
    setExportingFormat(format);
    try {
      const nowLabel = new Date().toLocaleString(lang === 'en' ? 'en-GB' : 'bn-BD', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      const criteriaParts: string[] = [];
      if (yearFilter !== 'all') criteriaParts.push(`বছর: ${toBanglaDigits(yearFilter)}`);
      if (memberFilter !== 'all') {
        const m = members.find((x) => x.recordId === memberFilter);
        if (m) criteriaParts.push(`সদস্য: ${m.name}`);
      }
      if (kindFilter === 'cross_month') criteriaParts.push('ধরন: অন্য মাসে পরিশোধ');
      else if (kindFilter === 'after_15th') criteriaParts.push('ধরন: ১৫ তারিখের পর');
      else criteriaParts.push('ধরন: সব বিলম্বিত পেমেন্ট');

      const doc: ReportDocument = {
        lang,
        title:
          lang === 'en'
            ? 'IDS Late Monthly Payment Report'
            : 'IDS বিলম্বিত (লেট) মাসিক পেমেন্ট রিপোর্ট',
        subtitle:
          lang === 'en'
            ? 'All members are kindly requested to pay monthly deposits within the 15th of every month.'
            : 'প্রতি মাসের পেমেন্ট প্রতি মাসের ১৫ তারিখের মধ্যে পরিশোধ করার জন্য সকল সদস্যের প্রতি বিনীত অনুরোধ রইল।',
        criteriaLine: criteriaParts.join(' · '),
        generatedAtLabel: nowLabel,
        preparedByLabel: `${lang === 'en' ? 'Prepared by' : 'প্রস্তুতকারী'}: ${generatedByName}`,
        kpis: [
          {
            label: lang === 'en' ? 'Total Late Months' : 'মোট লেট মাস',
            value: lang === 'en' ? String(filteredEntries.length) : `${toBanglaDigits(filteredEntries.length)} টি`,
            accent: 'rose',
          },
          {
            label: lang === 'en' ? 'Members With Late Pay' : 'লেট করা সদস্য',
            value:
              lang === 'en'
                ? String(filteredSummary.filter((x) => x.shownLate > 0).length)
                : `${toBanglaDigits(filteredSummary.filter((x) => x.shownLate > 0).length)} জন`,
            accent: 'amber',
          },
          {
            label: lang === 'en' ? 'Cross-Month Late' : 'অন্য মাসে পরিশোধ',
            value:
              lang === 'en'
                ? String(filteredEntries.filter((e) => e.kind === 'cross_month').length)
                : `${toBanglaDigits(filteredEntries.filter((e) => e.kind === 'cross_month').length)} টি`,
            accent: 'indigo',
          },
          {
            label: lang === 'en' ? 'After 15th (Same Month)' : '১৫ তারিখের পর',
            value:
              lang === 'en'
                ? String(filteredEntries.filter((e) => e.kind === 'after_15th').length)
                : `${toBanglaDigits(filteredEntries.filter((e) => e.kind === 'after_15th').length)} টি`,
            accent: 'sky',
          },
        ],
        sections: [
          {
            title:
              lang === 'en'
                ? 'Member-wise Late Payment Summary'
                : 'সদস্যভিত্তিক লেট পেমেন্ট সারসংক্ষেপ',
            columns: [
              { label: lang === 'en' ? 'Member Name' : 'সদস্যের নাম', widthRatio: 0.34 },
              { label: lang === 'en' ? 'Total Late' : 'মোট লেট', widthRatio: 0.14, align: 'center' },
              { label: lang === 'en' ? 'Next Month' : 'পরের মাসে', widthRatio: 0.16, align: 'center' },
              { label: lang === 'en' ? 'After 15th' : '১৫-এর পর', widthRatio: 0.16, align: 'center' },
              { label: lang === 'en' ? 'Max Delay' : 'সর্বোচ্চ বিলম্ব', widthRatio: 0.2, align: 'right' },
            ],
            rows: filteredSummary.map((s) => [
              { text: s.memberName, tone: 'bold' },
              {
                text: s.shownLate > 0 ? `${toBanglaDigits(s.shownLate)} মাস` : 'সময়মতো',
                tone: s.shownLate > 0 ? 'rose' : 'emerald',
              },
              { text: toBanglaDigits(s.shownCross), tone: s.shownCross > 0 ? 'amber' : 'muted' },
              { text: toBanglaDigits(s.shownAfter15), tone: s.shownAfter15 > 0 ? 'sky' : 'muted' },
              {
                text: s.shownMaxDays > 0 ? `${toBanglaDigits(s.shownMaxDays)} দিন` : '—',
                tone: s.shownMaxDays > 0 ? 'default' : 'muted',
              },
            ]),
            emptyText: lang === 'en' ? 'No member records found.' : 'কোনো সদস্যের তথ্য নেই।',
          },
          {
            title:
              lang === 'en'
                ? 'Detailed Late Payment Entries'
                : 'বিস্তারিত লেট পেমেন্ট তালিকা',
            columns: [
              { label: lang === 'en' ? 'Member' : 'সদস্য', widthRatio: 0.24 },
              { label: lang === 'en' ? 'Month' : 'মাস', widthRatio: 0.16 },
              { label: lang === 'en' ? 'Paid Date' : 'পরিশোধের তারিখ', widthRatio: 0.18 },
              { label: lang === 'en' ? 'Delay' : 'বিলম্ব', widthRatio: 0.13, align: 'center' },
              { label: lang === 'en' ? 'Type' : 'ধরন', widthRatio: 0.16, align: 'center' },
              { label: lang === 'en' ? 'Amount' : 'পরিমাণ', widthRatio: 0.13, align: 'right' },
            ],
            rows: filteredEntries.slice(0, 60).map((e) => [
              { text: e.memberName, tone: 'bold' },
              { text: formatMonthShortBn(e.monthKey) },
              { text: formatDateBn(e.paidDate) },
              { text: `${toBanglaDigits(e.daysLate)} দিন`, tone: 'rose' },
              {
                text: e.kind === 'cross_month' ? 'পরের মাসে' : '১৫-এর পর',
                tone: e.kind === 'cross_month' ? 'amber' : 'sky',
              },
              { text: formatTaka(e.perMonthAmount), tone: 'bold' },
            ]),
            emptyText:
              lang === 'en'
                ? 'No late payments found for selected criteria.'
                : 'নির্বাচিত ফিল্টারে কোনো লেট পেমেন্ট পাওয়া যায়নি।',
          },
        ],
        noteText: analysis.hasSkippedHistoricalBulk
          ? 'নোট: প্রারম্ভিক একত্রিত হিসাব (IDS-HIST) লেট গণনা থেকে বাদ রাখা হয়েছে। শুধুমাত্র নির্ধারিত তারিখযুক্ত মাসিক পেমেন্টগুলো এখানে গণনা করা হয়েছে।'
          : undefined,
        filenameBase: `ids_late_payment_report_${new Date().toISOString().slice(0, 10)}`,
      };

      const canvas = document.createElement('canvas');
      await renderReportToCanvas(canvas, doc);
      exportReportCanvas(canvas, doc.filenameBase, format);
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="lg:col-span-12 space-y-5">
      {/* Deadline Request Notice */}
      <section className="rounded-2xl border border-amber-300/90 bg-gradient-to-r from-amber-50 via-amber-50/90 to-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <CalendarClock className="w-6 h-6 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h1 className="text-base sm:text-lg font-bold text-amber-950">
              {tr('বিলম্বিত (লেট) মাসিক পেমেন্ট রিপোর্ট', 'Late Monthly Payment Report')}
            </h1>
            <p className="text-xs sm:text-sm text-amber-900 leading-relaxed font-medium">
              {tr(
                'সকল সম্মানিত সদস্যের প্রতি প্রতি মাসের মাসিক পেমেন্ট প্রতি মাসের ১৫ তারিখের মধ্যে পরিশোধ করার জন্য বিনীত অনুরোধ করা হচ্ছে।',
                'All members are kindly requested to submit their monthly deposit within the 15th of every month.'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleExportImage('png')}
            className="vs-glossy-option-active min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingFormat === 'png' ? tr('তৈরি হচ্ছে...', 'Exporting...') : 'PNG'}</span>
          </button>
          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleExportImage('jpg')}
            className="vs-glossy-dark min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingFormat === 'jpg' ? tr('তৈরি হচ্ছে...', 'Exporting...') : 'JPG'}</span>
          </button>
        </div>
      </section>

      {/* Summary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {tr('মোট লেট মাস', 'Total Late Months')}
          </p>
          <p className="text-2xl font-extrabold text-rose-800 font-mono-num">
            {toBanglaDigits(analysis.totals.totalLateMonths)} টি
          </p>
          <p className="text-[11px] text-slate-500">
            {tr(
              `মোট ${toBanglaDigits(analysis.totals.totalDatedMonths)}টি তারিখযুক্ত মাসের মধ্যে`,
              `Out of ${analysis.totals.totalDatedMonths} dated months`
            )}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {tr('লেট করা সদস্য', 'Members With Late Pay')}
          </p>
          <p className="text-2xl font-extrabold text-amber-800 font-mono-num">
            {toBanglaDigits(analysis.totals.membersWithLate)} জন
          </p>
          <p className="text-[11px] text-slate-500">
            {tr(
              `মোট ${toBanglaDigits(members.length)} জন সদস্যের মধ্যে`,
              `Out of ${members.length} members`
            )}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {tr('অন্য মাসে পরিশোধ (Cross-month)', 'Paid in Another Month')}
          </p>
          <p className="text-2xl font-extrabold text-indigo-900 font-mono-num">
            {toBanglaDigits(analysis.totals.crossMonthCount)} টি
          </p>
          <p className="text-[11px] text-slate-500">
            {tr('এক মাসের জমা পরের মাসে', 'Month paid after month-end')}
          </p>
        </div>

        <div className="vs-glossy-card rounded-2xl p-4 sm:p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">
            {tr('১৫ তারিখের পর (একই মাসে)', 'After 15th (Same Month)')}
          </p>
          <p className="text-2xl font-extrabold text-sky-900 font-mono-num">
            {toBanglaDigits(analysis.totals.after15thCount)} টি
          </p>
          <p className="text-[11px] text-slate-500">
            {tr('সময়মতো পরিশোধ: ' + toBanglaDigits(analysis.totals.onTimeMonths) + 'টি', `On time: ${analysis.totals.onTimeMonths}`)}
          </p>
        </div>
      </section>

      {analysis.hasSkippedHistoricalBulk && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex items-start gap-2 text-xs text-slate-600">
          <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <span>
            {tr(
              'নোট: প্রারম্ভিক একত্রিত হিসাব (IDS-HIST) লেট গণনা থেকে বাদ রাখা হয়েছে। ২০২৪ অক্টোবর – ২০২৬ নভেম্বর পর্যন্ত কে কোন তারিখে জমা দিয়েছেন তা যুক্ত করতে Google Sheet-এর "Monthly Invest" ট্যাবটি CSV হিসেবে পাঠান।',
              'Note: Consolidated historical opening balances (IDS-HIST) are excluded from late-payment counts. To track individual Oct 2024 – Nov 2026 deposit dates, export and share the "Monthly Invest" tab CSV from Google Sheets.'
            )}
          </span>
        </div>
      )}

      {/* Filters */}
      <section className="vs-glossy-card rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('সদস্যের নাম, মাস, তারিখ বা TrxID খুঁজুন...', 'Search member, month, date, or TrxID...')}
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-900 focus:bg-white"
          />
        </div>

        <select
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
          className="vs-glossy-select min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-800"
        >
          <option value="all">{tr('সব সদস্য', 'All Members')}</option>
          {members.map((m) => (
            <option key={m.recordId} value={m.recordId}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="vs-glossy-select min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-800"
        >
          <option value="all">{tr('সব বছর', 'All Years')}</option>
          {availableYears.map((yr) => (
            <option key={yr} value={yr}>
              {toBanglaDigits(yr)}
            </option>
          ))}
        </select>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | LatePaymentKind)}
          className="vs-glossy-select min-h-[42px] px-3 rounded-xl text-xs font-semibold text-slate-800"
        >
          <option value="all">{tr('সব লেট পেমেন্ট', 'All Late Types')}</option>
          <option value="cross_month">{tr('অন্য মাসে পরিশোধ', 'Paid in Another Month')}</option>
          <option value="after_15th">{tr('১৫ তারিখের পর', 'After 15th (Same Month)')}</option>
        </select>
      </section>

      {/* Member-wise Summary Table */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            {tr('নাম অনুযায়ী বিলম্বিত (লেট) মাসের হিসাব', 'Member-wise Late Months Summary')}
          </h2>
          <span className="text-xs text-slate-500 font-mono-num">
            {toBanglaDigits(filteredSummary.length)} জন
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-3">#</th>
                <th className="py-3 px-3">{tr('সদস্যের নাম', 'Member Name')}</th>
                <th className="py-3 px-3 text-center">{tr('মোট লেট মাস', 'Total Late')}</th>
                <th className="py-3 px-3 text-center">{tr('পরের মাসে পরিশোধ', 'Next Month')}</th>
                <th className="py-3 px-3 text-center">{tr('১৫ তারিখের পর', 'After 15th')}</th>
                <th className="py-3 px-3 text-center">{tr('সময়মতো মাস', 'On Time')}</th>
                <th className="py-3 px-3 text-right">{tr('সর্বোচ্চ বিলম্ব', 'Max Delay')}</th>
                <th className="py-3 px-3 text-right">{tr('সর্বশেষ লেট তারিখ', 'Latest Late Date')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSummary.map((s, idx) => (
                <tr key={s.memberId} className={s.shownLate > 0 ? 'bg-rose-50/25' : ''}>
                  <td className="py-3 px-3 font-mono-num text-slate-500">
                    {toBanglaDigits(idx + 1)}
                  </td>
                  <td className="py-3 px-3 font-bold text-slate-900">{s.memberName}</td>
                  <td className="py-3 px-3 text-center">
                    {s.shownLate > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 px-2.5 py-0.5 font-bold font-mono-num">
                        <AlertCircle className="w-3 h-3" />
                        {toBanglaDigits(s.shownLate)} মাস
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        {tr('সময়মতো', 'On time')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-num font-semibold text-amber-800">
                    {s.shownCross > 0 ? `${toBanglaDigits(s.shownCross)} টি` : '—'}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-num font-semibold text-sky-800">
                    {s.shownAfter15 > 0 ? `${toBanglaDigits(s.shownAfter15)} টি` : '—'}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-num text-emerald-800 font-semibold">
                    {toBanglaDigits(s.onTimeMonths)} টি
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-800">
                    {s.shownMaxDays > 0 ? `${toBanglaDigits(s.shownMaxDays)} দিন` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-slate-600">
                    {s.shownLatest ? formatDateBn(s.shownLatest) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Detailed Late Payment Entries */}
      <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            {tr('বিস্তারিত লেট পেমেন্ট তালিকা (মাস ও তারিখ অনুযায়ী)', 'Detailed Late Payment Log')}
          </h2>
          <span className="text-xs text-slate-500 font-mono-num">
            {toBanglaDigits(filteredEntries.length)} টি
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto" />
            <p className="text-sm font-bold text-emerald-950">
              {tr('নির্বাচিত ফিল্টারে কোনো লেট পেমেন্ট নেই', 'No late payments found')}
            </p>
            <p className="text-xs text-emerald-800">
              {tr(
                'সকল সদস্য প্রতি মাসের ১৫ তারিখের মধ্যে পরিশোধ করেছেন অথবা এখনো কোনো তারিখযুক্ত লেট রেকর্ড নেই।',
                'All dated monthly deposits were submitted on time.'
              )}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">{tr('সদস্যের নাম', 'Member')}</th>
                    <th className="py-3 px-3">{tr('যে মাসের জমা', 'Month Owed')}</th>
                    <th className="py-3 px-3">{tr('শেষ তারিখ (১৫)', 'Deadline')}</th>
                    <th className="py-3 px-3">{tr('পরিশোধের তারিখ', 'Paid Date')}</th>
                    <th className="py-3 px-3 text-center">{tr('বিলম্ব', 'Delay')}</th>
                    <th className="py-3 px-3 text-center">{tr('ধরন', 'Type')}</th>
                    <th className="py-3 px-3">{tr('মাধ্যম', 'Method')}</th>
                    <th className="py-3 px-3 text-right">{tr('পরিমাণ', 'Amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((e, idx) => (
                    <tr key={e.key} className="hover:bg-rose-50/30">
                      <td className="py-3 px-3 font-mono-num text-slate-500">
                        {toBanglaDigits(idx + 1)}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        <div>{e.memberName}</div>
                        <div className="text-[11px] font-mono-num font-normal text-slate-500">
                          {e.paymentId}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {formatMonthShortBn(e.monthKey)}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-600 whitespace-nowrap">
                        {formatDateBn(e.dueDate)}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-rose-800 whitespace-nowrap">
                        {formatDateBn(e.paidDate)}
                      </td>
                      <td className="py-3 px-3 text-center font-mono-num font-bold text-rose-700 whitespace-nowrap">
                        {toBanglaDigits(e.daysLate)} দিন
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {e.kind === 'cross_month' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 font-semibold">
                            <Clock className="w-3 h-3" /> অন্য মাসে
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 text-sky-900 px-2.5 py-0.5 font-semibold">
                            <Clock className="w-3 h-3" /> ১৫-এর পর
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{e.method}</td>
                      <td className="py-3 px-3 text-right font-mono-num font-bold text-slate-950 whitespace-nowrap">
                        {formatTaka(e.perMonthAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white overflow-hidden">
              {filteredEntries.map((e) => (
                <div key={e.key} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{e.memberName}</p>
                      <p className="text-slate-600">
                        মাস: <strong className="text-slate-900">{formatMonthShortBn(e.monthKey)}</strong>
                      </p>
                    </div>
                    <span className="font-mono-num font-extrabold text-rose-700 whitespace-nowrap">
                      {toBanglaDigits(e.daysLate)} দিন লেট
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>
                      শেষ তারিখ {formatDateBn(e.dueDate)} → পরিশোধ{' '}
                      <strong className="text-rose-800">{formatDateBn(e.paidDate)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                        e.kind === 'cross_month'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-sky-100 text-sky-900'
                      }`}
                    >
                      {e.kind === 'cross_month' ? 'অন্য মাসে পরিশোধ' : '১৫ তারিখের পর'}
                    </span>
                    <span className="font-mono-num font-bold text-slate-900">
                      {formatTaka(e.perMonthAmount)} · {e.method}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
