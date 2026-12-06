# Task 07 — Admin Analytics Charts, Audit Console & API Security Hardening

## Date
December 6, 2026

## 1. Security Hardening Controls
1. **Rate Limiting (`express-rate-limit`):**
   - General API limiter (`config.rateLimitMaxRequests` per `config.rateLimitWindowMs`) plus stricter `/api/v1/auth` OTP/login limiter (`20` req/min) returning HTTP `429` with standard `RateLimit-*` headers.
2. **HTML / XSS Sanitization & Injection Pattern Blocking:**
   - Recursive input middleware strips HTML tags (`<script>`, inline event handlers, `javascript:` URIs) from string fields in `req.body` and `req.query`.
   - Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`), NoSQL operator keys (`$ne`, `$gt`, `$where`), and classic SQL injection patterns (`UNION SELECT`, `; DROP TABLE`, `' OR '1'='1`) with `HTTP 400`.
3. **RBAC-Gated Admin Analytics & Audit Explorer:**
   - `GET /api/v1/admin/metrics` uses projected DynamoDB `GSI1` (`ENTITY#APPT`) queries to compute daily appointment series, status counts, and paid revenue without exposing PHI to lower roles (`PATIENT`/`DOCTOR` blocked with `403`).

## 2. Interview / Viva Q&A
- **Q: Why project only `date`, `status`, `paymentStatus`, and `feeAmount` when computing Admin metrics in DynamoDB?**
  - **A:** `ProjectionExpression` reduces data transfer over the wire and keeps aggregation loops fast while avoiding returning sensitive clinical notes or patient emails in analytics calls.
- **Q: How does the backend protect against XSS and injection attacks despite using NoSQL DynamoDB?**
  - **A:** All inputs pass through `sanitizeAndGuardInput` (stripping HTML/XSS and blocking `$`-prefixed operator keys and SQLi signatures) before strict Zod schema validation and parameterized `ExpressionAttributeValues` in `@aws-sdk/lib-dynamodb`.
