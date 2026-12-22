// Cartão do produto: aparece ao tocar em um trem ou construção e leva para a página da loja.
import {url} from './acervo.js'
import {produtoDe} from './produtos.mjs'
import {icon} from './icons.js'
export const foto=id=>`<img src="${url('mini/'+id+'.webp')}" alt="" loading="lazy" width="480" height="288">`
let caixa,tempo
export function esconderProduto(){caixa?.classList.remove('aberto');clearTimeout(tempo)}
export function mostrarProduto(id){
  const p=produtoDe(id)
  if(!p){esconderProduto();return false}
  if(!caixa){
    caixa=document.createElement('aside');caixa.id='produto';caixa.className='panel';caixa.setAttribute('aria-live','polite')
    document.body.append(caixa)
    addEventListener('keydown',e=>{if(e.key==='Escape')esconderProduto()})
  }
  caixa.innerHTML=`<button class="fechar" aria-label="Fechar">${icon('close')}</button>${foto(id)}
    <div><small></small><strong></strong><a class="yellow" target="_blank" rel="noopener">${icon('bag')}Consulte na loja</a>
    <a class="girar" href="#vitrine-${id}">${icon('rotate')}Ver em 3D</a></div>`
  caixa.querySelector('small').textContent=p.tipo;caixa.querySelector('strong').textContent=p.nome
  caixa.querySelector('.yellow').href=p.url
  caixa.querySelector('.fechar').onclick=esconderProduto
  requestAnimationFrame(()=>caixa.classList.add('aberto'))
  clearTimeout(tempo);tempo=setTimeout(esconderProduto,14000)
  return true
}
