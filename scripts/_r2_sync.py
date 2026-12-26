#!/usr/bin/env python3
"""
_r2_sync.py - Upload rendered 9:16 vertical videos and manifests to Cloudflare R2,
verify video/audio streams with ffprobe, and optionally clean up dryrun keys > 7 days old.

Loads R2 credentials from environment (never hardcodes or prints secrets).
"""

import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

import boto3


def get_r2_config():
    """Load R2 configuration from environment, supporting R2_ENDPOINT/R2_BUCKET or R2_ACCOUNT_ID/R2_BUCKET_NAME."""
    account_id = os.environ.get("R2_ACCOUNT_ID", "").strip()
    endpoint = os.environ.get("R2_ENDPOINT", "").strip()
    if not endpoint and account_id:
        endpoint = f"https://{account_id}.r2.cloudflarestorage.com"

    bucket = os.environ.get("R2_BUCKET", "").strip() or os.environ.get("R2_BUCKET_NAME", "").strip()
    access_key = os.environ.get("R2_ACCESS_KEY_ID", "").strip()
    secret_key = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip()

    missing = []
    if not endpoint:
        missing.append("R2_ENDPOINT (or R2_ACCOUNT_ID)")
    if not access_key:
        missing.append("R2_ACCESS_KEY_ID")
    if not secret_key:
        missing.append("R2_SECRET_ACCESS_KEY")
    if not bucket:
        missing.append("R2_BUCKET (or R2_BUCKET_NAME)")

    if missing:
        raise RuntimeError(f"Missing R2 env vars: {', '.join(missing)}")

    return {
        "endpoint": endpoint,
        "access_key": access_key,
        "secret_key": secret_key,
        "bucket": bucket,
    }


def create_s3_client(cfg):
    return boto3.client(
        "s3",
        endpoint_url=cfg["endpoint"],
        aws_access_key_id=cfg["access_key"],
        aws_secret_access_key=cfg["secret_key"],
        region_name="auto",
    )


def verify_video_mp4(mp4_path):
    """Verify the video is 1080x1920, h264, with aac audio using ffprobe."""
    v_res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-print_format",
            "json",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height,codec_name",
            mp4_path,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    v_streams = json.loads(v_res.stdout).get("streams", [])
    if not v_streams:
        raise RuntimeError(f"No video stream found in {mp4_path}")

    v = v_streams[0]
    width = v.get("width")
    height = v.get("height")
    v_codec = (v.get("codec_name") or "").lower()

    a_res = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-print_format",
            "json",
            "-select_streams",
            "a:0",
            "-show_entries",
            "stream=codec_name",
            mp4_path,
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    a_streams = json.loads(a_res.stdout).get("streams", [])
    a_codec = (a_streams[0].get("codec_name") or "").lower() if a_streams else ""

    if width != 1080 or height != 1920:
        raise RuntimeError(f"Expected 1080x1920 video, got {width}x{height}")
    if v_codec != "h264":
        raise RuntimeError(f"Expected h264 video codec, got {v_codec}")
    if a_codec != "aac":
        raise RuntimeError(f"Expected aac audio stream, got '{a_codec or 'none'}'")

    return {
        "resolution": f"{width}x{height}",
        "video_codec": v_codec,
        "audio_codec": a_codec,
        "has_audio": True,
    }


def cleanup_old_dryruns(s3, bucket, days=7):
    """Delete R2 keys containing 'dryrun' older than `days` days."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    print(f"Checking R2 bucket '{bucket}' for 'dryrun' keys older than {days} days...")

    paginator = s3.get_paginator("list_objects_v2")
    deleted = 0
    checked = 0

    for page in paginator.paginate(Bucket=bucket):
        for obj in page.get("Contents", []):
            key = obj["Key"]
            if "dryrun" not in key.lower():
                continue
            checked += 1
            last_mod = obj["LastModified"]
            if last_mod.tzinfo is None:
                last_mod = last_mod.replace(tzinfo=timezone.utc)
            if last_mod < cutoff:
                print(f"  Deleting expired dryrun key: {key} (LastModified={last_mod.isoformat()})")
                s3.delete_object(Bucket=bucket, Key=key)
                deleted += 1

    print(f"Dryrun cleanup complete: checked={checked}, deleted={deleted}")


def main():
    parser = argparse.ArgumentParser(description="Upload video + manifest to Cloudflare R2")
    parser.add_argument("--channel", required=True, choices=["natkhat-toons", "clipnest"])
    parser.add_argument("--mp4", help="Local path to rendered MP4")
    parser.add_argument("--manifest", help="Local path to manifest JSON")
    parser.add_argument("--video-key", help="Target R2 key for MP4")
    parser.add_argument("--manifest-key", help="Target R2 key for manifest JSON")
    parser.add_argument("--cleanup-old-dryruns", action="store_true", help="Delete dryrun keys older than 7 days")
    parser.add_argument("--cleanup-only", action="store_true", help="Only run dryrun cleanup without uploading")
    args = parser.parse_args()

    cfg = get_r2_config()
    s3 = create_s3_client(cfg)
    bucket = cfg["bucket"]

    if not args.cleanup_only:
        if not all([args.mp4, args.manifest, args.video_key, args.manifest_key]):
            print("ERROR: --mp4, --manifest, --video-key, and --manifest-key are required unless --cleanup-only is set")
            sys.exit(1)

        if not os.path.isfile(args.mp4):
            print(f"ERROR: MP4 not found: {args.mp4}")
            sys.exit(1)
        if not os.path.isfile(args.manifest):
            print(f"ERROR: Manifest not found: {args.manifest}")
            sys.exit(1)

        info = verify_video_mp4(args.mp4)
        print(
            f"ffprobe OK: {info['resolution']}, video={info['video_codec']}, audio={info['audio_codec']}"
        )

        print(f"Uploading MP4 -> s3://{bucket}/{args.video_key}")
        s3.upload_file(
            args.mp4,
            bucket,
            args.video_key,
            ExtraArgs={"ContentType": "video/mp4"},
        )

        print(f"Uploading manifest -> s3://{bucket}/{args.manifest_key}")
        s3.upload_file(
            args.manifest,
            bucket,
            args.manifest_key,
            ExtraArgs={"ContentType": "application/json"},
        )
        print("R2 upload complete.")

    if args.cleanup_old_dryruns or args.cleanup_only:
        cleanup_old_dryruns(s3, bucket, days=7)


if __name__ == "__main__":
    main()
