// Construções da loja na Serra das Pontes: vila, cidade, fazenda, mina, estação rural, passagem de nível e outdoor.
import * as T from 'three'
import {criar,medidas} from './acervo.js'
import {logo} from './models.js'
import * as G from './serra-geo.mjs'
import {PASSAGEM,OUTDOORS} from './serra-visual.mjs'
import {criarPassagem} from './passagem.js'
import {montanhas} from './montanhas.js'
import {PECAS} from './pecas.mjs'

const PI=Math.PI
// [modelo, dx, dz, giro, pintura1, pintura2] relativo ao centro do platô
const LUGARES={
  vila:[['barroca',-.4,3.2,PI],['casa',-5.2,1.6,PI*.5,0xe8e2d0,0x7a8f9a],['casa',4.7,1.9,-PI*.5,0xc9785a,0xf3ead8],['casa',-3.2,-3.6,.1,0xe9c57a,0xffffff],['casa',.6,-4.6,-.05,0x9fc0b4,0xffffff],['casa',4.0,-3.1,-.25,0xf0ead8,0x4a7a9a],['caixa',-5.6,-1.7,0],['gente',-.6,-.4,.4],['gente',1.9,.6,2.2],['poste',-2.2,-1.1,0],['poste',2.3,-1.0,0]],
  cidade:[['predio',-5.4,-3.2,0],['hospital',2.6,-4.4,0],['matriz',-6.0,4.2,.3],['moderna',.0,2.7,0],['posto',5.6,2.6,-.35],['rural',-.4,7.2,0,0xdfe6d8,0x3f6a58],['casa',7.6,-1.6,-PI*.5,0xe9c57a,0xffffff],['gente',-1.6,.1,1],['gente',3.0,.2,3],['poste',-3.0,.4,0],['poste',2.4,-.6,0],['poste',-2.4,4.9,0]],
  fazenda:[['silo',-2.4,3.0,PI],['metalico',2.6,3.4,PI],['metalico',6.1,1.4,PI],['armazem',-1.2,-3.0,PI],['caixa',5.4,-2.2,0],['casa',-6.4,-1.0,PI*.5,0xf0ead8,0x4a7a9a],['cerca',3.8,-6.2,.2],['cerca',1.2,-6.8,0],['cerca',-1.5,-6.8,0],['gente',3.5,-.4,1]],
  mina:[['mineradora',.6,-.6,0],['combustivel',-1.0,3.0,.2],['gente',2.0,2.2,2]]
}
export const MODELOS=['barroca','casa','caixa','gente','poste','predio','hospital','matriz','moderna','posto','rural','silo','metalico','armazem','cerca','mineradora','combustivel','cancela','braco','outdoor','subestacao','cimenteiro','coqueiro','arvore','ipe']
export function construirVila(){
  const grupo=new T.Group(),alvos=[],pedra=new T.MeshStandardMaterial({color:0x8d877a,roughness:.95})
  grupo.name='vila'
  function por(id,x,y,z,giro=0,c1=null,c2=null,assoalho=0){
    const o=new T.Group();o.add(criar(id,{c1,c2}))
    o.position.set(x,y,z);o.rotation.y=giro
    o.userData.produto=id;o.userData.modelo=id
    if(assoalho){ // embasamento de pedra em terreno inclinado
      const b=medidas(id),w=b.max.x-b.min.x+.16,d=b.max.z-b.min.z+.16,m=new T.Mesh(new T.BoxGeometry(w,assoalho,d),pedra)
      m.position.set((b.max.x+b.min.x)/2,-assoalho/2+.02,(b.max.z+b.min.z)/2);m.receiveShadow=true;m.castShadow=true;o.add(m)
    }
    grupo.add(o);alvos.push(o);return o
  }
  for(const p of G.PLATOS)for(const [id,dx,dz,giro,c1,c2] of LUGARES[p.id])por(id,p.x+dx,G.alturaTerreno(p.x+dx,p.z+dz)-.01,p.z+dz,giro,c1??null,c2??null)
  // estação rural atrás da plataforma do Expresso
  por('rural',-39.5,G.alturaTerreno(-39.5,-20.2)+.12,-20.0,PI,null,null,1.4)
  // subestação e cimenteiro perto da ponte, com vista do trem
  const ap=(id,x,z,g,b=2.2)=>{const m=medidas(id);let y=-9;for(const a of [m.min.x,0,m.max.x])for(const c of [m.min.z,0,m.max.z])y=Math.max(y,G.alturaTerreno(x+a,z+c));return por(id,x,y-.35,z,g,null,null,b)}
  ap('subestacao',22,12.6,0,2.6)
  ap('cimenteiro',-24,-9.6,PI,3)
  // outdoor da loja de frente para a via
  for(const [x,z,g] of OUTDOORS){
    const o=por('outdoor',x,G.alturaTerreno(x,z)-.1,z,g,null,null,0);o.add(logo(2.8,0,1.66,.05),logo(2.8,0,1.66,-.05,Math.PI))
  }
  // passagem de nível sobre as duas vias da encosta sul
  const z0=(PASSAGEM.vias[0]+PASSAGEM.vias[1])/2,yv=G.yPerfil(PASSAGEM.x,'sul')
  const passagem=criarPassagem({vias:PASSAGEM.vias.map(z=>z-z0),meia:6.6,altura:(x,z)=>G.alturaTerreno(PASSAGEM.x+x,z0+z)-yv})
  passagem.position.set(PASSAGEM.x,yv,z0);grupo.add(passagem)
  // relevo ao redor, costurado na borda do terreno
  const M=G.MUNDO,cx=(M.x0+M.x1)/2,cz=(M.z0+M.z1)/2,mx=(M.x1-M.x0)/2-1.5,mz=(M.z1-M.z0)/2-1.5
  const serra=montanhas({alcance:260,alto:62,voltas:300,aneis:30,semente:5,centro:[cx,cz],rx:mx,rz:mz,borda:a=>{
    const c=Math.cos(a),s=Math.sin(a),k=Math.min(mx/Math.max(1e-6,Math.abs(c)),mz/Math.max(1e-6,Math.abs(s))),x=cx+c*k,z=cz+s*k
    return [x,z,G.alturaTerreno(x,z)-.25]
  }})
  grupo.add(serra)
  return {grupo,alvos,passagem:passagem.userData.passagem,serra}
}
