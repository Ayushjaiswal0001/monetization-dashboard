#!/usr/bin/env python3
"""Upload momo-sneeze-kite-final.mp4 to Cloudflare R2 and print its public URL.

Loads R2 credentials from the repo .env (never prints them).
Usage: python scripts/upload_momo_r2.py [--dry-run]
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import boto3

ROOT = Path(__file__).resolve().parent.parent
VIDEO = ROOT / "queue" / "natkhat-toons" / "momo-sneeze-kite" / "momo-sneeze-kite-final.mp4"
KEY = "natkhat-toons/momo-sneeze-kite/momo-sneeze-kite-final.mp4"


def load_env(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8-sig", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        name = name.strip()
        value = value.strip().strip('"').strip("'")
        if name and value and name not in os.environ:
            os.environ[name] = value


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    load_env(ROOT / ".env")
    account = os.environ.get("R2_ACCOUNT_ID", "").strip()
    access = os.environ.get("R2_ACCESS_KEY_ID", "").strip()
    secret = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip()
    bucket = os.environ.get("R2_BUCKET_NAME", "").strip()
    public_base = os.environ.get("R2_PUBLIC_BASE_URL", "").strip().rstrip("/")
    missing = [n for n, v in (("R2_ACCOUNT_ID", account), ("R2_ACCESS_KEY_ID", access), ("R2_SECRET_ACCESS_KEY", secret), ("R2_BUCKET_NAME", bucket)) if not v]
    if missing:
        print("Missing env vars: " + ", ".join(missing))
        return 1
    if not VIDEO.exists():
        print(f"Missing video: {VIDEO}")
        return 1

    url = f"{public_base}/{KEY}" if public_base else ""
    print(f"bucket={bucket} key={KEY} size_mb={VIDEO.stat().st_size / 1048576:.1f}")
    print(f"public_url={url}")
    if args.dry_run:
        return 0

    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=access,
        aws_secret_access_key=secret,
        region_name="auto",
    )
    s3.upload_file(
        str(VIDEO),
        bucket,
        KEY,
        ExtraArgs={"ContentType": "video/mp4", "CacheControl": "public, max-age=86400"},
    )
    head = s3.head_object(Bucket=bucket, Key=KEY)
    print(f"uploaded=true bytes={head['ContentLength']} content_type={head.get('ContentType')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
