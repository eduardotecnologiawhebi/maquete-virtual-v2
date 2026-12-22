import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { rivers } from '../src/river-examples.js'
import { separar } from '../src/rio.mjs'
import { decode } from '../src/storage.js'
import { addSiding } from '../src/siding.js'
import { setMountain, mountainAt } from '../src/mountain.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { criarCurso, distanciaAoEixo, RIACHO } from '../src/curso.mjs'

const oval = b => makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b)
const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo); return { d, c: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) } }
const rumo = yaw => [-Math.cos(yaw), Math.sin(yaw)]
const cruza = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0 }
function simples(anel) { // nenhum par de arestas não vizinhas se cruza
  const n = anel.length
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (cruza(anel[i], anel[(i + 1) % n], anel[j], anel[(j + 1) % n])) return false }
  return true
}
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return Math.abs(s) / 2 }

test('contrato: campos, unidades e polígonos simples nas três variantes (Vale do rio)', () => {
  const { d, c } = exemplo(0)
  for (const curva of [0, 1, 2]) {
    const k = criarCurso(d.track, c, { largura: 5, curva, semente: 7 })
    assert.ok(k.ok); assert.equal(k.variante, ['reta', 'suave', 'forte'][curva])
    assert.equal(k.largura, 5); assert.equal(k.larguraAgua, 3); assert.equal(k.larguraMargem, 1); assert.equal(k.meia, 2.5)
    for (const a of k.amostras) {
      assert.ok(Math.abs(Math.hypot(a.esq[0] - a.dir[0], a.esq[1] - a.dir[1]) - 5) < 1e-9)
      assert.ok(Math.abs(Math.hypot(a.aguaEsq[0] - a.aguaDir[0], a.aguaEsq[1] - a.aguaDir[1]) - 3) < 1e-9)
      assert.ok(Math.abs(Math.hypot(...a.tan) - 1) < 1e-9)
    }
    for (const nome of ['corredor', 'agua', 'margemEsq', 'margemDir']) assert.ok(simples(k.poligonos[nome]), nome + ' simples')
    assert.ok(Math.abs(area(k.poligonos.corredor) - area(k.poligonos.agua) - area(k.poligonos.margemEsq) - area(k.poligonos.margemDir)) < 1e-6)
    assert.ok(Math.abs(area(k.poligonos.agua) / area(k.poligonos.corredor) - 0.6) < 0.01)
    assert.equal(k.pontes.length, 2); for (const p of k.pontes) { assert.equal(p.comprimento, 6.6); assert.ok(Math.abs(p.rotacaoY - p.yaw - Math.PI) < 1e-12) }
  }
  const k = criarCurso(d.track, c)
  assert.equal(k.curva, 1); assert.equal(k.largura, 5); assert.equal(k.semente, 1)
})

test('largura ajustável de 4 a 6: água 60 %, ponte proporcional, mesmo eixo', () => {
  const { d, c } = exemplo(2)
  for (const w of [4, 4.5, 5, 6]) {
    const k = criarCurso(d.track, c, { largura: w, curva: 1, semente: 2 })
    assert.ok(k.ok); assert.ok(Math.abs(k.larguraAgua - 0.6 * w) < 1e-3); assert.ok(Math.abs(k.pontes[0].comprimento - (w + 1.6)) < 1e-3)
    assert.ok(Math.abs(area(k.poligonos.corredor) / (k.info.comprimento) - w) < 0.05, 'corredor com a largura pedida')
  }
  assert.ok(RIACHO.pontes === undefined) // a ponte longa de 12 não é usada
})

