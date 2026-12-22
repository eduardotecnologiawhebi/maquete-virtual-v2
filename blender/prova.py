# Folha de prova: renderiza modelos lado a lado. uso: prova.py saida.png colunas nome nome...
import sys; sys.path.insert(0,'.')
import bpy, math
bpy.ops.wm.read_factory_settings(use_empty=True)
from mathutils import Vector
import trens
FN=dict(trens.TRENS)
try:
    import obras; FN.update(obras.OBRAS)
except ImportError: pass
try:
    import verde; FN.update(verde.VERDE)
except ImportError: pass
out,cols,esc=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]); nomes=sys.argv[4:]
S=bpy.context.scene; dx,dy=6.2*esc,3.4*esc
for i,n in enumerate(nomes):
    o=FN[n]().fechar(); o.location=((i%cols)*dx,-(i//cols)*dy,0); print(n,'tris',o['tris'],'dim',[round(v,2) for v in o.dimensions],flush=True)
mf=bpy.data.materials.get('folha')
if mf:
    nt=mf.node_tree; b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'); t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load('//folhas.webp' if 0 else __import__('os').path.abspath('folhas.webp')); x=nt.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1
    nt.links.new(t.outputs[0],x.inputs[6]); nt.links.new(nt.nodes['cor'].outputs[0],x.inputs[7]); nt.links.new(x.outputs[2],b.inputs['Base Color']); g=nt.nodes.new('ShaderNodeMath'); g.operation='GREATER_THAN'; g.inputs[1].default_value=.4; nt.links.new(t.outputs[1],g.inputs[0]); nt.links.new(g.outputs[0],b.inputs['Alpha'])
R=(len(nomes)-1)//cols
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; bg=next(x for x in w.node_tree.nodes if x.type=='BACKGROUND'); bg.inputs[0].default_value=(.75,.82,.92,1); bg.inputs[1].default_value=.8
l=bpy.data.lights.new('s','SUN'); l.energy=3.6; l.angle=.05; l.color=(1,.93,.82); o=bpy.data.objects.new('s',l); S.collection.objects.link(o); o.rotation_euler=(math.radians(48),math.radians(12),math.radians(-28))
bpy.ops.mesh.primitive_plane_add(size=300,location=(0,0,.17 if esc==1 else 0)); m=bpy.data.materials.new('c'); m.use_nodes=True; next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=(.42,.40,.37,1); bpy.context.object.data.materials.append(m)
cx,cy=(min(cols,len(nomes))-1)*dx/2,-R*dy/2; c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=min(cols,len(nomes))*dx*1.0; cam=bpy.data.objects.new('c',c); S.collection.objects.link(cam); S.camera=cam
d=Vector((-.62,-1.0,.62)); t=Vector((cx,cy,.8*esc)); cam.location=t+d*60; cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler(); c.clip_end=400
S.render.engine='CYCLES'; S.cycles.samples=20; S.cycles.use_denoising=True; S.cycles.max_bounces=4
W=1500; S.render.resolution_x=W; S.render.resolution_y=int(W*max(.42,(R+1)*dy*.62/(min(cols,len(nomes))*dx)+.12)); S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'
S.render.filepath=out; bpy.ops.render.render(write_still=True)
