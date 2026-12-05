# MediCare Cloud — Engineering & Architecture Instructions

## 1. Domain & Scope
**MediCare Cloud** is a serverless Doctor Appointment & Private Clinical Report System built for three roles:
- **Patient:** Registers/logs in via Email + OTP, searches doctors/slots, books appointments, pays consultation fees (Razorpay Test), uploads private medical reports (PDF/JPG/PNG, max 5 MB), views prescriptions, and receives real-time status updates and notifications.
- **Doctor:** Views assigned patient schedules, confirms or completes appointments in real time, reviews patient medical reports via temporary S3 pre-signed URLs, and issues digital prescriptions.
- **Admin:** Monitors system metrics (daily & status-wise appointment counts), reviews immutable DynamoDB audit logs, manages users/doctors, and views compliance reports. Lower roles (`PATIENT`, `DOCTOR`) are strictly blocked from `/admin/*` pages and admin endpoints.

---

## 2. Hard Infrastructure Constraints (AWS Serverless Only)
- **No EC2, No MySQL, No MongoDB, No Render.**
- **Backend Compute:** AWS Lambda (`backend/` Node.js 24 + Express wrapped via `serverless-http` + dedicated WebSocket handlers) behind **AWS API Gateway** (HTTP API + WebSocket API).
- **Database:** **Amazon DynamoDB** using **Single-Table Design** (`MediCareTable`) with `PK`, `SK`, `GSI1PK`/`GSI1SK` (entity/status/date queries), and `GSI2PK`/`GSI2SK` (user/audit queries). Stores core entities AND immutable audit logs.
- **File Storage:** **Private Amazon S3 Bucket** (`BlockPublicAcls: true`). Use **Multer** (`memoryStorage`, max `5 MB`, allowed MIME/magic bytes `application/pdf`, `image/jpeg`, `image/png`) and/or **S3 Pre-signed URLs**. Store only the `s3Key` in DynamoDB; never expose public bucket URLs.
- **Authentication:** **AWS Cognito User Pool** with Email + OTP enabled for both Registration and Login, verified via JWT middleware (`PATIENT`, `DOCTOR`, `ADMIN`).
- **IaC:** CloudFormation JSON template at `/infra/sam_template_prod.json`, deployed via AWS SAM CLI (`sam build` / `sam deploy`).
- **Secrets:** Never commit secrets or API keys. Reference `.env` locally and Parameter Store / Lambda env vars in SAM.

---

## 3. Repository & Industry Folder Standards

### Root Layout
- `/frontend-web` — Next.js (App Router, TypeScript, Tailwind CSS)
- `/frontend-mobile` — React Native (Expo, TypeScript, Expo Router, SQLite + NetInfo)
- `/backend` — AWS Lambda Node.js Express API
- `/infra` — `sam_template_prod.json` (CloudFormation JSON)
- `/tests` — Jest + Supertest + AWS SDK mocks (`>= 70%` coverage minimum; aim `90%+`)
- `/postman_collection.json` — Keep updated whenever any endpoint is added or changed
- `/.agents/history/` — Record every implemented module + Round 2 Viva Q&A

### `/backend` Layered Pattern (Controller -> Service -> DAO)
- `src/config/` — AWS clients (DynamoDB DocumentClient, S3Client, Cognito), env loader
- `src/routes/` — Express route bindings + middleware chains ONLY (no business logic)
- `src/middlewares/` — `authMiddleware` (JWT/Cognito), `rbacMiddleware`, `rateLimitMiddleware`, `validateMiddleware` (Zod + sanitization), `uploadMiddleware` (Multer 5 MB PDF/JPG/PNG)
- `src/controllers/` — Parse validated HTTP req/res, invoke services
- `src/services/` — Business rules, Razorpay integration, WebSocket push, notifications, audit log writes
- `src/dao/` — Pure DynamoDB single-table access (`Get`, `Put`, `Update`, `Query` with pagination)
- `src/models/` — Zod schemas & DynamoDB key builders (`PK`/`SK`)
- `src/handlers/` — `apiHandler.js` (`serverless-http`), WebSocket `$connect`/`$disconnect`/`$default`
- `src/utils/` — Logger, custom HTTP errors, magic-byte file validator, XSS/injection sanitizer

### `/frontend-web` Next.js App Router Structure
- `src/app/(auth)/` — Login (Email + OTP), Register, OTP Verification
- `src/app/(dashboard)/patient/` — Book slot, Razorpay checkout, upload reports, live status
- `src/app/(dashboard)/doctor/` — Schedule, confirm slots, view pre-signed reports, add prescription
- `src/app/(dashboard)/admin/` — Daily + status-wise charts, audit logs, 1,000+ record explorer
- `src/components/ui/` — Reusable accessible components (target Lighthouse > 85, load < 2s)
- `src/components/charts/` — Admin analytics visualizations
- `src/lib/` — Fetch wrapper (auto-attaches JWT, handles 401/403/429), WebSocket client

### `/frontend-mobile` React Native (Expo) Structure
- `src/app/` — Expo Router screens matching Web roles & Cognito OTP login
- `src/db/` — Expo SQLite tables (`cached_appointments`, `cached_prescriptions`, `offline_sync_queue`)
- `src/services/` — API client + `syncManager.ts` (`NetInfo` listener auto-syncs offline queue when online)
- `src/components/` — Mobile UI cards, offline banner, document picker upload (PDF/JPG/PNG <= 5 MB)

---

## 4. Mandatory Feature & Quality Rules
1. **Email + OTP Auth:** Real Cognito OTP verification on register & login (no fake bypass).
2. **RBAC:** Enforce role guards in both backend middleware and Next.js/Mobile routes.
3. **1,000+ Records CRUD:** Deterministic seed script populating `>= 1,000` DynamoDB items supporting search, status/date filters, and cursor pagination.
4. **S3 Private Reports:** Reject `> 5 MB` or non-PDF/JPG/PNG uploads; store `s3Key` in DynamoDB; serve downloads only via short-lived Pre-signed URLs.
5. **Real-Time Status:** Broadcast appointment confirmation & prescription updates via API Gateway WebSockets without page reload.
6. **Razorpay Test:** Handle Success, Payment Failure, and Refund cleanly with signature verification and status sync.
7. **Notifications & Audit Logs:** Emit in-app + email notifications; log `{ actorId, actorRole, action, entityType, entityId, changes, timestamp }` to DynamoDB on every state mutation or sensitive read.
8. **Security:** Rate limiting, strict schema validation, HTML/XSS sanitization, and NoSQL/SQL injection pattern blocking—all verified by automated tests.
9. **Workflow Discipline:** Build one feature at a time (DB/IaC -> Backend + TDD Tests -> Web -> Mobile -> Verify -> Commit -> Update `postman_collection.json` & `.agents/history/`). Target 40+ clean commits authored as `Nishant Jha`.
