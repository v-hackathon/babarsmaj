package org.babarcommunity.twacore

import android.content.Context
import android.content.Intent
import android.graphics.Outline
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsIntent
import androidx.browser.trusted.TrustedWebActivityDisplayMode
import androidx.browser.trusted.TrustedWebActivityIntentBuilder
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.androidbrowserhelper.trusted.TwaLauncher
import com.google.android.material.button.MaterialButton
import java.io.File
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

abstract class BaseTwaLauncherActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_OPEN_UPDATES = "org.babarcommunity.extra.OPEN_UPDATES"
        private const val PREFS_NAME = "babar_twa_prefs"
        private const val KEY_SNOOZED_VERSION = "snoozed_version_code"
    }

    protected abstract fun buildTwaConfig(): TwaAppConfig

    private lateinit var config: TwaAppConfig
    private var twaLauncher: TwaLauncher? = null
    private val ioExecutor: ExecutorService = Executors.newSingleThreadExecutor()

    private var hasLaunchedTwa = false
    private var updatePromptActive = false
    private var currentRelease: ValidatedReleaseMetadata? = null
    private var pendingInstallApk: File? = null

    private lateinit var titleView: TextView
    private lateinit var subtitleView: TextView
    private lateinit var spinnerView: ProgressBar
    private lateinit var statusView: TextView
    private lateinit var updateCard: LinearLayout
    private lateinit var updateBadge: TextView
    private lateinit var updateHeading: TextView
    private lateinit var updateVersions: TextView
    private lateinit var updateNotes: TextView
    private lateinit var downloadProgress: ProgressBar
    private lateinit var updateErrorText: TextView
    private lateinit var btnUpdateNow: MaterialButton
    private lateinit var btnRetry: MaterialButton
    private lateinit var btnLater: MaterialButton

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        config = buildTwaConfig()
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_twa_launcher)
        val insetsController = WindowCompat.getInsetsController(window, window.decorView)
        insetsController.isAppearanceLightStatusBars = false
        insetsController.isAppearanceLightNavigationBars = false

        val rootView = findViewById<ScrollView>(R.id.launcher_root)
        ViewCompat.setOnApplyWindowInsetsListener(rootView) { view, insets ->
            val sysBars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            view.setPadding(sysBars.left, sysBars.top, sysBars.right, sysBars.bottom)
            insets
        }

        val logoRing = findViewById<FrameLayout>(R.id.launcher_logo_ring)
        logoRing.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(view: View, outline: Outline) {
                outline.setOval(0, 0, view.width, view.height)
            }
        }
        logoRing.clipToOutline = true

        bindViews()
        titleView.text = config.appDisplayName
        subtitleView.text = config.tagline

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val release = currentRelease
                    if (updatePromptActive && release?.isMandatory == true) {
                        // Do not allow Back button to bypass a confirmed mandatory security update.
                        finish()
                        return
                    }
                    if (updatePromptActive) {
                        launchTargetTwa()
                        return
                    }
                    finish()
                }
            },
        )

        val forceUpdateUi = intent?.getBooleanExtra(EXTRA_OPEN_UPDATES, false) == true
        runStartupFlow(forceUpdateUi)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        hasLaunchedTwa = false
        val forceUpdateUi = intent.getBooleanExtra(EXTRA_OPEN_UPDATES, false)
        if (forceUpdateUi) {
            runStartupFlow(true)
        } else {
            launchTargetTwa()
        }
    }

    override fun onResume() {
        super.onResume()
        val stagedApk = pendingInstallApk
        if (stagedApk != null && stagedApk.exists()) {
            val canInstall = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                packageManager.canRequestPackageInstalls()
            } else {
                true
            }
            if (canInstall) {
                pendingInstallApk = null
                ApkInstallerHelper.launchSystemInstaller(this, stagedApk)
                return
            }
        }

        // Standard TWA task behavior: once Chrome Custom Tab TWA closes on user Back, finish cleanly
        if (hasLaunchedTwa && !updatePromptActive) {
            finish()
        }
    }

    override fun onDestroy() {
        twaLauncher?.destroy()
        twaLauncher = null
        ioExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun bindViews() {
        titleView = findViewById(R.id.launcher_title)
        subtitleView = findViewById(R.id.launcher_subtitle)
        spinnerView = findViewById(R.id.launch_spinner)
        statusView = findViewById(R.id.launch_status_text)
        updateCard = findViewById(R.id.update_card)
        updateBadge = findViewById(R.id.update_badge)
        updateHeading = findViewById(R.id.update_heading)
        updateVersions = findViewById(R.id.update_versions)
        updateNotes = findViewById(R.id.update_notes)
        downloadProgress = findViewById(R.id.download_progress)
        updateErrorText = findViewById(R.id.update_error_text)
        btnUpdateNow = findViewById(R.id.btn_update_now)
        btnRetry = findViewById(R.id.btn_retry)
        btnLater = findViewById(R.id.btn_later)
    }

    private fun runStartupFlow(explicitUpdateCheck: Boolean) {
        updatePromptActive = false
        spinnerView.visibility = View.VISIBLE
        statusView.text = getString(R.string.twa_status_preparing)
        updateCard.visibility = View.GONE

        ioExecutor.execute {
            val result = AppReleaseApiClient.checkLatestRelease(config)
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                handleReleaseCheckResult(result, explicitUpdateCheck)
            }
        }
    }

    private fun handleReleaseCheckResult(
        result: ReleaseCheckResult,
        explicitUpdateCheck: Boolean,
    ) {
        when (result) {
            is ReleaseCheckResult.UpToDate -> {
                if (explicitUpdateCheck) {
                    showUpToDateCard()
                } else {
                    launchTargetTwa()
                }
            }

            is ReleaseCheckResult.UpdateAvailable -> {
                val release = result.release
                val snoozedVersion = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .getInt(KEY_SNOOZED_VERSION, -1)
                if (!release.isMandatory && !explicitUpdateCheck && snoozedVersion == release.versionCode) {
                    launchTargetTwa()
                    return
                }
                showUpdatePrompt(release)
            }

            is ReleaseCheckResult.NetworkFailure -> {
                if (explicitUpdateCheck) {
                    showNetworkRecoveryCard(result.message)
                } else {
                    // Fail-open recovery path when update API is temporarily unavailable so members/admins are never permanently locked out.
                    launchTargetTwa()
                }
            }
        }
    }

    private fun showUpToDateCard() {
        updatePromptActive = true
        currentRelease = null
        spinnerView.visibility = View.GONE
        statusView.text = "You are running the latest version."
        updateCard.visibility = View.VISIBLE
        updateBadge.text = "Up to Date"
        updateHeading.text = config.appDisplayName
        updateVersions.text = "Installed: v${config.versionName} (code ${config.versionCode})"
        updateNotes.text = "Package ID: ${config.expectedPackageId}"
        downloadProgress.visibility = View.GONE
        updateErrorText.visibility = View.GONE
        btnUpdateNow.visibility = View.GONE
        btnRetry.visibility = View.VISIBLE
        btnRetry.text = getString(R.string.twa_open_app)
        btnRetry.setOnClickListener { launchTargetTwa() }
        btnLater.visibility = View.GONE
    }

    private fun showNetworkRecoveryCard(reason: String) {
        updatePromptActive = true
        currentRelease = null
        spinnerView.visibility = View.GONE
        statusView.text = "Update check temporarily unavailable."
        updateCard.visibility = View.VISIBLE
        updateBadge.text = "Offline / Server Unavailable"
        updateHeading.text = "Could not verify latest APK release"
        updateVersions.text = "Installed: v${config.versionName} (code ${config.versionCode})"
        updateNotes.text = reason
        downloadProgress.visibility = View.GONE
        updateErrorText.visibility = View.GONE

        btnUpdateNow.visibility = View.VISIBLE
        btnUpdateNow.text = getString(R.string.twa_continue_app)
        btnUpdateNow.setOnClickListener { launchTargetTwa() }

        btnRetry.visibility = View.VISIBLE
        btnRetry.text = getString(R.string.twa_retry)
        btnRetry.setOnClickListener { runStartupFlow(true) }
        btnLater.visibility = View.GONE
    }

    private fun showUpdatePrompt(release: ValidatedReleaseMetadata) {
        updatePromptActive = true
        currentRelease = release
        spinnerView.visibility = View.GONE
        statusView.text = if (release.isMandatory) {
            "A required security update is available."
        } else {
            "A newer version of ${config.appDisplayName} is ready."
        }

        updateCard.visibility = View.VISIBLE
        updateBadge.text = if (release.isMandatory) {
            getString(R.string.twa_update_mandatory)
        } else {
            getString(R.string.twa_update_available)
        }
        updateHeading.text = "v${release.versionName} (code ${release.versionCode})"
        updateVersions.text = "Installed: v${config.versionName} (code ${config.versionCode})"
        updateNotes.text = SecurityValidators.selectLocalizedNotes(
            languageCode = Locale.getDefault().language,
            en = release.releaseNotesEn,
            gu = release.releaseNotesGu,
            hi = release.releaseNotesHi,
        ).ifBlank { "Security, stability, and performance improvements." }

        downloadProgress.visibility = View.GONE
        updateErrorText.visibility = View.GONE
        btnUpdateNow.visibility = View.VISIBLE
        btnUpdateNow.isEnabled = true
        btnUpdateNow.text = getString(R.string.twa_update_now)
        btnUpdateNow.setOnClickListener { startVerifiedDownload(release) }

        btnRetry.visibility = View.GONE
        if (release.isMandatory) {
            btnLater.visibility = View.GONE
        } else {
            btnLater.visibility = View.VISIBLE
            btnLater.setOnClickListener {
                getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putInt(KEY_SNOOZED_VERSION, release.versionCode)
                    .apply()
                launchTargetTwa()
            }
        }
    }

    private fun startVerifiedDownload(release: ValidatedReleaseMetadata) {
        btnUpdateNow.isEnabled = false
        btnUpdateNow.text = "Verifying & Downloading…"
        updateErrorText.visibility = View.GONE
        downloadProgress.visibility = View.VISIBLE
        downloadProgress.isIndeterminate = false
        downloadProgress.progress = 5

        ioExecutor.execute {
            val result = ApkInstallerHelper.downloadAndVerifyApk(
                context = applicationContext,
                config = config,
                release = release,
            ) { pct ->
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        downloadProgress.progress = pct.coerceAtLeast(5)
                    }
                }
            }

            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                when (result) {
                    is ApkPrepareResult.ReadyToInstall -> {
                        downloadProgress.progress = 100
                        btnUpdateNow.isEnabled = true
                        btnUpdateNow.text = getString(R.string.twa_update_now)
                        val started = ApkInstallerHelper.launchSystemInstaller(this, result.apkFile)
                        if (!started) {
                            pendingInstallApk = result.apkFile
                            statusView.text = "Enable 'Install unknown apps' for ${config.appDisplayName} to continue."
                        }
                    }

                    is ApkPrepareResult.Failed -> {
                        downloadProgress.visibility = View.GONE
                        updateErrorText.visibility = View.VISIBLE
                        updateErrorText.text = result.message
                        btnUpdateNow.isEnabled = true
                        btnUpdateNow.text = getString(R.string.twa_retry)
                    }
                }
            }
        }
    }

    private fun resolveLaunchUri(): Uri {
        val defaultUri = Uri.parse(config.webOrigin.trimEnd('/') + config.launchPath)
        val incoming = intent?.data?.toString() ?: return defaultUri
        return if (
            SecurityValidators.isAllowedInAppUrl(
                rawUrl = incoming,
                webOrigin = config.webOrigin,
                appTarget = config.appTarget,
                allowInsecureLocalHttp = config.allowInsecureLocalHttp,
            )
        ) {
            val parsed = Uri.parse(incoming)
            if (parsed.getQueryParameter("app_mode") == null) {
                parsed.buildUpon()
                    .appendQueryParameter("app_mode", "apk")
                    .appendQueryParameter("app_target", config.appTarget.apiParam)
                    .build()
            } else {
                parsed
            }
        } else {
            defaultUri
        }
    }

    private fun launchTargetTwa() {
        updatePromptActive = false
        updateCard.visibility = View.GONE
        spinnerView.visibility = View.VISIBLE
        statusView.text = getString(R.string.twa_status_preparing)

        val targetUri = resolveLaunchUri()
        val navyColor = ContextCompat.getColor(this, R.color.babar_navy)
        val colorScheme = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(navyColor)
            .setNavigationBarColor(navyColor)
            .setNavigationBarDividerColor(navyColor)
            .build()

        val twaBuilder = TrustedWebActivityIntentBuilder(targetUri)
            .setDefaultColorSchemeParams(colorScheme)
            .setDisplayMode(TrustedWebActivityDisplayMode.DefaultMode())

        try {
            twaLauncher?.destroy()
            val launcher = TwaLauncher(this)
            twaLauncher = launcher
            launcher.launch(
                twaBuilder,
                CustomTabsCallback(),
                null,
                Runnable {
                    hasLaunchedTwa = true
                },
                TwaLauncher.CCT_FALLBACK_STRATEGY,
            )
        } catch (_: Exception) {
            try {
                val cctIntent = CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(colorScheme)
                    .build()
                cctIntent.launchUrl(this, targetUri)
                hasLaunchedTwa = true
            } catch (ex: Exception) {
                showNetworkRecoveryCard(
                    ex.message ?: "No compatible browser or Chrome Custom Tabs provider found.",
                )
            }
        }
    }
}
