import {placements,dragTo,sameSiding} from './placement.js'
import {blocked} from './layout.js'

// Project only the handles and a temporary guide. Rebuild the 3D meshes once,
// after approval, rather than reconstructing the terrain for every mouse move.
export function loopOverlay(state,project,callbacks){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.id='loopOverlay'
  svg.setAttribute('aria-hidden','true')
  document.getElementById('world').after(svg)
  let drag=null,grips=[],path=[],key=''
  function clear(){
    drag=null;grips=[];path=[];key=''
    svg.replaceChildren()
  }
  function paint(track,issue=false){
    const s=track.siding
    grips=[s.path[0],s.path.at(-1),s.at(s.length/2)].map(project)
    const next=[...grips,!!drag,issue].join('/')
    if(next===key)return
    key=next
    path=s.path.filter((_,i)=>!(i%3)).map(project)
    const color=issue?'#ff856b':'#ffcf31'
    const line=path.map(([u,v])=>u.toFixed(1)+','+v.toFixed(1)).join(' ')
    const handles=grips.map(([u,v],i)=>`<g transform="translate(${u} ${v})">
      <circle r="11.5" fill="${i===2?color:'#fff2bc'}" stroke="#232619" stroke-width="2"/>
      ${i<2?'<text font-size="12" font-weight="bold" y="4" text-anchor="middle" fill="#181919">'+(i?'B':'A')+'</text>':
        '<path d="M-6 0H6M0-6V6M-3-3-6 0l3 3M3-3 6 0 3 3M-3-3 0-6l3 3M-3 3 0 6 3 3" stroke="#181919" fill="none" stroke-width="1.5"/>'}
    </g>`).join('')
    svg.innerHTML=`<g fill="none" stroke-linejoin="round" opacity="${drag?1:.7}"><polyline points="${line}" stroke="#242719" stroke-width="${drag?8:4}"/><polyline points="${line}" stroke="${color}" stroke-width="${drag?5:2}"/></g>${handles}`
  }
  function hit(e){
    const radius=e.pointerType==='touch'?22:14
    const distance=([x,y])=>Math.hypot(e.clientX-x,e.clientY-y)
    let best=radius,part=null
    grips.forEach((p,i)=>{
      const d=distance(p)
      if(d<best){best=d;part=['a','b','move'][i]}
    })
    return part||(path.some(p=>distance(p)<radius*.65)?'move':null)
  }
  return {
    hit,clear,
    draw(visible){
      if(!visible||!state.track.siding){if(grips.length)clear();return}
      if(!drag)paint(state.track)
    },
    down(e,pos){
      const part=hit(e)
      if(!part||!state.track.siding)return false
      drag={part,from:[pos.x,pos.z],choices:placements(state.track),draft:state.track}
      paint(state.track);return true
    },
    move(pos){
      if(!drag)return
      const next=dragTo(state.track,drag.part,drag.from,[pos.x,pos.z],drag.choices)
      if(next)drag.draft=next
      paint(drag.draft,!next||blocked(state.items,drag.draft).length>0)
    },
    up(){
      if(!drag)return
      const next=drag.draft
      drag=null
      callbacks.turnout(sameSiding(state.track.siding,next.siding)?null:next)
    },
    active:()=>!!drag
  }
}
