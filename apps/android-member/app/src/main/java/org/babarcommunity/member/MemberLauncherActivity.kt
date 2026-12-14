package org.babarcommunity.member

import org.babarcommunity.twacore.AppTargetMode
import org.babarcommunity.twacore.BaseTwaLauncherActivity
import org.babarcommunity.twacore.TwaAppConfig

class MemberLauncherActivity : BaseTwaLauncherActivity() {
    override fun buildTwaConfig(): TwaAppConfig = TwaAppConfig(
        appTarget = AppTargetMode.MEMBER,
        expectedPackageId = BuildConfig.APPLICATION_ID,
        appDisplayName = "BABAR COMMUNITY",
        tagline = "Together We Grow, Together We Connect",
        webOrigin = BuildConfig.WEB_ORIGIN,
        apiOrigin = BuildConfig.API_ORIGIN,
        launchPath = BuildConfig.LAUNCH_PATH,
        expectedSigningSha256 = BuildConfig.EXPECTED_SIGNING_SHA256,
        versionCode = BuildConfig.VERSION_CODE,
        versionName = BuildConfig.VERSION_NAME,
        allowInsecureLocalHttp = BuildConfig.ALLOW_INSECURE_LOCAL_HTTP,
    )
}
