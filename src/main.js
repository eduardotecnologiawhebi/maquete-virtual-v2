import {atalhos} from './atalhos.js'
import {menuVista,cameraBar,barraLuz,horarios} from './camera-bar.js'
import {experienciaDoHash,criarControlador} from './experiencias.mjs'
import {pairControls} from './pair-controls.js'
import {criarCurso} from './curso.mjs'
import {pecasAtingidas as molhadas} from './ocupacao.mjs'
import {rivers} from './river-examples.js'
import {validarRio} from './validar.mjs'
import {faixa,pecasAtingidas} from './faixa.mjs'
import {footprint as riverFootprint} from './layout.js'
import {study} from './study.js'
import {TIPOS,ROTULOS,limiteVagoes,validarComposicao} from './composicao.mjs'
import {gallery} from './gallery.js'
import {opcoes,htmlOpcoes} from './quality.js'
import {addSiding} from './siding.js'
import {setMountain} from './mountain.js'
import {openTunnel} from './tunnel-editor.js'
import {editHistory} from './history.js'
import {openShop} from './shop.js'
import {openTurnout} from './turnout.js'
import {openMap} from './resize.js'
import {original} from './track.js'
import {encode,decode} from './storage.js'
import {openPlanner} from './planner.js'
import rolling from './rodagem.mp3'
import wheelHits from './rodas.mp3'
import {railwayAudio} from './sound.js'
import {createView} from './view.js'
import {blocked,relocate,conflict,MAX_KMH,CRUISE} from './layout.js'
import {starter,pieces} from './land.js'
import {engines} from './models.js'
import {icon} from './icons.js'
import {garantir} from './acervo.js'
import {mostrarProduto,foto} from './cartao.js'
import {PECAS} from './pecas.mjs'
import {VAGOES_V2} from './composicao.mjs'
import {encaixarPassagem,ehPassagem} from './layout.js'

const $=s=>document.querySelector(s), id=k=>document.getElementById(k)
const click=(key,fn)=>id(key).onclick=fn
const dialog=$('dialog'),content=id('content'),key='cordeiros:serra:v2'
document.querySelectorAll('s').forEach(el=>el.innerHTML=icon(el.dataset.i))
function toast(msg){
  id('notice').textContent=msg;clearTimeout(toast.timer)
  toast.timer=setTimeout(()=>id('notice').textContent='',3500)
}
function show(title,body){
  $('h2').textContent=title;content.innerHTML=body
  if(editing)view.cancelMove()
  dialog.setAttribute('aria-label',title) // o diálogo passa a ter nome acessível
  if(!dialog.open){releaseHorn();dialog.showModal()}
  // trocar o conteúdo com um botão focado o destrói e o foco cai no <body>: devolve para o primeiro controle do diálogo
  if(!dialog.contains(document.activeElement))(content.querySelector('input,button,a[href]')||$('#close')).focus({preventScroll:true})
  updateMotor()
}
click('close',()=>dialog.close())
dialog.onclick=e=>{if(e.target===dialog){
  const {left,top,right,bottom}=dialog.getBoundingClientRect()
  if(dialog.classList.contains('traffic'))return
  if(e.clientY<top||e.clientY>bottom||e.clientX<left||e.clientX>right)dialog.close()
}}

