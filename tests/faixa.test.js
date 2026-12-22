import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeTrack, presetsFor } from '../src/track.js'
import { boards } from '../src/maps.js'
import { footprint } from '../src/layout.js'
import { avaliarPosicao, candidatos } from '../src/encaixe.mjs'
import { faixa, pecasAtingidas, FAIXA } from '../src/faixa.mjs'

const track = (b, i = 1) => makeTrack(presetsFor(b)[i][1], b)
const cand = (b = boards[0], idx = 0, tick = 40, items = []) => avaliarPosicao(track(b), items, idx, tick)
const rnd = (() => { let s = 12345; return () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296) })()

test('Candidato horizontal: faixa de x −6 a 6 em toda a mesa, exata nas bordas (tangência)', () => {
  const c = cand(), f = faixa(c), x0 = c.x
  assert.equal(f.quantidadePontes, 2)
  // peça com a borda direita exatamente em x0 − 6: tangente → não sobrepõe com margem 0
  assert.equal(f.folga(x0 - 6 - 0.5, 0, 0.5, 0.5), 0)
  assert.equal(f.sobrepoe(x0 - 6 - 0.5, 0, 0.5, 0.5), false)
  assert.equal(f.sobrepoe(x0 - 6 - 0.5 + 1e-6, 0, 0.5, 0.5), true)
  assert.ok(f.folga(x0 - 6 - 0.5 + 0.01, 0, 0.5, 0.5) < 0)
  assert.equal(f.sobrepoe(x0 - 6 - 0.5, 0, 0.5, 0.5, 0.25), true) // com margem de 0,25 passa a conflitar
  assert.equal(f.sobrepoe(x0 - 6 - 0.5 - 0.3, 0, 0.5, 0.5, 0.25), false)
  assert.ok(Math.abs(f.folga(x0 + 10, 3, 1, 1) - 3) < 1e-9) // distância até x0 + 6 = 10 − 1 − 6
  // dentro da faixa: folga negativa (penetração)
  assert.ok(f.folga(x0, 5, 0.4, 0.4) < 0 && f.folga(x0, 5, 0.4, 0.4) >= -6.4 - 1e-9)
  // toda a extensão da mesa em z
  for (const z of [-15, -1, 0, 14]) assert.equal(f.sobrepoe(x0, z, 0.1, 0.1), true)
})

test('Rotação e diagonais: coincide com amostragem por força bruta', () => {
  // circuito inclinado que dá faixa diagonal: o candidato vem de encaixe.mjs, não é inventado aqui
  const t = makeTrack([[-20, 10], [20, 10], [22, -8], [-22, -12]], boards[1])
  const comRumo = (yaw, x = 3, z = -2) => {
    const base = cand(boards[1], 0, 80)
    const c = structuredClone(base); c.x = x; c.z = z; c.yaw = yaw; c.rumo = [-Math.cos(yaw), Math.sin(yaw)]
    const n = [-c.rumo[1], c.rumo[0]]; c.rio = { de: [x - n[0] * 40, z - n[1] * 40], ate: [x + n[0] * 40, z + n[1] * 40] }
    c.pontes = [{ x, z, yaw }, { x: x + n[0] * 12, z: z + n[1] * 12, yaw }]
    return c
  }
  void t
  let comparados = 0
  for (const yaw of [0, 0.3, Math.PI / 4, Math.PI / 2 - 0.1, 2.2, -1.1]) {
    const c = comRumo(yaw), f = faixa(c), [ux, uz] = c.rumo
    for (let k = 0; k < 400; k++) {
      const x = rnd() * 50 - 25, z = rnd() * 30 - 15, w = rnd() * 3, h = rnd() * 3
      const u = (px, pz) => (px - c.x) * ux + (pz - c.z) * uz
      // verdade por amostragem fina do retângulo: algum ponto com |u| < 6 ?
      let minAbs = Infinity
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) minAbs = Math.min(minAbs, Math.abs(u(x - w + 2 * w * i / 12, z - h + 2 * h * j / 12)))
      const cruza = (() => { let lo = Infinity, hi = -Infinity; for (const [px, pz] of [[x - w, z - h], [x + w, z - h], [x + w, z + h], [x - w, z + h]]) { const v = u(px, pz); lo = Math.min(lo, v); hi = Math.max(hi, v) } return lo < 6 && hi > -6 })()
      if (cruza && minAbs > 0.05 && minAbs < 5.95 || !cruza && Math.max(...[[x - w, z - h], [x + w, z + h]].map(p => Math.abs(u(...p)))) > 0) {
        // a faixa é uma faixa infinita dentro da mesa: a decisão só depende de u
        assert.equal(f.sobrepoe(x, z, w, h), cruza, `yaw=${yaw} (${x.toFixed(2)}, ${z.toFixed(2)}) ${w.toFixed(2)}×${h.toFixed(2)}`)
        comparados++
      }
    }
  }
  assert.ok(comparados > 800)
})

test('Compatível com encaixe.mjs: as peças afetadas coincidem com `pecasAfetadas` dos candidatos reais (três mapas)', () => {
  let total = 0
  for (const b of boards) for (const i of [0, 1]) {
    const t = track(b, i), todos = candidatos(t, [])
    for (const base of todos.slice(0, 6)) {
      const items = Array.from({ length: 60 }, () => [Math.floor(rnd() * 7), +(rnd() * 2 * b.x - b.x).toFixed(1), +(rnd() * 2 * b.z - b.z).toFixed(1), Math.floor(rnd() * 4)])
      const r = avaliarPosicao(t, items, base.index, base.tick), f = faixa(r)
      const meus = pecasAtingidas(f, items, footprint)
      const dele = r.pecasAfetadas
      // diferença só em tangência exata (≤ 1e-9); com coordenadas aleatórias deve ser idêntico
      assert.deepEqual(meus, dele, `${b.name} reta ${base.index} tick ${base.tick}`)
      total += items.length
    }
  }
  assert.ok(total > 1000)
})

