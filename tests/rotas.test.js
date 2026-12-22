import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { rotasDemo, plantaSVG, TRECHO_COMUM, RAIO_MINIMO, METROS_POR_UNIDADE } from '../src/rotas.mjs'

const demo = rotasDemo(), [N, S] = demo.rotas
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const dang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

test('Duas rotas realmente fechadas, com comprimento real = 100 + 2πR', () => {
  assert.deepEqual(demo.rotas.map(r => r.id), ['N', 'S'])
  for (const r of demo.rotas) {
    assert.ok(Math.abs(r.length - (100 + 2 * Math.PI * r.raio)) < 1e-9)
    assert.equal(r.comprimentoM, r.length * METROS_POR_UNIDADE)
    const a = r.route(0), b = r.route(r.length)
    assert.ok(dist(a, b) < 1e-9 && dang(a[2], b[2]) < 1e-9, 'fecha na mesma posição e ângulo')
    assert.deepEqual(r.route(r.length * 3 + 5), r.route(5).map((v, i) => i < 2 ? r.route(r.length * 3 + 5)[i] : v)) // periódica
    assert.ok(dist(r.route(r.length + 7.3), r.route(7.3)) < 1e-9 && dist(r.route(-4), r.route(r.length - 4)) < 1e-9)
  }
  assert.ok(Math.abs(N.length - 150.265) < 1e-3 && Math.abs(S.length - 162.832) < 1e-3)
  assert.notEqual(N.length, S.length)
  // o percurso norte vai para −Z e o sul para +Z
  assert.ok(Math.min(...N.amostras(0.25).map(p => p[1])) < -15.9 && Math.max(...N.amostras(0.25).map(p => p[1])) < 1e-9)
  assert.ok(Math.max(...S.amostras(0.25).map(p => p[1])) > 19.9 && Math.min(...S.amostras(0.25).map(p => p[1])) > -1e-9)
})

test('Trecho comum: de x = −25 a 25 em z = 0, passando pela ponte em x = 0, com o mesmo ângulo nas duas rotas', () => {
  for (const r of demo.rotas) {
    assert.ok(Math.abs(r.fimComum - r.inicioComum - 50) < 1e-9)
    for (let k = 0; k <= 50; k += 0.5) {
      const [x, z, yaw] = r.route(r.inicioComum + k)
      assert.ok(Math.abs(x - (-25 + k)) < 1e-9 && Math.abs(z) < 1e-9 && dang(yaw, Math.PI) < 1e-9, `${r.id} k=${k}`)
    }
    assert.ok(Math.abs(r.route(r.inicioComum + 25)[0]) < 1e-9) // ponte em x = 0
  }
  assert.ok(N.inicioComum !== S.inicioComum) // posições iniciais próprias de cada rota
  assert.deepEqual(TRECHO_COMUM, { xDe: -25, xAte: 25, z: 0, comprimento: 50 })
})

test('Compatível com track.js: [x,z,yaw], e a direção do movimento é (−cos yaw, sin yaw)', () => {
  for (const r of demo.rotas) {
    for (let d = 0; d < r.length; d += 0.7) {
      const p = r.route(d), q = r.route(d + 1e-4)
      assert.equal(p.length, 3); assert.ok(p.every(Number.isFinite))
      const mx = q[0] - p[0], mz = q[1] - p[1], n = Math.hypot(mx, mz)
      assert.ok(Math.abs(mx / n - -Math.cos(p[2])) < 1e-3 && Math.abs(mz / n - Math.sin(p[2])) < 1e-3, `${r.id} d=${d}`)
    }
  }
})

test('Curvas suaves e tangentes: sem saltos de posição ou de ângulo e raio mínimo ≥ 6', () => {
  for (const r of demo.rotas) {
    const h = 0.01
    let curvaMax = 0
    for (let d = 0; d < r.length; d += h) {
      const a = r.route(d), b = r.route(d + h)
      assert.ok(Math.abs(dist(a, b) - h) < 1e-6, 'passo igual ao comprimento de arco')
      const k = dang(a[2], b[2]) / h
      curvaMax = Math.max(curvaMax, k)
      assert.ok(k < 1 / RAIO_MINIMO + 1e-3, `${r.id} d=${d.toFixed(2)} curvatura ${k}`)
    }
    assert.ok(Math.abs(1 / curvaMax - r.raio) < 0.02, `raio mínimo ${1 / curvaMax}`)
  }
})

