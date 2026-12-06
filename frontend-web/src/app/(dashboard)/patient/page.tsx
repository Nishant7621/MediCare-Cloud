'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarPlus } from 'lucide-react';
import RoleGuard from '@/components/ui/RoleGuard';
import AppointmentDirectory from '@/components/ui/AppointmentDirectory';
import NotificationBell from '@/components/ui/NotificationBell';
import { apiRequest, clearAuthSession, getAuthSession } from '@/lib/api';
import { NotificationItem, useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import { DoctorSlot, PaginatedResult } from '@/types/appointments';

export default function PatientDashboardPage() {
  const router = useRouter();
  const [sessionSnapshot] = useState(() => getAuthSession());
  const [slots, setSlots] = useState<DoctorSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);
  const [reason, setReason] = useState('');
  const [specFilter, setSpecFilter] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [latestNotification, setLatestNotification] = useState<NotificationItem | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  useRealtimeEvents({
    userId: sessionSnapshot?.user?.userId,
    role: sessionSnapshot?.user?.role,
    onEvent: (evt) => {
      if (evt.notification) {
        setLatestNotification(evt.notification);
        setFeedback(`${evt.notification.title}: ${evt.notification.message}`);
      }
      setRefreshCounter((c) => c + 1);
    }
  });

  const loadSlots = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (specFilter.trim()) params.set('search', specFilter.trim());
      const res = await apiRequest<{ data: PaginatedResult<DoctorSlot> }>(
        `/api/v1/appointments/slots?${params.toString()}`
      );
      setSlots(res.data.items);
    } catch {
      // Handled silently on initial load if unseeded
    }
  }, [specFilter]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots, refreshCounter]);

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setFeedback(null);
    try {
      await apiRequest('/api/v1/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: selectedSlot.doctorId,
          slotId: selectedSlot.slotId,
          date: selectedSlot.date,
          reason
        })
      });
      setSelectedSlot(null);
      setReason('');
      setFeedback('Appointment slot reserved! Pending doctor confirmation.');
      setRefreshCounter((c) => c + 1);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Booking failed');
    }
  };

  return (
    <RoleGuard allowedRoles={['PATIENT']}>
      {(session) => (
        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                PATIENT PORTAL
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                Welcome, {session.user.fullName || session.user.email}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <NotificationBell incomingNotification={latestNotification} />
              <button
                type="button"
                onClick={() => {
                  clearAuthSession();
                  router.push('/login');
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign Out
              </button>
            </div>
          </div>

          {feedback && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
              {feedback}
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <CalendarPlus className="h-5 w-5 text-teal-700" /> Available Doctor Slots
              </h2>
              <input
                type="text"
                value={specFilter}
                onChange={(e) => setSpecFilter(e.target.value)}
                placeholder="Filter specialty or doctor..."
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {slots.map((slot) => (
                <div
                  key={slot.slotId}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 p-4"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{slot.doctorName}</div>
                    <div className="text-xs font-medium text-teal-700">{slot.specialization}</div>
                    <div className="mt-2 text-xs text-slate-600">
                      {slot.date} • {slot.startTime} - {slot.endTime}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-slate-800">
                      Fee: INR {slot.consultationFee}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    className="mt-3 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Book Slot
                  </button>
                </div>
              ))}
            </div>

            {selectedSlot && (
              <form
                onSubmit={handleBookSlot}
                className="mt-5 rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-teal-950">
                    Confirm Booking: {selectedSlot.doctorName} ({selectedSlot.date} at{' '}
                    {selectedSlot.startTime})
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe symptoms or consultation reason"
                  className="w-full rounded-lg border border-teal-300 bg-white px-3 py-2 text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Reserve Slot
                </button>
              </form>
            )}
          </section>

          <AppointmentDirectory role="PATIENT" refreshTrigger={refreshCounter} />
        </main>
      )}
    </RoleGuard>
  );
}
