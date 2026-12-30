"""NatkhatToons locked style, vertical: flat vector Ramu/Sita village world."""
import math, os, random
from PIL import Image, ImageDraw
from engine import W,H,font,pop,ease,text_c
SKY=(168,216,240); HILL=(126,190,120); GROUND=(232,201,150); INK=(40,32,28)
SKIN=(198,138,96); BLUE=(52,120,198); GREEN=(46,160,90); MAROON=(150,40,60)
ORANGE=(240,130,40); WOOD=(140,95,55); CREAM=(255,244,214)
FB=os.environ.get("SHORTS_V2_FONT_BOLD","/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
FH=os.environ.get("SHORTS_V2_FONT_DEVANAGARI","/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf")

def face(d,x,y,r,expr,t,moustache=False,female=False):
    d.ellipse([x-r,y-r,x+r,y+r],fill=SKIN,outline=INK,width=5)
    if female:
        d.pieslice([x-r*1.05,y-r*1.15,x+r*1.05,y+r*0.55],180,360,fill=(35,25,22))
        d.ellipse([x+r*0.72,y-r*0.55,x+r*1.12,y-r*0.15],fill=(35,25,22))  # bun
        d.ellipse([x-9,y-r*0.62,x+9,y-r*0.62+18],fill=RED if False else (200,40,50))
    blink=(t%2.9)>2.75
    for sgn in (-1,1):
        ex,ey=x+sgn*r*0.36,y-r*0.08
        if blink or expr=='closed':
            d.arc([ex-16,ey-9,ex+16,ey+12],15,165,fill=INK,width=5)
        else:
            er=r*(0.20 if expr=='wow' else 0.15)
            d.ellipse([ex-er,ey-er*1.25,ex+er,ey+er*1.25],fill=(255,255,255),outline=INK,width=4)
            d.ellipse([ex-er*0.4,ey-er*0.4,ex+er*0.4,ey+er*0.4],fill=INK)
        d.arc([ex-20,ey-r*0.42,ex+20,ey-r*0.05],200,340,fill=INK,width=5)
    if moustache:
        d.pieslice([x-r*0.55,y+r*0.18,x+r*0.55,y+r*0.72],15,165,fill=(35,25,22))
    my=y+r*0.52; flap=abs(math.sin(t*11))*10 if expr=='talk' else 0
    if expr=='wow': d.ellipse([x-16,my-14,x+16,my+20],fill=(120,40,40),outline=INK,width=4)
    elif expr=='sad': d.arc([x-26,my+4,x+26,my+40],200,340,fill=INK,width=6)
    elif expr=='talk': d.ellipse([x-20,my-6,x+20,my+10+flap],fill=(120,40,40),outline=INK,width=4)
    else: d.arc([x-30,my-18,x+30,my+26],15,165,fill=INK,width=6)

def person(d,x,gy,s,kind,expr,t,pose='stand'):
    bob=math.sin(t*2.4+x)*4
    if kind=='wife':
        d.polygon([(x-95*s,gy),(x+95*s,gy),(x+55*s,gy-330*s+bob),(x-55*s,gy-330*s+bob)],fill=MAROON,outline=INK,width=5)
        d.polygon([(x-55*s,gy-330*s+bob),(x+55*s,gy-330*s+bob),(x+95*s,gy),(x+30*s,gy)],fill=(190,70,90))
        face(d,x,gy-410*s+bob,72*s,expr,t,female=True)
        if pose=='tiffin':
            d.line([(x+40*s,gy-300*s),(x+150*s,gy-230*s)],fill=SKIN,width=int(20*s))
            d.rounded_rectangle([x+120*s,gy-285*s,x+215*s,gy-195*s],radius=14,fill=(210,215,220),outline=INK,width=5)
            d.line([(x+120*s,gy-240*s),(x+215*s,gy-240*s)],fill=INK,width=4)
        elif pose=='fold':
            d.line([(x-45*s,gy-300*s),(x+10*s,gy-215*s)],fill=SKIN,width=int(20*s))
            d.line([(x+45*s,gy-300*s),(x-10*s,gy-215*s)],fill=SKIN,width=int(20*s))
        else:
            d.line([(x-45*s,gy-300*s),(x-120*s,gy-180*s)],fill=SKIN,width=int(20*s))
            d.line([(x+45*s,gy-300*s),(x+120*s,gy-180*s+math.sin(t*4)*10)],fill=SKIN,width=int(20*s))
        return
    col=BLUE if kind=='ramu' else ORANGE
    d.rounded_rectangle([x-78*s,gy-345*s+bob,x+78*s,gy-120*s],radius=int(30*s),fill=col,outline=INK,width=5)
    d.rectangle([x-70*s,gy-125*s,x-8*s,gy],fill=CREAM,outline=INK,width=4)
    d.rectangle([x+8*s,gy-125*s,x+70*s,gy],fill=CREAM,outline=INK,width=4)
    face(d,x,gy-425*s+bob,74*s,expr,t,moustache=True)
    if kind=='ramu':  # green pagdi
        d.pieslice([x-82*s,gy-530*s+bob,x+82*s,gy-400*s+bob],180,360,fill=GREEN,outline=INK,width=5)
        d.ellipse([x+55*s,gy-520*s+bob,x+105*s,gy-460*s+bob],fill=GREEN,outline=INK,width=4)
    if pose=='serve':
        d.line([(x+60*s,gy-300*s),(x+185*s,gy-235*s)],fill=SKIN,width=int(22*s))
        d.ellipse([x+150*s,gy-275*s,x+275*s,gy-225*s],fill=(240,240,240),outline=INK,width=5)
        for i in range(3): d.ellipse([x+(175+i*32)*s,gy-262*s,x+(205+i*32)*s,gy-238*s],fill=(245,180,70),outline=INK,width=3)
        d.line([(x-60*s,gy-300*s),(x-130*s,gy-190*s)],fill=SKIN,width=int(22*s))
    elif pose=='fold':
        d.line([(x-55*s,gy-300*s),(x+15*s,gy-210*s)],fill=SKIN,width=int(22*s))
        d.line([(x+55*s,gy-300*s),(x-15*s,gy-210*s)],fill=SKIN,width=int(22*s))
    elif pose=='thumb':
        d.line([(x+60*s,gy-300*s),(x+150*s,gy-390*s+math.sin(t*5)*8)],fill=SKIN,width=int(22*s))
        d.ellipse([x+132*s,gy-445*s,x+178*s,gy-385*s],fill=SKIN,outline=INK,width=4)
        d.line([(x-60*s,gy-300*s),(x-130*s,gy-190*s)],fill=SKIN,width=int(22*s))
    else:
        d.line([(x-60*s,gy-300*s),(x-135*s,gy-185*s+math.sin(t*4)*9)],fill=SKIN,width=int(22*s))
        d.line([(x+60*s,gy-300*s),(x+135*s,gy-185*s-math.sin(t*4)*9)],fill=SKIN,width=int(22*s))

def bg(d,t,warm=False):
    for y in range(0,1250,8):
        f=y/1250
        c=tuple(int(a+(b-a)*f) for a,b in zip((150,205,238) if not warm else (250,205,150),SKY if not warm else (255,235,200)))
        d.rectangle([0,y,W,y+8],fill=c)
    d.ellipse([760,180,940,360],fill=(255,224,120),outline=(240,190,60),width=6)
    d.polygon([(0,980),(320,760),(640,980)],fill=HILL)
    d.polygon([(420,980),(780,720),(1080,980)],fill=(105,175,105))
    d.rectangle([0,980,W,H],fill=GROUND)
    # houses
    for x,y,w,h,wall in [(60,760,240,220,(250,230,200)),(790,790,230,190,(245,220,205))]:
        d.rectangle([x,y,x+w,y+h],fill=wall,outline=INK,width=4)
        d.polygon([(x-25,y),(x+w/2,y-110),(x+w+25,y)],fill=(185,80,55),outline=INK,width=4)
        d.rectangle([x+w/2-38,y+80,x+w/2+38,y+h],fill=WOOD,outline=INK,width=4)
    # tree with sway
    sway=math.sin(t*1.4)*8
    d.rectangle([880,900,925,1180],fill=WOOD)
    for dx,dy,r in [(0,-90,130),(-100,-20,95),(100,-20,95)]:
        d.ellipse([900+dx-r+sway,900+dy-r,900+dx+r+sway,900+dy+r],fill=(70,160,80),outline=INK,width=4)

def cart(d,t):
    x,y=250,1180
    d.rectangle([x,y,x+560,y+42],fill=WOOD,outline=INK,width=5)
    d.rectangle([x+20,y+42,x+540,y+210],fill=(250,240,215),outline=INK,width=5)
    d.rounded_rectangle([x+90,y+85,x+470,y+175],radius=18,fill=(200,50,55),outline=INK,width=4)
    text_c(d,x+280,y+130,'रामू का ठेला',font(FH,52),(255,255,255))
    for wx in (x+110,x+450):
        d.ellipse([wx-78,y+190,wx+78,y+346],outline=INK,width=10)
        for a in range(6):
            ang=a*math.pi/3+t*0.0
            d.line([(wx,y+268),(wx+72*math.cos(ang),y+268+72*math.sin(ang))],fill=INK,width=6)
    # tawa + food + steam
    d.ellipse([x+120,y-58,x+440,y+8],fill=(45,45,50),outline=INK,width=5)
    for i in range(4):
        fx=x+165+i*72
        d.ellipse([fx,y-52,fx+58,y-16],fill=(245,180,70),outline=INK,width=4)
    for i in range(12):
        ph=(t*0.55+i/12)%1
        sx=x+190+(i%4)*62+math.sin(t*3+i)*14; sy=y-70-ph*190
        r=13+ph*26
        d.ellipse([sx-r,sy-r*0.7,sx+r,sy+r*0.7],fill=(255,255,255))
    # chulha flame under cart side
    for i in range(5):
        fx=x+470+i*18; fh=38+18*math.sin(t*13+i*2)
        d.polygon([(fx,y+205),(fx+14,y+205),(fx+7,y+205-fh)],fill=(245,140,40) if i%2 else (250,190,60))

def sparkles(d,t,cx,cy):
    for i in range(10):
        a=i/10*2*math.pi+t*0.7; r=150+40*math.sin(t*3+i)
        x,y=cx+r*math.cos(a),cy+r*0.72*math.sin(a); s=12+8*math.sin(t*6+i)
        d.line([(x-s,y),(x+s,y)],fill=(255,200,40),width=6)
        d.line([(x,y-s),(x,y+s)],fill=(255,200,40),width=6)

def draw(beat,bi,tb,prog,t):
    img=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(img)
    v=beat.get('visual','cart')
    bg(d,t,warm=v in ('crowd','cta'))
    # header ribbon
    d.rounded_rectangle([56,150,760,246],radius=20,fill=(150,40,60))
    text_c(d,408,198,beat.get('header','रामू की कहानी'),font(FH,46),(255,255,255))
    if v=='cart':
        person(d,300,1240,1.32,'ramu','sad',t)
        cart(d,t)
    elif v=='hungry':
        person(d,290,1240,1.32,'ramu','talk',t)
        cart(d,t)
        person(d,820,1500,1.18,'customer','sad',t,pose='fold')
    elif v=='serve':
        person(d,300,1240,1.32,'ramu','talk',t,pose='serve')
        cart(d,t)
        person(d,800,1500,1.18,'customer','wow',t)
        sparkles(d,t,650,1010)
    elif v=='wife':
        person(d,300,1240,1.32,'ramu','happy',t,pose='fold')
        cart(d,t)
        wx=560+min(1,tb/1.2)*180
        person(d,wx,1500,1.22,'wife','talk',t,pose='tiffin')
    elif v=='crowd':
        person(d,300,1240,1.32,'ramu','happy',t,pose='serve')
        cart(d,t)
        person(d,720,1500,1.15,'customer','happy',t,pose='thumb')
        person(d,180,1520,1.05,'wife','happy',t,pose='fold')
        sparkles(d,t,530,900)
    else:  # cta
        person(d,330,1300,1.38,'ramu','happy',t,pose='thumb')
        person(d,700,1300,1.3,'wife','happy',t,pose='fold')
        cart(d,t)
        s=pop(0.25,tb)
        if s>0:
            d.rounded_rectangle([460-320*s,560,460+320*s,700],radius=30,fill=(200,50,55),outline=INK,width=5)
            text_c(d,460,630,'पूरी कहानी देखें',font(FH,int(62*min(s,1))),(255,255,255))
        sparkles(d,t,460,820)
    return img
