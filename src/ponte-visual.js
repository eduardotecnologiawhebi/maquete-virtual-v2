// Acabamento visual da cena "Dois trens na ponte": texturas de grama, brita, madeira, pedra e asfalto geradas em canvas (mesmo padrão de land.js),
// dormentes, trilhos de metal e lastro ao longo das duas voltas, estrada do cruzamento, pátios dos galpões e luzes noturnas dos galpões.
// Materiais, geometrias e texturas são criados UMA vez e reaproveitados; nada é alocado por quadro.
import * as T from 'three'
import {canvas,rng} from './models.js'
import {construirVia3D,faixaDeRota,COR} from './via-3d.js'
import {PATIO,caixasMeioFio} from './detalhes-patio.mjs'

const PI=Math.PI
export function texturas(){
  const r=rng(8123)
  const grama=canvas(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#7a9439';ctx.fillRect(0,0,w,h)
    for(let i=0;i<1500;i++){ctx.fillStyle='hsla('+(43+r()*58)+',47%,'+(18+r()*45)+'%,.13)';ctx.beginPath();ctx.arc(r()*w,r()*h,r()*30,0,PI*2);ctx.fill()}
    for(let i=0;i<60000;i++){ctx.fillStyle='hsla('+(44+r()*63)+',42%,'+(11+r()*69)+'%,.5)';ctx.fillRect(r()*w,r()*h,1+r()*3,1+r()*4)}
  })
  const brita=canvas(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#8b8982';ctx.fillRect(0,0,w,h)
    for(let i=0;i<5200;i++){const g=90+r()*100|0;ctx.fillStyle='rgb('+g+','+(g-3)+','+(g-8)+')';ctx.beginPath();ctx.ellipse(r()*w,r()*h,1+r()*2.6,1+r()*2,r()*PI,0,PI*2);ctx.fill()}
  })
  const madeira=canvas(128,128,(ctx,w,h)=>{
    ctx.fillStyle='#5a4333';ctx.fillRect(0,0,w,h)
    for(let i=0;i<46;i++){ctx.strokeStyle='hsla(26,'+(25+r()*20)+'%,'+(14+r()*22)+'%,.55)';ctx.lineWidth=.6+r()*1.4;ctx.beginPath();const y=r()*h;ctx.moveTo(0,y);ctx.bezierCurveTo(w*.3,y+r()*6-3,w*.6,y+r()*6-3,w,y+r()*4-2);ctx.stroke()}
  })
  const pedra=canvas(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#8f8a7d';ctx.fillRect(0,0,w,h)
    for(let y=0;y<h;y+=32)for(let x=((y/32)%2)*32;x<w+64;x+=64){const g=118+r()*40|0;ctx.fillStyle='rgb('+g+','+(g-4)+','+(g-14)+')';ctx.fillRect(x+2,y+2,60,28)}
    ctx.strokeStyle='#5d5a52';ctx.lineWidth=2
    for(let y=0;y<=h;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  })
  const asfalto=canvas(128,256,(ctx,w,h)=>{
    ctx.fillStyle='#5e605f';ctx.fillRect(0,0,w,h)
    for(let i=0;i<2600;i++){const g=70+r()*70|0;ctx.fillStyle='rgba('+g+','+g+','+g+',.55)';ctx.fillRect(r()*w,r()*h,1+r()*2,1+r()*2)}
    ctx.fillStyle='#dcd4a6';for(let y=8;y<h;y+=48)ctx.fillRect(w/2-2,y,4,24)
  })
  for(const t of [grama,brita,madeira,pedra])t.wrapS=t.wrapT=T.RepeatWrapping
  asfalto.wrapS=asfalto.wrapT=T.RepeatWrapping
  return {grama,brita,madeira,pedra,asfalto}
}

