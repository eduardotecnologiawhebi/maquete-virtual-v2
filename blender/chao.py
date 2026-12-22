# Texturas de solo que repetem sem emenda (512 px): grama de maquete, terra, brita, rocha, asfalto.
import cairocffi as C, math, random, sys, os
import numpy as np
from PIL import Image, ImageFilter
N=512; out=sys.argv[1]; os.makedirs(out,exist_ok=True)
def novo(cor):
    s=C.ImageSurface(C.FORMAT_RGB24,N,N); c=C.Context(s); c.set_source_rgb(*cor); c.paint(); return s,c
def rep(c,x,y,r,f):
    for dx in(-N,0,N):
        for dy in(-N,0,N):
            if -r<x+dx<N+r and -r<y+dy<N+r: c.save(); c.translate(x+dx,y+dy); f(); c.restore()
def ruido(sem,oct=5,base=4):
    r=np.random.RandomState(sem); a=np.zeros((N,N),np.float32); amp=1;t=0
    for o in range(oct):
        n=base*2**o; g=r.rand(n,n).astype(np.float32); g=np.tile(g,(3,3)); im=np.asarray(Image.fromarray(g).resize((3*N,3*N),Image.BICUBIC))[N:2*N,N:2*N]; a+=im*amp; t+=amp; amp*=.55
    return a/t
def fim(s,nome,mult=None,q=80,som=None):
    a=np.frombuffer(s.get_data(),np.uint8).reshape(N,N,4)[...,2::-1].astype(np.float32) if hasattr(s,'get_data') else s
    if mult is not None: a=a*mult[...,None]
    Image.fromarray(a.clip(0,255).astype(np.uint8)).save(f'{out}/{nome}.webp',quality=q,method=6)
r=random.Random(3)
s,c=novo((.27,.36,.14)); c.set_line_cap(C.LINE_CAP_ROUND)
for k in range(26000):
    t=k/26000; x,y=r.uniform(0,N),r.uniform(0,N); a=r.gauss(-1.57,.75); L=r.uniform(6,15); b=.24+.44*t+r.uniform(-.07,.07); sec=r.random()<.13; cor=(b*1.05,b*.98,b*.42) if sec else (b*r.uniform(.68,.86),b,b*r.uniform(.30,.44)); w=r.uniform(.9,1.9)
    def f(): c.move_to(0,0); c.curve_to(math.cos(a)*L*.4,math.sin(a)*L*.4,math.cos(a+.2)*L*.7,math.sin(a+.2)*L*.7,math.cos(a+.45)*L,math.sin(a+.45)*L); c.set_source_rgb(*cor); c.set_line_width(w); c.stroke()
    rep(c,x,y,16,f)
fim(s,'grama',.88+.24*ruido(2))
def pedras(c,n,r0,r1,tons,sombra=.35):
    for k in range(n):
        x,y,R=r.uniform(0,N),r.uniform(0,N),r.uniform(r0,r1); m=r.randint(5,8); a0=r.uniform(0,6.28); P=[(math.cos(a0+6.283*i/m)*R*r.uniform(.72,1.1),math.sin(a0+6.283*i/m)*R*r.uniform(.72,1.1)) for i in range(m)]; b=r.choice(tons); v=r.uniform(.82,1.14); cor=[min(1,q*v) for q in b]; h=(r.uniform(-.25,.25)*R,r.uniform(-.25,.25)*R)
        def f():
            c.move_to(P[0][0]+R*.16,P[0][1]+R*.28); [c.line_to(p[0]+R*.16,p[1]+R*.28) for p in P[1:]]; c.close_path(); c.set_source_rgba(.05,.04,.03,sombra); c.fill()
            for i in range(m):
                p,q=P[i],P[(i+1)%m]; nx,ny=(p[0]+q[0])/2,(p[1]+q[1])/2; l=.80-.30*(nx*.45+ny*.89)/max(1e-3,math.hypot(nx,ny)); c.move_to(*p); c.line_to(*q); c.line_to(h[0]+q[0]*.45,h[1]+q[1]*.45); c.line_to(h[0]+p[0]*.45,h[1]+p[1]*.45); c.close_path(); c.set_source_rgb(*[min(1,z*l) for z in cor]); c.fill_preserve(); c.set_line_width(.5); c.stroke()
            c.move_to(h[0]+P[0][0]*.46,h[1]+P[0][1]*.46); [c.line_to(h[0]+p[0]*.46,h[1]+p[1]*.46) for p in P[1:]]; c.close_path(); c.set_source_rgb(*cor); c.fill()
        rep(c,x,y,R*1.5,f)
s,c=novo((.24,.21,.18)); pedras(c,5200,5,10.5,[(.55,.52,.48),(.47,.44,.41),(.62,.58,.52),(.42,.38,.35),(.58,.50,.43),(.50,.50,.50)]); fim(s,'brita',.86+.26*ruido(5),82)
s,c=novo((.48,.36,.25)); 
for k in range(9000): x,y=r.uniform(0,N),r.uniform(0,N); q=r.uniform(.6,2.6); v=r.uniform(.6,1.35); rep(c,x,y,4,lambda:(c.arc(0,0,q,0,6.3),c.set_source_rgba(.48*v,.36*v,.25*v,.55),c.fill()))
pedras(c,260,2,6,[(.62,.52,.40),(.50,.42,.34),(.70,.60,.48)],.3)
for k in range(500): x,y,a=r.uniform(0,N),r.uniform(0,N),r.uniform(0,6.28); L=r.uniform(5,13); rep(c,x,y,14,lambda:(c.move_to(0,0),c.line_to(math.cos(a)*L,math.sin(a)*L),c.set_source_rgba(.72,.62,.36,.6),c.set_line_width(1.1),c.stroke()))
fim(s,'terra',.74+.50*ruido(9))
h=ruido(14,7,3); h2=ruido(15,6,6); h=np.abs(h-.5)*-1.6+h2*.7; gx=np.roll(h,-1,1)-np.roll(h,1,1); gy=np.roll(h,-1,0)-np.roll(h,1,0); luz=(.62+gx*7+gy*11).clip(.18,1.25); tom=ruido(16,4,3)[...,None]; fr=(ruido(18,5,10)<.36)[...,None]*.18; base=np.array([150,142,128],np.float32)*(1-tom*.35)+np.array([118,104,86],np.float32)*tom*.45; fim(base*luz[...,None]*(1-fr)*1.05,'rocha')
n=np.random.RandomState(4).rand(N,N).astype(np.float32); a=np.array([92,92,94],np.float32)*(.80+.42*n[...,None])*(.80+.40*ruido(22)[...,None]); im=a; tr=np.abs(ruido(23,4,3)-.5); im=im*np.where(tr<.0022,.6,1)[...,None]; fim(im,'asfalto')
print({f:os.path.getsize(out+'/'+f)//1024 for f in os.listdir(out)})
