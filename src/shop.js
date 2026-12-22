import {resumirMaquete,CATEGORIAS} from './lista-loja.mjs'
import {icon} from './icons.js'

const store='https://cordeiroshobby.com.br/categoria-produto/ferreo-ho/'
const categoryURL=slug=>store+slug+'/?utm_source=maquete-v2&utm_medium=simulador'
const el=id=>document.getElementById(id)
const footnote='A lista mostra o cenário virtual. As quantidades e os modelos podem variar na montagem física.'

export function openShop(state,show){
  const options=[
    ['locomotivas-importadas','train'],['locomotivas-frateschi','train'],
    ['vagoes-e-carros-americanos','train'],['trilhos-e-acessorios','tracks'],
    ['construcoes-prontas','house'],['vegetacoes-e-britas','tree'],
    ['construcoes-em-kits','tank'],['acessorios-e-ornamentos','fence'],['sinaleiros-postes-e-outros-ho','signal']
  ]
  function categories(){
    show('Ver na Cordeiro’s', '<p>Encontre peças em escala HO para montar sua ferrovia.</p>'+
      '<button id="myList" class="yellow">'+icon('list')+'Peças da minha maquete</button>'+
      options.map(([slug,i])=>'<a target="_blank" rel="noopener" href="'+categoryURL(slug)+'">'+icon(i)+CATEGORIAS[slug]+icon('out')+'</a>').join(''))
    el('myList').onclick=inventory
    document.querySelector('dialog').scrollTop=0
  }
  function inventory(){
    const groups=resumirMaquete(state)
    const lines=['Minha maquete · Cordeiro’s Hobby Shop']
    const body=groups.map(({titulo,slug,linhas})=>{
      const name=slug?titulo:'Outras peças do cenário'
      lines.push('',name)
      const heading=slug?`<a target="_blank" rel="noopener" href="${categoryURL(slug)}">${name}${icon('out')}</a>`:`<strong>${name}</strong>`
      const list=linhas.map(({nome,quantidade})=>{
        lines.push(quantidade+' × '+nome)
        return `<li><span>${nome}</span><b>${quantidade} ×</b></li>`
      }).join('')
      if(slug)lines.push(categoryURL(slug))
      return `<section>${heading}<ul>${list}</ul></section>`
    }).join('')
    lines.push('',footnote)
    const text=lines.join('\n')
    show('Peças da minha maquete',`
      <div id="listActions"><button id="categories">${icon('back')}Categorias</button>
      <button id="copyList" class="yellow">${icon('list')}Copiar lista</button></div>
      <textarea readonly id="plainList" aria-label="Lista para copiar" hidden></textarea>
      <div id="inventory"><p>${footnote}</p>${body}</div>`)
    el('categories').onclick=categories
    const copy=el('copyList'),plain=el('plainList')
    copy.onclick=async()=>{
      try{
        await navigator.clipboard.writeText(text)
        copy.textContent='Lista copiada!'
      }catch{
        plain.hidden=false;plain.value=text;plain.focus();plain.select()
        copy.textContent='Selecione e copie'
      }
    }
    document.querySelector('dialog').scrollTop=0
    el('categories').focus({preventScroll:true})
  }
  categories()
}
