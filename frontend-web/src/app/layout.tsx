import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MediCare Cloud | Doctor Appointments & Private Clinical Reports',
  description:
    'Serverless multi-role telehealth appointment scheduling and private medical report platform.'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
