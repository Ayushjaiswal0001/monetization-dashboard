#requires -Version 5.1
<#
.SYNOPSIS
    End-to-end 9:16 vertical video render, ffprobe verification, R2 upload, and cleanup pipeline.

.PARAMETER Channel
    Target channel: natkhat-toons | clipnest

.PARAMETER Live
    If set, sets dry_run=false and routes to <channel>/live/. Otherwise routes to <channel>/dryrun/.

.PARAMETER CleanupOldDryRuns
    If set, deletes R2 keys containing "dryrun" older than 7 days.
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("natkhat-toons", "clipnest")]
    [string]$Channel,

    [switch]$Live,

    [switch]$CleanupOldDryRuns
)

$ErrorActionPreference = "Stop"

# ---- Load .env into Process environment (never overwrite existing env vars, never print secrets) ----
$envPath = "D:\monetization-dashboard\.env"
if (Test-Path $envPath) {
    Get-Content $envPath | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#")) {
            $parts = $line.Split("=", 2)
            if ($parts.Count -eq 2) {
                $key = $parts[0].Trim()
                $val = $parts[1].Trim().Trim('"').Trim("'")
                if (-not [Environment]::GetEnvironmentVariable($key, "Process")) {
                    [Environment]::SetEnvironmentVariable($key, $val, "Process")
                }
            }
        }
    }
}

# Derive R2_ENDPOINT and R2_BUCKET if .env uses R2_ACCOUNT_ID / R2_BUCKET_NAME
if (-not $env:R2_ENDPOINT -and $env:R2_ACCOUNT_ID) {
    $env:R2_ENDPOINT = "https://$($env:R2_ACCOUNT_ID).r2.cloudflarestorage.com"
}
if (-not $env:R2_BUCKET -and $env:R2_BUCKET_NAME) {
    $env:R2_BUCKET = $env:R2_BUCKET_NAME
}

# ---- Verify required R2 env vars ----
$required = @("R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET")
$missing = $required | Where-Object { -not [Environment]::GetEnvironmentVariable($_, "Process") }
if ($missing) {
    Write-Error "Missing required R2 env vars: $($missing -join ', '). Fill them in $envPath"
    exit 1
}

# ---- Ensure directories exist ----
$queueRoot = "D:\monetization-dashboard\queue"
$channelDir = Join-Path $queueRoot $Channel
$manifestDir = Join-Path $queueRoot "manifests"
$poolRoot = "D:\roblox-pool"
$pyScript = "D:\monetization-dashboard\scripts\_r2_sync.py"
$statePath = Join-Path $queueRoot "state.json"

New-Item -ItemType Directory -Force -Path $channelDir, $manifestDir | Out-Null

# ---- Locate source .mp4 (prefer D:\roblox-pool, excluding tmp; fallback to queue/<channel>) ----
$mp4Clip = $null
if (Test-Path $poolRoot) {
    $mp4Clip = Get-ChildItem -Path $poolRoot -Filter "*.mp4" -Recurse -File |
        Where-Object { $_.DirectoryName -notlike "*\tmp*" } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
}
if (-not $mp4Clip) {
    $mp4Clip = Get-ChildItem -Path $channelDir -Filter "*.mp4" -File |
        Where-Object { $_.Name -notlike "dryrun-*" -and $_.Name -notlike "live-*" } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
}
if (-not $mp4Clip) {
    Write-Error "No source .mp4 found under $poolRoot or $channelDir"
    exit 1
}
Write-Host "Source MP4: $($mp4Clip.FullName)"

# ---- Locate latest .wav under D:\roblox-pool (preserve source audio if none) ----
$wavAudio = $null
if (Test-Path $poolRoot) {
    $wavAudio = Get-ChildItem -Path $poolRoot -Filter "*.wav" -Recurse -File |
        Where-Object { $_.DirectoryName -notlike "*\tmp*" } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
}
if ($wavAudio) {
    Write-Host "Muxing latest WAV audio: $($wavAudio.FullName)"
} else {
    Write-Host "No .wav found under $poolRoot - preserving source .mp4 audio stream"
}

# ---- Determine mode, IDs, and R2 keys ----
$subdir = if ($Live) { "live" } else { "dryrun" }
$isDryRun = (-not $Live.IsPresent)
$sourceBase = [System.IO.Path]::GetFileNameWithoutExtension($mp4Clip.Name)
$manifestId = "$Channel-$subdir-$sourceBase"

$outMp4 = Join-Path $channelDir "$subdir-$Channel-$sourceBase-1080x1920.mp4"
$manifestPath = Join-Path $manifestDir "$manifestId.json"
$r2VideoKey = "$Channel/$subdir/$subdir-$Channel-$sourceBase-1080x1920.mp4"
$r2ManifestKey = "$Channel/$subdir/$manifestId.json"

