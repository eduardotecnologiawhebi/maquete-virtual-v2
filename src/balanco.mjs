// O eixo X local é longitudinal. A suspensão gira acima dos truques.
// Irregularidades dependem da posição no terreno, assim o vagão seguinte
// passa pela mesma irregularidade mais tarde, inclusive na marcha a ré.
export function suspensao(pivo,tipo){
  const ganho=tipo==='passageiros'?.84:tipo==='tanque'?1.07:1
  let x,z,yaw,vel=0,rolagem=0,giro=0
  function limpar(){
    x=undefined
    pivo.rotation.x=vel=rolagem=giro=0
  }
  function passo(pos,angulo,dt){
    if(!(dt>0))return
    const dx=pos.x-x,dz=pos.z-z
    const ds=Math.hypot(dx,dz)
    if(x===undefined||ds>2.4||dt>.5){
      limpar()
    }else{
      const delta=Math.atan2(Math.sin(angulo-yaw),Math.cos(angulo-yaw))
      const v=Math.min(5,ds/dt)
      const sentido=dz*Math.sin(angulo)-dx*Math.cos(angulo)<0?-1:1
      const curva=Math.max(-.014,Math.min(.014,delta/dt*v*sentido*.014))
      const via=Math.sin(pos.x*2.1+pos.z*1.7)*.009+Math.sin(pos.z*3.6-pos.x*2.7)*.005
      const alvo=ganho*(via*Math.min(1,v/2.6)+curva)
      // Mola amortecida com subpassos limitados mesmo nos quadros lentos.
      const n=Math.ceil(dt*90),h=dt/n
      for(let i=0;i<n;i++){
        vel+=(alvo-vel)*(1-Math.exp(-18*h))
        giro+=((vel-rolagem)*108-10*giro)*h
        rolagem+=giro*h
      }
      pivo.rotation.x=Math.max(-.027,Math.min(.027,rolagem))
    }
    x=pos.x;z=pos.z;yaw=angulo
  }
  return {passo,limpar}
}
