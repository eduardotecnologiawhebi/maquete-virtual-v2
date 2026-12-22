// Passagem de nível: estrada de terra, pranchas entre os trilhos e cancelas que descem quando o trem se aproxima.
// Referencial local: a via corre em X e a estrada em Z. vias: posições Z de cada linha atravessada.
import * as T from 'three'
import {criar} from './acervo.js'
import {repetida} from './solo.js'
const lampada=[]
export function criarPassagem({vias=[0],meia=8,largura=2,altura=()=>0,trilho=.17,terra=true}={}){
  const g=new T.Group();g.name='passagem'
  const zMin=Math.min(...vias),zMax=Math.max(...vias),W=largura/2
  // leito da estrada: sobe até o trilho perto de cada via
  const nz=Math.ceil((zMax-zMin+2*meia)/.35),nx=10,pos=[],uv=[],cor=[],idx=[]
  for(let j=0;j<=nz;j++){
    const z=zMin-meia+(zMax-zMin+2*meia)*j/nz,dv=Math.min(...vias.map(v=>Math.abs(z-v))),k=1-Math.min(1,Math.max(0,(dv-.62)/1.1)),r=k*k*(3-2*k)
    const ponta=Math.min(1,Math.min(j,nz-j)/7)
    for(let i=0;i<=nx;i++){
      const u=i/nx*2-1,x=u*(W+(Math.sin(z*2.1+i)*.05)),borda=Math.abs(u)>.99
      const y=altura(x,z)+(borda?-.05:.035)
      pos.push(x,Math.max(y,r*(trilho-.012)+(1-r)*y-(borda?.03:0)),z);uv.push(x*.42,z*.42)
      const c=(terra?.95:1)*(Math.abs(Math.abs(u)-.45)<.2?1.14:.90);cor.push(c,c,c,(borda?0:1)*ponta)
    }
  }
  const w=nx+1
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*w+i;idx.push(a,a+w,a+1,a+1,a+w,a+w+1)}
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(cor,4));geo.setIndex(idx);geo.computeVertexNormals()
  const estrada=new T.Mesh(geo,new T.MeshStandardMaterial({map:repetida(terra?'terra':'asfalto',1,1),vertexColors:true,roughness:.96,transparent:true,polygonOffset:true,polygonOffsetFactor:-1}))
  estrada.receiveShadow=true;g.add(estrada)
  // pranchas de madeira entre e ao lado dos trilhos, com folga para o friso das rodas
  const tabuas=[],o=new T.Object3D(),tom=new T.Color(),cx=new T.BoxGeometry(1,1,1)
  for(const v of vias)for(const dz of [-.56,-.43,-.18,-.06,.06,.18,.43,.56])tabuas.push([0,trilho-.028,v+dz,largura*1.04,.05,Math.abs(dz)>.4?.12:.105])
  const pr=new T.InstancedMesh(cx,new T.MeshStandardMaterial({roughness:.88}),tabuas.length)
  tabuas.forEach(([x,y,z,a,b,c],i)=>{o.position.set(x,y,z);o.scale.set(a,b,c);o.updateMatrix();pr.setMatrixAt(i,o.matrix);pr.setColorAt(i,tom.set([0x6d5640,0x7a6148,0x5f4a37][i%3]))})
  pr.receiveShadow=true;pr.castShadow=true;g.add(pr)
  const faixa=new T.MeshStandardMaterial({color:0xe9e6da,roughness:.9,transparent:true,opacity:.8}),portoes=[]
  for(const s of [-1,1]){
    const zc=(s>0?zMax:zMin)+s*1.75,x=s*(W+.38),y=altura(x,zc)
    const p=criar('cancela'),b=new T.Group();p.position.set(x,y,zc);p.rotation.y=s>0?0:Math.PI
    b.position.set(0,.62,.135);const braco=criar('braco');braco.rotation.y=Math.PI;b.add(braco);p.add(b)
    const luzes=[-1,1].map(k=>{const m=new T.Mesh(new T.SphereGeometry(.052,10,8),new T.MeshStandardMaterial({color:0x4a0d0a,emissive:0xff2414,emissiveIntensity:0,roughness:.4}));m.position.set(k*.2,1.42,.09);p.add(m);return m})
    g.add(p);portoes.push({p,b,luzes})
    const l=new T.Mesh(new T.PlaneGeometry(largura*.86,.13),faixa);l.rotation.x=-Math.PI/2;l.position.set(0,altura(0,zc+s*.3)+.05,zc+s*.3);l.receiveShadow=true;if(!terra)g.add(l)
  }
  let aberta=1,pisca=0,fechar=false;const antes=new Map(),mundo=new T.Vector3()
  function por(a){for(const {b} of portoes)b.rotation.z=-a*1.36}
  por(1)
  g.userData.passagem={
    get fechada(){return fechar},
    // unidades: objetos com position (locomotivas e vagões)
    atualizar(dt,unidades){
      if(!(dt>0))return
      g.getWorldPosition(mundo)
      fechar=false
      for(const u of unidades){
        const dx=u.position.x-mundo.x,dz=u.position.z-mundo.z,dy=(u.position.y??0)-mundo.y,d=Math.hypot(dx,dz)
        const era=antes.get(u);antes.set(u,d)
        if(Math.abs(dy)>2.2||d>16)continue
        if(d<4.2||era!==undefined&&d<era-1e-5&&d<13)fechar=true
      }
      aberta+=Math.max(-dt/1.7,Math.min(dt/2.4,(fechar?0:1)-aberta))
      por(aberta*aberta*(3-2*aberta))
      pisca+=dt
      const on=Math.floor(pisca*2.2)%2
      for(const {luzes} of portoes)luzes.forEach((l,i)=>l.material.emissiveIntensity=aberta<.98&&on===i?3.2:0)
    }
  }
  return g
}
