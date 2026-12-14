package org.babarcommunity.twacore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SecurityValidatorsTest {
    private val validSha256 =
        "a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00"
    private val validSigningFp =
        "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99"
    private val altSigningFp =
        "11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF"

    @Test
    fun `normalizeFingerprint formats compact hex and rejects placeholder`() {
        val compact = "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899"
        assertEquals(validSigningFp, SecurityValidators.normalizeFingerprint(compact))
        assertNull(
            SecurityValidators.normalizeFingerprint(
                "00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00",
            ),
        )
        assertNull(SecurityValidators.normalizeFingerprint("short-invalid"))
    }

    @Test
    fun `isSafeApkDownloadUrl requires https in release and restricts local http to loopback`() {
        assertTrue(SecurityValidators.isSafeApkDownloadUrl("https://releases.babarcommunity.org/app.apk", false))
        assertFalse(SecurityValidators.isSafeApkDownloadUrl("http://releases.babarcommunity.org/app.apk", false))
        assertFalse(SecurityValidators.isSafeApkDownloadUrl("http://releases.babarcommunity.org/app.apk", true))
        assertFalse(SecurityValidators.isSafeApkDownloadUrl("http://10.0.2.2:4000/app.apk", false))
        assertTrue(SecurityValidators.isSafeApkDownloadUrl("http://10.0.2.2:4000/app.apk", true))
        assertFalse(SecurityValidators.isSafeApkDownloadUrl("https://user:pass@releases.babarcommunity.org/app.apk", true))
        assertFalse(SecurityValidators.isSafeApkDownloadUrl("javascript:alert(1)", true))
    }

    @Test
    fun `isAllowedInAppUrl enforces origin and Member vs Admin route isolation`() {
        val origin = "https://babarsmaj.vercel.app"

        // Member app allows member routes and strictly rejects /admin
        assertTrue(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/dashboard", origin, AppTargetMode.MEMBER))
        assertTrue(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/jobs", origin, AppTargetMode.MEMBER))
        assertFalse(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/admin", origin, AppTargetMode.MEMBER))
        assertFalse(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/admin/login", origin, AppTargetMode.MEMBER))
        assertFalse(SecurityValidators.isAllowedInAppUrl("https://evil.example.com/dashboard", origin, AppTargetMode.MEMBER))

        // Admin app allows /admin routes and auth callbacks, rejects public /register and general portals
        assertTrue(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/admin/login", origin, AppTargetMode.ADMIN))
        assertTrue(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/admin/members", origin, AppTargetMode.ADMIN))
        assertTrue(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/api/v1/auth/google/callback", origin, AppTargetMode.ADMIN))
        assertFalse(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/register", origin, AppTargetMode.ADMIN))
        assertFalse(SecurityValidators.isAllowedInAppUrl("https://babarsmaj.vercel.app/matrimonial", origin, AppTargetMode.ADMIN))
        assertFalse(SecurityValidators.isAllowedInAppUrl("http://babarsmaj.vercel.app/admin", origin, AppTargetMode.ADMIN))
    }

    @Test
    fun `validateReleaseMetadata enforces package ID and mandatory minSupportedVersionCode rule`() {
        val valid = SecurityValidators.validateReleaseMetadata(
            expectedPackageId = "org.babarcommunity.member",
            installedVersionCode = 1,
            packageId = "org.babarcommunity.member",
            versionName = "1.2.0",
            versionCode = 3,
            minSupportedVersionCode = 2,
            isMandatoryFlag = false,
            releaseNotesEn = "Security patch",
            releaseNotesGu = "સુરક્ષા સુધારો",
            releaseNotesHi = "सुरक्षा सुधार",
            apkUrl = "https://cdn.babarcommunity.org/member-1.2.0.apk",
            sha256Checksum = validSha256,
            signingCertSha256 = validSigningFp,
            fileSizeBytes = 2_400_000L,
            allowInsecureLocalHttp = false,
        )
        assertNotNull(valid)
        assertTrue(valid!!.updateAvailable)
        assertTrue(valid.isMandatory) // installed (1) < minSupported (2)

        val mismatchPkg = SecurityValidators.validateReleaseMetadata(
            expectedPackageId = "org.babarcommunity.admin",
            installedVersionCode = 1,
            packageId = "org.babarcommunity.member",
            versionName = "1.2.0",
            versionCode = 3,
            minSupportedVersionCode = 1,
            isMandatoryFlag = false,
            releaseNotesEn = "Cross-app mismatch",
            releaseNotesGu = null,
            releaseNotesHi = null,
            apkUrl = "https://cdn.babarcommunity.org/member-1.2.0.apk",
            sha256Checksum = validSha256,
            signingCertSha256 = validSigningFp,
            fileSizeBytes = 2_400_000L,
            allowInsecureLocalHttp = false,
        )
        assertNull(mismatchPkg)
    }

    @Test
    fun `verifySigningFingerprintMatch checks metadata, pinned key, and installed key`() {
        assertTrue(
            SecurityValidators.verifySigningFingerprintMatch(
                apkFingerprint = validSigningFp.lowercase(),
                metadataFingerprint = validSigningFp,
                installedFingerprint = validSigningFp,
                pinnedFingerprint = validSigningFp,
            ) is FingerprintVerificationResult.Valid,
        )

        val mismatchedPin = SecurityValidators.verifySigningFingerprintMatch(
            apkFingerprint = validSigningFp,
            metadataFingerprint = validSigningFp,
            installedFingerprint = validSigningFp,
            pinnedFingerprint = altSigningFp,
        )
        assertTrue(mismatchedPin is FingerprintVerificationResult.Invalid)

        val mismatchedInstalled = SecurityValidators.verifySigningFingerprintMatch(
            apkFingerprint = validSigningFp,
            metadataFingerprint = validSigningFp,
            installedFingerprint = altSigningFp,
            pinnedFingerprint = "",
        )
        assertTrue(mismatchedInstalled is FingerprintVerificationResult.Invalid)
    }

    @Test
    fun `selectLocalizedNotes prefers matching locale with clean fallback`() {
        assertEquals("GU", SecurityValidators.selectLocalizedNotes("gu", "EN", "GU", "HI"))
        assertEquals("HI", SecurityValidators.selectLocalizedNotes("hi-IN", "EN", "GU", "HI"))
        assertEquals("EN", SecurityValidators.selectLocalizedNotes("fr", "EN", "GU", "HI"))
    }
}
