// Cartão "Dois trens na ponte" da galeria Maquetes prontas. Só dados e texto: sem DOM, Three.js, armazenamento nem rede.
//   cartaoPonteHTML() → HTML de UM cartão (mesma classe `example` dos demais) com a miniatura da ponte e das duas linhas.
// Integração em src/gallery.js: `cartoesHTML()+cartaoPonteHTML()` (a rodada 14 acrescenta `+cartaoSerraHTML()` logo depois).
import { routes } from './bridge-routes.js'
export const PONTE = Object.freeze({
  id: 'ponte', hash: '#ponte', titulo: 'Dois trens na ponte',
  resumo: 'Três cenários: Expresso e cargueiro, Parada na ponte e Chegada simultânea. Dois retornos, uma ponte comum com sinais e cancela, e o botão Em oito para trocar de lado durante a viagem.',
  detalhe: 'Ponte de treliças · 2 trens · 3 cenários'
})
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const f = n => (Math.round(n * 10) / 10).toString()
export function miniaturaPonteSVG() {
  const linhas = routes.map((r, i) => {
    const pts = []
    for (let d = 0; d < r.length; d += 1.2) { const [x, z] = r.route(d); pts.push(f(x) + ',' + f(z)) }
    return `<polygon points="${pts.join(' ')}" stroke="${i ? '#e9c46a' : '#f4edd9'}" stroke-width="1.1" fill="none"/>`
  }).join('')
  const ponte = (z, tracejada) => `<rect x="-6" y="${f(z - 1.9)}" width="12" height="3.8" fill="#5b7184" fill-opacity=".8" stroke="#1b2329" stroke-width=".5"${tracejada ? ' stroke-dasharray="1.2 .8"' : ''}/>`
  return `<svg aria-hidden="true" viewBox="-42 -24 84 48"><rect x="-6" y="-40" width="12" height="80" fill="#59bbda"/>${linhas}${ponte(0)}${ponte(-16, true)}${ponte(20, true)}<path d="M-25 0h50" stroke="#f4edd9" stroke-width="1.4"/></svg>`
}
export function cartaoPonteHTML() {
  return `<a class="example experiencia" href="${PONTE.hash}" data-experiencia="${PONTE.id}">${miniaturaPonteSVG()}<span>${esc(PONTE.titulo)}<small>${esc(PONTE.resumo)}</small><small>${esc(PONTE.detalhe)}</small></span></a>`
}
