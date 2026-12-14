# Draws the SkiHero icons (ice-blue circle, mountains, sun, ski tracks) and the
# white notification badge. Run: python3 scripts/make-icons.py public/icons
import sys
from PIL import Image, ImageDraw
S=4; N=512*S
TOP=(58,169,216); BOT=(10,102,136)
def grad(size):
    g=Image.new('RGBA',(size,size))
    d=ImageDraw.Draw(g)
    for y in range(size):
        t=y/(size-1); d.line([(0,y),(size,y)],fill=tuple(round(TOP[i]+(BOT[i]-TOP[i])*t) for i in range(3))+(255,))
    return g
def scene(scale, mono=False):
    """Mountains, snow and a sun in 512 units, scaled about the centre."""
    L=Image.new('RGBA',(N,N),(0,0,0,0)); d=ImageDraw.Draw(L)
    def P(pts): return [((256+(x-256)*scale)*S,(256+(y-256)*scale)*S) for x,y in pts]
    W=(255,255,255,255)
    c=lambda col: W if mono else col
    if not mono:
        r=36; cx,cy=372,142
        d.ellipse(P([(cx-r,cy-r),(cx+r,cy+r)]),fill=(255,214,107,255))
    # back peak
    d.polygon(P([(190,360),(318,178),(452,360)]),fill=c((140,201,230,255)))
    if not mono: d.polygon(P([(318,178),(281,231),(298,248),(318,228),(338,250),(355,231)]),fill=W)
    # front peak
    d.polygon(P([(60,392),(212,162),(372,392)]),fill=c((214,236,247,255)))
    if not mono: d.polygon(P([(212,162),(164,235),(186,256),(212,230),(238,258),(262,237)]),fill=W)
    # snowy ground with a ski track
    d.ellipse(P([(-300,350),(812,900)]),fill=W)
    if not mono:
        def bez(p0,p1,p2,n=40):
            return [((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0],(1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1]) for t in (i/n for i in range(n+1))]
        for off in (0,18):
            d.line(P(bez((120+off,500),(170+off,410),(330+off,392))),fill=(10,102,136,255),width=round(8*scale*S),joint='curve')
    return L
def any_icon():
    bg=grad(N); mask=Image.new('L',(N,N),0); ImageDraw.Draw(mask).ellipse([0,0,N-1,N-1],fill=255)
    out=Image.new('RGBA',(N,N),(0,0,0,0)); out.paste(bg,(0,0),mask)
    sc=scene(1.0); sc.putalpha(Image.composite(sc.getchannel('A'),Image.new('L',(N,N),0),mask))
    out.alpha_composite(sc); return out
def maskable():
    out=grad(N); out.alpha_composite(scene(0.78)); return out
def badge():
    L=Image.new('RGBA',(N,N),(0,0,0,0)); d=ImageDraw.Draw(L); W=(255,255,255,255)
    d.polygon([(x*S,y*S) for x,y in [(24,430),(200,150),(290,290),(340,210),(488,430)]],fill=W)
    return L
dst=sys.argv[1]
a=any_icon()
a.resize((512,512),Image.LANCZOS).save(f'{dst}/icon-512.png',optimize=True)
a.resize((192,192),Image.LANCZOS).save(f'{dst}/icon-192.png',optimize=True)
maskable().resize((512,512),Image.LANCZOS).save(f'{dst}/icon-maskable-512.png',optimize=True)
badge().resize((96,96),Image.LANCZOS).save(f'{dst}/badge-96.png',optimize=True)
