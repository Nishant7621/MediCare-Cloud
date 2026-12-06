# Task 05 — Real-Time Status, Notifications (In-App + Email) & DynamoDB Audit Logs

## Date
December 6, 2026

## 1. Approaches Compared
1. **HTTP Short-Polling Every 3 Seconds:** Wastes Lambda invocations and DynamoDB RCUs when no updates happen.
2. **AWS API Gateway WebSocket API + DynamoDB Connection Table (Recommended):**
   - `$connect` stores `WSCONN#<connectionId>` with `GSI1PK: WS_USER#<userId>` and a 2-hour `ttl`.
   - When a doctor clicks **Confirm** or saves a **Prescription**, `realtimeService` writes an immutable `AUDIT#` item, saves an In-App `NOTIF#` item, triggers an Email alert (`SES` + optional SMTP fallback), and pushes the live JSON event via `ApiGatewayManagementApiClient` (`PostToConnectionCommand`) directly to the patient's active WebSocket connections.
   - Browser updates status badges immediately without page refresh.

## 2. Round 2 Viva Q&A
- **Q: What happens if a user's browser tab closed abruptly without calling `$disconnect`?**
  - **A:** `ApiGatewayManagementApiClient` throws `GoneException` (HTTP `410`). `realtimeService` catches `statusCode === 410` and immediately deletes the stale `WSCONN#` record from DynamoDB, backed by DynamoDB `ttl` auto-cleanup.
- **Q: Why store Audit Logs in DynamoDB (`PK: AUDIT#<yyyy-mm-dd>`) instead of CloudWatch logs alone?**
  - **A:** CloudWatch logs are unstructured text streams; storing structured `AUDIT#` items in DynamoDB enables instant role-scoped Admin queries by date (`PK`) or actor (`GSI1`) with cursor pagination.
