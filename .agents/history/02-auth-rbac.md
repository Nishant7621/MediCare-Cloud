# Task 02 — Authentication (Email + OTP) & Role-Based Access Control (RBAC)

## Date
December 6, 2026

## 1. Approaches Evaluated
1. **Custom JWT + Manual Password Table in DynamoDB:** Simpler locally, but fails the AWS architecture expectation for AWS Cognito integration and puts password hashing/OTP storage risk on application code.
2. **AWS Cognito Email + OTP (`SignUp` / `ConfirmSignUp` + `CUSTOM_AUTH` OTP Login) + DynamoDB User Profile (Recommended):**
   - Uses AWS Cognito User Pool for secure passwordless/OTP authentication and RS256 JWT tokens verified via Cognito's public JWKS endpoint (`jwks-rsa`).
   - Stores user profile (`USER#<userId>`, `SK: PROFILE`, `role`, `fullName`, `email`) in DynamoDB `MediCareTable` (`GSI2` lookup by `EMAIL#<email>`).
   - Enforces strict RBAC (`PATIENT`, `DOCTOR`, `ADMIN`) across both backend Express middleware (`requireRole`) and Next.js / Expo role routes.

## 2. Security Controls
- **No Fake Login:** Every login & registration verifies a real Cognito 6-digit OTP sent to email.
- **Privilege Escalation Prevention:** Public `/auth/register` validates via Zod schema allowing only `PATIENT` or `DOCTOR` — any attempt to pass `role: "ADMIN"` is rejected with `400/403`.
- **Route Isolation:** `requireRole('ADMIN')` blocks `PATIENT` and `DOCTOR` JWTs from accessing `/api/v1/admin/*` (`403 Forbidden`). Next.js `/admin` also blocks non-admin users cleanly.

## 3. Round 2 Viva Q&A
- **Q: How do you verify Cognito JWTs inside Lambda without storing a JWT secret in code?**
  - **A:** Using `jwks-rsa`, the middleware fetches AWS Cognito's public RSA keys from `https://cognito-idp.<region>.amazonaws.com/<poolId>/.well-known/jwks.json`, verifies the RS256 signature, issuer (`iss`), and expiry (`exp`), with zero hardcoded secrets.
- **Q: What happens if a patient changes the URL directly in the browser to `/admin` or calls `/api/v1/admin/stats`?**
  - **A:** Backend `requireRole('ADMIN')` checks `req.user.role` extracted from the verified JWT/DynamoDB profile and rejects immediately with `HTTP 403 Forbidden`, while the Next.js `/admin` guard blocks UI access too.
