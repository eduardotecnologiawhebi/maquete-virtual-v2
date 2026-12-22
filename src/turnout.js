import {tunnelSVG} from './mountain.js'
import {sidingSVG,minSpan,ticks} from './siding.js'
import {placements,placement,handleAt,dragTo,shift,resizeSpan,sameSiding} from './placement.js'
import {blocked,footprint,relocate,METRES_PER_UNIT} from './layout.js'
import {icon} from './icons.js'

const el=id=>document.getElementById(id)
const both=(a,b)=>a.index===b.index&&a.side===b.side
const metres=n=>Number((n*METRES_PER_UNIT).toFixed(1)).toLocaleString('pt-BR')+' m'
const point=(matrix,e)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix)
const poly=path=>path.map(([x,z])=>x.toFixed(2)+','+z.toFixed(2)).join(' ')

export function openTurnout(state,show,apply,preview=null){
  const {track,items}=state,{x,z,scale}=track.board
  const current=track.siding
  const choices=placements(track).map(next=>({next,count:blocked(items,next).length}))
    .sort((a,b)=>Number(b.next===track)-Number(a.next===track)||a.count-b.count).map(c=>c.next)
  if(!choices.length){
    show('Desvio ferroviário','<p>O desvio precisa de uma reta de pelo menos 57 m simulados e espaço livre ao lado. Em Trilhos, alongue uma reta ou escolha o modelo Oval.</p><button id="goTracks" class="yellow">Editar trilhos</button>')
    el('goTracks').onclick=()=>{document.querySelector('dialog').close();el('tracks').click()}
    return
  }
  const modal=document.querySelector('dialog')
  modal.classList.add('turnout')
  const scenes=items.map(item=>{
    const [kind,u,v]=item,[w,h]=footprint(item)
    return kind<2?`<circle fill="#91bb7c" cx="${u}" cy="${v}" r=".63"/>`:
      `<rect fill="#c8b494" x="${u-w}" y="${v-h}" width="${Math.max(.35,2*w)}" height="${Math.max(.35,2*h)}" rx=".18"/>`
  }).join('')
  const path=poly(track.path.filter((_,i)=>i%2===0))
  show('Desvio ferroviário',`
    <div class="loopBoard">
      <svg id="loopPreview" viewBox="${-29*scale} ${-19*scale} ${58*scale} ${38*scale}" tabindex="0" aria-label="Posição do desvio. Arraste a via ou use as setas para ajustar.">
        <defs><pattern width="2" height="2" patternUnits="userSpaceOnUse" id="loopGrid"><path d="M0 2V0H2" fill="none" stroke="#b8d8b6" stroke-width=".085" opacity=".36"/></pattern></defs>
        <rect x="${-x}" y="${-z}" width="${2*x}" height="${2*z}" rx=".8" fill="#364f42"/>
        <rect x="${-x}" y="${-z}" width="${2*x}" height="${2*z}" fill="url(#loopGrid)"/>
        <g id="loopScenery">${scenes}</g>
        <polygon points="${path}" fill="none" stroke="#1c2420" stroke-width="1.6"/>
        <polygon points="${path}" fill="none" stroke="#f1eede" stroke-width=".76"/>
        <polygon points="${path}" fill="none" stroke="#473c32" stroke-width=".39"/>
        ${tunnelSVG(track)}<g id="loopDesign"></g>
      </svg>
      <div class="loopStats"><span id="loopLength"></span><span id="loopRoom"></span></div>
    </div>
    <div class="loopTools">
      <div class="qty"><button id="prevLoop" title="Posição anterior">${icon('back')}</button>
      <strong id="loopLabel"></strong><button id="nextLoop" title="Próxima posição">${icon('forward')}</button></div>
      <p id="loopTip">Arraste a via amarela para mover. Puxe <b>A</b> ou <b>B</b> para mudar o comprimento.</p>
      <div class="loopParts" aria-label="Parte a ajustar">
        <button data-part="a" title="Ajustar ponta A">A</button>
        <button data-part="move">${icon('move')}Via inteira</button>
        <button data-part="b" title="Ajustar ponta B">B</button>
      </div>
      <div class="loopSteps"><button id="stepBack"></button><button id="stepNext"></button>
        <button id="undoLoop" title="Desfazer ajuste">${icon('undo')}</button><button id="redoLoop" title="Refazer ajuste">${icon('undo')}</button></div>
      <div class="loopSteps"><button id="shorten">${icon('minus')}Encurtar</button><button id="extend">${icon('plus')}Alongar</button></div>
      <div class="loopMessage" role="status"><span id="loopHint"></span>
        <label id="loopWarning" hidden><input type="checkbox" id="moveBlocked"><span></span></label>
      </div>
      <div class="loopActions">
        ${current?'<button id="removeSiding" title="Remover desvio">'+icon('trash')+'</button>':''}
        <button id="setLoop" class="yellow"></button>
      </div>
    </div>`)
  const svg=el('loopPreview'),allow=el('moveBlocked'),submit=el('setLoop')
  const design=el('loopDesign'),hint=el('loopHint'),warning=el('loopWarning')
  const parts=Array.from(modal.querySelectorAll('[data-part]'))
  const undo=[],redo=[]
  let draft=preview||choices[0],part='move',drag=null,hits=[],selected,stepSign=1
  if(preview&&current&&!sameSiding(preview.siding,current))undo.push(track)
  function remember(t){redo.length=0;undo.push(t);if(undo.length>40)undo.shift()}
  function coords(e){
    const p=point(svg.getScreenCTM().inverse(),e)
    return [p.x,p.y]
  }
  function controls(){
    const same=sameSiding(current,draft.siding)
    submit.disabled=same||!!drag||!!hits.length&&!allow.checked
    submit.textContent=same?'Posição atual':current?'Aplicar ajuste':'Instalar desvio'
    el('undoLoop').disabled=!undo.length
    el('redoLoop').disabled=!redo.length
  }
  function notify(text,problem=false){
    hint.textContent=text;hint.classList.toggle('problem',problem)
    warning.hidden=!!text||!hits.length
  }
  function render(changed=true){
    const {siding:s}=draft,{limits,range:[a,b],dx,dz}=placement(draft)
    selected=choices.findIndex(c=>both(c.siding,s))
    const horizontal=Math.abs(dx)>=Math.abs(dz)
    stepSign=Math.sign(horizontal?dx:dz)
    if(changed){
      allow.checked=false
      hits=blocked(items,draft)
      const scenery=el('loopScenery').children
      for(let i=0;i<scenery.length;i++)scenery[i].classList.toggle('hit',hits.includes(i))
    }
    const size=Math.max(.84,Math.min(2.55*scale,12/svg.getScreenCTM().a))
    function handle(key,d){
      const [u,v]=s.at(d),active=part===key
      const face=key==='move'?'<path d="M-.36 0H.36M0-.36V.36M-.2-.18-.38 0l.18.18M.2-.18.38 0 .2.18M-.18-.2 0-.38l.18.18M-.18.2 0 .38.18.2" fill="none" stroke="#221d10" stroke-width=".105" stroke-linecap="round"/>':
        '<text text-anchor="middle" y=".34" font-size="1" font-weight="bold" fill="#1b211d">'+key.toUpperCase()+'</text>'
      return `<g transform="translate(${u} ${v}) scale(${size})" class="grip">
        ${active?'<circle r="1.17" fill="none" stroke="#fff" stroke-width=".115"/>':''}
        <circle r=".94" fill="${active?'#ffcf31':'#fff2b9'}" stroke="#212217" stroke-width=".14"/>${face}</g>`
    }
    const markers=hits.map(i=>`<circle cx="${items[i][1]}" cy="${items[i][2]}" r="${size*1.15}" stroke="#ff8373" stroke-width="${.26*size}" fill="none"/>`).join('')
    design.innerHTML=sidingSVG(draft)+markers+handle('a',0)+handle('b',s.length)+handle('move',s.length/2)
    el('loopLabel').textContent='Posição '+(selected+1)+' de '+choices.length
    el('loopLength').textContent=metres(s.length)+' de via'
    const room=limits.hi-limits.lo-(b-a)
    el('loopRoom').textContent=room?metres(room/ticks)+' para mover':'Reta ocupada'
    for(const btn of parts)btn.setAttribute('aria-pressed',String(btn.dataset.part===part))
    for(const [id,sign] of [['stepBack',-1],['stepNext',1]]){
      const dir=horizontal?(sign<0?'esquerda':'direita'):(sign<0?'cima':'baixo')
      const btn=el(id)
      btn.innerHTML=icon(horizontal?(sign<0?'back':'forward'):(sign<0?'up':'down'))+'0,75 m'
      btn.title='Mover para '+dir
      btn.disabled=shift(draft,part,stepSign*sign)===draft
    }
    el('shorten').disabled=b-a<=minSpan
    el('extend').disabled=b-a>=limits.maxSpan
    warning.querySelector('span').textContent='Reposicionar '+hits.length+(hits.length===1?' peça em conflito':' peças em conflito')
    notify(hits.length?'':!room?(b-a>minSpan?'Encurte a via para abrir espaço.':'Esta reta só permite esse comprimento.'):'Use as setas para ajustes finos.')
    controls()
  }
  function update(next,record=true){
    if(!next){notify('Sem espaço aqui. Tente outra posição.',true);return}
    if(sameSiding(next.siding,draft.siding)){if(hint.classList.contains('problem'))render(false);return}
    if(record)remember(draft)
    draft=next;render()
  }
  function recall(from,to){
    if(!drag&&from.length){to.push(draft);draft=from.pop();render()}
  }
  function step(sign){if(!drag)update(shift(draft,part,stepSign*sign))}
  function lengthen(sign){
    if(drag)return
    const [a,b]=placement(draft).range
    update(resizeSpan(draft,b-a+sign*4))
  }
  for(const [id,n] of [['prevLoop',-1],['nextLoop',1]]){
    el(id).disabled=choices.length===1
    el(id).onclick=()=>{if(!drag){part='move';update(choices[(selected+n+choices.length)%choices.length])}}
  }
  for(const btn of parts)btn.onclick=()=>{if(!drag){part=btn.dataset.part;render(false)}}
  el('stepBack').onclick=()=>step(-1);el('stepNext').onclick=()=>step(1)
  el('shorten').onclick=()=>lengthen(-1);el('extend').onclick=()=>lengthen(1)
  el('undoLoop').onclick=()=>recall(undo,redo)
  el('redoLoop').onclick=()=>recall(redo,undo)
  allow.onchange=controls
  function hit(p){return handleAt(draft,p,Math.min(3.5*scale,Math.max(1.15,19/svg.getScreenCTM().a)))}
  svg.onpointerdown=e=>{
    if(e.button!==0||drag)return
    const p=coords(e),key=hit(p)
    if(!key)return
    e.preventDefault();svg.focus({preventScroll:true});svg.setPointerCapture(e.pointerId)
    part=key;drag={id:e.pointerId,p,before:draft,x:e.clientX,y:e.clientY}
    svg.classList.add('dragging');render(false)
  }
  svg.onpointermove=e=>{
    if(!drag){svg.style.cursor=hit(coords(e))?'grab':'default';return}
    if(e.pointerId!==drag.id)return
    if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3)return
    drag.moved=true
    const next=dragTo(drag.before,part,drag.p,coords(e),choices)
    update(next,false)
  }
  function release(e,cancel=false){
    if(!drag||drag.id!==e.pointerId)return
    if(!cancel)svg.onpointermove(e)
    if(cancel)draft=drag.before
    else if(!sameSiding(draft.siding,drag.before.siding))remember(drag.before)
    drag=null;svg.classList.remove('dragging');render(cancel)
  }
  svg.onpointerup=e=>release(e)
  svg.onpointercancel=svg.onlostpointercapture=e=>release(e,true)
  modal.onkeydown=e=>{
    if(drag)return
    if(e.key.startsWith('Arrow')){e.preventDefault();step(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)}
    else if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault()
      if(e.code==='KeyY'||e.shiftKey)recall(redo,undo)
      else recall(undo,redo)
    }
    else if(e.key==='+'||e.key==='-'){e.preventDefault();lengthen(e.key==='+'?1:-1)}
  }
  const watcher=new ResizeObserver(()=>{if(modal.open&&svg.isConnected&&!drag)render(false)})
  watcher.observe(svg)
  modal.addEventListener('close',()=>{watcher.disconnect();modal.classList.remove('turnout');modal.onkeydown=null},{once:true})
  function finish(layout,next){modal.close();apply(layout,next)}
  if(current)el('removeSiding').onclick=()=>{if(!drag)finish(items,track.base)}
  submit.onclick=()=>{
    if(submit.disabled||drag)return
    const layout=relocate(items,draft,hits)
    if(!layout){notify('Sem espaço para as peças. Mova o desvio.',true);return}
    finish(layout,draft)
  }
  render()
}
