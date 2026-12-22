import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { makeTrack } from '../src/track.js'
import { boards } from '../src/maps.js'
import { rivers } from '../src/river-examples.js'
import { separar } from '../src/rio.mjs'
import { decode } from '../src/storage.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { criarCurso, distanciaAoEixo } from '../src/curso.mjs'
import { criarRiacho, superficieDe, topoMargemEm, AGUA } from '../src/riacho.mjs'

const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo); return { d, c: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) } }
const curso = (n, curva = 1, largura = 5, semente = 3) => { const { d, c } = exemplo(n); return criarCurso(d.track, c, { curva, largura, semente }) }
const verts = m => { const p = m.geometry.getAttribute('position'); return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]) }
function normaisY(g) { const p = g.getAttribute('position'), ix = g.index, out = []; for (let t = 0; t < ix.count / 3; t++) { const [a, b, c] = [0, 1, 2].map(k => ix.getX(t * 3 + k)); const v1 = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)], v2 = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)]; out.push(v1[2] * v2[0] - v1[0] * v2[2]) } return out }

test('estrutura: filhos nomeados, sem espuma, alturas e profundidade proporcional', () => {
  for (const larg of [4, 5, 6]) {
    const k = curso(0, 1, larg), r = criarRiacho(k), SUP = superficieDe(k.larguraAgua)
    assert.equal(r.grupo.name, 'riacho'); assert.deepEqual(r.grupo.children.map(c => c.name).sort(), ['agua', 'margens', 'pedras', 'vegetacao'].sort())
    assert.ok(!r.grupo.getObjectByName('espuma'), 'sem espuma circular')
    assert.ok(Math.abs(SUP + 0.4 * k.larguraAgua) < 1e-12); assert.ok(SUP > -2.5 && SUP < -0.84, 'a água fica abaixo do tabuleiro (−0,84) e acima do fundo antigo')
    const agua = r.grupo.getObjectByName('agua'), margens = r.grupo.getObjectByName('margens')
    for (const v of verts(agua)) assert.ok(Math.abs(v[1] - SUP) <= AGUA.amplitude * (larg / 3) * 1.05 + 1e-9, 'onda pequena')
    for (const v of verts(margens)) assert.ok(v[1] <= AGUA.topoMargem + 1e-9 && v[1] >= SUP - 0.3 - 1e-9, 'margem entre o leito e o chão')
    assert.ok(normaisY(agua.geometry).every(y => y > 0), 'água voltada para cima'); assert.ok(normaisY(margens.geometry).every(y => y > 0), 'margens voltadas para cima')
    r.liberar()
  }
})

test('continuidade: água e margem usam as amostras do curso, de ponta a ponta, sem emenda de cor', () => {
  const k = curso(2, 2), r = criarRiacho(k), agua = r.grupo.getObjectByName('agua'), p = agua.geometry.getAttribute('position'), c = agua.geometry.getAttribute('color')
  const M = r.info.colunasDeAgua - 1, N = r.info.estacoes
  // a primeira e a última estação são as pontas do curso (passam do chão de land.js)
  const a0 = k.amostras[0], aN = k.amostras[k.amostras.length - 1]
  assert.ok(Math.hypot(p.getX(0) - a0.aguaEsq[0], p.getZ(0) - a0.aguaEsq[1]) < 1e-4)
  assert.ok(Math.hypot(p.getX((N - 1) * (M + 1) + M) - aN.aguaDir[0], p.getZ((N - 1) * (M + 1) + M) - aN.aguaDir[1]) < 1e-4)
  assert.ok(Math.max(Math.abs(aN.x), Math.abs(aN.z)) > k.chao.meiaLado)
  // as bordas da água estão a meiaAgua do eixo; as colunas externas das margens, a meia (corredor) — também nas curvas
  for (let i = 0; i < N; i += 7) for (const j of [0, M]) { const d = distanciaAoEixo(k, p.getX(i * (M + 1) + j), p.getZ(i * (M + 1) + j)).d; assert.ok(Math.abs(d - k.meiaAgua) < 0.03, `borda da água a ${d}`) }
  const mp = r.grupo.getObjectByName('margens').geometry.getAttribute('position'), ds = []
  for (let i = 0; i < mp.count; i++) ds.push(distanciaAoEixo(k, mp.getX(i), mp.getZ(i)).d)
  assert.ok(Math.max(...ds) <= k.meia + 0.03, 'margens não passam do corredor: ' + Math.max(...ds))
  // continuidade de cor: nenhuma estação vizinha difere muito (mesma função, sem troca entre trecho animado e estático)
  let maior = 0
  for (let i = 0; i < N - 1; i++) for (let j = 0; j <= M; j++) { const a = i * (M + 1) + j, b = a + M + 1; maior = Math.max(maior, Math.abs(c.getX(a) - c.getX(b)), Math.abs(c.getY(a) - c.getY(b)), Math.abs(c.getZ(a) - c.getZ(b))) }
  assert.ok(maior < 0.2, 'salto de cor entre estações ' + maior)
  // o primeiro e o último trecho (fora da mesa) têm a mesma cor base que o meio: nenhuma estação foge da paleta da água
  for (let n = 0; n < c.count; n++) assert.ok(c.getX(n) < 0.6 && c.getZ(n) > 0.3 && c.getZ(n) < 0.95, 'cor fora da paleta')
  r.liberar()
})