test('Sem cruzamentos: cada rota não se cruza e as duas só se tocam no trecho comum e na junção', () => {
  const R = demo.rotas
  for (const r of R) {
    const pts = r.amostras(0.25)
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const sep = Math.min((j - i) * 0.25, r.length - (j - i) * 0.25)
      if (sep > 8) assert.ok(dist(pts[i], pts[j]) > 2.2, `${r.id} d=${i * 0.25} e ${j * 0.25} a ${dist(pts[i], pts[j]).toFixed(2)}`)
    }
  }
  // entre rotas: fora do trecho comum e a mais de 6 unidades das junções, os trilhos ficam a mais de 2,2
  const fora = r => r.amostras(0.25).map((p, i) => ({ p, d: i * 0.25 })).filter(({ d }) => d < r.inicioComum - 6 || d > r.fimComum + 6)
  const A = fora(N), B = fora(S)
  let min = Infinity
  for (const a of A) for (const b of B) min = Math.min(min, dist(a.p, b.p))
  assert.ok(min > 2.2, `rotas a ${min}`)
  // e as duas poligonais não se interceptam fora do trecho comum
  const seg = (r, de, ate) => { const l = []; for (let d = de; d < ate; d += 0.25) l.push([r.route(d), r.route(d + 0.25)]); return l }
  const cruza = ([a, b], [c, d]) => {
    const o = (p, q, s) => (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0])
    return o(a, b, c) * o(a, b, d) < -1e-12 && o(c, d, a) * o(c, d, b) < -1e-12
  }
  const sN = seg(N, N.fimComum + 0.5, N.length + N.inicioComum - 0.5), sS = seg(S, S.fimComum + 0.5, S.length + S.inicioComum - 0.5)
  void sN; void sS
  const parte = (r) => [...seg(r, 0, r.inicioComum - 0.5), ...seg(r, r.fimComum + 0.5, r.length)]
  for (const a of parte(N)) for (const b of parte(S)) assert.ok(!cruza(a, b), 'poligonais se cruzam')
})

test('Travessias de água: o retorno de cada rota cruza o rio uma vez, em x = 0, e pede uma ponte adicional de 12', () => {
  assert.equal(demo.travessiasDeAgua.length, 2)
  const [a, b] = demo.travessiasDeAgua
  assert.equal(a.rota, 'N'); assert.equal(b.rota, 'S')
  assert.ok(Math.abs(a.centro[0]) < 0.02 && Math.abs(a.centro[1] + 16) < 1e-9)
  assert.ok(Math.abs(b.centro[0]) < 0.02 && Math.abs(b.centro[1] - 20) < 1e-9)
  for (const t of demo.travessiasDeAgua) { assert.equal(t.tipo, 'ponte-adicional'); assert.ok(t.reta && t.cabeUmaPonteDe12); assert.ok(Math.abs(t.comprimento - 12) < 0.05) }
  for (const r of demo.rotas) {
    assert.equal(r.travessiasDeAgua.length, 2)
    assert.deepEqual(r.travessiasDeAgua.map(t => t.tipo).sort(), ['ponte-adicional', 'ponte-principal'])
    // conferência por força bruta: todo ponto com |x| ≤ 6 e |z| ≤ 40 está na ponte principal ou na adicional
    for (const [x, z] of r.amostras(0.05)) if (Math.abs(x) <= 6) assert.ok(Math.abs(z) < 1e-6 || Math.abs(z + (r.id === 'N' ? 16 : -20)) < 1e-6)
  }
})

test('Parâmetros para o despacho, em metros, são válidos para criarEstado do despacho', async () => {
  const { criarEstado } = await import('../src/despacho.mjs')
  const p = demo.paraDespacho()
  assert.equal(p.trecho, 150)
  assert.deepEqual(p.trens.map(t => t.id), ['N', 'S'])
  for (const t of p.trens) { const r = demo.rotas.find(k => k.id === t.id); assert.equal(t.volta, r.comprimentoM); assert.equal(t.aproximacao, r.aproximacaoM) }
  const e = criarEstado({ trecho: p.trecho, trens: p.trens.map(t => ({ ...t, comprimento: 60, s: 10, v: 0, vAlvo: 20 })) })
  assert.equal(e.trens.length, 2)
})

test('Raio inválido é recusado; raios diferentes mudam o comprimento', () => {
  for (const r of [5.9, 0, -3, NaN, Infinity, '8', null]) assert.throws(() => rotasDemo({ raioNorte: r }), RangeError)
  assert.throws(() => rotasDemo({ raioSul: 5 }), RangeError)
  const grande = rotasDemo({ raioNorte: 12, raioSul: 6 })
  assert.ok(Math.abs(grande.rotas[0].length - (100 + 24 * Math.PI)) < 1e-9 && Math.abs(grande.rotas[1].length - (100 + 12 * Math.PI)) < 1e-9)
  assert.equal(grande.rotas[1].raio, 6)
})

test('Planta SVG local: bem formada, com rio, rotas, trecho comum e pontes, sem links externos nem scripts', () => {
  const svg = demo.planta()
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 64"/)
  for (const id of ['id="rio"', 'id="rota-N"', 'id="rota-S"', 'id="trecho-comum"', 'id="ponte-principal"']) assert.ok(svg.includes(id), id)
  assert.equal((svg.match(/class="ponte-adicional"/g) || []).length, 2)
  assert.ok(!/<script|href=|xlink|http:\/\/(?!www\.w3\.org)|https:/i.test(svg))
  assert.ok(!/NaN|undefined|Infinity/.test(svg))
  assert.equal((svg.match(/<svg/g) || []).length, 1); assert.ok(svg.trimEnd().endsWith('</svg>'))
  assert.equal(plantaSVG(demo.rotas, { escala: 5 }).includes('width="500"'), true)
})

test('Módulo para navegador: sem process, import.meta, await no topo nem imports', () => {
  const fonte = readFileSync(new URL('../src/rotas.mjs', import.meta.url), 'utf8')
  assert.ok(!/\bprocess\b|import\.meta|^await |^import /m.test(fonte))
})
