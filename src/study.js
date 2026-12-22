import {gerarPrevia,paraSVG} from './previa.mjs'
import {candidatos} from './encaixe.mjs'
import {criarVias,pontosDoTrem} from './vias.mjs'
import {passo} from './despacho.mjs'
import {planejar} from './mover.mjs'
import {sidingSVG} from './siding.js'
import {tunnelSVG} from './mountain.js'

export function study({track,items,cars,river},show,apply,preview){
  const {x,z}=track.board
  const choices=candidatos(track,items).filter(p=>!p.par||p.index<p.par.index)
    .sort((a,b)=>a.index-b.index||a.tick-b.tick)
  const installed=choices.findIndex(p=>p.index===river?.index&&p.tick===river?.tick)
  const best=installed>=0?installed:choices.reduce((i,p,j)=>p.pecasAfetadas.length<choices[i].pecasAfetadas.length?j:i,0)
  const path=track.path.filter((_,i)=>i%3===0).map(([x,z])=>x.toFixed(2)+','+z.toFixed(2)).join(' ')
  show('Estudo de pontes e trens',`<p>Escolha a posição do rio. A simulação dos trens é temporária.</p>
    <svg id="mapPreview" viewBox="${-x} ${-z} ${2*x} ${2*z}">
      <rect x="${-x}" y="${-z}" width="${2*x}" height="${2*z}" fill="#364f42"/>
      <g id="riverPlan"></g><polygon points="${path}" fill="none" stroke="#e2e5d8" stroke-width=".65"/>
      ${sidingSVG(track)}${tunnelSVG(track)}<g id="studyItems"></g><g id="trialRoutes"></g>
    </svg>
    <div class="waterOptions" ${choices.length?'':'hidden'}>
      <label>Curso de água<select id="waterKind"><option value="small">Riacho</option><option value="wide">Rio largo</option></select></label>
      <label id="bendLabel">Curvas<select id="bend"><option value="0">Reto</option><option value="1">Suaves</option><option value="2">Fortes</option></select></label>
      <label id="widthLabel">Largura<select id="waterWidth">${[4,4.5,5,5.5,6].map(w=>`<option value="${w}">${String(w).replace('.',',')}</option>`).join('')}</select></label>
      <button id="newBends">Outro desenho</button>
    </div>
    <div id="studyStatus"></div>
    <input type="range" aria-label="Posição do rio" id="riverShift" min="0" max="${Math.max(0,choices.length-1)}" value="${best}" ${choices.length<2?'hidden':''}>
    <button class="yellow" id="installRiver"></button>
    ${river?'<button class="choice" id="removeRiver">Remover rio e pontes</button>':''}
    ${['A','B'].map((name,j)=>`<label class="carRow">Trem ${name}<select id="trial${name}">${Array.from({length:6},(_,i)=>`<option value="${i}" ${i===(j?0:Math.min(5,cars))?'selected':''}>${i===0?'Só locomotiva':i===1?'1 vagão':i+' vagões'}</option>`).join('')}</select></label>`).join('')}
    <button class="yellow" id="previewTraffic">Ver dois trens em 3D · 3×</button>
    <button class="choice" id="runTrial">Simular duas vias · 8×</button>
    <p id="fitResult"></p><a class="yellow" href="#ponte">Dois trens na ponte</a>`)
  const el=id=>document.getElementById(id)
  if(river)el('removeRiver').onclick=()=>apply(null,items)
  let seed=river?.config?.semente??1
  el('waterKind').value=river&&!river.config?'wide':'small'
  el('bend').value=river?.config?.curva??1
  const initialWidth=river?.config?.largura??5
  if(!Number.isInteger(initialWidth*2))el('waterWidth').add(new Option(String(initialWidth).replace('.',','),initialWidth))
  el('waterWidth').value=initialWidth
  for(const key of ['waterKind','bend','waterWidth'])el(key).onchange=render
  el('newBends').onclick=()=>{seed=(seed+1)%256;render()}
  function render(){
    const p=choices[+el('riverShift').value]
    const narrow=el('waterKind').value==='small'
    for(const key of ['bendLabel','widthLabel','newBends'])el(key).hidden=!narrow
    el('newBends').disabled=el('bend').value==='0'
    const config=narrow?{largura:+el('waterWidth').value,curva:+el('bend').value,semente:seed}:null
    const creek=p&&narrow?gerarPrevia(track,items,p,config):null
    const plan=creek?creek.plan:p&&planejar(track,items,p)
    const install=el('installRiver')
    install.hidden=!plan?.ok||(+el('riverShift').value===installed&&JSON.stringify(config)===JSON.stringify(river?.config??null))
    install.textContent=(river?'Atualizar':'Instalar')+(narrow?' riacho e pontes':' rio e pontes')+(plan?.movimentos.length?' e mover '+plan.movimentos.length+' peça(s)':'')
    install.onclick=()=>apply(creek?{...p,curso:creek.curso,config}:p,plan.novas)
    if(creek){
      el('riverPlan').innerHTML=paraSVG(creek)
      el('studyItems').innerHTML=items.map(([,a,b],i)=>`<circle cx="${a}" cy="${b}" r=".54" fill="${plan?.afetadas.includes(i)?'#ff7563':'#a4c48b'}"/>`).join('')
      el('studyStatus').textContent=!creek.ok?creek.detalhe:!plan.ok?plan.motivo:
        Math.round(creek.ganho.percentual)+'% menos área ocupada que o rio largo. '+(plan.semMudanca?'Caminho livre.':'Peças em vermelho serão movidas para os locais em amarelo.')
      return
    }
    el('riverPlan').innerHTML=p?`<line x1="${p.rio.de[0]}" y1="${p.rio.de[1]}" x2="${p.rio.ate[0]}" y2="${p.rio.ate[1]}" stroke="#398da5" stroke-width="12"/>`:''
    el('studyItems').innerHTML=(p?.pontes||[]).map(q=>`<rect x="-6" y="-1.35" width="12" height="2.7" fill="none" stroke="#ffd54c" stroke-width=".55" transform="translate(${q.x} ${q.z}) rotate(${-q.yaw*180/Math.PI})"/>`).join('')+items.map(([,a,b],i)=>`<circle cx="${a}" cy="${b}" r=".62" fill="${plan?.afetadas.includes(i)?'#ff7563':'#a4c48b'}"/>`).join('')
    if(plan?.ok)for(const {de,para} of plan.movimentos){
      el('studyItems').insertAdjacentHTML('beforeend',`<line x1="${de[0]}" y1="${de[1]}" x2="${para[0]}" y2="${para[1]}" stroke="#ffd54c" stroke-width=".35"/><circle cx="${para[0]}" cy="${para[1]}" r=".7" fill="#ffd54c"/>`)
    }
    el('studyStatus').textContent=p?(p.par?'Duas pontes':'Uma ponte')+' · '+(!plan.ok?plan.motivo:plan.semMudanca?'Caminho livre':plan.movimentos.length+' peças em vermelho. Destinos sugeridos em amarelo.'):'Sem posição disponível. Experimente duas retas paralelas livres.'
  }
  const run=el('runTrial'), routes=el('trialRoutes'), status=el('fitResult')
  let vias,state,timer
  function stop(){
    clearInterval(timer)
    timer=null
    run.textContent='Simular duas vias · 8×'
  }
  function draw(){
    routes.innerHTML=state.trens.map(({id})=>{
      const pts=pontosDoTrem(vias,id,state)
      return `<polyline points="${pts.map(([x,z])=>x+','+z).join(' ')}" fill="none" stroke="${id==='A'?'#ffc43c':'#46e6ff'}" stroke-width="1.65"/><circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="1" fill="white"/>`
    }).join('')
    status.textContent=state.trens.map(t=>t.id+(t.id==='A'?' amarelo':' azul')+' · '+(t.situacao==='na-fila'&&t.v<.05?'aguardando':Math.round(t.v)+' km/h')).join('   /   ')
  }
  function reset(){
    stop()
    vias=criarVias(track,+el('trialA').value,+el('trialB').value)
    el('previewTraffic').hidden=run.hidden=!vias.ok
    el('previewTraffic').onclick=()=>{
      stop()
      preview(vias,+el('trialA').value,+el('trialB').value)
    }
    routes.replaceChildren()
    if(!vias.ok){status.textContent=vias.resumo;return}
    state=vias.estado
    draw()
  }
  run.onclick=()=>{
    if(timer){stop();return}
    run.textContent='Pausar simulação'
    timer=setInterval(()=>{
      if(!run.isConnected||!run.closest('dialog')?.open){stop();return}
      state=passo(passo(state,.2),.2)
      draw()
    },50)
  }
  el('trialA').onchange=el('trialB').onchange=reset
  el('riverShift').oninput=render
  render()
  reset()
}
