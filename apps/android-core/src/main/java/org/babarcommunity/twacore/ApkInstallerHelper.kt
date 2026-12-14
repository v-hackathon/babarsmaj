package org.babarcommunity.twacore

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

sealed class ApkPrepareResult {
    data class ReadyToInstall(val apkFile: File) : ApkPrepareResult()
    data class Failed(val message: String) : ApkPrepareResult()
}

object ApkInstallerHelper {
    private const val CONNECT_TIMEOUT_MS = 15000
    private const val READ_TIMEOUT_MS = 30000
    private const val MAX_APK_BYTES = 150L * 1024L * 1024L

    fun downloadAndVerifyApk(
        context: Context,
        config: TwaAppConfig,
        release: ValidatedReleaseMetadata,
        onProgress: (Int) -> Unit,
    ): ApkPrepareResult {
        if (!SecurityValidators.isSafeApkDownloadUrl(release.apkUrl, config.allowInsecureLocalHttp)) {
            return ApkPrepareResult.Failed("Blocked unsafe APK download URL.")
        }

        val updatesDir = File(context.filesDir, "updates").apply { mkdirs() }
        val targetFile = File(updatesDir, "${config.expectedPackageId}-v${release.versionCode}.apk")
        val tempFile = File(updatesDir, "download.tmp.apk")
        if (tempFile.exists()) tempFile.delete()

        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(release.apkUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                instanceFollowRedirects = true
            }

            val status = conn.responseCode
            if (status !in 200..299) {
                return ApkPrepareResult.Failed("APK download failed with HTTP $status.")
            }

            // Re-validate final URL after any HTTPS redirect
            val finalUrl = conn.url?.toString()
            if (!SecurityValidators.isSafeApkDownloadUrl(finalUrl, config.allowInsecureLocalHttp)) {
                return ApkPrepareResult.Failed("APK download redirected to an unsafe non-HTTPS host.")
            }

            val contentLength = conn.contentLengthLong
            if (contentLength > MAX_APK_BYTES) {
                return ApkPrepareResult.Failed("APK exceeds maximum allowed package size.")
            }

            val digest = MessageDigest.getInstance("SHA-256")
            var totalBytes = 0L

            conn.inputStream.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read == -1) break
                        totalBytes += read
                        if (totalBytes > MAX_APK_BYTES) {
                            throw IllegalStateException("APK download exceeded safe size limit.")
                        }
                        digest.update(buffer, 0, read)
                        output.write(buffer, 0, read)
                        if (contentLength > 0) {
                            val pct = ((totalBytes * 100L) / contentLength).toInt().coerceIn(0, 100)
                            onProgress(pct)
                        }
                    }
                    output.flush()
                }
            }

            val computedSha256 = digest.digest().joinToString("") { "%02x".format(Locale.US, it) }
            if (computedSha256 != release.sha256Checksum.lowercase(Locale.US)) {
                tempFile.delete()
                return ApkPrepareResult.Failed("SHA-256 checksum mismatch. Update aborted for safety.")
            }

            val archiveValidationError = validateDownloadedApkArchive(context, config, release, tempFile)
            if (archiveValidationError != null) {
                tempFile.delete()
                return ApkPrepareResult.Failed(archiveValidationError)
            }

            if (targetFile.exists()) targetFile.delete()
            if (!tempFile.renameTo(targetFile)) {
                tempFile.copyTo(targetFile, overwrite = true)
                tempFile.delete()
            }

            ApkPrepareResult.ReadyToInstall(targetFile)
        } catch (ex: Exception) {
            tempFile.delete()
            ApkPrepareResult.Failed(ex.message ?: "Unable to verify downloaded APK.")
        } finally {
            conn?.disconnect()
        }
    }

    fun launchSystemInstaller(context: Context, apkFile: File): Boolean {
        if (!apkFile.exists()) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            val permissionIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}"),
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(permissionIntent)
            return false
        }

        val apkUri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile,
        )

        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(installIntent)
        return true
    }

    private fun validateDownloadedApkArchive(
        context: Context,
        config: TwaAppConfig,
        release: ValidatedReleaseMetadata,
        apkFile: File,
    ): String? {
        val pm = context.packageManager
        val archiveInfo = getArchiveInfoWithSignatures(pm, apkFile.absolutePath)
            ?: return "Downloaded file is not a valid Android APK archive."

        if (archiveInfo.packageName != config.expectedPackageId) {
            return "APK package ID mismatch (${archiveInfo.packageName})."
        }

        val archiveVersionCode = PackageInfoCompat.getLongVersionCode(archiveInfo)
        if (archiveVersionCode != release.versionCode.toLong()) {
            return "APK version code mismatch (expected ${release.versionCode}, got $archiveVersionCode)."
        }

        val apkFingerprint = extractFirstCertificateSha256(archiveInfo)
        val installedFingerprint = getInstalledAppCertificateSha256(context)

        return when (
            val fpResult = SecurityValidators.verifySigningFingerprintMatch(
                apkFingerprint = apkFingerprint,
                metadataFingerprint = release.signingCertSha256,
                installedFingerprint = installedFingerprint,
                pinnedFingerprint = config.expectedSigningSha256,
            )
        ) {
            FingerprintVerificationResult.Valid -> null
            is FingerprintVerificationResult.Invalid -> fpResult.reason
        }
    }

    @Suppress("DEPRECATION")
    private fun getArchiveInfoWithSignatures(pm: PackageManager, path: String): PackageInfo? {
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            PackageManager.GET_SIGNATURES
        }
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageArchiveInfo(path, PackageManager.PackageInfoFlags.of(flags.toLong()))
        } else {
            pm.getPackageArchiveInfo(path, flags)
        }
    }

    @Suppress("DEPRECATION")
    fun getInstalledAppCertificateSha256(context: Context): String? {
        return try {
            val pm = context.packageManager
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageManager.GET_SIGNING_CERTIFICATES
            } else {
                PackageManager.GET_SIGNATURES
            }
            val pkgInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
            } else {
                pm.getPackageInfo(context.packageName, flags)
            }
            extractFirstCertificateSha256(pkgInfo)
        } catch (_: Exception) {
            null
        }
    }

    @Suppress("DEPRECATION")
    private fun extractFirstCertificateSha256(pkgInfo: PackageInfo): String? {
        val signature: Signature? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val signingInfo = pkgInfo.signingInfo
            val certs = if (signingInfo?.hasMultipleSigners() == true) {
                signingInfo.apkContentsSigners
            } else {
                signingInfo?.signingCertificateHistory
            }
            certs?.firstOrNull()
        } else {
            pkgInfo.signatures?.firstOrNull()
        }

        val bytes = signature?.toByteArray() ?: return null
        val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
        return digest.joinToString(":") { "%02X".format(Locale.US, it) }
    }
}
