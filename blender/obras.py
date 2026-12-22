# Construções da V2, com proporções e cores tiradas das fotos dos produtos da loja.
from kit import *
from trens import janela,grade,truque2,rodeiro,ACO
TELHA=(0xb1522f,0xa8492a,0xbd6038,0x9c4327,0xc26a40); CREME=0xf1e6cd; CONC=0xa9a69f; ESC=0x5c5b58; MAR=0x5a2f24
rr=random.Random(21)
def telhas(k,a,b,c,d,passo=.115,cores=TELHA,filas=None,alt=.018,m='fosco'):
    """Água de telhado: beiral a-b, cumeeira d-c. Cada coluna é uma fiada de telhas curvas."""
    if LEVE: passo*=2.6; filas=max(2,int((filas or 8)*.4)); alt*=1.5
    a,b,c,d=map(Vector,(a,b,c,d)); n=max(3,int((b-a).length/passo)); L=((d+c)/2-(a+b)/2).length; filas=filas or max(2,int(L/.17)); N=(b-a).cross(d-a).normalized()
    if N.z<0: N=-N
    r=random.Random(int(abs(a.x*7+a.y*13+L*17)*100)); T=[[r.choice(cores) for _ in range(n+1)] for _ in range(filas+1)]
    g=[]
    for i in range(filas+1):
        for dz in((0,) if i in(0,filas) or LEVE else (0.006,0)):
            v=i/filas; p,q=a.lerp(d,v),b.lerp(c,v); row=[]
            for j in range(n*3+1):
                u=j/(n*3); f=(0,1,1)[j%3]; row.append(p.lerp(q,u)+N*(alt*f+.012+dz))
            g.append(row)
    k.malha(g,m=m,cor=lambda i,j:T[min(filas,i if LEVE else (i+1)//2)][j//3],inv=(b-a).cross(d-a).z<0)
def duas(k,x0,x1,y,z,h,aba=.12,cores=TELHA,esp=.03,eixo='x',cy=0,forro=0x6b4a30):
    """Telhado de duas águas, cumeeira no eixo X (ou Y)."""
    H=h; Y=y+aba; zb=z-aba*H/y
    def P(u,v,w): return (u,v+cy,w) if eixo=='x' else (v+cy,u,w)
    a0,a1=x0-aba,x1+aba
    k.prisma([(-Y+cy,zb-.0),(cy,z+H),(Y+cy,zb),(Y+cy,zb-esp),(cy,z+H-esp),(-Y+cy,zb-esp)],a1-a0,'yz' if eixo=='x' else 'xz',(a0+a1)/2,c=forro,m='fosco')
    telhas(k,P(a0,-Y,zb),P(a1,-Y,zb),P(a1,0,z+H),P(a0,0,z+H),cores=cores); telhas(k,P(a1,Y,zb),P(a0,Y,zb),P(a0,0,z+H),P(a1,0,z+H),cores=cores)
    k.tubo([P(a0,0,z+H+.012),P(a1,0,z+H+.012)],.03,7,c=cores[0],m='fosco',det=False)
def quatro(k,x,y,z,h,aba=.12,cores=TELHA,cx=0,cy=0):
    X,Y=x+aba,y+aba; r=max(.05,X-Y); A,B,C,D=[(cx+s*X,cy+t*Y,z) for s,t in((-1,-1),(1,-1),(1,1),(-1,1))]; E,F=(cx-r,cy,z+h),(cx+r,cy,z+h)
    k.box(cx,cy,z-.02,2*X,2*Y,.04,.006,1,c=0x6b4a30,m='fosco')
    telhas(k,A,B,F,E,cores=cores); telhas(k,C,D,E,F,cores=cores); telhas(k,B,C,(F[0],F[1]+.02,F[2]),(F[0],F[1]-.02,F[2]),cores=cores); telhas(k,D,A,(E[0],E[1]-.02,E[2]),(E[0],E[1]+.02,E[2]),cores=cores)
    for p,q in((E,F),(A,E),(B,F),(C,F),(D,E)): k.tubo([(p[0],p[1],p[2]+.02),(q[0],q[1],q[2]+.02)],.028,6,c=cores[3],m='fosco',det=False)
def jan(k,x,y,z,w,h,ax,s,mold=0xf3eee0,div=1,arco=False,luz='janela',peit=True,trav=1):
    e=.03
    if ax=='y':
        k.box(x,y+s*.008,z,w+2*e,.03,h+2*e,.005,1,c=mold,m='fosco'); k.box(x,y+s*.02,z,w,.012,h,c=0x2b3b44,m=luz)
        for i in range(div): k.box(x+w*((i+1)/(div+1)-.5),y+s*.028,z,.014,.012,h,c=mold,m='fosco')
        for i in range(trav): k.box(x,y+s*.028,z+h*((i+1)/(trav+1)-.5),w,.012,.012,c=mold,m='fosco')
        if arco: k.cyl(x,y+s*.006,z+h/2,w/2+e,.03,'y',18,c=mold,m='fosco'); k.cyl(x,y+s*.018,z+h/2,w/2,.014,'y',18,c=0x2b3b44,m=luz)
        if peit: k.box(x,y+s*.025,z-h/2-e-.01,w+.1,.06,.025,.005,1,c=mold,m='fosco')
    else:
        k.box(x+s*.008,y,z,.03,w+2*e,h+2*e,.005,1,c=mold,m='fosco'); k.box(x+s*.02,y,z,.012,w,h,c=0x2b3b44,m=luz)
        for i in range(div): k.box(x+s*.028,y+w*((i+1)/(div+1)-.5),z,.012,.014,h,c=mold,m='fosco')
        for i in range(trav): k.box(x+s*.028,y,z+h*((i+1)/(trav+1)-.5),.012,w,.012,c=mold,m='fosco')
        if arco: k.cyl(x+s*.006,y,z+h/2,w/2+e,.03,'x',18,c=mold,m='fosco'); k.cyl(x+s*.018,y,z+h/2,w/2,.014,'x',18,c=0x2b3b44,m=luz)
        if peit: k.box(x+s*.025,y,z-h/2-e-.01,.06,w+.1,.025,.005,1,c=mold,m='fosco')
def porta(k,x,y,z0,w,h,ax,s,cor=0x4a3226,mold=0xf3eee0,arco=False):
    z=z0+h/2; f=(w,.03,h) if ax=='y' else (.03,w,h); F=(w+.07,.028,h+.05) if ax=='y' else (.028,w+.07,h+.05); dx,dy=(0,s*.014) if ax=='y' else (s*.014,0)
    k.box(x,y,z+.02,*F,.005,1,c=mold,m='fosco'); k.box(x+dx,y+dy,z,*f,.004,1,c=cor,m='fosco')
    for t in(-1,1):
        for q in(.25,.7): 
            g=(w*.36,.012,h*.32) if ax=='y' else (.012,w*.36,h*.32); o=(t*w*.23,s*.032) if ax=='y' else (s*.032,t*w*.23); k.box(x+o[0],y+o[1],z0+h*q,*g,.008,1,c=cor,m='fosco')
    if arco: k.cyl(x,y,z0+h,w/2+.035,.028,ax,18,c=mold,m='fosco'); k.cyl(x+dx,y+dy,z0+h,w/2,.03,ax,18,c=cor,m='fosco')
def base(k,x,y,h=.06,cor=0x8d8a83,cx=0,cy=0): k.box(cx,cy,h/2,x,y,h,.012,1,c=cor,m='fosco')
def poste(k,x,y,h=2.6,cor=0x24382f,z=0):
    k.cyl(x,y,z+.12,.07,.24,'z',10,.01,c=cor,m='fosco'); k.cyl(x,y,z+h/2,.03,h,'z',9,c=cor,m='fosco'); k.cyl(x,y,z+h+.09,.085,.2,'z',10,.01,c=0xfff0cc,m='luz',r2=.11); k.cyl(x,y,z+h+.24,.15,.10,'z',10,c=cor,m='fosco',r2=.03); k.tubo([(x-.16,y,z+h-.12),(x+.16,y,z+h-.12)],.014,5,c=cor,m='fosco')
def banco(k,x,y,z,ang=0):
    M=k.M.copy(); k.M=M@Matrix.Translation((x,y,z))@Matrix.Rotation(ang,4,'Z')
    for i in range(3): k.box(0,-.05+i*.05,.16,.55,.04,.016,c=0x8a5a34,m='fosco')
    for i in range(2): k.box(0,.10,.23+i*.06,.55,.014,.042,c=0x8a5a34,m='fosco')
    for t in(-1,1): k.box(t*.22,0,.08,.03,.18,.16,c=0x2a2c2e,m='fosco'); k.box(t*.22,.10,.22,.03,.02,.2,c=0x2a2c2e,m='fosco')
    k.M=M
ROUPA=(0x2f5f9e,0xc23b2c,0xe8b32d,0x3a7d4c,0xe9e4d6,0x6a3f7a,0xd97a2c,0x2b2f38); PELE=(0xe0ac84,0xb97a4f,0x7d4e31,0xf0c7a2)
def pessoa(k,x,y,z,ang=0,r=rr):
    M=k.M.copy(); k.M=M@Matrix.Translation((x,y,z))@Matrix.Rotation(ang,4,'Z')@Matrix.Scale(r.uniform(.93,1.04),4); a,b,p=r.choice(ROUPA),r.choice((0x2b3550,0x3c3a38,0x6a5238,0x1f2226,0x8a8f96)),r.choice(PELE); q=r.uniform(0,.05)
    for t in(-1,1): k.cyl(t*.035,t*q,.135,.028,.27,'z',7,c=b,m='fosco'); k.box(t*.035,t*q-.015,.012,.045,.09,.024,c=0x1a1a1a,m='fosco')
    k.cyl(0,0,.355,.065,.19,'z',9,.02,c=a,m='fosco',r2=.075); 
    for t in(-1,1): k.tubo([(t*.085,0,.43),(t*.10,-.02,.33),(t*.09,-.05*r.random()-.02,.245)],.02,5,c=a,m='fosco',det=False)
    k.esfera(0,0,.515,.05,.06,v=9,h=6,c=p,m='fosco'); k.esfera(0,.008,.535,.053,.05,v=9,h=5,c=r.choice((0x1c1410,0x3b2417,0x7a5a34,0x9a9a96)),m='fosco')
    if r.random()<.4: k.box(.12,-.02,.17,.05,.09,.11,.01,1,c=r.choice((0x5a3a24,0x7a2a22,0x2e4a5e)),m='fosco')
    k.M=M

def estacao():
    k=Kit('estacao'); A=0xe3a65a; V=0x6b2320; P=.31
    k.box(0,0,P/2-.02,12,4.5,P-.04,.02,1,c=0x8f867b,m='fosco'); k.box(0,0,P-.02,12.09,4.55,.04,.008,1,c=0xb7ada0,m='fosco')
    for i in range(24):
        for j in range(9): k.box(-5.75+i*.5,-2.0+j*.5,P+.001,.485,.485,.006,c=rr.choice((0xb3a99b,0xaaa092,0xbcb2a5,0xa79d90)),m='fosco')
    for s in(-1,1): k.box(0,s*2.10,P+.006,12,.075,.006,c=0xf2c327,m='fosco'); k.box(0,s*2.22,P+.004,12,.1,.006,c=0xd8d2c6,m='fosco')
    X,Y=4.0,1.0; H=P+1.55
    k.box(0,0,P+.78,2*X,2*Y,1.56,.012,1,c=A,m='tinta1'); k.box(0,0,P+.09,2*X+.05,2*Y+.05,.18,.01,1,c=V,m='tinta2'); k.box(0,0,H-.03,2*X+.08,2*Y+.08,.07,.01,1,c=V,m='tinta2'); k.box(0,0,H-.13,2*X+.04,2*Y+.04,.03,c=V,m='tinta2')
    for s in(-1,1):
        for t in(-1,1): k.box(t*(X-.06),s*(Y-.0),P+.78,.16,.05,1.5,.008,1,c=V,m='tinta2')
        for x in(-3.3,-2.35,-1.4,1.4,2.35,3.3):
            y=s*Y; jan(k,x,y,P+.80,.42,.70,'y',s,mold=V,div=1,trav=2); k.box(x,y+s*.02,P+1.27,.62,.05,.06,.008,1,c=V,m='tinta2'); k.box(x,y+s*.02,P+1.33,.2,.055,.07,.02,1,c=V,m='tinta2')
            for t in(-1,1): k.box(x+t*.29,y+s*.012,P+.85,.05,.035,.82,.006,1,c=V,m='tinta2')
        porta(k,0,s*Y,P,.62,1.15,'y',s,cor=0x4a1e1a,mold=V); jan(k,-.55,s*Y,P+.72,.22,.8,'y',s,mold=V,div=0,trav=3); jan(k,.55,s*Y,P+.72,.22,.8,'y',s,mold=V,div=0,trav=3)
        # platibanda e marquise
        k.box(0,s*(Y-.02),H+.18,1.9,.10,.40,.01,1,c=A,m='tinta1'); k.box(0,s*(Y-.02),H+.40,2.0,.14,.05,.01,1,c=V,m='tinta2'); 
        for x in(-.9,-.3,.3,.9): k.box(x,s*(Y-.0),H+.46,.09,.13,.10,.012,1,c=V,m='tinta2'); k.box(x,s*(Y+.03),H+.18,.05,.03,.34,c=V,m='tinta2')
        k.box(0,s*(Y+.42),P+1.30,2.2,.86,.05,.01,1,c=0x3f4348,m='fosco'); k.box(0,s*(Y+.85),P+1.29,2.24,.03,.09,c=V,m='tinta2')
        for x in(-1,1): k.tubo([(x,s*(Y+.8),P+1.32),(x,s*Y,P+1.52)],.012,5,c=0x26282b,m='metal')
        # cobertura das plataformas
        for x in(-5.2,-3.2,3.2,5.2):
            k.cyl(x,s*1.72,P+.9,.035,1.8,'z',10,c=0x26443a,m='fosco'); k.cyl(x,s*1.72,P+.1,.06,.2,'z',10,.01,c=0x26443a,m='fosco')
            for t in(-1,1): k.tubo([(x,s*1.72,P+1.45),(x+t*.16,s*1.72,P+1.66),(x+t*.34,s*1.72,P+1.76)],.016,5,c=0x26443a,m='fosco')
        for t in(-1,1):
            k.box(t*4.2,s*1.72,P+1.80,2.7,.06,.07,.008,1,c=0x26443a,m='fosco'); a,b=t*4.2-1.45,t*4.2+1.45; telhas(k,*( ((a,s*2.12,P+1.80),(b,s*2.12,P+1.80),(b,s*1.02,P+2.02),(a,s*1.02,P+2.02)) if s<0 else ((b,s*2.12,P+1.80),(a,s*2.12,P+1.80),(a,s*1.02,P+2.02),(b,s*1.02,P+2.02)) )); k.box(t*4.2,s*1.57,P+1.885,2.88,1.10,.02,rx=-s*.197,c=0x7a5636,m='fosco')
        banco(k,-2.35,s*1.32,P,0 if s<0 else PI); banco(k,2.35,s*1.32,P,0 if s<0 else PI)
        poste(k,-5.7,s*1.9,2.0,z=P); poste(k,5.7,s*1.9,2.0,z=P)
    for t in(-1,1): jan(k,t*X,-.45,P+.8,.42,.7,'x',t,mold=V,trav=2); jan(k,t*X,.45,P+.8,.42,.7,'x',t,mold=V,trav=2)
    quatro(k,X,Y,H+.02,.62,.10); 
    for i,(x,y,a) in enumerate(((-4.6,-1.75,.3),(-3.9,-1.6,2.6),(-1.2,-1.8,0),(1.6,-1.7,3.3),(4.3,-1.85,.2),(4.55,-1.7,3),(-3.4,1.75,3.1),(.9,1.8,2.9),(2.9,1.65,3.4),(5.0,1.7,0))): pessoa(k,x,y,P,a)
    k.box(3.55,-1.45,P+.08,.22,.14,.16,.02,1,c=0x7a4a2a,m='fosco'); k.box(-1.75,-1.4,P+.09,.2,.2,.18,.01,1,c=0xa47b4a,m='fosco'); k.cyl(5.35,-1.2,P+.12,.08,.24,'z',12,.01,c=0x2f6d4a,m='fosco')
    # relógio
    k.tubo([(-1.9,-Y-.02,P+1.28),(-1.9,-Y-.26,P+1.30)],.014,5,c=0x26282b,m='metal'); k.cyl(-1.9,-Y-.26,P+1.16,.11,.06,'x',18,.008,c=0x26282b,m='fosco'); 
    for t in(-1,1): k.cyl(-1.9+t*.034,-Y-.26,P+1.16,.09,.006,'x',18,c=0xfff6de,m='luz')
    return k
def rural():
    k=Kit('rural'); C=0xf3e8cb; M=0x5a3227; base(k,5.4,2.5,.16,0x86888a); X,Y=2.3,.75; Z=.16
    for i in range(6):
        for s in(-1,1): k.box(-2.25+i*.9,s*1.0,.163,.86,.46,.006,c=rr.choice((0x7d7f81,0x8a8c8e,0x757779)),m='fosco')
    k.box(0,0,Z+.62,2*X,2*Y,1.24,.01,1,c=C,m='tinta1'); k.box(0,0,Z+.11,2*X+.04,2*Y+.04,.22,.008,1,c=M,m='tinta2')
    k.prisma([(-Y,Z+1.24),(Y,Z+1.24),(0,Z+1.72)],2*X,'yz',0,c=C,m='tinta1'); duas(k,-X,X,Y,Z+1.24,.48,.13)
    for s in(-1,1):
        porta(k,-1.75,s*Y,Z,.42,.86,'y',s,cor=M,mold=M,arco=True); porta(k,-.55,s*Y,Z,.42,1.0,'y',s,cor=M,mold=M); porta(k,.45,s*Y,Z,.42,1.0,'y',s,cor=M,mold=M); jan(k,1.7,s*Y,Z+.70,.5,.56,'y',s,mold=M,div=2,trav=1); k.cyl(1.05,s*Y,Z+.55,.08,.03,'y',14,c=M,m='fosco')
        a=((-X-.1,s*1.42,Z+1.10),(X+.1,s*1.42,Z+1.10),(X+.1,s*Y,Z+1.24),(-X-.1,s*Y,Z+1.24)); a=a if s<0 else (a[1],a[0],a[3],a[2]); telhas(k,*a,cores=(0x33363a,0x2c2f33,0x3a3d42),alt=.012,passo=.07)
        for i in range(6): x=-2.1+i*.84; k.tubo([(x,s*Y,Z+.86),(x,s*(Y+.18),Z+1.0),(x,s*(Y+.52),Z+1.10)],.018,5,c=0x1e2022,m='fosco'); k.tubo([(x,s*Y,Z+1.12),(x,s*(Y+.55),Z+1.09)],.016,5,c=0x1e2022,m='fosco')
    for t in(-1,1): jan(k,t*X,0,Z+.72,.44,.56,'x',t,mold=M); k.cyl(t*X,0,Z+1.42,.09,.04,'x',14,c=M,m='fosco')
    banco(k,-1.15,-.92,Z); banco(k,1.05,.92,Z,PI); pessoa(k,-.9,-1.05,Z,.4); pessoa(k,.1,-1.1,Z,2.7); pessoa(k,2.0,1.05,Z,3.2); poste(k,2.5,-1.05,1.5,z=Z); return k
def barroca():
    k=Kit('barroca'); C=0xf4efe2; E=0x3f4748; base(k,3.4,4.6,.05,0x9a968c); Z=.05; W=.95; F=-1.7; T=1.9
    k.box(-.35,(F+T)/2,Z+.9,2*W,T-F,1.8,.01,1,c=C,m='tinta1'); cx=-.35
    # frontão curvo
    pts=[(-W,1.8),(-W,1.92),(-.78,1.94),(-.66,2.06),(-.62,2.22),(-.48,2.28),(-.34,2.36),(-.24,2.55),(0,2.63)]; pts=[(cx+a,Z+b) for a,b in pts]+[(cx-a,Z+b) for a,b in pts[::-1][1:]]
    k.prisma(pts,.14,'xz',F+.05,c=C,m='tinta1'); k.tubo([(a,F-.03,b+.015) for a,b in pts],.032,6,c=E,m='tinta2',det=False)
    k.box(cx,F-.01,Z+1.80,2*W+.1,.1,.06,.01,1,c=E,m='tinta2')
    for x in(-W+.04,W-.04): k.box(cx+x,F-.01,Z+.9,.10,.05,1.8,.008,1,c=E,m='tinta2')
    k.cyl(cx,F-.03,Z+2.12,.13,.06,'y',20,.008,c=E,m='tinta2'); k.cyl(cx,F-.065,Z+2.12,.095,.01,'y',20,c=0x2b3b44,m='janela')
    k.box(cx,F,Z+2.78,.035,.035,.32,c=0x222426,m='metal'); k.box(cx,F,Z+2.84,.17,.035,.035,c=0x222426,m='metal')
    porta(k,cx,F,Z,.46,.86,'y',-1,cor=0x33505a,mold=E,arco=True)
    for x in(-.5,0,.5): jan(k,cx+x,F,Z+1.38,.22,.42,'y',-1,mold=E,div=1,trav=1)
    # nave
    k.prisma([(cx-W,Z+1.8),(cx+W,Z+1.8),(cx,Z+2.2)],.06,'xz',T-.03,c=C,m='tinta1'); duas(k,F+.12,T,W,Z+1.8,.42,.07,eixo='y',cy=cx)
    # torre
    tx,ty=cx+W+.32,F+.42; k.box(tx,ty,Z+1.15,.70,.84,2.3,.01,1,c=C,m='tinta1')
    for z in(1.80,2.32): k.box(tx,ty,Z+z,.82,.96,.08,.012,1,c=E,m='tinta2')
    for q in(-1,1):
        for w in(-1,1): k.box(tx+q*.33,ty+w*.40,Z+1.15,.07,.07,2.3,.006,1,c=E,m='tinta2'); k.box(tx+q*.25,ty+w*.32,Z+2.68,.12,.12,.62,.008,1,c=C,m='tinta1')
    k.box(tx,ty,Z+3.02,.70,.84,.07,.012,1,c=E,m='tinta2'); 
    for q in(-1,1): k.cyl(tx,ty+q*.33,Z+2.93,.21,.09,'y',16,c=C,m='tinta1'); 
    k.cyl(tx,ty,Z+2.60,.14,.22,'z',14,c=0xb08a3e,m='metal',r2=.06); k.cyl(tx,ty,Z+2.74,.03,.1,'z',8,c=0x553a20,m='fosco')
    k.cyl(tx,ty,Z+3.17,.42,.24,'z',4,c=E,m='tinta2',r2=.18); k.cyl(tx,ty,Z+3.38,.2,.2,'z',4,c=E,m='tinta2',r2=.03); k.esfera(tx,ty,Z+3.52,.045,c=E,m='tinta2'); k.box(tx,ty,Z+3.66,.02,.02,.2,c=0x222426,m='metal'); k.box(tx,ty,Z+3.68,.1,.02,.02,c=0x222426,m='metal')
    jan(k,tx,ty-.42,Z+1.35,.22,.5,'y',-1,mold=E,arco=True); jan(k,tx+.35,ty,Z+1.35,.22,.5,'x',1,mold=E,arco=True)
    # anexo e muro
    k.box(cx+W+.36,.72,Z+.55,.72,1.7,1.1,.01,1,c=C,m='tinta1'); a=(cx+W+.80,1.62,Z+1.06),(cx+W+.80,-.16,Z+1.06),(cx+W,-.16,Z+1.38),(cx+W,1.62,Z+1.38); telhas(k,a[1],a[0],a[3],a[2]); k.prisma([(cx+W,Z+1.08),(cx+W+.72,Z+1.08),(cx+W,Z+1.36)],1.7,'xz',.72,c=C,m='tinta1')
    for y in(.25,1.15): jan(k,cx+W+.72,y,Z+.62,.24,.42,'x',1,mold=E)
    for y in(-.4,.5,1.4): jan(k,cx-W,y,Z+1.15,.26,.5,'x',-1,mold=E,arco=True)
    k.box(1.6,.9,Z+.24,.08,2.4,.48,.01,1,c=C,m='tinta1'); k.box(1.6,.9,Z+.50,.14,2.44,.05,.01,1,c=E,m='tinta2'); porta(k,1.6,-.02,Z,.3,.45,'x',1,cor=0x33505a,mold=E,arco=True)
    k.cyl(cx,F-.12,Z+.03,.62,.06,'z',26,.01,c=0x7d7a72,m='fosco'); k.cyl(cx,F-.06,Z+.075,.46,.05,'z',26,.01,c=0x8d8a82,m='fosco'); pessoa(k,cx+.9,-2.05,Z,.7); pessoa(k,cx-.75,-2.1,Z,5.6); return k
def matriz():
    k=Kit('matriz'); C=0xf3ead6; T=0x4a3a30; base(k,2.9,4.5,.05,0x6d6a66); Z=.05; W=.92; F,B=-1.85,2.0
    k.box(0,(F+B)/2,Z+.85,2*W,B-F,1.7,.01,1,c=C,m='tinta1')
    for y in(F+.03,B-.03): k.prisma([(-W,Z+1.7),(W,Z+1.7),(0,Z+2.22)],.06,'xz',y,c=C,m='tinta1')
    duas(k,F,B,W,Z+1.7,.52,.1,eixo='y')
    k.prisma([(-W-.06,Z+1.62),(-W-.06,Z+1.76),(0,Z+2.36),(W+.06,Z+1.76),(W+.06,Z+1.62),(0,Z+2.22)],.1,'xz',F-.03,c=C,m='tinta1')
    for i in range(6):
        y=F+.32+i*.64
        for s in(-1,1): k.prisma([(s*W,Z),(s*(W+.2),Z),(s*(W+.13),Z+1.25),(s*W,Z+1.5)],.1,'xz',y-.25,.006,c=C,m='tinta1'); jan(k,s*W,y+.07,Z+.85,.20,.72,'x',s,mold=0xe4dbc6,arco=True,div=1,trav=3) if i<6 else None
    porta(k,-.18,F-.01,Z,.46,.72,'y',-1,cor=0x4c3322,mold=0xd9cdb4,arco=True)
    k.cyl(-.18,F-.0,Z+1.50,.34,.07,'y',28,.01,c=0xd9cdb4,m='fosco'); k.cyl(-.18,F-.034,Z+1.50,.28,.012,'y',28,c=0x2b3b44,m='janela')
    for i in range(6): k.box(-.18,F-.044,Z+1.50,.56,.012,.016,ry=i*PI/6,c=T,m='fosco')
    k.cyl(-.18,F-.046,Z+1.50,.09,.012,'y',16,c=T,m='fosco'); k.tubo([(-.18+.18*math.cos(a*PI/10),F-.046,Z+1.5+.18*math.sin(a*PI/10)) for a in range(21)],.009,5,c=T,m='fosco')
    x=W-.05; k.box(x,F-.08,Z+1.45,.42,.42,2.9,.012,1,c=C,m='tinta1'); 
    for q in(-1,1): k.box(x,F-.08+q*.215,Z+2.45,.14,.02,.4,c=0x1b1b1b,m='fosco'); k.box(x+q*.215,F-.08,Z+2.45,.02,.14,.4,c=0x1b1b1b,m='fosco')
    k.cyl(x,F-.08,Z+2.42,.05,.09,'z',10,c=0xb08a3e,m='metal',r2=.02); k.box(x,F-.08,Z+2.93,.52,.52,.06,.012,1,c=T,m='fosco'); k.cyl(x,F-.08,Z+3.02,.28,.14,'z',4,c=TELHA[0],m='fosco',r2=.05); k.box(x,F-.08,Z+3.24,.03,.03,.34,c=0xf2efe6,m='fosco'); k.box(x,F-.08,Z+3.30,.18,.03,.03,c=0xf2efe6,m='fosco')
    k.box(-.18,F-.22,Z+.02,.8,.34,.05,.01,1,c=0x8a867e,m='fosco'); pessoa(k,.35,-2.12,Z,.5); return k
def hospital():
    k=Kit('hospital'); B=0xefebe0; A=0x2f6fae; T=0x6f7276; base(k,6.2,3.9,.06,0x55565a); Z=.06
    X,Y,H=2.0,.85,3.3; cx,cy=-.9,.35
    k.box(cx,cy,Z+H/2,2*X,2*Y,H,.01,1,c=B,m='tinta1'); k.box(cx,cy,Z+H+.01,2*X-.14,2*Y-.14,.02,c=T,m='fosco')
    for q in(-1,1): k.box(cx,cy+q*(Y-.03),Z+H+.07,2*X,.07,.16,.006,1,c=B,m='tinta1'); k.box(cx+q*(X-.03),cy,Z+H+.07,.07,2*Y,.16,.006,1,c=B,m='tinta1')
    for x in(-1.98,-1.18,.62,1.30,1.98): 
        for s in(-1,1): k.box(cx+x,cy+s*Y,Z+H/2+.08,.075,.07,H+.32,.008,1,c=A,m='tinta2')
    for f in range(4):
        z=Z+.55+f*.80
        for x in(-1.58,.96,1.64):
            for s in(-1,1): jan(k,cx+x,cy+s*Y,z,.56,.32 if f else .14,'y',s,mold=0x3a3f45,div=3,trav=0,peit=False)
        jan(k,cx-.28+0,cy+Y,z,.9,.32,'y',1,mold=0x3a3f45,div=4,trav=0,peit=False)
        for y in(-.4,.4): jan(k,cx-X,cy+y,z,.34,.3,'x',-1,mold=0x3a3f45,div=1,trav=0,peit=False)
    k.box(cx-.28,cy-Y-.03,Z+1.95,.86,.12,3.75,.01,1,c=A,m='tinta2')
    for a in((.34,.11),(.11,.34)): k.box(cx-.28,cy-Y-.10,Z+3.2,a[0],.03,a[1],.004,1,c=0xd42a20,m='brilho')
    k.box(cx-.28,cy-Y-.62,Z+.78,1.25,1.0,.05,.008,1,c=0x4b4e52,m='fosco')
    for i in range(6): k.box(cx-.83+i*.22,cy-Y-.62,Z+.83,.04,1.0,.05,c=0x4b4e52,m='fosco')
    for x in(-.56,.56): k.cyl(cx-.28+x,cy-Y-1.06,Z+.4,.03,.78,'z',8,c=0xb9bcbe,m='metal')
    k.box(cx-.28,cy-Y-.10,Z+.36,.8,.03,.7,c=0x2b3b44,m='janela'); 
    for x in(-.4,-.13,.13,.4): k.box(cx-.28+x,cy-Y-.12,Z+.36,.02,.02,.7,c=0xd9dcde,m='metal')
    k.box(cx+.9,cy+.3,Z+H+.35,.8,.5,.66,.01,1,c=B,m='tinta1'); 
    for i in range(3): k.box(cx-1.4+i*.42,cy-.1,Z+H+.12,.3,.3,.2,.01,1,c=0xb9bcbe,m='metal'); k.cyl(cx-1.4+i*.42,cy-.1,Z+H+.23,.11,.02,'z',14,c=0x26282b,m='fosco')
    ax,ay=2.0,-.35; k.box(ax,ay,Z+.85,1.6,2.0,1.7,.01,1,c=B,m='tinta1'); k.box(ax,ay,Z+1.71,1.5,1.9,.02,c=T,m='fosco')
    for x,y in((-.78,-.98),(.78,-.98),(-.0,-.98),(.78,0),(.78,.95),(-.78,.95)): k.box(ax+x,ay+y,Z+.95,.075,.075,1.95,.008,1,c=A,m='tinta2')
    for f in range(2):
        for x in(-.38,.38): jan(k,ax+x,ay-1.0,Z+.5+f*.72,.44,.28,'y',-1,mold=0x3a3f45,div=2,trav=0,peit=False)
        for y in(-.5,.48): jan(k,ax+.8,ay+y,Z+.5+f*.72,.6,.28,'x',1,mold=0x3a3f45,div=3,trav=0,peit=False)
    for i,(x,y) in enumerate(((-2.6,-1.3),(-1.9,-1.5),(.3,-1.45))): pessoa(k,x,y,Z,i*1.9)
    return k
def predio():
    k=Kit('predio'); G=0x8c8f92; R=0xc62a2c; S=1.35; base(k,3.3,3.3,.06,0x6a6c6e); Z=.06; n=8; f=.78; H=n*f
    k.box(0,0,Z+H/2+.35,2*S-.3,2*S-.3,H-.7,c=0x23303a,m='fosco'); k.box(0,0,Z+H,2*S,2*S,.12,.01,1,c=G,m='tinta1')
    for i in range(1,n):
        z=Z+i*f; k.box(0,0,z,2*S,2*S,.30,.008,1,c=G,m='tinta1'); 
        for s in(-1,1):
            for j in range(9): x=-S+.08+j*(2*S-.16)/8; k.box(x,s*(S-.02),z+.39,.07,.07,.5,c=G,m='tinta1'); k.box(s*(S-.02),x,z+.39,.07,.07,.5,c=G,m='tinta1')
            for j in range(8):
                x=-S+.08+(j+.5)*(2*S-.16)/8
                k.box(x,s*(S-.06),z+.39,.27,.02,.48,c=0x2b3b44,m='janela'); k.box(s*(S-.06),x,z+.39,.02,.27,.48,c=0x2b3b44,m='janela')
    for s in(-1,1):
        for t in(-1,1): k.box(s*(S-.1),t*(S-.1),Z+.32,.16,.16,.66,.008,1,c=G,m='tinta1')
        k.box(s*(S-.1),0,Z+.32,.16,.16,.66,.008,1,c=G,m='tinta1')
    for x in(-.42,.42): k.box(x,-S-.02,Z+H/2-.1,.13,.16,H+.05,.01,1,c=R,m='tinta2')
    for i in range(1,n+1): k.box(0,-S-.03,Z+i*f-.05,.86,.16,.26,.01,1,c=R,m='tinta2')
    k.box(0,-.9,Z+.33,1.2,.03,.64,c=0x2b3b44,m='janela'); k.box(0,.1,Z+.33,1.9,1.9,.66,c=0x5a5d60,m='fosco')
    for q in(-1,1): k.box(0,q*(S-.03),Z+H+.13,2*S,.07,.2,.006,1,c=G,m='tinta1'); k.box(q*(S-.03),0,Z+H+.13,.07,2*S,.2,.006,1,c=G,m='tinta1')
    k.cyl(-.1,.1,Z+H+.22,.75,.34,'z',28,c=0x4b4e52,m='fosco'); k.cyl(-.1,.1,Z+H+.44,1.05,.09,'z',34,.02,c=0x2d6ea6,m='brilho'); 
    for a,b,c in((1.0,.93,0xf1c232),(.62,.56,0xf4f4f0)): k.cyl(-.1,.1,Z+H+.489,a,.004,'z',36,c=c,m='fosco'); k.cyl(-.1,.1,Z+H+.492,b,.004,'z',36,c=0x2d6ea6,m='brilho')
    for x in(-.17,.17): k.box(-.1+x,.1,Z+H+.497,.07,.5,.004,c=0xf4f4f0,m='fosco')
    k.box(-.1,.1,Z+H+.497,.3,.07,.004,c=0xf4f4f0,m='fosco')
    for x in(.75,1.05): k.box(x,-.95,Z+H+.17,.24,.4,.22,.01,1,c=0x2e6b4f,m='fosco'); k.cyl(x,-.95,Z+H+.29,.09,.02,'z',14,c=0x1c1c1c,m='fosco')
    k.tubo([(-1.15,-1.1,Z+H+.1),(-1.15,-1.1,Z+H+.9)],.02,6,c=0xf1a51f,m='brilho'); k.tubo([(-1.15,-1.1,Z+H+.9),(-.6,-1.0,Z+H+.78)],.018,6,c=0xf1a51f,m='brilho')
    for s in(-1,1): k.box(s*1.45,-1.2,Z+.1,.2,.5,.16,.01,1,c=0x8a867e,m='fosco'); 
    pessoa(k,.6,-1.5,Z,1); pessoa(k,-.8,-1.52,Z,4); return k
def posto():
    k=Kit('posto'); V=0xc8211f; B=0xf4efe2; base(k,4.7,3.9,.06,0x6f7276); Z=.06
    for i in range(4): 
        for j in range(3): k.box(-1.72+i*1.15,-1.25+j*1.25,Z+.001,1.12,1.22,.006,c=rr.choice((0x686b6f,0x74777b,0x6e7175)),m='fosco')
    # loja com interior aberto
    x0,y0,w,d,h=-1.15,1.05,2.0,1.3,1.05
    k.box(x0,y0+d/2,Z+h/2,w,.06,h,c=B,m='tinta1'); k.box(x0-w/2,y0,Z+h/2,.06,d,h,c=B,m='tinta1'); k.box(x0+w/2,y0,Z+h/2,.06,d,h,c=B,m='tinta1'); k.box(x0,y0,Z+.01,w,d,.02,c=0xd8d2c4,m='fosco'); k.box(x0,y0,Z+h+.02,w+.1,d+.1,.06,.01,1,c=0xd7d2c6,m='fosco')
    k.box(x0,y0-d/2,Z+.95,w,.08,.22,.008,1,c=B,m='tinta1'); k.box(x0,y0-d/2-.045,Z+.95,w+.02,.012,.07,c=V,m='tinta2')
    for x in(-w/2+.05,-.35,.12,w/2-.05): k.box(x0+x,y0-d/2,Z+.42,.05,.05,.84,c=0xd9dcde,m='metal')
    k.box(x0-.68,y0-d/2,Z+.12,.6,.05,.24,c=B,m='tinta1'); k.box(x0+.54,y0-d/2,Z+.12,.78,.05,.24,c=B,m='tinta1')
    for i in range(3):
        for t in range(3): k.box(x0-.62+i*.42,y0+.12,Z+.14+t*.17,.32,.18,.02,c=0xe8e4d8,m='fosco'); [k.box(x0-.62+i*.42-.12+q*.08,y0+.12,Z+.20+t*.17,.05,.12,.08,c=rr.choice((V,0xf2b92b,0x2f6fae,0x3a8a4c,0xe87a2a)),m='brilho') for q in range(4)]
        k.box(x0-.62+i*.42,y0+.22,Z+.34,.34,.02,.62,c=0xcfcabb,m='fosco')
    k.box(x0+.72,y0-.05,Z+.17,.3,.6,.34,.01,1,c=0x9a5a34,m='fosco'); pessoa(k,x0+.72,y0+.38,Z,0); k.box(x0,y0+.1,Z+h-.03,1.2,.5,.012,c=0xfff4da,m='luz')
    # cobertura
    cx,cy=.75,-.55
    for x in(-1.15,1.15): k.box(cx+x,cy,Z+1.0,.14,.14,2.0,.01,1,c=B,m='tinta1')
    k.box(cx,cy,Z+2.02,3.1,2.4,.08,.01,1,c=0xe8e4da,m='fosco'); 
    for q in(-1,1): k.box(cx,cy+q*1.2,Z+2.10,3.14,.06,.24,.01,1,c=V,m='tinta2'); k.box(cx+q*1.55,cy,Z+2.10,.06,2.44,.24,.01,1,c=V,m='tinta2')
    k.box(cx,cy,Z+2.08,3.0,2.3,.03,c=0x5c5f63,m='fosco')
    for x in(-.9,0,.9):
        for y in(-.55,.55): k.box(cx+x,cy+y,Z+1.976,.34,.16,.012,c=0xfff4da,m='luz')
    for x in(-1.15,0,1.15): k.box(cx+x,cy,Z+.05,.62,.5,.1,.02,1,c=0x9a9a96,m='fosco')
    for x in(-.0,):
        k.box(cx+x,cy,Z+.45,.30,.26,.72,.02,1,c=0xd9dcde,m='brilho'); k.box(cx+x,cy,Z+.86,.36,.32,.14,.015,1,c=V,m='tinta2'); 
        for s in(-1,1): k.box(cx+x,cy+s*.133,Z+.62,.2,.012,.14,c=0x10202a,m='vidro'); k.tubo([(cx+.12,cy+s*.14,Z+.55),(cx+.22,cy+s*.2,Z+.3),(cx+.17,cy+s*.17,Z+.45)],.012,5,c=0x111111,m='fosco')
    k.box(2.1,1.4,Z+.9,.1,.1,1.8,.01,1,c=0xd9dcde,m='metal'); k.box(2.1,1.4,Z+1.95,.5,.1,.62,.012,1,c=V,m='tinta2'); k.box(2.1,1.34,Z+1.85,.42,.012,.3,c=0xfff4da,m='luz')
    k.box(-2.1,-.3,Z+.08,.3,.8,.14,.02,1,c=0x9a9a96,m='fosco'); 
    for i in range(5): k.esfera(-2.1,-.55+i*.13,Z+.2,.1,v=8,h=5,c=rr.choice((0x4c8a34,0x5c9a3c,0x3f7a30)),m='fosco')
    pessoa(k,1.2,-.9,Z,2); return k
def metalico():
    k=Kit('metalico'); A=0xb3b9bd; k.cyl(0,0,.05,1.25,.1,'z',32,.01,c=0x3a3c3f,m='fosco'); R,H=1.1,1.75; n=48
    g=[]
    for i in range(56): z=.1+H*i/55; r=R+(.012 if i%2 else -.004); g.append([(r*math.cos(2*PI*j/n),r*math.sin(2*PI*j/n),z) for j in range(n)])
    k.malha(g,True,c=A,m='metal'); k.cyl(0,0,.1+H+.30,R+.05,.6,'z',36,c=0xa4abb0,m='metal',r2=.17,tampa=True); k.cyl(0,0,.1+H,R+.05,.03,'z',36,c=0x9299a0,m='metal')
    for i in range(18): a=2*PI*i/18; k.tubo([(math.cos(a)*(R+.05),math.sin(a)*(R+.05),.1+H+.02),(math.cos(a)*.18,math.sin(a)*.18,.1+H+.62)],.012,4,c=0x8d959b,m='metal')
    k.cyl(0,0,.1+H+.66,.16,.14,'z',16,.01,c=0x4a4e53,m='fosco')
    for a in range(6): t=a*PI/3+.3; k.box(math.cos(t)*(R+.02),math.sin(t)*(R+.02),.1+H/2,.05,.05,H,rz=t,c=0x949ba1,m='metal')
    x,y=1.32,.55; k.box(x,y,1.75,.13,.13,3.5,.006,1,c=0x43474c,m='fosco'); k.box(x+.16,y,1.75,.10,.13,3.5,.006,1,c=0x43474c,m='fosco'); k.box(x+.08,y,3.55,.42,.26,.26,.02,1,c=0x4a4e53,m='fosco'); k.box(x+.08,y,.1,.6,.5,.2,.01,1,c=0x3a3c3f,m='fosco')
    for i in range(14): k.box(x+.08,y,.35+i*.23,.3,.02,.02,c=0x5c6167,m='metal')
    k.tubo([(x,y,3.42),(.12,.05,2.66)],.055,8,c=0x5c6167,m='metal',det=False); k.tubo([(.9,.35,2.96),(1.3,.55,2.6)],.015,5,c=0x5c6167,m='metal')
    for t in(-.09,.09): k.tubo([(t+.5,-1.13+.12,.1),(t+.5,-1.13+.12,1.9),(t+.12,-.3,2.5)],.012,5,c=0x8d959b,m='metal')
    for i in range(12): k.tubo([(.41,-1.02,.2+i*.145),(.59,-1.02,.2+i*.145)],.009,4,c=0x8d959b,m='metal')
    pessoa(k,.2,-1.45,0,.3); return k
def silo():
    k=Kit('silo'); C=0xb5b2ab; A=0x1d4f8f; base(k,4.4,3.0,.06,0x8b8882); Z=.06
    for i in range(3):
        for j in range(2): x,y=-.75+i*.86,.55+(j-.5)*.86-.05; k.cyl(x+.35,y,Z+2.8,.43,5.6,'z',28,c=C,m='tinta1'); [k.cyl(x+.35,y,Z+.8+q*1.2,.437,.03,'z',28,c=0x9a978f,m='fosco') for q in range(5)]
    k.box(.45,.5,Z+5.72,2.7,1.75,.1,.01,1,c=C,m='tinta1'); k.box(.5,.5,Z+6.05,2.4,.7,.6,.01,1,c=C,m='tinta1'); k.prisma([(.1,Z+6.35),(.9,Z+6.35),(.5,Z+6.5)],2.5,'yz',.5,c=0x55585c,m='fosco')
    for i in range(6): k.box(-.5+i*.4,.14,Z+6.08,.14,.02,.2,c=0x2b3b44,m='janela')
    tx=-1.35; k.box(tx,.5,Z+3.4,1.05,1.3,6.8,.012,1,c=C,m='tinta1'); 
    for q in range(6): k.box(tx,.5,Z+1.1+q*1.1,1.08,1.33,.03,c=0x9a978f,m='fosco'); [jan(k,tx+x,-.15,Z+.75+q*1.1,.16,.30,'y',-1,mold=0x8d8a82,div=0,trav=1,peit=False) for x in(-.25,.25)]; [jan(k,tx-.525,.5+y,Z+.75+q*1.1,.16,.30,'x',-1,mold=0x8d8a82,div=0,trav=1,peit=False) for y in(-.3,.3)]
    duas(k,tx-.525,tx+.525,.65,Z+6.8,.42,.1,cores=(0x5a5d61,0x4f5256,0x666a6e),cy=.5); 
    for x in(tx-.51,tx+.51): k.prisma([(-.15,Z+6.8),(1.15,Z+6.8),(.5,Z+7.2)],.03,'yz',x,c=C,m='tinta1')
    # carregador azul
    cx,cy=.95,-.75
    for x in(-.75,.75):
        for y in(-.48,.48): k.box(cx+x,cy+y,Z+.75,.1,.1,1.5,.008,1,c=A,m='tinta2')
        k.box(cx+x,cy,Z+1.0,.05,.95,.9,.006,1,c=A,m='tinta2')
    k.box(cx,cy,Z+1.62,1.7,1.12,.28,.03,1,c=A,m='tinta2'); k.box(cx,cy,Z+2.05,1.0,.95,.6,.02,1,c=A,m='tinta2'); 
    for i in range(7): k.box(cx,cy-.56,Z+1.55-.0,.03,.01,.01,c=A,m='tinta2'); k.box(cx-.8+i*.266,cy-.565,Z+1.62,.04,.02,.28,c=A,m='tinta2')
    for x in(-.4,.4): k.tubo([(cx+x,cy-.45,Z+1.5),(cx+x,cy-.75,Z+1.25)],.05,7,c=0xf1b51f,m='brilho',det=False); k.cyl(cx+x,cy,Z+1.4,.12,.25,'z',12,c=0xf1b51f,m='brilho',r2=.18)
    G=0x2f7a4a; k.box(.15,-.42,Z+2.5,.16,.16,5.0,.006,1,c=G,m='brilho'); k.tubo([(.15,-.42,Z+3.4),(cx-.2,cy,Z+2.35)],.08,8,c=G,m='brilho',det=False); k.box(.15,-.42,Z+5.05,.34,.3,.3,.02,1,c=G,m='brilho')
    for i in range(10): k.box(.15,-.52,Z+.5+i*.46,.24,.03,.03,c=G,m='brilho')
    pessoa(k,-.2,-1.2,Z,1); pessoa(k,2.0,-1.1,Z,4); return k
def cimenteiro():
    k=Kit('cimenteiro'); C=0x8b8d8f; Y=0xf0b41c; E=0x4a4d51; base(k,5.0,3.4,.05,0x7d7a74); Z=.05
    cx,cy=-1.1,.75; k.box(cx,cy,Z+.55,1.5,1.5,1.1,.012,1,c=C,m='tinta1'); 
    for s in(-1,1): 
        for q in range(3): k.cyl(cx+s*.36,cy-.0+(q-1)*.0+.18*s*0,Z+2.9,.36,3.8,'z',26,c=C,m='tinta1') if q==0 else None
    k.box(cx,cy-.28,Z+3.05,.5,.5,4.1,.01,1,c=0x7d7f82,m='tinta1'); k.box(cx,cy-.28,Z+5.28,.62,.62,.5,.01,1,c=C,m='tinta1'); duas(k,cx-.3,cx+.3,.31,Z+5.5,.2,.06,cores=(0x4a4d51,0x53565a),cy=cy-.28)
    for i in range(5): jan(k,cx,cy-.53,Z+1.5+i*.75,.14,.24,'y',-1,mold=0x5c5f63,div=0,trav=0,peit=False); 
    for i in range(6): k.box(cx,cy-.545,Z+1.2+i*.7,.52,.02,.03,c=0x5c5f63,m='fosco')
    for x in(-.4,.4): porta(k,cx+x,cy-.75,Z,.32,.6,'y',-1,cor=0x3a3c3f,mold=0x6a6c6e); k.box(cx+x,cy-.76,Z+.88,.32,.02,.14,c=0x2b3b44,m='janela')
    def tremonha(x,y,z,s=1):
        k.prisma([(x-.5,z+.62),(x+.5,z+.62),(x+.5,z+.36),(x+.16,z),(x-.16,z),(x-.5,z+.36)],.72*s,'xz',y,.01,c=E,m='brilho')
        for t in(-1,1): k.box(x,y+t*.38,z+.6,1.06,.05,.06,.006,1,c=E,m='brilho'); k.box(x+t*.5,y,z+.6,.05,.8,.06,.006,1,c=E,m='brilho')
        for i in range(5): 
            for t in(-1,1): k.box(x-.4+i*.2,y+t*.37,z+.47,.03,.03,.24,c=E,m='brilho')
        k.box(x,y,z+.55,.92,.66,.06,c=0xa79f90,m='fosco')
    # vagonete e trilho amarelo
    for s in(-1,1): k.box(-1.0,-.85+s*.22,Z+.36,2.6,.06,.07,.006,1,c=Y,m='tinta2')
    for i in range(7): k.box(-2.2+i*.4,-.85,Z+.32,.05,.52,.04,c=Y,m='tinta2')
    for x in(-2.1,-1,.15): k.box(x,-.85,Z+.15,.08,.4,.3,c=Y,m='tinta2')
    tremonha(-1.55,-.85,Z+.52)
    for x in(-1.8,-1.3):
        for s in(-1,1): k.cyl(x,-.85+s*.22,Z+.47,.09,.04,'y',14,c=0x2a2b2d,m='metal')
    # torre com tremonha
    tx,ty=1.55,-.35
    for a in(-1,1):
        for b in(-1,1): k.box(tx+a*.52,ty+b*.42,Z+.85,.09,.09,1.7,.006,1,c=E,m='brilho')
        for i in range(3): z=Z+.1+i*.52; k.tubo([(tx-.52,ty+a*.42,z),(tx+.52,ty+a*.42,z+.5)],.022,5,c=E,m='brilho',det=False); k.tubo([(tx+.52,ty+a*.42,z),(tx-.52,ty+a*.42,z+.5)],.022,5,c=E,m='brilho',det=False); k.tubo([(tx+a*.52,ty-.42,z),(tx+a*.52,ty+.42,z+.5)],.022,5,c=E,m='brilho',det=False)
    k.box(tx,ty,Z+1.73,1.55,1.3,.07,.008,1,c=Y,m='tinta2'); 
    for a in(-1,1): 
        for z in(1.9,2.05): k.tubo([(tx-.76,ty+a*.63,Z+z),(tx+.76,ty+a*.63,Z+z)],.012,5,c=Y,m='tinta2')
        for i in range(6): k.tubo([(tx-.76+i*.304,ty+a*.63,Z+1.75),(tx-.76+i*.304,ty+a*.63,Z+2.05)],.012,5,c=Y,m='tinta2')
    tremonha(tx,ty,Z+1.80)
    k.box(.35,.0,Z+1.55,2.6,.12,.12,.008,1,ry=-.22,c=Y,m='tinta2'); k.box(.35,.25,Z+1.55,2.6,.12,.12,.008,1,ry=-.22,c=Y,m='tinta2'); k.box(.35,.125,Z+1.6,2.6,.2,.02,ry=-.22,c=0x2a2a2a,m='fosco'); k.box(.3,.12,Z+.65,.08,.36,1.3,c=Y,m='tinta2')
    pessoa(k,.6,-1.2,Z,2); pessoa(k,2.2,.9,Z,1); return k
def mineradora():
    k=Kit('mineradora'); C=0xb6aeb2; P=0x2a2b2e; tl=(0x34363a,0x2c2e32,0x3c3f44); base(k,5.2,3.2,.05,0x7a7268); Z=.05
    k.box(-.35,.35,Z+1.3,3.0,1.7,2.6,.01,1,c=C,m='tinta1'); 
    for x in(-1.85,1.15): k.prisma([(-.5,Z+2.6),(1.2,Z+2.6),(.35,Z+3.25)],.05,'yz',x,c=C,m='tinta1')
    duas(k,-1.85,1.15,.85,Z+2.6,.65,.12,cores=tl,cy=.35)
    for i in range(4):
        for z in(.7,1.35,2.0): jan(k,-1.5+i*.75,-.5,Z+z,.18,.26,'y',-1,mold=0x8a8387,div=1,trav=0,peit=False) if not(i==3 and z<1.9) else None
        jan(k,-1.5+i*.75,1.2,Z+1.6,.18,.26,'y',1,mold=0x8a8387,div=1,trav=0,peit=False)
    for z in(.65,1.3,1.95): k.box(-.35,-.505,Z+z-.2+.0,3.0,.012,.012,c=0x8a8387,m='fosco')
    k.box(-1.86,.1,Z+.42,.03,.5,.8,c=0x1a1a1b,m='fosco'); k.box(-1.0,-.505,Z+.4,.5,.03,.78,c=0x1a1a1b,m='fosco')
    # galpão lateral inclinado
    a,b=.35,1.95; k.prisma([(-1.35,Z),(-.5,Z),(-.5,Z+2.0),(-1.35,Z+1.1)],.05,'yz',b,c=C,m='tinta1'); k.prisma([(-1.35,Z),(-.5,Z),(-.5,Z+2.0),(-1.35,Z+1.1)],.05,'yz',a,c=C,m='tinta1'); telhas(k,(a-.1,-1.5,Z+.98),(b+.1,-1.5,Z+.98),(b+.1,-.5,Z+2.05),(a-.1,-.5,Z+2.05),cores=tl); k.box((a+b)/2,-1.0,Z+1.49,b-a+.2,1.46,.03,rx=.819,c=P,m='fosco')
    k.box(1.55,.35,Z+1.0,.8,1.5,2.0,.01,1,c=C,m='tinta1'); telhas(k,(2.05,-.45,Z+1.98),(2.05,1.15,Z+1.98),(1.15,1.15,Z+2.35),(1.15,-.45,Z+2.35),cores=tl)
    # esteira em treliça
    x0,x1,y=-2.6,-1.75,.35; 
    for s in(-1,1):
        k.box(-2.95,y+s*.13,Z+2.18,2.3,.04,.04,ry=-.0,c=P,m='brilho'); k.box(-2.95,y+s*.13,Z+2.42,2.3,.04,.04,c=P,m='brilho')
        for i in range(8): x=-4.05+i*.285; k.tubo([(x,y+s*.13,Z+2.18),(x+.14,y+s*.13,Z+2.42),(x+.285,y+s*.13,Z+2.18)],.014,4,c=P,m='brilho')
    k.box(-2.95,y,Z+2.44,2.35,.2,.02,c=0x3a3a3c,m='fosco'); k.box(-1.87,.35,Z+2.32,.03,.4,.44,c=0x111111,m='fosco')
    for s in(-1,1): k.tubo([(-3.45,y+s*.32,Z-.05),(-3.45,y+s*.13,Z+2.18)],.03,6,c=P,m='brilho',det=False); 
    for i in range(5): z=.2+i*.4; w=.32-.19*(z/2.2); k.tubo([(-3.45,y-w,Z+z),(-3.45,y+w-.03,Z+z+.36)],.016,5,c=P,m='brilho'); k.tubo([(-3.45,y+w,Z+z),(-3.45,y-w+.03,Z+z+.36)],.016,5,c=P,m='brilho')
    g=random.Random(4)
    for i in range(70): a=g.uniform(0,6.28); d=g.uniform(0,.62); e=g.uniform(.05,.12); k.box(-3.95+math.cos(a)*d*.8,y+math.sin(a)*d,.03+max(0,.42-d*.62),e,e,e*.8,rx=a,ry=d*3,c=g.choice((0x3a3533,0x4a433f,0x2a2726,0x5a504a)),m='fosco')
    pessoa(k,.0,-1.0,Z,1); return k
def moderna():
    k=Kit('moderna'); B=0xeeebe6; G=0x9a9794; A=0x5fa3bd; k.prisma([(-2.05,-1.1),(-1.7,-1.4),(2.05,-1.4),(2.05,1.4),(-2.05,1.4)],.06,'xy',0,.01,c=0x8f8c88,m='fosco'); Z=.06
    k.box(-.6,.25,Z+.6,2.5,2.0,1.2,.01,1,c=B,m='tinta1'); k.box(-.6,.25,Z+1.24,2.62,2.12,.12,.01,1,c=B,m='tinta1'); k.box(-.6,.25,Z+1.306,2.5,2.0,.012,c=0xb9b5b0,m='fosco'); k.box(-.6,.25,Z+.92,2.56,2.06,.05,c=G,m='fosco')
    k.box(1.0,.7,Z+.72,1.1,1.1,1.44,.01,1,c=A,m='tinta2'); k.box(1.0,.7,Z+1.47,1.16,1.16,.05,.008,1,c=B,m='tinta1'); jan(k,.72,.15,Z+1.12,.34,.2,'y',-1,mold=0x4a4d50,div=1,trav=0,peit=False)
    k.box(.7,-.55,Z+1.02,2.6,1.35,.10,.01,1,c=0xd6d3ce,m='fosco'); k.box(.7,-1.215,Z+1.02,2.64,.03,.15,c=B,m='tinta1')
    for x in(1.85,): k.cyl(x,-1.05,Z+.5,.035,.98,'z',10,c=0xd9dcde,m='metal'); k.cyl(x,-.1,Z+.5,.035,.98,'z',10,c=0xd9dcde,m='metal')
    for i in range(4): jan(k,.05-.17*i-.05,-.75,Z+.58,.09,.52,'y',-1,mold=0x4a4d50,div=0,trav=0,peit=False)
    porta(k,.42,-.75,Z,.34,.8,'y',-1,cor=0x6a4a33,mold=0x4a4d50); jan(k,-1.85,-.1,Z+.52,.62,.5,'x',-1,mold=0x4a4d50,div=1,trav=0,peit=False); jan(k,-1.3,-.75,Z+.55,.5,.46,'y',-1,mold=0x4a4d50,div=1,trav=0,peit=False); jan(k,-.6,1.25,Z+.6,1.4,.5,'y',1,mold=0x4a4d50,div=3,trav=0,peit=False)
    for x,y in((-1.2,.5),(-.6,.6),(-.1,.3)): k.box(x,y,Z+1.38,.34,.3,.16,.01,1,c=0xa9a5a0,m='fosco'); k.cyl(x,y,Z+1.465,.1,.01,'z',14,c=0x222222,m='fosco')
    for i in range(5): k.box(.3+i*.38,-1.2,Z+.006,.34,.34,.012,c=0xa9a6a1,m='fosco')
    for i in range(7): k.esfera(-1.85+i*.2,-1.0,Z+.08,.11,v=8,h=5,c=rr.choice((0x4c8a34,0x5c9a3c,0x3f7a30)),m='fosco')
    pessoa(k,.9,-1.0,Z,5.4); return k
def combustivel():
    k=Kit('combustivel'); P=0x2b2d30; k.box(0,0,.06,2.7,2.0,.12,.012,1,c=0x55524d,m='fosco')
    for q in(-1,1): k.box(0,q*.96,.16,2.7,.08,.12,.008,1,c=0x605d58,m='fosco'); k.box(q*1.31,0,.16,.08,2.0,.12,.008,1,c=0x605d58,m='fosco')
    for s in(-1,1):
        y=s*.42; n=26; per=[(-1.12,0),(-1.10,.2),(-1.02,.32),(-.9,.38),(.9,.38),(1.02,.32),(1.10,.2),(1.12,0)]
        k.malha([[(x,y+r*math.cos(2*PI*j/n),.72+r*math.sin(2*PI*j/n)) for j in range(n)] for x,r in per],True,c=P,m='tinta1')
        for x in(-.6,0,.6): k.cyl(x,y,.72,.388,.03,'x',n,c=0x222427,m='fosco')
        for x in(-.65,.65): k.prisma([(y-.36,.12),(y+.36,.12),(y+.37,.62),(y+.2,.42),(y-.2,.42),(y-.37,.62)],.16,'yz',x,.006,c=P,m='tinta1')
        k.cyl(0,y,1.12,.1,.08,'z',16,.01,c=0x3a3d41,m='fosco')
    k.tubo([(-.5,-.42,1.14),(-.5,.42,1.14)],.03,7,c=0x43474c,m='metal',det=False); k.box(0,0,1.16,.9,.36,.025,c=0x3a3d41,m='metal')
    k.tubo([(-1.1,-.42,.45),(-1.32,-.42,.45),(-1.42,-.42,.36),(-1.42,-.42,.2)],.04,8,c=0xc3c7ca,m='metal',det=False); k.cyl(-1.26,-.42,.58,.09,.02,'z',14,c=0xc8211f,m='brilho'); k.cyl(-1.26,-.42,.52,.015,.12,'z',6,c=0xc3c7ca,m='metal')
    for t in(-.1,.1): k.tubo([(.3+t,-.82,.12),(.3+t,-.82,.8),(.3+t,-.55,1.14)],.012,5,c=0x6a6e73,m='metal')
    for i in range(6): k.tubo([(.2,-.82,.2+i*.12),(.4,-.82,.2+i*.12)],.009,4,c=0x6a6e73,m='metal')
    k.box(.9,-.81,.66,.26,.012,.26,ry=PI/4,c=0xc8231f,m='tinta2'); return k
def subestacao():
    k=Kit('subestacao'); C=0x5a5e63; base(k,3.0,3.0,.06,0xb7b3a4); Z=.06; k.box(0,0,Z+.01,1.9,1.5,.03,c=0x77746c,m='fosco')
    g=random.Random(2)
    for i in range(160): k.box(g.uniform(-.9,.9),g.uniform(-.7,.7),Z+.035,.05,.05,.04,rz=g.uniform(0,3),rx=g.uniform(0,3),c=g.choice((0x8a867e,0x6a675f,0x9a968e)),m='fosco',det=True)
    for x in(-1.35,1.35):
        for y in(-1.25,1.25):
            h=2.4 if y>0 else 1.5; 
            for a in(-1,1): k.box(x+a*.05,y,Z+h/2,.03,.08,h,c=C,m='metal')
            for i in range(int(h/.16)): k.box(x,y,Z+.1+i*.16,.10,.05,.02,rz=0,ry=.6 if i%2 else -.6,c=C,m='metal')
    for z,y in((2.4,1.25),(1.5,1.25),(1.5,-1.25)): k.box(0,y,Z+z,2.8,.09,.09,.006,1,c=C,m='metal')
    for x in(-1.35,1.35): k.box(x,0,Z+1.5,.09,2.5,.09,.006,1,c=C,m='metal')
    k.box(0,1.25,Z+1.95,2.8,.05,.05,c=C,m='metal')
    def isol(x,y,z,n=5,h=.05):
        for i in range(n): k.cyl(x,y,z+i*h,.042,h*.45,'z',10,c=0xa8361f,m='brilho'); 
        k.cyl(x,y,z+n*h/2,.018,n*h,'z',6,c=0xa8361f,m='brilho')
    for x in(-.42,.5):
        k.box(x,0,Z+.42,.62,.5,.6,.02,1,c=0x50555a,m='tinta1'); k.box(x,0,Z+.75,.68,.56,.06,.01,1,c=0x50555a,m='tinta1')
        for i in range(8):
            for s in(-1,1): k.box(x-.26+i*.075,s*.33,Z+.42,.018,.16,.5,c=0x474c51,m='tinta1')
        for q in(-.2,0,.2): isol(x+q,0,Z+.78); k.tubo([(x+q,0,Z+1.05),(x+q*1.6,.4,Z+1.32),(q*3.2,1.2,Z+1.45)],.007,4,c=0x8a4a2a,m='metal')
    for q in(-.64,0,.64):
        isol(q,1.25,Z+2.10); k.tubo([(q,1.25,Z+2.1),(q+.05,.9,Z+1.75),(q,.2,Z+1.6),(q,-1.2,Z+1.55)],.007,4,c=0x8a4a2a,m='metal')
    for i in range(9):
        for s in(-1,1): k.box(-1.44+i*.36,s*1.46,Z+.2,.02,.02,.4,c=0x8d9298,m='metal'); k.box(s*1.46,-1.44+i*.36,Z+.2,.02,.02,.4,c=0x8d9298,m='metal')
    for z in(.12,.25,.38):
        for s in(-1,1): k.box(0,s*1.46,Z+z,2.9,.008,.008,c=0x8d9298,m='metal'); k.box(s*1.46,0,Z+z,.008,2.9,.008,c=0x8d9298,m='metal')
    k.box(0,-1.475,Z+.27,.2,.012,.16,c=0xf2c327,m='brilho'); return k
def casa():
    k=Kit('casa'); C=0xe9c57a; X,Y=1.05,.78; Z=.08; k.box(0,0,.04,2.3,1.75,.08,.01,1,c=0x9a9388,m='fosco'); k.box(0,0,Z+.5,2*X,2*Y,1.0,.008,1,c=C,m='tinta1'); k.box(0,0,Z+.08,2*X+.03,2*Y+.03,.16,.006,1,c=0xffffff,m='tinta2')
    for t in(-1,1): k.prisma([(-Y,Z+1.0),(Y,Z+1.0),(0,Z+1.46)],.04,'yz',t*(X-.02),c=C,m='tinta1')
    duas(k,-X,X,Y,Z+1.0,.46,.12); W=0xf4efe2
    for s in(-1,1):
        porta(k,.05,s*Y,Z,.32,.78,'y',s,cor=0x3a6a58,mold=W)
        for x in(-.62,.68):
            jan(k,x,s*Y,Z+.56,.3,.42,'y',s,mold=W)
            for t in(-1,1): k.box(x+t*.26,s*(Y+.012),Z+.56,.15,.022,.46,.004,1,c=0x3a6a58,m='fosco'); 
    for t in(-1,1): jan(k,t*X,0,Z+.58,.34,.42,'x',t,mold=W)
    k.box(.6,.3,Z+1.5,.2,.2,.5,.008,1,c=0xa8583a,m='fosco'); k.box(.6,.3,Z+1.76,.26,.26,.05,.008,1,c=0x8a452c,m='fosco'); 
    k.box(.05,-Y-.14,Z-.02,.5,.26,.06,.01,1,c=0xb5aea2,m='fosco')
    for i in range(5): k.esfera(-.98+i*.13,-Y-.1,Z+.06,.075,v=7,h=5,c=rr.choice((0x4c8a34,0x5c9a3c,0xd34f6a)),m='fosco')
    k.tubo([(-X-.02,-Y,Z+.96),(-X-.02,-Y,Z)],.014,5,c=0xd9dcde,m='fosco'); return k
def caixa():
    k=Kit('caixa'); M=0x6a4630; A=0x8c5236; S=.55
    for a in(-1,1):
        for b in(-1,1): k.box(a*S,b*S,1.05,.11,.11,2.1,.01,1,c=M,m='fosco'); k.box(a*S,b*S,.06,.24,.24,.12,.01,1,c=0x9a968c,m='fosco')
        for i in range(2):
            z=.12+i*1.0; k.tubo([(-S,a*S,z),(S,a*S,z+.95)],.024,5,c=M,m='fosco',det=False); k.tubo([(S,a*S,z),(-S,a*S,z+.95)],.024,5,c=M,m='fosco',det=False); k.tubo([(a*S,-S,z),(a*S,S,z+.95)],.024,5,c=M,m='fosco',det=False); k.tubo([(a*S,S,z),(a*S,-S,z+.95)],.024,5,c=M,m='fosco',det=False)
            k.box(0,a*S,z+.97,2*S,.06,.08,c=M,m='fosco'); k.box(a*S,0,z+.97,.06,2*S,.08,c=M,m='fosco')
    for i in range(12): k.box(-.8+i*.1455,0,2.14,.125,1.72,.05,.004,1,c=rr.choice((M,0x755038,0x5f3e2a)),m='fosco')
    n=30
    for i in range(n): a=2*PI*i/n; k.box(math.cos(a)*.72,math.sin(a)*.72,2.77,.03,.146,1.2,rz=a,c=rr.choice((A,0x7f4a30,0x985b3d,0x86502f)),m='tinta1')
    k.cyl(0,0,2.76,.71,1.18,'z',n,c=0x5a3422,m='tinta1')
    for z in(2.28,2.55,2.85,3.2): k.cyl(0,0,z,.752,.035,'z',n,c=0x3a3c40,m='metal',tampa=False)
    k.cyl(0,0,3.6,.86,.5,'z',n,c=0x55606a,m='tinta2',r2=.05); k.esfera(0,0,3.87,.06,c=0x55606a,m='tinta2'); k.cyl(0,0,1.1,.06,2.0,'z',10,c=0x3a3c40,m='metal')
    for t in(-.09,.09): k.tubo([(t,-.84,.05),(t,-.80,3.4)],.012,5,c=0x3a3c40,m='metal')
    for i in range(18): k.tubo([(-.09,-.835,.2+i*.18),(.09,-.835,.2+i*.18)],.009,4,c=0x3a3c40,m='metal')
    k.tubo([(.6,-.3,2.25),(1.0,-.5,2.1),(1.15,-.57,1.75)],.045,8,c=0x3a3c40,m='metal',det=False) if False else None
    return k
def cerca():
    k=Kit('cerca'); r=random.Random(3)
    for i in range(5): k.box(-1.3+i*.65,0,.31,.07,.07,.62,.01,1,c=0xd9d3c4,m='tinta1',top=.6)
    for z in(.18,.33,.48): k.box(0,.035,z,2.62,.028,.055,.005,1,rz=0,c=r.choice((0xe4dfd1,0xd5cfc0)),m='tinta1')
    return k
def sinal():
    k=Kit('sinal'); P=0x232528; k.box(0,0,.1,.3,.3,.2,.02,1,c=0x9a968c,m='fosco'); k.cyl(0,0,1.0,.03,1.8,'z',10,c=0x8d9298,m='metal'); k.box(0,0,1.75,.24,.12,.62,.02,1,c=P,m='fosco'); 
    for i,c in enumerate((0x29f694,0x6b5418,0x6b1812)):
        z=1.55+i*.2; k.cyl(0,-.07,z,.068,.03,'y',16,c=0x0c0d0e,m='fosco'); k.cyl(0,-.088,z,.055,.012,'y',16,c=c,m='luz' if i==0 else 'vidro'); k.cyl(0,-.11,z+.03,.075,.09,'y',12,c=P,m='fosco',tampa=False)
    for t in(-.05,.05): k.tubo([(t,.09,.2),(t,.09,1.9)],.008,4,c=0x8d9298,m='metal')
    for i in range(9): k.tubo([(-.05,.09,.35+i*.17),(.05,.09,.35+i*.17)],.006,4,c=0x8d9298,m='metal')
    return k
def armazem():
    """Armazém de tijolo com portas abertas e carga dentro. Doca em -Y (vira +Z na web)."""
    k=Kit('armazem'); T=(0xa14a34,0x924230,0xb25a40,0x8a3d2b); X,y0,y1,H=3.9,-.95,1.75,2.4; t=.12
    k.box(0,.4,.275,7.8,2.7,.55,.01,1,c=0x8d8a83,m='fosco'); k.box(0,-1.37,.275,7.9,.86,.55,.012,1,c=0xa8a39a,m='fosco'); k.box(0,-1.79,.50,7.9,.03,.1,c=0xf2c327,m='fosco')
    Z=.55; vao=[-2.6,0,2.6]; r=random.Random(8)
    def parede(xa,xb,za,zb,y,ax='y'):
        n=max(1,round((zb-za)/(.24 if LEVE else .11))); h=(zb-za)/n
        for i in range(n):
            L=xb-xa; m=max(1,round(L/(.8 if LEVE else .34))); 
            for j in range(m+ (i%2)):
                a=xa+(j-(.5 if i%2 else 0))*L/m; b=a+L/m; a,b=max(a,xa),min(b,xb)
                if b-a<.02: continue
                c=r.choice(T); p=((a+b)/2,y,za+(i+.5)*h); s=(b-a-.012,t,h-.012)
                if ax=='x': p=(y,(a+b)/2,p[2]); s=(t,b-a-.012,h-.012)
                k.box(*p,*s,c=c,m='tinta1')
        q=((xa+xb)/2,y,(za+zb)/2); w=(xb-xa,t-.02,zb-za)
        if ax=='x': q=(y,(xa+xb)/2,(za+zb)/2); w=(t-.02,xb-xa,zb-za)
        k.box(*q,*w,c=0xb9ab96,m='fosco')
    A=[-X]+[v+s*.62 for v in vao for s in(-1,1)]+[X]
    for i in range(0,8,2): parede(A[i],A[i+1],Z,Z+H-.55,y0)
    for v in vao: parede(v-.62,v+.62,Z+1.3,Z+H-.55,y0); k.box(v,y0-.02,Z+1.32,1.36,.18,.09,.01,1,c=0xb7b2a6,m='fosco')
    parede(-X,X,Z,Z+H-.55,y1); parede(y0,y1,Z,Z+H-.55,-X,'x'); parede(y0,y1,Z,Z+H-.55,X,'x')
    k.box(0,.4,Z+.01,7.6,2.5,.02,c=0x8f8b82,m='fosco')
    for i in range(7): x=-3.75+i*1.25; k.box(x,y0-.08,Z+.92,.16,.08,1.84,.006,1,c=0x8a3d2b,m='tinta1') if i%2==0 or True and all(abs(x-v)>.72 for v in vao) else None
    zt=Z+H-.55
    for x in(-X,X): k.prisma([(y0,zt),(y1,zt),((y0+y1)/2,zt+.72)],t,'yz',x,c=0x9a4733,m='tinta1'); k.cyl(x,(y0+y1)/2,zt+.32,.16,t+.05,'x',18,c=0xe3dccb,m='fosco')
    duas(k,-X,X,(y1-y0)/2,zt,.72,.14,cores=(0x7b838a,0x6f777e,0x878f96),cy=(y0+y1)/2)
    for x in(-2,0,2): k.cyl(x,(y0+y1)/2,zt+.85,.13,.3,'z',12,c=0x59616a,m='metal'); k.cyl(x,(y0+y1)/2,zt+1.03,.2,.09,'z',12,c=0x59616a,m='metal',r2=.04)
    for v,dx in zip(vao,(-.95,.0,.95)): k.box(v+(1.0 if v<0 else -1.0 if v>0 else 1.0),y0-.10,Z+.68,.95,.05,1.24,.006,1,c=0x4d5e57,m='tinta2')
    for v in vao: k.tubo([(v-1.4,y0-.13,Z+1.36),(v+1.4,y0-.13,Z+1.36)],.018,6,c=0x33383c,m='metal') 
    for i in range(16):
        x=r.uniform(-3.4,3.4); y=r.uniform(-.2,1.4); e=r.uniform(.24,.38)
        for q in range(r.choice((1,1,2,3))): k.box(x,y,Z+.02+e*(q+.5),e*1.1,e,e*.96,.006,1,c=r.choice((0x9a6b3e,0xb08350,0x7d5430,0xc09a62)),m='fosco'); [k.box(x,y-e/2-.004,Z+.02+e*(q+.5)+w*e*.3,e*1.1,.012,.03,c=0x6a4426,m='fosco') for w in(-1,1)]
    for x,c in((-3.2,0x2f6d8a),(-3.0,0xa8402e),(1.35,0x4a5a3a),(1.6,0x2f6d8a),(3.3,0xa8402e)): k.cyl(x,-1.35,Z+.2,.12,.4,'z',16,.008,c=c,m='brilho'); [k.cyl(x,-1.35,Z+z,.125,.015,'z',16,c=c,m='brilho') for z in(.13,.27)]
    for x in(-1.4,1.0,2.3): k.box(x,-1.35,Z+.04,.5,.42,.08,c=0xa47b4a,m='fosco'); k.box(x,-1.35,Z+.22,.46,.38,.28,.01,1,c=r.choice((0xc9a26a,0xd8cdb4,0x9a6b3e)),m='fosco')
    for v in vao: k.tubo([(v,y0-.05,Z+1.62),(v,y0-.3,Z+1.68),(v,y0-.36,Z+1.60)],.014,5,c=0x26282b,m='metal'); k.cyl(v,y0-.36,Z+1.57,.09,.05,'z',12,c=0x26443a,m='fosco',r2=.03); k.cyl(v,y0-.36,Z+1.54,.045,.02,'z',10,c=0xfff0cc,m='luz')
    pessoa(k,-.6,-1.3,Z,.5); pessoa(k,.4,-1.45,Z,2.4); pessoa(k,3.0,-1.25,Z,4); 
    for y in(-1.0+.35,): 
        for i in range(4): k.box(4.0+.0,-1.4,.07+i*.13-.02,.3-.06*i,.6,.13,c=0x9a968c,m='fosco') if False else None
    return k
def cancela():
    k=Kit('cancela'); k.box(0,0,.08,.34,.34,.16,.02,1,c=0x9a968c,m='fosco'); k.box(0,0,.42,.2,.22,.54,.02,1,c=0x8d9298,m='brilho'); k.cyl(0,.0,1.05,.035,1.9,'z',12,c=0xd9dcde,m='metal')
    for a in(-1,1): k.box(0,-.05,1.92,1.0,.02,.13,.004,1,ry=a*.72,c=0xf4f2ea,m='brilho')
    for a in(-1,1):
        for q in(-.42,.42): k.box(q*math.cos(.72),-.062,1.92-a*q*math.sin(.72),.12,.004,.12,ry=a*.72,c=0xc8211f,m='brilho')
    k.box(0,-.04,1.42,.56,.05,.06,.008,1,c=0x1c1d1f,m='fosco')
    for a in(-1,1): k.cyl(a*.2,-.05,1.42,.11,.02,'y',18,c=0x121315,m='fosco'); k.cyl(a*.2,-.075,1.42,.055,.05,'y',14,c=0x121315,m='fosco',tampa=False)
    k.cyl(0,.0,2.08,.06,.05,'z',14,c=0x8d9298,m='metal'); k.cyl(0,-.135,.62,.07,.05,'y',14,c=0x33383c,m='metal'); return k
def braco():
    k=Kit('braco')
    for i in range(13): k.box(.2+i*.2,0,0,.2,.035,.075-.002*i,c=0xc8211f if i%2 else 0xf4f2ea,m='brilho')
    k.box(-.28,0,0,.36,.05,.10,.01,1,c=0x33383c,m='metal'); k.box(-.42,0,-.02,.16,.12,.2,.015,1,c=0x4a4e53,m='fosco'); k.box(0,0,0,.14,.06,.13,.01,1,c=0x33383c,m='metal')
    for x in(1.0,1.7,2.55): k.cyl(x,0,.05,.022,.03,'z',8,c=0xb01a16,m='brilho')
    return k
def outdoor():
    k=Kit('outdoor'); 
    for x in(-1.1,1.1): k.box(x,0,.95,.09,.09,1.9,.008,1,c=0x4a4e53,m='metal'); k.tubo([(x,.04,1.6),(x,.62,.02)],.025,6,c=0x4a4e53,m='metal',det=False)
    k.box(0,0,1.65,3.3,.08,1.3,.012,1,c=0x1d1813,m='tinta1'); 
    for q in(-1,1): k.box(0,-.02,1.65+q*.65,3.36,.12,.05,.008,1,c=0xf3b51f,m='tinta2'); k.box(q*1.65,-.02,1.65,.05,.12,1.32,.008,1,c=0xf3b51f,m='tinta2')
    k.box(0,-.2,.95,3.0,.3,.03,c=0x4a4e53,m='metal')
    for x in(-1.0,0,1.0): k.tubo([(x,-.04,2.3),(x,-.42,2.42),(x,-.46,2.36)],.014,5,c=0x26282b,m='metal'); k.cyl(x,-.46,2.33,.08,.06,'z',12,c=0x26282b,m='fosco',r2=.03); k.cyl(x,-.46,2.30,.05,.012,'z',10,c=0xfff0cc,m='luz')
    return k
def pponte():
    k=Kit('poste'); poste(k,0,0,1.9); return k
def gente():
    k=Kit('gente'); 
    for i in range(3): pessoa(k,-.3+i*.32,(i%2)*.14,0,i*2.2)
    return k
OBRAS=dict(estacao=estacao,rural=rural,barroca=barroca,matriz=matriz,hospital=hospital,predio=predio,posto=posto,metalico=metalico,silo=silo,cimenteiro=cimenteiro,mineradora=mineradora,moderna=moderna,combustivel=combustivel,subestacao=subestacao,casa=casa,caixa=caixa,cerca=cerca,sinal=sinal,armazem=armazem,cancela=cancela,braco=braco,outdoor=outdoor,poste=pponte,gente=gente)
