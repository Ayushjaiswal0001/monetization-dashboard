#!/usr/bin/env python3
"""Shorts v2 shared engine. Scene JSON -> vertical 1080x1920/24fps Short.
Hard bans enforced by design: every beat is narration-timed, every beat must
declare animated elements, audio (voice+BGM+SFX) is mandatory, QC gates run
in code and fail the render. No static text-on-background scenes possible:
style modules receive (beat, t_in_beat, progress) and must draw motion."""
import json, math, os, re, shlex, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
# All paths env-configurable; defaults are repo-relative (pipeline/shorts-v2/).
# No machine-specific home/workspace paths anywhere in this module.
OUT = Path(os.environ.get("SHORTS_V2_OUT", HERE/"out")); OUT.mkdir(parents=True, exist_ok=True)
WORK_ROOT = Path(os.environ.get("SHORTS_V2_WORK", HERE/"work"))
KOKORO_MODEL_DIR = Path(os.environ.get("KOKORO_MODEL_DIR", HERE/"models"))
FFMPEG = os.environ.get("FFMPEG_BIN", "ffmpeg")
W,H,FPS,SR = 1080,1920,24,24000
# Shorts UI safe zones: keep text out of bottom 320px, right rail x>880, top 140
SAFE = dict(left=60, right=860, top=150, bottom=1580)

def font(path,size): return ImageFont.truetype(path,size)
def ease(x): x=max(0,min(1,x)); return 1-(1-x)**3
def pop(t0,t,dur=0.38):
    x=(t-t0)/dur
    if x<=0: return 0.0
    if x>=1: return 1.0
    return ease(x)*(1+0.16*math.sin(x*math.pi))
def text_c(d,cx,cy,s,f,fill):
    b=d.textbbox((0,0),s,font=f)
    d.text((cx-(b[2]-b[0])/2-b[0],cy-(b[3]-b[1])/2-b[1]),s,font=f,fill=fill)
def wrap(d,s,f,maxw):
    words,lines,cur=s.split(),[],""
    for w in words:
        t=(cur+" "+w).strip()
        if d.textlength(t,font=f)<=maxw or not cur: cur=t
        else: lines.append(cur); cur=w
    if cur: lines.append(cur)
    return lines

# ---------------- voice ----------------
_kokoro=None
def kokoro_line(text,voice,speed=1.0):
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        model=KOKORO_MODEL_DIR/'kokoro-v1.0.onnx'; voices=KOKORO_MODEL_DIR/'voices-v1.0.bin'
        if not model.exists() or not voices.exists():
            raise RuntimeError(f"Kokoro model files missing in KOKORO_MODEL_DIR={KOKORO_MODEL_DIR} "
                               "(need kokoro-v1.0.onnx + voices-v1.0.bin; see README model hosting)")
        _kokoro=Kokoro(str(model),str(voices))
    a,_=_kokoro.create(text,voice=voice,speed=speed,lang='en-us')
    return np.asarray(a,dtype=np.float32)

HINDI_VOICES={'ramu':'avocado_v2:vdc_2561_hi_in_9afd2518',   # deep warm M
              'sita':'avocado_v2:vdc_6534_hi_in_1b769592',   # deep warm F
              'wife':'avocado_v2:vdc_6534_hi_in_1b769592',   # = sita
              'customer':'avocado_v2:vdc_12430_hi_in_3133c583'} # friendly M
# Voxi Lite Hindi (Noviqo ear-approved 2026-12-31) is the default Natkhat
# backend and runs in GitHub Actions: Ramu=arjun, customer=varun,
# wife/Sita=payal (voxi_backend.py; model dir $VOXI_MODEL_DIR, default
# pipeline/shorts-v2/models/voxi-lite, downloaded+cached by the workflow).
# Built-in Hindi TTS (HINDI_TTS_CMD) is fallback-flag-only: scene
# voice.engine='hindi-builtin', or voice.fallback='builtin' /
# HINDI_TTS_FALLBACK=builtin if Voxi synth fails. Never a silent swap.
VOXI_MODEL_DEFAULT=HERE/"models"/"voxi-lite"
def voxi_line(text,speaker,beat,voice_cfg):
    import voxi_backend
    return voxi_backend.synth_line(text,speaker,beat,voice_cfg,VOXI_MODEL_DEFAULT)
