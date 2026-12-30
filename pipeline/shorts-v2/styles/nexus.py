"""Nexus locked style, vertical: stock-photo documentary, muted grade, scrim, one amber accent."""
import math, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
from engine import W,H,font,pop,ease,text_c
ASSETS=Path(os.environ.get("NEXUS_ASSETS_DIR", Path(__file__).parent.parent/"assets"/"nexus"))
OFF=(242,239,233); GREY=(205,205,200); ACC=(201,162,39); NAVY=(10,15,26)
SANS=os.environ.get("SHORTS_V2_FONT_SANS","/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf")
SANSB=os.environ.get("SHORTS_V2_FONT_SANS_BOLD","/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf")
SERIFB=os.environ.get("SHORTS_V2_FONT_SERIF_BOLD","/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf")
_cache={}
def base(name,sat=0.45,bright=0.72):
    if name in _cache: return _cache[name]
    p=ASSETS/name
    if not p.exists(): raise RuntimeError(f'Nexus asset missing: {p} (set NEXUS_ASSETS_DIR; licence log must travel with photos, see assets/nexus/README.md)')
    im=Image.open(p).convert('RGB')
    BW,BH=1240,2204
    s=max(BW/im.width,BH/im.height)
    im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
    x=(im.width-BW)//2; y=(im.height-BH)//2
    im=im.crop((x,y,x+BW,y+BH))
    im=ImageEnhance.Color(im).enhance(sat); im=ImageEnhance.Brightness(im).enhance(bright)
    im=ImageEnhance.Contrast(im).enhance(1.06)
    a=np.asarray(im).astype(np.float32); a[...,0]*=0.94; a[...,2]*=1.08
    im=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    _cache[name]=im; return im
PHOTOS={'city':'1719229.jpg','server':'17323801.jpg','rack':'17489157.jpg','mumbai':'18048286.jpg'}

_scrim=None
def frame(photo,prog):
    global _scrim
    im=base(PHOTOS[photo])
    # slow push-in via moving crop window (no per-frame resize)
    mx,my=im.width-W,im.height-H
    x=int(mx/2*(0.7+0.6*prog)); y=int(my*(0.25+0.5*prog))
    img=im.crop((x,y,x+W,y+H)).convert('RGBA')
    if _scrim is None:
        yy=np.arange(H,dtype=np.float32)
        a=np.maximum(np.clip(1-yy/520,0,1)*150,np.clip((yy-1150)/770,0,1)*190).astype(np.uint8)
        ov=np.zeros((H,W,4),dtype=np.uint8); ov[...,0],ov[...,1],ov[...,2]=NAVY; ov[...,3]=a[:,None]
        _scrim=Image.fromarray(ov,'RGBA')
    img.alpha_composite(_scrim); return img

def panel(img,box,alpha=205):
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    d.rounded_rectangle(box,radius=18,fill=(8,12,20,alpha),outline=(255,255,255,50),width=2)
    img.alpha_composite(ov)

def tracked(d,cx,y,s,f,fill,spacing=6):
    w=sum(d.textlength(c,font=f)+spacing for c in s)-spacing; x=cx-w/2
    for c in s:
        d.text((x,y),c,font=f,fill=fill); x+=d.textlength(c,font=f)+spacing

