// Cenário “Expresso e cargueiro” (mapa 'blocos'): dois trens no MESMO sentido, velocidades diferentes, volta dividida em blocos.
//   criarSimulacao(mapa = criarMapa('blocos'), { ultrapassagem = true, fisica }) → { atualizar(dt), obterEstado(), definirVelocidade(id, kmh), pausar(v), reiniciar(), … }
// Regras (todas no núcleo, mapas/nucleo.mjs):
//   • Todos os blocos de uma volta são compartilhados; um bloco só é liberado quando a ÚLTIMA unidade saiu dele. Quem vem atrás freia de forma progressiva
//     (75 % do freio máximo) para parar `margemParadaM` antes do primeiro bloco ocupado. Isso vale também ao passar pela origem da volta (a agulha de saída).
//   • As agulhas só reservam o necessário para atravessá-las (J1 e J2, ~30 m cada). O cargueiro usa o desvio de verdade em TODA volta; o expresso, a principal.
//   • Ultrapassagem: se o expresso chega à agulha de volta até 10 s depois do cargueiro, ele ganha a preferência e o cargueiro espera no desvio. É a única
//     espera longa do cenário (~20 s por ultrapassagem); com { ultrapassagem:false } o expresso segue o cargueiro sem nunca esperar muito.
//   • Nunca há reserva da volta inteira: a espera máxima de um trem é a do bloco que ele de fato precisa.
// Recusa (RangeError em português) se o mapa não for o 'blocos' ou se algum trem não couber esperando na sua linha (isso geraria bloqueio mútuo).
import { criarMapa } from './mapas.mjs'
import { criarNucleo } from './nucleo.mjs'

export const CENARIO = Object.freeze({ id: 'blocos', nome: 'Expresso e cargueiro' })

export function validarBlocos(mapa) {
  const erros = [], { margemParadaM: m, folgaCaudaM: fc } = mapa.limites
  if (mapa?.id !== 'blocos') return ['Este cenário só funciona no mapa “blocos”.']
  const B = mapa.trens.find(t => t.id === 'B'), A = mapa.trens.find(t => t.id === 'A')
  const D = mapa.blocos.find(b => b.id === 'D').uso.B[0].comp, P = mapa.blocos.find(b => b.id === 'P').uso.A[0].comp
  if (B.comprimentoM + fc + m > D) erros.push(`O cargueiro (${B.comprimentoM.toFixed(1)} m) não cabe esperando no desvio (${D.toFixed(1)} m úteis): a cauda travaria a agulha de saída.`)
  if (A.comprimentoM + fc + m > P) erros.push(`O expresso (${A.comprimentoM.toFixed(1)} m) não cabe esperando na principal (${P.toFixed(1)} m úteis).`)
  const comum = mapa.blocos.filter(b => b.tipo === 'comum').length
  if (comum < 2) erros.push('É preciso ao menos dois blocos comuns para os trens se seguirem.')
  const total = A.comprimentoM + B.comprimentoM + 2 * (m + fc) + 4 * 36
  if (total > Math.min(mapa.rotas.A.voltaM, mapa.rotas.B.voltaM)) erros.push('A volta é curta demais para os dois trens e as folgas.')
  return erros
}

export function criarSimulacao(mapa = criarMapa('blocos'), opcoes = {}) {
  const erros = validarBlocos(mapa)
  if (erros.length) throw new RangeError(erros.join(' '))
  const m = opcoes.ultrapassagem === false ? { ...mapa, preferencias: [] } : mapa
  const nucleo = criarNucleo(m, opcoes)
  let ultrapassagens = 0, emParalelo = false, passou = false
  const marcar = () => {
    const e = nucleo.obterEstado(), agora = e.emParaleloS > 0 && e.trens.some(t => t.id === 'A' && t.ocupa.includes('P')) && e.trens.some(t => t.id === 'B' && t.ocupa.includes('D'))
    if (agora && !emParalelo) ultrapassagens++
    emParalelo = agora; void passou
  }
  return {
    ...nucleo, cenario: CENARIO,
    atualizar(dt) { nucleo.atualizar(dt, (_h, l) => { const A = l.trens.A.ocupa, B = l.trens.B.ocupa, agora = A.has('P') && B.has('D'); if (agora && !emParalelo) ultrapassagens++; emParalelo = agora }) },
    reiniciar() { ultrapassagens = 0; emParalelo = false; return nucleo.reiniciar() },
    obterEstado() { return { ...nucleo.obterEstado(), cenario: CENARIO, ultrapassagens, emParalelo } },
    _marcar: marcar
  }
}
