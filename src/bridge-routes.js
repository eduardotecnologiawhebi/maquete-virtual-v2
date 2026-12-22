import {rotasDemo} from './rotas.mjs'
import {criarEstado,comprimentoDoTrem} from './despacho.mjs'
export const routes=rotasDemo().rotas
export function bridgeState(scenario){
  const trens=scenario.inicio.trens.map((t,i)=>{
    const {aproximacaoM:aproximacao,comprimentoM:volta}=routes[i]
    const s=(t.s-t.aproximacao+aproximacao+volta)%volta
    return {...t,s,aproximacao,volta,comprimento:Math.min(t.comprimento,comprimentoDoTrem(5))}
  })
  return criarEstado({trens,trecho:150,config:{margemParada:15}})
}
