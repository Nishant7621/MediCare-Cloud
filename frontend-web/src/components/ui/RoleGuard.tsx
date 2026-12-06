'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert, LogOut } from 'lucide-react';
import { clearAuthSession, getAuthSession } from '@/lib/api';
import { AuthSession, UserRole } from '@/types/auth';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: (session: AuthSession) => React.ReactNode;
}

export default function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const current = getAuthSession();
    if (!current) {
      router.replace('/login');
      return;
    }
    setSession(current);
    setChecked(true);
  }, [router]);

  if (!checked || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-600">
        Verifying session...
      </div>
    );
  }

  if (!allowedRoles.includes(session.user.role)) {
    const homeRoute = `/${session.user.role.toLowerCase()}`;
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            403 — Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Signed in as <span className="font-semibold">{session.user.role}</span>. This portal requires{' '}
            <span className="font-semibold">{allowedRoles.join(' / ')}</span> access.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={homeRoute}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Go to My Portal
            </Link>
            <button
              type="button"
              onClick={() => {
                clearAuthSession();
                router.push('/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Switch Account
            </button>
          </div>
        </div>
      </main>
    );
  }

  return <>{children(session)}</>;
}