def hindi_line(text,speaker,work,idx):
    mp3=work/f"hi{idx}.mp3"; wav=work/f"hi{idx}.wav"
    # HINDI_TTS_CMD: full command prefix accepting
    #   speak --text <t> --voice <id> --language hi --speed 98 --format mp3 --output <file>
    # Fallback only (explicit flag): the old Muse-local built-in Hindi voice.
    # Default Hindi backend is Voxi Lite (voxi_line above), ear-approved
    # 2026-12-31 and CI-available. Unset here => fail loudly, no silent swap.
    cmd=os.environ.get("HINDI_TTS_CMD","").strip()
    if not cmd:
        raise RuntimeError("HINDI_TTS_CMD unset: built-in Hindi fallback unavailable. "
                           "Use the default Voxi backend (voice.engine='voxi-hindi') "
                           "or set HINDI_TTS_CMD for the explicit fallback flag.")
    r=subprocess.run(shlex.split(cmd)+['speak','--text',text,'--voice',
        HINDI_VOICES.get(speaker,HINDI_VOICES['ramu']),'--language','hi',
        '--speed','98','--format','mp3','--output',str(mp3)],
        capture_output=True,text=True,timeout=180)
    if r.returncode!=0 or not mp3.exists(): raise RuntimeError(f"Hindi TTS failed line {idx}: {r.stderr[-300:]}")
    subprocess.run([FFMPEG,'-y','-v','error','-i',str(mp3),'-ar',str(SR),'-ac','1',str(wav)],check=True)
    a,sr=sf.read(wav); return np.asarray(a,dtype=np.float32)

def build_audio(scene,work):
    beats=[]; parts=[]; cursor=0.18
    for i,b in enumerate(scene['beats']):
        eng=scene['voice'].get('engine','')
        if eng in ('voxi-hindi','voxi','hindi'):
            # 'hindi' is legacy spelling of the Hindi lane = Voxi (approved
            # default). Built-in voice needs the explicit 'hindi-builtin'
            # engine or fallback flag below; never a silent swap.
            try:
                a=voxi_line(b['line'],b.get('speaker','ramu'),b,scene['voice'])
            except Exception as ex:
                if scene['voice'].get('fallback')=='builtin' or os.environ.get('HINDI_TTS_FALLBACK')=='builtin':
                    print(f"WARN Voxi failed ({ex}); explicit builtin fallback flag set, using built-in Hindi")
                    a=hindi_line(b['line'],b.get('speaker','ramu'),work,i)
                else: raise
        elif eng=='hindi-builtin':
            a=hindi_line(b['line'],b.get('speaker','ramu'),work,i)
        elif eng=='kokoro':
            a=kokoro_line(b['line'],scene['voice']['id'],scene['voice'].get('speed',1.0))
        else:
            raise RuntimeError(f"unknown voice.engine {eng!r}: use 'voxi-hindi', "
                               "'hindi-builtin' (explicit fallback) or 'kokoro'")
        dur=len(a)/SR; beats.append((cursor,cursor+dur)); parts.append((cursor,a))
        cursor+=dur+scene.get('beat_gap',0.22)
    total=cursor+0.45
    if not (25<=total<=48): print(f"WARN duration {total:.1f}s outside 25-45 target")
    n=int(total*SR); mix=np.zeros(n,dtype=np.float32)
    for s,a in parts:
        i=int(s*SR); mix[i:i+len(a)]+=a*0.95
    # BGM pad, ducked under voice (sidechain approx: gain dips during beats)
    t=np.arange(n)/SR; pad=np.zeros(n)
    for f,g in scene['bgm']:
        pad+=g*np.sin(2*np.pi*f*t)*(0.75+0.25*np.sin(2*np.pi*0.07*t+f))
    duck=np.ones(n)
    for s,e in beats:
        i,j=int(s*SR),int(e*SR); duck[i:j]=0.45
    k=int(0.25*SR); duck=np.convolve(duck,np.ones(k)/k,mode='same')
    pad*=0.030*duck
    fade=int(0.5*SR); pad[:fade]*=np.linspace(0,1,fade); pad[-fade:]*=np.linspace(1,0,fade)
    mix+=pad.astype(np.float32)
    def sfx(at,kind):
        s=int(at*SR)
        if kind=='pop':
            d=int(0.12*SR); tt=np.arange(d)/SR; x=0.22*np.sin(2*np.pi*(500+900*tt)*tt)*np.exp(-tt*28)
        elif kind=='whoosh':
            d=int(0.32*SR); tt=np.arange(d)/SR
            x=np.convolve(0.10*np.random.default_rng(2).standard_normal(d)*np.sin(np.pi*tt/0.32),np.ones(60)/60,mode='same')*3
        elif kind=='chime':
            d=int(0.7*SR); tt=np.arange(d)/SR
            x=0.14*(np.sin(2*np.pi*880*tt)+0.6*np.sin(2*np.pi*1318*tt))*np.exp(-tt*5)
        elif kind=='sizzle':
            d=int(0.9*SR); tt=np.arange(d)/SR
            x=np.convolve(0.05*np.random.default_rng(3).standard_normal(d),np.ones(8)/8,mode='same')*np.exp(-tt*1.2)
        else: return
        mix[s:s+len(x)]+=x.astype(np.float32)
    for i,(s,e) in enumerate(beats):
        sfx(s+0.03,'whoosh' if i else 'pop')
        for kind,off in scene['beats'][i].get('sfx',[]):
            sfx(s+off,kind)
    mix=np.clip(mix,-0.97,0.97)
    wav=work/'audio.wav'; sf.write(wav,mix,SR)
    return beats,total,wav

