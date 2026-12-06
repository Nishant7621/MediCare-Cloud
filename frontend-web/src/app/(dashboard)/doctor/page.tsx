'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Stethoscope } from 'lucide-react';
import RoleGuard from '@/components/ui/RoleGuard';
import AppointmentDirectory from '@/components/ui/AppointmentDirectory';
import NotificationBell from '@/components/ui/NotificationBell';
import { apiRequest, clearAuthSession, getAuthSession } from '@/lib/api';
import { NotificationItem, useRealtimeEvents } from '@/hooks/useRealtimeEvents';
import { Appointment } from '@/types/appointments';

export default function DoctorDashboardPage() {
  const router = useRouter();
  const [sessionSnapshot] = useState(() => getAuthSession());
  const [date, setDate] = useState('2026-12-10');
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:30');
  const [fee, setFee] = useState(600);
  const [rxTarget, setRxTarget] = useState<Appointment | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [durationDays, setDurationDays] = useState(5);
  const [instructions, setInstructions] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [latestNotification, setLatestNotification] = useState<NotificationItem | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  useRealtimeEvents({
    userId: sessionSnapshot?.user?.userId,
    role: sessionSnapshot?.user?.role,
    onEvent: (evt) => {
      if (evt.notification) {
        setLatestNotification(evt.notification);
        setStatusMsg(`${evt.notification.title}: ${evt.notification.message}`);
      }
      setRefreshCounter((c) => c + 1);
    }
  });

  const handlePublishSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await apiRequest('/api/v1/appointments/slots', {
        method: 'POST',
        body: JSON.stringify({
          date,
          startTime,
          endTime,
          consultationFee: Number(fee)
        })
      });
      setStatusMsg(`Published slot for ${date} (${startTime} - ${endTime}).`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to create slot');
    }
  };

  const handleSubmitRx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxTarget) return;
    setStatusMsg(null);
    try {
      await apiRequest(`/api/v1/appointments/${rxTarget.appointmentId}/prescription`, {
        method: 'POST',
        body: JSON.stringify({
          diagnosis,
          medications: [
            { name: medName, dosage, durationDays: Number(durationDays) }
          ],
          instructions: instructions || undefined
        })
      });
      setStatusMsg(`Prescription added for ${rxTarget.appointmentId}.`);
      setRxTarget(null);
      setDiagnosis('');
      setMedName('');
      setDosage('');
      setInstructions('');
      setRefreshCounter((c) => c + 1);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save prescription');
    }
  };

  return (
    <RoleGuard allowedRoles={['DOCTOR']}>
      {(session) => (
        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                DOCTOR PORTAL
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                {session.user.fullName || session.user.email}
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

          {statusMsg && (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              {statusMsg}
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Clock className="h-5 w-5 text-sky-700" /> Publish Available Consultation Slot
            </h2>
            <form onSubmit={handlePublishSlot} className="mt-4 grid gap-3 sm:grid-cols-5">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                placeholder="HH:MM"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                placeholder="HH:MM"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={100}
                value={fee}
                onChange={(e) => setFee(Number(e.target.value))}
                placeholder="Fee (INR)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
              >
                Create Slot
              </button>
            </form>
          </section>

          {rxTarget && (
            <section className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-indigo-950">
                  <Stethoscope className="h-5 w-5" /> Write Prescription for {rxTarget.patientName} (
                  {rxTarget.appointmentId})
                </h2>
                <button
                  type="button"
                  onClick={() => setRxTarget(null)}
                  className="text-xs font-semibold text-indigo-700 hover:underline"
                >
                  Dismiss
                </button>
              </div>
              <form onSubmit={handleSubmitRx} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="Diagnosis"
                  className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Medication Name"
                  className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="Dosage (e.g. 500mg BD)"
                  className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  required
                  min={1}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  placeholder="Days"
                  className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Additional instructions"
                  className="sm:col-span-2 rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-lg bg-indigo-700 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  Save Prescription &amp; Complete Appointment
                </button>
              </form>
            </section>
          )}

          <AppointmentDirectory
            role="DOCTOR"
            refreshTrigger={refreshCounter}
            onSelectForRx={(appt) => setRxTarget(appt)}
          />
        </main>
      )}
    </RoleGuard>
  );
}
