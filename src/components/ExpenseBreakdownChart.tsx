import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PieChart as PieChartIcon, Scale, Wallet } from 'lucide-react';
import { formatTaka, toBanglaDigits } from '../data/banks';
import type { IncomeExpense, Investment, SocietyKPIs } from '../types/ids';

interface ExpenseBreakdownChartProps {
  transactions: IncomeExpense[];
  investments: Investment[];
  kpis: SocietyKPIs;
}

type BreakdownMode = 'expense' | 'allocation' | 'cashflow';

interface BreakdownSlice {
  name: string;
  value: number;
  pct: number;
  color: string;
  subtitle?: string;
}

const EXPENSE_PALETTE = [
  '#be123c', // rose-700
  '#d97706', // amber-600
  '#0f766e', // teal-700
  '#4f46e5', // indigo-600
  '#0369a1', // sky-700
  '#7c3aed', // violet-600
  '#475569', // slate-600
];

function formatCompactTaka(value: number): string {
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

interface PieTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: BreakdownSlice }>;
}

const CustomPieTooltip: React.FC<PieTooltipProps> = ({ active, payload }) => {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs text-slate-800 space-y-1 min-w-[175px]">
      <div className="flex items-center gap-2 font-bold text-slate-950">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span className="truncate">{item.name}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">পরিমাণ</span>
        <span className="font-bold font-mono-num text-slate-950">{formatTaka(item.value)}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500">অনুপাত</span>
        <span className="font-semibold font-mono-num text-emerald-900">
          {toBanglaDigits(item.pct.toFixed(1))}%
        </span>
      </div>
      {item.subtitle && <p className="text-[11px] text-slate-500 pt-0.5">{item.subtitle}</p>}
    </div>
  );
};

interface CashflowTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: BreakdownSlice }>;
}

const CustomBarTooltip: React.FC<CashflowTooltipProps> = ({ active, payload }) => {
  const item = active && payload && payload.length > 0 ? payload[0]?.payload : undefined;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs text-slate-800 space-y-1 min-w-[165px]">
      <p className="font-bold text-slate-950">{item.name}</p>
      <p className="font-bold font-mono-num text-slate-900">{formatTaka(item.value)}</p>
      {item.subtitle && <p className="text-[11px] text-slate-500">{item.subtitle}</p>}
    </div>
  );
};

