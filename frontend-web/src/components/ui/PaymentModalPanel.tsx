'use client';

import { useCallback, useEffect, useState } from 'react';
import { CreditCard, RefreshCcw, RotateCcw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { apiRequest, getAuthSession } from '@/lib/api';
import { Appointment } from '@/types/appointments';
import { UserRole } from '@/types/auth';

interface PaymentRecord {
  paymentId: string;
  appointmentId: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  refundId?: string;
  refundReason?: string;
  errorCode?: string;
  errorDescription?: string;
  feeAmount: number;
  currency: string;
  status: 'CREATED' | 'PAID' | 'FAILED' | 'REFUNDED';
  createdAt: string;
}

interface PaymentModalPanelProps {
  appointment: Appointment;
  role: UserRole;
  onClose: () => void;
  onUpdated: () => void;
}

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailedResponse {
  error?: {
    code?: string;
    description?: string;
  };
}

interface RazorpayCheckoutInstance {
  on: (event: 'payment.failed', cb: (response: RazorpayFailedResponse) => void) => void;
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
  }
}

const loadRazorpayScript = (): Promise<boolean> => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function PaymentModalPanel({
  appointment,
  role,
  onClose,
  onUpdated
}: PaymentModalPanelProps) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: { items: PaymentRecord[] } }>(
        `/api/v1/payments/appointment/${appointment.appointmentId}`
      );
      setPayments(res.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payment records');
    } finally {
      setLoading(false);
    }
  }, [appointment.appointmentId]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleCheckout = async () => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK. Check your network.');
      }

      const orderRes = await apiRequest<{
        data: {
          orderId: string;
          amountPaise: number;
          feeAmount: number;
          currency: string;
          keyId: string;
        };
      }>('/api/v1/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ appointmentId: appointment.appointmentId })
      });

      const session = getAuthSession();
      const { orderId, amountPaise, currency, keyId } = orderRes.data;

      const rzp = new window.Razorpay({
        key: keyId,
        amount: amountPaise,
        currency,
        name: 'MediCare Cloud',
        description: `Consultation with ${appointment.doctorName}`,
        order_id: orderId,
        prefill: {
          name: session?.user?.fullName || appointment.patientName,
          email: session?.user?.email || ''
        },
        theme: { color: '#0f766e' },
        handler: async (response: RazorpayHandlerResponse) => {
          try {
            await apiRequest('/api/v1/payments/verify-order', {
              method: 'POST',
              body: JSON.stringify({
                appointmentId: appointment.appointmentId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });
            setStatusMsg('Payment verified via HMAC-SHA256! Consultation fee marked PAID.');
            await loadPayments();
            onUpdated();
          } catch (verifyErr) {
            setError(verifyErr instanceof Error ? verifyErr.message : 'Signature verification failed');
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            loadPayments();
          }
        }
      });

      rzp.on('payment.failed', async (failEvt: RazorpayFailedResponse) => {
        try {
          await apiRequest('/api/v1/payments/failure', {
            method: 'POST',
            body: JSON.stringify({
              appointmentId: appointment.appointmentId,
              razorpay_order_id: orderId,
              errorCode: failEvt.error?.code || 'CHECKOUT_FAILED',
              errorDescription: failEvt.error?.description || 'Payment declined or cancelled'
            })
          });
        } catch {
          // Non-blocking audit record
        }
        setError(
          `Payment failed: ${failEvt.error?.description || 'Transaction declined'}. You can safely retry.`
        );
        setBusy(false);
        loadPayments();
        onUpdated();
      });

      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Razorpay checkout');
      setBusy(false);
    }
  };

  const handleRefund = async (paymentId: string) => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ data: { refundId: string } }>(
        `/api/v1/payments/${paymentId}/refund`,
        {
          method: 'POST',
          body: JSON.stringify({
            appointmentId: appointment.appointmentId,
            reason: 'Patient/Admin initiated refund'
          })
        }
      );
      setStatusMsg(`Refund processed cleanly (${res.data.refundId}).`);
      await loadPayments();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund request failed');
    } finally {
      setBusy(false);
    }
  };

  const canPay =
    (role === 'PATIENT' || role === 'ADMIN') &&
    appointment.status !== 'CANCELLED' &&
    appointment.paymentStatus !== 'PAID' &&
    appointment.paymentStatus !== 'REFUNDED';

  return (
    <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-indigo-950">
          <CreditCard className="h-4 w-4 text-indigo-700" />
          Razorpay Payments &amp; Refunds — {appointment.appointmentId} (INR {appointment.feeAmount})
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-indigo-800 hover:underline"
        >
          Close Payments
        </button>
      </div>

      {canPay && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-200 bg-white p-3">
          <div className="text-xs text-slate-600">
            <span className="font-semibold text-slate-900">Server-Locked Amount:</span> INR{' '}
            {appointment.feeAmount} • Verified via Razorpay Checkout + HMAC-SHA256
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleCheckout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
          >
            {appointment.paymentStatus === 'FAILED' ? (
              <>
                <RefreshCcw className="h-3.5 w-3.5" />
                {busy ? 'Opening Checkout...' : 'Retry Payment (Razorpay Test)'}
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy ? 'Opening Checkout...' : `Pay INR ${appointment.feeAmount}`}
              </>
            )}
          </button>
        </div>
      )}

      {error && (
        <div className="mt-2 flex items-center gap-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMsg && (
        <div className="mt-2 rounded border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          {statusMsg}
        </div>
      )}

      <div className="mt-3 space-y-2">
        {loading ? (
          <p className="text-xs text-slate-500">Loading transaction ledger...</p>
        ) : payments.length === 0 ? (
          <p className="text-xs text-slate-500">No Razorpay payment orders initiated yet.</p>
        ) : (
          payments.map((pay) => (
            <div
              key={pay.paymentId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-900">
                  {pay.paymentId} • {pay.status} • INR {pay.feeAmount}
                </div>
                <div className="text-slate-500">
                  Order: {pay.razorpayOrderId}
                  {pay.razorpayPaymentId ? ` • PayID: ${pay.razorpayPaymentId}` : ''}
                  {pay.refundId ? ` • RefundID: ${pay.refundId}` : ''}
                </div>
                {pay.errorDescription && (
                  <div className="text-rose-600">Failure: {pay.errorDescription}</div>
                )}
              </div>

              {(role === 'PATIENT' || role === 'ADMIN') && pay.status === 'PAID' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRefund(pay.paymentId)}
                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  <RotateCcw className="h-3 w-3" /> Request Refund
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
