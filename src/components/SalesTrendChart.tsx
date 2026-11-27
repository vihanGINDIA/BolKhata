import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LedgerEntry } from '../types/ledger';
import { formatINR } from '../utils/hinglishParser';

interface SalesTrendChartProps {
  entries: LedgerEntry[];
}

interface DailyPoint {
  dateKey: string;
  label: string;
  fullDate: string;
  cash: number;
  udhaar: number;
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    value?: number;
    payload?: DailyPoint;
  }>;
}

function SalesTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const point = payload[0]?.payload;
  if (!point) return null;

  const total = point.cash + point.udhaar;

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs">
      <p className="font-semibold text-slate-900 mb-1.5">{point.fullDate}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-6">
          <span className="text-emerald-700 font-medium">Cash</span>
          <span className="font-mono tabular-nums font-semibold text-emerald-700">
            {formatINR(point.cash)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-6">
          <span className="text-amber-700 font-medium">Udhaar</span>
          <span className="font-mono tabular-nums font-semibold text-amber-700">
            {formatINR(point.udhaar)}
          </span>
        </div>
        <div className="pt-1 mt-1 border-t border-slate-100 flex items-center justify-between gap-6">
          <span className="text-slate-500 font-medium">Day Total</span>
          <span className="font-mono tabular-nums font-bold text-slate-900">
            {formatINR(total)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function SalesTrendChart({ entries }: SalesTrendChartProps) {
  const { data, weekCash, weekUdhaar } = useMemo(() => {
    const today = new Date();
    const dayMap = new Map<string, DailyPoint>();
    const orderedDays: DailyPoint[] = [];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      d.setHours(0, 0, 0, 0);

      const key = getLocalDateKey(d);
      const shortDate = d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const fullDate =
        offset === 0
          ? `Today, ${shortDate}`
          : offset === 1
            ? `Yesterday, ${shortDate}`
            : d.toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              });

      const point: DailyPoint = {
        dateKey: key,
        label: offset === 0 ? 'Today' : shortDate,
        fullDate,
        cash: 0,
        udhaar: 0,
      };
      dayMap.set(key, point);
      orderedDays.push(point);
    }

    let totalCash = 0;
    let totalUdhaar = 0;

    for (const entry of entries) {
      const parsedDate = new Date(entry.createdAt);
      if (Number.isNaN(parsedDate.getTime())) continue;
      const key = getLocalDateKey(parsedDate);
      const bucket = dayMap.get(key);
      if (!bucket) continue;

      if (entry.paymentType === 'Cash') {
        bucket.cash += entry.amount;
        totalCash += entry.amount;
      } else {
        bucket.udhaar += entry.amount;
        totalUdhaar += entry.amount;
      }
    }

    return {
      data: orderedDays,
      weekCash: totalCash,
      weekUdhaar: totalUdhaar,
    };
  }, [entries]);

  return (
    <section
      aria-label="Last 7 days sales line chart"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
            Last 7 Days Sales
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily Cash vs Udhaar comparison
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <div className="inline-flex items-center gap-2">
            <span className="inline-block w-4 h-0.5 bg-emerald-700" aria-hidden="true" />
            <span className="font-medium text-slate-600">Cash:</span>
            <span className="font-mono tabular-nums font-bold text-emerald-700">
              {formatINR(weekCash)}
            </span>
          </div>
          <div className="inline-flex items-center gap-2">
            <span
              className="inline-block w-4 h-0.5 border-t-2 border-dashed border-amber-700"
              aria-hidden="true"
            />
            <span className="font-medium text-slate-600">Udhaar:</span>
            <span className="font-mono tabular-nums font-bold text-amber-700">
              {formatINR(weekUdhaar)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748b', fontSize: 12 }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#64748b', fontSize: 12 }}
              tickFormatter={(value: number) => (value === 0 ? '₹0' : `₹${value}`)}
              width={56}
            />
            <Tooltip content={<SalesTooltip />} />
            <Line
              type="monotone"
              dataKey="cash"
              name="Cash"
              stroke="#047857"
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: '#047857', strokeWidth: 2, stroke: '#ffffff' }}
              activeDot={{ r: 5.5, fill: '#047857', strokeWidth: 2, stroke: '#ffffff' }}
            />
            <Line
              type="monotone"
              dataKey="udhaar"
              name="Udhaar"
              stroke="#b45309"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={{ r: 3.5, fill: '#b45309', strokeWidth: 2, stroke: '#ffffff' }}
              activeDot={{ r: 5.5, fill: '#b45309', strokeWidth: 2, stroke: '#ffffff' }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