// Linhas: mesmo perfil de via de land.js (dormente a cada 0,25 u, placas, juntas, trilho de aço contínuo e lastro de brita), via src/via-3d.js.
// `rotas` = [{route, length, inicioComum, fimComum}]. O trecho comum às duas rotas é desenhado só pela rota 0 (sem malhas duplicadas);
// o lastro não passa sob a estrada do cruzamento. Retorna o grupo, com `userData.detalheVia(ativo)` para ocultar placas e talas no perfil Leve.
export function montarVia(scene,tex,rotas,{estradaX=14}={}){
  // Pontos da rota 0 em grade de 0,5 u: as rotas seguintes não desenham dormentes nem trilhos onde coincidem (junções), evitando brilho intermitente (z-fighting).
  const grade=new Map(),r0=rotas[0],n0=Math.ceil(r0.length/.25)
  for(let j=0;j<n0;j++){const [x,z]=r0.route(j*r0.length/n0),k=Math.round(x/.5)+','+Math.round(z/.5);(grade.get(k)??grade.set(k,[]).get(k)).push([x,z])}
  const colado=(x,z)=>{
    const cx=Math.round(x/.5),cz=Math.round(z/.5)
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const [px,pz] of grade.get((cx+a)+','+(cz+b))??[])if(Math.hypot(x-px,z-pz)<JUNCAO_COLADA)return true
    return false
  }
  const faixas=rotas.map((r,id)=>{
    const f=faixaDeRota(r.route,r.length,{marcar:(d,p,j,n)=>{
      const janela=d>=r.inicioComum-6&&d<r.fimComum+6
      const comum=id&&(d>=r.inicioComum&&d<r.fimComum||janela&&colado(p[0],p[1]))
      const sobreEstrada=!id&&Math.abs(p[0]-estradaX)<1.45&&Math.abs(p[1])<.5
      return {via:!comum,lastro:!sobreEstrada,dorm:j<n}
    }})
    f.lastro=true
    return f
  })
  const v=construirVia3D(faixas,{tex,pedacos:4,cada:1,tintes:COR.dormentesClaros})
  v.grupo.name='lastro';v.grupo.userData.estat=v.estat
  v.grupo.userData.detalheVia=ativo=>{for(const m of v.detalhes)m.visible=!!ativo}
  scene.add(v.grupo)
  return v.grupo
}
export const JUNCAO_COLADA=.2

export function montarSolo(scene,tex,geoTerreno){
  const m=tex.grama.clone();m.repeat.set(15,15);m.needsUpdate=true
  const chao=new T.Mesh(geoTerreno,new T.MeshStandardMaterial({map:m,roughness:1}));chao.receiveShadow=true;scene.add(chao)
  const lado=tex.grama.clone();lado.repeat.set(10,20);lado.needsUpdate=true
  for(const s of [-1,1]){
    const f=new T.Mesh(new T.BoxGeometry(200,4,400),new T.MeshStandardMaterial({map:lado,roughness:1}))
    f.position.set(s*106,-2.02,0);f.receiveShadow=true;scene.add(f)
  }
}

// Estrada de asfalto que cruza a via (a cancela fica nela) e calçada/pátio de pedra e brita diante dos galpões.
export function montarEstradaEPatios(scene,tex){
  const est=tex.asfalto.clone();est.repeat.set(1,5);est.needsUpdate=true
  const rua=new T.Mesh(new T.PlaneGeometry(2.3,21),new T.MeshStandardMaterial({map:est,roughness:.9}))
  rua.rotation.x=-PI/2;rua.position.set(14,.045,3);rua.receiveShadow=true;scene.add(rua)
  const ped=tex.pedra.clone();ped.repeat.set(4,.7);ped.needsUpdate=true
  const bri=tex.brita.clone();bri.repeat.set(5,3);bri.needsUpdate=true
  for(const s of [-1,1]){
    const calcada=new T.Mesh(new T.PlaneGeometry(8.6,1.5),new T.MeshStandardMaterial({map:ped,roughness:.8}))
    calcada.rotation.x=-PI/2;calcada.position.set(s*20,.022,-5.4);calcada.receiveShadow=true;scene.add(calcada)
    const patio=new T.Mesh(new T.PlaneGeometry(10.5,6),new T.MeshStandardMaterial({map:bri,roughness:.95}))
    patio.rotation.x=-PI/2;patio.position.set(s*20,.012,-4.5);patio.receiveShadow=true;scene.add(patio)
  }
  const det=detalhesDoPatio();scene.add(det)
  return det
}

