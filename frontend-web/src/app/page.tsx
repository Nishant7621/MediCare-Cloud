import { ShieldCheck, CalendarCheck, FileLock2, Activity } from 'lucide-react';
import HomeAuthActions from '@/components/ui/HomeAuthActions';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-12">
      <div className="mb-6 inline-flex w-fit items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 border border-teal-200">
        <ShieldCheck className="h-4 w-4" />
        AWS Serverless • Private S3 Clinical Vault
      </div>

      <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
        MediCare Cloud
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-slate-600">
        Role-based Doctor Appointment &amp; Private Report System powered by AWS Lambda,
        DynamoDB, Cognito Email OTP, and time-limited S3 pre-signed storage.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <CalendarCheck className="h-6 w-6 text-teal-700" />
          <h2 className="mt-3 font-semibold text-slate-900">Patient Booking</h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse verified doctors, reserve slots, and complete Razorpay test payments.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <FileLock2 className="h-6 w-6 text-teal-700" />
          <h2 className="mt-3 font-semibold text-slate-900">Private Medical Reports</h2>
          <p className="mt-1 text-sm text-slate-600">
            Encrypted PDF/JPG/PNG uploads (max 5 MB) accessible solely via pre-signed URLs.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <Activity className="h-6 w-6 text-teal-700" />
          <h2 className="mt-3 font-semibold text-slate-900">Real-Time &amp; Offline Sync</h2>
          <p className="mt-1 text-sm text-slate-600">
            Live WebSocket status updates across web and offline-capable Android mobile.
          </p>
        </div>
      </div>

      <HomeAuthActions />
    </main>
  );
}
