# Foto de cada produto para o cartão da loja (fundo transparente). uso: miniaturas.py saida nome...
import sys,os,math; sys.path.insert(0,'.')
import bpy; from mathutils import Vector
import trens,obras,verde
FN={**trens.TRENS,**obras.OBRAS,**verde.VERDE}; out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for nome in sys.argv[2:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; o=FN[nome]().fechar(); trem=nome in trens.TRENS
    bb=[Vector(v) for v in o.bound_box]; mn=Vector((min(v.x for v in bb),min(v.y for v in bb),min(v.z for v in bb))); mx=Vector((max(v.x for v in bb),max(v.y for v in bb),max(v.z for v in bb))); ce=(mn+mx)/2
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; bg=next(x for x in w.node_tree.nodes if x.type=='BACKGROUND'); bg.inputs[0].default_value=(.80,.86,.95,1); bg.inputs[1].default_value=.9
    l=bpy.data.lights.new('s','SUN'); l.energy=3.8; l.angle=.12; l.color=(1,.94,.85); s=bpy.data.objects.new('s',l); S.collection.objects.link(s); s.rotation_euler=(math.radians(46),math.radians(8),math.radians(-30))
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,mn.z)); bpy.context.object.is_shadow_catcher=True
    c=bpy.data.cameras.new('c'); c.lens=70; cam=bpy.data.objects.new('c',c); S.collection.objects.link(cam); S.camera=cam; d=Vector((-.70,-1,.42) if trem else (-.62,-1,.50)).normalized()
    cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); R=cam.rotation_euler.to_matrix(); W,H=480,288; asp=W/H; t=math.tan(c.angle_x/2)
    dist=0
    for v in bb:
        q=R.transposed()@(v-ce); dist=max(dist,abs(q.x)/t+q.z,abs(q.y)*asp/t+q.z)
    cam.location=ce+d*dist*1.04
    S.render.engine='CYCLES'; S.cycles.samples=24; S.cycles.use_denoising=True; S.cycles.max_bounces=5; S.render.film_transparent=True; S.render.resolution_x=W; S.render.resolution_y=H; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'
    S.render.image_settings.file_format='WEBP'; S.render.image_settings.color_mode='RGBA'; S.render.image_settings.quality=80; S.render.filepath=f'{out}/{nome}.webp'; bpy.ops.render.render(write_still=True); print('MINI',nome,flush=True)
