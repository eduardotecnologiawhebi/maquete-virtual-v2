import {criarSolo,filtrarDetalhes as filtrarRiacho} from './terreno.mjs'
import {sobrepoe} from './ocupacao.mjs'
import {recortarSolo} from './recortar.mjs'
import * as T from 'three'
import {parts,PI,rng,label,logo} from './models.js'
import {active,original,route,clearance,total} from './track.js'
import {conflict} from './layout.js'
import {criar,instanciar} from './acervo.js'
import {comNeve} from './neve.js'
import {repetida,solo} from './solo.js'
import {construirVia3D,faixaDeRota} from './via-3d.js'
import {texturas} from './serra-textura.js'
import {montanhas} from './montanhas.js'
import {criarPassagem} from './passagem.js'
import {PECAS} from './pecas.mjs'
function track(branch=null){
  const rota=branch?.at||active.route,comprimento=branch?.length||active.length
  const v=construirVia3D([{...faixaDeRota(rota,comprimento,{fechada:!branch}),lastro:true}],{tex:texturas(),semente:832,pedacos:6})
  for(const m of v.detalhes)m.userData.detalheVia=true
  return v.grupo
}
export const pieces=PECAS.map(p=>p.nome)
const CASAS=[[0xe9c57a,0xffffff],[0xe8e2d0,0x7a8f9a],[0xc9785a,0xf3ead8],[0x9fc0b4,0xffffff]]
const ARVORES=['arvore','arvore2','arvore','ipe'],PINHOS=['pinheiro','araucaria','pinheiro','pinheiro']
// Cada peça do cenário é um modelo do Blender; variant muda espécie ou cor.
export function model(kind,seed=0,nome,op={}){
  const peca=PECAS[kind],g=new T.Group()
  let id=peca.modelo,cores=op.cor!=null?{c1:op.cor}:{}
  if(kind===0)id=ARVORES[seed%4]
  if(kind===1)id=PINHOS[seed%4]
  if(kind===2&&op.cor==null)cores={c1:CASAS[seed%4][0],c2:CASAS[seed%4][1]}
  if(peca.passagem){
    const p=criarPassagem({vias:[0],meia:4.2});g.add(p);g.userData.passagem=p.userData.passagem
  }else g.add(criar(id,cores))
  if(kind===6)for(const s of [-1,1])label(g,nome||'SERRA PAULISTA','#fff1d6','#6b2320',1.72,.27,0,2.05,s*1.045,s>0?0:PI)
  if(id==='outdoor'){g.add(logo(2.7,0,1.66,.05),logo(2.7,0,1.66,-.05,PI))}
  g.userData.produto=peca.modelo;g.userData.modelo=id;g.userData.arvore=kind<2||id==='coqueiro'
  return g
}

