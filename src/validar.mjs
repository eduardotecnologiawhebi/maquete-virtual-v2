// Confere se um rio já instalado continua valendo depois de o cliente editar pontos do circuito, desvio, túnel ou o tamanho do terreno,
// e o que fazer com ele. Funções puras, sem DOM. Usa avaliarPosicao de encaixe.mjs (regras de encaixe) e NÃO as repete.
// PRINCÍPIO: a posição FÍSICA do rio (centro e rumo da faixa) é o que se preserva. A numeração das retas muda quando se edita o
// circuito (pontos inseridos/removidos, lista girada), por isso o par (index, tick) é recalculado a partir do ponto físico.
// Nunca há deslocamento silencioso: se a faixa original não puder ser mantida exatamente (tolerância 1e-4 unidade), o resultado é
// `remover` com o motivo; a melhor alternativa vem em `proposta` (já avaliada) mas NÃO é aplicada, só a mostra para confirmação.
//
// RESULTADO  { acao, status, ok, rio, candidato, motivo, mensagem, mudancas[], pecasNaAgua[], proposta }
//   acao 'manter'     → mesmo index e tick, mesma faixa e mesmas pontes. Nada a regravar.
//   acao 'atualizar'  → mesma faixa física; só a numeração mudou (index/tick novos em `rio`): regrave o código (memoria/rio.mjs).
//   acao 'confirmar'  → a faixa é a mesma, mas as pontes mudaram (segunda travessia apareceu, sumiu ou mudou de lugar). O cliente decide.
//   acao 'remover'    → a faixa original não cabe mais; `motivo` ('reta', 'curva', 'diagonal', 'desvio', 'tunel', 'travessias', 'reta-curta',
//                       'fora-da-grade', 'sem-reta', 'ja-invalido') e `mensagem` em português dizem por quê.
//   pecasNaAgua: índices das peças do cenário novo sobre a água (entrada para conflitos/mover.mjs).
import { avaliarPosicao, avaliarTodas, ENCAIXE } from './encaixe.mjs'

export const TOLERANCIA = 1e-4 // unidades de cena (0,3 mm)
const dentro = (v, a, b) => v >= a - 1e-9 && v <= b + 1e-9
const fm = n => (Math.round(n * 100) / 100).toString().replace('.', ',')
const baseDe = t => t.base || t
const dir = yaw => [-Math.cos(yaw), Math.sin(yaw)]

const MENSAGENS = {
  reta: 'A reta onde o rio passava não existe mais neste circuito.',
  curva: 'A faixa do rio agora tocaria uma curva.',
  diagonal: 'A outra travessia do rio ficou diagonal.',
  desvio: 'A faixa do rio agora cruza o desvio (seriam mais de duas vias).',
  tunel: 'A faixa do rio agora cruza o túnel.',
  travessias: 'O rio agora cruzaria o circuito em mais de duas pontes.',
  'reta-curta': 'A ponte de 12 unidades não cabe mais na reta.',
  tick: 'Posição da ponte inválida.'
}
const falha = (motivo, detalhe, extra = {}) => ({
  acao: 'remover', status: 'remover', ok: false, rio: null, candidato: null, motivo,
  mensagem: `Remover o rio: ${MENSAGENS[motivo] || detalhe}${detalhe && MENSAGENS[motivo] ? ' (' + detalhe + ')' : ''}`,
  mudancas: [], pecasNaAgua: [], proposta: null, ...extra
})

// Alternativa: o candidato aceito mais próximo do centro antigo (só informativa).
function proporAlternativa(depois, itens, centro) {
  let r
  try { r = avaliarTodas(depois.track, itens, { passo: 1 }) } catch { return null }
  let melhor = null
  for (const c of r.aceitos) { const d = Math.hypot(c.x - centro[0], c.z - centro[1]); if (!melhor || d < melhor.deslocamento) melhor = { index: c.index, tick: c.tick, deslocamento: d, candidato: c } }
  return melhor && { ...melhor, aplicada: false }
}

