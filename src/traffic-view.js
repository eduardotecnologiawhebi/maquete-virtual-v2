import {train} from './models.js'
import {listarVagoes} from './composicao.mjs'
import {poses} from './poses.mjs'
import {passo} from './despacho.mjs'
import {sinalizacao} from './sinalizacao.mjs'

export function trafficView(scene,cache,vias,types,engine,status){
  let state=vias.estado,signals,last=''
  const groups=types.map((cars,j)=>{
    const motor=j?(engine+1)%5:engine
    const units=[null,...listarVagoes(cars)]
    return units.map((car,i)=>{
      const key=j+'-'+(car?i+car.tipo:'loco'+motor)
      if(!cache.has(key))cache.set(key,train(motor,i-1,car?.argumentosTrain.tanker))
      const obj=cache.get(key)
      scene.add(obj)
      if(!i)obj.userData.lamps.visible=true
      return obj
    })
  })
  return {
    paused:false,focus:0,grupos:groups,get estado(){return state},
    frame(dt,lamps){
      if(dt)state=passo(state,dt)
      for(const [j,id] of ['A','B'].entries()){
        for(const u of poses(vias,state,id,types[j]).unidades){
          const obj=groups[j][u.indice]
          obj.position.set(u.x,0,u.z)
          obj.rotation.y=u.rotacaoY
        }
      }
      signals=sinalizacao(vias,state,{anterior:signals})
      lamps.forEach((lamp,i)=>lamp.material.color.setHex(signals.agulhas[1-i].abertura?0xffbe14:0x47ff93))
      const text=state.trens.map(t=>t.id+' · '+(t.situacao==='na-fila'&&t.v<.05?'aguardando':Math.round(t.v)+' km/h')).join('     /     ')
      if(last!==text){last=text;status.textContent=text}
      return groups[this.focus][0]
    },
    remove(){groups.flat().forEach(m=>scene.remove(m))}
  }
}
