# Locomotivas e vagões da V2, com proporções tiradas das fotos dos produtos da loja.
from kit import *
ACO=0xa7a9ab; PRETO=0x1a1b1e; FERRO=0x34343a; GRAXA=0x26262a; FERRUGEM=0x6b4a38
def recorta(pol,x0,x1,z0,z1):
    def corte(P,dentro,inter):
        o=[]
        for i in range(len(P)):
            a,b=P[i-1],P[i]
            if dentro(b):
                if not dentro(a): o.append(inter(a,b))
                o.append(b)
            elif dentro(a): o.append(inter(a,b))
        return o
    def ix(v): return lambda a,b:(v,a[1]+(b[1]-a[1])*(v-a[0])/(b[0]-a[0]))
    def iz(v): return lambda a,b:(a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]),v)
    for d,i in ((lambda p:p[0]>=x0,ix(x0)),(lambda p:p[0]<=x1,ix(x1)),(lambda p:p[1]>=z0,iz(z0)),(lambda p:p[1]<=z1,iz(z1))):
        if len(pol)<3: return []
        pol=corte(pol,d,i)
    return pol
def faixas(k,x0,x1,z0,z1,y,passo,larg,incl,cor,m='tinta2'):
    h=z1-z0; x=x0-abs(incl)*h-passo
    while x<x1+abs(incl)*h+passo:
        p=recorta([(x,z0),(x+larg,z0),(x+larg+incl*h,z1),(x+incl*h,z1)],x0,x1,z0,z1)
        if len(p)>2: k.prisma(p,.006,'xz',y,c=cor,m=m)
        x+=passo
def rodeiro(k,x,r=.168,cor=ACO):
    k.cyl(x,0,.343,.034,.72,'y',8,c=GRAXA,m='fosco')
    for s in(-1,1):
        k.cyl(x,s*.31,.343,r,.075,'y',26,c=cor,m='metal'); k.cyl(x,s*.268,.343,r+.022,.012 if LEVE else .016,'y',26,c=0x8d8f92,m='metal')
        k.cyl(x,s*.352,.343,r*.72,.012,'y',20,c=0x4a4648,m='fosco'); k.cyl(x,s*.36,.343,.055,.03,'y',12,c=0x5a5557,m='fosco')
def truque3(k,cx,cor=FERRO,m='fosco'):
    for d in(-.47,0,.47): rodeiro(k,cx+d,.165)
    for s in(-1,1):
        y=s*.445
        k.prisma([(cx-.72,.40),(cx-.66,.50),(cx-.3,.545),(cx+.3,.545),(cx+.66,.50),(cx+.72,.40),(cx+.6,.36),(cx+.33,.44),(cx+.14,.44),(cx+.1,.40),(cx-.1,.40),(cx-.14,.44),(cx-.33,.44),(cx-.6,.36)],.07,'xz',y,.012,c=cor,m=m)
        for d in(-.47,0,.47):
            k.box(cx+d,s*.47,.345,.15,.07,.15,.014,1,c=cor,m=m); k.cyl(cx+d,s*.512,.345,.052,.03,'y',14,.006,c=cor,m=m); k.cyl(cx+d,s*.53,.345,.018,.012,'y',8,c=ACO,m='metal',det=True)
        for d in(-.235,.235):
            for e in(-.045,.045):
                for i in range(1 if LEVE else 5): k.cyl(cx+d+e,s*.462,.362 if LEVE else .31+i*.026,.034,.13 if LEVE else .013,'z',10,c=0x6d6a6a,m='metal',det=True)
            k.box(cx+d,s*.45,.285,.22,.09,.03,.008,1,c=cor,m=m)
            k.cyl(cx+d+.02,s*.475,.50,.045,.15,'x',12,.006,c=cor,m=m)   # cilindro de freio
            k.tubo([(cx+d-.05,s*.49,.50),(cx+d-.13,s*.49,.46),(cx+d-.15,s*.47,.40)],.009,5,c=GRAXA,m='fosco')
        for d in(-.6,.6): k.box(cx+d,s*.40,.30,.05,.05,.11,.008,1,c=cor,m=m); k.tubo([(cx+d,s*.36,.45),(cx+d*1.08,s*.33,.30),(cx+d*1.1,s*.31,.21)],.014,5,c=0x4f4a48,m='fosco')
    k.box(cx,0,.47,1.2,.7,.1,.02,1,c=GRAXA,m='fosco')
def truque2(k,cx,cor=0x37322f,d=.29,r=.15,m='fosco',pesado=False):
    for e in(-d,d): rodeiro(k,cx+e,r)
    for s in(-1,1):
        y=s*.43
        k.prisma([(cx-d-.1,.33),(cx-d-.08,.40),(cx-.2,.475),(cx+.2,.475),(cx+d+.08,.40),(cx+d+.1,.33),(cx+d-.05,.32),(cx+.17,.235),(cx-.17,.235),(cx-d+.05,.32)],.06,'xz',y,.012,c=cor,m=m)
        for e in(-d,d): k.box(cx+e,s*.445,.345,.13,.075,.11,.014,1,c=cor,m=m); k.cyl(cx+e,s*.487,.345,.04,.016,'y',10,c=0x57504b,m='fosco',det=True)
        for e in(-.075,0,.075):
            for i in range(1 if LEVE else 5): k.cyl(cx+e,s*.466,.329 if LEVE else .275+i*.027,.031,.13 if LEVE else .014,'z',9,c=0x77706a,m='metal',det=True)
        if pesado: k.cyl(cx,s*.47,.5,.05,.18,'x',12,.006,c=cor,m=m)
    k.box(cx,0,.43,.2,.8,.12,.02,1,c=GRAXA,m='fosco')
def engate(k,s,x=2.6,z=.47):
    k.box(s*(x+.03),0,z,.12,.22,.18,.02,1,c=PRETO,m='fosco'); k.box(s*(x+.12),0,z,.2,.07,.075,.012,1,c=0x3d3835,m='fosco')
    k.box(s*(x+.205),.02*s,z,.075,.16,.12,.02,2,c=0x4a433e,m='fosco'); k.box(s*(x+.215),-.055*s,z,.05,.035,.11,.01,1,c=0x57504b,m='metal')
def mangueiras(k,s,x):
    for y in(-.34,-.25,.25,.34): k.tubo([(s*x,y,.60),(s*(x+.05),y,.56),(s*(x+.06),y*.98,.42),(s*(x+.035),y*.94,.32)],.012,6,c=0x222222,m='fosco'); k.cyl(s*(x+.035),y*.94,.315,.018,.03,'z',8,c=0xb08a4a,m='metal',det=True)
def chassi(k,X=2.6,sill=PRETO,truq=FERRO,tm='fosco',eixos=3,tanque=True,degraus=0xf2c21c):
    for s in(-1,1): (truque3 if eixos==3 else lambda a,b,c,d:truque2(a,b,c,.42,.165,d,True))(k,s*1.57,truq,tm)
    k.box(0,0,.70,2*X-.5,1.0,.11,.012,1,c=sill,m='brilho'); k.box(0,0,.615,2*X-.6,.5,.12,.01,1,c=GRAXA,m='fosco')
    for s in(-1,1):
        k.box(0,s*.502,.70,2*X-.52,.012,.13,.004,1,c=sill,m='brilho')
        k.box(s*(X-.06),0,.60,.07,.98,.42,.02,1,c=sill,m='brilho')            # testeira
        k.box(s*(X-.24),0,.74,.36,.98,.025,c=sill,m='fosco')
        k.prisma([(s*(X-.03),.42),(s*(X+.05),.26),(s*(X+.05),.205),(s*(X-.03),.205)],.94,'xz',0,.008,c=sill,m='brilho')
        for t in(-1,1):                                                     # escadas
            for i in range(4): k.box(s*(X-.24),t*.445,.235+i*.125,.27,.12,.016,c=FERRO,m='metal',det=True); k.box(s*(X-.24),t*.503,.238+i*.125,.27,.006,.018,c=degraus,m='brilho',det=True)
            k.box(s*(X-.39),t*.44,.46,.02,.13,.5,.004,1,c=sill,m='brilho')
        engate(k,s,X); mangueiras(k,s,X)
        for y in(-.44,.44): k.tubo([(s*(X-.02),y,.60),(s*(X+.05),y,.56),(s*(X+.05),y*.4,.56)],.009,5,c=ACO,m='metal')
    if tanque:
        k.prisma([(-.42,.62),(.42,.62),(.47,.50),(.44,.27),(.34,.215),(-.34,.215),(-.44,.27),(-.47,.50)],1.42,'yz',0,.02,1,c=sill,m='brilho')
        for s in(-1,1):
            k.cyl(0,s*.36,.66,.055,1.3,'x',12,.01,c=FERRO,m='fosco')
            for x in(-.5,.5): k.box(x,s*.462,.42,.03,.012,.38,.003,1,c=FERRO,m='fosco')
            k.box(-.62,s*.475,.50,.06,.03,.05,.006,1,c=0xb8442c,m='brilho',det=True); k.cyl(.62,s*.478,.42,.022,.02,'y',10,c=0xd9d9d4,m='brilho',det=True)