test('correnteza: o tempo move as ondas ao longo do curso, de forma suave e estável', () => {
  const k = curso(0, 1), r = criarRiacho(k), p = r.grupo.getObjectByName('agua').geometry.getAttribute('position')
  const y0 = Array.from(p.array).filter((_, i) => i % 3 === 1).slice(), prev = y0.slice()
  let passo = 0
  for (let f = 0; f < 120; f++) { r.atualizar(1 / 60); const y = Array.from(p.array).filter((_, i) => i % 3 === 1); for (let i = 0; i < y.length; i++) passo = Math.max(passo, Math.abs(y[i] - prev[i])); for (let i = 0; i < y.length; i++) prev[i] = y[i] }
  assert.ok(passo > 1e-5, 'as ondas se movem'); assert.ok(passo < 0.01, 'sem saltos entre quadros: ' + passo)
  // t enorme continua estável (fases reduzidas)
  r.atualizar(1e7); for (const v of Array.from(p.array).filter((_, i) => i % 3 === 1)) assert.ok(Math.abs(v - superficieDe(k.larguraAgua)) < 0.05)
  // o fim do curso (fora da mesa) é plano: ondas esmaecidas
  const N = r.info.estacoes, M = r.info.colunasDeAgua
  for (let j = 0; j < M; j++) assert.ok(Math.abs(p.getY((N - 1) * M + j) - superficieDe(k.larguraAgua)) < 1e-6, 'ponta sem onda')
  r.liberar()
})

test('pedras e plantas ficam dentro do corredor, fora das zonas das pontes e do terreno edificável', () => {
  for (const [n, curva] of [[0, 1], [2, 2], [2, 0]]) {
    const k = curso(n, curva), r = criarRiacho(k), o = new THREE.Object3D(), m = new THREE.Matrix4()
    let total = 0
    for (const nome of ['pedras', 'vegetacao']) {
      const im = r.grupo.getObjectByName(nome); assert.ok(im, nome); assert.ok(im.count >= 5, `${nome}: ${im.count}`)
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m); m.decompose(o.position, o.quaternion, o.scale); total++
        const d = distanciaAoEixo(k, o.position.x, o.position.z), raio = Math.max(o.scale.x, o.scale.z)
        assert.ok(d.d + raio <= k.meia + 0.02, `${nome} fora do corredor (d ${d.d.toFixed(2)} + r ${raio.toFixed(2)} > ${k.meia})`)
        for (const p of k.pontes) assert.ok(Math.abs(d.ponto && 0) + Math.hypot(o.position.x - p.x, o.position.z - p.z) > 3.2, `${nome} perto da ponte`)
        assert.ok(o.position.y <= 0.9)
      }
    }
    assert.ok(total >= 15); r.liberar()
  }
})

