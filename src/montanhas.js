// Serra ao fundo: relevo 3D em anel, com mata, pedra e névoa azulada pela distância.
import * as T from 'three'
import {solo} from './solo.js'
import {comNeve} from './neve.js'
const h=(x,y)=>{let n=Math.imul(x,374761393)^Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296}
const vn=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v}
const cume=(x,y)=>{let a=.5,r=0,p=1;for(let o=0;o<6;o++){const n=1-Math.abs(vn(x,y)*2-1);r+=a*n*n*p;p=Math.min(1,n*n*1.5);x=x*2.03+17;y=y*2.03+9;a*=.5}return r}
// rx, rz: meia medida do vazio central (elipse); alcance: largura do anel; alto: altura máxima; base: altura do pé.
export function montanhas({rx=60,rz=60,alcance=150,alto=40,base=-.6,centro=[0,0],voltas=220,aneis=26,semente=3,borda=null}={}){
  const pos=[],col=[],idx=[],c=new T.Color(),mata=new T.Color(0x4d7634),mata2=new T.Color(0x72923f),pedra=new T.Color(0x86796a),longe=new T.Color(0x6f8f86)
  for(let j=0;j<=aneis;j++){
    const t=j/aneis,k=t**1.35
    for(let i=0;i<=voltas;i++){
      const a=(i%voltas)/voltas*Math.PI*2,b=borda?.(a),x=(b?b[0]:centro[0]+Math.cos(a)*rx)+Math.cos(a)*k*alcance,z=(b?b[1]:centro[1]+Math.sin(a)*rz)+Math.sin(a)*k*alcance,pe=b?b[2]+(base-b[2])*Math.min(1,t*1.6):base
      const sobe=Math.min(1,t/.16),n=cume(x*.0125+semente*11,z*.0125+semente*5),grande=.45+.75*vn(x*.0065+semente,z*.0065+3)
      const y=pe+(sobe*sobe*(3-2*sobe))*alto*(.06+.94*Math.sin(Math.PI*Math.min(1,.12+t*.72)))*n*1.45*grande
      pos.push(x,y,z)
      const e=Math.min(1,Math.max(0,(y-base)/alto)),m=vn(x*.09,z*.09)
      c.copy(mata).lerp(mata2,m).lerp(pedra,Math.min(1,Math.max(0,(e-.40)*2.3+(m-.5)*.6))).lerp(longe,t*.18)
      const s=.72+.5*vn(x*.5,z*.5);col.push(c.r*s,c.g*s,c.b*s)
    }
  }
  const w=voltas+1
  for(let j=0;j<aneis;j++)for(let i=0;i<voltas;i++){const a=j*w+i;idx.push(a,a+1,a+w,a+1,a+w+1,a+w)}
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals()
  const uni={tMata:{value:solo.grama},tPedra:{value:solo.rocha},uHaze:{value:new T.Color()},uDist:{value:new T.Vector2(rx*.6,rx+alcance*1.25)}}
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide,fog:false,envMapIntensity:.5})
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,uni)
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vMundo;').replace('#include <begin_vertex>','#include <begin_vertex>\nvMundo=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vMundo;uniform vec3 uHaze;uniform vec2 uDist;uniform sampler2D tMata,tPedra;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float q1=texture2D(tMata,vMundo.xz*.09).g,q2=texture2D(tMata,vMundo.xz*.021+.4).g,q3=texture2D(tPedra,vMundo.xz*.03).r;
        diffuseColor.rgb*=(.45+1.5*q1)*(.55+1.35*q2)*(.6+1.2*q3);`)
      .replace('#include <opaque_fragment>','float dz=distance(vMundo,cameraPosition);outgoingLight=mix(outgoingLight,uHaze,clamp(smoothstep(uDist.x,uDist.y,dz)*.86+.09,0.,.95));\n#include <opaque_fragment>')
  }
  const m=new T.Mesh(g,comNeve(mat));m.name='montanhas';m.receiveShadow=false;m.frustumCulled=false
  // acompanha a cor da névoa e aproxima o véu quando o tempo fecha
  m.userData.neblina=(cor,fator)=>{uni.uHaze.value.copy(cor);uni.uDist.value.set(rx*.6*fator,(rx+alcance*1.25)*(.35+.65*fator))}
  return m
}
