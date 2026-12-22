# Desenha o atlas de folhagem (1024x1024, 4 quadros): folhas largas, ramo de pinheiro, folha de coqueiro, capim.
import cairocffi as C, math, random, sys
import numpy as np
from PIL import Image, ImageFilter
N=1024; H=N//2; s=C.ImageSurface(C.FORMAT_ARGB32,N,N); c=C.Context(s); r=random.Random(12)
def folha(x,y,a,L,w,cor):
    c.save(); c.translate(x,y); c.rotate(a); c.move_to(0,0); c.curve_to(L*.3,-w,L*.7,-w*.8,L,0); c.curve_to(L*.7,w*.8,L*.3,w,0,0); c.set_source_rgb(*cor); c.fill_preserve(); c.set_source_rgba(0,0,0,.12); c.set_line_width(1); c.stroke()
    c.move_to(0,0); c.line_to(L*.94,0); c.set_source_rgba(1,1,.8,.22); c.set_line_width(max(1,w*.12)); c.stroke(); c.restore()
def quadro(i,j): c.reset_clip(); c.identity_matrix(); c.rectangle(i*H+2,j*H+2,H-4,H-4); c.clip(); c.translate(i*H+H/2,j*H+H/2)
# 0: tufo de folhas largas
quadro(0,0)
for k in range(330):
    t=k/330; a=r.uniform(0,6.283); d=(r.random()**.6)*200*(1-.15*t); x,y=math.cos(a)*d,math.sin(a)*d*.95
    b=.34+.50*t+r.uniform(-.07,.07)-(y/200)*.10; folha(x,y,a+r.uniform(-.9,.9),r.uniform(34,56),r.uniform(9,15),(b*r.uniform(.80,.98),b,b*r.uniform(.44,.62)))
# 1: ramo de pinheiro
quadro(1,0)
c.set_source_rgb(.30,.22,.15); c.set_line_width(9); c.move_to(-235,0); c.line_to(215,0); c.stroke()
for lado in(-1,1):
    for i in range(15):
        x=-215+i*30; L=150*(1-((i-3)/15)**2*.75); 
        c.set_source_rgb(.30,.22,.15); c.set_line_width(4); x2,y2=x+L*.62,lado*L*.80; c.move_to(x,0); c.line_to(x2,y2); c.stroke()
        for q in range(26):
            t=q/25; px,py=x+(x2-x)*t,y2*t; b=.36+.40*r.random()+.12*t
            for z in(-1,1): 
                a=math.atan2(y2,x2-x)+z*r.uniform(.5,.95); l=r.uniform(20,32)*(1-.4*t); c.set_source_rgb(b*.72,b,b*.68); c.set_line_width(2.6); c.move_to(px,py); c.line_to(px+math.cos(a)*l,py+math.sin(a)*l); c.stroke()
for q in range(120):
    t=q/119; x=-225+t*455; b=.42+.4*r.random()
    for z in(-1,1): a=z*r.uniform(.4,1.0); l=r.uniform(22,36); c.set_source_rgb(b*.72,b,b*.66); c.set_line_width(2.6); c.move_to(x,0); c.line_to(x+math.cos(a)*l,math.sin(a)*l); c.stroke()
# 2: folha de coqueiro
quadro(0,1)
for i in range(92):
    t=i/91; x=-242+t*470
    for z in(-1,1):
        L=(math.sin(math.pi*min(1,t*.86+.12))**.7)*225*(1-.25*t); a=z*(1.15-.55*t)+r.uniform(-.07,.07); b=.42+.32*r.random(); folha(x,0,a,L,5.2,(b*.80,b,b*.48))
c.set_source_rgb(.62,.66,.34); c.set_line_width(8); c.move_to(-250,0); c.line_to(225,0); c.stroke()
# 3: capim
quadro(1,1)
for k in range(210):
    t=k/210; x=r.uniform(-190,190); L=r.uniform(170,450)*(1-abs(x)/420); q=r.uniform(-90,90)+x*.35; w=r.uniform(4,8); b=.36+.45*t+r.uniform(-.06,.06)
    c.move_to(x-w,252); c.curve_to(x-w*.6,252-L*.5,x+q*.4,252-L*.8,x+q,252-L); c.curve_to(x+q*.4+w,252-L*.78,x+w*.8,252-L*.5,x+w,252); c.set_source_rgb(b*r.uniform(.82,1.05),b,b*.5); c.fill()
a=np.frombuffer(s.get_data(),np.uint8).reshape(N,N,4).copy(); al=a[...,3:4].astype(np.float32); rgb=np.where(al>0,a[...,:3]*255./np.maximum(al,1),0)[...,::-1].clip(0,255).astype(np.uint8)
# espalha a cor para fora das folhas, senão as bordas ficam escuras no mipmap
im=Image.fromarray(rgb); m=Image.fromarray((al[...,0]>200).astype(np.uint8)*255); base=im.copy()
for q in(3,7,15,31,61):
    f=ImageFilter.GaussianBlur(q); w=np.asarray(m.filter(f)).astype(np.float32)[...,None]+1e-3; b=np.asarray(Image.composite(im,Image.new('RGB',im.size),m).filter(f)).astype(np.float32)*255/w; K=np.asarray(m)[...,None]>0
    n=np.where(K,np.asarray(base),np.where(w>4,b,np.asarray(base)*0)).clip(0,255).astype(np.uint8); base=Image.fromarray(np.where((np.asarray(base).sum(-1,keepdims=True)>0)&(~K==False),np.asarray(base),n)); 
    if q==3: fim=np.asarray(base).copy()
    else: z=(fim.sum(-1,keepdims=True)==0); fim=np.where(z,np.asarray(base),fim)
out=np.dstack([fim,al[...,0].astype(np.uint8)]); Image.fromarray(out,'RGBA').save(sys.argv[1],quality=86,method=6,exact=True)
