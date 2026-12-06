# Task 09 — Production AWS Cloud Deployment, Seeding & Live QA

## Date
December 6, 2026

## 1. Deployed AWS Infrastructure (`ap-southeast-2` Sydney)
- **CloudFormation Stack:** `medicare-cloud-prod` (`CREATE_COMPLETE` / `UPDATE_COMPLETE`)
- **HTTP API URL:** `https://lphms0hr9j.execute-api.ap-southeast-2.amazonaws.com/prod`
- **WebSocket API URL:** `wss://e545281b3l.execute-api.ap-southeast-2.amazonaws.com/prod`
- **DynamoDB Table:** `MediCareTable-prod` (seeded with `1050/1050` synthetic clinical records)
- **Private S3 Bucket:** `medicare-cloud-reports-973414418540-prod`
- **Cognito User Pool:** `ap-southeast-2_2N9Srf2I5` (Client: `jn62fa9d4b0i9b71srue04n31`)
- **Hosted Web App (AWS Amplify):** `https://main.d1zxso3shys0p7.amplifyapp.com` (App ID: `d1zxso3shys0p7`)

## 2. Production Smoke Issues Found & Resolved
1. **API Gateway Named Stage Prefix (`/prod`) in Lambda:**
   - Initial live `GET /prod/api/v1/health` returned Express 404 because API Gateway HTTP API v2 preserves `/prod` inside `rawPath`.
   - Fixed `backend/src/handlers/apiHandler.js` with `stripStagePrefix(path, stage)` and covered with a staged unit test in `tests/unit/health.test.js`.
2. **Next.js Static Export & Amplify Route Paths:**
   - Configured `output: 'export'` and `trailingSlash: true` in `frontend-web/next.config.ts` and cleared stale `.next` artifacts so `/`, `/login/`, `/register/`, `/patient/`, `/doctor/`, and `/admin/` all resolve with `HTTP 200`.

## 3. Verified Live QA Results
- **Live Health Check:** `https://lphms0hr9j.execute-api.ap-southeast-2.amazonaws.com/prod/api/v1/health` -> `200 OK` (`medicare-cloud-api`, `prod`, `ap-southeast-2`).
- **Amplify Routes:** All 6 Next.js routes returned `HTTP 200`.
- **Lighthouse Audit:** Performance `97`, Accessibility `100`, Best Practices `96`, SEO `100`.
