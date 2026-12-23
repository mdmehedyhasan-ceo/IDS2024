import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp, X } from 'lucide-react';
import {
  DEFAULT_CURRENT_MONTH,
  MONTHLY_FEE_TAKA,
  SOCIETY_START_MONTH,
  formatMonthFullBn,
  formatTaka,
  generateMonthRange,
  toBanglaDigits,
} from '../data/banks';
import { SHEET_HIST_END_MONTH, SHEET_MONTHLY_REF_MAP } from '../data/sheetMonthlyRef';
import { isBulkHistoricalOpeningPayment } from '../lib/latePayments';
import type { Member, Payment } from '../types/ids';

interface CollectionTrendChartProps {
  members: Member[];
  payments: Payment[];
  isApprover: boolean;
  publicMonthlyTotals?: Record<string, number> | null;
}

type ChartMode = 'cumulative' | 'monthly';
type RangeFilter = '6m' | '12m' | 'all';

interface MonthlyTrendPoint {
  ym: string;
  shortLabel: string;
  fullLabel: string;
  monthlyDeposit: number;
  entryFee: number;
  monthTotal: number;
  cumulativeTotal: number;
  pendingAmount: number;
  paidCount: number;
}

const YM_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const BN_COMPACT_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রি',
  'মে',
  'জুন',
  'জুলা',
  'আগ',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
];

function formatCompactMonthTick(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!yStr || !m || m < 1 || m > 12) return ym;
  return `${BN_COMPACT_MONTHS[m - 1]} ${toBanglaDigits(yStr.slice(-2))}`;
}

function formatCompactTakaTick(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '৳০';
  const abs = Math.abs(value);
  const prefix = value < 0 ? '-' : '';
  if (abs >= 100000) {
    const lakh = abs / 100000;
    const str = Number.isInteger(lakh) ? String(lakh) : lakh.toFixed(1).replace(/\.0$/, '');
    return `${prefix}৳${toBanglaDigits(str)}ল`;
  }
  if (abs >= 1000) {
    const k = Math.round(abs / 1000);
    return `${prefix}৳${toBanglaDigits(k)}হা`;
  }
  return `${prefix}৳${toBanglaDigits(Math.round(abs))}`;
}

interface CustomTooltipPayloadItem {
  payload?: MonthlyTrendPoint;
}

interface CustomTrendTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<CustomTooltipPayloadItem>;
  memberCount: number;
  isApprover: boolean;
}

const CustomTrendTooltip: React.FC<CustomTrendTooltipProps> = ({
  active,
  payload,
  memberCount,
  isApprover,
}) => {
  const point = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!point) return null;

  return (
    <div className="rounded-xl border border-emerald-200/80 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs text-slate-800 space-y-1.5 min-w-[200px]">
      <p className="font-bold text-slate-950 border-b border-slate-100 pb-1">
        {point.fullLabel}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">ক্রমবর্ধমান তহবিল</span>
        <span className="font-bold text-emerald-900 font-mono-num">
          {formatTaka(point.cumulativeTotal)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">মাসিক জমা</span>
        <span className="font-semibold text-slate-900 font-mono-num">
          {formatTaka(point.monthlyDeposit)}
        </span>
      </div>
      {point.entryFee > 0 && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">ভর্তি ফি</span>
          <span className="font-semibold text-slate-900 font-mono-num">
            {formatTaka(point.entryFee)}
          </span>
        </div>
      )}
      {isApprover && (
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-500">জমাদানকারী</span>
          <span className="font-semibold text-slate-900 font-mono-num">
            {toBanglaDigits(point.paidCount)}/{toBanglaDigits(memberCount)} জন
          </span>
        </div>
      )}
      {isApprover && point.pendingAmount > 0 && (
        <div className="flex items-center justify-between gap-4 text-amber-800">
          <span>অপেক্ষমাণ জমা</span>
          <span className="font-semibold font-mono-num">
            {formatTaka(point.pendingAmount)}
          </span>
        </div>
      )}
    </div>
  );
};

