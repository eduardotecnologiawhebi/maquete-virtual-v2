import * as T from 'three'

// Posições locais compartilhadas pelo modelo diurno e pela iluminação.
export const postes=[-1,1].flatMap(s=>[-5.29,5.29].map(x=>({x,y:2.73,z:s*1.639})))
const bulbo=new T.CylinderGeometry(.117,.117,.292,16)
const quente=new T.MeshBasicMaterial({color:0xffedb9})
const piso=new T.PlaneGeometry(1.48,1.24).rotateX(-Math.PI/2)
let brilho

export function iluminarPostes(grupo){
  if(!brilho){
    const data=new Uint8Array(32*32*4)
    for(let i=0;i<1024;i++){
      const r=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/15.5
      data.set([255,185,92,Math.round(150*Math.max(0,1-r*r)**2)],4*i)
    }
    const map=new T.DataTexture(data,32,32)
    map.magFilter=map.minFilter=T.LinearFilter
    map.needsUpdate=true
    brilho=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  }
  const luzes=new T.InstancedMesh(bulbo,quente,postes.length)
  const reflexos=new T.InstancedMesh(piso,brilho,postes.length)
  luzes.name='lampadas-estacao'
  reflexos.name='brilho-plataforma'
  const m=new T.Matrix4()
  postes.forEach(({x,y,z},i)=>{
    luzes.setMatrixAt(i,m.makeTranslation(x,y,z))
    reflexos.setMatrixAt(i,m.makeTranslation(x,.322,z))
  })
  grupo.add(luzes,reflexos)
}