def corrimao(k,cor,X=2.6,x0=-.93,x1=2.35,nose=(-2.3,-1.65),z=1.17,n=8,lado=(-1,1)):
    y=.487; b=.755
    for t in lado:
        k.tubo([(x0,t*y,z),(x1,t*y,z),(X-.12,t*y,z-.07),(X-.1,t*y,.42)],.0105,6,c=cor,m='brilho')
        for i in range(n): x=x0+(x1-x0)*i/(n-1); k.tubo([(x,t*y,b),(x,t*y,z)],.0088,5,c=cor,m='brilho')
        k.tubo([(x0,t*y,(z+b)/2),(x1,t*y,(z+b)/2)],.006,4,c=cor,m='brilho')
        if nose:
            k.tubo([(nose[1],t*y,z),(nose[0],t*y,z),(-X+.12,t*y,z-.07),(-X+.1,t*y,.42)],.0105,6,c=cor,m='brilho')
            for x in(nose[1]-.03,(nose[0]+nose[1])/2,nose[0]): k.tubo([(x,t*y,b),(x,t*y,z)],.0088,5,c=cor,m='brilho')
    for s in(-1,1):
        x=s*(X-.05)
        for t in(-1,1): k.tubo([(x,t*.45,.78),(x,t*.45,z-.02),(x,t*.13,z-.02),(x,t*.13,.78)],.0105,6,c=cor,m='brilho')
        k.tubo([(x,-.13,z-.12),(x,-.0,z-.17),(x,.13,z-.12)],.006,5,c=0x888888,m='metal')
def ventilador(k,x,y,z,r,cor=FERRO,m='fosco'):
    k.cyl(x,y,z+.025,r,.06,'z',26,.008,c=cor,m=m); k.cyl(x,y,z+.058,r*.88,.006,'z',26,c=0x0e0f11,m='fosco')
    for i in range(4): k.box(x,y,z+.066,r*1.8,.008,.006,rz=i*PI/4,c=0x6f7276,m='metal',det=True)
    for q in(() if LEVE else (.35,.62)): k.tubo([(x+r*q*math.cos(a*PI/8),y+r*q*math.sin(a*PI/8),z+.066) for a in range(17)],.0035,4,c=0x6f7276,m='metal')
    k.cyl(x,y,z+.066,r*.2,.016,'z',12,c=cor,m=m)
def grade(k,x,y,z,w,h,s,cor=0x101114,n=None,mold=None,lam=0x2a2c30,vert=False):
    k.box(x,y,z,w,.014,h,c=cor,m='fosco')
    if mold is not None:
        for q in(-1,1): k.box(x,y+s*.006,z+q*h/2,w+.024,.018,.014,c=mold[1],m=mold[0]); k.box(x+q*w/2,y+s*.006,z,.014,.018,h,c=mold[1],m=mold[0])
    n=n or int((w if vert else h)/.03)
    for i in range(n):
        u=(i+.5)/n-.5
        if vert: k.box(x+u*w,y+s*.009,z,.008,.012,h*.97,c=lam,m='metal',det=True)
        else: k.box(x,y+s*.008,z+u*h,w*.985,.016,.007,rx=s*.6,c=lam,m='metal',det=True)
def portas(k,x0,x1,z0,z1,y,s,cor,m,n,ven=()):
    w=(x1-x0)/n
    for i in range(n):
        x=x0+w*(i+.5); k.box(x,y+s*.004,(z0+z1)/2,w*.93,.012,z1-z0,.004,1,c=cor,m=m)
        for z in(z0+.07,z1-.07): k.box(x-w*.42,y+s*.012,z,.012,.01,.035,c=cor,m=m,det=True)
        k.box(x+w*.36,y+s*.014,(z0+z1)/2,.01,.012,.05,c=ACO,m='metal',det=True)
        if i in ven:
            for q in range(6): k.box(x,y+s*.013,z1-.09-q*.026,w*.7,.008,.009,rx=s*.5,c=cor,m=m,det=True)
def janela(k,x,y,z,w,h,ax,s,mold=0x111214,mm='fosco',vidro=0x20303a,mat='vidro',div=0):
    e=.02
    if ax=='y':
        k.box(x,y+s*.004,z,w+2*e,.02,h+2*e,.006,1,c=mold,m=mm); k.box(x,y+s*.0125,z,w,.008,h,c=vidro,m=mat)
        for i in range(div): k.box(x+w*((i+1)/(div+1)-.5),y+s*.018,z,.012,.008,h,c=mold,m=mm,det=True)
    else:
        k.box(x+s*.004,y,z,.02,w+2*e,h+2*e,.006,1,c=mold,m=mm); k.box(x+s*.0125,y,z,.008,w,h,c=vidro,m=mat)
        for i in range(div): k.box(x+s*.018,y+w*((i+1)/(div+1)-.5),z,.008,.012,h,c=mold,m=mm,det=True)
def farol(k,x,y,z,s=-1,r=.034,cor=PRETO):
    k.cyl(x+s*.012,y,z,r*1.35,.04,'x',16,.006,c=cor,m='fosco'); k.cyl(x+s*.034,y,z,r,.012,'x',16,c=0xfff2cf,m='luz')
def buzina(k,x,y,z,cor=0xb9a26a):
    for i,l in enumerate((.17,.13,.15)): k.cyl(x-l/2,y+(i-1)*.045,z+.03,.02,l,'x',10,c=cor,m='metal',r2=.008); 
    k.box(x+.01,y,z+.01,.03,.12,.03,c=FERRO,m='fosco')
def teto(k,x0,x1,w,z,h,cor,m,aba=.04):
    p=[(-w/2-aba,z),(-w/2-aba,z+.025),(-w*.3,z+h),(w*.3,z+h),(w/2+aba,z+.025),(w/2+aba,z)]
    k.prisma(p,x1-x0,'yz',(x0+x1)/2,.012,1,c=cor,m=m)
def limpador(k,x,y,z,s=-1): k.tubo([(x+s*.022,y,z+.12),(x+s*.024,y+.06,z-.06)],.004,4,c=0x111111,m='fosco')
def cabine(k,x0,x1,z1,cor,m,rt,num,nc,tz=.08,wside=(.2,.2),frente=True,alto=.27):
    cx=(x0+x1)/2; L=x1-x0; b=.755
    k.box(cx,0,(b+z1)/2,L,1.0,z1-b,.03,2,c=cor,m=m); teto(k,x0-.07,x1+.03,1.0,z1-.005,tz,rt[1],rt[0])
    zj=z1-.09-alto/2
    for s in(-1,1):
        for i,q in enumerate((-1,1)): janela(k,cx+q*L*.235,s*.5,zj,L*.36,alto,'y',s,div=1)
        k.box(cx,s*.545,zj-alto/2-.035,L*.86,.05,.02,.006,1,c=0x202226,m='fosco'); k.box(cx,s*.53,zj+alto/2+.045,L*.9,.09,.012,rx=-s*.3,c=rt[1],m=rt[0])
        if num: k.texto(num,cx,s*.503,b+.23,.17,c=nc,m='tinta2',lado=s)
        if frente:
            janela(k,x0,s*.34,zj+.01,.2,alto,'x',-1); limpador(k,x0,s*.32,zj)
            k.box(x1+.002,s*.4,zj,.016,.13,alto,c=0x20303a,m='vidro')
        k.tubo([(x0-.012,s*.47,.85),(x0-.03,s*.47,.87),(x0-.03,s*.47,1.3),(x0-.012,s*.47,1.32)],.007,5,c=0xd9d2b0,m='brilho')
    return zj
def nariz(k,x0,x1,z1,w,cor,m):
    k.box((x0+x1)/2,0,(.755+z1)/2,x1-x0,w,z1-.755,.05,3,c=cor,m=m)
    k.box(x0+.1,-.12,z1+.004,.1,.16,.012,.004,1,c=cor,m=m)
    k.box(x0-.004,.16,.97,.012,.18,.34,.008,1,c=cor,m=m); k.box(x0-.013,.09,.97,.012,.012,.05,c=ACO,m='metal',det=True)

