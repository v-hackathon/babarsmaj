package org.babarcommunity.twacore

import java.net.URI
import java.util.Locale

data class ValidatedReleaseMetadata(
    val packageId: String,
    val versionName: String,
    val versionCode: Int,
    val minSupportedVersionCode: Int,
    val updateAvailable: Boolean,
    val isMandatory: Boolean,
    val releaseNotesEn: String,
    val releaseNotesGu: String?,
    val releaseNotesHi: String?,
    val apkUrl: String,
    val sha256Checksum: String,
    val signingCertSha256: String,
    val fileSizeBytes: Long?,
)

sealed class FingerprintVerificationResult {
    data object Valid : FingerprintVerificationResult()
    data class Invalid(val reason: String) : FingerprintVerificationResult()
}

object SecurityValidators {
    private val HEX_64_REGEX = Regex("^[0-9a-fA-F]{64}$")
    private const val PLACEHOLDER_FINGERPRINT =
        "00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00"
    private val LOOPBACK_HOSTS = setOf("127.0.0.1", "localhost", "10.0.2.2")

    fun normalizeFingerprint(raw: String?): String? {
        val clean = raw
            ?.replace(":", "")
            ?.replace(" ", "")
            ?.trim()
            ?.uppercase(Locale.US)
            ?: return null
        if (!HEX_64_REGEX.matches(clean)) return null
        val formatted = clean.chunked(2).joinToString(":")
        if (formatted == PLACEHOLDER_FINGERPRINT) return null
        return formatted
    }

    fun isSafeApkDownloadUrl(url: String?, allowInsecureLocalHttp: Boolean): Boolean {
        if (url.isNullOrBlank()) return false
        return try {
            val uri = URI(url.trim())
            val scheme = uri.scheme?.lowercase(Locale.US) ?: return false
            val host = uri.host?.lowercase(Locale.US) ?: return false
            if (!uri.userInfo.isNullOrEmpty()) return false
            when (scheme) {
                "https" -> host.isNotBlank()
                "http" -> allowInsecureLocalHttp && host in LOOPBACK_HOSTS
                else -> false
            }
        } catch (_: Exception) {
            false
        }
    }

    fun isSafeApiOrigin(origin: String?, allowInsecureLocalHttp: Boolean): Boolean {
        return isSafeApkDownloadUrl(origin, allowInsecureLocalHttp)
    }

