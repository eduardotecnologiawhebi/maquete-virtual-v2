// O riacho nasce no lago dentro da volta e cruza a via oeste uma única vez.
// Amostras transversais em X crescente evitam que as duas margens se cruzem.
export function criarLago(track){
  const reta=track.straights.find(l=>l.index===3)
  const tick=Math.round(reta.length*2)
  const [x,z,yaw]=track.route(reta.start+tick/4)
  const ponte={index:3,tick,x,z,yaw,rotacaoY:yaw+Math.PI,w:x,comprimento:7.6,largura:3.92,vao:6}
  const amostras=[]
  const eixo=u=>{
    if(u<x-4)return z-4*Math.sin((u-x+4)*.127)**2
    const d=Math.max(0,u-x-4)
    const meandro=5.1*Math.sin(d*.163)*Math.min(1,d/6)+1.2*Math.sin(d*.073)
    const lago=Math.min(1,Math.max(0,(u-2)/12))
    return z+meandro*(1-lago)+lago*(3.4+.6*Math.sin(u*.56))
  }
  let s=0
  for(let u=-90;u<=21;u+=.25){
    const v=eixo(u),anterior=amostras.at(-1)
    if(anterior)s+=Math.hypot(u-anterior.x,v-anterior.z)
    const rampa=Math.min(1,Math.max(0,(u-x-4)/6))
    const ponta=Math.min(1,(21-u)/6,(u+90)/5)
    const curva=Math.sqrt(1-(1-ponta)**2)
    const meia=(3+rampa*(.36*Math.sin(u*.57)+4.6*Math.exp(-(((u-13)/8)**2))))*curva
    const agua=meia*Math.min(.82,.61+.04*(meia-3))*(1+.054*Math.cos(u*1.38)+.032*Math.sin(u*2.8))
    const ponto=d=>[u,v+d]
    amostras.push({x:u,z:v,w:u,s,tan:[1,0],esq:ponto(meia),dir:ponto(-meia),
      aguaEsq:ponto(agua),aguaDir:ponto(-agua),ponte:Math.abs(u-x)<=3?0:-1,fora:u< -52||u>0})
  }
  const anel=(a,b)=>[...amostras.map(p=>p[a]),...amostras.slice(1,-1).reverse().map(p=>p[b])]
  const curso={ok:true,lago:true,amostras,pontes:[ponte],chao:{meiaLado:75*track.board.scale},
    meia:3,largura:6,larguraAgua:3.6,meiaAgua:1.8,larguraMargem:1.2,semente:43,
    poligonos:{agua:anel('aguaDir','aguaEsq'),corredor:anel('dir','esq')}}
  return {curso,pontes:curso.pontes}
}
