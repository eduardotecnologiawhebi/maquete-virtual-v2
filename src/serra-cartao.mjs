// Cartão ilustrado da galeria "Maquetes prontas" para a Serra das Pontes. Só dados; a cena é construída ao entrar.
import {VIA, JUNCAO} from './serra-geo.mjs'
export const SERRA = Object.freeze({
  id: 'serra-das-pontes', hash: '#serra-das-pontes', titulo: 'Serra das Pontes',
  resumo: 'Duas serras, mata e riacho. Expresso e cargueiro cruzam uma ponte de via única entre as encostas, com sinais e vias paralelas.',
  detalhe: 'Mapa fixo · 2 trens · ponte de via única · laço panorâmico'
})
const f = n => (Math.round(n * 10) / 10).toString()
export function miniaturaSerra() {
  const {N, X, Z} = VIA
  const pts = []; for (let i = 0; i < N; i += 6) pts.push(f(X[i]) + ',' + f(Z[i]))
  const ponte = `<line x1="0" y1="-14" x2="0" y2="14" stroke="#e9c46a" stroke-width="2.6"/>`
  return `<svg aria-hidden="true" viewBox="-115 -70 250 140"><rect x="-115" y="-70" width="250" height="140" fill="#3e5a34" opacity=".35"/><path d="M-115 0C-60 6 -20 -6 40 2S110 -2 135 3" stroke="#59bbda" stroke-width="5" fill="none"/><polygon points="${pts.join(' ')}" stroke="#f4edd9" stroke-width="1.6" fill="none"/>${ponte}</svg>`
}
export function cartaoSerraHTML() {
  return `<a class="example experiencia" href="${SERRA.hash}" data-experiencia="${SERRA.id}">${miniaturaSerra()}<span>${SERRA.titulo}<small>${SERRA.resumo}</small><small>${SERRA.detalhe}</small></span></a>`
}
export const _juncao = JUNCAO
