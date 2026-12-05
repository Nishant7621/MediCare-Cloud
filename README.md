# MediCare Cloud — Serverless Doctor Appointment & Private Clinical Report Platform

Serverless multi-role Healthcare Appointment & Private Medical Report System engineered strictly on **AWS Serverless Infrastructure** (AWS Lambda, API Gateway HTTP & WebSockets, DynamoDB Single-Table, Private S3 with Pre-signed URLs, and AWS Cognito Email OTP).

---

## Repository Structure

```text
MediCare-Cloud/
├── .agents/               # Engineering instructions, skill specs, and task history + Viva Q&A
├── frontend-web/          # Next.js (App Router) web application (Patient, Doctor, Admin)
├── frontend-mobile/       # React Native (Expo) Android app with offline SQLite sync
├── backend/               # Node.js Express API packaged for AWS Lambda (Controller-Service-DAO)
├── infra/                 # AWS SAM CloudFormation JSON template (sam_template_prod.json)
├── tests/                 # Automated Jest + Supertest suite (>= 70% backend coverage)
├── postman_collection.json
└── .env.example
```

---

## Architecture Overview

* **Web Client:** Next.js App Router (hosted on AWS Amplify / Vercel)
* **Mobile Client:** React Native Expo Android APK with SQLite offline storage & NetInfo auto-sync
* **API & Compute:** AWS API Gateway (REST + WebSocket) backed by AWS Lambda (No EC2)
* **Database:** Amazon DynamoDB Single-Table Design (`PK`, `SK`, `GSI1`, `GSI2`) storing users, slots, appointments, prescriptions, payments, notifications, and audit logs
* **Private Report Storage:** Amazon S3 Private Bucket (`BlockPublicAcls: true`) accessed strictly via time-limited pre-signed URLs (PDF/JPG/PNG, max 5 MB)
* **Authentication:** Amazon Cognito with Email + OTP verification and RBAC (`ADMIN`, `DOCTOR`, `PATIENT`)
* **Payments:** Razorpay Test integration supporting payment success, failure recovery, and automated refunds

---

## Quick Start (< 10 Minutes)

> *Detailed setup commands, live deployment URLs, AWS monthly cost estimation, and 1-More-Week roadmap will be finalized as each module is built and deployed.*
