import {setMountain,tunnelSVG} from './mountain.js'
import {refit,sidingSVG} from './siding.js'
import {boards} from './maps.js'
import {makeTrack} from './track.js'
import {footprint,resizeIssue,METRES_PER_UNIT} from './layout.js'

function bounds(board){
  return `x="${-board.x}" y="${-board.z}" width="${board.x*2}" height="${board.z*2}" rx="1"`
}
export function openMap(state,show,apply){
  const {items,track}=state,current=track.board
  const route=track.path.filter((_,i)=>i%4===0).map(([x,z])=>x.toFixed(2)+','+z.toFixed(2)).join(' ')
  const scenery=items.map(item=>{
    const [kind,x,z]=item,[w,h]=footprint(item)
    return kind<2?`<circle fill="#9bc688" cx="${x}" cy="${z}" r=".83"/>`:
      `<rect fill="#dbbe93" x="${x-w}" y="${z-h}" width="${Math.max(w*2,.55)}" height="${Math.max(h*2,.55)}" rx=".24"/>`
  }).join('')
  show('Tamanho do mapa',`
    <div class="mapChoices">${boards.map(b=>`<button data-board="${b.id}">${b.name}<small>${b===current?'Atual':(b.scale**2).toLocaleString('pt-BR')+'× a área'}</small></button>`).join('')}</div>
    <svg id="mapPreview" viewBox="-56 -36 112 72" aria-label="Prévia do terreno e do circuito">
      <defs><pattern width="4" height="4" patternUnits="userSpaceOnUse" id="mapGrid"><path d="M0 4V0H4" fill="none" stroke="#b8d8b6" stroke-width=".16" opacity=".35"/></pattern></defs>
      <rect ${bounds(current)} fill="#314338"/>
      <g id="mapLimits"></g>
      <rect ${bounds(boards[2])} fill="url(#mapGrid)"/>
      <rect ${bounds(current)} fill="none" stroke="#eff9db" stroke-width=".38" stroke-dasharray="1.2 1"/>
      ${scenery}
      <polygon points="${route}" fill="none" stroke="#172024" stroke-width="1.9"/>
      <polygon points="${route}" fill="none" stroke="#fff7da" stroke-width=".8"/>
      ${sidingSVG(track)}${tunnelSVG(track)}
    </svg>
    <div id="mapStats"></div>
    <p id="mapHelp" role="status"></p>
    <button class="yellow" id="setBoard">Aplicar tamanho</button>`)
  const controls=document.querySelectorAll('[data-board]')
  const help=document.getElementById('mapHelp'),submit=document.getElementById('setBoard')
  let selected=current
  function select(board){
    selected=board
    const issue=resizeIssue(state,board)
    for(const button of controls)button.setAttribute('aria-pressed',String(+button.dataset.board===board.id))
    document.getElementById('mapLimits').innerHTML=`<rect ${bounds(board)} fill="#45664b" stroke="#ffcf31" stroke-width=".85"/>`
    document.getElementById('mapStats').textContent=`${board.x*2*METRES_PER_UNIT} × ${board.z*2*METRES_PER_UNIT} m simulados · ${items.length} de ${board.maxItems} peças`
    help.classList.toggle('problem',!!issue)
    help.textContent=issue||(board===current?'Escolha outro tamanho para ver o novo limite em amarelo.':'O trem, os trilhos e as peças mantêm o tamanho e a posição. Ajuste o percurso em Trilhos.')
    submit.disabled=!!issue||board===current
  }
  for(const button of controls)button.onclick=()=>select(boards[+button.dataset.board])
  submit.onclick=()=>{
    if(selected===current||resizeIssue(state,selected))return
    const base=refit(makeTrack(track.points,selected),track.siding)
    const next=base&&setMountain(base,track.tunnel)
    if(!next)return
    document.querySelector('dialog').close()
    apply(items,next)
  }
  select(current)
}
