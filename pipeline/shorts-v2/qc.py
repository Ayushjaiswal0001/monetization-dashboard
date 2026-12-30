#!/usr/bin/env python3
"""QC gates in code: streams, duration, loudness, motion, contact sheet."""
import json, os, subprocess
from pathlib import Path
import numpy as np
from PIL import Image
def probe(p):
    r=subprocess.run([os.environ.get('FFPROBE_BIN','ffprobe'),'-v','error','-show_entries',
      'stream=codec_type,width,height,r_frame_rate','-show_entries','format=duration',
      '-of','json',str(p)],capture_output=True,text=True)
    return json.loads(r.stdout)
def loudness(p):
    r=subprocess.run([os.environ.get('FFMPEG_BIN','ffmpeg'),'-i',str(p),'-af','loudnorm=print_format=json','-f','null','-'],
                     capture_output=True,text=True)
    txt=r.stderr; i=txt.rfind('"input_i"')
    if i<0: return None
    seg=txt[txt.rfind('{',0,i):txt.find('}',i)+1]
    try: return json.loads(seg)
    except Exception: return None
def motion_and_sheet(p,sheet):
    work=Path(sheet).parent/'qcframes'; work.mkdir(exist_ok=True)
    for f in work.glob('*.jpg'): f.unlink()
    subprocess.run([os.environ.get('FFMPEG_BIN','ffmpeg'),'-y','-v','error','-i',str(p),'-vf','fps=2,scale=270:480',
                    str(work/'f%04d.jpg')],check=True)
    frames=sorted(work.glob('*.jpg'))
    diffs=[]; prev=None
    for f in frames:
        a=np.asarray(Image.open(f).convert('L'),dtype=np.float32)
        if prev is not None: diffs.append(float(np.mean(np.abs(a-prev))))
        prev=a
    near=sum(1 for d in diffs if d<1.5)
    # contact sheet: 12 evenly spaced frames, 4x3
    idx=[round(i*(len(frames)-1)/11) for i in range(12)] if len(frames)>=12 else list(range(len(frames)))
    tiles=[Image.open(frames[i]) for i in idx]
    sheet_im=Image.new('RGB',(270*4+30,480*3+20),(20,20,20))
    for i,im in enumerate(tiles):
        sheet_im.paste(im,(5+(i%4)*275,5+(i//4)*485))
    sheet_im.save(sheet,quality=88)
    return {'sampled_frames':len(frames),'mean_abs_diff':round(float(np.mean(diffs)),2) if diffs else 0,
            'near_duplicate_share_pct':round(100*near/max(1,len(diffs)),1)}
def qc(p,sheet):
    pr=probe(p); streams=pr.get('streams',[])
    v=[s for s in streams if s['codec_type']=='video']; a=[s for s in streams if s['codec_type']=='audio']
    dur=float(pr['format']['duration']); loud=loudness(p); mot=motion_and_sheet(p,sheet)
    gates={
      'video_1080x1920': bool(v and v[0]['width']==1080 and v[0]['height']==1920),
      'audio_stream_present': bool(a),
      'duration_25_48s': 25<=dur<=48,
      'loudness_-16_to_-12_LUFS': bool(loud and -16<=float(loud['input_i'])<=-12),
      'motion_mean_diff_gt_2': mot['mean_abs_diff']>2,
      'near_dup_share_lt_25pct': mot['near_duplicate_share_pct']<25,
    }
    return {'file':str(p),'duration_s':round(dur,2),
            'video':v[0] if v else None,'audio_present':bool(a),
            'loudness_input_i_LUFS':loud['input_i'] if loud else None,
            'motion':mot,'gates':gates,'pass':all(gates.values())}
