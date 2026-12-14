package org.babarcommunity.admin

import org.babarcommunity.twacore.AppTargetMode
import org.babarcommunity.twacore.FingerprintVerificationResult
import org.babarcommunity.twacore.SecurityValidators
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AdminConfigTest {
    private val adminReleaseCert =
        "8D:CA:7B:41:91:C3:DB:C0:7F:69:49:CD:C5:E3:A2:08:39:DD:7E:37:DF:47:86:B2:BE:A2:49:DF:AD:40:83:E9"
    private val memberReleaseCert =
        "14:1B:42:CD:5E:BD:58:3E:F7:63:C8:51:B4:D6:AA:CE:BA:4B:B4:84:53:42:D8:43:FA:A5:D2:3C:22:F6:39:43"

    @Test
    fun `admin app identity, login entry, and no-public-registration guard hold`() {
        assertEquals("org.babarcommunity.admin", BuildConfig.APPLICATION_ID)
        assertTrue(BuildConfig.LAUNCH_PATH.startsWith("/admin/login"))
        assertTrue(BuildConfig.LAUNCH_PATH.contains("app_target=admin"))
        assertTrue(
            SecurityValidators.isAllowedInAppUrl(
                rawUrl = "${BuildConfig.WEB_ORIGIN}/admin/login",
                webOrigin = BuildConfig.WEB_ORIGIN,
                appTarget = AppTargetMode.ADMIN,
                allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
            ),
        )
        assertFalse(
            SecurityValidators.isAllowedInAppUrl(
                rawUrl = "${BuildConfig.WEB_ORIGIN}/register",
                webOrigin = BuildConfig.WEB_ORIGIN,
                appTarget = AppTargetMode.ADMIN,
                allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
            ),
        )
    }

    @Test
    fun `release build pins admin signing certificate and rejects member key`() {
        if (!BuildConfig.DEBUG) {
            assertFalse(BuildConfig.ALLOW_INSECURE_LOCAL_HTTP)
            assertEquals(adminReleaseCert, BuildConfig.EXPECTED_SIGNING_SHA256)
            assertTrue(
                SecurityValidators.verifySigningFingerprintMatch(
                    apkFingerprint = adminReleaseCert,
                    metadataFingerprint = adminReleaseCert,
                    installedFingerprint = adminReleaseCert,
                    pinnedFingerprint = BuildConfig.EXPECTED_SIGNING_SHA256,
                ) is FingerprintVerificationResult.Valid,
            )
            assertTrue(
                SecurityValidators.verifySigningFingerprintMatch(
                    apkFingerprint = memberReleaseCert,
                    metadataFingerprint = memberReleaseCert,
                    installedFingerprint = adminReleaseCert,
                    pinnedFingerprint = BuildConfig.EXPECTED_SIGNING_SHA256,
                ) is FingerprintVerificationResult.Invalid,
            )
        }
    }
}