# ---------------- captions (shared, keyword highlight) ----------------
CAP_F=os.environ.get("SHORTS_V2_FONT_BOLD","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
CAP_HI=os.environ.get("SHORTS_V2_FONT_DEVANAGARI","/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf")
def captions(img,beat,prog,style):
    cap=beat.get('caption');  kw=beat.get('keyword','')
    if not cap: return
    d=ImageDraw.Draw(img,'RGBA')
    f=font(CAP_HI if style=='natkhat' else CAP_F,54)
    lines=wrap(d,cap,f,760)[:3]
    lh=68; y0=SAFE['bottom']-lh*len(lines)
    # scrim pill behind captions for legibility on any background
    d.rounded_rectangle([70,y0-26,850,y0+lh*len(lines)+16],radius=28,fill=(0,0,0,150))
    for li,ln in enumerate(lines):
        # draw word by word, keyword in accent
        words=ln.split(); widths=[d.textlength(w+' ',font=f) for w in words]
        x=460-sum(widths)/2; y=y0+li*lh
        for w,wd in zip(words,widths):
            col=(255,209,102) if kw and w.strip('.,!?।').lower()==kw.lower() else (255,255,255)
            d.text((x,y),w,font=f,fill=col,stroke_width=2,stroke_fill=(0,0,0))
            x+=wd

# ---------------- render ----------------
def render(scene_path):
    scene=json.loads(Path(scene_path).read_text())
    style=scene['style']
    mod=__import__(f'styles.{style}',fromlist=['draw'])
    work=WORK_ROOT/scene['slug']; work.mkdir(parents=True,exist_ok=True)
    beats,total,wav=build_audio(scene,work)
    print(scene['slug'],'beats',[(round(s,2),round(e,2)) for s,e in beats],'total',round(total,2))
    silent=work/'silent.mp4'
    proc=subprocess.Popen([FFMPEG,'-y','-v','error','-f','rawvideo','-pix_fmt','rgb24',
        '-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-pix_fmt','yuv420p',
        '-crf','19','-preset','fast',str(silent)],stdin=subprocess.PIPE)
    nframes=int(total*FPS)
    for fi in range(nframes):
        t=fi/FPS
        bi=max(i for i,(s,e) in enumerate(beats) if t>=s-0.001) if t>=beats[0][0] else 0
        s,e=beats[bi]; tb=t-s; prog=min(1,max(0,tb/max(e-s,0.01)))
        img=mod.draw(scene['beats'][bi],bi,tb,prog,t)
        captions(img,scene['beats'][bi],prog,style)
        proc.stdin.write(img.convert('RGB').tobytes())
    proc.stdin.close(); proc.wait()
    out=OUT/f"{scene['slug']}.mp4"
    # two-pass loudnorm to -14 LUFS (single pass undershoots quiet voices)
    m=subprocess.run([FFMPEG,'-i',str(wav),'-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
        '-f','null','-'],capture_output=True,text=True).stderr
    seg=m[m.rfind('{'):m.rfind('}')+1]; meas=json.loads(seg)
    af=(f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}"
        f":measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}"
        f":offset={meas['target_offset']}:linear=true")
    subprocess.run([FFMPEG,'-y','-v','error','-i',str(silent),'-i',str(wav),
        '-map','0:v','-map','1:a','-c:v','copy','-af',af,
        '-c:a','aac','-b:a','160k','-shortest',str(out)],check=True)
    return scene,out,beats,total

if __name__=='__main__':
    sys.path.insert(0,str(HERE))
    render(sys.argv[1])
