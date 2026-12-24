#requires -Version 5.1
<#
.SYNOPSIS
    Uploads MP4 and manifest JSON files to Cloudflare R2 for a channel.

.DESCRIPTION
    This script uploads video files and their manifest JSON to Cloudflare R2
    under the appropriate channel prefix (natkhat-toons or clipnest).

.PARAMETER Channel
    The channel name: 'natkhat-toons' or 'clipnest'

.PARAMETER Mp4Path
    Path to the MP4 video file to upload

.PARAMETER ManifestPath
    Path to the JSON manifest file to upload

.EXAMPLE
    .\scripts\push-r2-channel.ps1 -Channel natkhat-toons -Mp4Path "queue\natkhat-toons\video.mp4" -ManifestPath "queue\manifests\video.json"

.EXAMPLE
    .\scripts\push-r2-channel.ps1 -Channel clipnest -Mp4Path "queue\clipnest\video.mp4" -ManifestPath "queue\manifests\video.json" -DryRun
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('natkhat-toons', 'clipnest')]
    [string]$Channel,

    [Parameter(Mandatory=$true)]
    [string]$Mp4Path,

    [Parameter(Mandatory=$true)]
    [string]$ManifestPath,

    [switch]$DryRun
)

# Validate required R2 credentials
if (-not $env:R2_ACCOUNT_ID -or -not $env:R2_ACCESS_KEY_ID -or -not $env:R2_SECRET_ACCESS_KEY -or -not $env:R2_BUCKET_NAME) {
    Write-Error "Missing required R2 environment variables. Set: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME"
    exit 1
}

# Validate input files exist
if (-not (Test-Path $Mp4Path)) {
    Write-Error "MP4 file not found: $Mp4Path"
    exit 1
}

if (-not (Test-Path $ManifestPath)) {
    Write-Error "Manifest file not found: $ManifestPath"
    exit 1
}

# Define S3 upload paths
$mp4Key = "$Channel/$([System.IO.Path]::GetFileName($Mp4Path))"
$manifestKey = "$Channel/$([System.IO.Path]::GetFileName($ManifestPath))"

Write-Host "Uploading to R2 bucket: $env:R2_BUCKET_NAME"
Write-Host "Channel: $Channel"
Write-Host "MP4 key: $mp4Key"
Write-Host "Manifest key: $manifestKey"

if ($DryRun) {
    Write-Host "DRY RUN: Would upload files to R2"
    Write-Host "  MP4: $Mp4Path -> $env:R2_BUCKET_NAME/$mp4Key"
    Write-Host "  Manifest: $ManifestPath -> $env:R2_BUCKET_NAME/$manifestKey"
    exit 0
}

# Execute Python upload script using boto3
$tempDir = [System.IO.Path]::GetTempPath()
$pythonScriptPath = "$tempDir/r2_upload_$(Get-Random).py"

$pythonContent = @"
import boto3
import os
import sys

# R2 configuration from environment
account_id = os.environ.get('R2_ACCOUNT_ID', '')
access_key_id = os.environ.get('R2_ACCESS_KEY_ID', '')
secret_access_key = os.environ.get('R2_SECRET_ACCESS_KEY', '')
bucket_name = os.environ.get('R2_BUCKET_NAME', '')
channel = '$Channel'
mp4_path = r'$Mp4Path'
manifest_path = r'$ManifestPath'
mp4_key = f'{channel}/{os.path.basename(mp4_path)}'
manifest_key = f'{channel}/{os.path.basename(manifest_path)}'

# Create S3 client configured for Cloudflare R2
s3 = boto3.client(
    's3',
    region_name='auto',
    endpoint_url=f'https://{account_id}.r2.cloudflarestorage.com',
    aws_access_key_id=access_key_id,
    aws_secret_access_key=secret_access_key
)

try:
    # Upload MP4 with video/mp4 content type
    with open(mp4_path, 'rb') as f:
        mp4_data = f.read()
    s3.put_object(
        Bucket=bucket_name,
        Key=mp4_key,
        Body=mp4_data,
        ContentType='video/mp4'
    )
    print(f'✓ Uploaded MP4: {mp4_key}')

    # Upload manifest JSON with application/json content type
    with open(manifest_path, 'rb') as f:
        manifest_data = f.read()
    s3.put_object(
        Bucket=bucket_name,
        Key=manifest_key,
        Body=manifest_data,
        ContentType='application/json'
    )
    print(f'✓ Uploaded Manifest: {manifest_key}')

    # Verify uploads by checking file sizes
    mp4_size = os.path.getsize(mp4_path)
    manifest_size = os.path.getsize(manifest_path)
    print(f'  MP4 size: {mp4_size:,} bytes')
    print(f'  Manifest size: {manifest_size:,} bytes')

    print(f'SUCCESS: Both files uploaded to {bucket_name}/{channel}/')

except Exception as e:
    print(f'ERROR: {e}')
    sys.exit(1)
"@

# Write to file explicitly to avoid PowerShell variable issues
[System.IO.File]::WriteAllText($pythonScriptPath, $pythonContent)

try {
    $result = & python "$pythonScriptPath"
    if ($LASTEXITCODE -ne 0) {
        Write-Error "Upload failed with exit code: $LASTEXITCODE"
        exit 1
    }
    Write-Output $result
} finally {
    # Cleanup temp Python script
    try { Remove-Item -Path $pythonScriptPath -ErrorAction SilentlyContinue } catch {}
}