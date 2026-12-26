$ErrorActionPreference = "Stop"

# Optional: load .env if R2_BUCKET isn't already in the environment
$envFile = "D:\monetization-dashboard\.env"
if (-not $env:R2_BUCKET -and (Test-Path $envFile)) {
  Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') {
      [Environment]::SetEnvironmentVariable($matches[1], $matches[2].Trim('"').Trim("'"), "Process")
    }
  }
}

New-Item -ItemType Directory -Force -Path `
  "D:\monetization-dashboard\queue\natkhat-toons",
  "D:\monetization-dashboard\queue\clipnest",
  "D:\monetization-dashboard\queue\manifests",
  "D:\roblox-pool\assets",
  "D:\roblox-pool\tmp" | Out-Null

$inClip  = Get-ChildItem "D:\roblox-pool" -Filter *.mp4 -Recurse |
  Where-Object { $_.DirectoryName -notlike "*\tmp*" } |
  Select-Object -First 1 -ExpandProperty FullName
$inAudio = Get-ChildItem "D:\roblox-pool" -Filter *.wav -Recurse |
  Select-Object -First 1 -ExpandProperty FullName

$outMp4  = "D:\monetization-dashboard\queue\natkhat-toons\dryrun-natkhat-1080x1920.mp4"
$outJson = "D:\monetization-dashboard\queue\manifests\natkhat-toons-dryrun.json"

if (-not $inClip) {
  throw "No .mp4 clip found under D:\roblox-pool - drop at least one clip there first."
}

$vf = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30"
if ($inAudio) {
  ffmpeg -y -i $inClip -i $inAudio -vf $vf -c:v libx264 -preset veryfast -crf 23 -threads 2 -pix_fmt yuv420p -c:a aac -b:a 128k -shortest -movflags +faststart $outMp4
} else {
  ffmpeg -y -i $inClip -vf $vf -c:v libx264 -preset veryfast -crf 23 -threads 2 -pix_fmt yuv420p -an -movflags +faststart $outMp4
}

ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of default=nw=1 $outMp4

@{
  id           = "natkhat-toons-dryrun"
  channel      = "natkhat-toons"
  r2_video_key = "natkhat-toons/dryrun-natkhat-1080x1920.mp4"
  resolution   = "1080x1920"
  dry_run      = $true
} | ConvertTo-Json | Set-Content $outJson -Encoding UTF8

python "D:\monetization-dashboard\scripts\upload_dryrun_r2.py"
