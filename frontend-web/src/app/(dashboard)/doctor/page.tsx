'use client';

import { useRouter } from 'next/navigation';
import RoleGuard from '@/components/ui/RoleGuard';
import { clearAuthSession } from '@/lib/api';

export default function DoctorDashboardPage() {
  const router = useRouter();

  return (
    <RoleGuard allowedRoles={['DOCTOR']}>
      {(session) => (
        <main className="mx-auto max-w-5xl px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                DOCTOR PORTAL
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                {session.user.fullName || session.user.email}
              </h1>
            </div>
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
          <p className="mt-6 text-sm text-slate-600">
            Review assigned appointment requests, confirm slots in real time, open pre-signed patient reports, and write prescriptions.
          </p>
        </main>
      )}
    </RoleGuard>
  );
}