test('sob cada ponte o eixo é perpendicular, centralizado e reto (zona de 3 + 3)', () => {
  for (const n of [0, 2]) {
    const { d, c } = exemplo(n)
    for (const curva of [1, 2]) for (const semente of [1, 2, 3, 4, 5]) {
      const k = criarCurso(d.track, c, { curva, semente })
      for (const [i, p] of k.pontes.entries()) {
        const dist = distanciaAoEixo(k, p.x, p.z)
        assert.ok(dist.d < 1e-6, `ponte ${i} fora do eixo: ${dist.d}`)
        const [tx, tz] = rumo(p.yaw)
        for (const a of k.amostras.filter(a => a.ponte === i)) {
          assert.ok(Math.abs(a.tan[0] * tx + a.tan[1] * tz) < 1e-3, 'tangente perpendicular ao trilho')
          assert.ok(Math.abs((a.x - p.x) * tx + (a.z - p.z) * tz) < 1e-3, 'centralizado no trilho')
        }
        assert.ok(k.amostras.filter(a => a.ponte === i).length >= 5)
      }
    }
  }
})

test('suave e sem zigue-zague: raio ≥ meia + 0,6, ângulo por amostra pequeno e poucas inversões', () => {
  for (const n of [0, 2]) {
    const { d, c } = exemplo(n)
    for (const curva of [1, 2]) for (const semente of [1, 2, 3, 9]) {
      const k = criarCurso(d.track, c, { curva, semente }), a = k.amostras
      assert.ok(k.info.raioMin === null || k.info.raioMin >= k.meia + 0.6 - 1e-6, `raio ${k.info.raioMin}`)
      let giro = 0, inversoes = 0, ult = 0
      for (let i = 1; i < a.length - 1; i++) {
        const cr = a[i - 1].tan[0] * a[i + 1].tan[1] - a[i - 1].tan[1] * a[i + 1].tan[0], ang = Math.asin(Math.max(-1, Math.min(1, cr)))
        assert.ok(Math.abs(ang) < 0.5, 'ângulo por amostra')
        if (Math.abs(ang) > 1e-3) { const s = Math.sign(ang); if (ult && s !== ult) inversoes++; ult = s }
        giro += Math.abs(ang)
      }
      assert.ok(inversoes <= 4, `inversões de curvatura: ${inversoes}`)
      assert.ok(giro < 4.5, `giro total ${giro}`)
    }
  }
})

test('variantes: reta não tem desvio; suave < forte; semente muda o desenho mas é repetível', () => {
  const { d, c } = exemplo(2)
  const desvio = k => Math.max(...k.amostras.map(a => Math.abs((a.x - c.x) * rumo(c.yaw)[0] + (a.z - c.z) * rumo(c.yaw)[1])))
  const r = criarCurso(d.track, c, { curva: 0 }), s1 = criarCurso(d.track, c, { curva: 1, semente: 1 }), f = criarCurso(d.track, c, { curva: 2, semente: 1 })
  assert.ok(desvio(r) < 0.2); assert.ok(desvio(s1) > 0.8); assert.ok(desvio(f) > desvio(s1) + 0.5)
  assert.deepEqual(criarCurso(d.track, c, { curva: 2, semente: 5 }).amostras, criarCurso(d.track, c, { curva: 2, semente: 5 }).amostras)
  const formas = new Set([1, 2, 3, 4, 5, 6].map(s => desvio(criarCurso(d.track, c, { curva: 1, semente: s })).toFixed(2)))
  assert.ok(formas.size >= 3, 'sementes diferentes dão curvas diferentes')
  const lado = k => { let m = 0; for (const a of k.amostras) { const u = (a.x - c.x) * rumo(c.yaw)[0] + (a.z - c.z) * rumo(c.yaw)[1]; if (Math.abs(u) > Math.abs(m)) m = u } return Math.sign(m) }
  const sinais = new Set([1, 2, 3, 4, 5, 6].map(s => lado(criarCurso(d.track, c, { curva: 1, semente: s }))))
  assert.ok(sinais.size >= 2, 'a curva muda de lado conforme a semente')
})

