# Kit de modelagem da Maquete Virtual V2. Roda no Blender 5 (ou no pacote bpy).
# Unidade: 1 = 3 m reais. X = comprimento (frente em -X), Y = lateral, Z = altura.
import bpy, math, random, os
from mathutils import Vector, Matrix
PI=math.pi
# LEVE=1 gera a versão para celular simples e vídeo integrado: sem chanfros, cilindros com menos lados e sem as peças minúsculas.
LEVE=os.environ.get('LEVE')=='1'
MENOR=.05
def lin(c):
    if isinstance(c,int): c=((c>>16)&255,(c>>8)&255,c&255)
    return tuple((v/255/12.92 if v/255<=.04045 else ((v/255+.055)/1.055)**2.4) for v in c)
# materiais comuns: cor vem do vértice. 'p1'/'p2' são as pinturas trocáveis.
MATS=('tinta1','tinta2','fosco','brilho','metal','vidro','luz','janela','folha')
def mats():
    out={}
    for n in MATS:
        m=bpy.data.materials.get(n) or bpy.data.materials.new(n)
        m.use_nodes=True; nt=m.node_tree; b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
        if not nt.nodes.get('cor'):
            a=nt.nodes.new('ShaderNodeVertexColor'); a.name='cor'; a.layer_name='Cor'; nt.links.new(a.outputs['Color'],b.inputs['Base Color'])
        r,me={'tinta1':(.36,.05),'tinta2':(.36,.05),'fosco':(.82,0),'brilho':(.34,.1),'metal':(.38,.85),'vidro':(.06,.3),'luz':(.3,0),'janela':(.12,.2),'folha':(.8,0)}[n]
        b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=me
        out[n]=m
    return out
