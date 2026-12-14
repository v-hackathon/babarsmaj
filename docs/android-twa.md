# Babar Community Android Apps (Native Kotlin + Trusted Web Activity)

Babar Community ships **two independent Android applications** using Trusted Web Activity (`androidx.browser` + `com.google.androidbrowserhelper:androidbrowserhelper`) backed by the Next.js PWA and NestJS API:

| Application | Directory | Application ID (`packageId`) | Entry Route |
|---|---|---|---|
| **Babar Community** (Member) | `apps/android-member` | `org.babarcommunity.member` | `/?app_mode=apk&app_target=member` |
| **Babar Community Admin** | `apps/android-admin` | `org.babarcommunity.admin` | `/admin/login?app_mode=apk&app_target=admin` |

Both applications share common native security validators, `AppRelease` API client, SHA-256 + signing-certificate APK verifier, and TWA launcher UI from `apps/android-core` (`:twa-core`).

---

## 1. Security & Separation Rules

1. **Separate Package IDs & Keystores:** Member and Admin MUST use independent release keystores and different signing certificates in production. Never commit `.jks`, `.keystore`, or `keystore.properties` files.
2. **Backend-Authoritative RBAC:** Native apps only configure entry URLs and route filters; `MEMBER` accounts are denied `/admin` and `/admin/*` on both web/API and TWA deep-link checks. Admin app denies `/register` and has no public registration entry point.
3. **APK Update Verification:** Before opening Android's user-confirmed installer (`FileProvider` + `ACTION_VIEW`), `ApkInstallerHelper` validates:
   - HTTPS transport in release builds (`allowInsecureLocalHttp = false`, `android:usesCleartextTraffic="false"` in `src/main/AndroidManifest.xml`),
   - Exact `packageId` and `versionCode` match against `PackageManager.getPackageArchiveInfo`,
   - Byte-for-byte **SHA-256 checksum** match against the `AppRelease` record,
   - **Signing certificate SHA-256** match against release metadata, the currently installed app certificate, and `EXPECTED_SIGNING_SHA256` (when pinned at build time).
4. **Unavailable Update Server Recovery:** Temporary failures on `GET /api/v1/system/app-releases/latest` do not permanently lock users out; startup falls back cleanly and manual update checks show Retry + Continue options.

---

## 2. Production Keystore & Fingerprint Generation

Create **two separate release keystores** outside Git (for example `~/babar-keys/`):

```bash
# 1. Member App release keystore
keytool -genkeypair -v \
  -keystore member-release.jks \
  -alias babar-member-release \
  -keyalg RSA -keysize 4096 -validity 10000

# 2. Admin App release keystore (separate key)
keytool -genkeypair -v \
  -keystore admin-release.jks \
  -alias babar-admin-release \
  -keyalg RSA -keysize 4096 -validity 10000
```

Extract each certificate's colon-separated SHA-256 fingerprint:

```bash
keytool -list -v -keystore member-release.jks -alias babar-member-release | grep SHA256
keytool -list -v -keystore admin-release.jks -alias babar-admin-release | grep SHA256

# Or directly from a built signed APK:
apksigner verify --print-certs app-release.apk
```

Copy `keystore.properties.example` to `keystore.properties` (gitignored) inside each project and set the keystore path, alias, and passwords.

---

## 3. Vercel Digital Asset Links Environment Variables

Set these on the production frontend deployment so `https://<WEB_HOST>/.well-known/assetlinks.json` authorizes both TWAs:

```env
ANDROID_MEMBER_PACKAGE_NAME=org.babarcommunity.member
ANDROID_MEMBER_SHA256_FINGERPRINTS=14:1B:42:CD:5E:BD:58:3E:F7:63:C8:51:B4:D6:AA:CE:BA:4B:B4:84:53:42:D8:43:FA:A5:D2:3C:22:F6:39:43
ANDROID_ADMIN_PACKAGE_NAME=org.babarcommunity.admin
ANDROID_ADMIN_SHA256_FINGERPRINTS=8D:CA:7B:41:91:C3:DB:C0:7F:69:49:CD:C5:E3:A2:08:39:DD:7E:37:DF:47:86:B2:BE:A2:49:DF:AD:40:83:E9
```

---

## 3A. Keystore Backup & Recovery Procedure

Losing a release keystore prevents shipping seamless APK updates for that application ID unless Google Play App Signing is enrolled:

1. **Encrypted Offline Archive:** Store `member-release.jks`, `admin-release.jks`, and their respective `keystore.properties` credentials inside two separate password-manager/HSM vaults (or offline encrypted BitLocker/GPG archives held by at least two trusted executives).
2. **Verify Backup Integrity Before Relying On It:** Test restoring `member-release.jks` and `admin-release.jks` on an air-gapped or local machine with `keytool -list -v` and confirm the SHA-256 digests match Section 3 exactly.
3. **Never Commit Credentials:** Confirm `.gitignore` excludes `apps/keys/`, `*.jks`, `*.keystore`, and `keystore.properties` before every `git push`.
4. **Key Compromise Response:** If either keystore is ever suspected compromised, immediately deactivate affected `AppRelease` entries via `/admin/settings/app-releases`, rotate signing keys (or use Play App Signing upload-key reset), and publish a mandatory security update.

---

## 4. Building Locally

```bash
# Member App (from apps/android-member)
./gradlew testDebugUnitTest assembleDebug

# Admin App (from apps/android-admin)
./gradlew testDebugUnitTest assembleDebug

# Signed Production Builds (requires gitignored keystore.properties):
./gradlew assembleRelease bundleRelease \
  -PBABAR_WEB_ORIGIN=https://babarsmaj.vercel.app \
  -PBABAR_API_ORIGIN=https://babarsmaj.onrender.com/api/v1 \
  -PBABAR_MEMBER_EXPECTED_SIGNING_SHA256=<MEMBER_RELEASE_SHA256>
```