// Grama estática em duas escalas com manchas secas, para o tapete não repetir.
function materialChao(map){
  const m=new T.MeshStandardMaterial({map,roughness:1,envMapIntensity:.5})
  m.onBeforeCompile=sh=>{
    sh.uniforms.tTerra={value:solo.terra}
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tTerra;')
      .replace('#include <map_fragment>',`
      vec3 g1=texture2D(map,vMapUv).rgb,g2=texture2D(map,vMapUv*.137+.31).rgb,g3=texture2D(map,vMapUv*.031+.7).rgb;
      vec3 gt=texture2D(tTerra,vMapUv*.8).rgb;
      float seco=smoothstep(.26,.40,g3.g*.6+g2.g*.4);
      vec3 gg=g1*(.55+1.9*g2.g)*mix(vec3(.80,.92,.80),vec3(1.22,1.06,.86),seco);
      diffuseColor.rgb*=mix(gg,gt*1.25,smoothstep(.40,.50,g2.r+g3.r*.6-.12)*.55);`)
  }
  m.customProgramCacheKey=()=>'chao-v2'
  return comNeve(m)
}
export function terrain(river){
  const creek=river?.curso
  const dry=(x,z,m)=>creek?.lago?!creek.amostras.some(p=>
    Math.abs(p.x-x)<m+.14&&p.dir[1]<z+m&&p.esq[1]>z-m):creek?!sobrepoe(creek,x,z,m,m):!river||Math.abs((x-river.x)*river.rumo[0]+(z-river.z)*river.rumo[1])>6+m
  const {scale,x:width,z:depth}=active.board
  const g=parts(),r=rng(4469),{box:b,leaf}=g
  const map=repetida('grama',46*scale,46*scale)
  const ground=new T.Mesh(new T.PlaneGeometry(150*scale,150*scale),materialChao(map))
  ground.geometry.rotateX(-PI/2)
  if(creek){
    ground.geometry.dispose()
    ground.geometry=criarSolo(creek)
  }else if(river){
    const plane=ground.geometry
    ground.geometry=recortarSolo(plane,river)
    plane.dispose()
    // Close the exposed soil at both banks, including the approaches under the bridges.
    const [hx,hz]=river.rumo
    for(const side of [-1,1]){
      const bank=new T.Mesh(new T.BoxGeometry(.08,3,260*scale),new T.MeshStandardMaterial({color:0x756449}))
      bank.position.set(river.x+side*6.04*hx,-1.505,river.z+side*6.04*hz)
      bank.rotation.y=Math.atan2(-hz,hx)
      g.group.add(bank)
    }
  }
  ground.receiveShadow=true;g.group.add(ground,track())
  for(const extra of active.viasExtras||[])g.group.add(track(extra))
  if(active.siding){
    const branch=track(active.siding)
    branch.position.y=.002
    g.group.add(branch)
    g.group.userData.switchLamps=[]
    if(!active.fixed)for(const d of [active.siding.start,active.siding.end]){
      const [x,z,a]=route(d),s=-active.siding.side
      const X=x+s*.85*Math.sin(a),Z=z+s*.85*Math.cos(a)
      b(0x262420,X,.19,Z,.5,.32,.28,a)
      b(0xf5b824,X,.38,Z,.48,.08,.26,a)
      b(0x262420,X,.51,Z,.06,.25,.07,a)
      b(0x222625,X,.72,Z,.18,.36,.38,a)
      const lamp=new T.Mesh(new T.BoxGeometry(.20,.22,.23),new T.MeshBasicMaterial())
      lamp.position.set(X,.72,Z);lamp.rotation.y=a
      g.group.userData.switchLamps.push(lamp)
      g.group.add(lamp)
    }
  }
  // Pequenos afloramentos e moitas acompanham a margem, fora do vão da ponte.
  if(creek?.lago){
    const rand=rng(304)
    for(const p of creek.amostras){
      if(p.x< -55||Math.abs(p.x-creek.pontes[0].x)<3.8||rand()>.22)continue
      const lado=rand()<.5?1:-1,z=lado===1?p.esq[1]:p.dir[1]
      const pedra=rand()<.4
      for(let j=0;j<4;j++){
        const raio=.14+rand()*.37
        leaf((pedra?[0x807969,0xafa18a,0x625f54]:[0x405425,0x617936,0x849d3f])[j%3],
          p.x+rand()-.5,-.05,z+lado*rand()*.5,raio,raio*(pedra?.59:1.25),raio*.76,rand()*3)
      }
    }
  }
  // Serra ao fundo e cinturão de mata fora da área de montagem.
  const alem=Math.max(width,depth)
  const serra=montanhas({rx:Math.max(46,width+26),rz:Math.max(42,depth+26),alcance:150,alto:46,base:-1.2,semente:3+scale})
  g.group.add(serra);g.group.userData.montanhas=serra
  const mata={arvore:[],arvore2:[],ipe:[],pinheiro:[],araucaria:[],coqueiro:[]}
  for(let i=0;i<430*scale;i++){
    let a=r()*2*PI,d=28+r()*17,x=Math.cos(a)*d,z=Math.sin(a)*d
    if(scale>1){
      const edge=Math.min((width+2)/Math.abs(Math.cos(a)),(depth+2)/Math.abs(Math.sin(a)))
      const radius=edge+(d-28)*.95
      x=Math.cos(a)*radius;z=Math.sin(a)*radius
    }else if(Math.abs(z)<18&&Math.abs(x)<28)continue
    if(!dry(x,z,1))continue
    const q=r(),k=Math.sin(x*.11)+Math.cos(z*.13),id=q<.06?'ipe':q<.13?'coqueiro':k>.55?(q<.5?'pinheiro':'araucaria'):q<.55?'arvore':'arvore2'
    const e=.78+r()*.62,v=.80+r()*.34
    mata[id].push({x,z,s:e,sy:e*(.9+r()*.25),giro:r()*6.28,cor:new T.Color(v,v*(.96+r()*.08),v*.94).getHex()})
  }
  for(const [id,l] of Object.entries(mata))g.group.add(instanciar(id,l))
  const detail=parts()
  const moitas=[],flores=[],pedras=[],tufos=[]
  for(let i=0;i<260*scale;i++){
    const x=(r()*54-27)*scale,z=(r()*2-1)*depth
    if(!dry(x,z,.5)||active.touches(x,z,0,0,1.3)||Math.abs(x)<6.4&&Math.abs(z-5)<2.6)continue
    const q=r(),e=.35+r()*.5
    ;(q<.62?moitas:q<.74?flores:pedras).push(q<.74?{x,z,s:e,giro:r()*6.28}:{x,z,y:e*.06,s:e*.34,sy:e*.28,giro:r()*6.28})
  }
  // Capim ao longo da via e em touceiras pelo terreno.
  for(let i=0;i<5200*scale;i++){
    let x,z
    if(i%2){const p=route(total*r()),w=(r()>.5?1:-1)*(1.12+r()**2*2.6);x=p[0]+Math.sin(p[2])*w;z=p[1]+Math.cos(p[2])*w}
    else{x=(r()*56-28)*scale;z=(r()*2-1)*(depth+2);if(Math.sin(x*.7+Math.sin(z*.9)*2)*Math.cos(z*.6)<.12)continue}
    if(!dry(x,z,.25)||active.touches(x,z,0,0,i%2?.98:1.1)||Math.abs(x)<6.2&&Math.abs(z-5)<2.4)continue
    const e=.32+r()*.55,v=.75+r()*.5
    tufos.push({x,z,s:e,sy:e*(.7+r()*.6),giro:r()*3.14,cor:new T.Color(v*(1+r()*.25),v,v*.8).getHex()})
  }
  detail.group.add(instanciar('arbusto',moitas),instanciar('flor',flores),instanciar('pedra',pedras),instanciar('capim',tufos))
  g.group.userData.grass=detail.finish(false)
  g.group.add(g.group.userData.grass)
  return g.finish(false)
}
export function starter(){
  const objects=[[6,0,5,0],[3,8,5.7,0],[5,-7.4,7.6,1],[5,12,7.6,1],[5,10,-7,3]]
  const r=rng(334)
  for(let i=-4;i<=4;i++){
    if(i!==-3&&i!==1)objects.push([2,i*3.38,-3.4+Math.sin(i*7)*.89,i%3===0?1:0])
    objects.push([i%2?1:0,i*3.4+.5+Math.sin(i*2),.27+Math.cos(i*3)*.89,0])
    if(i%3)objects.push([i%2?0:1,i*3.24,-6.4,0])
    if(Math.abs(i)>2)objects.push([4,i*2.65,7.11,0])
  }
  for(let i=0;i<87;i++){
    let x=r()*49-24.5,z=r()*27-13.5
    if(clearance(x,z,original)<2.6||Math.abs(x)<14&&z>-5.2&&z<8)continue
    objects.push([i%3?0:1,+x.toFixed(1),+z.toFixed(1),0])
  }
  for(let x of [-14,-11,-8,7,10,13])objects.push([0,x,3.29,0])
  const layout=[]
  for(const [k,x,z,t] of objects){
    const item=[k,+x.toFixed(1),+z.toFixed(1),t]
    if(!conflict(item,layout,-1,original))layout.push(item)
  }
  return layout
}