def sd40():
    k=Kit('sd40'); A=0x1f5fae; V=0xe5402a; BR=0xf2f2ee
    chassi(k); corrimao(k,BR)
    k.box(.68,0,1.145,3.2,.62,.78,.035,2,c=A,m='tinta1')
    for s in(-1,1):
        portas(k,-.5,1.12,.80,1.36,s*.31,s,A,'tinta1',9); grade(k,1.68,s*.313,1.345,.98,.25,s,mold=('tinta1',A)); portas(k,1.16,2.22,.80,1.17,s*.31,s,A,'tinta1',5)
        grade(k,-.72,s*.325,1.32,.34,.32,s,mold=('tinta1',A),vert=True); k.box(-.72,s*.32,.95,.36,.02,.3,.006,1,c=A,m='tinta1')
        k.box(.31,s*.352,1.545,.8,.016,.1,c=0x101114,m='fosco')
        for x in[-.3+i*.35 for i in range(8)]: k.box(x,s*.27,1.55,.05,.02,.02,c=0x9aa0a6,m='metal',det=True)
        for i in range(24): k.box(-2.2+i*.19,s*.51,.7,.05,.004,.022,c=0xf5d23a if i%2 else BR,m='brilho',det=True)
    k.box(.31,0,1.56,.92,.7,.13,.03,2,c=A,m='tinta1')
    for x in(.1,.52): ventilador(k,x,0,1.625,.19,0x1c5597,'brilho')
    for x in(1.33,1.68,2.03): ventilador(k,x,0,1.535,.165,0x1c5597,'brilho')
    k.box(.93,0,1.575,.2,.24,.09,.02,1,c=0x2a2a2c,m='fosco'); k.box(.93,0,1.622,.15,.17,.01,c=0x0a0a0a,m='fosco')
    k.box(-.72,0,1.55,.4,.5,.07,.02,1,c=A,m='tinta1')
    zj=cabine(k,-1.62,-.93,1.60,V,'tinta2',('tinta2',V),'',BR); 
    for s in(-1,1): k.texto('5933',-1.27,s*.503,.99,.17,c=BR,m='brilho',lado=s)
    k.box(-1.63,0,1.585,.06,.98,.12,.01,1,c=V,m='tinta2')
    for y in(-.04,.04): farol(k,-1.655,y,1.6)
    for s in(-1,1): k.box(-1.662,s*.26,1.6,.02,.25,.085,.006,1,c=0x0c0d0f,m='fosco'); k.texto('5933',-1.674,s*.26,1.6,.075,c=BR,m='luz',ax='x')
    nariz(k,-2.2,-1.6,1.22,.62,V,'tinta2')
    for y in(-.04,.04): farol(k,2.29,y,1.42,1)
    buzina(k,-1.2,-.2,1.685); k.cyl(-1.35,.3,1.69,.008,.2,'z',6,c=0x111111,m='fosco',det=True); k.cyl(-1.05,.22,1.69,.035,.03,'z',10,c=0xe8e8e8,m='brilho')
    for s in(-1,1): farol(k,-2.585,s*.36,.83,-1,.03)
    k.cyl(-.55,.0,1.6,.05,.09,'x',12,c=0xc9a94c,m='metal'); return k
def c39():
    k=Kit('c39'); P=0x1b1c20; B=0xf2f3f0; Y=0xf3c623
    chassi(k,degraus=Y); corrimao(k,0x232428,x1=2.3)
    for s in(-1,1):
        for t in(-1,1): k.tubo([(s*2.42,t*.492,1.10),(s*2.5,t*.492,1.06),(s*2.5,t*.492,.24)],.0135,6,c=Y,m='brilho'); k.tubo([(s*2.2,t*.492,.76),(s*2.2,t*.492,1.10)],.0135,6,c=Y,m='brilho')
        for i in range(17): k.box(-2.15+i*.27,s*.51,.7,.1,.004,.03,c=B,m='tinta2',det=True)
    k.box(.72,0,1.17,3.24,.62,.83,.03,2,c=P,m='tinta1')
    k.box(-.42,0,1.36,1.0,.76,.66,.03,2,c=P,m='tinta1')
    for s in(-1,1):
        grade(k,-.17,s*.383,1.50,.44,.28,s,mold=('tinta1',P),lam=0x4b4e53); k.box(-.66,s*.385,1.5,.36,.014,.24,.004,1,c=P,m='tinta1')
        portas(k,-.86,.06,1.06,1.30,s*.38,s,P,'tinta1',4); portas(k,-.86,1.45,.80,1.02,s*.31,s,P,'tinta1',9); portas(k,.12,1.45,1.06,1.50,s*.31,s,P,'tinta1',6,(1,3,5))
        portas(k,1.52,2.3,.80,1.05,s*.31,s,P,'tinta1',4); grade(k,1.91,s*.313,1.24,.76,.3,s,mold=('tinta1',P),lam=0x3a3d42)
        k.texto('8209',-1.27,s*.503,.99,.18,c=B,m='tinta2',lado=s)
    k.prisma([(-.31,1.40),(-.5,1.56),(-.5,1.66),(-.42,1.70),(.42,1.70),(.5,1.66),(.5,1.56),(.31,1.40)],.9,'yz',1.91,.012,1,c=P,m='tinta1')
    k.box(1.91,0,1.706,.76,.7,.012,c=0x0c0d0f,m='fosco')
    for i in range(12): k.box(1.56+i*.064,0,1.714,.008,.7,.01,c=0x55585c,m='metal',det=True)
    k.box(.72,0,1.61,.3,.22,.08,.015,1,c=0x2a2b2e,m='fosco'); k.box(.72,0,1.652,.24,.15,.008,c=0x050505,m='fosco'); k.box(1.18,0,1.6,.4,.4,.05,.012,1,c=P,m='tinta1')
    cabine(k,-1.62,-.93,1.63,P,'tinta1',('tinta1',P),'',B)
    k.box(-1.63,0,1.61,.08,.8,.15,.015,1,c=P,m='tinta1')
    for y in(-.04,.04): farol(k,-1.68,y,1.625)
    for s in(-1,1): k.box(-1.674,s*.25,1.625,.02,.24,.085,.006,1,c=0xe9e9e2,m='luz'); k.texto('8209',-1.687,s*.25,1.625,.075,c=0x111111,m='fosco',ax='x')
    nariz(k,-2.18,-1.6,1.24,.66,P,'tinta1')
    for i in range(6): k.box(-2.186,0,.84+i*.062,.012,.6,.026,c=B,m='tinta2')
    buzina(k,.35,-.2,1.6); farol(k,2.34,0,1.36,1,.045)
    k.tubo([(-1.62,.5,.8),(-1.62,.5,1.15)],.01,5,c=Y,m='brilho')
    for s in(-1,1): farol(k,-2.585,s*.36,.83,-1,.03); k.box(-1.3,s*.2,1.72,.12,.14,.05,.01,1,c=0xd8d8d6,m='brilho')
    return k
