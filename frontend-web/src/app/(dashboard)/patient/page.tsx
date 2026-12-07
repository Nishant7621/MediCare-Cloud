'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarPlus, CheckCircle2 } from 'lucide-react';
import RoleGuard from '@/components/ui/RoleGuard';
import AppointmentDirectory from '@/components/ui/AppointmentDirectory';
import NotificationBell from '@/components/ui/NotificationBell';
import { apiRequest, clearAuthSession, getAuthSession } from '@/lib/api';
import { NotificationItem, useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import { Appointment, DoctorSlot, PaginatedResult } from '@/types/appointments';

export default function PatientDashboardPage() {
  const router = useRouter();
  const [sessionSnapshot] = useState(() => getAuthSession());
  const [slots, setSlots] = useState<DoctorSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);
  const [reason, setReason] = useState('');
  const [specFilter, setSpecFilter] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isErrorFeedback, setIsErrorFeedback] = useState(false);
  const [latestBookedAppt, setLatestBookedAppt] = useState<Appointment | null>(null);
  const [latestNotification, setLatestNotification] = useState<NotificationItem | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const bookingFormRef = useRef<HTMLFormElement>(null);
  const reasonInputRef = useRef<HTMLInputElement>(null);
  const directoryRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (selectedSlot) {
      bookingFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      reasonInputRef.current?.focus();
    }
  }, [selectedSlot]);

  const handleBookSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setBookingSubmitting(true);
    setFeedback(null);
    setIsErrorFeedback(false);
    try {
      const res = await apiRequest<{ data: Appointment }>('/api/v1/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: selectedSlot.doctorId,
          slotId: selectedSlot.slotId,
          date: selectedSlot.date,
          reason
        })
      });
      const created = res.data;
      setLatestBookedAppt(created);
      setSlots((prev) => prev.filter((s) => s.slotId !== selectedSlot.slotId));
      setSelectedSlot(null);
      setReason('');
      setFeedback(
        `Appointment ${created.appointmentId} booked with ${created.doctorName} on ${created.date} at ${created.startTime}! Pending doctor confirmation.`
      );
      setRefreshCounter((c) => c + 1);
      setTimeout(() => setRefreshCounter((c) => c + 1), 800);
      directoryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setIsErrorFeedback(true);
      setFeedback(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setBookingSubmitting(false);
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
            <div
              role="status"
              className={`flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium ${
                isErrorFeedback
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {!isErrorFeedback && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />}
              <span>{feedback}</span>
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

            {selectedSlot && (
              <form
                ref={bookingFormRef}
                onSubmit={handleBookSlot}
                className="mt-4 rounded-xl border-2 border-teal-500 bg-teal-50 p-4 space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-teal-950">
                    Complete Booking: {selectedSlot.doctorName} ({selectedSlot.date} at{' '}
                    {selectedSlot.startTime}) — INR {selectedSlot.consultationFee}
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
                  ref={reasonInputRef}
                  type="text"
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe symptoms or consultation reason (min 3 chars)"
                  className="w-full rounded-lg border border-teal-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={bookingSubmitting}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {bookingSubmitting ? 'Booking Appointment...' : 'Confirm & Book Appointment'}
                </button>
              </form>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {slots.map((slot) => {
                const isSelected = selectedSlot?.slotId === slot.slotId;
                return (
                  <div
                    key={slot.slotId}
                    className={`flex flex-col justify-between rounded-lg border p-4 transition-colors ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-200'
                        : 'border-slate-200'
                    }`}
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
                      className={`mt-3 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        isSelected
                          ? 'bg-teal-900 text-white'
                          : 'bg-teal-700 text-white hover:bg-teal-800'
                      }`}
                    >
                      {isSelected ? 'Selected — Enter Reason Above' : 'Book Slot'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <div ref={directoryRef}>
            <AppointmentDirectory
              role="PATIENT"
              refreshTrigger={refreshCounter}
              optimisticAppointment={latestBookedAppt}
            />
          </div>
        </main>
      )}
    </RoleGuard>
  );
}
