package org.babarcommunity.admin

import org.babarcommunity.twacore.AppTargetMode
import org.babarcommunity.twacore.BaseTwaLauncherActivity
import org.babarcommunity.twacore.TwaAppConfig

class AdminLauncherActivity : BaseTwaLauncherActivity() {
    override fun buildTwaConfig(): TwaAppConfig = TwaAppConfig(
        appTarget = AppTargetMode.ADMIN,
        expectedPackageId = BuildConfig.APPLICATION_ID,
        appDisplayName = "BABAR COMMUNITY ADMIN",
        tagline = "Authorized Governance & Administration",
        webOrigin = BuildConfig.WEB_ORIGIN,
        apiOrigin = BuildConfig.API_ORIGIN,
        launchPath = BuildConfig.LAUNCH_PATH,
        expectedSigningSha256 = BuildConfig.EXPECTED_SIGNING_SHA256,
        versionCode = BuildConfig.VERSION_CODE,
        versionName = BuildConfig.VERSION_NAME,
        allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
    )
}
