# Task 00 — Project Initialization & Structured Architecture Setup

## Date
December 5, 2026

## What Was Implemented
1. Created public GitHub repository `Nishant7621/MediCare-Cloud`.
2. Initialized exact 5-module workspace layout required by evaluation rules:
   - `/frontend-web` (Next.js App Router scaffold)
   - `/frontend-mobile` (React Native Expo + offline SQLite scaffold)
   - `/backend` (Node.js 24 + Express serverless-http `Controller -> Service -> DAO` layered scaffold)
   - `/infra` (reserved for `sam_template_prod.json` CloudFormation JSON)
   - `/tests` (`unit/`, `integration/`, `security/` Jest suites)
3. Added `.gitignore`, `.env.example` (zero secrets), base `postman_collection.json`, and initial `README.md`.
4. Configured `.agents/skills/skills.yaml`, `.agents/skills/instructions.md`, and `.agents/history/` to guide incremental feature-by-feature development and Round 2 Viva prep.

## Round 2 Viva Questions to Remember
- **Q: Why did you separate `/backend` into `routes -> controllers -> services -> dao`?**
  - **A:** Keeping HTTP handling (`controllers`), business rules (`services`), and DynamoDB data queries (`dao`) decoupled lets us unit-test services with mocked DAOs easily (hitting >=70% coverage) and change a business rule live in 1 place without touching routing or database code.
- **Q: Why does `/infra` use AWS SAM (`sam_template_prod.json`) instead of manual console clicks?**
  - **A:** Infrastructure-as-Code ensures every Lambda, API Gateway, DynamoDB GSI, Cognito Pool, and Private S3 bucket is reproducible, version-controlled, and auditable with zero EC2 servers.
