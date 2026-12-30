#Requires -Version 7.0
# Run only in a clean CI/disposable checkout after npm ci and the CI web build.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$android = Join-Path $root 'android'
$dummyConfig = Join-Path $android 'app/src/prod/google-services.json'
$plugin = Join-Path $root 'node_modules/capacitor-secure-storage-plugin/android/build.gradle'
$gradle = Join-Path $android $(if ($IsWindows) { 'gradlew.bat' } else { 'gradlew' })
$npx = if ($IsWindows) { 'npx.cmd' } else { 'npx' }

foreach ($name in @('HAU_ANDROID_KEYSTORE','HAU_ANDROID_KEYSTORE_PASSWORD','HAU_ANDROID_KEY_ALIAS','HAU_ANDROID_KEY_PASSWORD','HAU_UPLOAD_KEYSTORE_B64','HAU_FIREBASE_WEB_JSON','HAU_GOOGLE_SERVICES_JSON','HAU_PLAY_ACCESS_TOKEN')) {
    if ([Environment]::GetEnvironmentVariable($name)) { throw "No-secret verification must not run with $name set." }
}
foreach ($path in @('app/google-services.json','app/src/dev/google-services.json','app/src/prod/google-services.json')) {
    if (Test-Path -LiteralPath (Join-Path $android $path)) { throw 'Refusing to overwrite an existing Android Firebase configuration.' }
}
foreach ($name in @('firebase','relay')) {
    $expected = Join-Path $root "src/environments/$name.example.json"
    $actual = Join-Path $root "src/environments/$name.json"
    if (!(Test-Path -LiteralPath $actual -PathType Leaf) -or
        (Get-FileHash -LiteralPath $actual).Hash -ne (Get-FileHash -LiteralPath $expected).Hash) {
        throw 'Use the checked-in example web configurations before running native CI.'
    }
}
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { $env:ANDROID_SDK_ROOT }
if (!$sdk -or !(Test-Path -LiteralPath (Join-Path $sdk 'platforms/android-36/android.jar') -PathType Leaf)) {
    throw 'Install Android SDK Platform 36 and set ANDROID_HOME.'
}
if (!(Test-Path -LiteralPath (Join-Path $root 'www/index.html') -PathType Leaf)) {
    throw 'Build the Android Play web variant with the CI configuration first.'
}
$fake = @"
{
  "project_info": {
    "project_number": "123456789012",
    "project_id": "hau-ci-placeholder"
  },
  "client": [{
    "client_info": {
      "mobilesdk_app_id": "1:123456789012:android:0123456789abcdef",
      "android_client_info": { "package_name": "ro.denhau.hau" }
    },
    "api_key": [{ "current_key": "ci-placeholder-not-a-credential" }]
  }],
  "configuration_version": "1"
}
"@
$originalPlugin = [IO.File]::ReadAllText($plugin)
Push-Location $root
try {
    [IO.File]::WriteAllText($dummyConfig,$fake,[Text.UTF8Encoding]::new($false))
    & $npx --no-install cap sync android
    if ($LASTEXITCODE -ne 0) { throw 'Capacitor native sync failed.' }

    # Same AGP compatibility adjustment as the signed release script.
    $compatible = $originalPlugin.Replace(
        "getDefaultProguardFile('proguard-android.txt')",
        "getDefaultProguardFile('proguard-android-optimize.txt')"
    )
    if ($compatible -ne $originalPlugin) {
        [IO.File]::WriteAllText($plugin,$compatible)
    }
    & $gradle -p $android --no-daemon :app:testProdReleaseUnitTest --rerun
    if ($LASTEXITCODE -ne 0) { throw 'Native prodRelease unit tests failed.' }
    $results = Join-Path $android 'app/build/test-results/testProdReleaseUnitTest'
    $count = 0
    Get-ChildItem -LiteralPath $results -Filter 'TEST-*.xml' | ForEach-Object {
        $suite = ([xml](Get-Content -LiteralPath $_.FullName -Raw)).testsuite
        if ([int]$suite.failures -gt 0 -or [int]$suite.errors -gt 0 -or [int]$suite.skipped -gt 0) {
            throw 'Native test report contains failed, errored or skipped tests.'
        }
        $count += [int]$suite.tests
    }
    if ($count -eq 0) { throw 'No native prodRelease tests were executed.' }
    Write-Output "Verified $count native prodRelease unit tests."
} finally {
    # Never leave the synthetic config or project-dependency patch in a checkout.
    if (Test-Path -LiteralPath $dummyConfig) { Remove-Item -LiteralPath $dummyConfig -Force }
    [IO.File]::WriteAllText($plugin,$originalPlugin)
    Pop-Location
}
