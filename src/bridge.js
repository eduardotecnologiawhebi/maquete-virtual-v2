import {menuVista,cameraBar,barraLuz} from './camera-bar.js'
import {icon} from './icons.js'
import {horario} from './horario.mjs'
import {criarTerreno} from './recorte.js'
import {routes} from './bridge-routes.js'
import * as T from 'three'
import {train,parts,engines} from './models.js'
import {criar} from './acervo.js'
import {relogio,definirHora,definirDetalhe,instanciar} from './acervo.js'
const criarArmazem=()=>criar('armazem')
import {criarPonte} from './ponte.js'
import {criarSinal} from './sinal.js'
import {cenarios} from './patio.mjs'
import {criarRio} from './agua.js'
import {criarPlaca} from './placas.js'
import {criarCancela} from './cancela.js'
import {cab} from './cab.js'
import {criarPainel} from './painel.js'
import {criarFumaca,ehAlto} from './escape.mjs'
import {definirDetalheObra} from './texturas-obra.js'
import {resolution,profiles,qualityKey,qualityControl,opcoes,htmlOpcoes} from './quality.js'
import {railwayAudio} from './sound.js'
import rolling from './rodagem.mp3'
import wheelHits from './rodas.mp3'
import {gallery} from './gallery.js'
import {criarPonte as criarEstado,passoPonte,comandoPonte,pedirOito,veiculos,resumo,sinais,agulhas,ocupaCancela,numeroDeVeiculos,NOME_ALCA} from './ponte-oito.mjs'
import {criarCameraPonte,MODOS} from './ponte-camera.mjs'
import {criarSomPonte} from './ponte-som.mjs'
import {criarMiniatura,focoMiniatura} from './miniatura.js'
import {texturas,montarVia,montarSolo,montarEstradaEPatios,luzesDosGalpoes,criarLampadasDeAgulha} from './ponte-visual.js'

const volumeKey='cordeiros:volume:v1'
const apelidos={acompanhar:'externa',externa:'externa',lateral:'lateral',aerea:'mapa',mapa:'mapa',cabine:'cabine',cauda:'cauda',ultimo:'cauda'}
const nomeAlca=L=>NOME_ALCA[L]