test('Par de pontes: a segunda ponte também é reportada, e o detalhe separa água de ponte', () => {
  const c = cand(boards[0], 0, 40), f = faixa(c)
  assert.equal(c.tipo, 'par'); assert.equal(f.quantidadePontes, 2); assert.equal(f.poligonosPontes.length, 2)
  const [p1, p2] = c.pontes
  // peça sobre a 1ª ponte
  const a = f.detalhe(p1.x + 1, p1.z, 0.3, 0.3)
  assert.deepEqual(a.pontes, [0]); assert.equal(a.sobrepoe, true)
  // peça sobre a 2ª ponte
  assert.deepEqual(f.detalhe(p2.x - 2, p2.z + 1, 0.3, 0.3).pontes, [1])
  // peça na água, longe das duas pontes (entre elas na faixa): nenhuma ponte
  const meioZ = (p1.z + p2.z) / 2, d = f.detalhe(p1.x, meioZ, 0.5, 0.5)
  assert.ok(d.sobrepoe && d.pontes.length === 0 && d.noRio)
  // peça fora da faixa
  assert.deepEqual(f.detalhe(p1.x + 12, p1.z, 0.5, 0.5), { sobrepoe: false, folga: 12 - 6 - 0.5, noRio: false, pontes: [] })
  // ponte a 3 de distância do eixo (|w| ≤ 1,96): a peça a 2,5 não toca a ponte, mas toca a água
  const e = f.detalhe(p1.x, p1.z + 2.5, 0.2, 0.2)
  assert.deepEqual(e.pontes, []); assert.equal(e.sobrepoe, true)
  assert.ok(f.detalhe(p1.x, p1.z + 2.5, 0.2, 0.2, 0.4).pontes.includes(0)) // margem grande alcança a ponte
})

test('Cantos: peça diagonalmente próxima usa distância euclidiana, não um quadrado', () => {
  // candidato com rumo 45° e sem ponte relevante: a distância de um canto até a borda inclinada
  const c = cand(); c.yaw = Math.PI / 4 + Math.PI; c.rumo = [-Math.cos(c.yaw), Math.sin(c.yaw)]
  const n = [-c.rumo[1], c.rumo[0]]; c.x = 0; c.z = 0; c.rio = { de: [-60 * n[0], -60 * n[1]], ate: [60 * n[0], 60 * n[1]] }; c.pontes = [{ x: 0, z: 0, yaw: c.yaw }]
  const f = faixa(c), ux = c.rumo[0], uz = c.rumo[1]
  const px = 10, pz = 3, w = 0.5, h = 0.5
  const uc = Math.min(...[[px - w, pz - h], [px + w, pz - h], [px + w, pz + h], [px - w, pz + h]].map(p => p[0] * ux + p[1] * uz))
  const esperado = uc > 6 ? uc - 6 : null
  if (esperado !== null) assert.ok(Math.abs(f.folga(px, pz, w, h) - esperado) < 1e-9)
  // canto fora da faixa (|w| além do fim): faixa limitada nas pontas, distância ao canto da faixa
  const curta = structuredClone(c); curta.rio = { de: [-5 * n[0], -5 * n[1]], ate: [5 * n[0], 5 * n[1]] }
  const g = faixa(curta), longe = [n[0] * 15 + ux * 0, n[1] * 15 + uz * 0]
  assert.ok(Math.abs(g.folga(longe[0], longe[1], 0, 0) - 10) < 1e-9) // 15 − 5, ponto na linha do eixo
  const diag = [n[0] * 15 + ux * 9, n[1] * 15 + uz * 9] // fora também em u: distância ao canto (6, 5)
  assert.ok(Math.abs(g.folga(diag[0], diag[1], 0, 0) - Math.hypot(9 - 6, 15 - 5)) < 1e-9)
})

test('Entradas inválidas', () => {
  for (const c of [null, undefined, 1, {}, { ok: false }, { x: 1, z: 1 }, { x: NaN, z: 0, rio: { de: [0, 0], ate: [1, 1] } }]) assert.throws(() => faixa(c), TypeError)
  const f = faixa(cand())
  for (const a of [[NaN, 0, 1, 1], [0, 0, -1, 1], [0, 0, 1, Infinity], ['0', 0, 1, 1]]) assert.throws(() => f.sobrepoe(...a), RangeError)
  for (const m of [-0.1, NaN, '1']) assert.throws(() => f.sobrepoe(0, 0, 1, 1, m), RangeError)
  assert.throws(() => faixa({ ...cand(), rumo: undefined, yaw: undefined }), TypeError)
  assert.equal(FAIXA.meiaLargura, 6)
})

test('Sem alterar o candidato, determinístico e sem DOM', () => {
  const c = cand(), antes = JSON.stringify(c), f = faixa(c)
  f.sobrepoe(1, 1, 1, 1); f.detalhe(2, 2, 1, 1); pecasAtingidas(f, [[0, 1, 1, 0]], footprint)
  assert.equal(JSON.stringify(c), antes)
  assert.deepEqual(faixa(c).poligono, f.poligono)
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(readFileSync(new URL('../src/faixa.mjs', import.meta.url), 'utf8')))
  f.poligono[0][0] = 999; assert.notEqual(faixa(c).poligono[0][0], 999) // cópias
})