class Kit:
    """Acumula peças por chanfro e fecha tudo em uma malha só."""
    def __init__(s,nome): s.nome=nome; s.l={}; s.m='fosco'; s.c=0x888888; s.M=Matrix(); s.ao=True
    def mat(s,m,c=None):
        s.m=m
        if c is not None: s.c=c
        return s
    def add(s,vs,fs,bev=0,seg=1,liso=False,c=None,m=None,det=False,cols=None):
        if LEVE:
            bev=0; seg=1
            if (m or s.m)not in('luz','janela') and vs:
                e=[max(v[i] for v in vs)-min(v[i] for v in vs) for i in range(3)]
                if max(e)<MENOR: return s
        k=(round(bev,4),seg,liso,det); L=s.l.setdefault(k,([],[],[],[]))
        n=len(L[0]); L[0].extend([tuple(s.M@Vector(v)) for v in vs]); L[1].extend([tuple(n+i for i in f) for f in fs])
        mi=MATS.index(m or s.m); cc=lin(s.c if c is None else c)
        L[2].extend([mi]*len(fs)); L[3].extend(cols or [cc]*len(fs)); return s
    def box(s,x,y,z,sx,sy,sz,bev=0,seg=1,c=None,m=None,rx=0,ry=0,rz=0,det=False,top=None,topx=None):
        a,b,h=sx/2,sy/2,sz/2; t=top if top is not None else 1; tx=topx if topx is not None else 1
        vs=[(-a,-b,-h),(a,-b,-h),(a,b,-h),(-a,b,-h),(-a*tx,-b*t,h),(a*tx,-b*t,h),(a*tx,b*t,h),(-a*tx,b*t,h)]
        if rx or ry or rz:
            R=Matrix.Rotation(rz,3,'Z')@Matrix.Rotation(ry,3,'Y')@Matrix.Rotation(rx,3,'X'); vs=[R@Vector(v) for v in vs]
        vs=[(v[0]+x,v[1]+y,v[2]+z) for v in vs]
        if LEVE and sz<=.0085: return s.add(vs[4:],[(0,1,2,3)],0,1,False,c,m,det)
        return s.add(vs,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(2,3,7,6),(1,2,6,5),(3,0,4,7)],bev,seg,False,c,m,det)
    def cyl(s,x,y,z,r,h,ax='z',v=16,bev=0,c=None,m=None,r2=None,det=False,tampa=True):
        r2=r if r2 is None else r2; vs=[];fs=[]
        if LEVE: v=min(v,10 if max(r,r2)>.25 else 8 if max(r,r2)>.09 else 6)
        for i in range(v):
            a=2*PI*(i+.5)/v; vs.append((r*math.cos(a),r*math.sin(a),-h/2))
        for i in range(v):
            a=2*PI*(i+.5)/v; vs.append((r2*math.cos(a),r2*math.sin(a),h/2))
        for i in range(v): fs.append((i,(i+1)%v,v+(i+1)%v,v+i))
        if LEVE and h<=.0125 and tampa: fs=[tuple(reversed(range(v))),tuple(range(v,2*v))]
        elif tampa: fs+= [tuple(reversed(range(v))),tuple(range(v,2*v))]
        if ax=='x': vs=[(b[2],b[1],-b[0]) for b in vs]
        if ax=='y': vs=[(b[0],b[2],-b[1]) for b in vs]
        vs=[(a+x,b+y,d+z) for a,b,d in vs]; return s.add(vs,fs,bev,1,True,c,m,det)
    def prisma(s,pts,h,plano='xz',pos=0,bev=0,seg=1,c=None,m=None,liso=False,det=False):
        """Extruda um polígono. plano xz: extrusão em y, centrada em pos; yz: em x; xy: em z a partir de pos."""
        n=len(pts); a=sum(pts[i][0]*pts[(i+1)%n][1]-pts[(i+1)%n][0]*pts[i][1] for i in range(n))
        if a<0: pts=pts[::-1]
        def P(p,k): return {'xz':(p[0],pos+k*h/2,p[1]),'yz':(pos+k*h/2,p[0],p[1]),'xy':(p[0],p[1],pos+(h if k>0 else 0))}[plano]
        vs=[P(p,-1) for p in pts]+[P(p,1) for p in pts]
        fs=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
        if plano=='xz': fs=[tuple(reversed(f)) for f in fs]
        return s.add(vs,fs,bev,seg,liso,c,m,det)
    def tubo(s,pts,r,v=6,c=None,m=None,det=True):
        if LEVE: v=3 if r<.03 else min(v,5)
        pts=[Vector(p) for p in pts]; vs=[];fs=[]; up=Vector((0,0,1)); n=len(pts)
        for i,p in enumerate(pts):
            d=((pts[i]-pts[i-1]).normalized() if i else Vector())+((pts[i+1]-pts[i]).normalized() if i<n-1 else Vector())
            if d.length<1e-6: d=Vector((0,0,1))
            d.normalize(); a=d.cross(up)
            if a.length<.05: a=d.cross(Vector((1,0,0)))
            a.normalize(); b=d.cross(a)
            for k in range(v):
                t=2*PI*k/v; vs.append(tuple(p+a*r*math.cos(t)+b*r*math.sin(t)))
        for i in range(n-1):
            for k in range(v): fs.append((i*v+k,i*v+(k+1)%v,(i+1)*v+(k+1)%v,(i+1)*v+k))
        fs+=[tuple(reversed(range(v))),tuple(range((n-1)*v,n*v))]
        fs=[tuple(reversed(f)) for f in fs]
        return s.add(vs,fs,0,1,True,c,m,det)
    def malha(s,grade,fecha=False,c=None,m=None,cor=None,det=False,inv=False):
        """Superfície a partir de uma grade [linha][coluna] de pontos. cor(i,j) opcional."""
        R=len(grade);C=len(grade[0]); vs=[tuple(p) for l in grade for p in l]; fs=[];cs=[]
        for i in range(R-1):
            for j in range(C if fecha else C-1):
                f=(i*C+j,i*C+(j+1)%C,(i+1)*C+(j+1)%C,(i+1)*C+j); fs.append(tuple(reversed(f)) if inv else f)
                cs.append(lin(cor(i,j)) if cor else lin(s.c if c is None else c))
        return s.add(vs,fs,0,1,True,c,m,det,cs)
    def esfera(s,x,y,z,r,rz=None,ry=None,v=14,h=8,c=None,m=None,det=False):
        if LEVE: v=min(v,8); h=min(h,5)
        g=[[(x+r*math.sin(PI*i/h)*math.cos(2*PI*j/v),y+(ry or r)*math.sin(PI*i/h)*math.sin(2*PI*j/v),z+(rz or r)*math.cos(PI*i/h)) for j in range(v)] for i in range(h+1)]
        return s.malha(g,True,c,m,inv=True,det=det)
    def texto(s,t,x,y,z,tam,c=None,m='brilho',lado=-1,ax='y',prof=.004,fonte='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',esp=1,larg=1):
        cu=bpy.data.curves.new('t','FONT'); cu.body=t; cu.size=tam; cu.align_x='CENTER'; cu.align_y='CENTER'; cu.resolution_u=1 if LEVE else 3; cu.extrude=0 if LEVE else prof; cu.space_character=esp
        cu.font=bpy.data.fonts.load(fonte,check_existing=True)
        o=bpy.data.objects.new('t',cu); bpy.context.collection.objects.link(o); bpy.context.view_layer.update()
        me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        if ax=='y': R=Matrix.Rotation(PI/2,3,'X') if lado<0 else Matrix.Rotation(PI,3,'Z')@Matrix.Rotation(PI/2,3,'X')
        elif ax=='x': R=(Matrix.Rotation(-PI/2,3,'Z') if lado<0 else Matrix.Rotation(PI/2,3,'Z'))@Matrix.Rotation(PI/2,3,'X')
        else: R=Matrix.Rotation(0,3,'Z')
        vs=[R@Vector((v.co.x*larg,v.co.y,v.co.z))+Vector((x,y,z)) for v in me.vertices]; fs=[tuple(p.vertices) for p in me.polygons]
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return s.add(vs,fs,0,1,False,c,m,True)
    def fechar(s,angulo=38):
        M=mats(); objs=[]
        for (bev,seg,liso,det),(vs,fs,mi,cs) in s.l.items():
            me=bpy.data.meshes.new(s.nome); me.from_pydata(vs,[],fs)
            for m in MATS: me.materials.append(M[m])
            me.polygons.foreach_set('material_index',mi)
            a=me.color_attributes.new('Cor','FLOAT_COLOR','CORNER'); buf=[]
            for p,c in zip(me.polygons,cs): buf+= [c[0],c[1],c[2],1]*p.loop_total
            a.data.foreach_set('color',buf)
            d=me.attributes.new('det','INT','FACE'); d.data.foreach_set('value',[int(det)]*len(fs))
            me.polygons.foreach_set('use_smooth',[True]*len(fs)); me.update()
            o=bpy.data.objects.new(s.nome,me); bpy.context.collection.objects.link(o)
            if bev:
                b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.angle_limit=math.radians(30); b.use_clamp_overlap=True
            objs.append(o)
        bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
        for (bev,seg,liso,det),o in zip(s.l,objs):
            if liso and getattr(s,'solda',False):
                import bmesh; bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0004); bm.to_mesh(o.data); bm.free()
            if o.modifiers:
                me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me
            o.data.set_sharp_from_angle(angle=math.radians(angulo))
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0]
        if len(objs)>1: bpy.ops.object.join()
        o=bpy.context.object; o.name=s.nome; o.data.name=s.nome
        w=o.modifiers.new('w','WEIGHTED_NORMAL'); w.keep_sharp=True; bpy.ops.object.modifier_apply(modifier='w')
        # só os materiais usados
        us=sorted({p.material_index for p in o.data.polygons}); ns=[MATS[i] for i in us]; mp={a:b for b,a in enumerate(us)}
        idx=[mp[p.material_index] for p in o.data.polygons]; o.data.materials.clear()
        for n in ns: o.data.materials.append(M[n])
        o.data.polygons.foreach_set('material_index',idx); o.data.update()
        o.data.color_attributes.active_color=o.data.color_attributes['Cor']
        o.data.calc_loop_triangles(); o['tris']=len(o.data.loop_triangles); return o
