package org.babarcommunity.twacore

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

object AppReleaseApiClient {
    private const val CONNECT_TIMEOUT_MS = 4000
    private const val READ_TIMEOUT_MS = 4000

    fun checkLatestRelease(config: TwaAppConfig): ReleaseCheckResult {
        if (!SecurityValidators.isSafeApiOrigin(config.apiOrigin, config.allowInsecureLocalHttp)) {
            return ReleaseCheckResult.NetworkFailure("Insecure or invalid API origin configuration.")
        }

        val base = config.apiOrigin.trim().trimEnd('/')
        val encodedPkg = URLEncoder.encode(config.expectedPackageId, "UTF-8")
        val endpoint = "$base/system/app-releases/latest?app=${config.appTarget.apiParam}&packageId=$encodedPkg&versionCode=${config.versionCode}"

        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                instanceFollowRedirects = false
                setRequestProperty("Accept", "application/json")
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val rawBody = stream?.bufferedReader()?.use { it.readText() }.orEmpty()

            if (code !in 200..299) {
                return ReleaseCheckResult.NetworkFailure("Release server returned HTTP $code.")
            }

            parseReleaseResponse(config, rawBody)
        } catch (ex: Exception) {
            ReleaseCheckResult.NetworkFailure(ex.message ?: "Unable to contact release server.")
        } finally {
            conn?.disconnect()
        }
    }

    internal fun parseReleaseResponse(config: TwaAppConfig, rawJson: String): ReleaseCheckResult {
        return try {
            val root = JSONObject(rawJson)
            val payload = root.optJSONObject("data") ?: root
            val latestAvailable = payload.optBoolean("latestReleaseAvailable", false)
            if (!latestAvailable) {
                return ReleaseCheckResult.UpToDate
            }

            val notesObj = payload.optJSONObject("releaseNotes")
            val validated = SecurityValidators.validateReleaseMetadata(
                expectedPackageId = config.expectedPackageId,
                installedVersionCode = config.versionCode,
                packageId = payload.optString("packageId", ""),
                versionName = payload.optString("latestVersionName", ""),
                versionCode = payload.optInt("latestVersionCode", 0),
                minSupportedVersionCode = payload.optInt("minSupportedVersionCode", 1),
                isMandatoryFlag = payload.optBoolean("isMandatory", false),
                releaseNotesEn = notesObj?.optString("en", ""),
                releaseNotesGu = notesObj?.optString("gu", ""),
                releaseNotesHi = notesObj?.optString("hi", ""),
                apkUrl = payload.optString("apkUrl", ""),
                sha256Checksum = payload.optString("sha256Checksum", ""),
                signingCertSha256 = payload.optString("signingCertSha256", ""),
                fileSizeBytes = if (payload.has("fileSizeBytes") && !payload.isNull("fileSizeBytes")) {
                    payload.optLong("fileSizeBytes", -1L)
                } else {
                    null
                },
                allowInsecureLocalHttp = config.allowInsecureLocalHttp,
            )

            if (validated == null) {
                return ReleaseCheckResult.NetworkFailure("Release metadata failed integrity validation.")
            }

            if (validated.updateAvailable) {
                ReleaseCheckResult.UpdateAvailable(validated)
            } else {
                ReleaseCheckResult.UpToDate
            }
        } catch (ex: Exception) {
            ReleaseCheckResult.NetworkFailure(ex.message ?: "Invalid release metadata payload.")
        }
    }
}
