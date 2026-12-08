# MediCare Cloud — Serverless Doctor Appointment & Private Clinical Report Platform

Serverless multi-role Healthcare Appointment & Private Medical Report System engineered strictly on **AWS Serverless Infrastructure** (AWS Lambda, API Gateway HTTP & WebSockets, DynamoDB Single-Table, Private S3 with Pre-signed URLs, AWS Cognito Email OTP, and AWS Amplify Hosting).

---

## Live Cloud Deployment (`ap-southeast-2` Sydney)

- **Demo Video (YouTube — 2:59, under 3 min):** https://youtu.be/mFvEvvah6uw
  - [x] **2 Roles** (Patient Booking + Doctor Confirmation & Digital Prescription)
  - [x] **Offline** (Android APK working offline with cached local data)
  - [x] **Upload** (Private S3 Medical Report Upload & Pre-signed URL Access)
  - [x] **Payment Fail** (Razorpay Test Mode Failure Handling & Safe Retry)
- **Project Drive Folder (Screenshots, Demo & Artifacts):** https://drive.google.com/drive/folders/11YIG5TRSzTdXmTmKTxYlgJHG6FHmjLMt
- **Hosted Web App (AWS Amplify):** https://main.d1zxso3shys0p7.amplifyapp.com
- **Android APK Download (Expo EAS):** https://expo.dev/artifacts/eas/ZTtdlW3QI2yLWxPHnZxqn4Qw_XxjABA2McyWFA7L9HY.apk
- **Android EAS Build & QR Install:** https://expo.dev/accounts/nishant7621s-team/projects/medicare-cloud/builds/7d5c329a-a03d-44d6-a4ff-deab20c4f715
- **HTTP API Gateway:** https://lphms0hr9j.execute-api.ap-southeast-2.amazonaws.com/prod
- **WebSocket API Gateway:** wss://e545281b3l.execute-api.ap-southeast-2.amazonaws.com/prod
- **Database Table:** `MediCareTable-prod` (DynamoDB Single-Table seeded with **1,050 records**)
- **Private Report Bucket:** `medicare-cloud-reports-973414418540-prod` (`BlockPublicAcls: true`, pre-signed 300s URLs only)
- **Live Health Endpoint:** https://lphms0hr9j.execute-api.ap-southeast-2.amazonaws.com/prod/api/v1/health

### Verified Quality & Performance Metrics
- **Backend Automated Tests (`tests/`):** **21/21 suites passed, 74/74 tests passed** (`96.72%` Statements/Lines, `73.73%` Branches, `100%` Functions — exceeds `>= 70%` target).
- **Live Web Lighthouse Audit (`https://main.d1zxso3shys0p7.amplifyapp.com/`):**
  - Performance: **97**
  - Accessibility: **100**
  - Best Practices: **96**
  - SEO: **100**

---

## Repository Structure

```text
MediCare-Cloud/
├── .agents/               # Engineering instructions, skill specs, and task history + Viva Q&A
├── frontend-web/          # Next.js (App Router) web application (Patient, Doctor, Admin)
├── frontend-mobile/       # React Native (Expo) Android app with offline SQLite sync & EAS APK config
├── backend/               # Node.js Express API packaged for AWS Lambda (Controller-Service-DAO)
├── infra/                 # AWS SAM CloudFormation JSON template (sam_template_prod.json)
├── tests/                 # Automated Jest + Supertest + aws-sdk-client-mock test suite
├── postman_collection.json
└── .env.example
```

---

## Architecture Overview

