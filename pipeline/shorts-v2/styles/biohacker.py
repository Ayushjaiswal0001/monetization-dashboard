"""Biohacker locked style, vertical: off-white whiteboard, stickman + pink brain buddy."""
import math, os
from PIL import Image, ImageDraw
from engine import W,H,SAFE,font,pop,ease,text_c
BG=(250,250,246); INK=(25,25,30); BLUE=(59,130,246); DBLUE=(37,99,235)
PINK=(244,143,177); DPINK=(194,24,91); RED=(229,57,53); GREY=(120,125,135); GREEN=(34,160,90)
FB=os.environ.get("SHORTS_V2_FONT_BOLD","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")

def brain(d,cx,cy,r,expr,t):
    cy+=math.sin(t*2.2)*7
    pts=[(cx+r*(1+0.10*math.sin(i/90*2*math.pi*7+1.3))*math.cos(i/90*2*math.pi)*1.12,
          cy+r*(1+0.10*math.sin(i/90*2*math.pi*7+1.3))*math.sin(i/90*2*math.pi)*0.92) for i in range(90)]
    ay=cy+r*0.25; wv=math.sin(t*5)*12
    d.line([(cx-r*1.05,ay),(cx-r*1.55,ay+r*0.4)],fill=INK,width=10)
    d.line([(cx+r*1.05,ay),(cx+r*1.55,ay-r*0.6+wv)],fill=INK,width=10)
    d.polygon(pts,fill=PINK,outline=DPINK,width=6)
    d.arc([cx-r*0.16,cy-r*0.85,cx+r*0.30,cy+r*0.55],95,265,fill=DPINK,width=6)
    for dx,dy,s in [(-0.45,-0.35,0.3),(0.35,-0.45,0.26),(0.0,0.05,0.3)]:
        d.arc([cx+(dx-s)*r,cy+(dy-s*0.7)*r,cx+(dx+s)*r,cy+(dy+s*0.7)*r],200,340,fill=DPINK,width=5)
    blink=(t%3.1)>2.95
    for sgn in (-1,1):
        ex,ey=cx+sgn*r*0.34,cy+r*0.08
        if expr=='sleepy' or blink:
            d.arc([ex-r*0.16,ey-r*0.10,ex+r*0.16,ey+r*0.14],15,165,fill=INK,width=6)
        else:
            er=r*(0.21 if expr=='shocked' else 0.16)
            d.ellipse([ex-er,ey-er*1.25,ex+er,ey+er*1.25],fill=(255,255,255),outline=INK,width=5)
            pr=er*0.42; d.ellipse([ex-pr,ey-pr,ex+pr,ey+pr],fill=INK)
    my=cy+r*0.48
    if expr=='shocked': d.ellipse([cx-r*0.11,my-r*0.11,cx+r*0.11,my+r*0.13],fill=INK)
    elif expr=='sleepy': d.arc([cx-r*0.16,my-r*0.05,cx+r*0.16,my+r*0.2],20,160,fill=INK,width=6)
    else: d.arc([cx-r*0.22,my-r*0.16,cx+r*0.22,my+r*0.22],15,165,fill=INK,width=6)

