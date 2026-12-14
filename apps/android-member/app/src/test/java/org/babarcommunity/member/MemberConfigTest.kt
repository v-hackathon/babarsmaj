package org.babarcommunity.member

import org.babarcommunity.twacore.AppTargetMode
import org.babarcommunity.twacore.FingerprintVerificationResult
import org.babarcommunity.twacore.SecurityValidators
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MemberConfigTest {
    private val adminReleaseCert =
        "8D:CA:7B:41:91:C3:DB:C0:7F:69:49:CD:C5:E3:A2:08:39:DD:7E:37:DF:47:86:B2:BE:A2:49:DF:AD:40:83:E9"
    private val memberReleaseCert =
        "14:1B:42:CD:5E:BD:58:3E:F7:63:C8:51:B4:D6:AA:CE:BA:4B:B4:84:53:42:D8:43:FA:A5:D2:3C:22:F6:39:43"

    @Test
    fun `member app identity and admin route blocking hold`() {
        assertEquals("org.babarcommunity.member", BuildConfig.APPLICATION_ID)
        assertTrue(BuildConfig.LAUNCH_PATH.contains("app_target=member"))
        assertFalse(
            SecurityValidators.isAllowedInAppUrl(
                rawUrl = "${BuildConfig.WEB_ORIGIN}/admin/login",
                webOrigin = BuildConfig.WEB_ORIGIN,
                appTarget = AppTargetMode.MEMBER,
                allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
            ),
        )
        assertTrue(
            SecurityValidators.isAllowedInAppUrl(
                rawUrl = "${BuildConfig.WEB_ORIGIN}/dashboard",
                webOrigin = BuildConfig.WEB_ORIGIN,
                appTarget = AppTargetMode.MEMBER,
                allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
            ),
        )
    }

    @Test
    fun `release build pins member signing certificate and rejects admin key`() {
        if (!BuildConfig.DEBUG) {
            assertFalse(BuildConfig.ALLOW_INSECURE_LOCAL_HTTP)
            assertEquals(memberReleaseCert, BuildConfig.EXPECTED_SIGNING_SHA256)
            assertTrue(
                SecurityValidators.verifySigningFingerprintMatch(
                    apkFingerprint = memberReleaseCert,
                    metadataFingerprint = memberReleaseCert,
                    installedFingerprint = memberReleaseCert,
                    pinnedFingerprint = BuildConfig.EXPECTED_SIGNING_SHA256,
                ) is FingerprintVerificationResult.Valid,
            )
            assertTrue(
                SecurityValidators.verifySigningFingerprintMatch(
                    apkFingerprint = adminReleaseCert,
                    metadataFingerprint = adminReleaseCert,
                    installedFingerprint = memberReleaseCert,
                    pinnedFingerprint = BuildConfig.EXPECTED_SIGNING_SHA256,
                ) is FingerprintVerificationResult.Invalid,
            )
        }
    }
}