$publicBase = if ($env:R2_PUBLIC_BASE_URL) {
    $env:R2_PUBLIC_BASE_URL.TrimEnd("/")
} else {
    "https://pub-994ab50f9b92ceb5b31e55bb993fba3e.r2.dev"
}
$ctaUrl = "$publicBase/$r2VideoKey"

# ---- Load idempotent state.json ----
$uploadedIds = New-Object System.Collections.Generic.List[string]
if (Test-Path $statePath) {
    $rawState = Get-Content $statePath -Raw | ConvertFrom-Json
    if ($rawState.uploaded_ids) {
        foreach ($item in $rawState.uploaded_ids) {
            if ($item) { [void]$uploadedIds.Add([string]$item) }
        }
    }
}

if ($uploadedIds.Contains($manifestId)) {
    Write-Host "Skipping '$manifestId' - already recorded in state.json (idempotent)."
    if ($CleanupOldDryRuns) {
        & python $pyScript --channel $Channel --cleanup-only
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
    exit 0
}

# ---- Render 9:16 1080x1920 low-heat/low-RAM MP4 with audio ----
$vf = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30"
$ffArgs = @("-y", "-i", $mp4Clip.FullName)
if ($wavAudio) {
    $ffArgs += @(
        "-i", $wavAudio.FullName,
        "-vf", $vf,
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "23",
        "-threads", "2",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "128k",
        "-shortest",
        "-movflags", "+faststart",
        $outMp4
    )
} else {
    $ffArgs += @(
        "-vf", $vf,
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "23",
        "-threads", "2",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "128k",
        "-movflags", "+faststart",
        $outMp4
    )
}

Write-Host "Rendering vertical 9:16 video -> $outMp4"
& ffmpeg @ffArgs
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $outMp4)) {
    Write-Error "FFmpeg failed with exit code $LASTEXITCODE"
    exit 1
}

# ---- Verify output with ffprobe (1080x1920, h264, aac) ----
Write-Host "Verifying rendered MP4 with ffprobe..."
$vProbeJson = & ffprobe -v error -print_format json -select_streams v:0 -show_entries stream=width,height,codec_name $outMp4
if ($LASTEXITCODE -ne 0) {
    Write-Error "ffprobe video check failed"
    exit 1
}
$vStream = ($vProbeJson | ConvertFrom-Json).streams | Select-Object -First 1
if (-not $vStream -or $vStream.width -ne 1080 -or $vStream.height -ne 1920 -or $vStream.codec_name -ne "h264") {
    Write-Error "Video verification failed: got $($vStream.width)x$($vStream.height) codec=$($vStream.codec_name)"
    exit 1
}

$aProbeJson = & ffprobe -v error -print_format json -select_streams a:0 -show_entries stream=codec_name $outMp4
if ($LASTEXITCODE -ne 0) {
    Write-Error "ffprobe audio check failed"
    exit 1
}
$aStream = ($aProbeJson | ConvertFrom-Json).streams | Select-Object -First 1
$hasAudio = ($null -ne $aStream -and $aStream.codec_name -eq "aac")
if (-not $hasAudio) {
    Write-Error "Audio verification failed: expected aac stream, got '$($aStream.codec_name)'"
    exit 1
}
Write-Host "ffprobe OK: 1080x1920 h264 + aac audio"

# ---- Write manifest JSON ----
$nowUtc = (Get-Date).ToUniversalTime().ToString("o")
$manifestObj = [ordered]@{
    id           = $manifestId
    channel      = $Channel
    r2_video_key = $r2VideoKey
    resolution   = "1080x1920"
    has_audio    = $true
    cta_url      = $ctaUrl
    dry_run      = $isDryRun
    created_at   = $nowUtc
}
$manifestObj | ConvertTo-Json -Depth 5 | Set-Content -Path $manifestPath -Encoding UTF8
Write-Host "Manifest written: $manifestPath"

# ---- Upload to R2 via _r2_sync.py ----
$pyArgs = @(
    $pyScript,
    "--channel", $Channel,
    "--mp4", $outMp4,
    "--manifest", $manifestPath,
    "--video-key", $r2VideoKey,
    "--manifest-key", $r2ManifestKey
)
if ($CleanupOldDryRuns) {
    $pyArgs += "--cleanup-old-dryruns"
}

& python @pyArgs
if ($LASTEXITCODE -ne 0) {
    Write-Error "R2 sync failed with exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}

# ---- Record idempotent state only after successful upload ----
[void]$uploadedIds.Add($manifestId)
$newState = [ordered]@{
    uploaded_ids = $uploadedIds.ToArray()
    last_updated = $nowUtc
}
$newState | ConvertTo-Json -Depth 5 | Set-Content -Path $statePath -Encoding UTF8
Write-Host "State updated: '$manifestId' recorded in $statePath"
Write-Host "Pipeline complete. R2 key: $r2VideoKey | dry_run=$isDryRun"
