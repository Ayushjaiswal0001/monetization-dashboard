#!/usr/bin/env python3
"""Voxi Hindi synth speed benchmark for CI runners.

Synthesizes the fixed 6-line proof set (same lines/voices as the Natkhat
proof Short) and reports realtime factor (synth seconds per audio second).

Thresholds vs free-tier Actions minutes (2,000 Linux min/month private):
- WARN  RTF > 2: a 15-min episode needs >30 min synth; Shorts still fine.
- FAIL  RTF > 8: a 15-min episode needs >120 min synth (>6% of the whole
  monthly free allowance for one episode) — Hindi long-form in CI is not
  viable at that speed; keep Hindi rendering local until faster.
A 30s Short at RTF 8 is ~4 min synth, so Shorts pass even when episodes warn.
Exit 0 = pass/warn, 1 = fail. Prints one JSON line prefixed VOXI_BENCH.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import voxi_backend

LINES = [
    ("ramu", "उस दिन रामू के ठेले पर एक भी ग्राहक नहीं आया था।", {}),
    ("customer", "भाई साहब, जेब खाली है। क्या एक रोटी उधार मिलेगी?", {}),
    ("ramu", "उधार नहीं, भाई। यह प्लेट मेरी तरफ से। भूखा कोई नहीं जाएगा。",
     {"emotion": "happy-soft"}),
    ("wife", "रामू, घर में भी बस दो ही रोटियाँ बची हैं।", {"emotion": "sad-soft"}),
    ("ramu", "अगली सुबह वही ग्राहक दस दोस्तों को लेकर लौटा।",
     {"emotion": "happy-soft"}),
    ("wife", "सीख यही है, दया कभी घाटा नहीं होती। पूरी कहानी चैनल पर देखें।",
     {"emotion": "happy-soft"}),
]
WARN_RTF, FAIL_RTF = 2.0, 8.0


def main():
    voice_cfg = {"casting": dict(voxi_backend.DEFAULT_CASTING)}
    for speaker, line, beat in LINES:
        voxi_backend.synth_line(line, speaker, beat, voice_cfg,
                                HERE / "models" / "voxi-lite")
    s = voxi_backend.stats_summary()
    rtf = s["rtf_synth_per_audio"]
    verdict = "FAIL" if rtf > FAIL_RTF else ("WARN" if rtf > WARN_RTF else "PASS")
    s.update({"verdict": verdict, "warn_rtf": WARN_RTF, "fail_rtf": FAIL_RTF,
              "projected_episode15_synth_min": round(15 * rtf, 1),
              "projected_short30_synth_min": round(0.5 * rtf, 2)})
    print("VOXI_BENCH " + json.dumps(s, ensure_ascii=False))
    if verdict == "WARN":
        print(f"::warning::Voxi RTF {rtf} > {WARN_RTF}: Hindi episodes will "
              f"take ~{15 * rtf:.0f} min synth each in CI")
    if verdict == "FAIL":
        print(f"::error::Voxi RTF {rtf} > {FAIL_RTF}: Hindi long-form in CI "
              "not viable on free tier; keep Hindi rendering local")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
