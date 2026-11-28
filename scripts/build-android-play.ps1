param(
    [Parameter(Mandatory)]
    [ValidateRange(1, 2100000000)]
    [int]$VersionCode,

    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$VersionName
)

$ErrorActionPreference = 'Stop'
$frontendRoot = Split-Path -Parent $PSScriptRoot
$androidRoot = Join-Path $frontendRoot 'android'
$applicationId = 'ro.denhau.hau'
$firebasePath = Join-Path $androidRoot 'app/src/prod/google-services.json'

if (-not (Test-Path -LiteralPath $firebasePath -PathType Leaf)) {
    throw "Missing Firebase config for $applicationId at $firebasePath."
}
$firebase = Get-Content -LiteralPath $firebasePath -Raw | ConvertFrom-Json
if ($firebase.client.client_info.android_client_info.package_name -notcontains $applicationId) {
    throw "The Firebase config at $firebasePath has no Android client for $applicationId."
}

$signingVariables = @(
    'HAU_ANDROID_KEYSTORE',
    'HAU_ANDROID_KEYSTORE_PASSWORD',
    'HAU_ANDROID_KEY_ALIAS',
    'HAU_ANDROID_KEY_PASSWORD'
)
foreach ($name in $signingVariables) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($name))) {
        throw "Set $name in the build process environment before building a Play release."
    }
}
$keystore = (Resolve-Path -LiteralPath $env:HAU_ANDROID_KEYSTORE).ProviderPath

function Invoke-BuildStep {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command failed with exit code $LASTEXITCODE."
    }
}

$buildEnvironment = @{
    CAP_APP_ID               = $applicationId
    CAP_APP_NAME             = 'HAU'
    CAP_WEB_DIR              = 'www'
    HAU_ANDROID_KEYSTORE     = $keystore
    HAU_ANDROID_VERSION_CODE = [string]$VersionCode
    HAU_ANDROID_VERSION_NAME = $VersionName
}
$previousEnvironment = @{}
Push-Location $frontendRoot
try {
    foreach ($name in $buildEnvironment.Keys) {
        $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name)
        [Environment]::SetEnvironmentVariable($name, $buildEnvironment[$name])
    }
    Invoke-BuildStep 'npm.cmd' @('run', 'build', '--', '--configuration', 'production,android-play')
    Invoke-BuildStep 'npx.cmd' @('cap', 'sync', 'android')

    # AGP 9 rejects the legacy ProGuard file used by secure-storage-plugin 0.13.
    $secureStorageGradle = Join-Path $frontendRoot 'node_modules/capacitor-secure-storage-plugin/android/build.gradle'
    $pluginBuild = [IO.File]::ReadAllText($secureStorageGradle)
    $compatibleBuild = $pluginBuild.Replace(
        "getDefaultProguardFile('proguard-android.txt')",
        "getDefaultProguardFile('proguard-android-optimize.txt')"
    )
    if ($compatibleBuild -ne $pluginBuild) {
        [IO.File]::WriteAllText($secureStorageGradle, $compatibleBuild)
    }

    Invoke-BuildStep (Join-Path $androidRoot 'gradlew.bat') @('-p', $androidRoot, ':app:bundleProdRelease')

    $bundle = Join-Path $androidRoot 'app/build/outputs/bundle/prodRelease/app-prod-release.aab'
    if (-not (Test-Path -LiteralPath $bundle -PathType Leaf)) {
        throw "Gradle did not produce the expected App Bundle: $bundle"
    }
    Write-Output "Play App Bundle: $bundle"
}
finally {
    foreach ($name in $previousEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name])
    }
    Pop-Location
}
