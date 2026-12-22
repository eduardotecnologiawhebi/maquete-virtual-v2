import {MAX_VAGOES} from './composicao.mjs'
import {menuVista,cameraBar,modos} from './camera-bar.js'
import {icon} from './icons.js'
import {gallery} from './gallery.js'
import {openShop} from './shop.js'

export function pairControls(state,show,graphics,horn){
  const {pair}=state,{acoes,sim,cabine}=pair,map=sim.mapa
  const el=k=>document.getElementById(k)
  document.body.classList.add('pairMode')
  el('world').setAttribute('aria-label',map.nome)
  document.title=map.nome+' · Cordeiro’s'
  document.querySelector('main').hidden=true
  document.querySelector('nav').hidden=true
  el('save').hidden=el('share').hidden=true
  el('scene').innerHTML=icon('tracks')+'Maquetes'
  el('scene').onclick=()=>show('Maquetes prontas',gallery())
  const root=document.createElement('section')
  root.id='pairControls'
  root.innerHTML=`<div class="pairInfo panel"><strong>${map.nome}</strong><span id="pairSpeed"></span></div>
  <div class="pairButtons panel">
    <button id="pairPause" title="Pausar">${icon('pause')}</button>
    <button id="pairSwitch"></button>
    ${map.patios?`<button id="pairRoutes" title="Ultrapassagens e paradas">${icon('branch')}Desvios</button>`:''}
    ${map.id==='encontro'?`<button id="pairPath" aria-pressed="false" aria-label="Percurso em oito" title="Percurso em oito">${icon('branch')}<span>Em oito</span><small id="pairPathState">Desligado</small></button>`:''}
    <button id="pairCamera" aria-label="Câmeras e iluminação">${icon('camera')}Vistas</button>
    <button id="pairLook" title="Olhar para o outro trem">Passagem</button>
    <button id="pairConfig" title="Velocidades e opções">${icon('graphics')}</button>
    <button id="pairAgain" title="Recomeçar">${icon('undo')}</button>
    <button id="pairShop" class="yellow">${icon('bag')}<span>Ver na loja</span></button>
  </div>`
  document.body.append(root)
  root.querySelector('.pairButtons').insertBefore(horn,el('pairConfig'))
  state.status=el('pairSpeed')
  let follow=false,timer
  function wake(){
    root.classList.remove('dimmed')
    clearTimeout(timer)
    if(cabine.modoAtual==='cabine')timer=setTimeout(()=>root.classList.add('dimmed'),1800)
  }
  const mostrarCamera=cameraBar(i=>{
    acoes.camera(modos[i])
    follow=false
    refresh()
  })
  function refresh(){
    mostrarCamera(modos.indexOf(cabine.modoAtual))
    const cam=cabine.modoAtual,paused=sim.obterEstado().pausado
    el('pairSwitch').textContent='Trem '+cabine.seguindo+' ⇄'
    el('pairSwitch').title='Acompanhar o trem '+(cabine.seguindo==='A'?'B':'A')
    el('pairPause').title=paused?'Continuar':'Pausar'
    el('pairPause').innerHTML=icon(paused?'play':'pause')
    if(el('pairPath')){
      const oito=pair.percurso==='oito'
      el('pairPath').setAttribute('aria-pressed',String(oito))
      el('pairPathState').textContent=oito?'Ligado':'Desligado'
      el('pairPath').title=oito?'Percurso em oito ligado: toque para voltar ao original':'Percurso em oito desligado: toque para ligar'
    }
    el('pairLook').hidden=cam!=='cabine'
    document.body.dataset.pairCam=cam // o CSS afasta a barra de botões do velocímetro na cabine
    el('pairLook').setAttribute('aria-pressed',String(follow))
    cabine.olharPara(follow?'passagem':'frente')
    wake()
  }
  el('pairPause').onclick=()=>{acoes.alternarPausa();refresh()}
  el('pairCamera').onclick=()=>menuVista(show)
  el('pairSwitch').onclick=()=>{acoes.trem();follow=false;refresh()}
  // Percurso em oito: não dá para trocar em movimento (um trem teria de inverter o sentido na própria alça), então a troca é um reinício
  // explícito com confirmação. O diálogo pausa a simulação; fechar sem confirmar cancela o pedido e a viagem segue como estava.
  if(el('pairPath'))el('pairPath').onclick=()=>{
    const ligando=pair.percurso!=='oito',dialog=document.querySelector('dialog')
    if(!acoes.pedirPercurso())return
    show(ligando?'Ligar o percurso em oito?':'Voltar ao percurso original?',
      `<p>${ligando?'Cada trem cruza o trecho central e sai pela alça oposta, alternando a alça a cada passagem. Os dois passam a andar no mesmo sentido pelo centro.':'Cada trem volta a circular só na própria alça, com os encontros e esperas de antes.'}</p>
      <p>Um dos trens teria de inverter o sentido de marcha, o que não é feito em movimento. Por isso a viagem <strong>recomeça</strong> no novo percurso. As velocidades, a pausa, o trem e a câmera atuais são mantidos. Nada é salvo.</p>
      <button id="pathApply" class="yellow">${ligando?'Reiniciar e ligar o oito':'Reiniciar no original'}</button><button id="pathCancel" class="choice">Cancelar</button>`)
    const cancelar=()=>{acoes.cancelarPercurso();refresh()}
    dialog.addEventListener('close',cancelar,{once:true})
    el('pathApply').onclick=()=>{
      dialog.removeEventListener('close',cancelar)
      acoes.confirmarPercurso()
      dialog.close()
      follow=false
      refresh()
    }
    el('pathCancel').onclick=()=>dialog.close()
  }
  if(map.patios)el('pairRoutes').onclick=()=>{
    show('Desvios e paradas',`<button id="autoPass" class="choice"></button>
      <div class="yards">${map.patios.map((p,i)=>`<fieldset>
        <legend>Estação ${p.nome}</legend>
        <label>A · Expresso<select id="express${i}">
          <option value="principal">Principal</option><option value="desvio">Via da estação</option><option value="parar">Parar 8 s</option>
        </select></label>
        <label>B · Cargueiro<select id="freight${i}">
          <option value="auto">Automático</option><option value="principal">Principal</option><option value="desvio">Via da estação</option>
        </select></label>
      </fieldset>`).join('')}</div>
      ${map.escolha?`<div class="yards routeChoice"><fieldset>
        <legend>Rota após a curva nordeste</legend>
        ${['A','B'].map(id=>`<div class="seg" role="radiogroup" aria-label="Rota do trem ${id}"><span>${id} · ${id==='A'?'Expresso':'Cargueiro'}</span>
          <button type="button" class="segopt" role="radio" data-rota="${id}:curto">Curto (túnel)</button><button type="button" class="segopt" role="radio" data-rota="${id}:longo">Longo (viaduto)</button></div>
          <p class="state" id="rotaEstado${id}"></p>`).join('')}
        </fieldset><fieldset>
        <legend>Terminal de carga (reta Sul)</legend>
        <button type="button" id="docaBtn" class="choice" aria-pressed="false"></button><p class="state" id="docaEstado"></p>
        </fieldset></div>`:''}
      <p id="passHelp"></p><button id="routesDone" class="yellow">Concluir</button>`)
    function atualizar(){
      const btn=el('autoPass')
      btn.setAttribute('aria-pressed',String(sim.automatico))
      btn.classList.toggle('selected',sim.automatico)
      btn.textContent='Ultrapassagem automática · '+(sim.automatico?'Ligada':'Desligada')
      el('passHelp').textContent=(sim.automatico?'No automático, o cargueiro abre passagem quando o expresso se aproxima.':'Com a ultrapassagem desligada, o cargueiro em automático segue na principal.')+' As escolhas se repetem a cada volta. Se a via já estiver reservada, a mudança vale na próxima volta.'
    }
    el('autoPass').onclick=()=>{sim.automatizar(!sim.automatico);atualizar()}
    map.patios.forEach((p,i)=>{
      const a=el('express'+i),b=el('freight'+i)
      a.value=p.pedido.parar?'parar':p.pedido.A?'desvio':'principal'
      a.onchange=()=>{
        sim.configurar(i,'A',a.value!=='principal')
        sim.configurar(i,'parar',a.value==='parar')
      }
      b.value=p.modo
      b.onchange=()=>sim.configurar(i,'B',b.value)
    })
    if(map.escolha){
      const nomeR={curto:'curto',longo:'longo'}
      const mostrar=()=>{
        const e=sim.escolhas()
        for(const id of ['A','B']){
          const t=e.trajeto[id]
          for(const b of document.querySelectorAll(`[data-rota^="${id}:"]`)){const on=b.dataset.rota.split(':')[1]===t.pedido;b.setAttribute('aria-checked',String(on));b.classList.toggle('selected',on)}
          el('rotaEstado'+id).textContent=t.pendente?`Em uso: ${nomeR[t.confirmado]??'—'} · aguarda a próxima passagem: ${nomeR[t.pendente]}`:`Em uso: ${nomeR[t.confirmado]??nomeR[t.pedido]}`
        }
        const d=e.doca,btn=el('docaBtn')
        btn.setAttribute('aria-pressed',String(d.pedido));btn.classList.toggle('selected',d.pedido)
        btn.textContent='B · Parar na doca (8 s) · '+(d.pedido?'Ligada':'Desligada')
        el('docaEstado').textContent=d.pendente!==null&&d.pendente!==undefined?`Em uso: ${d.confirmado?'ligada':'desligada'} · aguarda a próxima passagem: ${d.pendente?'ligada':'desligada'}`:`Em uso: ${d.confirmado?'ligada':'desligada'}. Só o cargueiro entra no terminal.`
      }
      for(const b of document.querySelectorAll('[data-rota]'))b.onclick=()=>{const [id,v]=b.dataset.rota.split(':');sim.configurarTrajeto(id,v);mostrar()}
      el('docaBtn').onclick=()=>{sim.configurarDoca(!sim.escolhas().doca.pedido);mostrar()}
      mostrar();const t=setInterval(()=>{if(document.querySelector('dialog').open&&el('docaBtn'))mostrar();else clearInterval(t)},500)
    }
    atualizar()
    el('routesDone').onclick=()=>document.querySelector('dialog').close()
  }
  el('pairLook').onclick=()=>{follow=!follow;refresh()}
  el('pairAgain').onclick=()=>{acoes.reiniciar();follow=false;if(map.id==='blocos'||map.patios)acoes.camera();refresh()}
  el('pairShop').setAttribute('aria-label','Ver na loja')
  el('pairShop').onclick=()=>{
    const train=map.trens.find(t=>t.id===cabine.seguindo)
    openShop({...state,engine:train.motor,cars:train.composicao.length,types:train.composicao},(title,html)=>show(title,html.replace('Peças da minha maquete','Peças do cenário e do trem '+train.id)))
  }
  el('pairConfig').onclick=()=>{
    const carros=map.patios?`<div class="yards"><fieldset><legend>Quantidade de vagões</legend>
      ${map.trens.map(t=>`<label>${t.id} · ${t.nome}<select data-cars="${t.id}">
        ${Array.from({length:MAX_VAGOES},(_,i)=>`<option value="${i+1}" ${i+1===(sim.pendenteVagoes(t.id)??t.composicao.length)?'selected':''}>${i+1} ${i?'vagões':'vagão'}</option>`).join('')}
      </select></label>`).join('')}
      <small id="carNotice" role="status"></small></fieldset></div>`:''
    show('Velocidades e opções',carros+sim.obterEstado().trens.map(t=>`<label class="pairRate">Trem ${t.id} · <output>${t.vAlvo} km/h</output><input type="range" min="1" max="40" value="${t.vAlvo}" data-rate="${t.id}" aria-label="Velocidade do trem ${t.id}"></label>`).join('')+
      '<p>Os trens reduzem a velocidade automaticamente quando o trecho à frente está ocupado.</p><button id="pairGraphics" class="choice">Desempenho e luz</button><button id="pairDone" class="yellow">Concluir</button>')
    if(map.patios){
      const aviso=()=>{
        const lista=map.trens.filter(t=>sim.pendenteVagoes(t.id)).map(t=>t.nome)
        el('carNotice').textContent=lista.length?lista.join(' e ')+' · Os novos vagões serão engatados assim que houver espaço.':'O cargueiro alterna carga e tanque.'
      }
      aviso()
      for(const select of document.querySelectorAll('[data-cars]'))select.onchange=()=>{
        sim.definirVagoes(select.dataset.cars,+select.value)
        aviso()
      }
    }
    for(const input of document.querySelectorAll('[data-rate]'))input.oninput=()=>{
      sim.definirVelocidade(input.dataset.rate,+input.value)
      input.previousElementSibling.textContent=input.value+' km/h'
    }
    el('pairGraphics').onclick=graphics
    el('pairDone').onclick=()=>document.querySelector('dialog').close()
  }
  if(new URLSearchParams(location.search).get('camera')==='cauda')acoes.camera('cauda')
  else if(map.id==='blocos'||map.patios)acoes.camera()
  for(const ev of ['pointermove','pointerdown','keydown'])document.addEventListener(ev,wake)
  el('world').addEventListener('pointerdown',()=>{if(follow){follow=false;refresh()}})
  refresh()
}
