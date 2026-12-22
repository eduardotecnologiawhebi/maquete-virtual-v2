import {icon} from './icons.js'
import {cameras} from './camera-mode.js'
import {CLIMAS} from './horario.mjs'
const SIMBOLO_CLIMA={limpo:'daylight',nublado:'cloud',chuva:'rain',neblina:'mist',neve:'snow'}

export const modos=['externa','lateral','mapa','cabine','cauda']
const simbolos=['followView','sideView','map','cabView','tailView']

export function cameraBar(selecionar){
  const bar=document.createElement('div')
  bar.className='cameraBar panel'
  bar.setAttribute('role','group')
  bar.setAttribute('aria-label','Câmeras')
  const botoes=cameras.map((nome,i)=>{
    const btn=document.createElement('button')
    btn.type='button'
    btn.setAttribute('aria-label',nome)
    btn.innerHTML=icon(simbolos[i])
    btn.onclick=()=>selecionar(i)
    return btn
  })
  for(const i of [0,1,4,3,2])bar.append(botoes[i])
  document.body.append(bar)
  return i=>botoes.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)))
}

export const horarios=[
  ['dia','Dia','daylight'],
  ['tarde','Fim de tarde','sunsetLight'],
  ['noite','Noite','moonlight']
]

export function barraLuz(hora,selecionar,barra=document.querySelector('.cameraBar')){
  const grupo=document.createElement('div')
  grupo.className='lightTools'
  grupo.setAttribute('role','group')
  grupo.setAttribute('aria-label','Iluminação')
  const botoes=horarios.map(([valor,nome,simbolo])=>{
    const btn=document.createElement('button')
    btn.type='button'
    btn.setAttribute('aria-label',nome)
    btn.innerHTML=icon(simbolo)
    btn.onclick=()=>{selecionar(valor);atualizar()}
    grupo.append(btn)
    return btn
  })
  let clima
  if(hora.selecionarClima){
    clima=document.createElement('button');clima.type='button';clima.id='clima'
    clima.onclick=()=>{
      const l=Object.keys(CLIMAS);hora.selecionarClima(l[(l.indexOf(hora.clima)+1)%l.length]);atualizar()
      grupo.dispatchEvent(new CustomEvent('clima',{detail:hora.clima,bubbles:true}))
    }
    grupo.append(clima)
  }
  let anterior=hora.atual,climaAntes=hora.clima
  function atualizar(){
    if(anterior!==hora.atual||climaAntes!==hora.clima){
      anterior=hora.atual;climaAntes=hora.clima
      const url=new URL(location.href)
      url.searchParams.set('hora',anterior)
      if(climaAntes&&climaAntes!=='limpo')url.searchParams.set('clima',climaAntes);else url.searchParams.delete('clima')
      try{history.replaceState(history.state,'',url)}catch{}
    }
    if(clima){clima.innerHTML=icon(SIMBOLO_CLIMA[hora.clima]==='daylight'?'cloud':SIMBOLO_CLIMA[hora.clima]);clima.setAttribute('aria-label','Clima: '+CLIMAS[hora.clima].nome);clima.setAttribute('aria-pressed',String(hora.clima!=='limpo'))}
    botoes.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(hora.atual===horarios[i][0])))
  }
  if(barra){
    barra.setAttribute('aria-label','Câmeras e iluminação')
    barra.append(grupo)
  }else{
    grupo.classList.add('panel','bridgeLights')
    document.body.append(grupo)
  }
  atualizar()
  return atualizar
}

// O menu compacto espelha os mesmos botões e ações da barra de desktop.
export function menuVista(abrir,extras=''){
  const barra=document.querySelector('.cameraBar')
  abrir('Câmeras e iluminação','<div class="vistaMenu"><div role="group" aria-label="Câmeras"></div><div role="group" aria-label="Iluminação"></div></div>'+extras)
  const [vistas,luzes]=document.querySelectorAll('.vistaMenu > div')
  for(const original of barra.querySelectorAll('button')){
    const btn=original.cloneNode(true)
    const nome=document.createElement('span')
    nome.textContent=btn.getAttribute('aria-label')
    btn.append(nome)
    btn.onclick=()=>{
      btn.closest('dialog').close()
      original.click()
    }
    const grupo=original.closest('.lightTools')?luzes:vistas
    grupo.append(btn)
  }
}
