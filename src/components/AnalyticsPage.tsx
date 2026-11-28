import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LedgerEntry } from '../types/ledger';
import { formatINR, groupAllCustomers } from '../utils/hinglishParser';

type RangeDays = 7 | 14 | 30;

interface AnalyticsPageProps {
  entries: LedgerEntry[];
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function AnalyticsPage({ entries }: AnalyticsPageProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(7);

  const { dailyData, periodCash, periodUdhaar, periodCount, avgTicket } = useMemo(() => {
    const today = new Date();
    const map = new Map<
      string,
      { label: string; fullDate: string; cash: number; udhaar: number }
    >();
    const ordered: Array<{ label: string; fullDate: string; cash: number; udhaar: number }> = [];

    for (let offset = rangeDays - 1; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      d.setHours(0, 0, 0, 0);
      const key = getLocalDateKey(d);
      const shortDate = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const point = {
        label: offset === 0 ? 'Today' : shortDate,
        fullDate: offset === 0 ? `Today, ${shortDate}` : shortDate,
        cash: 0,
        udhaar: 0,
      };
      map.set(key, point);
      ordered.push(point);
    }

    let cash = 0;
    let udhaar = 0;
    let count = 0;

    for (const entry of entries) {
      const parsed = new Date(entry.createdAt);
      if (Number.isNaN(parsed.getTime())) continue;
      const bucket = map.get(getLocalDateKey(parsed));
      if (!bucket) continue;

      count += 1;
      if (entry.paymentType === 'Cash') {
        bucket.cash += entry.amount;
        cash += entry.amount;
      } else {
        bucket.udhaar += entry.amount;
        udhaar += entry.amount;
      }
    }

    const total = cash + udhaar;
    return {
      dailyData: ordered,
      periodCash: cash,
      periodUdhaar: udhaar,
      periodCount: count,
      avgTicket: count > 0 ? Math.round(total / count) : 0,
    };
  }, [entries, rangeDays]);

  const topCustomers = useMemo(() => {
    return groupAllCustomers(entries)
      .slice(0, 6)
      .map((c) => ({
        name: c.customerName.split(' ')[0],
        fullName: c.customerName,
        Cash: c.totalCash,
        Udhaar: c.pendingUdhaar,
      }));
  }, [entries]);

  const totalVolume = periodCash + periodUdhaar;
  const cashPct = totalVolume > 0 ? Math.round((periodCash / totalVolume) * 100) : 0;
  const udhaarPct = totalVolume > 0 ? 100 - cashPct : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Sales Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track daily Cash vs Udhaar velocity, payment split, and top customer accounts.
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics date range"
          className="inline-flex items-center self-start p-1 bg-slate-100 rounded-lg"
        >
          {([7, 14, 30] as RangeDays[]).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rangeDays === days
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Last {days} Days
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Volume ({rangeDays}d)</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(totalVolume)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{periodCount} transactions</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Cash Collected</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {formatINR(periodCash)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{cashPct}% of volume</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Udhaar Credit</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {formatINR(periodUdhaar)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{udhaarPct}% of volume</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Avg Sale Value</span>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(avgTicket)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Per ledger entry</p>
        </div>
      </div>

      {/* Payment Split Ratio Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between text-xs sm:text-sm font-semibold mb-2.5">
          <span className="text-emerald-700">Cash · {cashPct}%</span>
          <span className="text-slate-500 font-medium">Payment Mix</span>
          <span className="text-amber-700">Udhaar · {udhaarPct}%</span>
        </div>
        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
          <div
            className="bg-emerald-600 h-full transition-all duration-200"
            style={{ width: `${cashPct}%` }}
          />
          <div
            className="bg-amber-600 h-full transition-all duration-200"
            style={{ width: `${udhaarPct}%` }}
          />
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Line Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daily Cash vs Udhaar Trend
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Last {rangeDays} days</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="w-3 h-0.5 bg-emerald-700" />
                Cash
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-700" />
                Udhaar
              </span>
            </div>
          </div>

          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyData} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  minTickGap={18}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickFormatter={(v: number) => (v === 0 ? '₹0' : `₹${v}`)}
                  width={54}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatINR(Number(value ?? 0)),
                    name === 'cash' ? 'Cash' : 'Udhaar',
                  ]}
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="cash"
                  name="cash"
                  stroke="#047857"
                  strokeWidth={2.5}
                  dot={rangeDays <= 14 ? { r: 3, fill: '#047857', stroke: '#fff', strokeWidth: 1.5 } : false}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="udhaar"
                  name="udhaar"
                  stroke="#b45309"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={rangeDays <= 14 ? { r: 3, fill: '#b45309', stroke: '#fff', strokeWidth: 1.5 } : false}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Customers Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Top Customer Accounts
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Cash vs Pending Udhaar by customer</p>
            </div>
          </div>

          <div className="mt-4 h-64 w-full">
            {topCustomers.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No customer transactions recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topCustomers} margin={{ top: 8, right: 10, left: -8, bottom: 0 }}>
                  <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    tickFormatter={(v: number) => (v === 0 ? '₹0' : `₹${v}`)}
                    width={54}
                  />
                  <Tooltip
                    formatter={(value, name) => [
                      formatINR(Number(value ?? 0)),
                      String(name ?? ''),
                    ]}
                    contentStyle={{
                      borderRadius: '8px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Cash" fill="#047857" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Udhaar" fill="#b45309" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