// rio = {index, tick} gravado no cenário `antes` ({track, items}); `depois` = {track, items} editado.
export function validarRio(rio, antes, depois, opcoes = {}) {
  const avaliar = opcoes.avaliarPosicao || avaliarPosicao
  if (!rio || !Number.isInteger(rio.index) || !Number.isInteger(rio.tick)) throw new TypeError('rio deve ter index e tick inteiros')
  for (const [nome, e] of [['antes', antes], ['depois', depois]]) if (!e || !e.track || !Array.isArray(e.track.straights)) throw new TypeError(`${nome}.track inválido`)
  const itemsAntes = antes.items || [], itemsDepois = depois.items || []
  const orig = avaliar(antes.track, itemsAntes, rio.index, rio.tick)
  if (!orig.ok) return falha('ja-invalido', `o rio gravado já não valia antes da edição: ${orig.detalhe}`)
  const centro = [orig.x, orig.z], rumoAntigo = orig.rumo, b = baseDe(depois.track)

  // 1. onde o ponto físico está agora (uma reta paralela que passe pelo centro)
  let achada = null
  for (const l of b.straights) {
    const [ax, az] = b.route(l.start), [bx, bz] = b.route(l.start + l.length)
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
    if (len < 1e-9) continue
    const ux = dx / len, uz = dz / len
    if (Math.abs(ux * rumoAntigo[1] - uz * rumoAntigo[0]) > TOLERANCIA) continue // não paralela
    const px = centro[0] - ax, pz = centro[1] - az
    if (Math.abs(px * uz - pz * ux) > TOLERANCIA) continue // não está na linha
    const s = px * ux + pz * uz
    if (!dentro(s, 0, len)) continue
    achada = { reta: l, s, invertido: ux * rumoAntigo[0] + uz * rumoAntigo[1] < 0 }
    break
  }
  if (!achada) return falha('sem-reta', 'o ponto onde a ponte estava já não está sobre uma reta do circuito', { proposta: proporAlternativa(depois, itemsDepois, centro) })

  // 2. tick exato (sem arredondar em silêncio)
  const tickReal = achada.s * ENCAIXE.ticks, tick = Math.round(tickReal), desvio = Math.abs(tickReal - tick) / ENCAIXE.ticks
  if (desvio > TOLERANCIA) {
    const alt = avaliar(depois.track, itemsDepois, achada.reta.index, tick)
    return falha('fora-da-grade', `o ponto da ponte caiu a ${fm(desvio)} unidade da grade de 0,25; mantê-la exigiria deslocá-la`, {
      proposta: alt.ok ? { index: achada.reta.index, tick, deslocamento: desvio, candidato: alt, aplicada: false } : proporAlternativa(depois, itemsDepois, centro)
    })
  }

  // 3. as regras de encaixe no circuito novo
  const novo = avaliar(depois.track, itemsDepois, achada.reta.index, tick)
  if (!novo.ok) return falha(novo.motivo, novo.detalhe, { proposta: proporAlternativa(depois, itemsDepois, centro) })

  // 4. mudou alguma coisa física além da numeração?
  const mudancas = []
  const mesma = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) <= 1e-3
  const faltou = orig.pontes.filter(p => !novo.pontes.some(q => mesma(p, q))), nova = novo.pontes.filter(q => !orig.pontes.some(p => mesma(p, q)))
  if (achada.invertido) mudancas.push('O sentido do circuito foi invertido; a ponte continua no mesmo lugar.')
  if (Math.abs(novo.rio.extensao - orig.rio.extensao) > 1e-6) mudancas.push(`A faixa de água agora tem ${fm(novo.rio.extensao)} de comprimento (era ${fm(orig.rio.extensao)}), de borda a borda do terreno atual.`)
  for (const p of faltou) mudancas.push(`A ponte em (${fm(p.x)}, ${fm(p.z)}) deixou de existir ou mudou de lugar.`)
  for (const q of nova) mudancas.push(`Surgiu uma ponte em (${fm(q.x)}, ${fm(q.z)}).`)
  const renumerou = achada.reta.index !== rio.index || tick !== rio.tick
  if (renumerou) mudancas.push(`Numeração atualizada: reta ${rio.index} / tick ${rio.tick} → reta ${achada.reta.index} / tick ${tick}.`)

  const base = { ok: true, candidato: novo, rio: { index: achada.reta.index, tick }, motivo: null, mudancas, pecasNaAgua: novo.pecasAfetadas.slice(), proposta: null }
  if (faltou.length || nova.length) return { ...base, acao: 'confirmar', status: 'ponte-alterada', mensagem: 'O rio continua no mesmo lugar, mas as pontes mudaram: peça a confirmação do cliente.' }
  if (renumerou) return { ...base, acao: 'atualizar', status: 'renumerado', mensagem: 'O rio continua exatamente no mesmo lugar; só a numeração da reta mudou.' }
  return { ...base, acao: 'manter', status: 'mantido', mensagem: 'O rio continua válido, sem alterações.' }
}
