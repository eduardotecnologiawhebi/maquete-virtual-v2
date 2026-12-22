import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rivers } from '../src/river-examples.js'
import { separar } from '../src/rio.mjs'
import { decode } from '../src/storage.js'
import { avaliarPosicao } from '../src/encaixe.mjs'
import { faixa } from '../src/faixa.mjs'
import { planejar } from '../src/mover.mjs'
import { footprint, conflict } from '../src/layout.js'
import { criarCurso, distanciaAoEixo } from '../src/curso.mjs'
import { sobrepoe, folga, detalhe, pecasAtingidas, planejarRiacho, reposicionarRiacho, conflitoComRiacho, pistaComRiacho, custoArrasto, pecaToca } from '../src/ocupacao.mjs'

const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo), c = avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick); return { d, c } }
const rnd = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
// referência independente: amostragem densa de pontos do retângulo contra a polilinha (distância ao eixo)
function referencia(k, x, z, w, h) {
  let m = Infinity
  const n = 24
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { if (i && i < n && j && j < n) continue; m = Math.min(m, distanciaAoEixo(k, x - w + 2 * w * i / n, z - h + 2 * h * j / n).d) }
  // interior atravessado pelo eixo?
  for (const a of k.amostras) if (Math.abs(a.x - x) <= w && Math.abs(a.z - z) <= h) return 0
  return m
}

test('colisão exata com o eixo curvo: bate com a referência por amostragem (reta e curvas)', () => {
  const { d, c } = exemplo(0), r = rnd(5)
  for (const curva of [0, 1, 2]) {
    const k = criarCurso(d.track, c, { curva, semente: 3 })
    let tocam = 0, livres = 0
    for (let n = 0; n < 600; n++) {
      const x = (r() * 2 - 1) * 26, z = (r() * 2 - 1) * 16, w = 0.2 + r() * 1.4, h = 0.2 + r() * 1.4
      const ref = referencia(k, x, z, w, h) - k.meia
      const f = folga(k, x, z, w, h)
      if (Math.abs(ref) > 0.15) { assert.equal(f < 0, ref < 0, `sinal da folga em ${x.toFixed(2)},${z.toFixed(2)}: ${f} vs ${ref}`); assert.equal(sobrepoe(k, x, z, w, h) || detalhe(k, x, z, w, h).pontes.length > 0, ref < 0 || detalhe(k, x, z, w, h).pontes.length > 0) }
      if (ref >= 0.15) assert.ok(Math.abs(f - ref) < 0.1, `folga ${f} vs ${ref}`)
      f < 0 ? tocam++ : livres++
    }
    assert.ok(tocam > 20 && livres > 100)
  }
})

test('margem: tangente não sobrepõe, margem 0,25 exige distância; orientação da estação', () => {
  const { d, c } = exemplo(0), k = criarCurso(d.track, c, { curva: 0 })
  // rio reto ao longo de z em x = −2; corredor |x + 2| < 2,5
  const meia = k.meia, x0 = -2
  assert.equal(sobrepoe(k, x0 + meia + 0.5, 3, 0.5, 0.5, 0), false) // encostado: 0 de folga
  assert.equal(sobrepoe(k, x0 + meia + 0.5 - 1e-3, 3, 0.5, 0.5, 0), true)
  assert.equal(sobrepoe(k, x0 + meia + 0.5, 3, 0.5, 0.5, 0.25), true)
  assert.equal(sobrepoe(k, x0 + meia + 0.5 + 0.26, 3, 0.5, 0.5, 0.25), false)
  assert.ok(Math.abs(folga(k, x0 + meia + 2, 3, 0.5, 0.5) - 1.5) < 1e-9)
  // a estação (kind 6, 6,05 × 2,28) deitada ou em pé muda de lado
  const longa = [6, x0 + meia + 2.5, 0, 0], em_pe = [6, x0 + meia + 2.5, 0, 1]
  assert.deepEqual(footprint(longa), [6.05, 2.28]); assert.deepEqual(footprint(em_pe), [2.28, 6.05])
  assert.equal(pecaToca(k, longa, 0), true) // 6,05 de meia largura atravessa o corredor
  assert.equal(pecaToca(k, [6, x0 + meia + 2.28 + 0.01, 0, 1], 0), false) // em pé, encostada ao lado
  assert.equal(pecaToca(k, [6, x0 + meia + 2.28 - 0.5, 0, 1], 0), true)
})

test('a antiga faixa de 12 agora é terreno: peça aceita onde o rio largo a empurraria', () => {
  const { d, c } = exemplo(0), k = criarCurso(d.track, c, { curva: 0 }), f = faixa(c)
  let achada = null
  for (let x = -7.9; x <= 3.9 && !achada; x += 0.1) for (const z of [0, 2, 4, -4, 6, -6]) {
    const casa = [2, +x.toFixed(1), z, 0]
    if (conflict(casa, d.items, -1, d.track)) continue
    const [w, h] = footprint(casa)
    if (f.sobrepoe(x, z, w, h, 0) && !sobrepoe(k, x, z, w, h, 0.25) && Math.abs(x + 2) > 1) { achada = casa; break }
  }
  assert.ok(achada, 'existe posição livre dentro da antiga faixa')
  assert.equal(conflitoComRiacho(k, achada, d.items, -1, d.track), '')
  assert.equal(pecaToca(k, [achada[0], -2, achada[2], 0], 0), true) // e o próprio leito continua proibido
  assert.equal(conflitoComRiacho(k, [2, -2, achada[2], 0], d.items, -1, d.track), 'Sobre o riacho')
})