export const CollectionTrendChart: React.FC<CollectionTrendChartProps> = ({
  members,
  payments,
  isApprover,
  publicMonthlyTotals,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('cumulative');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [selectedYm, setSelectedYm] = useState<string | null>(null);

  const useAggregateTotals =
    !isApprover &&
    Boolean(publicMonthlyTotals && Object.keys(publicMonthlyTotals).length > 0);

  const series = useMemo<MonthlyTrendPoint[]>(() => {
    const activePayments = payments.filter((p) => p.status === 'active');
    const pendingPayments = payments.filter((p) => p.status === 'pending_approval');

    const candidateMonths: string[] = [SOCIETY_START_MONTH, DEFAULT_CURRENT_MONTH];
    for (const m of members) {
      if (m.joinMonth && YM_REGEX.test(m.joinMonth)) {
        candidateMonths.push(m.joinMonth);
      }
    }
    if (useAggregateTotals && publicMonthlyTotals) {
      for (const ym of Object.keys(publicMonthlyTotals)) {
        if (YM_REGEX.test(ym)) {
          candidateMonths.push(ym);
        }
      }
    } else {
      for (const p of activePayments) {
        for (const ym of p.months) {
          if (YM_REGEX.test(ym)) {
            candidateMonths.push(ym);
          }
        }
      }
    }
    candidateMonths.sort();

    const startYm = candidateMonths[0] ?? SOCIETY_START_MONTH;
    const endYm = candidateMonths[candidateMonths.length - 1] ?? DEFAULT_CURRENT_MONTH;
    const allMonths = generateMonthRange(startYm, endYm);

    const monthlyDepositMap = new Map<string, number>();
    const entryFeeMap = new Map<string, number>();
    const pendingMap = new Map<string, number>();
    const paidMembersMap = new Map<string, Set<string>>();

    for (const m of members) {
      if (m.entryFeePaid && m.entryFeeAmount > 0) {
        const joinYm = m.joinMonth && YM_REGEX.test(m.joinMonth) ? m.joinMonth : SOCIETY_START_MONTH;
        entryFeeMap.set(joinYm, (entryFeeMap.get(joinYm) ?? 0) + m.entryFeeAmount);
      }
    }

    if (useAggregateTotals && publicMonthlyTotals) {
      // Check whether aggregate totals came from flat bulk opening entries (all 26k for Oct'24-Nov'26)
      const looksFlatBulk =
        publicMonthlyTotals['2024-10'] === 26000 &&
        publicMonthlyTotals['2024-12'] === 26000 &&
        publicMonthlyTotals['2025-03'] === 26000;
      for (const [ym, total] of Object.entries(publicMonthlyTotals)) {
        if (!YM_REGEX.test(ym) || !Number.isFinite(total) || total <= 0) continue;
        const ref = SHEET_MONTHLY_REF_MAP.get(ym);
        if (looksFlatBulk && ref && ym <= SHEET_HIST_END_MONTH) {
          monthlyDepositMap.set(ym, ref.collected);
        } else {
          monthlyDepositMap.set(ym, Math.round(total));
        }
      }
    } else {
      const hasBulkHist = activePayments.some(isBulkHistoricalOpeningPayment);
      const nonBulkPayments = hasBulkHist
        ? activePayments.filter((p) => !isBulkHistoricalOpeningPayment(p))
        : activePayments;

      if (hasBulkHist) {
        for (const [ym, ref] of SHEET_MONTHLY_REF_MAP.entries()) {
          if (ym <= SHEET_HIST_END_MONTH) {
            monthlyDepositMap.set(ym, ref.collected);
          }
        }
      }

      for (const p of nonBulkPayments) {
        const validMonths = p.months.filter((ym) => YM_REGEX.test(ym));
        if (validMonths.length === 0) continue;
        const perMonth = p.amount / validMonths.length;
        for (const ym of validMonths) {
          monthlyDepositMap.set(ym, (monthlyDepositMap.get(ym) ?? 0) + perMonth);
          let set = paidMembersMap.get(ym);
          if (!set) {
            set = new Set<string>();
            paidMembersMap.set(ym, set);
          }
          if (p.memberId) {
            set.add(p.memberId);
          }
        }
      }
    }

    for (const p of pendingPayments) {
      const validMonths = p.months.filter((ym) => YM_REGEX.test(ym));
      if (validMonths.length === 0) continue;
      const perMonth = p.amount / validMonths.length;
      for (const ym of validMonths) {
        pendingMap.set(ym, (pendingMap.get(ym) ?? 0) + perMonth);
      }
    }

    let runningTotal = 0;
    const hasBulkHistRef = activePayments.some(isBulkHistoricalOpeningPayment);
    return allMonths.map((ym) => {
      const monthlyDeposit = Math.round(monthlyDepositMap.get(ym) ?? 0);
      const entryFee = Math.round(entryFeeMap.get(ym) ?? 0);
      const monthTotal = monthlyDeposit + entryFee;
      runningTotal += monthTotal;
      const refEntry = hasBulkHistRef && ym <= SHEET_HIST_END_MONTH
        ? SHEET_MONTHLY_REF_MAP.get(ym)
        : undefined;

      return {
        ym,
        shortLabel: formatCompactMonthTick(ym),
        fullLabel: formatMonthFullBn(ym),
        monthlyDeposit,
        entryFee,
        monthTotal,
        cumulativeTotal: runningTotal,
        pendingAmount: Math.round(pendingMap.get(ym) ?? 0),
        paidCount: refEntry ? refEntry.entries : paidMembersMap.get(ym)?.size ?? 0,
      };
    });
  }, [members, payments, publicMonthlyTotals, useAggregateTotals]);

  const visibleData = useMemo(() => {
    if (rangeFilter === '6m') return series.slice(-6);
    if (rangeFilter === '12m') return series.slice(-12);
    return series;
  }, [series, rangeFilter]);

  const stats = useMemo(() => {
    if (visibleData.length === 0) {
      return {
        periodTotal: 0,
        monthlyAvg: 0,
        peakPoint: null as MonthlyTrendPoint | null,
      };
    }
    const periodTotal = visibleData.reduce((sum, pt) => sum + pt.monthTotal, 0);
    const monthlyAvg = Math.round(periodTotal / visibleData.length);
    let peakPoint = visibleData[0];
    for (const pt of visibleData) {
      if (pt.monthTotal >= peakPoint.monthTotal) {
        peakPoint = pt;
      }
    }
    return { periodTotal, monthlyAvg, peakPoint };
  }, [visibleData]);

  const inspectedPoint = useMemo(() => {
    if (!selectedYm) return null;
    return visibleData.find((pt) => pt.ym === selectedYm) ?? null;
  }, [selectedYm, visibleData]);

  const hasData =
    members.length > 0 ||
    payments.some((p) => p.status === 'active') ||
    useAggregateTotals;
  const fullMonthTarget = members.length * MONTHLY_FEE_TAKA;

  const handleChartClick = (state: { activeTooltipIndex?: number | string | null }) => {
    const idx = Number(state?.activeTooltipIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= visibleData.length) return;
    const clickedYm = visibleData[idx].ym;
    setSelectedYm((prev) => (prev === clickedYm ? null : clickedYm));
  };

  return (
    <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-5 h-full flex flex-col">
      {/* Header & Interactive Controls */}
      <div className="flex flex-col gap-3.5">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            মাসিক সংগ্রহ ও তহবিল বৃদ্ধির ধারা
          </h2>
          <p className="text-xs text-slate-500 font-mono-num">
            {visibleData.length > 0
              ? `${visibleData[0].fullLabel} – ${visibleData[visibleData.length - 1].fullLabel} · ${toBanglaDigits(visibleData.length)} মাস`
              : 'মাসিক জমার গ্রাফ'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chart Mode Segmented Switch */}
          <div
            role="group"
            aria-label="চার্টের ধরন"
            className="vs-glossy-segment inline-flex items-center gap-1 p-1 rounded-xl"
          >
            <button
              type="button"
              onClick={() => setChartMode('cumulative')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                chartMode === 'cumulative'
                  ? 'vs-glossy-option-active'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span>ক্রমবর্ধমান</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                chartMode === 'monthly'
                  ? 'vs-glossy-option-active'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>মাসিক জমা</span>
            </button>
          </div>

          {/* Time Range Segmented Switch */}
          <div
            role="group"
            aria-label="সময়ের পরিসর"
            className="vs-glossy-segment inline-flex items-center gap-1 p-1 rounded-xl"
          >
            {(
              [
                { id: '6m', label: '৬ মাস' },
                { id: '12m', label: '১২ মাস' },
                { id: 'all', label: 'সব সময়' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRangeFilter(opt.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                  rangeFilter === opt.id
                    ? 'vs-glossy-dark'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!hasData ? (
        <div className="py-10 text-center space-y-1.5 border-t border-slate-200/70">
          <p className="text-sm font-semibold text-slate-700">
            এখনো কোনো অনুমোদিত জমার তথ্য নেই
          </p>
          <p className="text-xs text-slate-500">
            সদস্য তালিকা ও জমার হিসাব যুক্ত হলে এখানে মাসভিত্তিক সংগ্রহের গ্রাফ দেখা যাবে।
          </p>
        </div>
      ) : (
        <>
          {/* Summary Metrics Strip (Unboxed Tabular Numerals) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-200/70 py-3.5">
            <div>
              <p className="text-xs text-slate-500">নির্বাচিত সময়ের মোট সংগ্রহ</p>
              <p className="text-lg font-bold text-slate-950 font-mono-num mt-0.5">
                {formatTaka(stats.periodTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">মাসিক গড় সংগ্রহ</p>
              <p className="text-lg font-bold text-emerald-900 font-mono-num mt-0.5">
                {formatTaka(stats.monthlyAvg)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">সর্বোচ্চ সংগ্রহের মাস</p>
              <p className="text-lg font-bold text-slate-950 font-mono-num mt-0.5">
                {stats.peakPoint
                  ? `${formatTaka(stats.peakPoint.monthTotal)} · ${stats.peakPoint.shortLabel}`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Interactive Recharts Canvas */}
          <div className="w-full h-[270px] sm:h-[300px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'cumulative' ? (
                <AreaChart
                  data={visibleData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  onClick={handleChartClick}
                >
                  <defs>
                    <linearGradient id="idsGrowthFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.34} />
                      <stop offset="70%" stopColor="#10b981" stopOpacity={0.1} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    minTickGap={18}
                  />
                  <YAxis
                    tickFormatter={formatCompactTakaTick}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                  />
                  <Tooltip
                    content={(tooltipProps) => (
                      <CustomTrendTooltip
                        active={tooltipProps.active}
                        payload={tooltipProps.payload as ReadonlyArray<CustomTooltipPayloadItem>}
                        memberCount={members.length}
                        isApprover={isApprover}
                      />
                    )}
                    cursor={{ stroke: '#059669', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulativeTotal"
                    name="ক্রমবর্ধমান তহবিল"
                    stroke="#047857"
                    strokeWidth={2.5}
                    fill="url(#idsGrowthFill)"
                    activeDot={{ r: 5, fill: '#064e3b', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={visibleData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                  onClick={handleChartClick}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: '#cbd5e1' }}
                    minTickGap={18}
                  />
                  <YAxis
                    tickFormatter={formatCompactTakaTick}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={54}
                  />
                  {fullMonthTarget > 0 && (
                    <ReferenceLine
                      y={fullMonthTarget}
                      stroke="#0f766e"
                      strokeDasharray="4 4"
                      strokeOpacity={0.65}
                    />
                  )}
                  <Tooltip
                    content={(tooltipProps) => (
                      <CustomTrendTooltip
                        active={tooltipProps.active}
                        payload={tooltipProps.payload as ReadonlyArray<CustomTooltipPayloadItem>}
                        memberCount={members.length}
                        isApprover={isApprover}
                      />
                    )}
                    cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
                  />
                  <Bar
                    dataKey="monthTotal"
                    name="মাসিক সংগ্রহ"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={32}
                  >
                    {visibleData.map((entry) => (
                      <Cell
                        key={entry.ym}
                        cursor="pointer"
                        fill={
                          selectedYm === entry.ym
                            ? '#064e3b'
                            : entry.ym === DEFAULT_CURRENT_MONTH
                              ? '#10b981'
                              : '#059669'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {/* Selected Month Inspection Bar or Helper Caption */}
          {inspectedPoint ? (
            <div className="rounded-xl bg-emerald-50/85 border border-emerald-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-950">
                  নির্বাচিত মাস: {inspectedPoint.fullLabel}
                </p>
                <p className="text-xs text-emerald-900 font-mono-num">
                  মাসিক জমা {formatTaka(inspectedPoint.monthlyDeposit)}
                  {inspectedPoint.entryFee > 0
                    ? ` + ভর্তি ফি ${formatTaka(inspectedPoint.entryFee)}`
                    : ''}
                  {' · '}মোট তহবিল {formatTaka(inspectedPoint.cumulativeTotal)}
                  {isApprover
                    ? ` · ${toBanglaDigits(inspectedPoint.paidCount)}/${toBanglaDigits(members.length)} জন সদস্য`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedYm(null)}
                className="vs-glossy-option min-h-[38px] px-3 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1 self-start sm:self-center whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>বন্ধ করুন</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              যেকোনো মাসের বার বা পয়েন্টে ট্যাপ/হোভার করে ওই মাসের বিস্তারিত সংগ্রহ ও ক্রমবর্ধমান তহবিল দেখুন।
              {chartMode === 'monthly' && fullMonthTarget > 0
                ? ` ড্যাশ লাইন = পূর্ণ মাসিক লক্ষ্য (${formatTaka(fullMonthTarget)})।`
                : ''}
            </p>
          )}
        </>
      )}
    </section>
  );
};
