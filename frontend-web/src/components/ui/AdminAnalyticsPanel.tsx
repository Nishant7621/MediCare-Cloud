'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, IndianRupee, Layers } from 'lucide-react';
import { apiRequest } from '@/lib/api';

interface DailySeriesItem {
  date: string;
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
}

interface AdminMetricsData {
  totalAppointments: number;
  totalPaidRevenue: number;
  statusCounts: {
    PENDING: number;
    CONFIRMED: number;
    COMPLETED: number;
    CANCELLED: number;
  };
  paymentStatusCounts: {
    UNPAID: number;
    PAID: number;
    FAILED: number;
    REFUNDED: number;
  };
  dailySeries: DailySeriesItem[];
}

export default function AdminAnalyticsPanel({ refreshTrigger = 0 }: { refreshTrigger?: number }) {
  const [metrics, setMetrics] = useState<AdminMetricsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    try {
      const res = await apiRequest<{ data: AdminMetricsData }>('/api/v1/admin/metrics');
      setMetrics(res.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin metrics');
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, refreshTrigger]);

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Loading system analytics...
      </div>
    );
  }

  const maxDaily = Math.max(1, ...metrics.dailySeries.map((d) => d.total));
  const totalSafe = Math.max(1, metrics.totalAppointments);

  const statusBars = [
    { label: 'PENDING', count: metrics.statusCounts.PENDING, barColor: 'bg-amber-500' },
    { label: 'CONFIRMED', count: metrics.statusCounts.CONFIRMED, barColor: 'bg-teal-600' },
    { label: 'COMPLETED', count: metrics.statusCounts.COMPLETED, barColor: 'bg-indigo-600' },
    { label: 'CANCELLED', count: metrics.statusCounts.CANCELLED, barColor: 'bg-rose-500' }
  ];

  return (
    <section className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>TOTAL APPOINTMENTS</span>
            <Layers className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{metrics.totalAppointments}</p>
          <p className="mt-1 text-xs text-slate-500">Indexed in DynamoDB GSI1</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>COMPLETED</span>
            <CheckCircle2 className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{metrics.statusCounts.COMPLETED}</p>
          <p className="mt-1 text-xs text-slate-500">Prescriptions issued</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>PENDING / CONFIRMED</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {metrics.statusCounts.PENDING + metrics.statusCounts.CONFIRMED}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.statusCounts.PENDING} pending • {metrics.statusCounts.CONFIRMED} confirmed
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>COLLECTED REVENUE</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            INR {metrics.totalPaidRevenue.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.paymentStatusCounts.PAID} paid • {metrics.paymentStatusCounts.REFUNDED} refunded
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-700" /> Daily Appointment Volume
            </h2>
            <span className="text-xs text-slate-500">Last {metrics.dailySeries.length} active days</span>
          </div>

          {metrics.dailySeries.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-500">No daily data available yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <div className="flex h-44 min-w-[420px] items-end gap-2 border-b border-slate-200 pb-2">
                {metrics.dailySeries.map((day) => {
                  const pct = Math.max(8, Math.round((day.total / maxDaily) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[11px] font-semibold text-slate-700">{day.total}</span>
                      <div
                        title={`${day.date}: ${day.total} total (${day.completed} completed, ${day.confirmed} confirmed)`}
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[34px] rounded-t-md bg-indigo-600 transition-all hover:bg-indigo-700"
                      />
                      <span className="text-[10px] text-slate-500">{day.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Status Distribution</h2>
          <div className="mt-4 space-y-3">
            {statusBars.map((row) => {
              const pct = Math.round((row.count / totalSafe) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>{row.label}</span>
                    <span>
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${row.barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
