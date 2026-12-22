// Enquadramento em perspectiva a partir da cauda. Os oito cantos de cada
// veículo são projetados na base da câmera, inclusive em curvas fechadas.
export function cameraCauda(unidades,aspecto,giro=0,inclinacao=0,zoom=1){
  const fim=unidades.at(-1),inicio=unidades[0]
  const a=fim.rotacaoY??fim.rotation.y
  const ultimo=fim.position??fim,primeiro=inicio.position??inicio
  const y0=ultimo.y??0 // elevação da última unidade (viaduto, rampas); 0 nos mapas planos
  const dx=primeiro.x-ultimo.x,dz=primeiro.z-ultimo.z
  const comprimento=Math.hypot(dx,dz)
  // A direção local domina para não inverter a vista nas curvas em U.
  const peso=.46/Math.max(1,comprimento)
  const ang=Math.atan2(Math.sin(a)+peso*dz,Math.cos(a)-peso*dx)+giro+.105
  const az=Math.sin(ang),ax=Math.cos(ang)
  const el=Math.max(.24,Math.min(1.19,.419+inclinacao))
  const ce=Math.cos(el),se=Math.sin(el)
  const fov=48,ty=Math.tan(fov*Math.PI/360)*.65,tx=ty*aspecto*1.29
  let esq=-Infinity,dir=-Infinity,cima=-Infinity,baixo=-Infinity
  for(const u of unidades){
    const p=u.position??u,r=u.rotacaoY??u.rotation.y,c=Math.cos(r),s=Math.sin(r),dy=(p.y??0)-y0
    for(let i=0;i<8;i++){
      const x=i&1?2.88:-2.88,z=i&2?.61:-.61,y=(i&4?2.02:.13)+dy
      const X=p.x-ultimo.x+x*c+z*s,Z=p.z-ultimo.z-x*s+z*c
      const frente=-X*ax+Z*az,lado=X*az+Z*ax
      const altura=frente*se+y*ce,prof=frente*ce-y*se
      esq=Math.max(esq,-lado-tx*prof);dir=Math.max(dir,lado-tx*prof)
      baixo=Math.max(baixo,-altura-ty*prof);cima=Math.max(cima,altura-ty*prof)
    }
  }
  const d=Math.max(6.5,(dir+esq)/(2*tx),(cima+baixo)/(2*ty))
  const distancia=d+(zoom-1)*Math.max(3,d-3)
  const lateral=(dir-esq)/2,altura=(cima-baixo)/2
  const x=ultimo.x+lateral*az-ax*altura*se,z=ultimo.z+lateral*ax+az*altura*se
  const y=altura*ce+y0
  const posicao=[x+distancia*ce*ax,y+distancia*se,z-distancia*ce*az]
  const foco=distancia+Math.max(0,comprimento*.33)
  return {posicao,alvo:[posicao[0]-ax*ce*foco,posicao[1]-se*foco,posicao[2]+az*ce*foco],fov,near:.12,far:Math.max(140,foco+70),vista:'cauda'}
}
