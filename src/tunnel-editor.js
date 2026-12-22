import {mountainAt,setMountain,tunnelSVG} from './mountain.js'
import {sidingSVG} from './siding.js'
import {footprint,blocked,relocate} from './layout.js'
import {icon} from './icons.js'

const el=id=>document.getElementById(id)
const same=(a,b)=>a?.index===b?.index&&a?.tick===b?.tick

export function locations(track,items){
  const all=[]
  for(const line of track.straights){
    const last=Math.floor((line.length-7)*4+1e-7)
    for(let tick=28;tick<=last;tick++){
      const tunnel=mountainAt(track,line.index,tick)
      if(!tunnel)continue
      const hits=items.flatMap((item,i)=>tunnel.overlaps(item[1],item[2],...footprint(item))?[i]:[])
      all.push({tunnel,hits,center:Math.abs((last+28)/2-tick)})
    }
  }
  return all
}

export function openTunnel({track,items},show,apply){
  const {x,z,scale}=track.board,old=track.tunnel
  const all=locations(track,items)
  if(!all.length){
    show('Túnel na montanha','<p>O túnel precisa de uma reta de pelo menos 42 m simulados, com espaço dos dois lados. Alongue uma reta em Trilhos ou mova o desvio.</p><button class="yellow" id="goTracks">Editar trilhos</button>')
    el('goTracks').onclick=()=>{document.querySelector('dialog').close();el('tracks').click()}
    return
  }
  const lines=[...new Set(all.map(p=>p.tunnel.index))]
  const best=choices=>choices.reduce((a,b)=>b.hits.length<a.hits.length||
    (b.hits.length===a.hits.length&&b.center<a.center)?b:a)
  const initial=all.find(p=>same(p.tunnel,old))||best(all)
  const modal=document.querySelector('dialog')
  modal.classList.add('turnout')
  modal.addEventListener('close',()=>modal.classList.remove('turnout'),{once:true})
  const scenery=items.map(item=>{
    const [,u,v]=item,[w,h]=footprint(item)
    return `<rect x="${u-w}" y="${v-h}" width="${2*w}" height="${2*h}" rx=".18" fill="${item[0]<2?'#94bb79':'#cfb899'}"/>`
  }).join('')
  const points=track.path.filter((_,i)=>i%2===0).map(([x,z])=>x.toFixed(2)+','+z.toFixed(2)).join(' ')
  show('Túnel na montanha',`
    <div class="loopBoard">
      <svg id="loopPreview" viewBox="${-29*scale} ${-19*scale} ${58*scale} ${38*scale}" aria-label="Toque em uma reta ou arraste a montanha">
        <rect x="${-x}" y="${-z}" width="${2*x}" height="${2*z}" rx="1" fill="#364f42"/>
        ${scenery}
        <polygon points="${points}" fill="none" stroke="#1c2420" stroke-width="1.6"/>
        <polygon points="${points}" fill="none" stroke="#f1eede" stroke-width=".7"/>
        ${sidingSVG(track)}<g id="tunnelPreview"></g>
      </svg>
      <div class="loopStats"><strong id="loopLength">36 m de túnel</strong><span>Via principal</span></div>
    </div>
    <div class="loopTools">
      <div class="qty"><button id="prevRail" title="Reta anterior">${icon('back')}</button><strong id="loopLabel"></strong><button id="nextRail" title="Próxima reta">${icon('forward')}</button></div>
      <p id="loopTip">Toque em uma reta ou arraste a montanha. Use a barra para ajustar a posição.</p>
      <input type="range" min="0" id="tunnelOffset" aria-label="Posição do túnel na reta">
      <div class="loopMessage" role="status"><span id="tunnelStatus"></span>
        <label id="loopWarning" hidden><input type="checkbox" id="moveBlocked"><span></span></label>
      </div>
      <div class="loopActions">
        ${old?'<button id="removeSiding" title="Remover túnel">'+icon('trash')+'</button>':''}
        <button id="setLoop" class="yellow"></button>
      </div>
    </div>`)
  const svg=el('loopPreview'),slider=el('tunnelOffset'),submit=el('setLoop')
  const allow=el('moveBlocked'),warning=el('loopWarning'),status=el('tunnelStatus')
  let selected,rail,drag
  function controls(){
    const current=same(selected.tunnel,old)
    submit.textContent=current?'Posição atual':old?'Mover túnel':'Instalar túnel'
    submit.disabled=current||!!drag||!!selected.hits.length&&!allow.checked
  }
  function select(next){
    selected=next
    const {tunnel,hits}=next
    rail=all.filter(p=>p.tunnel.index===tunnel.index)
    el('loopLabel').textContent='Reta '+(lines.indexOf(tunnel.index)+1)+' de '+lines.length
    const i=rail.indexOf(next)
    slider.max=rail.length-1;slider.value=i;slider.disabled=rail.length===1
    slider.style.setProperty('--value',100*i/Math.max(1,rail.length-1)+'%')
    el('tunnelPreview').innerHTML=tunnelSVG(next)+hits.map(i=>
      `<circle cx="${items[i][1]}" cy="${items[i][2]}" r="${scale*.9}" fill="#ff7266" stroke="#ffddd6" stroke-width=".2"/>`
    ).join('')
    allow.checked=false
    warning.hidden=hits.length===0
    status.textContent=hits.length?'':'Espaço livre para a montanha.'
    warning.querySelector('span').textContent='Reposicionar '+hits.length+(hits.length===1?' peça em conflito':' peças em conflito')
    controls()
  }
  for(const [id,n] of [['prevRail',-1],['nextRail',1]]){
    el(id).disabled=lines.length===1
    el(id).onclick=()=>{
      const index=lines[(lines.indexOf(selected.tunnel.index)+n+lines.length)%lines.length]
      select(best(all.filter(p=>p.tunnel.index===index)))
    }
  }
  allow.onchange=controls
  slider.oninput=()=>select(rail[+slider.value])
  function point(e){
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
    let nearest=null,distance=6*scale
    for(const candidate of all){
      const d=Math.hypot(p.x-candidate.tunnel.x,p.y-candidate.tunnel.z)
      if(d<distance){distance=d;nearest=candidate}
    }
    if(nearest&&nearest!==selected)select(nearest)
  }
  svg.onpointerdown=e=>{
    if(drag||e.button!==0)return
    drag={id:e.pointerId,before:selected};svg.setPointerCapture(e.pointerId)
    point(e);controls()
  }
  svg.onpointermove=e=>{if(e.pointerId===drag?.id)point(e)}
  svg.onpointerup=e=>{if(e.pointerId===drag?.id){point(e);drag=null;controls()}}
  svg.onlostpointercapture=svg.onpointercancel=e=>{
    if(e.pointerId===drag?.id){const {before}=drag;drag=null;select(before)}
  }
  function finish(items,next){modal.close();apply(items,next)}
  if(old)el('removeSiding').onclick=()=>finish(items,setMountain(track,null))
  submit.onclick=()=>{
    if(submit.disabled)return
    const next=setMountain(track,selected.tunnel)
    if(!next)return
    const hits=blocked(items,next)
    if(hits.length&&!allow.checked)return
    const moved=relocate(items,next,hits)
    if(!moved){warning.hidden=true;status.textContent='Sem espaço para as peças. Tente outra posição.';return}
    finish(moved,next)
  }
  select(initial)
}