export function bridge(){
  document.body.classList.add('pontePage')
  document.body.innerHTML=`<canvas id="world" aria-label="Dois trens na ponte"></canvas>
  <header class="ptTop ptPanel panel"><strong>Dois trens na ponte</strong><select id="scenario" aria-label="Cenário da ponte"><option>Expresso e cargueiro</option><option>Parada na ponte</option><option>Chegada simultânea</option></select><button id="maquetes" type="button">${icon('tracks')}<span>Maquetes</span></button><a href="#" id="voltar">Voltar à maquete</a></header>
  <section class="ptBottom ptPanel panel" aria-label="Controles da ponte">
    <div id="signals"></div>
    <div id="oitoMsg" role="status" aria-live="polite"></div>
    <div class="ptRow"><button id="trainA" type="button"></button><button id="trainB" type="button"></button>
      <button id="oito" type="button" aria-pressed="false" aria-describedby="oitoMsg" title="Ligar ou desligar o percurso em oito durante a viagem">${icon('branch')}<span>Em oito</span><small id="oitoChip">desligado</small></button>
      <button id="pause" type="button" class="yellow">Pausar</button><button id="again" type="button">Reiniciar</button></div>
    <div class="ptRow ptRow2"><div class="ptFoco" role="group" aria-label="Trem em foco"><button id="focusA" type="button" aria-pressed="true">Foco A</button><button id="focusB" type="button" aria-pressed="false">Foco B</button></div>
      <button id="ptCamera" class="ptCompacto" type="button" aria-label="Câmeras e iluminação">${icon('camera')}<span>Vistas</span></button>
      <button id="sound" type="button" title="Ativar som">${icon('mute')}</button><input id="volume" type="range" min="0" max="100" value="100" aria-label="Volume dos trilhos" title="Volume dos trilhos" hidden>
      <button id="horn" type="button" title="Segure para buzinar (B)" aria-pressed="false">${icon('horn')}<span>Buzina</span></button><button id="graphics" type="button" title="Qualidade gráfica">${icon('graphics')}<span>Gráficos</span></button></div>
  </section>
  <div id="notice" role="status"></div>
  <dialog><div class="heading"><h2></h2><button id="close" title="Fechar">${icon('close')}</button></div><div id="content"></div></dialog>`
  const el=id=>document.getElementById(id)
  const dialog=document.querySelector('dialog'),content=el('content')
  function toast(msg){el('notice').textContent=msg;clearTimeout(toast.t);toast.t=setTimeout(()=>el('notice').textContent='',3800)}
  function mostrar(titulo,html){
    dialog.querySelector('h2').textContent=titulo;content.innerHTML=html;dialog.setAttribute('aria-label',titulo)
    if(!dialog.open){soltarBuzina();dialog.showModal()}
  }
  el('close').onclick=()=>dialog.close()
  dialog.onclick=e=>{if(e.target===dialog){const {left,top,right,bottom}=dialog.getBoundingClientRect();if(e.clientY<top||e.clientY>bottom||e.clientX<left||e.clientX>right)dialog.close()}}
  el('maquetes').onclick=()=>mostrar('Maquetes prontas',gallery())

  // ------------------------------------------------------------------------------------------------ cena
  let mode
  try{mode=localStorage.getItem(qualityKey)}catch{}
  const quality=qualityControl(mode,matchMedia('(pointer: coarse)').matches)
  const renderer=new T.WebGLRenderer({canvas:el('world'),antialias:false})
  const miniatura=criarMiniatura(renderer) // perfil Alto: desfoque de foco raso (como view.js) e bordas suavizadas por MSAA
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),ortho=new T.OrthographicCamera(-40,40,25,-25,.1,400),persp=new T.PerspectiveCamera(34,1,.1,400)
  scene.background=new T.Color(0xb3d6e5)
  const sun=new T.DirectionalLight(0xfff4d5,2.4)
  sun.position.set(-15,35,22)
  Object.assign(sun.shadow.camera,{left:-58,right:58,top:42,bottom:-42,near:1,far:140})
  sun.shadow.normalBias=.02;sun.shadow.bias=-.0002
  const ambiente=new T.HemisphereLight()
  scene.fog=new T.Fog(0xd4dfe0,115,145)
  scene.add(sun,sun.target,ambiente)
  const tex=texturas()
  const p=parts(),b=p.box
  const river=criarRio(),gate=criarCancela()
  scene.add(river.grupo,gate.grupo)
  montarSolo(scene,tex,criarTerreno({scale:1},[0,0],0))
  scene.add(criarPonte())
  for(const route of routes){const ponte=criarPonte();ponte.position.z=route.route(0)[1];scene.add(ponte)}
  gate.grupo.position.set(14,0,0)
  const patio=montarEstradaEPatios(scene,tex)
  for(const [x,z,type] of [[-18,-1.65,'limite40'],[8,1.65,'apito'],[18,-1.65,'limite20'],[15.6,3,'pare']]){
    const plate=criarPlaca(type)
    plate.position.set(x,0,z);plate.rotation.y=Math.PI;scene.add(plate)
  }
  const mataPonte={pinheiro:[],arvore2:[]}
  for(const sign of [-1,1]){
    const depot=criarArmazem()
    depot.position.set(sign*20,0,-8);scene.add(depot)
    for(let i=0;i<40;i++){
      const x=sign*(9+i*1.7),z=(i%2?1:-1)*(24+5*Math.sin(i*8)**2),h=1+(i*37%7)*.07
      mataPonte[i%3?'pinheiro':'arvore2'].push({x,z,s:.8*h,giro:i*1.7})
    }
  }
  scene.add(p.finish(true),instanciar('pinheiro',mataPonte.pinheiro,{sombra:true}),instanciar('arvore2',mataPonte.arvore2,{sombra:true}))
  const via=montarVia(scene,tex,routes)
  const luzesGalpao=luzesDosGalpoes(scene),lampadas=criarLampadasDeAgulha(scene)
  const sinaisPorAlca={}
  const fleet=[0,1].map(i=>{
    const sinal=criarSinal(),sign=i?1:-1
    sinal.grupo.position.set(-28,0,sign*2.8);sinal.grupo.rotation.y=Math.PI
    scene.add(sinal.grupo)
    sinaisPorAlca[i?'S':'N']=sinal
    const cars=[train(i)]
    scene.add(...cars)
    return {cars}
  })
  const grupos=fleet.map(t=>t.cars)
  const cabinas=[0,1].map(m=>{
    const f=cab(engines[m][3]),painel=criarPainel(m)
    painel.grupo.scale.setScalar(.62);painel.grupo.position.set(-.65,.56,0)
    f.add(painel.grupo);f.userData.panel=painel;f.visible=false;scene.add(f);return f
  })
  const fumaca=criarFumaca({cena:scene,camera:persp})
  fumaca.definirLocomotivas([{objeto:fleet[0].cars[0],modelo:0},{objeto:fleet[1].cars[0],modelo:1}])

  // ------------------------------------------------------------------------------------------------ estado e controles
  let dirty=true,S,vInicial=[20,20],paused=false,epoca=0,releaseAt=null,querOito=false,foco='A',camIdx=0
  const hora=horario(scene,sun,ambiente,()=>{dirty=true},location.search)
  hora.ligar(renderer,{relogio,mudou:definirHora})
  const camCtl=criarCameraPonte({aspecto:innerWidth/innerHeight})
  const mostrarCamera=cameraBar(i=>setCamera(i))
  barraLuz(hora,valor=>{hora.selecionar(valor);dirty=true})
  el('ptCamera').onclick=()=>menuVista(mostrar)
  function setCamera(i){
    camIdx=i;camCtl.modo(MODOS[i]);mostrarCamera(i)
    document.body.dataset.pontCam=MODOS[i];acordar();dirty=true
  }
  function setFoco(id){
    foco=id;camCtl.seguir(id)
    el('focusA').setAttribute('aria-pressed',String(id==='A'));el('focusB').setAttribute('aria-pressed',String(id==='B'))
    acordar();dirty=true
  }
  el('focusA').onclick=()=>setFoco('A');el('focusB').onclick=()=>setFoco('B')
  // controles esmaecem sem interação na cabine
  let dimT
  function acordar(){
    clearTimeout(dimT);document.querySelectorAll('.ptPanel').forEach(x=>x.classList.remove('dimmed'))
    if(MODOS[camIdx]==='cabine')dimT=setTimeout(()=>document.querySelectorAll('.ptPanel').forEach(x=>x.classList.add('dimmed')),1800)
  }
  for(const ev of ['pointermove','pointerdown','keydown','touchstart'])addEventListener(ev,acordar,{passive:true})

  function cenarioAtual(){return cenarios[el('scenario').selectedIndex]}
  function resetScene(){
    const scenario=cenarioAtual()
    S=criarEstado(scenario,{oito:querOito})
    vInicial=S.d.trens.map(t=>t.vAlvo||20)
    releaseAt=scenario.comandos[0]?.t??null
    fleet.forEach(({cars},i)=>{
      const count=numeroDeVeiculos(S.d.trens[i])
      while(cars.length<count){
        const car=train(i,cars.length-1,i===0?'passageiros':true)
        cars.push(car);scene.add(car)
      }
      cars.forEach((m,j)=>{m.visible=j<count;m.userData.suspensao?.limpar()})
    })
    epoca++;fumaca.limpar()
    rotular()
  }
  function restart(){resetScene();paused=false;el('pause').textContent='Pausar';dirty=true}
  el('scenario').onchange=()=>{restart();toast('Cenário trocado. Câmera, foco e modo Em oito foram mantidos.')}
  el('again').onclick=()=>{restart();toast('Reiniciado'+(querOito?' em oito':'')+'.')}
  el('pause').onclick=()=>{paused=!paused;el('pause').textContent=paused?'Continuar':'Pausar';dirty=true}
  for(const [i,id] of ['A','B'].entries())el('train'+id).onclick=()=>{
    if(i===1)releaseAt=null
    const alvo=S.ex[id].alvo
    S=comandoPonte(S,id,alvo?0:vInicial[i]||20)
    rotular();dirty=true
  }
  el('oito').onclick=()=>{
    querOito=!querOito
    S=pedirOito(S,querOito)
    rotular();dirty=true
    toast(querOito?'Em oito: pedido para ligar. A troca ocorre sem reiniciar.':'Em oito: pedido para desligar. A troca ocorre sem reiniciar.')
  }
  function rotular(){
    for(const id of ['A','B'])el('train'+id).textContent=(S.ex[id].alvo?'Parar ':'Retomar ')+id
    const o=resumo(S).oito
    el('oito').setAttribute('aria-pressed',String(querOito))
    el('oito').dataset.estado=o.estado
    el('oitoChip').textContent=o.pendente?'sincronizando…':o.pedido?'ligado':'desligado'
    const texto=o.pendente?o.texto:`Em oito: ${o.pedido?'ligado — os trens trocam de alça a cada travessia':'desligado — cada trem repete a sua alça'}.`
    if(el('oitoMsg').textContent!==texto)el('oitoMsg').textContent=texto
  }

  // ------------------------------------------------------------------------------------------------ som
  let volume=100
  try{const s=localStorage.getItem(volumeKey);if(s!==null&&Number.isFinite(+s))volume=Math.min(100,Math.max(0,Math.round(+s)))}catch{}
  el('volume').value=volume;el('volume').style.setProperty('--value',volume+'%')
  const som=criarSomPonte({criarContexto:()=>new AudioContext(),railwayAudio,gravacoes:[rolling,wheelHits],volumeInicial:volume,aoFalhar:()=>{renderSom();toast('Não foi possível tocar a gravação. Toque no alto-falante para tentar de novo.')}})
  function renderSom(){
    el('sound').innerHTML=icon(som.audivel?'sound':'mute');el('sound').title=som.audivel?'Desativar som':'Ativar som'
    el('sound').setAttribute('aria-pressed',String(som.audivel));el('volume').hidden=!som.audivel
  }
  el('sound').onclick=()=>{try{som.alternar()}catch{toast('Som indisponível neste navegador.')};renderSom()}
  el('volume').oninput=e=>{volume=+e.target.value;el('volume').style.setProperty('--value',volume+'%');som.volume(volume);try{localStorage.setItem(volumeKey,volume)}catch{}}
  const horn=el('horn')
  function soltarBuzina(f){if(som.soltar(f))horn.setAttribute('aria-pressed','false')}
  function buzinar(f){if(dialog.open)return;try{if(som.buzinar(f))horn.setAttribute('aria-pressed','true')}catch{}}
  horn.onpointerdown=e=>{if(e.button!==0)return;horn.setPointerCapture(e.pointerId);buzinar(e.pointerId)}
  horn.onpointerup=horn.onpointercancel=horn.onlostpointercapture=e=>soltarBuzina(e.pointerId)
  horn.oncontextmenu=e=>e.preventDefault()
  horn.onclick=e=>{if(e.detail===0&&!som.tocando&&!e.pointerType){buzinar('click');soltarBuzina('click')}}
  const teclaBuzina=e=>e.code==='KeyB'||e.target===horn&&['Space','Enter'].includes(e.code)
  addEventListener('keydown',e=>{
    if(dialog.open||e.altKey||e.ctrlKey||e.metaKey)return
    if(teclaBuzina(e)){e.preventDefault();if(!e.repeat)buzinar(e.code);return}
    if(e.code==='Space'&&e.target===document.body){e.preventDefault();if(!e.repeat)el('pause').click()}
  })
  addEventListener('keyup',e=>{if(teclaBuzina(e))e.preventDefault();soltarBuzina(e.code)})
  addEventListener('blur',()=>soltarBuzina())
  for(const t of ['resize','orientationchange','pagehide'])addEventListener(t,()=>soltarBuzina())
  document.addEventListener('visibilitychange',()=>{if(document.hidden)soltarBuzina()})
  dialog.addEventListener('close',()=>{dirty=true})

  // ------------------------------------------------------------------------------------------------ gráficos
  function aplicarQualidade(){
    definirDetalhe(quality.profile).then(()=>{dirty=true})
    const {shadow}=quality.profile
    sun.castShadow=renderer.shadowMap.enabled=!!shadow
    if(sun.shadow.map&&(!shadow||sun.shadow.mapSize.x!==shadow)){sun.shadow.map.dispose();sun.shadow.map=null}
    if(shadow)sun.shadow.mapSize.setScalar(shadow)
    fumaca.sincronizar(quality.profile)
    definirDetalheObra(!!quality.profile.blur)
    patio.visible=!quality.profile.simples // paletes, barris e meio-fio: só Equilibrado e Alto
    via.userData.detalheVia(!quality.profile.simples) // placas e talas só no Equilibrado e no Alto
    for(const {cars} of fleet)cars[0].userData.detalhar?.(quality.profile.blur) // detalhes extras da locomotiva só no Alto
    resize()
  }
  el('graphics').onclick=()=>{
    mostrar('Desempenho',htmlOpcoes(quality))
    for(const btn of content.querySelectorAll('[data-quality]'))btn.onclick=()=>{
      quality.select(btn.dataset.quality);try{localStorage.setItem(qualityKey,quality.mode)}catch{}
      dialog.close();aplicarQualidade();toast('Desempenho: '+opcoes[btn.dataset.quality][0])
    }
  }

  // ------------------------------------------------------------------------------------------------ ponteiros (câmera)
  const canvas=el('world'),pontos=new Map()
  let dist=0
  const sep=()=>{const [a,b]=pontos.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
  canvas.onpointerdown=e=>{if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);pontos.set(e.pointerId,[e.clientX,e.clientY]);if(pontos.size>1)dist=sep();camCtl.interagir();acordar()}
  canvas.onpointermove=e=>{
    const old=pontos.get(e.pointerId);if(!old)return
    const dx=e.clientX-old[0],dy=e.clientY-old[1];pontos.set(e.pointerId,[e.clientX,e.clientY])
    if(MODOS[camIdx]==='mapa')return
    if(pontos.size>=2){const n=sep();camCtl.zoom(dist/Math.max(1,n));dist=n}
    else camCtl.arrastar(dx,dy)
    dirty=true
  }
  canvas.onpointerup=canvas.onpointercancel=e=>{pontos.delete(e.pointerId);if(!pontos.size)camCtl.soltar();dirty=true}
  canvas.onwheel=e=>{e.preventDefault();if(MODOS[camIdx]!=='mapa'){camCtl.zoom(Math.exp(e.deltaY*.0012));dirty=true}}

  // ------------------------------------------------------------------------------------------------ resize e laço
  function resize(){
    const aspect=innerWidth/innerHeight,w=Math.max(46,24*aspect),h=w/aspect
    Object.assign(ortho,{left:-w,right:w,top:h,bottom:-h})
    ortho.position.set(-4,43,36);ortho.lookAt(0,0,2);ortho.updateProjectionMatrix()
    persp.aspect=aspect;persp.updateProjectionMatrix();camCtl.aspecto(aspect)
    const [bw,bh]=resolution(quality.profile,innerWidth,innerHeight,devicePixelRatio)
    renderer.setSize(bw,bh,false);miniatura.ajustar(bw,bh,quality.profile.blur)
    dirty=true
  }
  addEventListener('resize',resize)
  window.addEventListener('pagehide',()=>fumaca.liberar())
  aplicarQualidade()
  const consulta=new URLSearchParams(location.search)
  const cinicial=apelidos[(consulta.get('camera')||'').toLowerCase()]
  querOito=false
  resetScene()
  if(consulta.get('foco')==='B')setFoco('B')
  setCamera(cinicial?MODOS.indexOf(cinicial):0)
  renderSom()
  let last=performance.now(),opening=1,ultimoTexto='',ultimaSinc=0,sigmaMostrado=0
  const alvo=new T.Vector3()
  function draw(now){
    const dtReal=Math.max(0,Math.min(.25,(now-last)/1000));last=now
    requestAnimationFrame(draw)
    const vivo=!document.hidden&&!dialog.open
    if(document.hidden)return
    const rodando=!paused&&vivo
    if(rodando){
      S=passoPonte(S,dtReal*2)
      if(releaseAt!==null&&S.t>=releaseAt){S=comandoPonte(S,'B',20);releaseAt=null}
    }
    if(quality.sample(dtReal,rodando))aplicarQualidade()
    const iFoco=foco==='A'?0:1,focoSim=S.d.trens[iFoco]
    som.quadro({dtReal,pausado:paused,oculto:document.hidden,dialogo:dialog.open,foco,sigmaM:S.ex[foco].sigma,kmh:focoSim.v,epoca})
    if(paused&&!dirty&&!pontos.size)return
    const P={A:veiculos(S,'A'),B:veiculos(S,'B')}
    river.atualizar(S.t);river.definirHora(hora.atual)
    const noite=hora.atual==='noite'
    luzesGalpao.visible=noite
    for(const [i,id] of ['A','B'].entries()){
      const cars=fleet[i].cars
      P[id].forEach((v,j)=>{
        const car=cars[j]
        car.position.set(v.x,0,v.z);car.rotation.y=v.rotacaoY
        if(j&&rodando&&car.userData.suspensao)car.userData.suspensao.passo(car.position,car.rotation.y,dtReal)
      })
    }
    const sin=sinais(S)
    for(const L of ['N','S'])sinaisPorAlca[L].definir(sin[L]==='livre'?'livre':sin[L]==='pare'?'pare':'atencao')
    lampadas.definir(agulhas(S))
    if(rodando)opening=Math.max(0,Math.min(1,opening+(ocupaCancela(S)?-1:1)*dtReal*1.8*2))
    gate.atualizar(opening,S.t)
    // texto de estado
    const R=resumo(S)
    const texto=R.trens.map(t=>{
      const rot=t.alvo===0?(t.kmh>.05?'Freando':'Parado'):t.motivo?.codigo==='saida'||t.motivo?.codigo==='agulha'?'Aguardando a saída':t.situacao==='na-fila'?(t.kmh<.05?'Aguardando':'Freando'):t.situacao==='passando'||t.situacao==='dentro'?'Via reservada':t.situacao==='aproximando'?'Aproximando':'Retornando'
      return t.id+' · alça '+nomeAlca(t.alca)+' · '+rot+' · '+Math.round(t.kmh)+' km/h'+(t.id===foco?' ◂':'')
    }).join('   /   ')
    if(texto!==ultimoTexto){ultimoTexto=texto;el('signals').textContent=texto}
    rotular()
    // câmera
    const q=camCtl.quadro(P,dtReal)
    const mapa=q.vista==='mapa',cabine=q.vista==='cabine',cam=mapa?ortho:persp
    const headF=fleet[iFoco].cars[0]
    for(const [i,f] of fleet.entries())f.cars[0].visible=!(cabine&&i===iFoco)
    cabinas.forEach((c,m)=>c.visible=cabine&&m===iFoco)
    if(cabine){
      const c=cabinas[iFoco];c.position.copy(headF.position);c.rotation.copy(headF.rotation)
      c.userData.panel.atualizar(focoSim.v,true,false)
      if(c.userData.hora!==hora.atual){c.userData.hora=hora.atual;c.userData.panel.grupo.traverse(m=>{if(m.material?.color.getHex()===0xff4a2a)m.material.emissive.setHex(noite?0xff4219:0)})}
    }
    if(!mapa){
      persp.position.set(...q.posicao);alvo.set(...q.alvo)
      persp.fov=q.fov;persp.near=q.near;persp.far=q.far;persp.updateProjectionMatrix();persp.lookAt(alvo)
      scene.fog.near=cabine?60:115;scene.fog.far=cabine?150:145
    }else{scene.fog.near=115;scene.fog.far=145}
    document.querySelectorAll('.ptPanel').forEach(x=>x.style.setProperty('--ptop',q.controles.opacidade))
    hora.quadro(cam,headF,grupos,cabine,Math.min(dtReal,.1))
    definirDetalheObra(!!quality.profile.blur)
    fumaca.sincronizar(quality.profile)
    if(ehAlto(quality.profile)){
      fumaca.definirLuz(hora.atual);fumaca.definirCamera(cam,cabine||q.vista==='cauda')
      fumaca.atualizar(rodando?dtReal:0,S.d.trens.map(t=>({v:t.v,suspenso:false})))
    }
    if(quality.profile.blur)miniatura.desenhar(scene,cam,focoMiniatura(q.vista,cam,alvo));else renderer.render(scene,cam)
    dirty=false
  }
  draw(last)
}
