// Vitrine: cada produto em uma base giratória, com troca de pintura, horário e link da loja.
import * as T from 'three'
import {garantir,definirDetalhe,criar,medidas,relogio,definirHora} from './acervo.js'
import {carregarSolo,repetida} from './solo.js'
import {horario} from './horario.mjs'
import {PRODUTOS} from './produtos.mjs'
import {foto} from './cartao.js'
import {icon} from './icons.js'
import {construirVia3D} from './via-3d.js'
import {texturas} from './serra-textura.js'
import {logo,train,engines} from './models.js'
const ids=Object.keys(PRODUTOS).filter(id=>id!=='ftb')
const TRENS=['sd40','u28','c39','ft','sw12','fechado','conteiner','tanque','graneleiro','carvao','cegonha','toras','passageiros']
export async function vitrine(pedido){
  const id0=ids.includes(pedido)?pedido:'c39'
  document.body.classList.add('vitrine');document.title='Vitrine 3D · Cordeiro’s Hobby Shop'
  const el=k=>document.getElementById(k),canvas=el('world')
  for(const s of ['nav','main','header .tools'])document.querySelector(s)?.setAttribute('hidden','')
  el('scene').innerHTML=icon('back')+'Início';el('scene').onclick=()=>{location.hash='inicio'}
  const renderer=new T.WebGLRenderer({canvas,antialias:true})
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,300)
  scene.background=new T.Color();scene.fog=new T.Fog(0xffffff,40,160)
  const sun=new T.DirectionalLight(0xffffff,3),sky=new T.HemisphereLight()
  sun.castShadow=true;sun.shadow.mapSize.setScalar(2048);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:80});sun.shadow.normalBias=.015
  scene.add(sun,sun.target,sky)
  const hora=horario(scene,sun,sky,()=>{},location.search)
  hora.ligar(renderer,{relogio,mudou:definirHora})
  definirDetalhe({modelos:'completo',mata:1}) // um produto por vez: sempre com todos os detalhes
  await carregarSolo()
  const mesa=new T.Group();scene.add(mesa)
  const disco=new T.Mesh(new T.CylinderGeometry(1,1.03,.34,96),[new T.MeshStandardMaterial({color:0x5a3b26,roughness:.45}),new T.MeshStandardMaterial({map:repetida('grama',5,5),roughness:1}),new T.MeshStandardMaterial({color:0x3a281b})])
  disco.position.y=-.17;disco.receiveShadow=true;mesa.add(disco)
  const chao=new T.Mesh(new T.CircleGeometry(120,64).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x6f6152,roughness:.95}));chao.position.y=-.36;chao.receiveShadow=true;scene.add(chao)
  const pts=[];for(let i=0;i<=40;i++)pts.push({x:-5+i*.25,y:0,z:0,tx:1,ty:0,tz:0})
  const via=construirVia3D([{pontos:pts,passo:.25,lastro:true}],{tex:texturas(),pedacos:1}).grupo;mesa.add(via)
  const painel=document.createElement('section');painel.id='vitrinePainel'
  painel.innerHTML=`<div class="ficha panel"><small></small><h1></h1><div class="acoes"><a class="yellow" target="_blank" rel="noopener">${icon('bag')}Consulte na loja</a></div>
    <div class="tintas"><label>Pintura <input type="color" id="c1" aria-label="Cor principal"></label><label>Detalhe <input type="color" id="c2" aria-label="Cor de detalhe"></label><button id="original">Original</button></div>
    <div class="luzes" role="group" aria-label="Iluminação">${[['dia','daylight','Dia'],['tarde','sunsetLight','Fim de tarde'],['noite','moonlight','Noite']].map(([v,i,n])=>`<button data-h="${v}" aria-label="${n}">${icon(i)}</button>`).join('')}</div>
    <em>Preço e estoque na loja. A troca de cor é só uma simulação.</em></div>
    <div class="fila panel">${ids.map(id=>`<button data-id="${id}">${foto(id)}</button>`).join('')}</div>`
  document.body.append(painel)
  const $=s=>painel.querySelector(s)
  let peca,atual,c1=null,c2=null,az=-.75,elv=.30,zoom=1,alvoY=.8,dist=9,girando=true
  const hex=c=>'#'+c.getHexString()
  function corDe(nome){const p=peca?.getObjectByName(nome);if(!p)return null;const a=p.geometry.attributes.color,c=new T.Color(a.getX(0),a.getY(0),a.getZ(0));return hex(c)}
  function montar(){
    if(peca)mesa.remove(peca)
    const m=engines.findIndex(e=>e[6]===atual),trem=TRENS.includes(atual)
    peca=trem?(m>=0?train(m,-1,false,{c1,c2}):train(0,0,atual,{c1,c2})):criar(atual,{c1,c2})
    if(peca.userData.facho)peca.userData.facho.castShadow=false
    via.visible=trem
    const b=medidas(atual),t=b.getSize(new T.Vector3()),r=Math.max(3.1,Math.hypot(t.x,t.z)/2+.45)
    if(!trem)peca.position.set(-(b.min.x+b.max.x)/2,0,-(b.min.z+b.max.z)/2)
    disco.scale.set(r,1,r);via.scale.x=r/5
    alvoY=t.y*.45;dist=Math.max(r*3.05,t.y*2.5)
    mesa.add(peca)
  }
  async function escolher(id,lembrar=true){
    atual=id;c1=c2=null
    for(const b of painel.querySelectorAll('[data-id]'))b.setAttribute('aria-pressed',String(b.dataset.id===id))
    const p=PRODUTOS[id];$('small').textContent=p.tipo;$('h1').textContent=p.nome;$('.yellow').href=p.url
    await garantir([id]);if(atual!==id)return
    montar()
    for(const [k,n] of [['c1','tinta1'],['c2','tinta2']]){const c=corDe(n);$('#'+k).parentElement.hidden=!c;if(c)$('#'+k).value=c}
    if(lembrar)try{history.replaceState(null,'','#vitrine-'+id)}catch{}
    painel.querySelector(`[data-id="${id}"]`).scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'})
  }
  for(const b of painel.querySelectorAll('[data-id]'))b.onclick=()=>escolher(b.dataset.id)
  $('#c1').oninput=e=>{c1=parseInt(e.target.value.slice(1),16);montar()}
  $('#c2').oninput=e=>{c2=parseInt(e.target.value.slice(1),16);montar()}
  $('#original').onclick=()=>escolher(atual)
  const luz=()=>{for(const b of painel.querySelectorAll('[data-h]'))b.setAttribute('aria-pressed',String(b.dataset.h===hora.atual))}
  for(const b of painel.querySelectorAll('[data-h]'))b.onclick=()=>{hora.selecionar(b.dataset.h);luz()}
  luz()
  const dedos=new Map();let pinca=0
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);dedos.set(e.pointerId,[e.clientX,e.clientY]);girando=false;pinca=0}
  canvas.onpointermove=e=>{
    const p=dedos.get(e.pointerId);if(!p)return
    dedos.set(e.pointerId,[e.clientX,e.clientY])
    if(dedos.size===2){const [a,b]=[...dedos.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinca)zoom=T.MathUtils.clamp(zoom*pinca/d,.4,1.6);pinca=d;return}
    az-=(e.clientX-p[0])*.007;elv=T.MathUtils.clamp(elv+(e.clientY-p[1])*.005,.04,1.35)
  }
  canvas.onpointerup=canvas.onpointercancel=e=>{dedos.delete(e.pointerId);pinca=0}
  canvas.onwheel=e=>{e.preventDefault();girando=false;zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.4,1.6)}
  function medir(){
    const w=innerWidth,h=innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setSize(w,h,false)
    camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  addEventListener('resize',medir);medir()
  await escolher(id0,!!pedido)
  el('loading')?.remove()
  let antes=performance.now()
  renderer.setAnimationLoop(agora=>{
    const dt=Math.min(.1,(agora-antes)/1000);antes=agora
    if(girando)az+=dt*.22
    const largo=innerWidth>innerHeight*1.1,d=dist*zoom*Math.max(1,1.25/camera.aspect)
    camera.position.set(Math.sin(az)*Math.cos(elv)*d,alvoY+Math.sin(elv)*d,Math.cos(az)*Math.cos(elv)*d);camera.lookAt(0,alvoY,0)
    camera.setViewOffset(innerWidth,innerHeight,largo?-innerWidth*.13:0,innerHeight*(largo?.03:.16),innerWidth,innerHeight)
    hora.quadro(camera,{userData:{lamps:{visible:false}}},peca?.userData.facho?[[peca]]:[],false,dt)
    renderer.render(scene,camera)
  })
}
