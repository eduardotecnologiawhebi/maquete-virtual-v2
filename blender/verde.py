# Vegetação: tronco modelado e folhagem em cartões com normal esférica (copa macia e barata para a web).
from kit import *
UVS={0:(0,.5),1:(.5,.5),2:(0,0),3:(.5,0)}
def mapa(q):
    e=.004
    if isinstance(q,tuple): a,b=q[1]*.125,(q[1]+1)*.125; return [(a+(e if q[1]==0 else 0),.25),(b-(e if q[1]==3 else 0),.25),(b-(e if q[1]==3 else 0),.5-e),(a+(e if q[1]==0 else 0),.5-e)]
    if q in(5,6): return [(.5+e,.75),(1-e,.75),(1-e,1-e),(.5+e,1-e)]
    u,v=UVS[q]; return [(u+e,v+e),(u+.5-e,v+e),(u+.5-e,v+.5-e),(u+e,v+.5-e)]
class Verde(Kit):
    def __init__(s,n): super().__init__(n); s.cart=[]
    def carta(s,p,d,up,w,h,q,cor,centro,pivo=.5,dobra=0):
        """Cartão centrado em p, eixo u=d, eixo v=up. centro: origem da normal esférica."""
        p,d,up=Vector(p),Vector(d).normalized(),Vector(up).normalized(); a=d*w/2; b=up*h; o=p-b*pivo
        s.cart.append(([o-a,o+a,o+a+b,o-a+b],q,cor,Vector(centro)))
    def fechar(s,**k):
        o=super().fechar(**k) if s.l else None
        if not s.cart: return o
        vs=[];fs=[];uv=[];cs=[];ns=[]
        for P,q,cor,ce in s.cart:
            n=len(vs); vs+=[tuple(v) for v in P]; fs.append((n,n+1,n+2,n+3)); uv+=mapa(q)
            c0,c1=cor if isinstance(cor[0],tuple) else (cor,cor); cs+=[c0,c0,c1,c1]
            for x in P:
                d=(x-ce); d.z+=.15; ns.append(d.normalized() if d.length>1e-4 else Vector((0,0,1)))
        me=bpy.data.meshes.new(s.nome+'_f'); me.from_pydata(vs,[],fs); me.materials.append(mats()['folha']); ul=me.uv_layers.new(name='UVMap'); ul.data.foreach_set('uv',[c for t in uv for c in t])
        a=me.color_attributes.new('Cor','FLOAT_COLOR','CORNER'); a.data.foreach_set('color',[x for c in cs for x in (*c,1)]); d=me.attributes.new('det','INT','FACE'); d.data.foreach_set('value',[2]*len(fs))
        me.polygons.foreach_set('use_smooth',[True]*len(fs)); me.update(); me.normals_split_custom_set(ns)
        f=bpy.data.objects.new(s.nome,me); bpy.context.collection.objects.link(f); f['tris']=2*len(fs)
        if o:
            if 'UVMap' not in o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
            t=o['tris']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); f.select_set(True); bpy.context.view_layer.objects.active=f; bpy.ops.object.join(); f=bpy.context.object; f['tris']=t+2*len(fs)
        f.name=s.nome; f.data.name=s.nome; f.data.color_attributes.active_color=f.data.color_attributes['Cor']; return f
def cc(h,f=1): return tuple(min(1,v*f*1.75) for v in lin(h))
def tronco(k,pts,r0,r1,cor,v=7):
    n=len(pts); g=[]
    for i,p in enumerate(pts): r=r0+(r1-r0)*i/(n-1); g.append([(p[0]+r*(1+.12*math.sin(j*2.7+i))*math.cos(2*PI*j/v),p[1]+r*(1+.12*math.sin(j*2.7+i))*math.sin(2*PI*j/v),p[2]) for j in range(v)])
    k.malha(g,True,c=cor,m='fosco')
def copa(k,r,bl,n,tam,cor,cen,ach=.8,luz=(.42,1.12)):
    zs=[b[2]-b[3]*ach for b in bl]+[b[2]+b[3]*ach for b in bl]; z0,z1=min(zs),max(zs)
    for (x,y,z,R) in bl:
        for i in range(n):
            u=(i+.5)/n; ph=math.acos(1-2*u*.93); th=i*2.39996+r.random(); d=Vector((math.sin(ph)*math.cos(th),math.sin(ph)*math.sin(th),math.cos(ph)*ach)); q=r.uniform(.62,.98); p=Vector((x,y,z))+d*R*q
            nrm=(d+Vector((r.uniform(-.55,.55),r.uniform(-.55,.55),r.uniform(-.35,.55)))).normalized(); a=nrm.cross(Vector((0,0,1))); 
            if a.length<.1: a=Vector((1,0,0))
            a.normalize(); b=nrm.cross(a); t=r.uniform(0,6.28); e=a*math.cos(t)+b*math.sin(t); f=nrm.cross(e); h=(p.z-z0)/(z1-z0); l=luz[0]+(luz[1]-luz[0])*(h**.9)*(.55+.45*q); w=tam*R*r.uniform(.85,1.15); k.carta(p,e,f,w,w,0,cc(r.choice(cor),l*r.uniform(.88,1.1)),cen)