def stick(d,cx,gy,s,expr,t,point=False):
    bob=math.sin(t*2.6)*5; hy=gy-430*s+bob; r=88*s
    d.ellipse([cx-r,hy-r,cx+r,hy+r],fill=(255,255,255),outline=INK,width=9)
    blink=(t%2.7)>2.55
    for sgn in (-1,1):
        ex,ey=cx+sgn*r*0.36,hy-r*0.12
        if blink or expr=='sleepy':
            d.arc([ex-22*s,ey-12*s,ex+22*s,ey+16*s],15,165,fill=INK,width=7)
        else:
            er=r*(0.24 if expr=='shocked' else 0.19)
            d.ellipse([ex-er,ey-er*1.3,ex+er,ey+er*1.3],fill=(255,255,255),outline=INK,width=5)
            pr=er*0.45; d.ellipse([ex-pr,ey-pr,ex+pr,ey+pr],fill=INK)
    my=hy+r*0.42
    if expr=='shocked': d.ellipse([cx-20*s,my-20*s,cx+20*s,my+24*s],fill=INK)
    elif expr=='sad': d.arc([cx-34*s,my+6*s,cx+34*s,my+52*s],200,340,fill=INK,width=7)
    else: d.arc([cx-38*s,my-22*s,cx+38*s,my+34*s],15,165,fill=INK,width=7)
    neck=hy+r; hip=gy-190*s
    d.line([(cx,neck),(cx,hip)],fill=INK,width=11)
    wv=math.sin(t*4.5)*14*s
    if point:
        d.line([(cx,neck+40*s),(cx+170*s,neck-30*s+wv)],fill=INK,width=11)
        d.line([(cx,neck+40*s),(cx-140*s,neck+150*s)],fill=INK,width=11)
    else:
        d.line([(cx,neck+40*s),(cx-155*s,neck+130*s+wv)],fill=INK,width=11)
        d.line([(cx,neck+40*s),(cx+155*s,neck+130*s-wv)],fill=INK,width=11)
    d.line([(cx,hip),(cx-105*s,gy)],fill=INK,width=11)
    d.line([(cx,hip),(cx+105*s,gy)],fill=INK,width=11)

def label(d,cx,cy,s,fill,scale=1.0,size=42):
    if scale<=0.02: return
    f=font(FB,max(10,int(size*scale))); b=d.textbbox((0,0),s,font=f)
    w=(b[2]-b[0])+52*scale; h=(b[3]-b[1])+34*scale
    d.rounded_rectangle([cx-w/2,cy-h/2,cx+w/2,cy+h/2],radius=int(h/2),fill=fill)
    text_c(d,cx,cy,s,f,(255,255,255))

def arrow(d,p1,p2,prog,color=RED):
    if prog<=0: return
    x=p1[0]+(p2[0]-p1[0])*prog; y=p1[1]+(p2[1]-p1[1])*prog
    d.line([p1,(x,y)],fill=color,width=12)
    if prog>0.9:
        a=math.atan2(p2[1]-p1[1],p2[0]-p1[0])
        for da in (2.6,-2.6): d.line([(x,y),(x+42*math.cos(a+da),y+42*math.sin(a+da))],fill=color,width=12)