* **Web Client:** Next.js 15 App Router static export hosted on AWS Amplify (`main` branch).
* **Mobile Client:** React Native Expo SDK 52 with `expo-sqlite` offline cache & NetInfo auto-sync queue (`frontend-mobile/eas.json` configured for standalone `.apk` builds).
* **API & Compute:** AWS API Gateway (HTTP + WebSocket) backed by AWS Lambda (`nodejs22.x`, zero EC2).
* **Database:** Amazon DynamoDB Single-Table Design (`PK`, `SK`, `GSI1`, `GSI2`) storing users, doctor slots, appointments, prescriptions, payments, notifications, WebSocket connections, and immutable audit logs.
* **Private Report Storage:** Amazon S3 Private Bucket (`AES256`, public access blocked) with Multer 2.x magic-byte validation (`PDF`/`JPG`/`PNG`, max 5 MB) and time-limited S3 pre-signed URLs.
* **Authentication & Security:** Amazon Cognito Email + 6-digit OTP (`CUSTOM_AUTH` triggers), RS256 JWKS verification, RBAC (`PATIENT`, `DOCTOR`, `ADMIN`), rate limiting (`express-rate-limit`), and recursive XSS/SQL/NoSQL injection guards.
* **Payments:** Razorpay Test Mode server-locked orders, timing-safe `HMAC-SHA256` signature verification, failure recovery, refunds, and webhook verification.

---

## Quick Start (< 10 Minutes)

### 1. Environment Setup
```bash
cp .env.example .env
# Populate RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, COGNITO_*, and SMTP_* (optional Gmail App Password)
```

### 2. Backend & Automated Tests
```bash
cd backend && npm install
cd ../tests && npm install && npm run test:coverage
# Run local Express server:
cd ../backend && npm run dev
```

### 3. Next.js Web App
```bash
cd frontend-web && npm install
npm run dev     # http://localhost:3000
npm run build   # Static export to frontend-web/out/
```

### 4. Expo Mobile App & Standalone Android APK
```bash
cd frontend-mobile && npm install
npm run lint            # TypeScript check
npm run export:android  # Hermes Android bundle export (dist/)
# Build shareable APK via Expo EAS Cloud:
npx eas-cli login && npm run build:apk
# Or build locally with Android SDK + JDK 17:
npx expo prebuild --platform android && cd android && ./gradlew assembleRelease
# Output APK: frontend-mobile/android/app/build/outputs/apk/release/app-release.apk
# Install on USB device/emulator: adb install -r app-release.apk
```

### 5. AWS SAM Deployment & DynamoDB Seed
```bash
sam validate -t infra/sam_template_prod.json --region ap-southeast-2
sam build -t infra/sam_template_prod.json
sam deploy --template-file .aws-sam/build/template.yaml --stack-name medicare-cloud-prod --region ap-southeast-2 --resolve-s3 --capabilities CAPABILITY_IAM
cd backend && npm run seed   # Writes 1,050 test records to MediCareTable-prod
```

---

## Estimated AWS Monthly Cost (Low/Moderate Traffic — `ap-southeast-2`)

| AWS Service | Configuration | Est. Monthly Cost (USD) |
|---|---|---|
| **AWS Lambda** | 5 functions, 512 MB, ~50k invocations/mo | **\$0.00** (Free Tier) |
| **API Gateway (HTTP + WS)** | ~50k requests + WS messages | **\$0.00 – \$0.10** |
| **Amazon DynamoDB** | `PAY_PER_REQUEST`, ~1,050–10k items (< 50 MB) | **\$0.00 – \$0.50** |
| **Amazon S3 (Private Reports)** | < 5 GB encrypted medical PDFs/images | **\$0.00 – \$0.15** |
| **Amazon Cognito** | < 50,000 MAUs | **\$0.00** (Free Tier) |
| **AWS Amplify Hosting** | Static Next.js export + CDN bandwidth | **\$0.00 – \$0.50** |
| **Estimated Total** | **Pure Pay-Per-Use Serverless** | **~ \$0.00 – \$1.25 / mo** |

---

## What I Would Build With 1 More Week

1. **AWS WAF + CloudWatch Alarms:** Attach AWS WAF rate rules and CloudWatch Error/Latency SNS alerts on `MediCareHttpApi` and `MediCareApiFunction`.
2. **EventBridge Appointment Reminders:** Scheduled Lambda cron dispatching 24-hour and 1-hour patient email/push reminders before confirmed consultations.
3. **HL7 FHIR Export & PDF Prescriptions:** Generate signed PDF prescriptions stored in Private S3 alongside FHIR JSON interoperability exports.
4. **End-to-End Playwright + Detox CI Pipeline:** Automated GitHub Actions running Jest, Playwright E2E flows, Lighthouse budgets, and SAM deployments per PR.
