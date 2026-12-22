// Desempenho: três níveis prontos e o modo Automático, que reconhece o aparelho, começa no nível certo e se ajusta rodando.
// modelos: 'leve' usa as versões simples de tudo; 'misto' deixa os trens completos; 'completo' usa tudo no máximo.
// mata: fração das árvores e do capim que aparece. ratio e pixels limitam a resolução interna do 3D.
export const profiles={
  light:{name:'Simples',pixels:640000,ratio:1,shadow:0,blur:false,grass:false,fumaca:false,simples:true,modelos:'leve',mata:.5},
  medium:{name:'Equilibrado',pixels:1250000,ratio:1.25,shadow:1024,blur:false,grass:true,fumaca:true,modelos:'misto',mata:.8},
  high:{name:'Placa potente',pixels:3400000,ratio:2,shadow:2048,blur:true,grass:true,fumaca:true,modelos:'completo',mata:1}
}
// Último recurso do nível Simples quando nem ele fica fluido.
const minimo={...profiles.light,pixels:330000,mata:.3}
const ordem=['light','medium','high']
export const qualityKey='cordeiros:graficos:v1'
const autoKey='maquete-v2:auto2'
export function resolution(profile,width,height,dpr){
  const scale=Math.min(profile.ratio,dpr,Math.sqrt(profile.pixels/Math.max(1,width*height)))
  return [width,height].map(n=>Math.max(1,Math.floor(n*scale)))
}
// Nome da placa → nível de partida. Na dúvida, começa mais baixo: subir é imperceptível, engasgar não.
export function classificar({gpu='',touch=false,memoria=4}={}){
  const g=gpu.toLowerCase()
  if(/swiftshader|llvmpipe|softpipe|software|basic render/.test(g))return 'light'
  if(/\brtx\b|gtx\s*(9[5-9]0|1[0-6]\d0)|quadro (rtx|p[2-6])|titan|radeon (tm )?(rx|pro)|radeon\(tm\) rx|arc\(?t?m?\)? ?[ab]\d{3}|apple m\d/.test(g))return 'high'
  const adreno=g.match(/adreno[^\d]*(\d{3})/),mali=g.match(/mali-g(\d+)/)
  if(adreno)return +adreno[1]>=640&&+adreno[1]!==702?'medium':'light'
  if(mali){const n=+mali[1];return n>=76&&n<100&&n!==57||n>=610?'medium':'light'}
  if(/powervr|videocore|tegra|mali-[t4]/.test(g))return 'light'
  if(/apple|xclipse|immortalis|iris|radeon|geforce|nvidia/.test(g))return 'medium'
  if(/intel|hd graphics/.test(g))return 'light'
  return touch&&memoria<6?'light':'medium'
}
let aparelho
export function lerAparelho(){
  if(aparelho)return aparelho
  let gpu=''
  try{
    const g=document.createElement('canvas').getContext('webgl2'),e=g?.getExtension('WEBGL_debug_renderer_info')
    gpu=String(g?.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)??'')
    g?.getExtension('WEBGL_lose_context')?.loseContext()
  }catch{}
  const touch=typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches
  return aparelho={gpu,touch,memoria:globalThis.navigator?.deviceMemory??4}
}
// Nome curto para mostrar no menu: "ANGLE (Intel, Mesa Intel(R) HD Graphics 5500 (BDW GT2), OpenGL 4.6)" → "Intel HD Graphics 5500"
export function nomePlaca(gpu=lerAparelho().gpu){
  const m=gpu.match(/^ANGLE \([^,]*, (.*?)(, .*)?\)$/)
  return (m?m[1]:gpu).replace(/ANGLE Metal Renderer: |Mesa |\((R|TM)\)|Direct3D.*|\(0x[^)]*\).*|\/PCIe.*|\((BDW|SKL|KBL|TGL|ADL|CFL|HSW)[^)]*\).*|, or similar/gi,'').replace(/\s+/g,' ').trim()
}
function lembrado(gpu){try{const v=JSON.parse(localStorage.getItem(autoKey)||'null');return v&&v.gpu===gpu&&Object.hasOwn(profiles,v.nivel)?v:null}catch{return null}}
function lembrar(nivel,teto){try{localStorage.setItem(autoKey,JSON.stringify({gpu:lerAparelho().gpu,nivel,teto}))}catch{}}
// Nível em que a próxima cena vai abrir, já considerando a escolha da pessoa.
export function nivelInicial(){
  let salvo=null
  try{salvo=localStorage.getItem(qualityKey)}catch{}
  if(Object.hasOwn(profiles,salvo))return salvo
  const a=lerAparelho();return lembrado(a.gpu)?.nivel??classificar(a)
}
// Mede só enquanto o trem anda. Duas janelas lentas seguidas baixam um nível; quatro janelas com folga sobem um.
// Um nível que já engasgou não volta a ser tentado sozinho.
const ESPERA=typeof document==='undefined'?0:5
export function qualityControl(saved,touch,{inicial}={}){
  let mode,level,elapsed,frames,slow,folga,apertado,teto=2,medido=0,carencia=0,aliviou=false
  const partida=()=>inicial??(typeof document==='undefined'?(touch?'medium':'high'):nivelInicial())
  function reset(){elapsed=frames=slow=folga=0}
  function select(value){
    mode=Object.hasOwn(profiles,value)?value:'auto'
    apertado=false;teto=2;aliviou=false;carencia=ESPERA
    if(mode==='auto'){
      level=partida()
      if(typeof document!=='undefined'&&!inicial){const m=lembrado(lerAparelho().gpu);if(m){teto=m.teto??2}}
    }else level=mode
    reset()
  }
  select(saved)
  return {
    get mode(){return mode},
    get fps(){return medido},
    get profile(){return apertado?minimo:profiles[level]},
    select,reset,
    sample(dt,running){
      if(!running||dt<=0){reset();return false}
      // os primeiros segundos compilam efeitos e baixam modelos: não contam
      if(carencia>0){carencia-=dt;elapsed=frames=0;return false}
      elapsed+=dt;frames++
      if(elapsed<2)return false
      const fps=medido=frames/elapsed
      if(mode==='auto'&&apertado&&!aliviou){folga=fps>=50?folga+1:0;frames=elapsed=0;if(folga<5)return false;apertado=false;aliviou=true;carencia=ESPERA;reset();return true}
      if(mode!=='auto'||apertado){frames=elapsed=0;return false}
      slow=fps<27?slow+1:0;folga=fps>=54?folga+1:0
      frames=elapsed=0
      const i=ordem.indexOf(level)
      if(slow>=2){
        if(i){teto=i-1;level=ordem[i-1];lembrar(level,teto)}else if(fps<22)apertado=true;else{slow=0;return false}
        carencia=ESPERA;reset();return true
      }
      if(folga>=4&&i<teto){level=ordem[i+1];lembrar(level,teto);carencia=ESPERA;reset();return true}
      return false
    }
  }
}
// Textos do menu, iguais em todos os mapas.
export const opcoes={
  auto:['Automático','Reconhece o aparelho e usa o máximo que ele aguenta.'],
  light:[profiles.light.name,'Celular antigo ou vídeo integrado. Modelos leves, sem sombras.'],
  medium:[profiles.medium.name,'Celular, tablet e notebook atuais. Trens completos, sombras e fumaça.'],
  high:[profiles.high.name,'Tudo ligado: modelos completos, sombras nítidas, fumaça e desfoque de câmera.']
}
export const htmlOpcoes=q=>'<p>Aparelho: '+(nomePlaca().replace(/[<>&]/g,'')||'não identificado')+(q.fps?' · '+Math.round(q.fps)+' quadros por segundo':'')+'</p>'+Object.entries(opcoes).map(([k,[n,d]])=>
  `<button class="choice graphicsChoice ${q.mode===k?'selected':''}" data-quality="${k}" aria-pressed="${q.mode===k}"><span>${n}${q.mode===k&&k==='auto'?' · '+q.profile.name:''}<small>${d}</small></span></button>`).join('')