const state={river:null,track:original,divert:false,items:starter(),cores:null,clima:'limpo',engine:0,cars:3,speed:CRUISE,run:true,dir:1,light:true}
const demo=location.hash==='#serra'
const creekDemo=location.hash==='#riacho'
const riverDemo=creekDemo||location.hash==="#vale" 
const pairId=experienciaDoHash(location.hash)
let guest=!!pairId||riverDemo||demo||location.hash.startsWith('#m=')
try{
  if(pairId){
    const pair=criarControlador({id:pairId})
    const {track,items,trens}=pair.sim.mapa
    Object.assign(state,{pair,river:pair.sim.mapa.river??null,track:{...track,fixed:true},items,engine:trens[0].motor,types:trens[0].composicao,cars:trens[0].composicao.length})
  }else if(creekDemo)Object.assign(state,decode(rivers.find(r=>r.riacho).codigo))
  else if(riverDemo)Object.assign(state,decode(rivers[2].codigo))
  else if(demo){
    const track=setMountain(addSiding(original,0,1,[17,95]),{index:2,tick:56})
    const items=relocate(state.items,track,blocked(state.items,track))
    if(!items)throw Error()
    Object.assign(state,{track,items,divert:true,engine:2,speed:24})
  }else if(guest){
    Object.assign(state,decode(location.hash.slice(3)))
  }else{
    const saved=localStorage.getItem(key)
    if(saved)Object.assign(state,decode(saved))
  }
}catch{
  guest=true
  toast('Não foi possível ler a maquete. A cena inicial abriu como cópia.')
}
// Guarda a cópia editada só no histórico desta aba antes de sair dela.
// Voltar recupera a viagem sem substituir a maquete do navegador.
document.addEventListener('click',event=>{
  if(!guest||state.pair||event.defaultPrevented||!event.target.closest('a[href^="#"]'))return
  try{history.replaceState(history.state,'','#m='+encode(state))}catch{}
})
function save(manual=false){
  if(guest&&!manual)return
  try{
    localStorage.setItem(key,encode(state))
    if(guest){guest=false;id('save').classList.remove('lit');try{history.replaceState(null,'',location.href.split('#')[0]+'#montar')}catch{}}
    if(manual)toast('Maquete salva neste navegador.')
  }catch{toast('Não foi possível salvar. Copie o código em Compartilhar.')}
}
click('save',()=>{
  if(!guest)return save(true)
  show('Salvar esta maquete?','<p>Esta cópia substituirá a maquete salva neste navegador.</p><button id="replace" class="yellow">Substituir e salvar</button>')
  click('replace',()=>{dialog.close();save(true)})
})
function share(){
  const online=location.protocol==='https:'&&!['localhost','127.0.0.1'].includes(location.hostname)
  const data=online?location.href.split('#')[0]+'#m='+encode(state):encode(state)
  const url='https://wa.me/?text='+encodeURIComponent(online?'Veja minha maquete da Cordeiro’s! '+data:'Minha maquete da Cordeiro’s. Cole em Compartilhar > Abrir código no protótipo. '+data)
  show('Compartilhar maquete','<p>'+(online?'Envie uma cópia da sua maquete. Seu original fica neste navegador.':'Nesta prévia local, envie o código para quem também tiver o protótipo. No site publicado, o WhatsApp receberá um link direto.')+'</p><input id="code" aria-label="Código ou link da maquete" readonly><button id="copy" class="yellow">Copiar '+(online?'link':'código')+'</button><a href="'+url+'" target="_blank" rel="noopener">Compartilhar no WhatsApp</a><button id="import">Abrir código</button>')
  id('code').value=data
  click('copy',async()=>{
    id('code').select()
    try{await navigator.clipboard.writeText(data);id('copy').textContent='Copiado!'}catch{id('copy').textContent='Use a opção Copiar do navegador'}
  })
  click('import',()=>{
    show('Abrir uma cópia','<p>A maquete salva neste navegador será mantida.</p><input id="incoming" placeholder="Cole o código ou link" maxlength="9000"><button class="yellow" id="open">Abrir</button>')
    click('open',()=>{
      try{
        Object.assign(state,decode(id('incoming').value.trim().split('#m=').pop()))
        guest=true;historyEdits.clear();dialog.close();view.rebuild();mode(false);sync();guestNotice()
      }catch{$('#content p').textContent='Código inválido. Confira se copiou o conteúdo completo.'}
    })
  })
}
function guestNotice(){
  id('save').classList.add('lit')
  toast('Você está em uma cópia. Use Salvar para mantê-la neste navegador.')
}
click('share',share)
click('shop',()=>openShop(state,show))
if(!state.pair)id('scene').innerHTML=icon('mountain')+'Monte a sua'+icon('down')
let view,editing=false,tool=0,cam=0
const historyEdits=editHistory()
function lineStatus(){
  const button=id('line')
  button.hidden=!state.track.siding
  id('driving').classList.toggle('hasLoop',!button.hidden)
  id('siding').classList.toggle('installed',!button.hidden)
  id('tunnel').classList.toggle('installed',!!state.track.tunnel)
  if(button.hidden)return
  const pending=state.divert!==view.diverted()
  const name=state.divert?'Desvio':'Principal'
  button.querySelector('span').textContent=(pending?'→ ':'')+name
  button.title=pending?'Cancelar troca de via':state.divert?'Usar via principal':'Usar desvio'
  button.setAttribute('aria-label',button.title)
  button.classList.toggle('lit',state.divert)
  button.classList.toggle('queued',pending)
}
click('line',()=>{
  state.divert=!state.divert
  lineStatus();save()
  const name=state.divert?'Desvio':'Via principal'
  if(state.divert!==view.diverted()&&view.occupied())toast(name+' após a passagem de todo o trem.')
  else toast(state.divert?'Desvio selecionado.':'Via principal selecionada.')
})
function sync(){
  lineStatus()
  let engine=engines[state.engine]
  $('#engine strong').textContent=engine[0];$('#engine small').textContent=engine[1]+' • '+engine[2]
  id('preview').innerHTML=foto(engine[6])
  id('rate').max=MAX_KMH;id('rate').value=state.speed
  id('rate').style.setProperty('--value',state.speed/MAX_KMH*100+'%')
  id('setpoint').textContent=state.speed+' km/h'
  if(!state.run)displaySpeed(0)
  id('play').innerHTML=icon(state.run?'pause':'play')
  id('play').title=state.run?'Pausar':'Iniciar'
  id('light').classList.toggle('lit',state.light);id('reverse').classList.toggle('lit',state.dir<0)
  $('#reverse span').textContent=state.dir<0?'Em ré':'Inverter'
  id('undo').disabled=!historyEdits.canUndo
  id('redo').disabled=!historyEdits.canRedo
  updateMotor()
}
function cabeTrem(track){
  const max=limiteVagoes(track)
  if(state.cars<=max)return true
  toast('Reduza a composição para até '+max+' vagões antes de mudar a via.')
  return false
}
const corHex=c=>'#'+(c??0).toString(16).padStart(6,'0')
function trainMenu(){
  if(state.pair)return
  const max=limiteVagoes(state.track)
  const formation=validarComposicao(state.types||state.cars)
  const rows=formation.composicao.map((tipo,i)=>`<label class="carRow">Vagão ${i+1}<select data-car="${i}">${Object.entries({...ROTULOS,...VAGOES_V2}).map(([t,n])=>`<option value="${t}" ${t===tipo?'selected':''}>${n}</option>`).join('')}</select><input type="color" data-cor="${i}" value="${corHex(state.cores?.v?.[i]??0xd9d9d9)}" aria-label="Cor do vagão ${i+1}"></label>`).join('')
  show('Montar composição',engines.map((e,i)=>'<button class="choice '+(i===state.engine?'selected':'')+'" data-engine="'+i+'">'+foto(e[6])+'<span><strong>'+e[0]+'</strong><small>'+e[1]+' • '+e[2]+'</small></span></button>').join('')+
    '<div class="tintas"><label>Pintura <input type="color" id="corL0" value="'+corHex(state.cores?.l?.[0]??engines[state.engine][3])+'"></label><label>Detalhe <input type="color" id="corL1" value="'+corHex(state.cores?.l?.[1]??engines[state.engine][4])+'"></label><button id="corOriginal">Cores originais</button></div>'+
    '<div class="qty"><button id="less" title="Retirar vagão">'+icon('minus')+'</button><span>'+state.cars+(state.cars===1?' vagão':' vagões')+'</span><button id="more" title="Acrescentar vagão">'+icon('plus')+'</button></div>'+rows+'<small>'+formation.comprimentoM.toFixed(1).replace('.',',')+' m simulados · Limite da via: '+max+' vagões</small><button id="ready" class="yellow">Pronto</button>')
  const change=()=>{view.rebuild();sync();save();trainMenu()}
  const pintar=()=>{view.rebuild();save()}
  const cores=()=>state.cores??={l:[null,null],v:[]}
  for(const k of [0,1])id('corL'+k).onchange=e=>{cores().l[k]=parseInt(e.target.value.slice(1),16);pintar()}
  for(const c of content.querySelectorAll('[data-cor]'))c.onchange=()=>{const v=cores().v;while(v.length<=+c.dataset.cor)v.push(null);v[+c.dataset.cor]=parseInt(c.value.slice(1),16);pintar()}
  click('corOriginal',()=>{state.cores=null;change()})
  content.querySelectorAll('[data-engine]').forEach(btn=>btn.onclick=async()=>{
    const n=+btn.dataset.engine
    try{await garantir([engines[n][6]])}catch{return toast('Sem conexão para baixar esta locomotiva.')}
    state.engine=n;if(state.cores)state.cores.l=[null,null];change()
  })
  id('less').disabled=!state.cars;id('more').disabled=state.cars>=max
  const setCars=async types=>{
    try{await garantir(types.filter(t=>Object.hasOwn(VAGOES_V2,t)))}catch{return toast('Sem conexão para baixar este vagão.')}
    state.types=types;state.cars=types.length;change()
  }
  for(const select of content.querySelectorAll('[data-car]'))select.onchange=()=>{
    const types=formation.composicao.slice();types[+select.dataset.car]=select.value;setCars(types)
  }
  click('less',()=>setCars(formation.composicao.slice(0,-1)))
  click('more',()=>setCars([...formation.composicao,'carga']))
  click('ready',()=>dialog.close())
}
click('engine',trainMenu)
function graphicsButton(){
  const {mode,profile}=view.quality
  const label=mode==='auto'?'Auto · '+profile.name:profile.name
  return '<button id="graphics" class="choice">'+icon('graphics')+'Desempenho e luz <small>'+label+'</small></button>'
}
let atualizarLuz
function mudarHorario(periodo){
  view.hora.selecionar(periodo,state.track.board.scale)
  if(!state.pair&&!state.light&&periodo!=='dia')toast('Use Faróis para iluminar a via')
}
function graphicsMenu(){
  const periodo=view.hora.atual
  show('Desempenho e luz',`<div class="timeOfDay" role="group" aria-label="Iluminação">
    ${horarios.map(([valor,nome])=>`<button data-time="${valor}" aria-pressed="${periodo===valor}">${nome}</button>`).join('')}</div>`+htmlOpcoes(view.quality))
  for(const btn of content.querySelectorAll('[data-time]'))btn.onclick=()=>{
    dialog.close()
    mudarHorario(btn.dataset.time)
    atualizarLuz()
  }
  for(const btn of content.querySelectorAll('[data-quality]'))btn.onclick=()=>{
    view.graphics(btn.dataset.quality)
    dialog.close()
    toast('Desempenho: '+opcoes[btn.dataset.quality][0])
  }
}
import {cameras} from './camera-mode.js'
const deck=$('#driving .deck')
let dimTimer
function revealControls(){
  clearTimeout(dimTimer)
  deck.classList.remove('dimmed')
}
function dimLater(){
  revealControls()
  if(cam===3)dimTimer=setTimeout(()=>deck.classList.add('dimmed'),1600)
}
deck.addEventListener('pointerenter',revealControls)
deck.addEventListener('pointerdown',revealControls)
deck.addEventListener('pointerleave',dimLater)
deck.addEventListener('pointercancel',dimLater)
deck.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')dimLater()})
const mostrarCamera=state.pair?null:cameraBar(cameraMode)
mostrarCamera?.(0)
function cameraMode(i){
  mostrarCamera?.(i)
  cam=i;view.setView(i);$('#camera span').textContent=cameras[i]
  dimLater()
}
click('camera',()=>{
  menuVista(show,graphicsButton()+'<p>Arraste para mudar a vista. Use a roda do mouse ou dois dedos para aproximar.</p><button class="yellow" id="photo">'+icon('camera')+'Fotografar maquete</button>')
  click('graphics',graphicsMenu)
  click('photo',()=>{
    const jpg=view.photograph()
    show('Foto da maquete','<img id="snapshot" style="width:100%;max-height:50vh;object-fit:contain" alt="Foto da Serra Paulista"><a id="download" download="Serra-Paulista.jpg" class="yellow">Salvar foto</a><p>Você também pode pressionar a imagem para salvá-la.</p>')
    id('snapshot').src=jpg
    id('download').href=jpg
  })
})
click('reset',()=>cameraMode(0))
function saveEdit(items,track=state.track,divert=state.divert,river=state.river){
  // a passagem de nível acompanha o trilho novo; se não couber, sai do mapa
  if(track!==state.track&&items.some(ehPassagem)){
    const fixas=items.filter(i=>!ehPassagem(i))
    for(const p of items.filter(ehPassagem).map(i=>encaixarPassagem(i,track)))if(!conflict(p,fixas,-1,track))fixas.push(p)
    items=fixas
  }
  if(!cabeTrem(track))return false
  if(river&&track!==state.track){
    const result=validarRio(river,state,{track,items})
    if(result.ok&&river.config){
      const curso=criarCurso(track,result.candidato,river.config)
      if(curso.ok)Object.assign(result.candidato,{curso,config:river.config})
      else result.ok=false
    }
    if(!result.ok||result.acao==='confirmar'){
      if(!confirm('Esta edição altera as pontes. Remover o rio e aplicar a edição?'))return false
      river=null
    }else river=result.candidato
  }
  if(river&&(river.curso?molhadas(river.curso,items):pecasAtingidas(faixa(river),items,riverFootprint)).length){
    toast('O rio ocupa esse espaço. Escolha outro local ou remova o rio em Estudo.')
    return false
  }
  historyEdits.record(state)
  state.river=river
  state.items=items;state.track=track;state.divert=!!track.siding&&divert;view.rebuild();save();sync();if(guest)guestNotice();return true
}
function changeScene(empty){
  show(empty?'Limpar o cenário?':'Restaurar a Serra Paulista?','<p>'+(empty?'Os trilhos e o trem serão mantidos.':'O mapa voltará ao tamanho original, com o circuito oval e a paisagem inicial.')+' Você pode desfazer em Montar.</p><button id="confirm" class="yellow">'+(empty?'Limpar cenário':'Restaurar cenário')+'</button>')
  click('confirm',()=>{dialog.close();saveEdit(empty?[]:starter(),empty?state.track:original,state.divert,empty?state.river:null);mode(empty);view.home()})
}
click('scene',()=>{
  show('Monte a sua maquete','<p>Interior de São Paulo · Escala HO</p><a class="choice" href="#inicio">'+icon('back')+'Página inicial</a>'+graphicsButton()+'<button class="choice" id="station">'+icon('train')+'Início do percurso</button><button class="yellow" id="examples">'+icon('mountain')+'Maquetes prontas</button><button class="choice" id="restore">'+icon('undo')+'Restaurar cenário original</button><button class="choice" id="empty">'+icon('build')+'Montar em terreno livre</button>')
  click('graphics',graphicsMenu)
  click('examples',()=>show('Maquetes prontas',gallery()))
  click('station',()=>{dialog.close();mode(false);view.home()})
  click('restore',()=>changeScene(false));click('empty',()=>changeScene(true))
})
click('clear',()=>changeScene(true))
for(const action of ['undo','redo'])click(action,()=>{
  view.cancelMove()
  if(historyEdits[action](state,cabeTrem)){view.rebuild();save();sync();hint('')}
})
function mode(on){
  view.cancelMove();releaseHorn();editing=on;id('driving').hidden=on;id('editing').hidden=!on
  id('drive').classList.toggle('active',!on);id('edit').classList.toggle('active',on)
  view.edit(on);cameraMode(0);sync()
}
click('drive',()=>mode(false));click('edit',()=>mode(true))
// Ferramentas: 0 a 6 são as peças clássicas, 7 a 9 girar, remover e mover, 100+n as peças novas.
const pecaDa=n=>n>=100?n-100:n,ferramenta=k=>k<7?k:100+k
const names=n=>n<7||n>=100?pieces[pecaDa(n)]:['Girar','Remover','Mover'][n-7],tools=n=>n<7||n>=100?PECAS[pecaDa(n)].icone:['rotate','trash','move'][n-7]
$('.palette').innerHTML='<button id="tracks">'+icon('tracks')+'Trilhos</button><button id="siding">'+icon('branch')+'Desvio</button><button id="mapSize">'+icon('map')+'Mapa</button><button id="tunnel">'+icon('mountain')+'Túnel</button><button id="study">'+icon('tracks')+'Estudo</button>'+[9,7,8,2,6,...PECAS.map((_,k)=>k).filter(k=>k>6&&k<21).map(ferramenta),127,0,1,121,122,123,3,4,5,124,125,126].map(i=>'<button data-tool="'+i+'">'+icon(tools(i))+names(i)+'</button>').join('')
function turnout(preview=null){
  const installed=!!state.track.siding
  openTurnout(state,show,(items,track)=>{
    if(!saveEdit(items,track,!!track.siding&&(!installed||state.divert)))return
    choose(9);view.setView(0)
    toast(!track.siding?'Desvio removido.':installed?'Desvio ajustado.':'Desvio instalado. Em Conduzir, alterne entre as vias.')
  },preview)
}
click('siding',()=>turnout())
function previewTraffic(vias,a,b){
  mode(false)
  dialog.classList.add('traffic')
  show('Duas vias · 3×','<div id="trafficStatus"></div><div class="trafficKeys"><button id="lookA">Trem A</button><button id="lookB">Trem B</button><button id="lookAll">Mapa</button><button id="pausePair">Pausar</button><button id="exitPair">Sair</button></div>')
  const trial=view.preview(vias,[state.cars===a&&state.types?state.types:a,Array(b).fill('tanque')],id('trafficStatus'))
  ;['lookA','lookB','lookAll'].forEach((key,i)=>click(key,()=>trial.camera(i)))
  click('pausePair',()=>id('pausePair').textContent=trial.pause()?'Continuar':'Pausar')
  click('exitPair',()=>dialog.close())
  dialog.addEventListener('close',()=>{
    trial.stop()
    dialog.classList.remove('traffic')
    mode(true)
  },{once:true})
}
click('study',()=>study(state,show,(river,items)=>{
  if(saveEdit(items,state.track,state.divert,river)){
    dialog.close()
    mode(false)
    view.home()
    toast(river?'Pontes instaladas. Você pode desfazer em Montar.':'Rio removido.')
  }
},previewTraffic))
click('tunnel',()=>{
  const installed=!!state.track.tunnel
  openTunnel(state,show,(items,track)=>{
    if(!saveEdit(items,track))return
    choose(9);view.setView(0)
    toast(!track.tunnel?'Túnel removido.':installed?'Túnel movido.':'Túnel instalado. Toque em Conduzir para testar.')
  })
})
click('mapSize',()=>{
  openMap(state,show,(items,track)=>{
    if(!saveEdit(items,track))return
    choose(9);view.setView(0)
    if(!guest)toast('Mapa atualizado. Em Trilhos, você pode ampliar o percurso.')
  })
})
click('tracks',()=>{
  view.cancelMove()
  openPlanner(state,show,(items,track)=>{
    if(!saveEdit(items,track))return
    choose(9);view.setView(0)
    if(!guest)toast('Circuito aplicado. Toque em Conduzir para testar.')
  })
})
function hint(message,invalid=false){
  id('turn').hidden=id('cancel').hidden=!message
  id('hint').classList.toggle('invalid',invalid)
  id('hint').textContent=message||({
    9:state.track.siding?'Arraste uma peça, a via amarela ou as pontas A e B.':'Arraste a peça ou toque nela e depois no destino.',
    7:'Toque em uma peça para girar.',
    8:'Toque em uma peça para remover.'
  }[tool]||'Toque no terreno para colocar. Arraste para navegar.')
}
function choose(n,keep=false){
  if(!keep&&n===7&&!id('turn').hidden){view.rotate();return}
  if(!keep)view.cancelMove()
  tool=n
  if(n<7||n>=100){const p=PECAS[pecaDa(n)];garantir(p.passagem?['cancela','braco']:[p.modelo]).catch(()=>toast('Sem conexão para baixar esta peça.'))}
  document.querySelectorAll('[data-tool]').forEach(el=>el.classList.toggle('active',+el.dataset.tool===n))
  if(!keep)hint('')
  if(n===9)$('.palette').scrollLeft=0
}
document.querySelectorAll('[data-tool]').forEach(el=>el.onclick=()=>choose(+el.dataset.tool))
click('turn',()=>view.rotate());click('cancel',()=>view.cancelMove())
async function tap(point,index){
  if(tool===9)return toast('Escolha uma peça para mover.')
  const items=state.items.slice()
  if(tool>=7&&tool<10){
    if(index<0)return toast('Toque em uma peça do cenário.')
    if(tool===7)return view.rotate(index)
    items.splice(index,1)
  }else{
    const {maxItems}=state.track.board
    if(items.length>=maxItems)return toast('Limite de '+maxItems+' peças. '+(maxItems<240?'Amplie o terreno em Mapa.':'Remova uma para continuar.'))
    const kind=pecaDa(tool),peca=PECAS[kind]
    try{await garantir(peca.passagem?['cancela','braco']:[peca.modelo])}catch{return toast('Sem conexão para baixar esta peça.')}
    let next=[kind,Math.round(point.x*10)/10,Math.round(point.z*10)/10,0]
    if(peca.passagem)next=encaixarPassagem(next)
    const problem=conflict(next,items)
    if(problem)return toast(problem+'. Escolha uma área livre.')
    items.push(next)
  }
  saveEdit(items)
}
let currentSpeed=-1
function displaySpeed(n){
  if(!n&&!state.speed&&state.run){
    state.run=false
    id('play').innerHTML=icon('play')
    id('play').title='Iniciar'
  }
  if(currentSpeed===Math.round(n))return
  currentSpeed=Math.round(n)
  id('speed').textContent=currentSpeed
  updateMotor()
}
let ac,rails,audible=false
// Rail volume is a preference of this browser, not part of a saved or shared layout.
const volumeKey='cordeiros:volume:v1'
let volume=100
try{
  const stored=localStorage.getItem(volumeKey)
  if(stored!==null&&Number.isFinite(+stored))volume=Math.min(100,Math.max(0,Math.round(+stored)))
}catch{}
function renderVolume(){
  id('volume').value=volume;id('volume').style.setProperty('--value',volume+'%')
}
id('volume').oninput=e=>{
  volume=+e.target.value;renderVolume();rails?.volume(volume)
  try{localStorage.setItem(volumeKey,volume)}catch{}
}
renderVolume()
function audio(){
  if(!ac){
    ac=new AudioContext()
    rails=railwayAudio(ac,[rolling,wheelHits],()=>{
      audible=false;renderSound()
      toast('Não foi possível tocar a gravação. Toque no alto-falante para tentar de novo.')
    })
    rails.volume(volume)
  }
  ac.resume()
}
function updateMotor(){
  rails?.set(audible&&!editing&&state.run&&currentSpeed>0&&!document.hidden&&!dialog.open,currentSpeed)
}
dialog.addEventListener('close',updateMotor)
document.onvisibilitychange=updateMotor
click('sound',()=>{
  audio();audible=!audible
  if(!audible)releaseHorn()
  renderSound()
  updateMotor()
})
function renderSound(){
  id('sound').innerHTML=icon(audible?'sound':'mute')
  id('sound').title=audible?'Desativar som':'Ativar som'
  id('volume').hidden=!audible
}
const horn=id('horn')
let voice=null
function startHorn(source){
  if(voice||editing||dialog.open)return
  audio()
  const env=ac.createGain(),filter=ac.createBiquadFilter(),now=ac.currentTime
  filter.frequency.value=1450;filter.Q.value=.5
  env.gain.setValueAtTime(0,now);env.gain.linearRampToValueAtTime(.053,now+.065)
  env.connect(filter).connect(ac.destination)
  const tones=[277,349,415].map(hz=>{
    const o=ac.createOscillator()
    o.type='sawtooth';o.frequency.setValueAtTime(hz*.97,now);o.frequency.linearRampToValueAtTime(hz,now+.07)
    o.connect(env);o.start();return o
  })
  voice={env,tones,now,source}
  horn.setAttribute('aria-pressed','true')
}
function releaseHorn(source){
  if(!voice||(source!==undefined&&source!==voice.source))return
  const {env,tones,now}=voice
  const at=Math.max(ac.currentTime,now+.16)
  env.gain.setValueAtTime(.053,at)
  env.gain.exponentialRampToValueAtTime(.0001,at+.28)
  tones.forEach(o=>o.stop(at+.3));voice=null
  horn.setAttribute('aria-pressed','false')
}
horn.onpointerdown=e=>{
  if(e.button!==0)return
  horn.setPointerCapture(e.pointerId);startHorn(e.pointerId)
}
horn.onpointerup=horn.onpointercancel=horn.onlostpointercapture=e=>releaseHorn(e.pointerId)
horn.oncontextmenu=e=>e.preventDefault()
horn.onclick=e=>{if(e.detail===0&&!voice&&!e.pointerType){startHorn('click');releaseHorn('click')}}
const hornKey=e=>e.code==='KeyB'||e.target===horn&&['Space','Enter'].includes(e.code)
window.addEventListener('keyup',e=>{if(hornKey(e))e.preventDefault();releaseHorn(e.code)})
window.addEventListener('blur',()=>releaseHorn())
for(const type of ['resize','orientationchange','pagehide'])window.addEventListener(type,()=>releaseHorn())
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseHorn()})
if(!document.fullscreenEnabled)id('full').hidden=true
click('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Tela cheia indisponível neste navegador.')}})
click('play',()=>{state.run=!state.run;if(!state.speed)state.speed=CRUISE;sync();save()})
click('light',()=>{state.light=!state.light;sync();save()})
click('reverse',()=>{state.dir*=-1;sync();save()})
click('stop',()=>{state.speed=0;state.run=false;sync();save()})
id('rate').oninput=e=>{state.speed=+e.target.value;if(state.speed)state.run=true;sync();save()}
window.onkeydown=e=>{
  if(dialog.open||e.altKey)return
  if(state.pair){
    if(e.code==='Space'&&e.target===document.body){e.preventDefault();if(!e.repeat)id('pairPause').click()}
    else if(hornKey(e)){e.preventDefault();if(!e.repeat)startHorn(e.code)}
    return
  }
  if(e.ctrlKey||e.metaKey){
    if(editing&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault()
      if(!e.repeat)id(e.shiftKey||e.code==='KeyY'?'redo':'undo').click()
    }
    return
  }
  if(!editing&&hornKey(e)){e.preventDefault();if(!e.repeat)startHorn(e.code);return}
  if(e.repeat||e.target.matches('input'))return
  if(editing&&e.code==='Escape')view.cancelMove()
  if(editing&&e.code==='KeyR'&&!id('turn').hidden)view.rotate()
  if(e.code==='Space'&&!editing&&e.target===document.body){e.preventDefault();id('play').click()}
}
try{
  if(state.pair)pairControls(state,show,graphicsMenu,horn)
  view=createView(id('world'),state,{tap,turnout,switched:lineStatus,produto:mostrarProduto,save:saveEdit,hint,tool:()=>tool,moveTool:()=>choose(9,true),speed:displaySpeed,pass:(...args)=>rails?.pass(...args)})
  if(state.clima&&state.clima!=='limpo')view.hora.selecionarClima(state.clima)
  atualizarLuz=barraLuz(view.hora,mudarHorario)
  document.addEventListener('clima',e=>{state.clima=e.detail;if(!state.pair)save()})
  atalhos(state.pair?.sim)
  choose(9);sync();if(!state.pair&&new URLSearchParams(location.search).get('camera')==='cauda')cameraMode(4);id('loading').remove();if(!state.pair&&guest&&!id('notice').textContent)guestNotice()
  if(location.hash==='#mapas')show('Maquetes prontas',gallery())
}catch(e){
  console.error(e);id('loading').textContent='Não foi possível iniciar o 3D. Verifique se a aceleração gráfica está ativa e use um navegador com WebGL 2.'
}
