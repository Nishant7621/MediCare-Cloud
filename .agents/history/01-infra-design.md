# Task 01 — AWS Serverless Infrastructure & Single-Table DynamoDB Design

## Date
December 5, 2026

## 1. Architecture Approaches Compared

### A. Database Design: Single-Table DynamoDB vs Multi-Table
1. **Multi-Table Approach:** Separate tables (`Users`, `Slots`, `Appointments`, `Reports`, `AuditLogs`). Increases CloudFormation management, causes cross-table scatter queries, and breaks COE single-table instruction.
2. **Single-Table Design (Recommended — `MediCareTable`):** Stores all entities in one on-demand DynamoDB table (`PAY_PER_REQUEST`) using composite keys (`PK`, `SK`) plus 2 Global Secondary Indexes (`GSI1`, `GSI2`) and `ttl` auto-expiry for OTPs/WebSocket connections.

### B. Cognito Email + OTP Auth: Native `EMAIL_OTP` vs `CUSTOM_AUTH` Flow
1. **Native Cognito `SignInPolicy (EMAIL_OTP)`:** Requires `EmailConfiguration: DEVELOPER` (Amazon SES production access). In AWS SES Sandbox Mode, evaluators testing with unverified personal emails get rejected.
2. **Cognito Registration OTP (`CONFIRM_WITH_CODE`) + `ALLOW_CUSTOM_AUTH` Email OTP Login (Recommended):**
   - Keeps Cognito on Free Tier (`50,000 MAUs`), issues real AWS Cognito JWTs verified against Cognito JWKS, supports Email OTP at registration (`SignUp` + `ConfirmSignUp`) and Email OTP at login via Cognito Custom Auth triggers (`DefineAuthChallenge`, `CreateAuthChallenge`, `VerifyAuthChallengeResponse`) with SES + optional SMTP delivery.

---

## 2. DynamoDB Single-Table Access Patterns (`MediCareTable`)

| Entity | `PK` | `SK` | `GSI1PK` / `GSI1SK` | `GSI2PK` / `GSI2SK` |
| :--- | :--- | :--- | :--- | :--- |
| **User Profile** | `USER#<userId>` | `PROFILE` | `ROLE#<role>` / `USER#<createdAt>#<userId>` | `EMAIL#<email>` / `USER#<userId>` |
| **Doctor Slot** | `DOCTOR#<doctorId>` | `SLOT#<date>#<slotId>` | `SLOT_DATE#<date>` / `<status>#<slotId>` | `ENTITY#SLOT` / `<date>#<slotId>` |
| **Appointment** | `APPT#<apptId>` | `META` | `ENTITY#APPT` / `<date>#<status>#<apptId>` | `PATIENT#<patientId>` / `<date>#<apptId>` |
| **Doctor Appt Index** | `DOCTOR#<doctorId>` | `APPT#<date>#<apptId>` | `STATUS#<status>` / `<date>#<apptId>` | — |
| **Report Metadata** | `APPT#<apptId>` | `REPORT#<reportId>` | `PATIENT_REPORT#<patientId>` / `<createdAt>#<reportId>` | `ENTITY#REPORT` / `<createdAt>#<reportId>` |
| **Prescription** | `APPT#<apptId>` | `PRESCRIPTION` | `PATIENT_RX#<patientId>` / `<createdAt>` | — |
| **Payment Record** | `APPT#<apptId>` | `PAYMENT#<paymentId>` | `PAYMENT_STATUS#<status>` / `<createdAt>#<paymentId>` | `RAZORPAY#<orderId>` / `<paymentId>` |
| **Notification** | `USER#<userId>` | `NOTIF#<timestamp>#<notifId>` | — | — |
| **Audit Log** | `AUDIT#<yyyy-mm-dd>` | `LOG#<timestamp>#<logId>` | `AUDIT_ACTOR#<actorId>` / `<timestamp>#<logId>` | `ENTITY#AUDIT` / `<timestamp>#<logId>` |
| **WebSocket Conn** | `WSCONN#<connectionId>` | `META` | `WS_USER#<userId>` / `<connectionId>` | — |
| **OTP / Rate Limit** | `SECURITY#<type>#<key>` | `META` | *(uses `ttl` epoch auto-cleanup)* | — |

---

## 3. Round 2 Viva Q&A
- **Q: Why use `PAY_PER_REQUEST` instead of Provisioned RCU/WCU on DynamoDB?**
  - **A:** Zero idle cost on AWS Free Tier / assignment evaluation while automatically scaling to burst traffic (like seeding 1,000+ records).
- **Q: How are S3 medical reports kept strictly private?**
  - **A:** `PrivateReportsBucket` enables all 4 `PublicAccessBlockConfiguration` flags. Direct S3 URLs return `403 Access Denied`. Authorized patients/doctors receive short-lived signed URLs (`GetObjectCommand`, 5-minute TTL) only after RBAC & ownership verification.
