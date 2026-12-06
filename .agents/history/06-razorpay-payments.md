# Task 06 — Razorpay Test Payment Integration (Checkout, Failure Recovery & Refunds)

## Date
December 6, 2026

## 1. Architecture & Tamper Protection (9-Step Flow)
1. **Why Never Expose `RAZORPAY_KEY_SECRET` to Client:**
   - Creating a Razorpay order and verifying HMAC signatures require `RAZORPAY_KEY_SECRET`. Keeping order creation server-side (`POST /api/v1/payments/create-order`) prevents clients from modifying consultation fees in DevTools before checkout.
2. **Timing-Safe HMAC-SHA256 Verification:**
   - Upon checkout callback (`POST /api/v1/payments/verify-order`), the backend computes `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` and compares digests with `crypto.timingSafeEqual` to eliminate timing side-channel leaks.
3. **Single-Table Atomic Sync (`MediCareTable`):**
   - Payment records use `PK = APPT#<appointmentId>`, `SK = PAYMENT#<paymentId>`, `GSI1PK = PAYMENT_STATUS#<status>`, and `GSI2PK = RAZORPAY#<razorpayOrderId>`.
   - Payment completion and refunds run via `TransactWriteCommand` so `PAYMENT`, `APPOINTMENT#META`, and `DOCTOR_APPT_INDEX` remain consistent.
4. **Failure Recovery & Refunds:**
   - Checkout errors call `POST /api/v1/payments/failure`, allowing immediate retry with a fresh order.
   - Authorized refunds (`POST /api/v1/payments/:paymentId/refund`) invoke Razorpay's Refund API, transition status to `REFUNDED`, write an immutable `AUDIT_LOG`, and dispatch WebSocket + email notifications.

## 2. Interview / Viva Q&A
- **Q: How do you prevent a user from manipulating the consultation fee in the browser before paying?**
  - **A:** The frontend only submits `{ appointmentId }` to `POST /api/v1/payments/create-order`. The backend fetches the authoritative `feeAmount` from DynamoDB and locks that amount on Razorpay's server before returning `orderId`.
- **Q: Why compare signatures with `crypto.timingSafeEqual` instead of `===`?**
  - **A:** Standard string equality short-circuits on the first mismatched byte, leaking timing side-channel information; `timingSafeEqual` compares equal-length buffers in constant time.
