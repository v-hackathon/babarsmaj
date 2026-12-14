package org.babarcommunity.twacore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppReleaseApiClientTest {
    private val memberConfig = TwaAppConfig(
        appTarget = AppTargetMode.MEMBER,
        expectedPackageId = "org.babarcommunity.member",
        appDisplayName = "Babar Community",
        tagline = "Together We Grow",
        webOrigin = "https://babarsmaj.vercel.app",
        apiOrigin = "https://babarsmaj.onrender.com/api/v1",
        launchPath = "/?app_mode=apk&app_target=member",
        expectedSigningSha256 = "",
        versionCode = 1,
        versionName = "1.0.0",
        allowInsecureLocalHttp = false,
    )

    @Test
    fun `parseReleaseResponse parses NestJS wrapped optional release`() {
        val raw = """
            {
              "success": true,
              "data": {
                "appTarget": "MEMBER_ANDROID",
                "packageId": "org.babarcommunity.member",
                "installedVersionCode": 1,
                "latestReleaseAvailable": true,
                "updateAvailable": true,
                "isMandatory": false,
                "latestVersionName": "1.1.0",
                "latestVersionCode": 2,
                "minSupportedVersionCode": 1,
                "releaseNotes": {
                  "en": "Bug fixes",
                  "gu": "ભૂલ સુધારાઓ",
                  "hi": "बग सुधार"
                },
                "apkUrl": "https://cdn.babarcommunity.org/member-1.1.0.apk",
                "sha256Checksum": "a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00",
                "signingCertSha256": "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99",
                "fileSizeBytes": 3500000
              }
            }
        """.trimIndent()

        val result = AppReleaseApiClient.parseReleaseResponse(memberConfig, raw)
        assertTrue(result is ReleaseCheckResult.UpdateAvailable)
        val release = (result as ReleaseCheckResult.UpdateAvailable).release
        assertEquals("org.babarcommunity.member", release.packageId)
        assertEquals(2, release.versionCode)
        assertFalse(release.isMandatory)
        assertEquals("ભૂલ સુધારાઓ", release.releaseNotesGu)
    }

    @Test
    fun `parseReleaseResponse rejects package ID spoofing across Member and Admin`() {
        val raw = """
            {
              "success": true,
              "data": {
                "latestReleaseAvailable": true,
                "packageId": "org.babarcommunity.admin",
                "latestVersionName": "2.0.0",
                "latestVersionCode": 2,
                "minSupportedVersionCode": 2,
                "isMandatory": true,
                "apkUrl": "https://cdn.babarcommunity.org/admin.apk",
                "sha256Checksum": "a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00",
                "signingCertSha256": "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99"
              }
            }
        """.trimIndent()

        val result = AppReleaseApiClient.parseReleaseResponse(memberConfig, raw)
        assertTrue(result is ReleaseCheckResult.NetworkFailure)
    }
}
