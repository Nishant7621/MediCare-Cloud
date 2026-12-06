'use client';

import { useRouter } from 'next/navigation';
import RoleGuard from '@/components/ui/RoleGuard';
import { clearAuthSession } from '@/lib/api';

export default function PatientDashboardPage() {
  const router = useRouter();

  return (
    <RoleGuard allowedRoles={['PATIENT']}>
      {(session) => (
        <main className="mx-auto max-w-5xl px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                PATIENT PORTAL
              </span>
              <h1 className="mt-2 text-2xl font-bold text-slate-900">
                Welcome, {session.user.fullName || session.user.email}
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
            Book doctor slots, pay via Razorpay Test, upload private medical PDF/JPG/PNG reports, and track live status updates.
          </p>
        </main>
      )}
    </RoleGuard>
  );
}
