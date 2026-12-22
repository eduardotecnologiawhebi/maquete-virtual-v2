// Acervo 3D da V2: carrega os modelos feitos no Blender e entrega cópias que compartilham geometria e textura.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {neve,comNeve} from './neve.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// Arquivos ao lado da página: modelos/<id>.glb. VERSAO vem do build e renova o cache a cada publicação.
export const url=arquivo=>arquivo+'?v='+(typeof VERSAO==='string'?VERSAO:'0')

export const relogio={uTempo:{value:0},uVento:{value:1},uNeve:neve.uNeve}
// Árvores entre a câmera e o trem somem aos poucos: uPerto é a distância até onde isso vale (0 = desligado).
export const perto={uPerto:{value:0}}
const VERDES=new Set(['arvore','arvore2','ipe','pinheiro','araucaria','coqueiro'])
const SUMIR=`{float dc=length(vViewPosition);if(dc<uPerto&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>=smoothstep(uPerto*.92,uPerto,dc))discard;}`
function sumirPerto(m){
  const antes=m.onBeforeCompile
  m.onBeforeCompile=(sh,r)=>{
    antes?.call(m,sh,r);Object.assign(sh.uniforms,perto)
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uPerto;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+SUMIR)
  }
  m.customProgramCacheKey=()=>'perto-'+(m.name==='folha'?'folha-v2':'tronco')
}
const acervo=new Map(),comuns={},tingidas=new Map()

