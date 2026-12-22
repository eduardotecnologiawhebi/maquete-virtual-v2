import {passagemSonora} from './sound.js'
import {buscaLocal} from './diagnostico.mjs'
import {cameraCauda} from './cauda.mjs'
import {criarCenario} from './terminal.js'
import {relogio,perto,definirHora,definirDetalhe} from './acervo.js'
import {encaixe,ehPassagem} from './layout.js'
import {horario} from './horario.mjs'
import {instalar} from './medidor.mjs'
import {criarFumaca,dentroDoTunel} from './escape.mjs'
import {definirDetalheObra} from './texturas-obra.js'
import {criarPortao} from './portao.mjs'
import {criarVistaExperiencia} from './experiencias.mjs'
import {criarSinais} from './sinais.mjs'
import {montarRiacho} from './curta.mjs'
import {trafficView} from './traffic-view.js'
import {montarTravessia} from './travessia.mjs'
import {listarVagoes} from './composicao.mjs'
import {criarPainel} from './painel.js'
import {cab} from './cab.js'
import {canFade} from './camera-mode.js'
import {qualityControl,qualityKey,resolution} from './quality.js'
import {criarTunel} from './tunel.js'
import * as T from 'three'
import {PI,V,train,engines} from './models.js'
import {loopOverlay} from './loop-overlay.js'
import {editor} from './editor.js'
import {advance} from './layout.js'
import {carGap,changeLine,startPosition} from './siding.js'
import {TRUCK_OFFSET,useTrack} from './track.js'
import {terrain,model} from './land.js'
import {opacityFor} from './fade.js'

