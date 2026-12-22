import {url} from './acervo.js'
import {cartaoPonteHTML} from './ponte-cartao.mjs'
import {cartoesHTML} from './experiencias.mjs'
import {rivers} from './river-examples.js'
import {exemplos} from './exemplos.mjs'
import {decode} from './storage.js'
import {sidingSVG} from './siding.js'
import {cartaoSerraHTML} from './serra-cartao.mjs'

export function gallery(){
  const rows=[...rivers,...exemplos].map(({nome,descricao,codigo})=>{
    const {track,items,cars,river}=decode(codigo)
    const {x,z,name}=track.board
    const path=track.path.filter((_,i)=>i%5===0).map(([a,b])=>a.toFixed(1)+','+b.toFixed(1)).join(' ')
    const water=!river?'':river.curso
      ?`<polygon points="${river.curso.poligonos.agua.map(([a,b])=>a.toFixed(2)+','+b.toFixed(2)).join(' ')}" fill="#59bbda"/>`
      :`<polyline points="${river.rio.de.join(',')} ${river.rio.ate.join(',')}" stroke="#398da5" stroke-width="12"/>`
    const scenery=items.map(([k,a,b])=>`<circle cx="${a}" cy="${b}" r="${k<2?.65:1}" fill="${k<2?'#88b86a':'#eca67b'}"/>`).join('')
    return `<a class="example" href="#m=${codigo}">
      <svg aria-hidden="true" viewBox="${-x} ${-z} ${2*x} ${2*z}">${water}${scenery}<polygon points="${path}" stroke="#f4edd9" stroke-width="1.2" fill="none"/>${sidingSVG(track)}</svg>
      <span>${nome}<small>${descricao}</small><small>${name} · ${items.length} peças · ${cars} vagões</small></span></a>`
  })
  return '<a class="yellow" href="#montar">Montar a minha maquete</a><a class="choice" href="#vitrine">Vitrine de produtos em 3D</a><p>Quatro trens</p><a class="example destaque" href="#grande-entroncamento"><img src="'+url('capa/grande-entroncamento.webp')+'" alt="" width="1280" height="800"><span>Grande Entroncamento<small>Três estações, pátio, rotunda com girador, laço, túnel e Central de tráfego</small><small>4 trens · 3,4 km de linha em escala real</small></span></a><p>Dois trens · percursos prontos</p>'+cartaoSerraHTML()+cartoesHTML()+cartaoPonteHTML()+'<p>Os mapas abrem nesta aba. Sua maquete salva só será substituída se você confirmar em Salvar.</p>'+rows.join('')+'<a class="yellow" href="#serra">Percurso com túnel e desvio</a>'
}