// Aparência de cada material do Blender: [rugosidade, metal, reflexo do céu]
const ASPECTO={tinta1:[.40,.04,1],tinta2:[.40,.04,1],fosco:[.86,0,.6],brilho:[.38,.1,1],metal:[.42,.75,1.1]}
function comum(nome){
  if(comuns[nome])return comuns[nome]
  let m
  if(nome==='vidro')m=new T.MeshStandardMaterial({vertexColors:true,roughness:.07,metalness:.35,envMapIntensity:1.7})
  else if(nome==='luz')m=new T.MeshStandardMaterial({vertexColors:true,roughness:.35,emissive:0xffd79a,emissiveIntensity:.12})
  else if(nome==='janela'){
    // Cada janela aponta para um ponto do mapa: algumas ficam acesas à noite, outras não.
    const d=new Uint8Array(32*32*4)
    let s=77;const r=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
    for(let i=0;i<1024;i++){const on=r()>.3,q=on?.65+.35*r():.03,f=r()>.82;d.set([255*q,(f?232:190)*q,(f?215:112)*q,255],i*4)}
    const mapa=new T.DataTexture(d,32,32);mapa.colorSpace=T.SRGBColorSpace;mapa.needsUpdate=true
    m=new T.MeshStandardMaterial({vertexColors:true,roughness:.09,metalness:.3,envMapIntensity:1.6,emissive:0xffffff,emissiveMap:mapa,emissiveIntensity:0})
  }else if(nome==='folha'){
    m=new T.MeshStandardMaterial({vertexColors:true,map:comuns.atlas,alphaTest:.42,side:T.DoubleSide,roughness:.82,envMapIntensity:.55})
    balancarFolhas(m);m.name=nome;sumirPerto(m);comNeve(m,.75)
  }
  m.name=nome
  return comuns[nome]=m
}
function balancarFolhas(m){
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,relogio)
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTempo,uVento;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 pe=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        #else
          vec3 pe=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
        #endif
        float alto=.016*transformed.y+.06*min(max(transformed.y,0.),.5);
        float fase=uTempo*1.25+pe.x*.33+pe.z*.27;
        transformed.x+=(sin(fase)+.45*sin(fase*2.3+position.y*1.7))*alto*uVento;
        transformed.z+=cos(fase*.83)*alto*.7*uVento+sin(uTempo*3.1+position.x*5.+position.y*4.)*.012*uVento;`)
    sh.fragmentShader=sh.fragmentShader
      // a normal esférica da copa vale para os dois lados do cartão
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')
      .replace('#include <map_fragment>',`#include <map_fragment>
        vec2 du=dFdx(vMapUv*1024.),dv=dFdy(vMapUv*1024.);
        diffuseColor.a*=1.+max(0.,.5*log2(max(dot(du,du),dot(dv,dv))))*.24;`)
  }
  m.customProgramCacheKey=()=>'folha-v2'
}
const textura=u=>new Promise((ok,erro)=>new T.TextureLoader().load(u,ok,undefined,()=>erro(Error('Textura '+u))))
export async function carregarTextura(u,{srgb=true,repetir=true,flip=true}={}){
  const t=await textura(u)
  if(srgb)t.colorSpace=T.SRGBColorSpace
  if(repetir)t.wrapS=t.wrapT=T.RepeatWrapping
  t.flipY=flip;t.anisotropy=8;t.needsUpdate=true
  return t
}
const pedidos=new Map()
// Cada modelo pesado tem duas versões: completa (modelos/) e leve (modelos/leve/). O nível de desempenho escolhe.
// MODELOS vem do build: {id:[tem versão leve, materiais usados]}
const FICHAS=typeof MODELOS==='object'?MODELOS:{},NOS_TRILHOS=new Set(['sd40','c39','u28','ft','sw12','ftb','fechado','conteiner','tanque','graneleiro','carvao','cegonha','toras','passageiros'])
let modo='completo'
const usaLeve=id=>!!FICHAS[id]?.[0]&&(modo==='leve'||modo==='misto'&&!NOS_TRILHOS.has(id))
// Troca a versão dos modelos já carregados sem recriar a cena: geometria e textura são substituídas no lugar.
export async function definirDetalhe(perfil){
  modo=perfil.modelos;definirMata(perfil.mata)
  const trocar=[...acervo].filter(([id,a])=>a.leve!==usaLeve(id)&&FICHAS[id]?.[0]).map(([id])=>id)
  if(!trocar.length)return
  const l=await preparar()
  for(const id of trocar)if(acervo.get(id).leve!==usaLeve(id))try{await baixar(id,l)}catch(e){console.warn(e.message)}
  globalThis.dispatchEvent?.(new Event('paintloaded'))
}
let base
const preparar=()=>base??=(async()=>{
  comuns.atlas=await carregarTextura(url('modelos/folhas.webp'),{repetir:false,flip:false})
  await MeshoptDecoder.ready
  const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder)
  return l
})()
async function baixar(id,l){
  let erro
  const leve=usaLeve(id)
  for(let k=0;k<3;k++)try{
    const r=await fetch(url('modelos/'+(leve?'leve/':'')+id+'.glb'))
    if(!r.ok)throw Error('HTTP '+r.status)
    const g=await l.parseAsync(await r.arrayBuffer(),'')
    return registrar(id,g.scene,leve)
  }catch(e){erro=e;await new Promise(ok=>setTimeout(ok,400*(k+1)))}
  pedidos.delete(id)
  throw Error('Modelo '+id+': '+erro.message)
}
// Baixa só o que falta. aviso(0 a 1) serve para a barra de progresso.
export async function garantir(ids,aviso=()=>{}){
  const l=await preparar(),lista=[...new Set(ids)]
  let n=0
  await Promise.all(lista.map(async id=>{
    if(!pedidos.has(id))pedidos.set(id,baixar(id,l))
    await pedidos.get(id);aviso(++n/lista.length)
  }))
}
const VAZIA=()=>{const g=new T.BufferGeometry();for(const [k,n] of [['position',3],['normal',3],['color',3],['uv',2]])g.setAttribute(k,new T.BufferAttribute(new Float32Array(n*3),n));g.setIndex([0,1,2]);g.computeBoundingBox();g.computeBoundingSphere();return g}
function registrar(id,cena,leve=false){
  cena.updateMatrixWorld(true)
  const partes=[],caixa=new T.Box3()
  let mapa=null
  cena.traverse(m=>{if(m.isMesh&&m.material.map)mapa=m.material.map})
  if(mapa)mapa.anisotropy=4
  const meus={}
  cena.traverse(m=>{
    if(!m.isMesh)return
    const nome=m.material.name.replace(/\.\d+$/,''),geo=m.geometry
    // posições compactadas em inteiros voltam para ponto flutuante antes de aplicar a escala do modelo
    const pq=geo.attributes.position,pf=new Float32Array(pq.count*3)
    for(let i=0;i<pq.count;i++){pf[i*3]=pq.getX(i);pf[i*3+1]=pq.getY(i);pf[i*3+2]=pq.getZ(i)}
    geo.setAttribute('position',new T.BufferAttribute(pf,3));geo.boundingBox=null
    geo.applyMatrix4(m.matrixWorld)
    if(!geo.boundingBox)geo.computeBoundingBox()
    geo.computeBoundingSphere();caixa.union(geo.boundingBox)
    let mat
    if(ASPECTO[nome]){
      const [roughness,metalness,envMapIntensity]=ASPECTO[nome]
      mat=meus[nome]??=new T.MeshStandardMaterial({name:nome,vertexColors:true,map:mapa,roughness,metalness,envMapIntensity,side:T.DoubleSide})
      if(VERDES.has(id)&&!mat.userData.perto){mat.userData.perto=true;sumirPerto(mat)}
      if(!NOS_TRILHOS.has(id)&&nome!=='brilho')comNeve(mat,.9)
    }else mat=comum(nome)
    partes.push({nome,geometry:geo,material:mat})
  })
  for(const nome of FICHAS[id]?.[1]??[])if(!partes.some(p=>p.nome===nome))partes.push({nome,geometry:VAZIA(),material:ASPECTO[nome]?new T.MeshStandardMaterial({name:nome,vertexColors:true,map:mapa,roughness:ASPECTO[nome][0],metalness:ASPECTO[nome][1],envMapIntensity:ASPECTO[nome][2],side:T.DoubleSide}):comum(nome)})
  const antes=acervo.get(id)
  if(!antes)return void acervo.set(id,{partes,caixa,leve,mapa})
  for(const p of antes.partes){
    const n=partes.find(q=>q.nome===p.nome)?.geometry??VAZIA(),g=p.geometry
    g.dispose()
    for(const k of Object.keys(g.attributes))if(!n.attributes[k])g.deleteAttribute(k)
    for(const [k,a] of Object.entries(n.attributes))g.setAttribute(k,a)
    g.setIndex(n.index);g.boundingBox=n.boundingBox;g.boundingSphere=n.boundingSphere
  }
  if(antes.mapa&&mapa){antes.mapa.dispose();antes.mapa.source=mapa.source;antes.mapa.needsUpdate=true}
  antes.leve=leve
}
export const existe=id=>acervo.has(id)
export const medidas=id=>acervo.get(id).caixa
export const partesDe=id=>acervo.get(id).partes
function tingir(material,cor){
  const chave=material.uuid+cor
  if(!tingidas.has(chave)){
    const m=material.clone();m.vertexColors=false;m.color.set(cor);tingidas.set(chave,m)
  }
  return tingidas.get(chave)
}
// c1 e c2 trocam as duas pinturas principais do modelo.
export function criar(id,{c1=null,c2=null,sombra=true}={}){
  const g=new T.Group();g.name=id
  for(const p of acervo.get(id).partes){
    const cor=p.nome==='tinta1'?c1:p.nome==='tinta2'?c2:null
    const m=new T.Mesh(p.geometry,cor===null||cor===undefined?p.material:tingir(p.material,cor))
    m.castShadow=sombra;m.receiveShadow=p.nome!=='luz';m.name=p.nome
    g.add(m)
  }
  g.userData.modelo=id
  return g
}
// Muitas cópias em poucas chamadas de desenho. lista: [{x,y,z,s,sy,giro,cor}]
const BLOCO=34,matas=new Set();let mata=1
function definirMata(f){
  if(f===mata)return
  mata=f;for(const r of matas){const m=r.deref();if(m)m.count=Math.ceil(m.userData.todas*f);else matas.delete(r)}
}
const aux=new T.Object3D(),tom=new T.Color()
export function instanciar(id,lista,{sombra=false,cores='folha'}={}){
  const g=new T.Group();g.name='muitos-'+id
  if(!lista.length)return g
  const verde=VERDES.has(id)||id==='capim'||id==='arbusto'||id==='flor',blocos=new Map()
  if(lista.length<48)blocos.set('',lista)
  else for(const o of lista){const k=Math.round(o.x/BLOCO)+','+Math.round(o.z/BLOCO);blocos.has(k)?blocos.get(k).push(o):blocos.set(k,[o])}
  for(const lista of blocos.values())for(const p of acervo.get(id).partes){
    const m=new T.InstancedMesh(p.geometry,p.material,lista.length)
    lista.forEach((o,i)=>{
      aux.position.set(o.x,o.y??0,o.z);aux.scale.set(o.sx??o.s??1,o.sy??o.s??1,o.sz??o.s??1);aux.rotation.set(o.rx??0,o.giro??0,o.rz??0,'YXZ');aux.updateMatrix()
      m.setMatrixAt(i,aux.matrix)
      if(o.cor!==undefined)m.setColorAt(i,cores==='todas'||p.nome===cores?tom.set(o.cor):tom.set(0xffffff))
    })
    m.castShadow=sombra;m.receiveShadow=true;m.name=id+'-'+p.nome
    m.computeBoundingSphere();g.add(m)
    if(verde&&lista.length>3){m.userData.todas=lista.length;m.count=Math.ceil(lista.length*mata);matas.add(new WeakRef(m))}
  }
  return g
}
// Vidros, lâmpadas e janelas acompanham o horário em todos os modelos ao mesmo tempo.
export function definirHora(hora){
  const j=comum('janela'),l=comum('luz')
  j.emissiveIntensity=hora==='noite'?1.5:hora==='tarde'?.75:0
  l.emissiveIntensity=hora==='noite'?2.6:hora==='tarde'?1.5:.12
  comum('vidro').envMapIntensity=hora==='noite'?.7:1.7
}
export const materialFolha=()=>comum('folha')