def curva(p0,p1,p2,p3,n=14):
    return [tuple((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d for a,b,c,d in zip(p0,p1,p2,p3)) for t in[i/n for i in range(n+1)]]
def u28():
    k=Kit('u28'); R=0xc3222b; S=0xc9ccce; Y=0xf4c325
    chassi(k,sill=0xb4b8bb,truq=0xaeb2b5,tm='fosco',degraus=Y); corrimao(k,Y,x1=2.3)
    k.box(.70,0,1.16,3.24,.66,.81,.075,3,c=S,m='tinta2'); k.box(-.66,0,1.17,.5,.672,.81,.078,3,c=R,m='tinta1')
    for s in(-1,1):
        y=s*.3325
        k.box(.70,y,.865,3.1,.006,.2,c=R,m='tinta1')
        c=curva((-.42,1.50),(-.30,1.18),(.1,.975),(.75,.965)); k.prisma([(-.9,.77),(-.9,1.50)]+c+[(.75,.77)],.007,'xz',y,c=R,m='tinta1')
        f=[(a,b) for a,b in c]; g=curva((-.36,1.50),(-.24,1.21),(.13,1.005),(.75,.995)); k.prisma(f+g[::-1],.009,'xz',y,c=Y,m='brilho'); k.box(1.5,y,.98,1.5,.009,.03,c=Y,m='brilho')
        g2=curva((-.335,1.50),(-.215,1.225),(.145,1.018),(.75,1.008)); k.prisma(g+g2[::-1],.010,'xz',y,c=0x151515,m='brilho'); k.box(1.5,y,1.0015,1.5,.010,.013,c=0x151515,m='brilho')
        portas(k,.15,1.35,1.06,1.42,y,s,S,'tinta2',6); grade(k,1.88,y,1.36,.7,.24,s,mold=('tinta2',S),lam=0x55585c); portas(k,1.42,2.26,1.06,1.21,y,s,S,'tinta2',3)
        portas(k,-.35,2.26,.79,.955,y,s,R,'tinta1',11); grade(k,-.72,y,1.36,.26,.22,s,mold=('tinta1',R))
        for i in range(12): k.cyl(-.75+i*.26,s*.27,1.553,.012,.02,'z',6,c=ACO,m='metal',det=True)
        k.texto('351',-1.25,s*.503,.99,.19,c=Y,m='brilho',lado=s)
    for x in(1.7,2.06): ventilador(k,x,0,1.56,.16,0x9a9da0,'metal')
    k.box(.55,0,1.585,.22,.2,.07,.015,1,c=0x3a3a3c,m='fosco'); k.box(.55,0,1.623,.17,.14,.008,c=0x050505,m='fosco'); k.box(1.05,0,1.58,.5,.36,.05,.015,1,c=S,m='tinta2'); k.box(-.3,0,1.58,.5,.4,.05,.015,1,c=S,m='tinta2')
    cabine(k,-1.6,-.9,1.58,R,'tinta1',('tinta1',R),'',Y,tz=.09)
    k.box(-1.61,0,1.565,.08,.7,.13,.02,2,c=R,m='tinta1')
    for y in(-.04,.04): farol(k,-1.655,y,1.575)
    for s in(-1,1): k.box(-1.652,s*.22,1.575,.02,.2,.08,.006,1,c=0x0c0d0f,m='fosco'); k.texto('351',-1.665,s*.22,1.575,.075,c=0xffffff,m='luz',ax='x')
    nariz(k,-2.2,-1.58,1.22,.66,R,'tinta1')
    k.box(-2.206,0,1.02,.012,.6,.07,c=Y,m='brilho'); 
    for s in(-1,1): k.box(-1.9,s*.334,1.02,.6,.008,.07,c=Y,m='brilho'); k.box(-1.25,s*.504,.80,.68,.008,.05,c=Y,m='brilho')
    for i in range(2):
        for y in(-.04,.04): farol(k,2.33,y,1.44,1,.03)
    buzina(k,-1.1,.2,1.67); k.cyl(-1.35,-.3,1.7,.045,.05,'z',12,.006,c=0xf08a24,m='luz'); 
    for s in(-1,1): farol(k,-2.585,s*.36,.83,-1,.028)
    return k
# ---- FT (carenada)
def ft(nose=True):
    k=Kit('ft' if nose else 'ftb'); k.solda=True; P=0x1c1c1f; Y=0xf0bb2e; XR=2.5; XN=-1.72
    for s in(-1,1): truque2(k,s*1.57,0x2c2c30,.42,.165,'fosco',True)
    # contorno por altura: meia largura e avanço do nariz
    zs=[.40,.47,.56,.64,.70,.745,.76,.80,.815,.855,.87,.91,.93,1.06,1.075,1.115,1.13,1.19,1.27,1.335,1.36,1.42,1.49,1.545,1.585,1.62,1.645,1.655]
    def W(z): return .505 if z<1.36 else .505*math.sqrt(max(0,1-((z-1.36)/.31)**2.3))*1.0+ (0 if z<1.36 else 0)
    def F(z):
        if z<.56: return -2.60+.05*(.56-z)
        if z<.95: return -2.62
        if z<1.31: t=(z-.95)/.36; return -2.62+.50*t**2.3
        t=(z-1.31)/.30; return -2.12+.40*min(1,t)**.9 if z<1.61 else XN
    faixa={6:1,8:1,10:1,13:0}
    def cor(i,j):
        return Y if i in(5,7,9,11,14) else P
    NS=30; g=[]
    for iz,z in enumerate(zs):
        w=W(z); row=[]
        xs=[XR,1.4,.3,-.7]
        for x in xs: row.append((x,-w,z))
        f=F(z) if nose else XR*-1+.0
        n=2.45 if z<1.3 else 3.2
        for a in range(NS+1):
            t=-PI/2+PI*a/NS; ct,st=math.cos(t),math.sin(t); 
            if nose: px=XN+(f-XN)*abs(ct)**(2/n); py=w*math.copysign(abs(st)**(2/n),st)
            else: px=-2.5+ (0 if abs(st)>.999 else 0); py=w*st
            pz=z-(.20*(abs(ct)**1.5) if nose and .7<z<1.14 else 0)*max(0,min(1,(z-.70)/.08))*max(0,min(1,(1.15-z)/.05+.55)) if nose else z
            row.append((px,py,pz))
        for x in xs[::-1]: row.append((x,w,z))
        g.append(row)
    for i in range(len(g)-1): k.malha(g[i:i+2],False,c=cor(i,0),m='tinta2' if cor(i,0)==Y else 'tinta1')
    # faixas amarelas viram tinta2
    # tampa do teto e traseira
    k.box(.39 if nose else 0,0,1.652,4.2 if nose else 4.96,.22,.02,.006,1,c=P,m='tinta1')
    pr=[(-W(z),z) for z in zs]+[(W(z),z) for z in zs[::-1]]
    k.prisma(pr,.02,'yz',XR,c=P,m='tinta1')
    if not nose: k.prisma(pr,.02,'yz',-2.5,c=P,m='tinta1')
    for x in ([2.51] if nose else [2.51,-2.51]):
        s=1 if x>0 else -1; k.box(x,0,1.02,.03,.34,.9,.01,1,c=0x141416,m='fosco')
        for q in range(5): k.box(x+s*.018+.012*s*(q%2),0,1.02,.012,.5-.02*(q%2),.98,.01,1,c=0x1b1b1d,m='fosco')
    for s in(-1,1):
        y=s*.507
        for i,x in enumerate((-.62,-.05,.55,1.25) if nose else (-1.4,-.5,.5,1.4)):        # vigias redondas
            k.cyl(x,y,1.30,.082,.018,'y',22,.004,c=0xb8babc,m='metal'); k.cyl(x,y+s*.008,1.30,.064,.01,'y',22,c=0x22323c,m='janela')
        for i in range(9): k.box(-.4+i*.33,y,1.47,.26,.02,.045,.004,1,c=0x2b2c30,m='metal')
        for i in range(24): k.box(-.62+i*.13 if nose else -2.2+i*.19,y,1.15,.09,.006,.008,c=0x3a3b40,m='brilho',det=True)
        k.box(.4,s*.47,.44,1.5,.08,.24,.02,1,c=0x202024,m='fosco'); k.cyl(.4,s*.40,.32,.05,1.3,'x',12,.01,c=0x2a2a2e,m='fosco')
        if nose:
            k.box(-1.17,y,1.12,.27,.014,.72,.006,1,c=P,m='tinta1'); janela(k,-1.17,y+s*.004,1.36,.17,.17,'y',s); janela(k,-1.50,y,1.36,.22,.18,'y',s)
            k.tubo([(-1.33,s*.525,.8),(-1.33,s*.535,1.3)],.008,5,c=ACO,m='metal'); k.tubo([(-1.01,s*.525,.8),(-1.01,s*.535,1.3)],.008,5,c=ACO,m='metal')
            for i in range(3): k.box(-1.17,s*.5,.30+i*.12,.24,.07,.015,c=0x3a3a3e,m='metal',det=True)
            k.texto('546',.92,s*.5075,.985,.15,c=Y,m='tinta2',lado=s)
        else: k.texto('546B',0,s*.5075,.985,.15,c=Y,m='tinta2',lado=s)
    for i in range(4 if nose else 5): ventilador(k,-.35+i*.42 if nose else -1.2+i*.6,0,1.655,.15,0x232327,'fosco')
    k.box(1.75 if nose else 1.9,0,1.68,.5,.3,.06,.015,1,c=0x232327,m='fosco'); 
    for x in(1.45,2.05) if nose else (2.2,): k.cyl(x,0,1.70,.045,.07,'z',12,c=0x111111,m='fosco')
    if nose:
        def P3(z,a):
            f=F(z);w=W(z);n=3.2;t=a; ct,st=math.cos(t),math.sin(t); return Vector((XN+(f-XN)*abs(ct)**(2/n),w*math.copysign(abs(st)**(2/n),st),z))
        for s in(-1,1):          # para-brisa
            G=[[P3(1.355+.0195*i,s*(.10+.105*j))+Vector((-.014,0,.008)) for j in range(9)] for i in range(10)]
            k.malha(G,c=0x22323c,m='vidro',inv=s>0)
            bd=[G[0][j] for j in range(9)]+[G[i][8] for i in range(10)]+[G[9][j] for j in range(8,-1,-1)]+[G[i][0] for i in range(9,-1,-1)]
            k.tubo(bd,.010,5,c=0xb8babc,m='metal'); 
            k.tubo([G[0][3]+Vector((-.012,0,0)),G[7][4]+Vector((-.012,0,0))],.005,4,c=0x111111,m='fosco')
        k.cyl(-2.585,0,1.02,.095,.10,'x',22,.012,c=0xb8babc,m='metal'); k.cyl(-2.642,0,1.02,.075,.012,'x',22,c=0xfff2cf,m='luz')
        for s in(-1,1): k.box(-2.40,s*.34,1.12,.09,.17,.08,.02,2,c=0x0f1012,m='fosco',rz=-s*.72); k.texto('546',-2.452,s*.366,1.12,.07,c=0xffffff,m='luz',ax='x')
        k.box(-2.60,0,.34,.05,.80,.2,.02,2,c=P,m='tinta1',ry=-.1); engate(k,-1,2.56); 
        k.tubo([(-2.30,.30,1.255),(-2.38,.22,1.24),(-2.42,0,1.235),(-2.38,-.22,1.24),(-2.30,-.30,1.255)],.007,5,c=ACO,m='metal')
        buzina(k,-1.4,.22,1.62); buzina(k,-1.4,-.22,1.62)
    else: engate(k,-1,2.52)
    engate(k,1,2.52); k.box(0,0,.50,3.9,.62,.18,.02,1,c=0x1d1d20,m='fosco')
    return k
def sw12():
    k=Kit('sw12'); G=0x12924e; Y=0xf6c51f; P=0x1b1b1d
    chassi(k,2.5,eixos=2,degraus=Y); 
    for t in(-1,1):
        k.tubo([(-2.05,t*.487,1.13),(.95,t*.487,1.13)],.01,6,c=P,m='brilho')
        for i in range(9): x=-2.05+i*.375; k.tubo([(x,t*.487,.755),(x,t*.487,1.13)],.0088,5,c=P,m='brilho')
        for s in(-1,1): k.tubo([(s*2.45,t*.45,.76),(s*2.45,t*.45,1.17),(s*2.45,t*.13,1.17),(s*2.45,t*.13,.76)],.0105,6,c=P,m='brilho'); k.tubo([(s*2.40,t*.49,.28),(s*2.40,t*.49,1.10),(s*2.12,t*.49,1.13)],.0115,6,c=Y,m='brilho')
    k.box(-.56,0,1.09,3.3,.62,.68,.05,3,c=G,m='tinta1')
    k.box(-2.225,0,1.08,.03,.52,.54,.01,1,c=G,m='tinta1')
    for i in range(14): k.box(-2.245,0,.86+i*.032,.02,.46,.012,ry=.5,c=0x0e6a3a,m='tinta1',det=True)
    for s in(-1,1):
        y=s*.31
        portas(k,-1.45,1.0,.80,1.24,y,s,G,'tinta1',9,(0,1,2,6,7,8)); faixas(k,-2.19,-1.62,.80,1.36,y,.22,.11,s*0-.55,Y); k.box(-.2,s*.315,1.32,2.4,.01,.02,c=G,m='tinta1')
        k.box(.62,s*.40,.86,.7,.16,.2,.012,1,c=P,m='brilho')
        for i in range(6): k.box(-1.9+i*.55,s*.2,1.435,.03,.03,.02,c=ACO,m='metal',det=True)
        k.texto('3',1.53,s*.507,1.12,.2,c=G,m='tinta1',lado=s)
    for x in(-1.05,.15): k.cyl(x,0,1.50,.075,.16,'z',18,.006,c=0xb9bcbe,m='metal',r2=.06); k.box(x,0,1.60,.2,.15,.06,.012,1,c=0xb9bcbe,m='metal'); k.box(x,0,1.633,.15,.1,.006,c=0x050505,m='fosco')
    k.box(-.45,0,1.445,.5,.3,.04,.012,1,c=G,m='tinta1'); ventilador(k,-1.85,0,1.425,.2,0x0f7a41,'brilho')
    k.box(-2.12,0,1.47,.14,.26,.13,.02,1,c=Y,m='tinta2')
    for y in(-.05,.05): farol(k,-2.195,y,1.47,-1,.036)
    k.cyl(-1.35,.18,1.50,.045,.07,'z',12,c=0xc9a94c,m='metal',r2=.02); k.tubo([(-1.35,.18,1.42),(-1.35,.18,1.56)],.008,5,c=P,m='fosco')
    # cabine com teto em arco
    cx,L=1.53,.96
    k.box(cx,0,1.13,L,1.0,.75,.02,1,c=Y,m='tinta2')
    arc=[(.56*math.cos(PI*i/16)*-1,1.49+.21*math.sin(PI*i/16)) for i in range(17)]
    k.prisma([(-.56,1.465)]+arc+[(.56,1.465)],L+.12,'yz',cx,.008,1,c=Y,m='tinta2',liso=True)
    for s in(-1,1):
        faixas(k,cx-L/2+.01,cx+L/2-.01,.77,1.10,s*.501,.24,.12,-.9 if s>0 else -.9,G,'tinta1')
        for q in(-.24,.24): janela(k,cx+q,s*.5,1.345,.32,.22,'y',s,div=1,mold=0xd9d9d4,mm='metal')
        k.box(cx,s*.545,1.21,.8,.05,.02,.006,1,c=P,m='fosco'); k.box(cx,s*.535,1.49,.85,.1,.012,rx=-s*.3,c=Y,m='tinta2')
        for q,x in((-1,cx-L/2),(1,cx+L/2)): janela(k,x,s*.35,1.36,.2,.24,'x',q,mold=0xd9d9d4,mm='metal'); janela(k,x,s*.12,1.40,.16,.16,'x',q,mold=0xd9d9d4,mm='metal')
    for y in(-.05,.05): farol(k,cx+L/2+.05,y,1.60,1,.03)
    k.box(cx+L/2+.02,0,1.60,.06,.2,.1,.01,1,c=Y,m='tinta2'); buzina(k,1.3,0,1.71); k.box(1.6,.16,1.70,.1,.16,.07,.01,1,c=0x9a9da0,m='metal')
    k.cyl(1.85,-.2,1.72,.035,.05,'z',10,.005,c=0xf08a24,m='luz')
    return k
# ---- vagões
def base_vagao(k,cor=PRETO,X=2.45,z=.6,tx=1.57,freio=True,d=.29):
    for s in(-1,1): truque2(k,s*tx,d=d); engate(k,s,X,.47); mangueiras(k,s,X-.02)
    k.box(0,0,z-.06,2*X,.22,.13,.01,1,c=cor,m='fosco')
    if freio: k.cyl(.45,.2,z-.12,.07,.34,'x',12,.01,c=cor,m='fosco'); k.box(-.3,-.22,z-.12,.22,.12,.12,.012,1,c=cor,m='fosco'); k.tubo([(-1.1,.12,z-.13),(1.1,.12,z-.13)],.008,5,c=FERRO,m='fosco')
def escada(k,x,y,z0,z1,s,ax='y',w=.2,n=6,cor=None,m='brilho'):
    for i in range(n):
        z=z0+(z1-z0)*i/(n-1)
        if ax=='y': k.tubo([(x-w/2,y,z),(x-w/2,y+s*.03,z),(x+w/2,y+s*.03,z),(x+w/2,y,z)],.0065,4,c=cor,m=m)
        else: k.tubo([(x,y-w/2,z),(x+s*.03,y-w/2,z),(x+s*.03,y+w/2,z),(x,y+w/2,z)],.0065,4,c=cor,m=m)
def fechado():
    k=Kit('fechado'); O=0xe2511f; R=0xc4c7c8
    base_vagao(k); X=2.42
    k.box(0,0,1.13,2*X,.98,1.02,.012,1,c=O,m='tinta1'); k.box(0,0,.635,2*X+.02,1.02,.07,.008,1,c=O,m='tinta1')
    for s in(-1,1):
        for i in range(25):
            x=-X+.05+i*(2*X-.1)/24
            if abs(x)>.52: k.box(x,s*.497,1.13,.045,.024,.96,.007,1,c=O,m='tinta1')
        k.box(0,s*.505,1.12,.94,.03,.96,.006,1,c=O,m='tinta1'); 
        for i in range(4): k.box(0,s*.522,.76+i*.24,.86,.016,.18,.012,1,c=O,m='tinta1')
        k.box(0,s*.527,1.625,1.9,.03,.03,c=0x8a8d8f,m='metal'); k.box(0,s*.527,.645,1.9,.035,.03,c=0x8a8d8f,m='metal')
        for q in(-.32,.32): k.tubo([(q,s*.548,.66),(q,s*.548,1.61)],.009,5,c=ACO,m='metal'); k.box(q,s*.55,1.0,.12,.014,.024,c=ACO,m='metal',det=True)
        k.box(0,s*.512,1.655,2*X+.03,.035,.05,.008,1,c=O,m='tinta1')
        for t in(-1,1): escada(k,t*(X-.14),s*.5,.62,1.55,s,'y',.22,7,O,'tinta1'); escada(k,t*X,s*.34,.62,1.1,t,'x',.22,4,O,'tinta1'); k.tubo([(t*(X-.25),s*.5,.6),(t*(X-.25),s*.5,.42),(t*(X-.05),s*.5,.42),(t*(X-.05),s*.5,.6)],.008,5,c=O,m='tinta1')
        k.texto('CHS 398',-1.55,s*.512,.80,.11,c=0x161616,m='brilho',lado=s); k.box(1.9*s*-1,s*.512,.78,.18,.008,.12,c=0x161616,m='brilho')
    k.prisma([(-.515,1.645),(-.515,1.67),(0,1.74),(.515,1.67),(.515,1.645)],2*X+.03,'yz',0,c=R,m='tinta2')
    for i in range(17): x=-X+.06+i*(2*X-.12)/16; k.prisma([(-.515,1.672),(-.515,1.69),(0,1.76),(.515,1.69),(.515,1.672),(0,1.742)],.035,'yz',x,c=R,m='tinta2')
    for t in(-1,1):
        k.cyl(t*(X+.05),.25,1.28,.09,.015,'x',14,c=0x9a9da0,m='metal') if t>0 else None
        for i in range(5): k.box(t*(X+.004),0,.78+i*.18,.02,.9,.05,.01,1,c=O,m='tinta1')
    return k
def tanque():
    k=Kit('tanque'); B=0xd9dcdd; P=0x1b1b1d; X=2.4; R=.43; Z=1.12
    base_vagao(k,P,2.45)
    n=28; xs=[-2.22+.0,-2.2,-2.13,-2.02,-1.9]; perf=[(-2.24,0),(-2.225,.16),(-2.17,.29),(-2.08,.385),(-1.95,R),(1.95,R),(2.08,.385),(2.17,.29),(2.225,.16),(2.24,0)]
    k.malha([[(x,r*math.cos(2*PI*j/n),Z+r*math.sin(2*PI*j/n)) for j in range(n)] for x,r in perf],True,c=B,m='tinta1')
    for x in(-1.95,-.98,0,.98,1.95): k.cyl(x,0,Z,R+.008,.035,'x',n,c=B,m='tinta1')
    for x in(-1.2,1.2): k.cyl(x,0,Z,R+.012,.06,'x',n,c=P,m='brilho')
    k.cyl(0,0,Z+R+.05,.17,.2,'z',22,.015,c=B,m='tinta1'); k.cyl(0,0,Z+R+.165,.19,.03,'z',22,.008,c=B,m='tinta1'); k.cyl(0,0,Z+R+.2,.05,.05,'z',10,c=0x9a9da0,m='metal'); k.cyl(.1,.06,Z+R+.2,.025,.07,'z',8,c=0xc9a94c,m='metal')
    k.box(0,0,.62,4.8,.62,.09,.01,1,c=P,m='brilho')
    for s in(-1,1):
        k.box(0,s*.47,.66,4.7,.13,.025,.004,1,c=0x2a2b2e,m='fosco'); k.box(0,s*.40,.62,4.8,.05,.09,.008,1,c=P,m='brilho')
        k.tubo([(-2.12,s*.46,1.17),(2.12,s*.46,1.17)],.009,6,c=P,m='brilho')
        for x in[-2.1+i*.6 for i in range(8)]: k.tubo([(x,s*.40,1.17),(x,s*.46,1.17)],.007,4,c=P,m='brilho')
        for q in(-.12,.12): k.tubo([(q,s*.51,.66),(q,s*.44,1.25),(q,s*.21,1.60)],.01,5,c=P,m='brilho')
        for i in range(8): z=.74+i*.075; k.tubo([(-.12,s*(.50-.07*(z-.66)/.6),z),(.12,s*(.50-.07*(z-.66)/.6),z)],.0065,4,c=P,m='brilho')
        k.box(0,s*.32,Z+R*.8,.5,.22,.018,c=0x2a2b2e,m='fosco')
        k.texto('CHS 36',-1.55,s*.435,Z+.03,.13,c=P,m='brilho',lado=s) 
        k.box(1.55,s*.434,Z,.13,.006,.13,ry=PI/4,c=0xc8231f,m='tinta2')
        for x in(-1.55,1.55): k.prisma([(-.28,.66),(-.34,.80),(-.44,.93),(-.46,.66),],.22,'yz',x,c=P,m='brilho') if s>0 else k.prisma([(.28,.66),(.34,.80),(.44,.93),(.46,.66)],.22,'yz',x,c=P,m='brilho')
    for t in(-1,1):
        k.tubo([(t*2.36,-.44,.68),(t*2.36,-.44,1.1),(t*2.36,.44,1.1),(t*2.36,.44,.68)],.009,6,c=P,m='brilho')
    k.cyl(2.42,-.3,1.0,.085,.015,'x',14,c=0x9a9da0,m='metal'); k.tubo([(2.4,-.3,.65),(2.4,-.3,1.0)],.01,5,c=P,m='fosco')
    return k
def conteiner_caixa(k,x,z,L,H,W,cor,m,porta=1):
    k.box(x,0,z+H/2,L,W-.02,H,.008,1,c=cor,m=m); n=int(L/(.13 if LEVE else .052))
    for s in(-1,1):
        for i in range(n): k.box(x-L/2+.06+(L-.12)*(i+.5)/n,s*(W/2-.012),z+H/2,.026,.022,H-.1,c=cor,m=m,topx=.8)
        for q in(z+.025,z+H-.025): k.box(x,s*(W/2-.005),q,L,.03,.05,.006,1,c=cor,m=m)
        for t in(-1,1): 
            k.box(x+t*(L/2-.03),s*(W/2-.005),z+H/2,.06,.032,H,.006,1,c=cor,m=m)
            for q in(z+.02,z+H-.02): k.box(x+t*(L/2-.03),s*(W/2-.004),q,.07,.04,.045,.005,1,c=0x8a8d8f,m='metal')
    for i in range(0 if LEVE else int(L/.07)): k.box(x-L/2+.05+i*.07,0,z+H+.002,.035,W-.08,.008,c=cor,m=m)
    e=x+porta*L/2
    for y in(-.28,-.12,.12,.28): k.tubo([(e+porta*.012,y,z+.05),(e+porta*.012,y,z+H-.05)],.008,5,c=0xb5b8ba,m='metal')
    k.box(e+porta*.004,0,z+H/2,.012,.012,H-.06,c=0x222222,m='fosco')
def conteiner():
    k=Kit('conteiner'); A=0x2347a5; Y=0xf3b51f
    for s in(-1,1): truque2(k,s*1.92,d=.27); engate(k,s,2.45); mangueiras(k,s,2.43)
    for s in(-1,1):
        k.prisma([(-2.0,.60),(-1.50,.70),(1.50,.70),(2.0,.60),(1.62,.52),(1.44,.28),(-1.44,.28),(-1.62,.52)],.05,'xz',s*.475,.008,c=A,m='tinta1')
        k.box(0,s*.50,.70,2.95,.045,.05,.008,1,c=A,m='tinta1'); k.box(0,s*.50,.29,2.85,.045,.04,.008,1,c=A,m='tinta1')
        for i in range(11): k.box(-1.35+i*.27,s*.503,.49,.03,.02,.36,c=A,m='tinta1')
        k.texto('CHS 53',-.9,s*.519,.50,.12,c=0xf2f2ee,m='brilho',lado=s); k.texto('MAQUETE HO',.75,s*.519,.50,.10,c=Y,m='brilho',lado=s)
        k.box(s*1.95,0,.60,1.0,.62,.09,.012,1,c=A,m='tinta1'); k.box(s*2.38,0,.62,.1,.96,.1,.012,1,c=A,m='tinta1'); k.box(s*1.52,0,.54,.06,.92,.34,.01,1,c=A,m='tinta1')
        for t in(-1,1): k.tubo([(s*2.38,t*.46,.66),(s*2.38,t*.46,1.0),(s*2.38,t*.18,1.0),(s*2.38,t*.18,.66)],.009,5,c=0xf2c21c,m='brilho'); escada(k,s*2.2,t*.31,.34,.6,t,'y',.2,3,A,'tinta1')
        k.box(s*1.95,0,.655,.6,.4,.012,c=0x8a8d8f,m='metal')
    k.box(0,0,.28,2.9,.9,.03,c=0x1c2b5e,m='fosco')
    conteiner_caixa(k,0,.315,2.84,.83,.84,0x8c2f27,'fosco',1); conteiner_caixa(k,0,1.165,4.1,.85,.84,Y,'tinta2',-1)
    return k
def carvao():
    k=Kit('carvao'); P=0x232326; X=2.35; base_vagao(k,P,2.45)
    for s in(-1,1):
        k.prisma([(-X,1.50),(X,1.50),(X,.98),(1.55,.62),(-1.55,.62),(-X,.98)],.03,'xz',s*.485,c=P,m='tinta1')
        k.box(0,s*.505,1.50,2*X+.04,.05,.05,.01,1,c=P,m='tinta1'); k.box(0,s*.50,.625,4.7,.05,.07,.008,1,c=P,m='tinta1')
        for i in range(13):
            x=-2.2+i*.3667; zb=.62 if abs(x)<1.55 else .62+(abs(x)-1.55)*.45; k.box(x,s*.512,(zb+1.48)/2,.05,.05,1.48-zb,.008,1,c=P,m='tinta1')
        k.texto('CHS 1854',-.0,s*.545,1.10,.17,c=0xe9e6dc,m='tinta2',lado=s)
        for i in range(3): k.box(0,s*.538,1.10,1.02,.006,.28,c=P,m='tinta1')
        for t in(-1,1): escada(k,t*(X-.12),s*.5,.70,1.45,s,'y',.2,6,P,'tinta1'); k.box(t*(X-.02),s*.46,.98,.05,.05,1.0,.008,1,c=P,m='tinta1')
    for t in(-1,1):
        k.prisma([(t*X,1.50),(t*X,1.44),(t*1.35,.60),(t*1.29,.62)],.96,'xz',0,c=P,m='tinta1'); k.box(t*(X-.0),0,1.49,.05,1.0,.07,.01,1,c=P,m='tinta1')
        k.box(t*2.1,0,.62,.6,.94,.05,.008,1,c=P,m='tinta1')
        for y in(-.3,.3): k.tubo([(t*2.2,y,.64),(t*2.0,y,1.15)],.018,5,c=P,m='tinta1')
        for q in(-.75,.25): x=t*(q+.25); 
    for x in(-.95,0,.95):
        for t in(-1,1): k.prisma([(x+t*.36,.62),(x+t*.09,.34),(x+t*.06,.36),(x+t*.30,.63)],.86,'xz',0,c=P,m='tinta1')
        k.box(x,0,.345,.22,.86,.03,c=0x3a3a3c,m='metal')
        for s in(-1,1): k.prisma([(x-.36,.62),(x+.36,.62),(x+.09,.33),(x-.09,.33)],.02,'xz',s*.43,c=P,m='tinta1')
    r=random.Random(5); N,Mm=(16,6) if LEVE else (46,14)
    g=[[(-2.28+4.56*i/N,-.47+.94*j/Mm,1.42+ .17*math.sin(PI*j/Mm)**.8*(.75+.25*abs(math.sin(i*.41)))*min(1,min(i,N-i)/4)+r.uniform(-.022,.022)) for j in range(Mm+1)] for i in range(N+1)]
    k.malha(g,c=0x17171a,m='brilho',cor=lambda i,j:(0x131316,0x1f1f23,0x2b2b30,0x18181b)[(i*7+j*13+i*j)%4])
    for _ in range(70 if LEVE else 420):
        x=r.uniform(-2.2,2.2);y=r.uniform(-.42,.42); z=1.43+.17*math.sin(PI*(y+.47)/.94)**.8*.9; e=r.uniform(.018,.045); k.box(x,y,z,e,e*r.uniform(.6,1),e*.8,rx=r.uniform(0,3),rz=r.uniform(0,3),ry=r.uniform(0,3),c=r.choice((0x121215,0x2a2a2f,0x1b1b1f)),m='brilho',det=True)
    return k
def graneleiro():
    k=Kit('graneleiro'); B=0xe4e6e3; X=2.38; base_vagao(k,0x8e9190,2.45)
    p=[(-.36,.66),(-.47,.86),(-.505,1.10),(-.49,1.35),(-.42,1.55),(-.28,1.67),(.28,1.67),(.42,1.55),(.49,1.35),(.505,1.10),(.47,.86),(.36,.66)]
    k.prisma(p,4.1,'yz',0,c=B,m='tinta1',liso=True)
    for x in(-2.05,-1.02,0,1.02,2.05): k.prisma([(a*1.012,1.12+(b-1.12)*1.012) for a,b in p],.03,'yz',x,c=B,m='tinta1',liso=True)
    for s in(-1,1):
        k.box(0,s*.485,.655,4.76,.05,.08,.01,1,c=B,m='tinta1'); k.box(0,s*.47,1.655,4.4,.05,.03,c=B,m='tinta1')
        for t in(-1,1):
            k.prisma([(t*2.05,1.52),(t*2.36,1.60),(t*2.36,.66),(t*2.05,.66)],.02,'xz',s*.44,c=B,m='tinta1') if False else None
            k.tubo([(t*2.36,s*.45,.68),(t*2.36,s*.45,1.62),(t*2.05,s*.45,1.62)],.014,5,c=B,m='tinta1'); escada(k,t*2.24,s*.46,.72,1.55,s,'y',.2,7,B,'tinta1'); k.tubo([(t*2.07,s*.35,1.5),(t*2.36,s*.35,.7)],.016,5,c=B,m='tinta1')
        k.texto('CHS 498',-1.52,s*.507,1.12,.12,c=0x1f2226,m='brilho',lado=s)
        k.box(1.55,s*.503,.92,.34,.006,.16,c=0x222428,m='brilho')
    for t in(-1,1): k.box(t*2.2,0,.65,.44,.95,.05,.01,1,c=B,m='tinta1'); k.prisma([(t*2.05,1.5),(t*1.72,.62),(t*2.05,.62)],.6,'xz',0,c=B,m='tinta1')
    for x in(-1.0,0,1.0):
        k.box(x,0,.52,.62,.72,.28,c=B,m='tinta1',top=1) if False else k.prisma([(x-.40,.67),(x+.40,.67),(x+.12,.36),(x-.12,.36)],.62,'xz',0,.008,c=B,m='tinta1'); k.box(x,0,.345,.26,.7,.04,.006,1,c=0x77797a,m='metal'); k.cyl(x,.38,.345,.02,.1,'y',8,c=0x77797a,m='metal')
    k.box(0,0,1.695,4.0,.2,.05,.012,1,c=B,m='tinta1'); 
    for i in range(8): k.box(-1.75+i*.5,0,1.728,.44,.24,.02,.006,1,c=B,m='tinta1'); k.box(-1.75+i*.5,.135,1.722,.05,.03,.03,c=0x77797a,m='metal',det=True)
    for s in(-1,1): k.box(0,s*.30,1.70,4.3,.13,.015,c=0xa9acab,m='metal'); 
    k.cyl(2.44,-.28,1.15,.085,.015,'x',14,c=0x9a9da0,m='metal'); return k
def carrinho(k,x,y,z,e,cor,m='brilho',giro=0,tipo=0):
    """Automóvel pequeno; e = escala (1 = 1,45 u de comprimento)."""
    M0=k.M.copy(); k.M=M0@Matrix.Translation((x,y,z))@Matrix.Rotation(giro,4,'Z')@Matrix.Scale(e,4)
    H=.40 if tipo!=1 else .52
    k.box(0,0,.20,1.42,.60,.20,.05,3,c=cor,m=m); k.box(-.02,0,.30,1.34,.57,.09,.035,2,c=cor,m=m)
    if tipo==2: k.box(.38,0,.36,.6,.56,.08,.01,1,c=cor,m=m); k.box(.38,0,.375,.52,.48,.08,c=0x1a1a1c,m='fosco')
    a,b=(-.42,.60) if tipo!=2 else (-.40,.08)
    pts=[(a,.33),(a+.24,H+.12),(b-.14,H+.12),(b,.33)]
    k.prisma(pts,.50,'xz',0,.03,2,c=0x1c2830,m='vidro'); k.prisma([(a+.25,H+.10),(a+.27,H+.135),(b-.17,H+.135),(b-.14,H+.10)],.47,'xz',0,.015,1,c=cor,m=m)
    for s in(-1,1):
        for q in((a+.06,.335,a+.25,H+.11),(b-.05,.335,b-.15,H+.11),((a+b)/2+.02,.335,(a+b)/2+.02,H+.11)): k.tubo([(q[0],s*.25,q[1]),(q[2],s*.235,q[3])],.016,4,c=cor,m=m)
        for X in(-.43,.43):
            k.cyl(X,s*.27,.125,.125,.09,'y',16,.012,c=0x141416,m='fosco'); k.cyl(X,s*.318,.125,.075,.012,'y',12,c=0xb9bcbe,m='metal'); k.cyl(X,s*.302,.15,.15,.006,'y',16,c=0x0c0c0d,m='fosco')
        k.box(-.705,s*.21,.25,.02,.13,.06,.008,1,c=0xfff4d8,m='luz'); k.box(.705,s*.22,.27,.02,.11,.05,.008,1,c=0xd01f1a,m='brilho'); k.box(-.28,s*.32,.36,.05,.05,.035,.01,1,c=cor,m=m)
    k.box(-.712,0,.17,.012,.3,.07,c=0x101012,m='fosco'); k.box(-.72,0,.12,.01,.14,.04,c=0xe9e9e4,m='brilho'); k.box(.718,0,.2,.01,.14,.04,c=0xe9e9e4,m='brilho')
    k.M=M0
def cegonha():
    k=Kit('cegonha'); A=0x1f54b8; Y=0xf2bd1e; X=2.42; base_vagao(k,PRETO,2.45)
    k.box(0,0,.63,2*X,.98,.06,.008,1,c=Y,m='tinta2')
    for s in(-1,1):
        k.prisma([(-X,.66),(X,.66),(X,.60),(1.5,.55),(.9,.48),(-.9,.48),(-1.5,.55),(-X,.60)],.04,'xz',s*.49,.006,c=Y,m='tinta2')
        k.texto('CHS 140187',0,s*.512,.58,.09,c=0x161616,m='brilho',lado=s)
        for x in(-2.33,-.18,.18,2.33): k.prisma([(x-.05,.66),(x+.05,.66),(x+.05,1.30),(x-.05,1.30)],.045,'xz',s*.47,.008,c=A,m='tinta1')
        k.box(0,s*.475,.98,.42,.03,.62,.006,1,c=A,m='tinta1')
        k.box(0,s*.475,1.31,2*X,.05,.09,.01,1,c=A,m='tinta1'); k.prisma([(-X,1.34),(X,1.34),(X,1.52),(-X,1.52)],.02,'xz',s*.485,c=A,m='tinta1')
        for i in range(17): k.box(-2.35+i*.294,s*.5,1.43,.03,.02,.18,c=A,m='tinta1')
        for t in(-1,1): k.tubo([(t*2.3,s*.47,.7),(t*1.75,s*.47,1.27)],.02,5,c=A,m='tinta1'); k.tubo([(t*.25,s*.47,1.27),(t*.75,s*.47,.7)],.02,5,c=A,m='tinta1'); escada(k,t*2.33,s*.5,.72,1.5,s,'y',.16,6,A,'tinta1')
    k.box(0,0,1.29,2*X,.93,.03,c=0x33363b,m='metal')
    cs=[0xd8d9da,0xb3201e,0x1f6f4a,0xe8a21a,0x20407c,0x3a3c40]
    for i,x in enumerate((-1.62,0,1.62)): carrinho(k,x,0,.655,.93,cs[i],tipo=i%3 if i!=2 else 0); carrinho(k,x,0,1.303,.93,cs[i+3],tipo=(i+1)%2)
    return k
def toras():
    k=Kit('toras'); A=0x2d9ec4; X=2.42; base_vagao(k,PRETO,2.45); r=random.Random(9)
    k.box(0,0,.64,2*X,.98,.07,.01,1,c=A,m='tinta1')
    for s in(-1,1):
        k.box(0,s*.495,.60,2*X,.04,.13,.01,1,c=A,m='tinta1'); k.texto('CHS 5122',-1.2,s*.517,.60,.09,c=0xf2f2ee,m='tinta2',lado=s)
        k.box(s*(X-.03),0,1.14,.06,.98,1.0,.01,1,c=A,m='tinta1')
        for y in(-.4,-.13,.13,.4): k.box(s*(X+.01),y,1.12,.05,.05,.98,.01,1,c=A,m='tinta1')
        escada(k,s*(X+.03),.27,.72,1.55,s,'x',.2,6,A,'tinta1')
        for i in range(15): k.box(-2.1+i*.3,s*.52,.66,.05,.03,.05,c=A,m='tinta1',det=True)
    nx=0
    for lado in(-1,1):
        z=.675
        for camada in range(6):
            x=-2.28+(.06 if camada%2 else 0)
            while x<2.27:
                q=r.uniform(.055,.085)*(1.3 if LEVE else 1); 
                if x+2*q>2.33: break
                y=lado*.245+r.uniform(-.012,.012); c=r.choice((0x6e5139,0x7d5f45,0x5d4634,0x87694c)); L=.46+r.uniform(-.02,.02)
                k.cyl(x+q,y,z+q*.95+camada*.128,q,L,'y',7,c=c,m='fosco',tampa=False)
                for t in((lado,) if LEVE else (-1,1)): k.cyl(x+q,y+t*L/2,z+q*.95+camada*.128,q*.96,.006,'y',7,c=r.choice((0xd9b98a,0xe3c79c,0xcda775)),m='fosco'); 
                x+=2*q
    for x in(-1.5,-.5,.5,1.5): k.tubo([(x,-.52,.66),(x,-.50,1.46),(x,0,1.50),(x,.50,1.46),(x,.52,.66)],.007,4,c=0x8a8d8f,m='metal')
    return k
def passageiros():
    k=Kit('passageiros'); C=0x8d949b; E=0x3d4249; X=2.5
    for s in(-1,1): truque2(k,s*1.6,0x3a3b3f,.33,.16,'fosco',True); engate(k,s,2.52)
    W=.505; H=1.50; arc=[(W*math.cos(PI*i/14)*-1,H+.27*math.sin(PI*i/14)**.8) for i in range(15)]
    k.prisma([(-W,.60),(-W,H),(W,H),(W,.60)],2*X,'yz',0,.0,c=C,m='tinta1'); k.prisma([(-.48,.44),(-W,.60),(W,.60),(.48,.44)],2.35,'yz',0,.01,c=E,m='tinta2')
    k.prisma(arc,2*X,'yz',0,c=E,m='tinta2',liso=True)
    for s in(-1,1):
        y=s*W
        k.box(0,y,1.21,4.0,.010,.34,c=E,m='tinta2')
        for z in(1.025,1.395): k.box(0,y+s*.004,z,4.96,.012,.018,c=0xd9dcde,m='metal')
        for i in range(8): x=-1.72+i*.4914; k.box(x,y+s*.006,1.21,.37,.012,.23,.03,3,c=0xb9bdc0,m='metal'); k.box(x,y+s*.012,1.21,.33,.008,.19,.02,2,c=0x2a3a44,m='janela')
        for i in range(5): k.box(0,y+s*.004,.66+i*.055,4.96,.010,.012,c=0xaeb4b9,m='metal',det=True)
        for t in(-1,1):
            k.box(t*2.24,y+s*.003,1.05,.25,.016,.86,.006,1,c=C,m='tinta1'); janela(k,t*2.24,y+s*.008,1.27,.13,.2,'y',s,mold=0xb9bdc0,mm='metal',mat='janela'); k.tubo([(t*2.08,y+s*.03,.75),(t*2.08,y+s*.03,1.25)],.008,5,c=ACO,m='metal')
            for i in range(2): k.box(t*2.24,s*.47,.50-i*.12,.24,.08,.015,c=0x55585c,m='metal',det=True)
        k.texto('5398',0,y+s*.008,.86,.10,c=0xf1d27a,m='brilho',lado=s)
        k.cyl(.2,s*.36,.40,.07,.7,'x',12,.012,c=0x2f3136,m='fosco'); k.box(-.5,s*.36,.40,.5,.2,.18,.015,1,c=0x2f3136,m='fosco')
    for t in(-1,1):
        k.box(t*(X+.01),0,1.05,.02,.34,.86,.006,1,c=0x23252a,m='fosco')
        for q in range(4): k.box(t*(X+.03+q*.022),0,1.06,.014,.52-.03*(q%2),.98-.03*(q%2),.01,1,c=0x202226,m='fosco')
        for s in(-1,1): k.box(t*(X+.02),s*.40,.80,.03,.07,.07,.01,1,c=0xc8231f,m='luz')
    for i in range(6): k.box(-1.9+i*.76,0,1.775,.3,.16,.03,.01,1,c=0x4b5058,m='metal')
    k.box(0,0,.50,4.6,.3,.16,.01,1,c=0x1d1d20,m='fosco'); return k
TRENS=dict(sd40=sd40,c39=c39,u28=u28,ft=ft,sw12=sw12,ftb=lambda:ft(False),fechado=fechado,conteiner=conteiner,tanque=tanque,graneleiro=graneleiro,carvao=carvao,cegonha=cegonha,toras=toras,passageiros=passageiros)