test('planejarRiacho: mesmo contrato de mover.planejar, só as afetadas mudam, nada é mutado', () => {
  const { d, c } = exemplo(0)
  const k = criarCurso(d.track, c, { curva: 1, semente: 2 })
  const antes = JSON.stringify(d.items), kAntes = JSON.stringify(k.amostras.length)
  // põe 3 peças no leito
  const base = d.items.filter((_, i) => !pecasAtingidas(k, d.items).includes(i))
  const meu = [...base, [2, k.amostras.find(a => a.ponte < 0 && a.s > 20).x, k.amostras.find(a => a.ponte < 0 && a.s > 20).z, 0], [0, -2, 0, 0], [3, -2.4, 6, 1]]
  const copia = JSON.stringify(meu)
  const p = planejarRiacho(d.track, meu, k)
  assert.equal(JSON.stringify(meu), copia); assert.equal(JSON.stringify(d.items), antes)
  assert.ok(p.ok, p.motivo); assert.ok(p.afetadas.length >= 2 && p.movimentos.length === p.afetadas.length)
  assert.deepEqual(Object.keys(p).sort(), ['afetadas', 'movimentos', 'novas', 'ok', 'semMudanca'].sort())
  assert.deepEqual(Object.keys(p.movimentos[0]).sort(), ['de', 'distancia', 'indice', 'kind', 'para', 'turn'])
  assert.equal(p.novas.length, meu.length)
  p.novas.forEach((it, i) => { if (!p.afetadas.includes(i)) assert.deepEqual(it, meu[i]); else { assert.equal(it[0], meu[i][0]); assert.equal(it[3], meu[i][3]) } })
  for (const i of p.afetadas) assert.equal(pecaToca(k, p.novas[i], 0.25 - 1e-9), false)
  p.novas.forEach((it, i) => assert.equal(conflict(it, p.novas.filter((_, j) => j !== i), -1, d.track), '', 'sem conflitos de jogo'))
  assert.deepEqual(reposicionarRiacho(d.track, meu, k), p.novas)
  void kAntes
  // sem afetadas → semMudanca
  const q = planejarRiacho(d.track, base, k); assert.ok(q.ok && q.semMudanca && q.movimentos.length === 0)
})

test('sem espaço: ok:false e motivo, sem alterar nada', () => {
  const { d, c } = exemplo(0), k = criarCurso(d.track, c, { curva: 1 })
  const cheio = []
  for (let x = -25; x <= 25; x += 1) for (let z = -15; z <= 15; z += 1) { const it = [5, x, z, 0]; if (!conflict(it, cheio, -1, d.track)) cheio.push(it) }
  const ponto = k.amostras.find(a => a.ponte < 0 && a.s > 20), com = [...cheio.filter(it => !pecaToca(k, it, 0)), [2, ponto.x, ponto.z, 0]]
  const copia = JSON.stringify(com), p = planejarRiacho(d.track, com, k)
  assert.equal(JSON.stringify(com), copia); assert.equal(p.ok, false); assert.equal(p.novas, null); assert.match(p.motivo, /Não há espaço livre/)
  assert.throws(() => planejarRiacho(d.track, [[1, 2]], k), TypeError); assert.throws(() => planejarRiacho(d.track, com, { ok: false }), TypeError)
})

test('compatível com mover.planejar: contra o rio largo ele move mais peças que o riacho', () => {
  const { d, c } = exemplo(2)
  const k = criarCurso(d.track, c, { curva: 1 }), todas = d.items
  const largo = planejar(d.track, todas, c), riacho = planejarRiacho(d.track, todas, k)
  assert.ok(largo.afetadas.length >= riacho.afetadas.length, `largo ${largo.afetadas.length} vs riacho ${riacho.afetadas.length}`)
  assert.equal(riacho.afetadas.length, pecasAtingidas(k, todas).length)
})

test('pontes: encontros e vão; peça no encontro é detectada', () => {
  const { d, c } = exemplo(0), k = criarCurso(d.track, c, { curva: 0 }), p = k.pontes[0]
  const [ux, uz] = [-Math.cos(p.yaw), Math.sin(p.yaw)]
  // ponto sobre o encontro: dentro da ponte (|u| entre meia e meia + 0,8), fora do corredor
  const u = k.meia + 0.4, x = p.x + ux * u, z = p.z + uz * u
  const det = detalhe(k, x, z, 0.05, 0.05, 0)
  assert.deepEqual(det.pontes, [0]); assert.equal(det.noCorredor, false); assert.equal(sobrepoe(k, x, z, 0.05, 0.05, 0), true)
  assert.equal(sobrepoe(k, p.x + ux * (k.meia + 0.9), p.z + uz * (k.meia + 0.9), 0.05, 0.05, 0), false) // além do encontro, só o trilho (jogo) bloqueia
})

test('custo ao arrastar: acréscimo pequeno por posição e nenhum DOM', () => {
  const { d, c } = exemplo(2), k = criarCurso(d.track, c, { curva: 2, semente: 4 })
  const m = custoArrasto(d.track, d.items, k, { indice: 3, passos: 600 })
  assert.ok(m.msPorPosicaoComRiacho < 0.5, `ms/posição ${m.msPorPosicaoComRiacho}`); assert.ok(m.acrescimoMs < 0.1, `acréscimo ${m.acrescimoMs}`)
  assert.ok(m.bloqueadasComRiacho >= m.bloqueadasJogo)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\.|from 'three'/m.test(readFileSync(new URL('../src/ocupacao.mjs', import.meta.url), 'utf8')))
  void pistaComRiacho
})