export function createView(canvas,state,callbacks){
  const pair=state.pair
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false})
  let saved
  try{saved=localStorage.getItem(qualityKey)}catch{}
  const quality=qualityControl(saved,matchMedia('(pointer: coarse)').matches)
  renderer.shadowMap.enabled=!!quality.profile.shadow
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.12,420)
  scene.background=new T.Color(0xc7dded)
  scene.fog=new T.Fog(0xd4dfe0,9,61)
  const sun=new T.DirectionalLight(0xffedcf,2.72)
  sun.position.set(-24,31,7);sun.castShadow=renderer.shadowMap.enabled
  sun.shadow.mapSize.setScalar(quality.profile.shadow||1024)
  Object.assign(sun.shadow.camera,{left:-28,right:28,top:25,bottom:-25,near:1,far:85})
  sun.shadow.normalBias=.013;sun.shadow.bias=-.00015
  const skyLight=new T.HemisphereLight(0xf2f8ff,0xf6d1ba,1.54)
  scene.add(sun,sun.target,skyLight)
  // A shallow focus band keeps the train sharp and softens distant scenery.
  const buffer=new T.WebGLRenderTarget(1,1,{samples:4,type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)})
  const post=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniform={image:{value:buffer.texture},depthMap:{value:buffer.depthTexture},pixel:{value:new T.Vector2()},focus:{value:10},near:{value:.12},far:{value:420}}
  post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:uniform,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      varying vec2 v;
      uniform sampler2D image, depthMap;
      uniform vec2 pixel;
      uniform float focus,near,far;
      void main(){
        float z=texture2D(depthMap,v).x;
        float d=near*far/(far-z*(far-near));
        float blur=focus<0.?0.:smoothstep(.23,.82,abs(d-focus)/focus)*5.2;
        vec3 c=texture2D(image,v).rgb;
        if(blur>.18){
          vec2 q=vec2(.23,0.);
          for(int i=0;i<14;i++){
            q=mat2(-.737,.676,-.676,-.737)*q;
            c+=texture2D(image,v+pixel*blur*q*sqrt(float(i+1))).rgb;
          }
          c/=15.;
        }
        c*=1.05-.55*dot(v-.5,v-.5);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })))
  function resize(){
    const [w,h]=resolution(quality.profile,innerWidth,innerHeight,devicePixelRatio)
    renderer.setSize(w,h,false)
    if(quality.profile.blur)buffer.setSize(w,h)
    else buffer.setSize(1,1)
    uniform.pixel.value.set(1/w,1/h)
    document.body.classList.toggle('lightGraphics',!quality.profile.shadow)
    camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  resize();window.addEventListener('resize',resize)
  // Translucent materials use a different shader variant; compile it up front so
  // the first object that fades does not stall a frame.
  const probeMaterial=new T.MeshStandardMaterial({roughness:.72,metalness:.07,transparent:true,depthWrite:false,opacity:.5})
  {
    const probe=new T.InstancedMesh(new T.BoxGeometry(),probeMaterial,1)
    probe.setColorAt(0,new T.Color());probe.receiveShadow=true;probe.castShadow=true
    scene.add(probe);renderer.compile(scene,camera);scene.remove(probe);probe.geometry.dispose()
  }
  let previous='',objects=[],fleet=[],d=12.7,cam=0,editing=false,angle=0,pitch=0,zoom=1
  const pan=new V(),templates=new Map(),locos=new Map()
  window.addEventListener('paintloaded',()=>{previous=''})
  const cabins=new Map()
  let interior
  let mountain,ground,lastRiver,crossing,lastTrack,diverted=false
  const medir=instalar({search:buscaLocal(location)})
  const gate=criarPortao({agora:()=>performance.now()})
  const hora=horario(scene,sun,skyLight,()=>{previous='';gate.invalidar()},location.search)
  hora.ligar(renderer,{relogio,mudou:definirHora})
  const smoke=criarFumaca({cena:scene,camera})
  let exhaustHead,exhaustData,restart
  function clearSmoke(){
    smoke.liberar()
    exhaustHead=null
    gate.invalidar()
    previous=''
  }
  window.addEventListener('pagehide',clearSmoke)
  function graphics(mode){
    clearSmoke()
    if(mode){
      quality.select(mode)
      try{localStorage.setItem(qualityKey,quality.mode)}catch{}
    }
    const {shadow,grass}=quality.profile
    definirDetalhe(quality.profile)
    definirDetalheObra(!!quality.profile.blur)
    sun.castShadow=renderer.shadowMap.enabled=!!shadow
    if(sun.shadow.map&&(!shadow||sun.shadow.mapSize.x!==shadow)){
      sun.shadow.map.dispose();sun.shadow.map=null
    }
    if(shadow)sun.shadow.mapSize.setScalar(shadow)
    if(pair&&ground.userData.grass.visible!==grass){
      scene.remove(pair.sinais.grupo)
      pair.sinais=criarSinais(pair.sim.mapa,{leve:!grass})
      scene.add(pair.sinais.grupo)
      if(pair.cenario){pair.cenario.liberar();pair.cenario=criarCenario(pair.sim.mapa,{leve:!grass});scene.add(pair.cenario.grupo)}
    }
    ground.userData.grass.visible=grass
    ground.traverse(m=>{if(m.userData.detalheVia)m.visible=!!shadow})
    resize();previous=''
  }
  function rebuild(){
    clearSmoke()
    quality.reset()
    if(lastTrack!==state.track||lastRiver!==state.river){
      crossing?.liberar()
      crossing=null
      lastRiver=state.river
      if(ground){
        scene.remove(ground)
        ground.traverse(obj=>{
          if(obj.isInstancedMesh)obj.dispose()
          else if(obj.isMesh){
            obj.geometry.dispose();obj.material.map?.dispose();obj.material.dispose()
          }
        })
      }
      const {scale}=state.track.board
      if(lastTrack?.board!==state.track.board){
        pan.set(0,0,0);zoom=1
        hora.escala(scale)
        Object.assign(sun.shadow.camera,{left:-28*scale,right:28*scale,top:Math.max(25,state.track.board.z*.8)*scale,bottom:-Math.max(25,state.track.board.z*.8)*scale,far:85*scale})
        sun.shadow.camera.updateProjectionMatrix()
      }
      const old=lastTrack?.siding,next=state.track.siding
      if(lastTrack?.points!==state.track.points||old?.index!==next?.index||old?.side!==next?.side||old?.start!==next?.start||old?.end!==next?.end){
        diverted=!!next&&!!state.divert
        d=startPosition(state.track,diverted,state.cars,state.dir)
      }
      lastTrack=state.track
      useTrack(lastTrack)
      if(lastRiver){
        crossing=lastRiver.curso?montarRiacho(lastTrack,lastRiver.curso,!quality.profile.grass):montarTravessia(lastTrack,lastRiver,!quality.profile.grass)
        scene.add(crossing.grupo)
      }
      ground=terrain(lastRiver);ground.userData.grass.visible=quality.profile.grass;scene.add(ground)
      if(lastTrack.tunnel){
        if(!mountain){
          mountain=criarTunel()
          mountain.userData.occ={fade:1}
        }
        const {x,z,yaw}=lastTrack.tunnel
        mountain.rotation.y=yaw
        mountain.position.set(x,0,z)
        scene.add(mountain)
      }else if(mountain)scene.remove(mountain)
    }
    previous=''
    for(let obj of objects){
      scene.remove(obj)
      obj.traverse(m=>{if(m.isInstancedMesh)m.dispose()})
      for(const [,,own] of obj.userData.swapped||[])own.dispose()
    }
    objects=state.items.map(([kind,x,z,turn],i)=>{
      let variant=kind<3?i%4:0,key=kind+'-'+variant
      const nome=kind===6&&pair?.sim.mapa.patios?(z<0?'ESTAÇÃO NORTE':'ESTAÇÃO SUL'):undefined
      if(nome)key+=nome
      const passagem=ehPassagem([kind])
      if(passagem||!templates.has(key)){
        const template=model(kind,variant,nome)
        template.updateMatrixWorld(true);new T.Box3().setFromObject(template)
        templates.set(key,template)
      }
      let o=passagem?templates.get(key):templates.get(key).clone()
      if(passagem)templates.delete(key)
      o.position.set(x,0,z);o.rotation.y=passagem?encaixe(x,z,state.track).ang:turn*PI*.5
      if(kind<2)o.scale.setScalar(.82+i%6*.064)
      o.updateMatrixWorld(true)
      const box=new T.Box3().setFromObject(o)
      // Footprint and height used to decide when the object hides the train.
      o.userData.occ={x:(box.min.x+box.max.x)/2,z:(box.min.z+box.max.z)/2,
        r:Math.max(box.max.x-box.min.x,box.max.z-box.min.z)/2,h:passagem?0:box.max.y,fade:1}
      scene.add(o);return o
    })
    selectCab(state.engine)
    if(pair)return
    for(let f of fleet)scene.remove(f)
    const cars=listarVagoes(state.types||state.cars)
    fleet=Array.from({length:1+state.cars},(_,i)=>{
      const pintura=i?{c1:state.cores?.v?.[i-1]??null}:{c1:state.cores?.l?.[0]??null,c2:state.cores?.l?.[1]??null}
      let key=(i?i+cars[i-1].tipo:'loco'+state.engine)+JSON.stringify(pintura)
      if(!locos.has(key))locos.set(key,train(state.engine,i-1,cars[i-1]?.argumentosTrain.tanker,pintura))
      const m=locos.get(key);m.userData.suspensao?.limpar();scene.add(m);return m
    })
  }
  function selectCab(motor){
    if(!cabins.has(motor)){
      const frame=cab(engines[motor][3]),panel=criarPainel(motor)
      panel.grupo.scale.setScalar(.62)
      panel.grupo.position.set(-.65,.56,0)
      frame.add(panel.grupo);frame.userData.panel=panel
      cabins.set(motor,frame)
    }
    if(interior!==cabins.get(motor)){
      if(interior)scene.remove(interior)
      interior=cabins.get(motor)
    }
    if(interior.parent!==scene)scene.add(interior)
  }
  rebuild()
  // Each object shares its material with every other one, so it only gets its
  // own translucent copy while it is actually fading.
  function applyFade(obj,value){
    const data=obj.userData
    if(value>=.999){
      if(data.faded){for(const [mesh,shared] of data.swapped)mesh.material=shared;data.faded=false}
      return
    }
    if(!data.swapped){
      data.swapped=[]
      obj.traverse(mesh=>{
        if(!mesh.isMesh)return
        const own=mesh.material.clone();own.transparent=true;own.depthWrite=false
        if(own.alphaTest)own.userData.corte=own.alphaTest
        data.swapped.push([mesh,mesh.material,own])
      })
    }
    for(const [mesh,,own] of data.swapped){own.opacity=value;if(own.userData.corte)own.alphaTest=own.userData.corte*value;if(mesh.material!==own)mesh.material=own}
    data.faded=true
  }
  function setView(mode){
    cam=mode;zoom=1;angle=0;pitch=0;pan.set(0,0,0)
  }
  const ray=new T.Raycaster(),floor=new T.Plane(new V(0,1,0),0)
  const edit=editor(scene,state,()=>objects,()=>{previous=''},callbacks)
  const projected=new V()
  const overlay=loopOverlay(state,([x,z])=>{
    projected.set(x,.17,z).project(camera)
    return [(projected.x+1)*innerWidth/2,(1-projected.y)*innerHeight/2]
  },callbacks)
  function floorPoint(e){
    ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},camera)
    return ray.ray.intersectPlane(floor,new V())
  }
  function pick(pos){
    const [hit]=ray.intersectObjects(objects,true)
    if(hit){
      let obj=hit.object
      while(obj.parent!==scene)obj=obj.parent
      return objects.indexOf(obj)
    }
    let index=-1,best=.55
    objects.forEach(({position},i)=>{
      const dist=Math.hypot(position.x-pos.x,position.z-pos.z)
      if(dist<best){best=dist;index=i}
    })
    return index
  }
  // Tocar em um trem ou construção abre o cartão do produto.
  function tocarProduto(e){
    ray.setFromCamera({x:2*e.clientX/innerWidth-1,y:1-2*e.clientY/innerHeight},camera)
    const alvos=[...(traffic?traffic.grupos.flat():fleet),...objects,...(pair?.cenario?[pair.cenario.grupo]:[])].filter(o=>o.visible)
    const hit=ray.intersectObjects(alvos,true).find(h=>h.object.visible&&h.object.material?.opacity!==0)
    let o=hit?.object
    while(o&&!o.userData.produto)o=o.parent
    if(o)callbacks.produto?.(o.userData.produto)
  }
  const points=new Map()
  let moved=false,dist=0,dragging=false
  function separation(){
    const [a,b]=points.values()
    return Math.hypot(a[0]-b[0],a[1]-b[1])
  }
  function moveCenter(x,z){
    const board=state.track.board
    pan.x=T.MathUtils.clamp(x,-board.x,board.x)
    pan.z=T.MathUtils.clamp(z,-board.z,board.z)
  }
  function scale(f,center){
    if(pair)return pair.cabine.zoom(f)
    const overview=editing||cam===2,old=zoom
    zoom=T.MathUtils.clamp(zoom*f,overview?.22/state.track.board.scale:.49,overview?1.45:2.7)
    if(!overview||zoom===old)return
    const anchor=floorPoint(center)
    if(anchor)moveCenter(pan.x+(anchor.x-pan.x)*(1-zoom/old),pan.z+(anchor.z-pan.z)*(1-zoom/old))
  }
  function cancelMove(){dragging=false;overlay.clear();canvas.style.cursor="";edit.cancel()}
  canvas.onpointerdown=e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY])
    moved=points.size>1
    if(moved){dist=separation();cancelMove();return}
    if(editing&&callbacks.tool()===9){
      const pos=floorPoint(e)
      if(pos&&!edit.selected()&&overlay.down(e,pos))return
      dragging=pos&&edit.down(pos,()=>pick(pos))
    }
  }
  canvas.onpointermove=e=>{
    const old=points.get(e.pointerId)
    if(!old){
      canvas.style.cursor=editing&&callbacks.tool()===9&&overlay.hit(e)?'move':''
      return
    }
    const dx=e.clientX-old[0],dy=e.clientY-old[1]
    if(!moved&&Math.hypot(dx,dy)<4)return
    moved=true;points.set(e.pointerId,[e.clientX,e.clientY])
    if(points.size>=2){
      const now=separation(),[a,b]=points.values()
      scale(dist/Math.max(1,now),{clientX:(a[0]+b[0])/2,clientY:(a[1]+b[1])/2});dist=now
    }
    else if(pair)pair.cabine.arrastar(dx,dy)
    else if(overlay.active()){
      const pos=floorPoint(e)
      if(pos)overlay.move(pos)
    }else if(dragging){
      const pos=floorPoint(e);if(pos)edit.position(pos)
    }else if(editing||cam===2){
      const from=floorPoint({clientX:old[0],clientY:old[1]}),to=floorPoint(e)
      if(from&&to)moveCenter(pan.x+from.x-to.x,pan.z+from.z-to.z)
    }else{
      angle-=dx*.006;pitch=T.MathUtils.clamp(pitch+dy*.004,-.18,1.15)
    }
  }
  canvas.onpointerup=e=>{
    if(pair)pair.cabine.soltar()
    if(!points.delete(e.pointerId))return
    if(!editing&&!moved&&!points.size)tocarProduto(e)
    if(!editing||points.size)return
    const pos=floorPoint(e)
    if(!pos){cancelMove();return}
    if(overlay.active()){
      if(moved)overlay.move(pos)
      overlay.up()
    }else if(dragging){edit.up(pos,moved);dragging=false}
    else if(!moved)callbacks.tap(pos,callbacks.tool()>=7&&callbacks.tool()<10?pick(pos):-1)
  }
  canvas.onpointercancel=e=>{pair?.cabine.soltar();points.delete(e.pointerId);cancelMove()}
  canvas.onwheel=e=>{e.preventDefault();if(overlay.active())return;scale(Math.exp(e.deltaY*.0012),e)}
  let traffic
  const trialCache=new Map()
  function preview(vias,types,status){
    fleet.forEach(m=>scene.remove(m))
    traffic=trafficView(scene,trialCache,vias,types,state.engine,status)
    setView(2)
    previous=''
    return {
      pause(){return traffic.paused=!traffic.paused},
      camera(i){traffic.focus=i===1?1:0;setView(i===2?2:0);pitch=.52;previous=''},
      stop(){
        traffic.remove()
        traffic=null
        fleet.forEach(m=>scene.add(m))
        setView(0)
        previous=''
      }
    }
  }
  if(pair){
    pair.sinais=criarSinais(pair.sim.mapa,{leve:!quality.profile.grass})
    scene.add(pair.sinais.grupo)
    if(pair.sim.mapa.terminal){pair.cenario=criarCenario(pair.sim.mapa,{leve:!quality.profile.grass});scene.add(pair.cenario.grupo)}
    traffic=criarVistaExperiencia({cena:scene,criarObjeto:train,controlador:pair,status:state.status,listarVagoes})
  }
  const sombraDesvio=sun.position.clone()
  let velocity=state.run?state.speed*state.dir:0
  let last=performance.now(),fading=0
  const target=new V(),axis=new V(0,1,0),offset=new V()
  const pontosCauda=[]
  let reinicioBalanco
  function balancar(grupo,dt,reset){
    for(let i=1;i<grupo.length;i++){
      const vagao=grupo[i],mola=vagao.userData.suspensao
      if(!mola)continue
      if(reset)mola.limpar()
      if(dt)mola.passo(vagao.position,vagao.rotation.y,dt)
    }
  }
  function draw(now){
    const dt=Math.max(0,Math.min(.5,(now-last)/1000));last=now
    const track=state.track
    if(!traffic&&track.siding&&diverted!==state.divert){
      const next=changeLine(track,d,state.cars,diverted,state.divert)
      if(next.active!==diverted){
        diverted=next.active;d=next.d;previous=''
        callbacks.switched()
      }
    }
    const route=diverted?track.siding.route:track.route,total=diverted?track.siding.lap:track.length
    if(!state.run)velocity=0
    const running=!traffic&&state.run&&!editing&&!document.hidden&&!document.querySelector('dialog').open
    const live=pair&&!document.hidden&&!document.querySelector("dialog").open
    if(quality.sample(dt,(live&&!traffic.estado?.pausado)||running&&velocity!==0))graphics()
    if(medir){
      const ativo=traffic?!traffic.paused&&!traffic.estado?.pausado&&!document.querySelector('dialog').open:running
      medir(now,ativo,quality.profile.name)
    }
    crossing?.definirHora?.(hora.atual)
    if(running){
      crossing?.atualizar(dt)
      const step=advance(velocity,state.speed*state.dir,dt)
      callbacks.pass(d,step.distance,dt,Math.abs(velocity))
      velocity=step.speed;d=(d+step.distance+total)%total
    }
    if(!pair)callbacks.speed(Math.abs(velocity))
    const current=[d,cam,angle,pitch,zoom,pan.x,pan.z,editing,state.light,innerWidth,innerHeight,fading].join(',')
    const animating=traffic&&!traffic.paused&&!document.hidden||editing===false&&!document.hidden&&quality.profile.shadow>0
    if(animating&&!traffic?.estado?.pausado&&(!pair||live))crossing?.atualizar(dt)
    if(!animating&&previous===current){requestAnimationFrame(draw);return}
    previous=current
    if(!traffic)fleet.forEach((m,i)=>{
      const u=d-i*carGap,[xa,za]=route(u-TRUCK_OFFSET),[xb,zb]=route(u+TRUCK_OFFSET)
      m.position.set((xa+xb)/2,0,(za+zb)/2);m.rotation.y=Math.atan2(zb-za,xa-xb)
    })
    if(!traffic&&track.siding){
      for(const lamp of ground.userData.switchLamps)lamp.material.color.setHex(diverted?0xffbe14:0x47ff93)
    }
    if(pair)pair.cabine.aspecto(camera.aspect)
    const anteriores=traffic?.estado?.trens
    const head=traffic?traffic.frame(pair?(live?dt:0):animating?dt*3:0,ground.userData.switchLamps):fleet[0]
    if(traffic){
      const reset=pair&&reinicioBalanco!==pair.reinicios
      if(pair)reinicioBalanco=pair.reinicios
      for(const group of traffic.grupos){
        group[0].userData.detalhar?.(quality.profile.blur)
        balancar(group,traffic.paused||traffic.estado.pausado||document.hidden||(pair&&!live)?0:dt,reset)
      }
    }else{
      head.userData.detalhar?.(quality.profile.blur)
      balancar(fleet,running?dt:0,!state.run||editing)
    }
    const q=traffic?.quadro
    if(q){
      cam=['externa','lateral','mapa','cabine','cauda'].indexOf(q.modo)
      if(interior!==cabins.get(q.painel.motor))selectCab(q.painel.motor)
      callbacks.speed(live&&!traffic.estado.pausado?q.painel.kmh:0)
      const t=traffic.estado.trens[traffic.focus]
      if(live&&!traffic.estado.pausado&&t.v>0)passagemSonora(callbacks.pass,anteriores?.[traffic.focus],t,dt)
    }
    head.userData.lamps.visible=!!traffic||state.light
    const overview=editing||cam===2
    const onboard=cam===3&&!editing,fade=canFade(cam,editing)
    interior.visible=onboard;head.visible=!onboard
    camera.fov=onboard?T.MathUtils.clamp(64*zoom,46,86):34
    scene.fog.near=overview?1000:9
    scene.fog.far=overview?1200:61
    if(overview){
      camera.far=Math.max(420,220/camera.aspect*state.track.board.scale)
      target.copy(pan)
      const span=track.siding?Math.max(77,66+8800/innerHeight):65
      const range=Math.max(span,96/camera.aspect)*zoom*state.track.board.scale
      camera.position.set(pan.x,.91*range,pan.z+range*.415)
      uniform.focus.value=-1
    }else if(onboard){
      interior.userData.panel.atualizar(q?q.painel.kmh:Math.abs(velocity),state.light,state.dir<0)
      interior.position.copy(head.position);interior.rotation.copy(head.rotation)
      camera.far=420
      camera.position.set(-1.48,1.51,0).applyAxisAngle(axis,head.rotation.y).add(head.position)
      target.set(-1,T.MathUtils.clamp(pitch-.11,-.32,.18),0)
        .applyAxisAngle(axis,head.rotation.y+T.MathUtils.clamp(angle,-1.1,1.1)).add(camera.position)
      uniform.focus.value=-1
    }else{
      const a=head.rotation.y
      camera.far=420
      target.set(.4,.76,0).applyAxisAngle(axis,a).add(head.position)
      const side=cam===1, radius=(side?11:10.55)*zoom*Math.max(1,1.02/camera.aspect)
      const theta=(side?0:-.69)+a+angle,el=T.MathUtils.clamp((side?.129:.305)+pitch,.067,1.47)
      offset.set(Math.sin(theta)*Math.cos(el),Math.sin(el),Math.cos(theta)*Math.cos(el))
      camera.position.copy(target).addScaledVector(offset,radius)
      scene.fog.near=Math.max(9,radius)
      scene.fog.far=Math.max(61,radius+38)
      uniform.focus.value=radius
    }
    if(cam===4&&!editing){
      const traseira=q?.camera??cameraCauda(fleet,camera.aspect,angle,pitch,zoom)
      camera.position.fromArray(traseira.posicao)
      target.fromArray(traseira.alvo)
      camera.fov=traseira.fov
      camera.far=420
      scene.fog.near=camera.position.distanceTo(target)+fleet.length*4+12
      scene.fog.far=scene.fog.near+50
      uniform.focus.value=-1
    }else if(q){
      camera.position.fromArray(q.camera.posicao)
      target.fromArray(q.camera.alvo)
      camera.fov=q.camera.fov
      if(!overview&&!onboard){
        // Keep the sight line above the fixed belt of trees outside the board.
        const {x,z}=track.board
        const edge=Math.min(x-Math.abs(camera.position.x),z-Math.abs(camera.position.z))
        const lift=T.MathUtils.smoothstep(4-edge,0,8)
        camera.position.y=Math.max(camera.position.y,2+lift*8)
        uniform.focus.value=camera.position.distanceTo(target)
      }
    }
    perto.uPerto.value=overview||onboard||cam===4?0:camera.position.distanceTo(target)*.95
    hora.quadro(camera,head,traffic?.grupos,onboard,document.hidden?0:Math.min(dt,.1))
    ground.userData.montanhas?.userData.neblina(scene.fog.color,hora.nevoa)
    if(!overview){scene.fog.near*=hora.nevoa;scene.fog.far=scene.fog.near+(scene.fog.far+38-scene.fog.near)*hora.nevoa}
    // Sombras: mapa fechado no trem ao conduzir e na maquete inteira na vista aérea.
    const amplo=overview?1:0
    if(scene.userData.sombra!==amplo+state.track.board.id*2+hora.atual){
      scene.userData.sombra=amplo+state.track.board.id*2+hora.atual
      const k=state.track.board.scale,q=overview?Math.max(28*k,state.track.board.z*1.1):17
      Object.assign(sun.shadow.camera,{left:-q,right:q,top:q,bottom:-q,near:1,far:overview?85*k+40:95});sun.shadow.camera.updateProjectionMatrix()
      hora.escala(overview?k:1);sombraDesvio.copy(sun.position)
      sun.shadow.normalBias=overview?.03*k:.018
    }
    if(overview)sun.target.position.set(0,0,0);else sun.target.position.set(Math.round(head.position.x),0,Math.round(head.position.z))
    sun.position.copy(sun.target.position).add(sombraDesvio);sun.target.updateMatrixWorld()
    if(dt>0)for(const obj of objects)obj.userData.passagem?.atualizar(running||(traffic&&!traffic.estado?.pausado)?Math.min(dt,.1):0,traffic?traffic.grupos.flat():fleet)
    pair?.cenario?.atualizar(traffic.estado,hora.atual==='noite')
    const grass=ground.userData.grass
    if(grass.userData.hora!==hora.atual){
      grass.userData.hora=hora.atual
      for(const m of grass.children)if(m.material?.isMeshBasicMaterial)
        m.material.color.setHex(hora.atual==='noite'?0x475578:hora.tarde?0xb49a80:0xffffff)
    }
    if(onboard&&interior.userData.hora!==hora.atual){
      interior.userData.hora=hora.atual
      interior.userData.panel.grupo.traverse(m=>{
        if(m.material?.color.getHex()===0xff4a2a)m.material.emissive.setHex(hora.atual==='noite'?0xff4219:0)
      })
    }
    camera.lookAt(target)
    camera.updateProjectionMatrix();camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*(overview?.045:cam===4?.018:.062),innerWidth,innerHeight)
    // Objects between the camera and the locomotive turn translucent, easing in
    // and out. The aerial view and the editor always show everything opaque.
    let settling=false
    const eye=[camera.position.x,camera.position.y,camera.position.z],focus=[target.x,target.y,target.z]
    const cauda=cam===4&&!editing?(traffic?traffic.grupos[traffic.focus]:fleet):null
    if(cauda)for(let i=0;i<cauda.length;i++){
      pontosCauda[i]??=[0,1,0]
      pontosCauda[i][0]=cauda[i].position.x
      pontosCauda[i][1]=cauda[i].position.y+1
      pontosCauda[i][2]=cauda[i].position.z
    }
    const ease=1-Math.exp(-dt*10)
    for(const obj of objects){
      const data=obj.userData.occ
      if(!fade)data.fade=1
      else{
        let goal=cauda?1:opacityFor(eye,focus,data.x,data.z,data.r,data.h)
        if(cauda)for(let i=0;i<cauda.length&&goal>.301;i++){
          goal=Math.min(goal,opacityFor(eye,pontosCauda[i],data.x,data.z,data.r,data.h,2.35,1.15,1.6,.2))
        }
        data.fade+=(goal-data.fade)*ease
        if(Math.abs(goal-data.fade)<.012)data.fade=goal;else settling=true
      }
      obj.visible=true
      const verde=obj.userData.arvore,v=verde?Math.max(0,(data.fade-.3)/.7):data.fade
      if(verde&&v<.04)obj.visible=false;else applyFade(obj,v)
    }
    if(track.tunnel){
      const {x,z,yaw}=track.tunnel,data=mountain.userData.occ
      // Fade the mountain only in tracking views. Check three sections to
      // cover either portal and the middle of the train's passage.
      let goal=1
      if(fade){
        const dx=head.position.x-x,dz=head.position.z-z
        const along=Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw))
        const across=Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw))
        if(across<2)goal=Math.max(.20,Math.min(1,(along-3.8)/2.7))
        for(const u of [-4,0,4])goal=Math.min(goal,opacityFor(eye,focus,x+u*Math.cos(yaw),z-u*Math.sin(yaw),3.8,5.5))
      }
      data.fade=!fade?1:data.fade+(goal-data.fade)*ease
      if(Math.abs(goal-data.fade)<.012)data.fade=goal;else settling=true
      applyFade(mountain,data.fade)
    }
    fading=settling?(fading+1)%997:0
    const paused=traffic?traffic.paused||traffic.estado.pausado||(pair&&!live):!running
    definirDetalheObra(!!quality.profile.blur)
    if(quality.profile.blur){
      const first=traffic?traffic.grupos[0][0]:head
      if(exhaustHead!==first){
        smoke.liberar()
        exhaustHead=first
        const engines=traffic?traffic.grupos.map(([objeto],i)=>({objeto,modelo:pair?pair.sim.mapa.trens[i].motor:(state.engine+i)%5})):[{objeto:head,modelo:state.engine}]
        smoke.definirLocomotivas(engines)
        exhaustData=engines.map(()=>({v:0,suspenso:false}))
        smoke.sincronizar(quality.profile)
      }
      if(pair&&restart!==pair.reinicios){restart=pair.reinicios;smoke.limpar()}
      smoke.definirLuz(hora.atual)
      smoke.definirCamera(camera,onboard||cam===4)
      if(!paused){
        for(let i=0;i<exhaustData.length;i++){
          const pos=traffic?traffic.grupos[i][0].position:head.position
          exhaustData[i].v=traffic?traffic.estado.trens[i].v:Math.abs(velocity)
          exhaustData[i].suspenso=!!track.tunnel&&dentroDoTunel(track.tunnel,pos.x,pos.z)
        }
        smoke.atualizar(dt,exhaustData)
      }
    }
    if(pair&&!gate.deveDesenhar({pausado:paused,oculto:document.hidden,
      chave:paused?[current,cam,traffic.focus,traffic.grupos[0].length,traffic.grupos[1].length,camera.position.toArray(),camera.quaternion.toArray(),camera.fov,quality.profile.name,fading,head.position.toArray()].join(','):''})){
      requestAnimationFrame(draw);return
    }
    if(quality.profile.blur){
      uniform.near.value=camera.near;uniform.far.value=camera.far
      renderer.setRenderTarget(buffer);renderer.render(scene,camera)
      renderer.setRenderTarget(null);renderer.render(post,flat)
    }else renderer.render(scene,camera)
    overlay.draw(editing&&callbacks.tool()===9&&!edit.selected())
    requestAnimationFrame(draw)
  }
  draw(last)
  function photograph(){
    if(quality.profile.blur)renderer.render(post,flat)
    else renderer.render(scene,camera)
    return canvas.toDataURL('image/jpeg',.94)
  }
  return {preview,quality,graphics,hora,occupied:()=>changeLine(state.track,d,state.cars,diverted,!diverted).active===diverted,diverted:()=>diverted,rebuild,setView,photograph,cancelMove,rotate:edit.rotate,edit(value){editing=value;setView(0)},home(){d=startPosition(state.track,diverted,state.cars,state.dir);setView(0)}}
}
