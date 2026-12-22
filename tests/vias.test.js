import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../src/storage.js'
import { exemplos } from '../src/exemplos.mjs'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { addSiding } from '../src/siding.js'
import { passo } from '../src/despacho.mjs'
import { criarVias, medir, margemMinimaM, LARGURA_CORPO } from '../src/vias.mjs'

const patio = decode(exemplos[1].codigo).track
const oval = b => makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b)

function rodar(vias, segundos, dt = 0.2) {
  let e = vias.estado, folga = Infinity, dois = 0, onde = null
  for (let i = 0; i < segundos / dt; i++) {
    e = passo(e, dt)
    const m = medir(vias, e)
    if (m.folga < folga) { folga = m.folga; onde = m.onde }
    if (m.dois) dois++
  }
  return { e, folga, dois, onde }
}

test('Circuito do pátio: duas composições no mesmo sentido, uma por via, dão voltas sem os corpos se aproximarem', () => {
  for (const [a, b] of [[1, 1], [2, 3], [3, 3]]) {
    const v = criarVias(patio, a, b)
    assert.ok(v.ok, v.mensagens?.join(' '))
    const r = rodar(v, 1500)
    assert.ok(r.e.trens.every(t => t.voltas >= 8), `voltas ${r.e.trens.map(t => t.voltas)}`)
    assert.ok(r.folga > LARGURA_CORPO * 2, `folga física ${r.folga.toFixed(2)} unidades`)
    assert.equal(r.dois, 0, 'os dois nunca ocupam o trecho comum juntos')
  }
})

test('Margem de parada: o mínimo vem da transição das curvas e valores menores são recusados com explicação', () => {
  const min = margemMinimaM(patio)
  assert.ok(min > 15 && min < 25, `mínimo ${min}`)
  const v = criarVias(patio, 2, 2, { margemParadaM: 6 })
  assert.equal(v.ok, false); assert.deepEqual(v.motivos, ['margem']); assert.match(v.resumo, /6 m é menor que o mínimo de/)
  assert.ok(criarVias(patio, 2, 2, { margemParadaM: min }).ok)
  assert.ok(criarVias(patio, 1, 1, { margemParadaM: min + 5 }).ok)
  assert.equal(criarVias(patio, 1, 1, { margemParadaM: NaN }).ok, false)
})

test('As duas voltas e os trechos: principal L, desvio L + extra, comum = L − vão, mesmas metragens do despacho', () => {
  const v = criarVias(patio, 2, 2), s = patio.siding
  const [A, B] = v.trens
  assert.ok(Math.abs(A.voltaM - patio.base.length * 3) < 1e-9); assert.ok(Math.abs(B.voltaM - s.lap * 3) < 1e-9)
  assert.ok(Math.abs(B.voltaM - A.voltaM - s.extra * 3) < 1e-6)
  assert.ok(Math.abs(v.trecho - (patio.base.length - (s.end - s.start)) * 3) < 1e-9)
  assert.ok(Math.abs(A.proprioM - (s.end - s.start) * 3) < 1e-9 && Math.abs(B.proprioM - (s.end - s.start + s.extra) * 3) < 1e-9)
  assert.ok(Math.abs(A.voltaM - A.proprioM - v.trecho) < 1e-6 && Math.abs(B.voltaM - B.proprioM - v.trecho) < 1e-6)
  assert.equal(v.estado.trens.length, 2)
  // cada trem sai parado atrás da junção, com a cauda a `margem` dela
  for (const t of v.estado.trens) assert.ok(t.s >= t.comprimento + v.margemParadaM - 1e-9)
})

