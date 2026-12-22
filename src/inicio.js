// Página de entrada: três maquetes, vitrine de produtos e os outros percursos. Sem 3D, abre na hora.
import {url} from './acervo.js'
import {gallery} from './gallery.js'
import {foto} from './cartao.js'
import {PRODUTOS} from './produtos.mjs'
import {icon} from './icons.js'
import {htmlOpcoes,opcoes,profiles,nivelInicial,qualityKey} from './quality.js'
const cartoes=[
  ['grande-entroncamento','Grande Entroncamento','Quatro trens ao mesmo tempo, três estações, pátio, rotunda com girador e uma Central de tráfego para você comandar.'],
  ['serra-das-pontes','Serra das Pontes','Dois trens dividem uma ponte de via única entre a mata, a vila e a cidade.'],
  ['ultrapassagens','Duas Estações','Comande as ultrapassagens, o viaduto, o túnel e a doca de carga.'],
  ['montar','Monte a sua','Desenhe os trilhos, monte o trem e coloque as construções da loja onde quiser.']
]
export function inicio(){
  document.title='Maquete virtual · Cordeiro’s Hobby Shop'
  document.body.classList.add('inicio')
  document.getElementById('loading')?.remove()
  for(const s of ['#world','header','main'])document.querySelector(s)?.setAttribute('hidden','')
  const m=document.createElement('div');m.id='inicio'
  const destaques=['c39','u28','ft','conteiner','barroca','cegonha','silo','hospital']
  m.innerHTML=`<div class="capa" style="background-image:url(${url('capa/grande-entroncamento.webp')})"><div>
      <img alt="Cordeiro’s Hobby Shop" src="${document.querySelector('.brand img').src}">
      <h1>Ferreomodelismo para ver rodando</h1>
      <p>Trens e construções da loja, modelados em 3D. Toque em qualquer peça para ver o produto.</p>
      <a class="yellow" href="#grande-entroncamento">${icon('train')}Entrar na maquete</a><button id="desempenho">${icon('graphics')}<span></span></button></div></div>
    <section><h2>Escolha a maquete</h2><div class="mapas">${cartoes.map(([h,t,d])=>`<a href="#${h}"><img src="${url('capa/'+h+'.webp')}" alt="" width="800" height="500"><strong>${t}</strong><span>${d}</span></a>`).join('')}</div></section>
    <section><h2>Vitrine em 3D</h2><div class="prod">${destaques.map(id=>`<a href="#vitrine-${id}">${foto(id)}<strong></strong><b>Ver em 3D</b></a>`).join('')}</div><a class="mais" href="#vitrine">Ver os ${Object.keys(PRODUTOS).length-1} produtos em 3D</a></section>
    <section><details><summary>Outros percursos</summary><div class="outros"></div></details></section>
    <footer>Cordeiro’s Hobby Shop · Av. Higienópolis, 398, sala 12, Santo André, SP · (11) 91410-1414 <a href="https://cordeiroshobby.com.br/?utm_source=maquete-v2&utm_medium=rodape" target="_blank" rel="noopener">cordeiroshobby.com.br</a></footer>`
  document.body.append(m)
  m.querySelectorAll('.prod a strong').forEach((s,i)=>{s.textContent=PRODUTOS[destaques[i]].nome.split(' · ')[0]})
  // desempenho: vale para todas as maquetes
  const dlg=document.querySelector('dialog'),bt=m.querySelector('#desempenho')
  const modo=()=>{let k=null;try{k=localStorage.getItem(qualityKey)}catch{}return Object.hasOwn(profiles,k)?k:'auto'}
  const rotulo=()=>{bt.lastElementChild.textContent='Desempenho: '+opcoes[modo()][0].toLowerCase()}
  rotulo()
  bt.onclick=()=>{
    dlg.querySelector('h2').textContent='Desempenho'
    dlg.querySelector('#content').innerHTML=htmlOpcoes({mode:modo(),profile:profiles[nivelInicial()]})
    for(const b of dlg.querySelectorAll('[data-quality]'))b.onclick=()=>{try{localStorage.setItem(qualityKey,b.dataset.quality)}catch{}dlg.close();rotulo()}
    dlg.querySelector('#close').innerHTML=icon('close');dlg.querySelector('#close').onclick=()=>dlg.close()
    dlg.showModal()
  }
  const d=m.querySelector('details');d.ontoggle=()=>{const o=d.querySelector('.outros');if(d.open&&!o.innerHTML)o.innerHTML=gallery()}
}
