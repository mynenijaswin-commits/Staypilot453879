import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { formatMoney, labelize } from '../lib/format';
import type { Booking, CurrencyCode, Expense, Property, Room } from '../types';

interface Props {
  currency: CurrencyCode;
  properties: Property[];
  rooms: Room[];
  bookings: Booking[];
  expenses: Expense[];
}

export function AnalyticsView({ currency, properties, rooms, bookings, expenses }: Props) {
  const active = bookings.filter((b) => !['cancelled', 'no_show'].includes(b.status));
  const cancelled = bookings.length - active.length;
  const gross = active.reduce((s, b) => s + b.totalPrice, 0);
  const paid = active.reduce((s, b) => s + b.paidAmount, 0);
  const expTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const net = gross - expTotal;
  const nights = active.reduce((s, b) => s + Math.max(1, b.nights), 0);
  const availDays = Math.max(1, rooms.length * 30);
  const occ = Math.min(100, (nights / availDays) * 100);
  const adr = nights > 0 ? gross / nights : 0;
  const revpar = gross / availDays;
  const goppar = net / availDays;
  const netMargin = gross > 0 ? (net / gross) * 100 : 0;
  const cancelRate = bookings.length > 0 ? (cancelled / bookings.length) * 100 : 0;

  const channelMap = new Map<string, number>();
  for (const b of active) {
    channelMap.set(b.source, (channelMap.get(b.source) || 0) + b.totalPrice);
  }
  const channelData = [...channelMap.entries()]
    .map(([source, revenue]) => ({ name: labelize(source), revenue: Math.round(revenue * 100) / 100 }))
    .sort((a, b) => b.revenue - a.revenue);

  const expMap = new Map<string, number>();
  for (const e of expenses) {
    expMap.set(e.categoryName, (expMap.get(e.categoryName) || 0) + e.amount);
  }
  const expData = [...expMap.entries()]
    .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => b.amount - a.amount);

  const monthlyBase = Math.max(gross, revpar * availDays);
  const forecasts = [30, 60, 90].map((days) => {
    const base = monthlyBase * (days / 30);
    return {
      horizon: `${days} days`,
      conservative: base * 0.9,
      base,
      upside: base * 1.18,
    };
  });

  const kpis = [
    { label: 'Gross Revenue', value: formatMoney(gross, currency), sub: `${active.length} active stays` },
    { label: 'Net Operating Profit', value: formatMoney(net, currency), sub: `${netMargin.toFixed(1)}% margin` },
    { label: 'ADR', value: formatMoney(adr, currency), sub: `${nights} booked nights` },
    { label: 'RevPAR', value: formatMoney(revpar, currency), sub: `GOPPAR ${formatMoney(goppar, currency)}` },
    { label: 'Occupancy Rate', value: `${occ.toFixed(1)}%`, sub: `${rooms.length} total rooms` },
    { label: 'Collection Rate', value: `${gross > 0 ? ((paid / gross) * 100).toFixed(1) : '0.0'}%`, sub: `Cancellation ${cancelRate.toFixed(1)}%` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Executive Analytics</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Live ADR, RevPAR, channel revenue mix, expense distribution, and 30/60/90-day scenario forecasts across {properties.length || 0} property(ies).
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1.5">{k.value}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Revenue by Booking Channel</h2>
          {channelData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">Add bookings to see channel mix.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip formatter={(v) => formatMoney(Number(v), currency)} />
                  <Bar dataKey="revenue" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">Expenses by Category</h2>
          {expData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">Record expenses to analyze costs.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip formatter={(v) => formatMoney(Number(v), currency)} />
                  <Bar dataKey="amount" fill="#0b192c" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Illustrative 30 / 60 / 90-Day Revenue Scenarios</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
                <th className="px-5 py-3 font-medium">Horizon</th>
                <th className="px-5 py-3 font-medium text-right">Conservative (-10%)</th>
                <th className="px-5 py-3 font-medium text-right">Base Run-Rate</th>
                <th className="px-5 py-3 font-medium text-right">Upside (+18%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {forecasts.map((f) => (
                <tr key={f.horizon}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{f.horizon}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {formatMoney(f.conservative, currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatMoney(f.base, currency)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {formatMoney(f.upside, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
