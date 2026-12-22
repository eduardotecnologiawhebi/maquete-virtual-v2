// Trens da Serra das Pontes: o visitante escolhe locomotiva e três vagões para cada composição.
import {engines} from './models.js'
import {VAGOES_V2} from './composicao.mjs'
import {foto} from './cartao.js'
const chave='maquete-v2:frota:v1'
export const VAGOES={passageiros:'Passageiros',tanque:'Tanque',...VAGOES_V2}
const PADRAO={A:{motor:1,vagoes:['passageiros','passageiros','passageiros']},B:{motor:2,vagoes:['conteiner','tanque','cegonha']}}
const ok=t=>Number.isInteger(t?.motor)&&engines[t.motor]&&Array.isArray(t.vagoes)&&t.vagoes.length===3&&t.vagoes.every(v=>Object.hasOwn(VAGOES,v))
export function lerFrota(){
  try{const f=JSON.parse(localStorage.getItem(chave));if(ok(f?.A)&&ok(f?.B))return f}catch{}
  return structuredClone(PADRAO)
}
export const salvarFrota=f=>{try{localStorage.setItem(chave,JSON.stringify(f))}catch{}}
export const modelosDaFrota=f=>[f.A,f.B].flatMap(t=>[engines[t.motor][6],...t.vagoes])
export function menuFrota(abrir,atual,aplicar,fechar){
  const f=structuredClone(atual)
  const desenhar=()=>{
    abrir('Trocar os trens',['A','B'].map(id=>`<h3 class="frotaT">Trem ${id} · ${id==='A'?'Expresso':'Cargueiro'}</h3>
      <div class="frotaL">${engines.map((e,i)=>`<button data-t="${id}" data-m="${i}" aria-pressed="${f[id].motor===i}">${foto(e[6])}<span>${e[0]}</span></button>`).join('')}</div>
      <div class="frotaV">${f[id].vagoes.map((v,j)=>`<label>Vagão ${j+1}<select data-t="${id}" data-v="${j}">${Object.entries(VAGOES).map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div>`).join('')+
      '<button id="frotaOk" class="yellow">Aplicar</button><button id="frotaPadrao" class="choice">Voltar aos trens originais</button>')
    const c=document.getElementById('content')
    for(const b of c.querySelectorAll('[data-m]'))b.onclick=()=>{f[b.dataset.t].motor=+b.dataset.m;for(const x of c.querySelectorAll(`[data-m][data-t="${b.dataset.t}"]`))x.setAttribute('aria-pressed',String(x===b))}
    for(const s of c.querySelectorAll('[data-v]'))s.onchange=()=>{f[s.dataset.t].vagoes[+s.dataset.v]=s.value}
    document.getElementById('frotaPadrao').onclick=()=>{Object.assign(f,structuredClone(PADRAO));desenhar()}
    document.getElementById('frotaOk').onclick=async e=>{
      e.target.disabled=true;e.target.textContent='Carregando…'
      try{await aplicar(f);fechar()}catch{e.target.disabled=false;e.target.textContent='Sem conexão. Tentar de novo'}
    }
  }
  desenhar()
}