// Posições do que fica no pátio de cada galpão (relativas ao centro X = ±20): longe da via (z ≤ −3,2), da estrada (|x| ≥ 16,4) e da cancela.
// Paletes empilhados com caixotes, barris e meio-fio de pedra no pátio dos galpões: duas malhas instanciadas (caixas e cilindros), materiais compartilhados.
export function detalhesDoPatio(){
  const g=new T.Group();g.name='patio-detalhes'
  const caixas=[],barris=[],o=new T.Object3D()
  for(const s of [-1,1])for(const [dx,dz] of PATIO.paletes){
    const X=s*PATIO.centroX+dx*s,Z=PATIO.z+dz
    caixas.push([X,.05,Z,.62,.1,.46,0x8a6a45,0]) // palete
    caixas.push([X,.16,Z,.5,.12,.38,0x9a7a52,.1]) // caixote
    if(Math.abs(dx)<3)caixas.push([X,.28,Z,.42,.12,.32,0xb08a5b,.35])
  }
  for(const s of [-1,1])for(const [dx,dz] of PATIO.barris)barris.push([s*(PATIO.centroX+dx),.14,PATIO.z+dz-.5,.13,.28,dx%2?0x2f6d8a:0xa8402e])
  // meio-fio de concreto nas bordas do pátio (fundo e lado externo, longe da via e da estrada): na mesma malha das caixas (cor por instância)
  for(const {x,z,w,d} of caixasMeioFio())caixas.push([x,.05,z,w,.1,d,0x9a968c,0])
  const cb=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({roughness:.9}),caixas.length),cc=new T.Color()
  caixas.forEach(([x,y,z,w,h,d,hex,ry],i)=>{o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.set(0,ry,0);o.updateMatrix();cb.setMatrixAt(i,o.matrix);cb.setColorAt(i,cc.set(hex))})
  const cl=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,14),new T.MeshStandardMaterial({roughness:.7,metalness:.2}),barris.length)
  barris.forEach(([x,y,z,r,h,hex],i)=>{o.position.set(x,y,z);o.scale.set(r,h,r);o.rotation.set(0,0,0);o.updateMatrix();cl.setMatrixAt(i,o.matrix);cl.setColorAt(i,cc.set(hex))})
  for(const m of [cb,cl]){m.castShadow=true;m.receiveShadow=true;m.computeBoundingBox();m.computeBoundingSphere();g.add(m)}
  return g
}

// Janelas e lâmpadas acesas dos galpões, visíveis só à noite (um material, instâncias). Âmbar contido (0xe3a85e): não vira brilho no escuro.
export function luzesDosGalpoes(scene){
  const mat=new T.MeshBasicMaterial({color:0xe3a85e}) ,g=new T.Group(),plano=new T.PlaneGeometry(1,1),lista=[]
  for(const s of [-1,1]){
    const X=s*20,Z=-8
    for(const x of [-2.8,-1,1,2.8])lista.push([X+x,1.65,Z-1.75-.03,.6,.66,PI]) // janelas dos fundos
    for(const e of [-1,1])lista.push([X+e*(3.9+.03),1.62,Z-.4,.64,.64,e*PI/2]) // empenas
    for(const x of [-2.4,0,2.4])lista.push([X+x,2.28,Z+.95+.15,.9,.16,0]) // lâmpadas sobre as portas da doca
  }
  const m=new T.InstancedMesh(plano,mat,lista.length),o=new T.Object3D()
  lista.forEach(([x,y,z,w,h,ry],i)=>{o.position.set(x,y,z);o.rotation.set(0,ry,0);o.scale.set(w,h,1);o.updateMatrix();m.setMatrixAt(i,o.matrix)})
  g.add(m);g.visible=false;scene.add(g)
  return g
}

// Agulhas: pequenas caixas com lâmpada nas duas junções (verde = alça norte, âmbar = alça sul, cinza = livre).
export function criarLampadasDeAgulha(scene){
  const caixa=new T.BoxGeometry(.5,.32,.28),corpo=new T.MeshStandardMaterial({color:0x262420,roughness:.7}),lamp=new T.BoxGeometry(.2,.22,.23)
  const lados={}
  for(const [nome,x,z] of [['oeste',-23.4,1.45],['leste',23.4,-1.45]]){
    const g=new T.Group();g.position.set(x,0,z)
    const b=new T.Mesh(caixa,corpo);b.position.y=.2
    const poste=new T.Mesh(new T.CylinderGeometry(.04,.04,.45,8),corpo);poste.position.y=.5
    const l=new T.Mesh(lamp,new T.MeshBasicMaterial({color:0x777777}));l.position.y=.78
    g.add(b,poste,l);scene.add(g);lados[nome]=l
  }
  return {definir(ag){for(const k of ['oeste','leste']){const a=ag[k];lados[k].material.color.setHex(!a.travada?0x777777:a.linha==='N'?0x47ff93:0xffbe14)}}}
}