def draw(beat,bi,tb,prog,t):
    img=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(img)
    for x in range(60,W,72):
        for y in range(60,H,72): d.ellipse([x-3,y-3,x+3,y+3],fill=(225,228,232))
    # chapter header + badge (locked)
    d.rounded_rectangle([56,150,760,246],radius=20,fill=INK)
    text_c(d,408,198,beat.get('header','LEVEL 1: THE CLEANUP'),font(FB,44),(255,255,255))
    brain(d,790,205,52,'awake',t)
    v=beat.get('visual','files')
    expr=beat.get('expr','awake')
    if v=='files':  # memory boxes piling up, one falls
        stick(d,300,1330,1.0,'shocked',t)
        for i in range(5):
            s=pop(0.15+i*0.28,tb)
            if s<=0: continue
            x=600+(i%2)*150; y=1180-(i//2)*170+math.sin(t*3+i)*6
            w,h=190*s,140*s
            d.rounded_rectangle([x-w/2,y-h/2,x+w/2,y+h/2],radius=16,fill=(255,255,255),outline=BLUE,width=7)
            d.line([(x-w/2+24,y-18*s),(x+w/2-24,y-18*s)],fill=GREY,width=7)
            d.line([(x-w/2+24,y+22*s),(x+w/2-70,y+22*s)],fill=GREY,width=7)
        brain(d,640,520,120,'shocked',t)
        label(d,460,760,'TOO MUCH!',RED,pop(0.5,tb))
    elif v=='prune':  # weak links fade, strong link glows
        brain(d,460,560,150,'awake',t)
        nodes=[(180,950),(460,1030),(740,950),(300,1220),(620,1220)]
        for i,(x,y) in enumerate(nodes):
            strong=i in (1,4)
            fade=1 if strong else max(0.12,1-prog*1.1)
            col=tuple(int(c*fade+250*(1-fade)) for c in (BLUE if strong else GREY))
            d.line([(460,700),(x,y)],fill=col,width=14 if strong else 8)
            r=(46 if strong else 38)*(0.8+0.2*math.sin(t*4+i))
            d.ellipse([x-r,y-r,x+r,y+r],fill=col,outline=INK,width=5)
        label(d,460,800,'WEAK LINKS FADE',DBLUE,pop(0.4,tb),40)
        stick(d,300,1450,0.72,'awake',t,point=True)
    elif v=='tag':  # emotional tag stamps a memory
        stick(d,300,1330,1.0,'awake',t,point=True)
        s=pop(0.2,tb); x,y=650,820
        d.rounded_rectangle([x-190*s,y-150*s,x+190*s,y+150*s],radius=24,fill=(255,255,255),outline=BLUE,width=8)
        brain(d,x,y-10,95,'awake',t)
        st=pop(1.0,tb)
        if st>0:
            d.rounded_rectangle([x-170,y+120,x+170,y+205],radius=16,outline=RED,width=9)
            text_c(d,x,y+163,'IMPORTANT',font(FB,int(52*min(st,1))),RED)
        label(d,460,520,'EMOTION = TAG',DBLUE,pop(0.3,tb))
    elif v=='sleep':  # moon, brain sleepy, broom sweep sparkles
        d.ellipse([620,360,860,600],fill=(255,224,130),outline=INK,width=7)
        d.ellipse([700,330,920,570],fill=BG)
        for i in range(14):
            x=120+(i*61)%700; y=380+(i*97)%420
            tw=0.5+0.5*math.sin(t*4+i*1.7)
            d.line([(x-14*tw,y),(x+14*tw,y)],fill=BLUE,width=5)
            d.line([(x,y-14*tw),(x,y+14*tw)],fill=BLUE,width=5)
        brain(d,430,900,150,'sleepy',t)
        stick(d,300,1450,0.72,'sleepy',t)
        label(d,460,620,'NIGHT CLEANUP',DBLUE,pop(0.3,tb))
        arrow(d,(640,760),(560,860),ease(min(1,tb/0.8)))
    elif v=='recall':  # strong path lights up fast
        brain(d,460,540,140,'awake',t)
        pts=[(170,1250),(340,1080),(520,1160),(700,940)]
        for i in range(len(pts)-1):
            p=ease(min(1,max(0,(tb-0.2-i*0.35)/0.35)))
            if p>0:
                x=pts[i][0]+(pts[i+1][0]-pts[i][0])*p; y=pts[i][1]+(pts[i+1][1]-pts[i][1])*p
                d.line([pts[i],(x,y)],fill=GREEN,width=18)
        for x,y in pts:
            r=44+6*math.sin(t*5+x)
            d.ellipse([x-r,y-r,x+r,y+r],fill=GREEN,outline=INK,width=5)
        label(d,460,780,'FAST RECALL',GREEN,pop(0.4,tb))
        stick(d,300,1500,0.66,'awake',t,point=True)
    else:  # cta
        brain(d,460,640,170,'awake',t)
        stick(d,300,1400,0.85,'awake',t,point=True)
        s=pop(0.3,tb)
        if s>0:
            d.rounded_rectangle([460-330*s,980,460+330*s,1130],radius=30,fill=RED)
            text_c(d,460,1055,'FULL EPISODE ↑',font(FB,int(58*min(s,1))),(255,255,255))
        label(d,460,430,'LEVEL UP YOUR BRAIN',DBLUE,pop(0.15,tb),40)
    return img
