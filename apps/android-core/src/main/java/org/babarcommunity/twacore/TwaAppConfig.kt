package org.babarcommunity.twacore

enum class AppTargetMode(val apiParam: String) {
    MEMBER("member"),
    ADMIN("admin"),
}

data class TwaAppConfig(
    val appTarget: AppTargetMode,
    val expectedPackageId: String,
    val appDisplayName: String,
    val tagline: String,
    val webOrigin: String,
    val apiOrigin: String,
    val launchPath: String,
    val expectedSigningSha256: String,
    val versionCode: Int,
    val versionName: String,
    val allowInsecureLocalHttp: Boolean,
)
