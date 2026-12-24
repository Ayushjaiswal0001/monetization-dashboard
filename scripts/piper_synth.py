import sys, subprocess, os, re
from pathlib import Path

txt_file, out_wav = sys.argv[1], sys.argv[2]
model = os.environ.get("PIPER_MODEL", r"D:\monetization-dashboard\tmp\piper\hi_IN-pratham-medium.onnx")
cfg = model + ".json"

raw_bytes = Path(txt_file).read_bytes()
text = raw_bytes.decode("utf-8", errors="ignore")
# Remove any surrogate code points (U+D800..U+DFFF) and non-printable control chars
text = re.sub(r"[\ud800-\udfff\x00-\x08\x0b\x0c\x0e-\x1f]", "", text).strip()

cmd = ["piper", "--model", model, "--output_file", out_wav]
if os.path.exists(cfg):
    cmd.extend(["--config", cfg])

subprocess.run(cmd, input=text.encode("utf-8"), check=True)