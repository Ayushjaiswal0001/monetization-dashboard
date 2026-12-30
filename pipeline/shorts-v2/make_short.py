#!/usr/bin/env python3
"""One command per Short: guard -> render -> QC -> reports.
Usage: python3 make_short.py scenes/biohacker.json  (exit 0 pass, 2 guard-block, 3 QC-fail)"""
import json, sys
from pathlib import Path
HERE=Path(__file__).parent; sys.path.insert(0,str(HERE))
import guard, qc as qcmod
from engine import render, OUT
try:
    import voxi_backend
except Exception:
    voxi_backend=None
def main(scene_path):
    scene=json.loads(Path(scene_path).read_text())
    rep=guard.check(scene)
    print('GUARD',rep['verdict'],rep['issues'],rep['warnings'])
    if rep['issues']:
        print('GUARD_BLOCKED', json.dumps(rep['issues'], ensure_ascii=False))
        raise SystemExit(2)  # exit 2 = guard block, no render attempted
    scene,out,beats,total=render(scene_path)
    sheet=OUT/f"{scene['slug']}-contact.jpg"
    q=qcmod.qc(out,sheet)
    print('QC pass',q['pass'],q['duration_s'],'s LUFS',q['loudness_input_i_LUFS'],q['motion'],q['gates'])
    full={'guard':rep,'qc':q,'voxi_tts':(voxi_backend.stats_summary() if voxi_backend else None),'beats':[[round(s,2),round(e,2)] for s,e in beats],
          'upload':'NOT UPLOADED - private test upload is the next step, verify in Studio before scheduling'}
    report_path=OUT/f"{scene['slug']}-preupload-report.json"
    report_path.write_text(json.dumps(full,ensure_ascii=False,indent=1))
    print(f"MP4={out}"); print(f"REPORT_JSON={report_path}")
    md=f"""# Pre-upload report: {scene['title']}
- Channel: {scene['channel']} | Slug: {scene['slug']} | Format: {scene['title_format']}
- Guard verdict: **{rep['verdict']}** | catalogue checked: {rep['catalogue_size']} titles | issues: {rep['issues'] or 'none'} | warnings: {rep['warnings'] or 'none'}
- Metadata: AI disclosure YES | made-for-kids: {rep['metadata_checklist']['made_for_kids']} | sources required: {rep['metadata_checklist']['sources_required']}
- QC pass: **{q['pass']}** | duration {q['duration_s']}s | 1080x1920 | audio present: {q['audio_present']} | loudness {q['loudness_input_i_LUFS']} LUFS
- Motion: mean abs frame diff {q['motion']['mean_abs_diff']}, near-duplicate share {q['motion']['near_duplicate_share_pct']}% (2fps sampling)
- Gates: {q['gates']}
- Upload: NOT UPLOADED. Next: private test upload, verify channel ID + video row in Studio, then schedule.
"""
    (OUT/f"{scene['slug']}-preupload-report.md").write_text(md)
    if q['pass'] and not scene.get('rerender_of'): guard.record(scene)
    return q['pass']
if __name__=='__main__':
    ok=main(sys.argv[1]); raise SystemExit(0 if ok else 3)  # exit 3 = QC fail
