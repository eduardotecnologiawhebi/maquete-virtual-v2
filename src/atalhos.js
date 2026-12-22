// Atalhos da rodada 18. Usam os mesmos pedidos do painel Desvios.
import {icon} from './icons.js'
export function atalhos(sim){
  const bar=document.querySelector('.cameraBar')
  if(!bar||!sim?.escolhas)return
  const box=document.createElement('div')
  box.className='routeTools'
  box.setAttribute('role','group')
  box.setAttribute('aria-label','Desvios rápidos')
  box.innerHTML=['A','B'].map(id=>`<button id="via${id}"><b>${id}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21V4m-6 6 6-6 6 6"/></svg></button>`).join('')+
    `<button id="viaDoca"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21V8l10-5 10 5v13H2Zm5 0V10h10v11M7 14h10M7 17h10"/></svg></button>
     <button id="viaMenu" aria-label="Estações e ultrapassagem" popovertarget="viaPatios">${icon('branch')}</button>`
  bar.append(box)
  const el=id=>document.getElementById(id)
  const painel=document.createElement('section')
  painel.id='viaPatios'
  painel.popover='auto'
  painel.setAttribute('aria-label','Estações e ultrapassagem')
  painel.innerHTML=`<div class="heading"><strong>Desvios</strong><button aria-label="Fechar" popovertarget="viaPatios" popovertargetaction="hide">×</button></div>
    <button id="viaAuto">Ultrapassagem automática</button>
    ${sim.mapa.patios.map((p,i)=>`<fieldset><legend>Estação ${p.nome}</legend>
      <label>A · Expresso<select id="viaExp${i}"><option value="principal">Principal</option><option value="desvio">Estação</option><option value="parar">Parar 8 s</option></select></label>
      <label>B · Cargueiro<select id="viaCar${i}"><option value="auto">Automático</option><option value="principal">Principal</option><option value="desvio">Estação</option></select></label>
    </fieldset>`).join('')}<small>Se a via já estiver reservada, a mudança vale na próxima passagem.</small>`
  painel.className='yards'
  document.body.append(painel)
  function atualizar(){
    const e=sim.escolhas()
    for(const id of ['A','B','Doca']){
      const doca=id==='Doca',t=doca?e.doca:e.trajeto[id]
      const btn=el('via'+id),pendente=t.pendente!=null
      const ativo=doca?t.pedido:t.pedido==='longo'
      const texto=doca?'B · Parada na doca '+(ativo?'ligada':'desligada'):id+' · '+(id==='A'?'Expresso':'Cargueiro')+' · '+(ativo?'Longo (viaduto)':'Curto (túnel)')
      btn.classList.toggle('aguarda',pendente)
      btn.setAttribute('aria-label',texto+(pendente?' · Próxima passagem':''))
      btn.setAttribute('aria-pressed',String(ativo))
      if(!doca)btn.querySelector('path').setAttribute('d',ativo?'M6 21v-5c0-7 12-3 12-10V3m-5 4 5-4 4 5':'M12 21V4m-6 6 6-6 6 6')
    }
    el('viaAuto').setAttribute('aria-pressed',String(sim.automatico))
    el('viaAuto').textContent='Ultrapassagem · '+(sim.automatico?'Ligada':'Desligada')
  }
  for(const id of ['A','B'])el('via'+id).onclick=()=>{
    sim.configurarTrajeto(id,sim.escolhas().trajeto[id].pedido==='curto'?'longo':'curto')
    atualizar()
  }
  el('viaDoca').onclick=()=>{sim.configurarDoca(!sim.escolhas().doca.pedido);atualizar()}
  el('viaAuto').onclick=()=>{sim.automatizar(!sim.automatico);atualizar()}
  painel.onbeforetoggle=e=>{
    if(e.newState!=='open')return
    sim.mapa.patios.forEach((p,i)=>{
      const a=el('viaExp'+i),b=el('viaCar'+i)
      a.value=p.pedido.parar?'parar':p.pedido.A?'desvio':'principal'
      b.value=p.modo
      a.onchange=()=>{sim.configurar(i,'A',a.value!=='principal');sim.configurar(i,'parar',a.value==='parar')}
      b.onchange=()=>sim.configurar(i,'B',b.value)
    })
    atualizar()
  }
  const desktop=matchMedia('(min-width:900px) and (min-height:550px)')
  let timer
  function ajustar(){
    clearInterval(timer)
    if(!desktop.matches){painel.hidePopover();return}
    atualizar()
    timer=setInterval(()=>{if(!document.hidden)atualizar()},500)
  }
  desktop.onchange=ajustar
  document.querySelector('dialog').addEventListener('close',atualizar)
  ajustar()
}
