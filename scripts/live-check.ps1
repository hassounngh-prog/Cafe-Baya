$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { 'C:\Users\asus\AppData\Local\Android\Sdk' }
$env:ANDROID_HOME = $sdk
$adb = Join-Path $sdk 'platform-tools\adb.exe'
$emulator = Join-Path $sdk 'emulator\emulator.exe'
$avd = 'medium_phone'
$appId = 'com.coffe.worker'
$activity = 'com.coffe.worker/.MainActivity'
$shot = Join-Path $env:TEMP 'coffe-live-check.png'
$dump = Join-Path $env:TEMP 'coffe-live-check-window.xml'

function Check-LastExit {
    if ($LASTEXITCODE -ne 0) { throw "Command failed with exit code $LASTEXITCODE" }
}

$devices = & $adb devices | Select-String 'device$'
if (-not $devices) {
    Write-Host "Starting AVD $avd ..."
    Start-Process -FilePath $emulator -ArgumentList "-avd $avd -no-snapshot" | Out-Null
    & $adb wait-for-device | Out-Null
    Check-LastExit
}

Write-Host 'Waiting for Android boot ...'
$boot = ''
for ($i = 0; $i -lt 120; $i++) {
    $boot = (& $adb shell getprop sys.boot_completed).Trim()
    if ($boot -eq '1') { break }
    Start-Sleep -Seconds 2
}
if ($boot -ne '1') { throw 'Android boot did not complete in time' }

$shell = New-Object -ComObject WScript.Shell
$null = $shell.AppActivate("Android Emulator - $avd`:5554")

Set-Location (Join-Path $repo 'android')
Write-Host 'Building APK ...'
& .\gradlew.bat assembleDebug --no-daemon
Check-LastExit

$apk = Join-Path $repo 'android\app\build\outputs\apk\debug\app-debug.apk'
Write-Host 'Installing APK ...'
& $adb install -r $apk | Out-Null
Check-LastExit

& $adb shell am force-stop $appId | Out-Null
& $adb shell am start -n $activity | Out-Null
Check-LastExit

Start-Sleep -Seconds 3
Write-Host 'Resumed activity:'
& $adb shell dumpsys activity activities | Select-String 'topResumedActivity' | Select-Object -First 1

& $adb shell screencap -p /sdcard/coffe-live-check.png | Out-Null
& $adb pull /sdcard/coffe-live-check.png $shot | Out-Null
Check-LastExit

& $adb shell uiautomator dump /sdcard/coffe-live-check.xml | Out-Null
& $adb pull /sdcard/coffe-live-check.xml $dump | Out-Null
Check-LastExit

Write-Host "SCREENSHOT=$shot"
Write-Host "UI_DUMP=$dump"
Write-Host 'LIVE_CHECK=PASS'