    fun isAllowedInAppUrl(
        rawUrl: String?,
        webOrigin: String,
        appTarget: AppTargetMode,
        allowInsecureLocalHttp: Boolean = false,
    ): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        return try {
            val base = URI(webOrigin.trim())
            val target = URI(rawUrl.trim())

            val baseScheme = base.scheme?.lowercase(Locale.US) ?: return false
            val targetScheme = target.scheme?.lowercase(Locale.US) ?: return false
            val targetHost = target.host?.lowercase(Locale.US) ?: return false
            val baseHost = base.host?.lowercase(Locale.US) ?: return false

            if (targetHost != baseHost) return false
            if (!target.userInfo.isNullOrEmpty()) return false

            when (targetScheme) {
                "https" -> if (baseScheme != "https" && !allowInsecureLocalHttp) return false
                "http" -> if (!(allowInsecureLocalHttp && targetHost in LOOPBACK_HOSTS && baseScheme == "http")) return false
                else -> return false
            }

            if (effectivePort(target, targetScheme) != effectivePort(base, baseScheme)) {
                return false
            }

            val rawPath = target.rawPath ?: "/"
            val normalizedPath = if (rawPath.length > 1 && rawPath.endsWith("/")) {
                rawPath.dropLast(1)
            } else {
                rawPath.ifBlank { "/" }
            }

            when (appTarget) {
                AppTargetMode.MEMBER -> {
                    // Member TWA must never host or open administrative web portals.
                    normalizedPath != "/admin" && !normalizedPath.startsWith("/admin/")
                }

                AppTargetMode.ADMIN -> {
                    // Admin TWA strictly scopes navigation to Admin routes and Auth/AssetLinks callbacks;
                    // public registration (/register) and general Member pages remain outside Admin TWA.
                    normalizedPath == "/admin" ||
                        normalizedPath.startsWith("/admin/") ||
                        normalizedPath == "/login" ||
                        normalizedPath.startsWith("/api/v1/auth") ||
                        normalizedPath.startsWith("/.well-known")
                }
            }
        } catch (_: Exception) {
            false
        }
    }

    fun validateReleaseMetadata(
        expectedPackageId: String,
        installedVersionCode: Int,
        packageId: String?,
        versionName: String?,
        versionCode: Int,
        minSupportedVersionCode: Int,
        isMandatoryFlag: Boolean,
        releaseNotesEn: String?,
        releaseNotesGu: String?,
        releaseNotesHi: String?,
        apkUrl: String?,
        sha256Checksum: String?,
        signingCertSha256: String?,
        fileSizeBytes: Long?,
        allowInsecureLocalHttp: Boolean,
    ): ValidatedReleaseMetadata? {
        if (packageId?.trim() != expectedPackageId.trim()) return null
        if (versionName.isNullOrBlank()) return null
        if (versionCode <= 0) return null

        val cleanSha256 = sha256Checksum?.trim()?.lowercase(Locale.US) ?: return null
        if (!HEX_64_REGEX.matches(cleanSha256)) return null

        val cleanSigningFp = normalizeFingerprint(signingCertSha256) ?: return null
        if (!isSafeApkDownloadUrl(apkUrl, allowInsecureLocalHttp)) return null

        val updateAvailable = versionCode > installedVersionCode
        val mandatory = updateAvailable &&
            (isMandatoryFlag || installedVersionCode < minSupportedVersionCode)

        return ValidatedReleaseMetadata(
            packageId = packageId.trim(),
            versionName = versionName.trim(),
            versionCode = versionCode,
            minSupportedVersionCode = minSupportedVersionCode.coerceAtLeast(1),
            updateAvailable = updateAvailable,
            isMandatory = mandatory,
            releaseNotesEn = releaseNotesEn?.trim().orEmpty(),
            releaseNotesGu = releaseNotesGu?.trim()?.takeIf { it.isNotEmpty() },
            releaseNotesHi = releaseNotesHi?.trim()?.takeIf { it.isNotEmpty() },
            apkUrl = apkUrl!!.trim(),
            sha256Checksum = cleanSha256,
            signingCertSha256 = cleanSigningFp,
            fileSizeBytes = fileSizeBytes?.takeIf { it > 0L },
        )
    }

    fun verifySigningFingerprintMatch(
        apkFingerprint: String?,
        metadataFingerprint: String?,
        installedFingerprint: String?,
        pinnedFingerprint: String?,
    ): FingerprintVerificationResult {
        val cleanApk = normalizeFingerprint(apkFingerprint)
            ?: return FingerprintVerificationResult.Invalid("Downloaded APK has no valid signing certificate.")

        val cleanMeta = normalizeFingerprint(metadataFingerprint)
            ?: return FingerprintVerificationResult.Invalid("Release metadata has an invalid signing certificate fingerprint.")

        if (cleanApk != cleanMeta) {
            return FingerprintVerificationResult.Invalid("Downloaded APK certificate does not match release metadata.")
        }

        val normalizedPin = pinnedFingerprint?.takeIf { it.isNotBlank() }?.let { normalizeFingerprint(it) }
        if (!pinnedFingerprint.isNullOrBlank()) {
            if (normalizedPin == null) {
                return FingerprintVerificationResult.Invalid("Configured app signing fingerprint pin is invalid.")
            }
            if (cleanApk != normalizedPin) {
                return FingerprintVerificationResult.Invalid("Downloaded APK certificate does not match trusted production key.")
            }
        }

        val normalizedInstalled = normalizeFingerprint(installedFingerprint)
        if (normalizedInstalled != null && cleanApk != normalizedInstalled) {
            return FingerprintVerificationResult.Invalid("Downloaded APK certificate does not match installed app signature.")
        }

        return FingerprintVerificationResult.Valid
    }

    fun selectLocalizedNotes(
        languageCode: String,
        en: String?,
        gu: String?,
        hi: String?,
    ): String {
        val lang = languageCode.lowercase(Locale.US)
        return when {
            lang.startsWith("gu") && !gu.isNullOrBlank() -> gu.trim()
            lang.startsWith("hi") && !hi.isNullOrBlank() -> hi.trim()
            !en.isNullOrBlank() -> en.trim()
            !gu.isNullOrBlank() -> gu.trim()
            !hi.isNullOrBlank() -> hi.trim()
            else -> ""
        }
    }

    private fun effectivePort(uri: URI, scheme: String): Int {
        if (uri.port != -1) return uri.port
        return if (scheme == "https") 443 else 80
    }
}
