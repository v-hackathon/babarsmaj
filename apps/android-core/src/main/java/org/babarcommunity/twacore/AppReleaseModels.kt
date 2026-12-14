package org.babarcommunity.twacore

sealed class ReleaseCheckResult {
    data object UpToDate : ReleaseCheckResult()
    data class UpdateAvailable(val release: ValidatedReleaseMetadata) : ReleaseCheckResult()
    data class NetworkFailure(val message: String) : ReleaseCheckResult()
}