test('modo leve: sem pedras nem plantas, menos vértices, ondas a cada 1/12 s', () => {
  const k = curso(2, 2), cheio = criarRiacho(k), leve = criarRiacho(k, { leve: true })
  assert.ok(!leve.grupo.getObjectByName('pedras') && !leve.grupo.getObjectByName('vegetacao'))
  assert.ok(leve.info.vertices < cheio.info.vertices * 0.7 && leve.info.triangulos < cheio.info.triangulos * 0.7, `${leve.info.vertices} vs ${cheio.info.vertices}`)
  const p = leve.grupo.getObjectByName('agua').geometry.getAttribute('position'), meio = (leve.info.estacoes >> 1) * leve.info.colunasDeAgua + 1, y0 = p.getY(meio)
  leve.atualizar(1 / 60); assert.equal(p.getY(meio), y0, 'ainda não passou 1/12 s')
  leve.atualizar(1 / 30); leve.atualizar(1 / 30); assert.notEqual(p.getY(meio), y0)
  assert.equal(leve.info.leve, true)
  cheio.liberar(); leve.liberar()
})

test('liberar: descarta tudo o que é próprio, é idempotente e atualizar depois dele não faz nada', () => {
  const k = curso(0, 1), r = criarRiacho(k), vistos = new Set(), cont = { geo: 0, mat: 0 }
  const pai = new THREE.Group(); pai.add(r.grupo)
  r.grupo.traverse(o => { if (o.geometry && !vistos.has(o.geometry)) { vistos.add(o.geometry); o.geometry.addEventListener('dispose', () => cont.geo++) } if (o.material && !vistos.has(o.material)) { vistos.add(o.material); o.material.addEventListener('dispose', () => cont.mat++) } })
  const esperadosGeo = [...vistos].filter(x => x.isBufferGeometry).length, esperadosMat = [...vistos].filter(x => x.isMaterial).length
  r.liberar(); assert.equal(cont.geo, esperadosGeo); assert.equal(cont.mat, esperadosMat); assert.equal(pai.children.length, 0)
  r.liberar(); r.atualizar(1); assert.equal(cont.geo, esperadosGeo)
})

test('mapas expandidos e diagonal: monta e atualiza sem erro; custo por quadro pequeno; sem DOM', () => {
  const casos = []
  for (const b of boards) { const t = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(p => p.map(v => Math.round(v * b.scale))), b), c = avaliarTodas(t, []).aceitos.find(x => x.tipo === 'par'); if (c) casos.push([b.name, criarCurso(t, c, { curva: 2, semente: 5 })]) }
  const a = 35 * Math.PI / 180, bd = boards[1], td = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(([x, z]) => [Math.round(x * Math.cos(a) - z * Math.sin(a)), Math.round(x * Math.sin(a) + z * Math.cos(a))]), bd)
  casos.push(['diagonal', criarCurso(td, avaliarTodas(td, [], { passo: 2 }).aceitos.find(c => c.tipo === 'par'), { curva: 1, semente: 2 })])
  for (const [nome, k] of casos) {
    assert.ok(k.ok, nome); const r = criarRiacho(k); const t0 = performance.now(); for (let i = 0; i < 50; i++) r.atualizar(1 / 60)
    assert.ok((performance.now() - t0) / 50 < 2, `${nome}: ms por quadro ${(performance.now() - t0) / 50}`); assert.ok(r.info.triangulos < 20000, `${nome}: ${r.info.triangulos}`); r.liberar()
  }
  assert.equal(casos.length, 4)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/riacho.mjs', import.meta.url), 'utf8')))
  assert.throws(() => criarRiacho({ ok: false }), TypeError)
  assert.ok(topoMargemEm(0) < topoMargemEm(5) && Math.abs(topoMargemEm(5) - AGUA.topoMargem) < 1e-12 && topoMargemEm(0) <= AGUA.topoSobPonte + 1e-12)
})
