// Texturas de solo, carregadas uma vez e usadas em todos os mapas.
import {carregarTextura,url} from './acervo.js'
import {definirSolo} from './serra-textura.js'
export const solo={}
let pedido
export const carregarSolo=()=>pedido??=(async()=>{
  await Promise.all(['grama','terra','brita','rocha','asfalto'].map(async k=>{solo[k]=await carregarTextura(url('solo/'+k+'.webp'))}))
  definirSolo(solo)
})()
export function repetida(nome,x,y){
  const t=solo[nome].clone();t.repeat.set(x,y);t.needsUpdate=true
  return t
}
