'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { clearAuthSession, getAuthSession } from '@/lib/api';
import { AuthSession } from '@/types/auth';

export default function HomeAuthActions() {
  const [session, setSession] = useState<AuthSession | null>(null);

  useEffect(() => {
    setSession(getAuthSession());
  }, []);

  if (session?.user?.role) {
    const portalHref = `/${session.user.role.toLowerCase()}`;
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          href={portalHref}
          className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Open {session.user.role} Dashboard
        </Link>
        <button
          type="button"
          onClick={() => {
            clearAuthSession();
            setSession(null);
          }}
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
        >
          Sign Out ({session.user.email})
        </button>
      </div>
    );
  }

  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <Link
        href="/login"
        className="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
      >
        Login with Email + OTP
      </Link>
      <Link
        href="/register"
        className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        Create Account
      </Link>
    </div>
  );
}
