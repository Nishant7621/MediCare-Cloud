# Task 03 — Core CRUD, 1,000+ Seeded Records, Pagination, Search & Filter

## Date
December 6, 2026

## 1. Access Pattern Approaches Evaluated
1. **DynamoDB `Scan` for Directory Listing:** Simple to write, but reads the entire table on every page load, fails latency targets under 1,000+ records, and wastes RCU capacity.
2. **Single-Table GSI Queries with Base64 Cursor Pagination (Recommended):**
   - **Admin Global Directory (`1,000+` items):** Queries `GSI1` (`GSI1PK = ENTITY#APPT`) sorted descending by `GSI1SK = <date>#<status>#<id>`, passing Base64-encoded `ExclusiveStartKey` as an opaque `cursor`.
   - **Patient History:** Queries `GSI2` (`GSI2PK = PATIENT#<patientId>`) — zero cross-patient data read.
   - **Doctor Schedule:** Queries main table (`PK = DOCTOR#<doctorId>`, `begins_with(SK, 'APPT#')`).
   - **Double-Booking Prevention:** Uses DynamoDB `TransactWriteCommand` with `attribute_exists(PK)` and `status = 'AVAILABLE'` condition on the slot item.

## 2. Round 2 Viva Q&A
- **Q: How do you guarantee two patients cannot book the exact same doctor slot at the same millisecond?**
  - **A:** `appointmentDao.createAppointment` runs a `TransactWriteCommand` with a `ConditionExpression: '#status = :available'`. Only one concurrent Lambda invocation succeeds; the second receives `TransactionCanceledException` mapped to `409 Conflict`.
- **Q: Why use Base64 `LastEvaluatedKey` cursors instead of `OFFSET/LIMIT`?**
  - **A:** DynamoDB has no SQL `OFFSET`. Encoding `LastEvaluatedKey` into a URL-safe Base64 cursor provides $O(\text{pageSize})$ latency regardless of whether the table holds 1,000 or 1,000,000 items.
