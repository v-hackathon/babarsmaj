import java.net.URI
import java.util.Properties

plugins {
    id("com.android.application")
}

val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.exists()) {
    keystorePropertiesFile.inputStream().use { keystoreProperties.load(it) }
}

val webOrigin = (project.findProperty("BABAR_WEB_ORIGIN") as? String ?: "https://babarsmaj.vercel.app")
    .trim()
    .trimEnd('/')
val apiOrigin = (project.findProperty("BABAR_API_ORIGIN") as? String ?: "https://babarsmaj.onrender.com/api/v1")
    .trim()
    .trimEnd('/')
val webUri = URI(webOrigin)
val webHost = webUri.host ?: "babarsmaj.vercel.app"
val expectedSigningSha256 = (project.findProperty("BABAR_ADMIN_EXPECTED_SIGNING_SHA256") as? String ?: "").trim()
val adminVersionCode = (project.findProperty("BABAR_ADMIN_VERSION_CODE") as? String)?.toIntOrNull() ?: 1
val adminVersionName = (project.findProperty("BABAR_ADMIN_VERSION_NAME") as? String ?: "1.0.0").trim()

android {
    namespace = "org.babarcommunity.admin"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.babarcommunity.admin"
        minSdk = 24
        targetSdk = 35
        versionCode = adminVersionCode
        versionName = adminVersionName

        manifestPlaceholders["webHost"] = webHost
        buildConfigField("String", "WEB_ORIGIN", "\"$webOrigin\"")
        buildConfigField("String", "API_ORIGIN", "\"$apiOrigin\"")
        buildConfigField("String", "LAUNCH_PATH", "\"/admin/login?app_mode=apk&app_target=admin\"")

        resValue(
            "string",
            "asset_statements",
            """[{"relation": ["delegate_permission/common.handle_all_urls"], "target": {"namespace": "web", "site": "$webOrigin"}}]""",
        )
    }

    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                storeFile = rootProject.file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ""
            isDebuggable = true
            buildConfigField("boolean", "ALLOW_INSECURE_LOCAL_HTTP", "true")
            buildConfigField("String", "EXPECTED_SIGNING_SHA256", "\"\"")
            resValue("string", "app_name", "Babar Admin (Debug)")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            buildConfigField("boolean", "ALLOW_INSECURE_LOCAL_HTTP", "false")
            buildConfigField("String", "EXPECTED_SIGNING_SHA256", "\"$expectedSigningSha256\"")
            resValue("string", "app_name", "Babar Community Admin")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
            signingConfigs.findByName("release")?.let {
                signingConfig = it
            }
        }
    }

    buildFeatures {
        buildConfig = true
        resValues = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":twa-core"))
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    testImplementation("junit:junit:4.13.2")
}
