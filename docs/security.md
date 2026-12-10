# Babar Community — Security & Privacy Architecture

1. **Password Security**: Argon2id hashing (`argon2.argon2id`) for all passwords; SHA-256 hashing for OTP codes and refresh tokens stored in PostgreSQL (`user_sessions`, `email_verifications`).
2. **Session Management & Cookies**: Short-lived JWT access tokens (`15m`) paired with rotated refresh tokens stored in `httpOnly`, `SameSite=Lax` cookies (`Secure` in production). Account lockout triggers after configurable failed attempts.
3. **RBAC Enforcement**: Global `JwtAuthGuard` and `RbacGuard` enforce role & granular permission checks (`@RequirePermissions(...)`) on every backend endpoint.
4. **Privacy & DPDP Compliance**:
   - Explicit privacy policy and terms consent timestamps recorded at registration.
   - Member directory defaults to opt-out (`showInDirectory: false`) and per-field visibility toggles.
   - Matrimonial profiles are blocked from search engines (`robots.txt`), require verified member status, reject minors (`<18` female, `<21` male), log every profile view in `matrimonial_access_logs`, and share contact details only upon mutual `ACCEPTED` interest + consent.
   - Blood donor phone numbers are never exposed publicly; emergency requests notify consenting donors in-app.
   - Welfare applications and medical/financial documents are restricted to `WELFARE_ADMIN` / authorized staff.
   - Private file storage issues HMAC-signed or S3 presigned expiring URLs (`300s` TTL).
   - Data export (`GET /auth/me/export`) and account deactivation (`POST /auth/me/deactivate`) workflows included.