test('Em cada junção, frente e cauda: ao longo de 20 voltas o trem que espera para a margem antes da boca e a cauda sai antes de liberar', () => {
  const v = criarVias(patio, 3, 3), margem = v.margemParadaM
  let e = v.estado, pico = 0
  for (let i = 0; i < 6000 / 0.2 && e.trens.some(t => t.voltas < 20); i++) {
    e = passo(e, 0.2)
    const m = medir(v, e)
    pico = Math.max(pico, m.dois ? 1 : 0)
    assert.ok(m.folga > LARGURA_CORPO, `folga ${m.folga.toFixed(2)} no passo ${i}`)
  }
  assert.ok(e.trens.every(t => t.voltas >= 20), `voltas ${e.trens.map(t => t.voltas)}`)
  assert.equal(pico, 0)
  assert.ok(margem >= margemMinimaM(patio))
})

test('Configurações inviáveis são recusadas com motivo claro, sem lançar', () => {
  const casos = [
    [() => criarVias(oval(boards[0]), 1, 1), 'sem-desvio', /não tem desvio/],
    [() => criarVias(null, 1, 1), 'sem-desvio', /não tem desvio/],
    [() => criarVias(patio, 1, 1, { sentido: -1 }), 'sentido', /sentido/],
    [() => criarVias(patio, 4, 4), 'desvio-curto', /trecho próprio mede [\d,]+ m, mas o trem pede/],
    [() => criarVias(patio, 5, 5), 'desvio-curto', /Trem A.*Trem B|Trem B/s],
    [() => criarVias(patio, 9, 1), 'composicao', /./],
    [() => criarVias(patio, 1, ['xyz']), 'composicao', /./],
    [() => criarVias(patio, 1, -1), 'composicao', /./]
  ]
  for (const [fn, motivo, re] of casos) {
    const v = fn()
    assert.equal(v.ok, false, motivo); assert.ok(v.motivos.includes(motivo), `${motivo} ≠ ${v.motivos}`); assert.match(v.mensagens.join(' | '), re)
    assert.equal(v.estado, null); assert.ok(v.resumo.length > 10)
  }
})

test('Desvio curto numa mesa menor: o vão mínimo de 72 ticks só comporta trens pequenos', () => {
  const t = addSiding(oval(boards[1]), 0, 1, [20, 92]) // o vão mais curto que siding.js permite
  assert.ok(t)
  const pequeno = criarVias(t, 1, 1)
  const cheio = criarVias(t, 5, 5)
  assert.equal(cheio.ok, false); assert.ok(cheio.motivos.includes('desvio-curto'))
  if (pequeno.ok) assert.ok(pequeno.trens.every(x => x.proprioM >= x.comprimentoM + 2 * pequeno.margemParadaM))
  else assert.ok(pequeno.motivos.includes('desvio-curto'))
})

test('Circuito com desvio em outra reta e mesa Grande: aceitos rodam sem sobreposição', () => {
  const grande = boards[2], base = makeTrack([[-44, 24], [44, 24], [44, -24], [-44, -24]], grande)
  let aceitos = 0
  for (let i = 0; i < base.straights.length; i++) for (const lado of [1, -1]) {
    const t = addSiding(base, i, lado); if (!t) continue
    for (const comp of [1, 3]) {
      const v = criarVias(t, comp, comp)
      if (!v.ok) { assert.ok(v.motivos.length && v.mensagens.length); continue }
      aceitos++
      const r = rodar(v, 600, 0.25)
      assert.ok(r.folga > LARGURA_CORPO, `reta ${i} lado ${lado}: folga ${r.folga.toFixed(2)}`)
    }
  }
  assert.ok(aceitos >= 2)
})

test('Sem efeito colateral e sem DOM', () => {
  const antes = JSON.stringify([patio.base.length, patio.siding.start, patio.siding.end])
  const v = criarVias(patio, 2, 3); rodar(v, 20)
  assert.equal(JSON.stringify([patio.base.length, patio.siding.start, patio.siding.end]), antes)
  const w = criarVias(patio, 2, 3); assert.deepEqual(w.estado, v.estado === w.estado ? {} : criarVias(patio, 2, 3).estado)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/vias.mjs', import.meta.url), 'utf8')))
})
