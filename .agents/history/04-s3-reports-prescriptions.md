# Task 04 — Private S3 Medical Report Upload & Pre-Signed URLs

## Date
December 6, 2026

## 1. Upload Architecture Approaches Compared
1. **Public S3 Bucket URLs:** Insecure and explicitly forbidden; exposes sensitive patient medical reports to anyone guessing URLs.
2. **Client-Only Direct Pre-Signed PUT:** Reduces Lambda payload, but skips server-side magic-byte inspection — a malicious user could upload an executable renamed as `.pdf`.
3. **Multer (`memoryStorage`) + Magic-Byte Validation + Private S3 Put + Pre-Signed GET URL (Recommended):**
   - Satisfies COE `Multer` requirement while staying within API Gateway/Lambda's 6 MB payload ceiling (5 MB max report limit).
   - Inspects actual binary file headers (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`) so renamed `.exe`/`.js` payloads fail cleanly with `400 Bad Request`.
   - Stores object in `PrivateReportsBucket` (`BlockPublicAcls: true`, `AES256`) and persists only `s3Key` in DynamoDB (`PK: APPT#<id>`, `SK: REPORT#<reportId>`).
   - Generates 300-second time-limited Pre-Signed `GetObject` URLs only after verifying appointment ownership (`PATIENT`, assigned `DOCTOR`, or `ADMIN`).

## 2. Round 2 Viva Q&A
- **Q: What happens if a patient tries to download another patient's medical report?**
  - **A:** Backend `reportService.getPresignedDownloadUrl` verifies `appointment.patientId === user.userId` (or assigned `doctorId` / `ADMIN`). Unauthorized users receive `HTTP 403 Forbidden` and never receive an S3 signed URL.
- **Q: How do you stop someone from renaming `malware.exe` to `lab_report.pdf` and uploading it?**
  - **A:** Both MIME type AND binary magic bytes are checked in `fileValidator.js`. Since `.exe` starts with `4D 5A` (`MZ`) instead of `25 50 44 46` (`%PDF`), it is immediately rejected before reaching S3.
