import json
import os
import boto3

required = ["R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]
missing = [k for k in required if not os.environ.get(k)]
if missing:
    raise RuntimeError(f"Missing R2 env vars: {', '.join(missing)}")

s3 = boto3.client(
    "s3",
    endpoint_url=os.environ["R2_ENDPOINT"],
    aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
    aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
    region_name="auto",
)

bucket = os.environ["R2_BUCKET"]
mp4_path = r"D:\monetization-dashboard\queue\natkhat-toons\dryrun-natkhat-1080x1920.mp4"
json_path = r"D:\monetization-dashboard\queue\manifests\natkhat-toons-dryrun.json"

s3.upload_file(
    mp4_path,
    bucket,
    "natkhat-toons/dryrun-natkhat-1080x1920.mp4",
    ExtraArgs={"ContentType": "video/mp4"},
)
s3.upload_file(
    json_path,
    bucket,
    "natkhat-toons/natkhat-toons-dryrun.json",
    ExtraArgs={"ContentType": "application/json"},
)

print("Dry-run uploaded to", bucket)
