import {setMountain,tunnelSVG} from './mountain.js'
import {refit,sidingSVG} from './siding.js'
import {makeTrack,presetsFor} from './track.js'
import {blocked,relocate,footprint,METRES_PER_UNIT} from './layout.js'
import {icon} from './icons.js'

const byId=id=>document.getElementById(id)
const dist=([x,y],[a,b])=>Math.hypot(x-a,y-b)
const copy=points=>points.map(p=>p.slice())
const clamp=(n,max)=>Math.round(Math.max(-max,Math.min(max,n)))
const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2]

export function openPlanner(state,show,apply){
  const board=state.track.board,presets=presetsFor(board)
  const {scale,x:width,z:depth,maxPoints}=board
  const bounds=`x="${-width}" y="${-depth}" width="${width*2}" height="${depth*2}"`
  const modal=document.querySelector('dialog')
  modal.classList.add('planner')
  show('Desenhar trilhos',`
    <div class="templates">
      <button id="fresh">${icon('plus')}Novo</button>
      ${presets.map(([name],i)=>'<button data-preset="'+i+'">'+name+'</button>').join('')}
    </div>
    <div id="planHelp"></div>
    <svg id="plan" viewBox="${-28*scale} ${-17*scale} ${56*scale} ${34*scale}" aria-label="Mesa de desenho do circuito">
      <defs>
        <pattern width="1" height="1" patternUnits="userSpaceOnUse" id="minor"><path d="M0 1V0H1" fill="none" stroke="#96b6a4" stroke-width=".038" opacity=".52"/></pattern>
        <pattern width="5" height="5" patternUnits="userSpaceOnUse" id="major"><path d="M0 5V0H5" fill="none" stroke="#acc7b6" stroke-width=".066" opacity=".65"/></pattern>
      </defs>
      <rect ${bounds} fill="#354e42" rx=".8"/>
      <rect ${bounds} fill="url(#minor)"/>
      <rect ${bounds} fill="url(#major)"/>
      <g id="drawing"></g>
    </svg>
    <div class="planinfo"><span id="planStatus" role="status"></span>
      <button id="planUndo" title="Desfazer traçado">${icon('undo')}</button>
      <button id="planRedo" title="Refazer traçado">${icon('undo')}</button>
      <button id="dropPoint" title="Remover ponto selecionado">${icon('trash')}</button>
    </div>
    <label id="removeLoop" hidden><input type="checkbox" id="allowRemoval"><span></span></label>
    <div class="actions">
      <label id="confirmMoves" hidden><input type="checkbox" id="allowMoves"><span></span></label>
      <button id="applyTrack" class="yellow">Aplicar circuito</button>
    </div>`)
  const svg=byId('plan'),output=byId('drawing'),message=byId('planStatus')
  const confirm=byId('confirmMoves'),allow=byId('allowMoves'),ok=byId('applyTrack')
  const removeLoop=byId('removeLoop'),allowRemoval=byId('allowRemoval')
  const stack=[],redo=[]
  let points=copy(state.track.points),selected=-1,drag=null,track,affected=[],drawing=false
  const snapshot=()=>({points:copy(points),selected,drawing})
  function remember(save){redo.length=0;stack.push(save);if(stack.length>40)stack.shift()}
  function replace(next,newLine=false){
    remember(snapshot());points=copy(next);drawing=newLine;selected=-1;render()
  }
  function coords(e){
    const cursor=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    return [cursor.x,cursor.y]
  }
  function snap([x,z],index){
    const prev=points[(index+points.length-1)%points.length],next=points[(index+1)%points.length]
    for(const pt of [prev,next]){
      if(!pt||pt===points[index])continue
      if(Math.abs(pt[0]-x)<.82)x=pt[0]
      if(Math.abs(pt[1]-z)<.82)z=pt[1]
    }
    return [clamp(x,width-1),clamp(z,depth-1)]
  }
  function redrawControls(){
    ok.disabled=!track||(affected.length>0&&!allow.checked)||(!removeLoop.hidden&&!allowRemoval.checked)
    byId('planUndo').disabled=!stack.length
    byId('planRedo').disabled=!redo.length
    byId('dropPoint').disabled=selected<0
  }
  function render(){
    allow.checked=false;allowRemoval.checked=false;removeLoop.hidden=true
    track=null;affected=[]
    let issue=''
    if(points.length>=3)try{
      const base=makeTrack(points,board)
      track=refit(base,state.track.siding)
      const removed=[]
      if(!track){track=base;removed.push('o desvio')}
      if(state.track.tunnel){
        const next=setMountain(track,state.track.tunnel)
        if(next)track=next
        else removed.push('o túnel')
      }
      if(removed.length){
        removeLoop.hidden=false
        removeLoop.querySelector('span').textContent='Remover '+removed.join(' e ')+' para aplicar este traçado'
      }
      affected=blocked(state.items,track)
    }catch(error){issue=error.message}
    byId('planHelp').textContent=drawing?
      'Toque na grade para criar pontos. O circuito fecha sozinho a partir do terceiro.':
      'Arraste os pontos amarelos para ajustar as curvas. Toque em + para inserir um ponto.'
    const parts=[]
    const size=Math.max(1,Math.min(1.65*scale,10/svg.getScreenCTM().a))
    state.items.forEach((item,i)=>{
      const [kind,x,z]=item,[w,h]=footprint(item)
      const color=affected.includes(i)?'#ff8373':kind<2?'#87b57b':'#c4b494'
      const rect=kind<2?'<circle cx="'+x+'" cy="'+z+'" r=".65"/>':
        '<rect x="'+(x-w)+'" y="'+(z-h)+'" width="'+2*w+'" height="'+2*h+'" rx=".13"/>'
      parts.push('<g fill="'+color+'" opacity="'+(affected.includes(i)?1:.79)+'" stroke="#25372e" stroke-width=".095">'+rect+'</g>')
    })
    const path=points.map(p=>p.join(',')).join(' ')
    if(points.length>1)parts.push('<polyline points="'+path+(points.length>=3?' '+points[0].join(','):'')+'" fill="none" stroke="'+(issue?'#ff8276':'#ffdc72')+'" stroke-dasharray=".38 .34" stroke-width=".103"/>')
    if(track){
      const d='M'+track.path.filter((_,i)=>i%3===0).map(([x,z])=>x.toFixed(2)+' '+z.toFixed(2)).join('L')+'Z'
      const stripe=(color,width,dash='')=>parts.push('<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linejoin="round" stroke-dasharray="'+(dash||'none')+'"/>')
      stripe('#1b2925',1.54);stripe('#967452',1.25,'.16 .26');stripe('#eee8d6',.82);stripe('#3a403a',.5)
      parts.push(sidingSVG(track),tunnelSVG(track))
      for(const index of affected){
        const [,x,z]=state.items[index]
        parts.push('<circle cx="'+x+'" cy="'+z+'" r=".85" fill="none" stroke="#ff8477" stroke-width=".26"/>')
      }
    }
    if(!drawing&&points.length<maxPoints)points.forEach((point,i)=>{
      const end=points[(i+1)%points.length]
      if(dist(point,end)<5)return
      const [x,y]=mid(point,end)
      parts.push('<g transform="translate('+x+' '+y+') scale('+size+')" stroke="#ffe699"><circle r=".73" fill="#253931" stroke-width=".09"/><path d="M-.35 0H.35M0 -.35V.35" stroke-width=".14"/></g>')
    })
    points.forEach(([x,z],i)=>{
      parts.push('<g transform="translate('+x+' '+z+') scale('+size+') translate('+(-x)+' '+(-z)+')">')
      if(selected===i)parts.push('<circle cx="'+x+'" cy="'+z+'" r="1.05" fill="none" stroke="#fff" stroke-width=".16"/>')
      parts.push('<circle cx="'+x+'" cy="'+z+'" r=".72" fill="#ffcf31" stroke="#302810" stroke-width=".14"/><circle cx="'+x+'" cy="'+z+'" r=".21" fill="#534119"/></g>')
    })
    output.innerHTML=parts.join('')
    message.textContent=issue||(track?Math.round(track.length*METRES_PER_UNIT)+' m simulados · '+points.length+' pontos':points.length===2?'Falta 1 ponto':'Faltam '+(3-points.length)+' pontos')
    message.classList.toggle('problem',!!issue)
    confirm.hidden=!affected.length
    confirm.querySelector('span').textContent=affected.length===1?'Reposicionar 1 peça em conflito':'Reposicionar '+affected.length+' peças em conflito'
    byId('fresh').classList.toggle('chosen',drawing)
    document.querySelectorAll('[data-preset]').forEach(el=>el.classList.toggle('chosen',!drawing&&JSON.stringify(points)===JSON.stringify(presets[+el.dataset.preset][1])))
    redrawControls()
  }
  function recall(from,to){
    if(!from.length||drag)return
    to.push(snapshot())
    const old=from.pop()
    points=old.points;selected=old.selected;drawing=old.drawing;render()
  }
  function remove(){
    if(selected<0)return
    remember(snapshot());points.splice(selected,1);selected=-1
    if(points.length<3)drawing=true
    render()
  }
  svg.onpointerdown=e=>{
    if(drag||e.button!==0)return
    e.preventDefault()
    const p=coords(e),before=snapshot()
    const limit=Math.min(2.15*scale,Math.max(1,15/svg.getScreenCTM().a))
    let index=-1,best=limit
    points.forEach((q,i)=>{const d=dist(p,q);if(d<best){best=d;index=i}})
    if(index<0&&points.length<maxPoints){
      if(drawing)index=points.length
      else{
        const i=points.findIndex((q,i)=>{
          const next=points[(i+1)%points.length]
          return dist(q,next)>=5&&dist(p,mid(q,next))<limit
        })
        if(i<0)return
        index=i+1
      }
      points.splice(index,0,[0,0]);points[index]=snap(p,index)
    }
    if(index<0){message.textContent='Limite de '+maxPoints+' pontos. Selecione um ponto para remover.';return}
    selected=index;drag={before,id:e.pointerId}
    svg.setPointerCapture(e.pointerId);render()
  }
  svg.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const next=snap(coords(e),selected)
    if(dist(points[selected],next)>0){points[selected]=next;render()}
  }
  svg.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return
    if(JSON.stringify(points)!==JSON.stringify(drag.before.points))remember(drag.before)
    drag=null;redrawControls()
  }
  svg.onpointercancel=()=>{if(drag){points=drag.before.points;selected=drag.before.selected;drag=null;render()}}
  byId('fresh').onclick=()=>replace([],true)
  document.querySelectorAll('[data-preset]').forEach(el=>el.onclick=()=>replace(presets[+el.dataset.preset][1]))
  byId('planUndo').onclick=()=>recall(stack,redo)
  byId('planRedo').onclick=()=>recall(redo,stack)
  byId('dropPoint').onclick=remove
  allow.onchange=allowRemoval.onchange=redrawControls
  ok.onclick=()=>{
    if(!track||drag||ok.disabled)return
    const items=relocate(state.items,track,affected)
    if(!items){message.textContent='Sem espaço para reposicionar as peças. Ajuste o traçado.';return}
    modal.close();apply(items,track)
  }
  modal.onkeydown=e=>{
    if(drag)return
    if(e.key==='Delete')remove()
    if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
      e.preventDefault()
      if(e.code==='KeyY'||e.shiftKey)recall(redo,stack)
      else recall(stack,redo)
    }
    if(selected<0||!e.key.startsWith('Arrow'))return
    e.preventDefault();remember(snapshot())
    const [x,y]=points[selected]
    points[selected]=[clamp(x+(e.key==='ArrowRight')-(e.key==='ArrowLeft'),width-1),clamp(y+(e.key==='ArrowDown')-(e.key==='ArrowUp'),depth-1)]
    render()
  }
  modal.addEventListener('close',()=>{modal.classList.remove('planner');modal.onkeydown=null},{once:true})
  render()
}
