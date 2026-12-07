'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  ChevronRight,
  FileText,
  FileLock2,
  CheckCircle2,
  XCircle,
  CreditCard
} from 'lucide-react';
import ReportVaultPanel from '@/components/ui/ReportVaultPanel';
import PaymentModalPanel from '@/components/ui/PaymentModalPanel';
import { apiRequest } from '@/lib/api';
import { Appointment, AppointmentStatus, PaginatedResult, Prescription } from '@/types/appointments';
import { UserRole } from '@/types/auth';

interface AppointmentDirectoryProps {
  role: UserRole;
  refreshTrigger?: number;
  optimisticAppointment?: Appointment | null;
  onSelectForRx?: (appointment: Appointment) => void;
}

const STATUS_BADGE: Record<AppointmentStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-teal-100 text-teal-800',
  COMPLETED: 'bg-indigo-100 text-indigo-800',
  CANCELLED: 'bg-rose-100 text-rose-800'
};

const PAYMENT_BADGE: Record<string, string> = {
  UNPAID: 'bg-slate-100 text-slate-700',
  PAID: 'bg-emerald-100 text-emerald-800',
  FAILED: 'bg-rose-100 text-rose-800',
  REFUNDED: 'bg-amber-100 text-amber-900'
};

export default function AppointmentDirectory({
  role,
  refreshTrigger = 0,
  optimisticAppointment = null,
  onSelectForRx
}: AppointmentDirectoryProps) {
  const [items, setItems] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRx, setSelectedRx] = useState<Prescription | null>(null);
  const [vaultApptId, setVaultApptId] = useState<string | null>(null);
  const [paymentAppt, setPaymentAppt] = useState<Appointment | null>(null);

  const fetchList = useCallback(
    async (pageCursor: string | null = null) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ limit: '20' });
        if (statusFilter) params.set('status', statusFilter);
        if (dateFilter) params.set('date', dateFilter);
        if (search.trim()) params.set('search', search.trim());
        if (pageCursor) params.set('cursor', pageCursor);

        const res = await apiRequest<{ data: PaginatedResult<Appointment> }>(
          `/api/v1/appointments?${params.toString()}`
        );
        setItems(res.data.items);
        setNextCursor(res.data.nextCursor);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load appointments');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, dateFilter, search]
  );

  useEffect(() => {
    setCursor(null);
    fetchList(null);
  }, [fetchList, refreshTrigger]);

  useEffect(() => {
    if (!optimisticAppointment) return;
    setItems((prev) => {
      if (prev.some((a) => a.appointmentId === optimisticAppointment.appointmentId)) {
        return prev;
      }
      if (statusFilter && optimisticAppointment.status !== statusFilter) {
        return prev;
      }
      return [optimisticAppointment, ...prev];
    });
  }, [optimisticAppointment, statusFilter]);

  const handleStatusChange = async (appointmentId: string, newStatus: AppointmentStatus) => {
    try {
      await apiRequest(`/api/v1/appointments/${appointmentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      fetchList(cursor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleViewDetails = async (appointmentId: string) => {
    try {
      const res = await apiRequest<{ data: { prescription: Prescription | null } }>(
        `/api/v1/appointments/${appointmentId}`
      );
      setSelectedRx(res.data.prescription);
      if (!res.data.prescription) {
        setError('No prescription attached to this appointment yet.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load details');
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Appointments Directory</h2>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, doctor, reason..."
              className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {selectedRx && (
        <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4 text-sm">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-indigo-950">
              Prescription ({selectedRx.appointmentId}) — {selectedRx.diagnosis}
            </p>
            <button
              type="button"
              onClick={() => setSelectedRx(null)}
              className="text-xs font-semibold text-indigo-700 hover:underline"
            >
              Close
            </button>
          </div>
          <ul className="mt-2 list-disc pl-5 text-indigo-900">
            {selectedRx.medications.map((m, idx) => (
              <li key={idx}>
                {m.name} — {m.dosage} ({m.durationDays} days)
              </li>
            ))}
          </ul>
          {selectedRx.instructions && (
            <p className="mt-2 text-xs text-indigo-800">Notes: {selectedRx.instructions}</p>
          )}
        </div>
      )}

      {vaultApptId && (
        <ReportVaultPanel
          appointmentId={vaultApptId}
          role={role}
          onClose={() => setVaultApptId(null)}
        />
      )}

      {paymentAppt && (
        <PaymentModalPanel
          appointment={paymentAppt}
          role={role}
          onClose={() => setPaymentAppt(null)}
          onUpdated={() => {
            fetchList(cursor);
            setPaymentAppt(null);
          }}
        />
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="py-2 pr-3">ID &amp; Date</th>
              <th className="py-2 pr-3">Doctor / Patient</th>
              <th className="py-2 pr-3">Reason</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  Loading records...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-500">
                  No matching appointments found.
                </td>
              </tr>
            ) : (
              items.map((appt) => (
                <tr key={appt.appointmentId}>
                  <td className="py-3 pr-3 align-top">
                    <div className="font-medium text-slate-900">{appt.appointmentId}</div>
                    <div className="text-xs text-slate-500">
                      {appt.date} • {appt.startTime}
                    </div>
                  </td>
                  <td className="py-3 pr-3 align-top">
                    <div className="font-medium text-slate-800">{appt.doctorName}</div>
                    <div className="text-xs text-slate-500">Patient: {appt.patientName}</div>
                  </td>
                  <td className="py-3 pr-3 align-top text-slate-600">{appt.reason}</td>
                  <td className="py-3 pr-3 align-top">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[appt.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {appt.status}
                    </span>
                    <div className="mt-1">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          PAYMENT_BADGE[appt.paymentStatus || 'UNPAID'] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {appt.paymentStatus || 'UNPAID'} • INR {appt.feeAmount}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 text-right align-top">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPaymentAppt(appt)}
                        className="inline-flex items-center gap-1 rounded border border-indigo-300 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                      >
                        <CreditCard className="h-3 w-3" />{' '}
                        {role === 'PATIENT' && (appt.paymentStatus === 'UNPAID' || appt.paymentStatus === 'FAILED' || !appt.paymentStatus)
                          ? 'Pay'
                          : 'Payments'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleViewDetails(appt.appointmentId)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3 w-3" /> Rx
                      </button>

                      <button
                        type="button"
                        onClick={() => setVaultApptId(appt.appointmentId)}
                        className="inline-flex items-center gap-1 rounded border border-teal-300 bg-teal-50 px-2 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
                      >
                        <FileLock2 className="h-3 w-3" /> Reports
                      </button>

                      {role === 'DOCTOR' && appt.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(appt.appointmentId, 'CONFIRMED')}
                          className="inline-flex items-center gap-1 rounded bg-teal-700 px-2 py-1 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Confirm
                        </button>
                      )}

                      {role === 'DOCTOR' && onSelectForRx && appt.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => onSelectForRx(appt)}
                          className="rounded bg-indigo-700 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-800"
                        >
                          Prescribe
                        </button>
                      )}

                      {(role === 'PATIENT' || role === 'ADMIN') &&
                        (appt.status === 'PENDING' || appt.status === 'CONFIRMED') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(appt.appointmentId, 'CANCELLED')}
                            className="inline-flex items-center gap-1 rounded border border-rose-300 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="h-3 w-3" /> Cancel
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => {
            setCursor(null);
            fetchList(null);
          }}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          Reset to First Page
        </button>
        {nextCursor && (
          <button
            type="button"
            onClick={() => {
              setCursor(nextCursor);
              fetchList(nextCursor);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Next Page <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </section>
  );
}