def arvore(nome='arvore',sem=1,cor=(0x5d8f35,0x6b9c3b,0x528230,0x7aa845),bl=None,h=1.5,n=15,tam=1.45,tr=0x5d4836,ach=.8):
    k=Verde(nome); r=random.Random(sem); bl=bl or [(0,0,2.55,.85),(.55,.15,2.15,.62),(-.5,.3,2.2,.66),(.1,-.58,2.1,.62),(-.15,.1,3.1,.6)]
    tronco(k,[(0,0,-.05),(.02,.01,.25),(.05,0,.8),(.02,.03,h),(0,0,h+.6)],.13,.05,tr)
    for b in bl[1:4]: k.tubo([(.03,0,h-.35),(b[0]*.5,b[1]*.5,h+.05),(b[0]*.9,b[1]*.9,b[2]-.1)],.035,5,c=tr,m='fosco',det=False)
    copa(k,r,bl,n,tam,cor,(0,0,h+.55),ach); return k
def arvore2(): return arvore('arvore2',5,(0x3f6e2c,0x4a7a32,0x5a8838,0x376327),[(0,0,2.9,.72),(.35,.2,2.35,.66),(-.4,.05,2.45,.62),(.05,-.42,2.2,.6),(.05,.05,3.45,.52),(-.1,.4,2.15,.5)],1.35,13,1.5)
def ipe(): return arvore('ipe',9,(0xf6c516,0xffd633,0xe8ab0a,0xffe25c),[(0,0,2.5,.72),(.62,.1,2.2,.56),(-.58,.25,2.25,.58),(.05,-.62,2.15,.55),(-.1,.55,2.35,.5),(.1,.05,2.95,.5)],1.45,13,1.38,0x6a5a4a,.7)
def pinheiro():
    k=Verde('pinheiro'); r=random.Random(3); tronco(k,[(0,0,-.05),(0,0,.4),(.02,0,2.0),(0,0,3.7)],.11,.02,0x5a3f2c); cor=(0x2f5a33,0x37683a,0x2a4f2e,0x40733f); N=9
    for i in range(N):
        z=.62+i*.36; R0=1.02*(1-i/N)**.85+.14; m=max(4,8-i//2)
        for j in range(m):
            a=2*PI*j/m+i*.7+r.uniform(-.25,.25); zz=z+r.uniform(-.17,.17); R=R0*r.uniform(.78,1.12); d=Vector((math.cos(a),math.sin(a),-.30-r.uniform(-.06,.22))).normalized(); lado=Vector((-math.sin(a),math.cos(a),0)); p=Vector((0,0,z+.10))+d*R*.5; l=.55+.6*i/N; w=R*1.12
            ce=(0,0,z-.5); q=cc(r.choice(cor),l*.62),cc(r.choice(cor),l*1.15)
            v=lado.cross(d).normalized(); 
            # dois cartões em V: ramo caído dos dois lados
            for t in(-1,1): u=(lado*t*.94+Vector((0,0,-.42))).normalized(); o=Vector((0,0,zz+.10)); h=R*.52; P=[o,o+d*R*1.08,o+d*R*1.08+u*h,o+u*h]; k.cart.append(([Vector(x) for x in P],5 if t>0 else 6,(q[1],q[0]),Vector(ce)))
    for t in range(3): a=t*PI/3; k.carta((0,0,3.72),(0,0,1),(math.cos(a),math.sin(a),0),.62,.34,1,cc(cor[1],1.2),(0,0,3))
    return k
UVS[5]=(.5,.75); UVS[6]=(.5,.75)
def araucaria():
    k=Verde('araucaria'); r=random.Random(6); H=3.6; tronco(k,[(0,0,-.05),(0,0,.5),(.03,0,2.2),(0,0,H)],.13,.05,0x6b5844,8); cor=(0x35603a,0x2d5433,0x437045,0x28492d)
    for i in range(4):
        z=2.55+i*.32; R=(1.22,1.28,1.05,.62)[i]; m=(8,9,8,6)[i]
        for j in range(m):
            a=2*PI*j/m+i*.5+r.uniform(-.15,.15); e=Vector((math.cos(a)*R,math.sin(a)*R,z+.26)); k.tubo([(0,0,z-.12),(math.cos(a)*R*.55,math.sin(a)*R*.55,z-.04),tuple(e)],.017,4,c=0x5f4b38,m='fosco')
            for q in range(3):
                n=Vector((r.uniform(-1,1),r.uniform(-1,1),r.uniform(.2,1))).normalized(); u=n.orthogonal().normalized(); k.carta(e+Vector((r.uniform(-.09,.09),r.uniform(-.09,.09),.05)),u,n.cross(u),.52,.52,0,cc(r.choice(cor),r.uniform(.65,1.15)),(0,0,2.5))
    return k
def coqueiro():
    k=Verde('coqueiro'); r=random.Random(8); pts=[(.02*math.sin(i)+.0+.016*i*i*.35,0,-.05+i*.36) for i in range(10)]; tronco(k,pts,.10,.055,0x8a7660,8); T=Vector(pts[-1]); cor=(0x5d9138,0x6da041,0x4d7d30,0x83b04c)
    for i in range(7): k.cyl(pts[i+1][0],0,pts[i+1][2],.09-.004*i,.02,'z',8,c=0x6f5d4a,m='fosco')
    for j in range(13):
        a=2*PI*j/13+r.uniform(-.15,.15); el=r.choice((.75,.35,.05,-.15)); L=1.35; f=r.choice(cor); u=Vector((math.cos(a),math.sin(a),0)); s=Vector((-math.sin(a),math.cos(a),0)); pr=[T+u*(L*t)*(1-.10*t*t)+Vector((0,0,1))*(el*L*t-1.05*t*t*.85) for t in(0,.25,.5,.75,1)]; W=.36
        for t in(-1,1):
            for q in range(4):
                o1,o2=pr[q],pr[q+1]; dz=Vector((0,0,-.14)); P=[o1,o2,o2+s*t*W+dz,o1+s*t*W+dz]; k.cart.append((P,('c',q),(cc(f,.75+.1*q),cc(f,1.0)),T-Vector((0,0,.6))))
    for i in range(5): a=i*1.25; k.esfera(T.x+.09*math.cos(a),.09*math.sin(a),T.z-.08,.055,v=7,h=5,c=0x6d7a34,m='fosco')
    return k
for q in range(4): UVS[('c',q)]=('c',q)
def arbusto(nome='arbusto',cor=(0x4c7d31,0x5f8f3b,0x3f6b2a,0x709f45),sem=4):
    k=Verde(nome); copa(k,random.Random(sem),[(0,0,.26,.38),(.28,.08,.2,.28),(-.24,.16,.2,.28),(.02,-.24,.18,.26)],9,1.5,cor,(0,0,-.1),.75,(.45,1.15)); return k
def flor(): return arbusto('flor',(0xd8456b,0x5f8f3b,0xe96a8c,0x4c7d31),7)
def capim():
    k=Verde('capim'); 
    for i in range(3): a=i*PI/3; k.carta((0,0,-.02),(math.cos(a),math.sin(a),0),(.0,0,1),.62,.46,3,(cc(0x6f9a3c,.55),cc(0x9cc255,1.0)),(0,0,-1.2),0)
    return k
def pedra(nome='pedra',sem=2):
    k=Kit(nome); r=random.Random(sem); import bmesh; bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2 if LEVE else 3,radius=1)
    pl=[(Vector((r.gauss(0,1),r.gauss(0,1),r.gauss(0,.8))).normalized(),r.uniform(.55,.86)) for _ in range(16)]
    for v in bm.verts:
        for n,d in pl:
            t=v.co.dot(n)
            if t>d: v.co-=n*(t-d)
        v.co*=1+.05*math.sin(v.co.x*9+v.co.y*7)+.03*math.sin(v.co.z*17); v.co.z=max(-.45,v.co.z*.72)
    bmesh.ops.dissolve_limit(bm,angle_limit=math.radians(7),verts=bm.verts[:],edges=bm.edges[:]); bmesh.ops.triangulate(bm,faces=bm.faces[:])
    k.add([tuple(v.co) for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces],0,1,False,0xa29a8c,'fosco'); bm.free(); return k
VERDE=dict(arvore=arvore,arvore2=arvore2,ipe=ipe,pinheiro=pinheiro,araucaria=araucaria,coqueiro=coqueiro,arbusto=arbusto,flor=flor,capim=capim,pedra=pedra,pedra2=lambda:pedra('pedra2',11))