export const ExpenseBreakdownChart: React.FC<ExpenseBreakdownChartProps> = ({
  transactions,
  investments,
  kpis,
}) => {
  const [mode, setMode] = useState<BreakdownMode>('expense');
  const [activeSliceName, setActiveSliceName] = useState<string | null>(null);

  // 1. Active expenses grouped by item title (top 6 + Others)
  const expenseData = useMemo(() => {
    const activeExpenses = transactions.filter(
      (t) => t.status === 'active' && t.type === 'expense' && t.amount > 0
    );
    const invTitleMap = new Map<string, string>();
    for (const inv of investments) {
      invTitleMap.set(inv.recordId, inv.title);
    }

    const grouped = new Map<string, { amount: number; count: number; sub: string }>();
    for (const tx of activeExpenses) {
      const label = tx.title.trim() || 'সাধারণ ব্যয়';
      const existing = grouped.get(label);
      const relatedInv = tx.investmentId ? invTitleMap.get(tx.investmentId) : undefined;
      if (existing) {
        existing.amount += tx.amount;
        existing.count += 1;
      } else {
        grouped.set(label, {
          amount: tx.amount,
          count: 1,
          sub: relatedInv ? `প্রকল্প: ${relatedInv}` : tx.receiveDate ? `তারিখ: ${tx.receiveDate}` : 'সমিতি পরিচালন ব্যয়',
        });
      }
    }

    const sorted = Array.from(grouped.entries()).sort((a, b) => b[1].amount - a[1].amount);
    const total = sorted.reduce((sum, [, v]) => sum + v.amount, 0);

    const top = sorted.slice(0, 6);
    const rest = sorted.slice(6);
    const slices: BreakdownSlice[] = top.map(([name, meta], idx) => ({
      name,
      value: meta.amount,
      pct: total > 0 ? (meta.amount / total) * 100 : 0,
      color: EXPENSE_PALETTE[idx % EXPENSE_PALETTE.length],
      subtitle:
        meta.count > 1 ? `${toBanglaDigits(meta.count)}টি এন্ট্রি · ${meta.sub}` : meta.sub,
    }));

    if (rest.length > 0) {
      const restTotal = rest.reduce((sum, [, v]) => sum + v.amount, 0);
      slices.push({
        name: 'অন্যান্য ব্যয়',
        value: restTotal,
        pct: total > 0 ? (restTotal / total) * 100 : 0,
        color: '#64748b',
        subtitle: `${toBanglaDigits(rest.length)}টি অতিরিক্ত খাত`,
      });
    }

    return { slices, total, entryCount: activeExpenses.length };
  }, [transactions, investments]);

  // 2. Fund allocation across Cash in Hand, Active Investments, and Total Expense
  const allocationData = useMemo(() => {
    const raw = [
      {
        name: 'চলমান বিনিয়োগ',
        value: Math.max(0, kpis.activeInvestmentDue),
        color: '#0f766e',
        subtitle: `মোট বিনিয়োগ ${formatTaka(kpis.totalInvested)} · ফেরত ${formatTaka(kpis.returnedInvestment)}`,
      },
      {
        name: 'হাতে থাকা নগদ',
        value: Math.max(0, kpis.cashInHand),
        color: '#059669',
        subtitle: 'বর্তমানে উপলব্ধ নগদ তহবিল',
      },
      {
        name: 'মোট ব্যয়',
        value: Math.max(0, kpis.totalExpense),
        color: '#be123c',
        subtitle: `${toBanglaDigits(expenseData.entryCount)}টি অনুমোদিত ব্যয়`,
      },
    ].filter((d) => d.value > 0);

    const total = raw.reduce((sum, d) => sum + d.value, 0);
    const slices: BreakdownSlice[] = raw.map((d) => ({
      ...d,
      pct: total > 0 ? (d.value / total) * 100 : 0,
    }));

    return { slices, total };
  }, [kpis, expenseData.entryCount]);

  // 3. Profit vs Expense comparison bars
  const cashflowData = useMemo<BreakdownSlice[]>(() => {
    const net = kpis.totalProfit - kpis.totalExpense;
    const denom = Math.max(1, kpis.totalProfit + kpis.totalExpense);
    return [
      {
        name: 'মোট লাভ / আয়',
        value: kpis.totalProfit,
        pct: (kpis.totalProfit / denom) * 100,
        color: '#059669',
        subtitle: 'বিনিয়োগের কিস্তি থেকে অর্জিত আয়',
      },
      {
        name: 'মোট ব্যয়',
        value: kpis.totalExpense,
        pct: (kpis.totalExpense / denom) * 100,
        color: '#be123c',
        subtitle: 'সমিতি পরিচালন ও আনুষঙ্গিক ব্যয়',
      },
      {
        name: 'নিট আয় (লাভ−ব্যয়)',
        value: Math.max(0, net),
        pct: Math.max(0, net / denom) * 100,
        color: '#064e3b',
        subtitle: net < 0 ? `ঘাটতি ${formatTaka(Math.abs(net))}` : 'ব্যয় বাদে নিট উদ্বৃত্ত',
      },
    ];
  }, [kpis.totalProfit, kpis.totalExpense]);

  const activeSlices = mode === 'expense' ? expenseData.slices : allocationData.slices;
  const activeTotal = mode === 'expense' ? expenseData.total : allocationData.total;
  const netProfit = kpis.totalProfit - kpis.totalExpense;

  const hasPieData = activeSlices.length > 0 && activeTotal > 0;
  const hasCashflowData = kpis.totalProfit > 0 || kpis.totalExpense > 0;

  return (
    <section className="vs-glossy-card rounded-2xl p-5 sm:p-6 space-y-4 h-full flex flex-col">
      {/* Header & Mode Switch */}
      <div className="space-y-3">
        <div className="space-y-0.5">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            ব্যয় ও তহবিল বিশ্লেষণ
          </h2>
          <p className="text-xs text-slate-500">
            {mode === 'expense'
              ? `খাতভিত্তিক ব্যয় · মোট ${toBanglaDigits(expenseData.entryCount)}টি এন্ট্রি`
              : mode === 'allocation'
                ? 'তহবিলের বর্তমান বণ্টন (নগদ · বিনিয়োগ · ব্যয়)'
                : 'মোট লাভ ও ব্যয়ের তুলনামূলক চিত্র'}
          </p>
        </div>

        <div
          role="group"
          aria-label="ব্যয় বিশ্লেষণের ধরন"
          className="vs-glossy-segment inline-flex flex-wrap items-center gap-1 p-1 rounded-xl"
        >
          <button
            type="button"
            onClick={() => {
              setMode('expense');
              setActiveSliceName(null);
            }}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              mode === 'expense' ? 'vs-glossy-option-active' : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <PieChartIcon className="w-3.5 h-3.5 shrink-0" />
            <span>ব্যয় খাত</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('allocation');
              setActiveSliceName(null);
            }}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              mode === 'allocation'
                ? 'vs-glossy-option-active'
                : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>তহবিল বণ্টন</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cashflow');
              setActiveSliceName(null);
            }}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              mode === 'cashflow' ? 'vs-glossy-option-active' : 'text-slate-700 hover:text-slate-950'
            }`}
          >
            <Scale className="w-3.5 h-3.5 shrink-0" />
            <span>আয় বনাম ব্যয়</span>
          </button>
        </div>
      </div>

      {/* Headline Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 border-y border-slate-200/70 py-3">
        <div>
          <p className="text-xs text-slate-500">
            {mode === 'expense' ? 'মোট ব্যয়' : mode === 'allocation' ? 'মোট তহবিল' : 'নিট আয়'}
          </p>
          <p
            className={`text-lg font-bold font-mono-num mt-0.5 ${
              mode === 'expense'
                ? 'text-rose-800'
                : mode === 'cashflow' && netProfit < 0
                  ? 'text-rose-800'
                  : 'text-emerald-950'
            }`}
          >
            {mode === 'expense'
              ? formatTaka(expenseData.total)
              : mode === 'allocation'
                ? formatTaka(allocationData.total)
                : formatTaka(netProfit)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">
            {mode === 'expense'
              ? 'আয়ের তুলনায় ব্যয়'
              : mode === 'allocation'
                ? 'বিনিয়োগের অংশ'
                : 'মোট লাভ / আয়'}
          </p>
          <p className="text-lg font-bold text-slate-900 font-mono-num mt-0.5">
            {mode === 'expense'
              ? kpis.totalProfit > 0
                ? `${toBanglaDigits(((expenseData.total / kpis.totalProfit) * 100).toFixed(1))}%`
                : '—'
              : mode === 'allocation'
                ? allocationData.total > 0
                  ? `${toBanglaDigits(((kpis.activeInvestmentDue / allocationData.total) * 100).toFixed(1))}%`
                  : '—'
                : formatTaka(kpis.totalProfit)}
          </p>
        </div>
      </div>

      {/* Interactive Recharts Canvas */}
      {mode === 'cashflow' ? (
        !hasCashflowData ? (
          <div className="py-10 text-center text-xs text-slate-500">
            এখনো কোনো লাভ বা ব্যয়ের অনুমোদিত তথ্য নেই।
          </div>
        ) : (
          <div className="w-full h-[225px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={cashflowData}
                margin={{ top: 10, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#475569', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tickFormatter={formatCompactTaka}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={50}
                />
                <Tooltip
                  content={(tp) => (
                    <CustomBarTooltip
                      active={tp.active}
                      payload={tp.payload as ReadonlyArray<{ payload?: BreakdownSlice }>}
                    />
                  )}
                  cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
                />
                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={44}>
                  {cashflowData.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )
      ) : !hasPieData ? (
        <div className="py-10 text-center space-y-1">
          <p className="text-sm font-semibold text-slate-700">এখনো কোনো তথ্য নেই</p>
          <p className="text-xs text-slate-500">
            ব্যয় যুক্ত হলে এখানে খাতভিত্তিক ডোনাট চার্ট দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="space-y-3 flex-1 flex flex-col">
          <div className="relative w-full h-[205px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={activeSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={activeSlices.length > 1 ? 2.5 : 0}
                  stroke="#ffffff"
                  strokeWidth={2}
                  onMouseEnter={(_, idx) => {
                    const name = activeSlices[idx]?.name;
                    if (name) setActiveSliceName(name);
                  }}
                  onMouseLeave={() => setActiveSliceName(null)}
                >
                  {activeSlices.map((slice) => (
                    <Cell
                      key={slice.name}
                      fill={slice.color}
                      opacity={
                        activeSliceName && activeSliceName !== slice.name ? 0.45 : 1
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={(tp) => (
                    <CustomPieTooltip
                      active={tp.active}
                      payload={tp.payload as ReadonlyArray<{ payload?: BreakdownSlice }>}
                    />
                  )}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Donut Callout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-14">
              <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                {activeSliceName || (mode === 'expense' ? 'মোট ব্যয়' : 'মোট তহবিল')}
              </span>
              <span className="text-sm sm:text-base font-extrabold text-slate-950 font-mono-num">
                {formatTaka(
                  activeSliceName
                    ? activeSlices.find((s) => s.name === activeSliceName)?.value ?? activeTotal
                    : activeTotal
                )}
              </span>
            </div>
          </div>

          {/* Interactive Legend Rows */}
          <div className="divide-y divide-slate-100 mt-auto">
            {activeSlices.map((slice) => (
              <button
                key={slice.name}
                type="button"
                onMouseEnter={() => setActiveSliceName(slice.name)}
                onMouseLeave={() => setActiveSliceName(null)}
                onClick={() =>
                  setActiveSliceName((prev) => (prev === slice.name ? null : slice.name))
                }
                className={`w-full py-2 px-1.5 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                  activeSliceName === slice.name ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="font-semibold text-slate-800 truncate">{slice.name}</span>
                </span>
                <span className="font-mono-num text-slate-700 shrink-0 whitespace-nowrap">
                  <span className="font-bold text-slate-950">{formatTaka(slice.value)}</span>
                  <span className="text-slate-500 ml-1.5">
                    ({toBanglaDigits(slice.pct.toFixed(0))}%)
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
