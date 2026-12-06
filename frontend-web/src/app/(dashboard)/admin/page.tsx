'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import RoleGuard from '@/components/ui/RoleGuard';
import AppointmentDirectory from '@/components/ui/AppointmentDirectory';
import AdminAnalyticsPanel from '@/components/ui/AdminAnalyticsPanel';
import AuditLogTable from '@/components/ui/AuditLogTable';
import NotificationBell from '@/components/ui/NotificationBell';
import { clearAuthSession, getAuthSession } from '@/lib/api';
import { NotificationItem, useRealtimeEvents } from '@/hooks/useRealtimeEvents';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [sessionSnapshot] = useState(() => getAuthSession());
  const [latestNotification, setLatestNotification] = useState<NotificationItem | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  useRealtimeEvents({
    userId: sessionSnapshot?.user?.userId,
    role: sessionSnapshot?.user?.role,
    onEvent: (evt) => {
      if (evt.notification) {
        setLatestNotification(evt.notification);
      }
      setRefreshCounter((c) => c + 1);
    }
  });

  return (
    <RoleGuard allowedRoles={['ADMIN']}>
      {(session) => (
        <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                ADMIN PORTAL
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                Operations &amp; Audit Console
              </h1>
              <p className="text-xs text-slate-500">Signed in: {session.user.email}</p>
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

          <AdminAnalyticsPanel refreshTrigger={refreshCounter} />
          <AuditLogTable refreshTrigger={refreshCounter} />
          <AppointmentDirectory role="ADMIN" refreshTrigger={refreshCounter} />
        </main>
      )}
    </RoleGuard>
  );
}