def draw(beat,bi,tb,prog,t):
    v=beat.get('visual','city')
    photo={'city':'city','agents':'server','protocol':'rack','approve':'server','cta':'mumbai'}.get(v,'city')
    img=frame(photo,prog); d=ImageDraw.Draw(img,'RGBA')
    # top label (locked lower-third grammar, moved to top safe zone for Shorts)
    a=ease(min(1,tb/0.5))
    # documentary kicker: thin rule + small tracked caps, left-aligned grid
    d.rectangle([90,286,90+64*a,290],fill=ACC+(255,))
    kx=90
    for c in beat.get('header','THE SECOND LAYER'):
        d.text((kx,312),c,font=font(SANSB,30),fill=OFF+(int(235*a),))
        kx+=d.textlength(c,font=font(SANSB,30))+7
    if v=='city':
        # rising signal dots over skyline
        for i in range(16):
            x=140+(i*53)%760; y=1250-((t*90+i*137)%620)
            r=5+3*math.sin(t*3+i)
            d.ellipse([x-r,y-r,x+r,y+r],fill=ACC+(220,))
            d.line([(x,y),(x,y+70)],fill=ACC+(90,),width=3)
        d=ImageDraw.Draw(img,'RGBA')
        d.text((90,880),'Software is',font=font(SERIFB,76),fill=OFF)
        d.text((90,972),'hiring software.',font=font(SERIFB,76),fill=OFF)
        d.rectangle([90,1090,154,1094],fill=ACC+(255,))
    elif v=='agents':
        d=ImageDraw.Draw(img,'RGBA')
        nodes=[(460,800),(250,1010),(670,1010),(460,1150)]
        labels=['YOU','AGENT','AGENT','TOOLS']
        for i in range(1,4):
            p=ease(min(1,max(0,(tb-0.2*i)/0.5)))
            if p>0:
                x=nodes[0][0]+(nodes[i][0]-nodes[0][0])*p; y=nodes[0][1]+(nodes[i][1]-nodes[0][1])*p
                d.line([nodes[0],(x,y)],fill=ACC,width=5)
        for (x,y),lb in zip(nodes,labels):
            s=pop(0.15,tb); r=74*s
            d.ellipse([x-r,y-r,x+r,y+r],fill=(16,24,40),outline=ACC,width=4)
            text_c(d,x,y,lb,font(SANSB,34),OFF)
    elif v=='protocol':
        d=ImageDraw.Draw(img,'RGBA')
        # message packets travelling between two systems
        for row,y in enumerate((820,960,1100)):
            d.rounded_rectangle([150,y-52,330,y+52],radius=14,outline=GREY,width=3)
            d.rounded_rectangle([590,y-52,770,y+52],radius=14,outline=ACC,width=3)
            text_c(d,240,y,'APP A' if row!=1 else 'DATA',font(SANSB,34),OFF)
            text_c(d,680,y,'APP B' if row!=1 else 'AGENT',font(SANSB,34),OFF)
            ph=((t*0.45+row*0.33)%1)
            x=350+ph*220
            d.rounded_rectangle([x-34,y-24,x+34,y+24],radius=10,fill=ACC)
        d.text((90,640),'One shared language',font=font(SERIFB,54),fill=OFF)
    elif v=='approve':
        d=ImageDraw.Draw(img,'RGBA')
        s=pop(0.25,tb); cx,cy,r=460,920,120*s
        d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=ACC,width=8)
        p=ease(min(1,max(0,(tb-0.55)/0.45)))
        if p>0:
            pts=[(cx-58,cy+2),(cx-14,cy+48),(cx+66,cy-52)]
            seg=p*2
            if seg<1:
                x=pts[0][0]+(pts[1][0]-pts[0][0])*seg; y=pts[0][1]+(pts[1][1]-pts[0][1])*seg
                d.line([pts[0],(x,y)],fill=OFF,width=16)
            else:
                d.line([pts[0],pts[1]],fill=OFF,width=16)
                x=pts[1][0]+(pts[2][0]-pts[1][0])*(seg-1); y=pts[1][1]+(pts[2][1]-pts[1][1])*(seg-1)
                d.line([pts[1],(x,y)],fill=OFF,width=16)
        d.text((90,700),'The human approves.',font=font(SERIFB,60),fill=OFF)
    else:  # cta
        d=ImageDraw.Draw(img,'RGBA')
        d.text((90,880),'The full story.',font=font(SERIFB,76),fill=OFF)
        d.text((90,985),'NEXUS NODE',font=font(SANSB,40),fill=ACC)
        d.rectangle([90,1060,154,1064],fill=ACC+(255,))
        for i in range(12):
            x=160+(i*67)%640; y=1180-((t*70+i*113)%420)
            d.ellipse([x-5,y-5,x+5,y+5],fill=ACC+(210,))
    return img.convert('RGB')
