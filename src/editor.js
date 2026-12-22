import {pecaToca} from './ocupacao.mjs'
import * as T from 'three'
import {conflict,footprint} from './layout.js'
import {pieces} from './land.js'

// The active transformation lives only in the preview until a valid drop.
export function editor(scene,state,objects,refresh,callbacks){
  const frame=new T.Group()
  const fill=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    transparent:true,opacity:.19,depthTest:false,depthWrite:false
  }))
  fill.rotation.x=-Math.PI/2;fill.renderOrder=10;frame.add(fill)
  const edge=new T.MeshBasicMaterial({transparent:true,depthTest:false,depthWrite:false})
  for(let i=0;i<4;i++){
    const line=new T.Mesh(new T.BoxGeometry(),edge)
    line.renderOrder=11;frame.add(line)
  }
  frame.visible=false;scene.add(frame)
  let index=-1,candidate,problem='',drag=null
  const selected=()=>index>=0
  function preview(){
    const [kind,x,z,turn]=candidate,[w,h]=footprint(candidate)
    problem=conflict(candidate,state.items,index)||(state.river?.curso&&pecaToca(state.river.curso,candidate)?'Sobre o riacho':'')
    const obj=objects()[index]
    obj.position.set(x,0,z);obj.rotation.y=turn*Math.PI/2
    frame.position.set(x,.085,z);frame.visible=true
    const a=Math.max(.41,w+.1),b=Math.max(.41,h+.1)
    fill.scale.set(2*a,2*b,1)
    for(let i=0;i<4;i++){
      const side=i%2,sign=i<2?1:-1,line=frame.children[i+1]
      line.position.set(side?sign*a:0,0,side?0:sign*b)
      line.scale.set(side?.095:2*a+.09,.05,side?2*b+.09:.095)
    }
    edge.color.set(problem?0xff4841:0x57ffbb);fill.material.color.copy(edge.color)
    refresh()
    callbacks.hint(problem?problem+' · Mova para uma área livre':pieces[kind]+' · Solte ou toque para posicionar',!!problem)
  }
  function cancel(){
    if(selected()){
      const [,x,z,t]=state.items[index],obj=objects()[index]
      obj.position.set(x,0,z);obj.rotation.y=t*Math.PI/2
    }
    index=-1;drag=null;frame.visible=false;refresh();callbacks.hint('')
  }
  function commit(){
    if(problem)return
    const i=index,next=candidate
    cancel()
    if(next.some((n,j)=>n!==state.items[i][j])){
      const items=state.items.slice();items[i]=next;callbacks.save(items)
    }
  }
  function position(point){
    candidate[1]=Math.round((point.x-drag.dx)*10)/10
    candidate[2]=Math.round((point.z-drag.dz)*10)/10
    preview()
  }
  function down(point,pick){
    if(!selected()){
      index=pick()
      if(!selected())return false
      candidate=state.items[index].slice()
      drag={dx:point.x-candidate[1],dz:point.z-candidate[2],first:true}
      preview()
    }else{
      const same=pick()===index
      drag={dx:same?point.x-candidate[1]:0,dz:same?point.z-candidate[2]:0,first:false}
    }
    return true
  }
  function up(point,moved){
    if(!drag)return
    // With two taps the second tap sets the center, even when it falls
    // inside the current footprint of a long station.
    if(!moved){drag.dx=0;drag.dz=0}
    if(!drag.first||moved){position(point);commit()}
    drag=null
  }
  function rotate(i=index){
    if(i<0)return
    if(!selected()){index=i;candidate=state.items[i].slice()}
    candidate[3]=(candidate[3]+1)%4
    preview()
    if(callbacks.tool()===7){
      if(problem)callbacks.moveTool()
      else commit()
    }
  }
  return {cancel,down,position,up,rotate,selected}
}
