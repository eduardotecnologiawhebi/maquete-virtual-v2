import {suspensao} from './balanco.mjs'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {criar} from './acervo.js'
import logoURL from './logo-decalque.png'
export const PI=Math.PI, V=T.Vector3
const molded=new RoundedBoxGeometry(1,1,1,2,.036)
const cube=new T.BoxGeometry(), drum=new T.CylinderGeometry(1,1,1,16), ball=new T.DodecahedronGeometry(1), cone=new T.ConeGeometry(1,1,10)
const paint=new T.MeshStandardMaterial({roughness:.72,metalness:.07})
const tmp=new T.Object3D(), color=new T.Color()
export function rng(seed){
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function canvas(w,h,fn){
  const c=document.createElement('canvas'); c.width=w;c.height=h
  fn(c.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
const labels=new Map()
export function label(group,word,ink,bg,w,h,x,y,z,angle=0){
  const key=[word,ink,bg,w/h].join('/')
  if(!labels.has(key)){
    let map=canvas(512,Math.round(512*h/w),(ctx,W,H)=>{
      if(bg){ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);ctx.strokeStyle=ink;ctx.lineWidth=4;ctx.strokeRect(7,7,W-14,H-14)}
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink
      ctx.font='bold '+H*(bg?.69:.91)+'px Arial, sans-serif'
      ctx.fillText(word,W/2,H*.54,W*(bg?.89:.98))
    })
    labels.set(key,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  }
  const m=new T.Mesh(new T.PlaneGeometry(w,h),labels.get(key))
  m.rotation.y=angle;m.position.set(x,y,z);group.add(m);return m
}
// Instances for repeated parts keep even the rail fasteners in a few draw calls.
export function parts(){
  const group=new T.Group(), batches=new Map()
  function put(geo,c,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    tmp.position.set(x,y,z); tmp.scale.set(w,h,d); tmp.rotation.set(rx,ry,rz,'YXZ');tmp.updateMatrix()
    if(!batches.has(geo)) batches.set(geo,[])
    batches.get(geo).push([tmp.matrix.clone(),c])
  }
  return {group,
    mold:(...a)=>put(molded,...a),box:(...a)=>put(cube,...a),leaf:(...a)=>put(ball,...a),
    tube:(c,x,y,z,r,h,rx=0,rz=0)=>put(drum,c,x,y,z,r,h,r,0,rz,rx),
    cone:(c,x,y,z,r,h)=>put(cone,c,x,y,z,r,h,r),
    finish(shadow=true){
      for(const [geo,list] of batches){
        const m=new T.InstancedMesh(geo,paint,list.length)
        list.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color.set(c))})
        m.castShadow=shadow;m.receiveShadow=true;group.add(m)
      }
      return group
    }
  }
}
// Ordem fixa: o índice fica gravado nos códigos compartilhados.
// [modelo, ferrovia, número, cor, friso, tinta, id no acervo, faróis [x,y,z...]]
export const engines=[
  ['EMD SD40-2','Grand Trunk','5933',0x1f5fae,0xe5402a,'#ffffff','sd40'],
  ['GE U28CG','Santa Fe','351',0xc3222b,0xf4c325,'#ffffff','u28'],
  ['GE C39-8','Norfolk Southern','8209',0x24262b,0xf2f3f0,'#ffffff','c39'],
  ['EMD FT','Rio Grande','546',0x1c1c1f,0xf0bb2e,'#f0bb2e','ft'],
  ['EMD SW1200','Missouri Kansas Texas','3',0x12924e,0xf6c51f,'#f6c51f','sw12']
]
const FAROIS={sd40:[-1.70,1.6],u28:[-1.70,1.575],c39:[-1.73,1.625],ft:[-2.66,1.02],sw12:[-2.24,1.47]}
// Vagões de carga alternados quando a composição pede apenas "carga".
export const CARGAS=['fechado','conteiner','graneleiro','carvao','cegonha','toras']
let occlusion
function contact(group){
  if(!occlusion)occlusion=canvas(128,128,(ctx,w,h)=>{
    const g=ctx.createRadialGradient(64,64,12,64,64,64)
    g.addColorStop(0,'rgba(10,6,3,.9)');g.addColorStop(.65,'rgba(10,6,3,.62)');g.addColorStop(1,'rgba(10,6,3,0)')
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h)
  })
  const m=new T.Mesh(new T.PlaneGeometry(6.7,1.75),new T.MeshBasicMaterial({map:occlusion,transparent:true,depthWrite:false,opacity:.85}))
  m.rotation.x=-PI/2;m.position.y=.179;m.name='contato';group.add(m)
}
// Logo da loja aplicado como decalque nos vagões e no outdoor.
let materialLogo
export function logo(largura,x,y,z,giro=0){
  materialLogo??=new T.MeshStandardMaterial({map:Object.assign(new T.TextureLoader().load(logoURL),{colorSpace:T.SRGBColorSpace,anisotropy:8}),transparent:true,alphaTest:.05,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2})
  const m=new T.Mesh(new T.PlaneGeometry(largura,largura*LOGO),materialLogo)
  m.position.set(x,y,z);m.rotation.y=giro;m.name='logo';m.receiveShadow=true
  return m
}
export const LOGO=0.221
// Decalques próprios: um PNG transparente em src/decalques/<modelo>.png aparece nos dois lados do veículo.
import {decalques} from './decalques/lista.js'
const AREA_DECALQUE={sd40:[.35,1.17,.322,1.1,.32],u28:[.72,1.24,.345,1.2,.3],c39:[.72,1.24,.325,1.1,.3],ft:[.1,1.30,.512,.5,.16],sw12:[-.35,1.10,.325,1.1,.34],tanque:[.75,1.12,.445,1.1,.4],graneleiro:[.2,1.2,.508,1.6,.45],carvao:[1.2,1.15,.53,1.0,.3],cegonha:[0,1.43,.505,1.4,.14],passageiros:[0,1.45,.51,1.6,.09]}
const texDecalque=new Map()
function decalcar(g,id){
  const url=decalques[id],a=AREA_DECALQUE[id]
  if(!url||!a)return
  if(!texDecalque.has(id))texDecalque.set(id,new T.MeshStandardMaterial({map:Object.assign(new T.TextureLoader().load(url),{colorSpace:T.SRGBColorSpace,anisotropy:8}),transparent:true,alphaTest:.05,roughness:.42,polygonOffset:true,polygonOffsetFactor:-2}))
  for(const s of [1,-1]){
    const m=new T.Mesh(new T.PlaneGeometry(a[3],a[4]),texDecalque.get(id));m.position.set(a[0],a[1],s*a[2]);m.rotation.y=s>0?0:PI;m.name='decalque';g.add(m)
  }
}
export function idDoVagao(wagon,tanker){
  if(typeof tanker==='string')return tanker
  return tanker?'tanque':CARGAS[wagon%CARGAS.length]
}
// type: índice da locomotiva. wagon: -1 para a locomotiva ou a posição do vagão. tanker: true, 'passageiros' ou o id do vagão.
export function train(type,wagon=-1,tanker=false,cores={}){
  const engine=wagon<0,id=engine?engines[type][6]:idDoVagao(wagon,tanker)
  const root=new T.Group(),corpo=criar(id,cores)
  root.name=id;root.userData.produto=id;root.userData.modelo=id
  contact(root)
  if(engine){
    root.add(corpo);decalcar(corpo,id)
    return headlights(root,...FAROIS[id])
  }
  if(id==='fechado')for(const s of [1,-1])corpo.add(logo(1.35,s*-1.42,1.22,s*.516,s>0?0:PI))
  if(id==='conteiner')for(const s of [1,-1])corpo.add(logo(1.9,0,1.60,s*.434,s>0?0:PI))
  decalcar(corpo,id)
  // o balanço gira a carroceria sobre a linha dos trilhos
  const pivot=new T.Group();pivot.position.y=.18;corpo.position.y=-.18
  pivot.add(corpo);root.add(pivot)
  root.userData.suspensao=suspensao(pivot,id)
  return root
}
function headlights(root,x,y){
  const lamps=new T.Group(),bulb=new T.MeshBasicMaterial({color:0xfff3cf})
  for(const z of [-.04,.04]){
    const m=new T.Mesh(new T.SphereGeometry(.03,10,8),bulb);m.position.set(x,y,z);lamps.add(m)
  }
  const light=new T.SpotLight(0xffe5aa,24,8,.35,.67)
  light.position.set(x-.08,y,0);light.target.position.set(-6,0,0)
  lamps.add(light,light.target);root.add(lamps);root.userData.lamps=lamps;root.userData.facho=light
  return root
}
