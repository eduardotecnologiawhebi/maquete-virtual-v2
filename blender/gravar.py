# Fecha cada modelo, abre as UVs, grava oclusão + desgaste em textura e exporta GLB.
# uso: gravar.py pasta_saida nome [nome...]
import sys,os,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
import trens,obras,verde
FN={**trens.TRENS,**obras.OBRAS,**verde.VERDE}
TAM={**{n:1024 for n in trens.TRENS},'estacao':1024,'armazem':1024,'hospital':1024,'predio':1024,'silo':1024}
SEM={'cerca','sinal','cancela','braco','outdoor','poste','gente'}
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for nome in sys.argv[2:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
    k=FN[nome](); o=k.fechar(); me=o.data; bpy.context.view_layer.objects.active=o; o.select_set(True)
    assar=nome not in SEM and nome not in verde.VERDE
    if assar:
        T=TAM.get(nome,512)//(2 if os.environ.get('LEVE')=='1' else 1); trem=nome in trens.TRENS
        if not me.uv_layers: me.uv_layers.new(name='UVMap')
        det=np.zeros(len(me.polygons),np.int32); me.attributes['det'].data.foreach_get('value',det)
        for p,d in zip(me.polygons,det): p.select=bool(d==0)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.context.tool_settings.mesh_select_mode=(False,False,True)
        bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=2.2/T,area_weight=0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
        ls=np.zeros(len(me.polygons),np.int32); lt=ls.copy(); me.polygons.foreach_get('loop_start',ls); me.polygons.foreach_get('loop_total',lt)
        uv=np.zeros(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2); m=10/T; uv=uv*(1-m)+m; dl=np.repeat(det>0,lt); uv[dl]=3.5/T; me.uv_layers.active.data.foreach_set('uv',uv.ravel())
        img=bpy.data.images.new('ao_'+nome,T,T,alpha=False)
        b=bpy.data.materials.new('assar'); b.use_nodes=True; n=b.node_tree.nodes; L=b.node_tree.links; n.clear()
        N=lambda t: n.new('ShaderNode'+t)
        sai=N('OutputMaterial'); em=N('Emission'); L.new(em.outputs[0],sai.inputs[0]); tx=N('TexImage'); tx.image=img; n.active=tx
        ao=N('AmbientOcclusion'); ao.samples=8 if T<1024 else 12; ao.only_local=True; ao.inputs['Distance'].default_value=.30 if trem else .55
        a2=N('AmbientOcclusion'); a2.samples=8; a2.only_local=True; a2.inputs['Distance'].default_value=.05 if trem else .09
        geo=N('NewGeometry'); sep=N('SeparateXYZ'); L.new(geo.outputs['Position'],sep.inputs[0])
        def mth(op,a,b=None,c=None):
            q=N('Math'); q.operation=op
            for i,v in enumerate((a,b,c)):
                if v is None: continue
                if isinstance(v,(int,float)): q.inputs[i].default_value=v
                else: L.new(v,q.inputs[i])
            return q.outputs[0]
        def ruido(sc,dt=4,ro=.6):
            mp=N('Mapping'); L.new(geo.outputs['Position'],mp.inputs['Vector']); mp.inputs['Scale'].default_value=sc; q=N('TexNoise'); q.inputs['Detail'].default_value=dt; q.inputs['Roughness'].default_value=ro; q.inputs['Scale'].default_value=1; L.new(mp.outputs[0],q.inputs['Vector']); return q.outputs[0]
        def passo(x,a,b): q=N('MapRange'); q.interpolation_type='SMOOTHSTEP'; L.new(x,q.inputs[0]); q.inputs[1].default_value=a; q.inputs[2].default_value=b; return q.outputs[0]
        z=sep.outputs[2]; oc=mth('POWER',ao.outputs['AO'],1.15); fr=mth('POWER',a2.outputs['AO'],.8); luz=mth('MULTIPLY',mth('ADD',mth('MULTIPLY',oc,.80),.20),mth('ADD',mth('MULTIPLY',fr,.45),.55))
        esc=passo(ruido((9,9,.7) if trem else (5,5,.35)),.50,.78); man=passo(ruido((3,3,3) if trem else (1.6,1.6,1.6)),.42,.80); fino=ruido((26,26,26),2,.7)
        baixo=passo(z,.95 if trem else .55,.18 if trem else .0); suj=mth('MINIMUM',mth('ADD',mth('ADD',mth('MULTIPLY',baixo,mth('ADD',mth('MULTIPLY',man,.55),.30)),mth('MULTIPLY',esc,.17 if trem else .24)),mth('MULTIPLY',mth('SUBTRACT',1,fr),.55)),.85)
        mix=N('Mix'); mix.data_type='RGBA'; mix.inputs[6].default_value=(1,1,1,1); mix.inputs[7].default_value=(.50,.38,.28,1) if trem else (.48,.42,.34,1); L.new(suj,mix.inputs[0])
        mul=N('Mix'); mul.data_type='RGBA'; mul.blend_type='MULTIPLY'; mul.inputs[0].default_value=1; L.new(mix.outputs[2],mul.inputs[6]); cb=N('CombineColor'); g=mth('MULTIPLY',luz,mth('ADD',mth('MULTIPLY',fino,.14),.93)); [L.new(g,cb.inputs[i]) for i in range(3)]; L.new(cb.outputs[0],mul.inputs[7]); L.new(mul.outputs[2],em.inputs[0])
        orig=[x.material for x in o.material_slots]
        for x in o.material_slots: x.material=b
        S.render.engine='CYCLES'; S.cycles.samples=6; S.cycles.use_denoising=False; S.render.bake.margin=3; S.render.bake.use_clear=True
        bpy.ops.object.bake(type='EMIT',margin=3)
        for x,mm in zip(o.material_slots,orig): x.material=mm
        px=np.zeros(T*T*4,np.float32); img.pixels.foreach_get(px); px=px.reshape(T,T,4); px[:8,:8,:3]=.80; img.pixels.foreach_set(px.ravel()); img.update()
        # materiais finais: textura gravada; a cor vem do vértice
        for mm in orig:
            nt=mm.node_tree; bs=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); 
            for l in list(bs.inputs['Base Color'].links): nt.links.remove(l)
            if mm.name in('luz','vidro','janela'): continue
            t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.links.new(t.outputs[0],bs.inputs['Base Color'])
    # cada janela aponta para um ponto do mapa de luz: umas acendem à noite, outras não
    ij=[i for i,m in enumerate(me.materials) if m.name=='janela']
    if ij:
        import random; rj=random.Random(len(me.polygons)); u=me.uv_layers.active or me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            if p.material_index==ij[0]:
                q=(rj.random(),rj.random())
                for l in p.loop_indices: u.data[l].uv=q
    a=me.attributes.get('det'); 
    if a: me.attributes.remove(a)
    p=os.path.join(out,nome+'.glb')
    bpy.ops.export_scene.gltf(filepath=p,use_selection=True,export_image_format='WEBP',export_image_quality=74,export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True,export_yup=True,export_animations=False,export_tangents=False,export_extras=False,export_attributes=False)
    print('OK',nome,'tris',o['tris'],round(os.path.getsize(p)/1024),'KB',flush=True)
