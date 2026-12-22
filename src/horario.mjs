// Horário e clima de todos os mapas: sol, céu com nuvens, névoa, reflexos do ambiente, chuva e neve.
import * as T from 'three'

export const CLIMAS=Object.freeze({
  limpo:{nome:'Céu limpo',nuvens:.42,sol:1,luz:1,nevoa:1,vento:1},
  nublado:{nome:'Nublado',nuvens:.9,sol:.42,luz:1.18,nevoa:.8,vento:1.5},
  chuva:{nome:'Chuva',nuvens:1,sol:.2,luz:1.0,nevoa:.5,vento:2.1,gotas:'chuva'},
  neblina:{nome:'Neblina',nuvens:.8,sol:.4,luz:1.12,nevoa:.26,vento:.4},
  neve:{nome:'Neve',nuvens:.95,sol:.45,luz:1.25,nevoa:.55,vento:.7,gotas:'neve'}
})
const PERFIS={
  dia:{pos:[-24,31,7],ceu:0xc7dded,nevoa:0xc9dcea,sol:0xfff0d8,forca:3.5,alto:0xcfe4ff,baixo:0x8f8a62,ambiente:.85,farol:24,zenite:0x3a78c8,horizonte:0xcfdde6,env:.52,exposicao:1.0},
  tarde:{pos:[-34,11,12],ceu:0xffbd85,nevoa:0xe0a07c,sol:0xffa860,forca:3.7,alto:0xa9b2dc,baixo:0x8a6350,ambiente:.88,farol:285,zenite:0x3d4f8f,horizonte:0xf0a878,env:.66,exposicao:1.12},
  noite:{pos:[-28,23,12],ceu:0x09162d,nevoa:0x101d35,sol:0x9dbcff,forca:1.5,alto:0x86a0dc,baixo:0x3c3e55,ambiente:1.0,farol:318,zenite:0x040a1a,horizonte:0x14233f,env:.85,exposicao:1.28}
}
const vertice='varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const fragmento=`varying vec3 dir;
uniform vec3 zenite,horizonte,solDir,solCor;uniform float nuvens,tempo,noite,forca;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y);}
float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return r;}
void main(){
  vec3 d=normalize(dir),s=normalize(solDir);
  float y=max(d.y,0.),sol=max(dot(d,s),0.);
  vec3 c=mix(horizonte,zenite,pow(smoothstep(0.,.62,y),.62));
  c+=solCor*(.20*pow(sol,7.)*(1.-noite)+.35*pow(sol,60.)*(1.-nuvens*.8));
  if(noite>.5){
    vec2 p=d.xz*145./(1.+y);float seed=h(floor(p));
    float e=1.-smoothstep(.015,.17,length(fract(p)-.5));
    c+=vec3(.68,.81,1.)*e*step(.955,seed)*smoothstep(.03,.25,d.y)*(1.-nuvens*.8);
    float r=distance(d,normalize(vec3(-1.,.34,-.32)));
    c+=vec3(.75,.85,1.)*(.09*exp(-r*12.)+1.3*(1.-smoothstep(.024,.028,r)))*(1.-nuvens*.6);
  }else c+=solCor*3.*smoothstep(.99955,.9998,sol)*(1.-nuvens*.85);
  if(d.y>.012){
    vec2 p=d.xz/(d.y+.14)*1.15+vec2(tempo*.006,tempo*.002);
    float f=fbm(p*1.25),g=fbm(p*1.25+s.xz*.16);
    float corte=mix(.60,.24,nuvens),m=smoothstep(corte,corte+.24,f)*smoothstep(.012,.17,d.y);
    float claro=clamp(.62+(f-g)*2.6,0.,1.);
    vec3 topo=mix(horizonte*1.04,vec3(1.),.62)*forca,base=mix(horizonte,zenite,.42)*mix(.80,.60,nuvens)*forca;
    c=mix(c,mix(base,topo,claro)+solCor*.25*pow(sol,12.)*(1.-noite),m*mix(.88,.97,nuvens)*(1.-noite*.55));
  }
  c=mix(c,horizonte,1.-smoothstep(-.02,.045,d.y));
  c=mix(c,horizonte*.86,smoothstep(-.02,-.5,d.y));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function horario(scene,sun,skyLight,invalidar,search=''){
  const q=new URLSearchParams(search)
  let atual,perfil,interno,clima=Object.hasOwn(CLIMAS,q.get('clima')??'')?q.get('clima'):'limpo',escalaAtual=1
  let renderer,pmrem,alvo,cenaEnv,aoMudar=()=>{},gotas=null,relogioExterno=null,tempo=0,neveAlvo=0
  const sky=new T.Mesh(new T.SphereGeometry(105,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,depthTest:false,fog:false,vertexShader:vertice,fragmentShader:fragmento,
    uniforms:{zenite:{value:new T.Color()},horizonte:{value:new T.Color()},solDir:{value:new T.Vector3()},solCor:{value:new T.Color()},nuvens:{value:.4},tempo:{value:0},noite:{value:0},forca:{value:1}}
  }))
  sky.renderOrder=-100;sky.frustumCulled=false;sky.name='ceu'
  scene.add(sky)
  function escala(s){
    escalaAtual=s
    sun.position.set(...perfil.pos).multiplyScalar(s)
  }
  function aplicar(){
    const c=CLIMAS[clima],u=sky.material.uniforms,cinza=new T.Color(atual==='noite'?0x0d1626:atual==='tarde'?0x9d8a86:0xaeb9c2)
    const mistura=clima==='limpo'?0:clima==='neblina'?.75:.62
    scene.background.setHex(perfil.ceu)
    scene.fog.color.setHex(perfil.nevoa).lerp(cinza,mistura)
    sun.color.setHex(perfil.sol)
    sun.intensity=perfil.forca*c.sol
    skyLight.color.setHex(perfil.alto)
    skyLight.groundColor.setHex(perfil.baixo)
    skyLight.intensity=perfil.ambiente*c.luz
    u.zenite.value.setHex(perfil.zenite).lerp(cinza,mistura*.9);u.horizonte.value.copy(scene.fog.color)
    u.solDir.value.set(...perfil.pos).normalize();u.solCor.value.setHex(perfil.sol).multiplyScalar(c.sol)
    u.nuvens.value=c.nuvens;u.noite.value=atual==='noite'?1:0;u.forca.value=atual==='noite'?.30:atual==='tarde'?.92:1.05
    if(scene.environment!==undefined&&renderer){
      if(!pmrem)pmrem=new T.PMREMGenerator(renderer)
      cenaEnv??=new T.Scene()
      cenaEnv.add(sky);const p=sky.position.clone();sky.position.set(0,0,0)
      const antes=renderer.toneMapping;renderer.toneMapping=T.NoToneMapping
      const novo=pmrem.fromScene(cenaEnv,0,.1,300)
      renderer.toneMapping=antes
      scene.add(sky);sky.position.copy(p)
      alvo?.dispose();alvo=novo;scene.environment=novo.texture
      scene.environmentIntensity=perfil.env*(c.luz>1?1.15:1)
      renderer.toneMappingExposure=perfil.exposicao
    }
    if(gotas){scene.remove(gotas);gotas.geometry.dispose();gotas.material.dispose();gotas=null}
    if(c.gotas)scene.add(gotas=criarGotas(c.gotas,atual))
    if(relogioExterno)relogioExterno.uVento.value=c.vento
    neveAlvo=c.gotas==='neve'?1:0
    aoMudar(atual,clima)
  }
  function selecionar(valor,s=1){
    atual=Object.hasOwn(PERFIS,valor)?valor:'dia'
    perfil=PERFIS[atual]
    escala(s);aplicar()
    if(interno)interno.visible=false
    invalidar()
  }
  function selecionarClima(v){clima=Object.hasOwn(CLIMAS,v)?v:'limpo';aplicar();invalidar();return clima}
  // Chamado uma vez pela cena: liga reflexos, tom de filme e o vento das folhas.
  function ligar(r,{relogio=null,mudou=()=>{}}={}){
    renderer=r;relogioExterno=relogio;aoMudar=mudou
    r.toneMapping=T.ACESFilmicToneMapping
    aplicar()
  }
  function farol(obj){
    const light=obj.userData.facho
    if(!light)return
    const escuro=atual!=='dia'
    light.intensity=perfil.farol
    light.distance=escuro?13:8
    light.angle=escuro?.29:.35
    light.target.position.x=escuro?-7.1:-6
  }
  function quadro(camera,head,grupos,cabine,dt=0){
    sky.position.copy(camera.position);sky.visible=true
    if(dt>0){
      tempo+=dt;sky.material.uniforms.tempo.value=tempo
      if(relogioExterno)relogioExterno.uTempo.value=(relogioExterno.uTempo.value+dt)%3600
      if(gotas)gotas.userData.mover(dt,camera)
      const n=relogioExterno?.uNeve;if(n&&n.value!==neveAlvo){const f=neveAlvo?dt/9:-dt/3;n.value=Math.min(1,Math.max(0,n.value+f));invalidar()}
    }else if(gotas)gotas.position.copy(camera.position)
    if(grupos){for(const grupo of grupos)farol(grupo[0])}else farol(head)
    // A carroceria fica invisível a bordo. Projete a mesma luz fora da hierarquia dela.
    if(interno)interno.visible=false
    if(atual==='dia'||!cabine||!head.userData.lamps.visible)return
    const f=head.userData.facho
    if(!interno){
      interno=f.clone()
      scene.add(interno,interno.target)
    }
    interno.intensity=f.intensity
    interno.visible=true
    interno.position.copy(f.position).applyQuaternion(head.quaternion).add(head.position)
    interno.target.position.copy(f.target.position).applyQuaternion(head.quaternion).add(head.position)
  }
  selecionar(q.get('hora'),1)
  // névoa: quem define as distâncias multiplica por este fator
  return {selecionar,selecionarClima,ligar,escala,quadro,get atual(){return atual},get tarde(){return atual==='tarde'},get clima(){return clima},get nevoa(){return CLIMAS[clima].nevoa}}
}
// Chuva em riscos e neve em flocos ao redor da câmera. Um só desenho, sem alocar por quadro.
function criarGotas(tipo,hora){
  const chuva=tipo==='chuva',n=chuva?2600:1700,L=chuva?15:13,A=11
  let s=9;const r=()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
  const p=new Float32Array(n*(chuva?6:3)),v=new Float32Array(n)
  for(let i=0;i<n;i++){
    const x=(r()*2-1)*L,y=(r()*2-1)*A,z=(r()*2-1)*L;v[i]=chuva?15+r()*6:.9+r()*.8
    if(chuva){p.set([x,y,z,x-.035,y+.40+r()*.3,z],i*6)}else p.set([x,y,z],i*3)
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3))
  const cor=hora==='noite'?0x6f86ad:chuva?0xc4d2de:0xffffff
  const m=chuva?new T.LineSegments(g,new T.LineBasicMaterial({color:cor,transparent:true,opacity:.36,depthWrite:false,fog:false}))
    :new T.Points(g,new T.PointsMaterial({color:cor,size:.075,transparent:true,opacity:.9,depthWrite:false,fog:false}))
  m.frustumCulled=false;m.renderOrder=20;m.name=tipo
  let t=0
  m.userData.mover=(dt,camera)=>{
    t+=dt;m.position.copy(camera.position)
    const a=g.attributes.position.array,k=chuva?6:3
    for(let i=0;i<n;i++){
      const q=v[i]*dt;let d=-q
      if(a[i*k+1]-q<-A)d+=2*A
      a[i*k+1]+=d
      if(chuva)a[i*k+4]+=d
      else a[i*k]+=Math.sin(t*1.1+i)*.0035
    }
    g.attributes.position.needsUpdate=true
  }
  return m
}