test('nunca invade outra via, desvio ou túnel: varredura dos candidatos em três mapas, desvio e túnel', () => {
  const casos = boards.map(b => [b.name, oval(b)])
  casos.push(['Ampliado com desvio', addSiding(oval(boards[1]), 0, 1, [8, 8 + 36 * 4])])
  const tn = (() => { const t = oval(boards[1]); for (const tick of [100, 140, 180]) { const r = setMountain(t, { index: 2, tick }); if (r) return r } return null })()
  if (tn) casos.push(['Ampliado com túnel', tn])
  let total = 0, reduzidos = 0
  for (const [nome, t] of casos) {
    for (const c of avaliarTodas(t, [], { passo: 8 }).aceitos) for (const curva of [1, 2]) {
      const k = criarCurso(t, c, { curva, semente: 11 })
      if (!k.ok) continue
      total++; if (k.info.fatorCurva < 1) reduzidos++
      assert.ok(k.info.folgaViaMin === null || k.info.folgaViaMin >= 0, `${nome} ${c.index}/${c.tick} folga ${k.info.folgaViaMin}`)
      if (t.tunnel || t.base?.tunnel) { const tun = t.base?.tunnel || t.tunnel; for (const a of k.amostras) assert.ok(!tun.overlaps(a.x, a.z, k.meia, k.meia, 0.3), nome + ': túnel') }
    }
  }
  assert.ok(total >= 40, 'candidatos avaliados: ' + total)
  assert.ok(tn, 'o caso com túnel foi montado')
})

test('recusa quando nem a reta cabe e valida as entradas', () => {
  const { d, c } = exemplo(0)
  // só a primeira ponte: a linha cruza o outro lado do circuito sem ponte → recusado
  const falso = { ...c, pontes: [c.pontes[0]] }
  const r = criarCurso(d.track, falso, { curva: 1 }); assert.equal(r.ok, false); assert.equal(r.motivo, 'via')
  assert.throws(() => criarCurso(d.track, c, { largura: 3.9 }), RangeError); assert.throws(() => criarCurso(d.track, c, { largura: 6.1 }), RangeError)
  assert.throws(() => criarCurso(d.track, c, { curva: 3 }), RangeError); assert.throws(() => criarCurso(d.track, c, { semente: 1.5 }), RangeError)
  assert.throws(() => criarCurso(d.track, { ok: false }), TypeError); assert.throws(() => criarCurso(null, c), TypeError)
  assert.throws(() => criarCurso(d.track, { ...c, comprimento: 6 }), RangeError)
})

test('prolongamento visual: as pontas passam do chão de land.js e as amostras de fora estão marcadas', () => {
  for (const b of boards) {
    const t = oval(b), c = avaliarTodas(t, []).aceitos.find(x => x.tipo === 'par'), k = criarCurso(t, c, { curva: 1 }), H = 75 * b.scale
    assert.equal(k.chao.meiaLado, H)
    for (const a of [k.amostras[0], k.amostras[k.amostras.length - 1]]) { assert.ok(Math.max(Math.abs(a.esq[0]), Math.abs(a.esq[1])) >= H && Math.max(Math.abs(a.dir[0]), Math.abs(a.dir[1])) >= H, 'a ponta do corredor passa do chão'); assert.ok(a.fora) }
    assert.ok(k.amostras.some(a => !a.fora) && k.amostras.some(a => a.fora))
    for (const a of k.amostras) assert.equal(a.fora, Math.abs(a.x) > b.x + 1e-9 || Math.abs(a.z) > b.z + 1e-9)
    assert.ok(k.amostras.length < 500, 'amostras: ' + k.amostras.length)
  }
})

test('custo e ausência de DOM', () => {
  const { d, c } = exemplo(2), t0 = performance.now()
  for (let i = 0; i < 20; i++) criarCurso(d.track, c, { curva: 2, semente: i + 1 })
  assert.ok((performance.now() - t0) / 20 < 150, 'ms por curso: ' + (performance.now() - t0) / 20)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\.|from 'three'/m.test(readFileSync(new URL('../src/curso.mjs', import.meta.url), 'utf8')))
  void mountainAt
})
