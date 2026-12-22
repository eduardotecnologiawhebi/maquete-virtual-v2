import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarTerreno, prolongamentoDaAgua, poligonos, ladoDoChao, anguloDaPonte, TERRENO } from '../src/recorte.js'
import { boards } from '../src/maps.js'

const tris = g => {
  const p = g.attributes.position, i = g.index, out = []
  for (let k = 0; k < i.count; k += 3) out.push([0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(p, i.getX(k + j))))
  return out
}
const contem = (t, x, z) => { // ponto (x,z) dentro do triângulo, em planta
  const [a, b, c] = t, d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
  const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d
  return u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9
}
const uMundo = (x, z, c, a) => (x - c[0]) * Math.cos(a) - (z - c[1]) * Math.sin(a)
const area2 = t => Math.abs((t[1].x - t[0].x) * (t[2].z - t[0].z) - (t[2].x - t[0].x) * (t[1].z - t[0].z)) / 2

const casos = [
  [boards[0], [0, 0], 0], [boards[0], [3, -5], 0.6], [boards[0], [0, 0], Math.PI / 2], [boards[0], [-4, 7], Math.PI / 4],
  [boards[1], [10, 2], -0.9], [boards[2], [-20, 15], 2.3], [boards[0], [20, -10], Math.PI + 0.2], [boards[0], [0, 0], 0.01]
]

test('Área: chão menos a faixa recortada, para vários ângulos (inclusive diagonal) e mesas', () => {
  for (const [b, c, a] of casos) {
    const g = criarTerreno(b, c, a), L = ladoDoChao(b.scale)
    const soma = tris(g).reduce((s, t) => s + area2(t), 0)
    assert.ok(Math.abs(soma - g.userData.area) < 0.05, 'soma dos triângulos = área do polígono')
    assert.ok(Math.abs(g.userData.area + g.userData.areaDaFaixa - L * L) < 1e-6, `${b.name} a=${a}: ${g.userData.area} + ${g.userData.areaDaFaixa}`)
    assert.ok(g.userData.areaDaFaixa > 0 && g.userData.areaDaFaixa <= 12 * L * 1.5)
  }
  // faixa reta passando pelo meio: área exata
  const g = criarTerreno(boards[0], [0, 0], 0)
  assert.ok(Math.abs(g.userData.areaDaFaixa - 12 * 150) < 1e-9 && Math.abs(g.userData.area - 138 * 150) < 1e-9)
  // diagonal a 45° pelo centro: o chão menos dois triângulos de canto de cateto 150 − 6√2
  const d = criarTerreno(boards[0], [0, 0], Math.PI / 4)
  assert.ok(Math.abs(d.userData.areaDaFaixa - (22500 - (150 - 6 * Math.SQRT2) ** 2)) < 1e-6, `${d.userData.areaDaFaixa}`)
})

test('Normais: todas para +Y, e todos os triângulos têm a face para cima, em Y = 0', () => {
  for (const [b, c, a] of casos) {
    const g = criarTerreno(b, c, a), n = g.attributes.normal, p = g.attributes.position
    for (let i = 0; i < n.count; i++) { assert.equal(n.getX(i), 0); assert.equal(n.getY(i), 1); assert.equal(n.getZ(i), 0); assert.equal(p.getY(i), 0) }
    const nn = new THREE.Vector3()
    for (const t of tris(g)) { new THREE.Triangle(...t).getNormal(nn); assert.ok(nn.y > 0.999999, `normal geométrica ${nn.y}`) }
    assert.ok(Array.from(p.array).every(Number.isFinite) && Array.from(g.attributes.uv.array).every(Number.isFinite))
  }
})

test('Sem faces no vão e sem buracos nem sobreposição fora dele (amostragem em grade)', () => {
  for (const [b, c, a] of casos) {
    const g = criarTerreno(b, c, a), T = tris(g), h = ladoDoChao(b.scale) / 2
    let dentro = 0, fora = 0
    const passo = h / 24
    for (let x = -h + passo / 2 + 0.0137; x < h; x += passo) for (let z = -h + passo / 2 + 0.00731; z < h; z += passo) { // deslocamento irracional: evita cair em arestas
      const u = Math.abs(uMundo(x, z, c, a)), n = T.filter(t => contem(t, x, z)).length
      if (u < 6 - 1e-6) { assert.equal(n, 0, `face dentro do vão em (${x.toFixed(1)}, ${z.toFixed(1)})`); dentro++ }
      else if (u > 6 + 1e-6) { assert.equal(n, 1, `buraco ou sobreposição em (${x.toFixed(1)}, ${z.toFixed(1)}): ${n}`); fora++ }
    }
    assert.ok(dentro > 50 && fora > 500)
    // nenhum vértice cai dentro da faixa
    for (const t of T) for (const v of t) assert.ok(Math.abs(uMundo(v.x, v.z, c, a)) >= 6 - 1e-4)
    // vértices dentro do chão
    for (const t of T) for (const v of t) assert.ok(Math.abs(v.x) <= h + 1e-4 && Math.abs(v.z) <= h + 1e-4)
  }
})

test('UV contínuo e idêntico ao de land.js (PlaneGeometry 150·scale girado −π/2 em X)', () => {
  for (const b of boards) {
    const L = 150 * b.scale, plano = new THREE.PlaneGeometry(L, L)
    plano.rotateX(-Math.PI / 2)
    const g = criarTerreno(b, [3, -5], 0.6), p = g.attributes.position, uv = g.attributes.uv
    // amostra o UV do plano de referência em cada vértice do terreno por interpolação do plano
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const esperadoU = (x - -L / 2) / L, esperadoV = 1 - (z - -L / 2) / L // v do plano girado: z = −py ⇒ v = ½ + py/L = ½ − z/L
      assert.ok(Math.abs(uv.getX(i) - esperadoU) < 1e-6 && Math.abs(uv.getY(i) - esperadoV) < 1e-6, `uv ${uv.getX(i)},${uv.getY(i)} x ${esperadoU},${esperadoV}`)
    }
    // confere o plano de referência real nos quatro cantos
    const pp = plano.attributes.position, pu = plano.attributes.uv
    for (let i = 0; i < pp.count; i++) { assert.ok(Math.abs(pu.getX(i) - (pp.getX(i) / L + 0.5)) < 1e-6 && Math.abs(pu.getY(i) - (0.5 - pp.getZ(i) / L)) < 1e-6) }
    // continuidade: UV é função afim da posição (mesma em todos os vértices)
    for (let i = 1; i < p.count; i++) assert.ok(Math.abs((uv.getX(i) - uv.getX(0)) - (p.getX(i) - p.getX(0)) / L) < 1e-6)
  }
})

test('Faixa que não toca o chão deixa o chão inteiro; faixa que cobre tudo deixa vazio; centro fora do chão ainda corta', () => {
  const b = boards[0], inteiro = criarTerreno(b, [500, 0], 0)
  assert.equal(inteiro.userData.areaDaFaixa, 0); assert.ok(Math.abs(inteiro.userData.area - 22500) < 1e-6); assert.equal(tris(inteiro).length, 2)
  const nada = criarTerreno(b, [0, 0], 0, { largura: 400 })
  assert.equal(nada.attributes.position.count, 0); assert.equal(nada.userData.area, 0)
  const lateral = criarTerreno(b, [74, 0], 0) // faixa de 68 a 80: corta só a ponta
  assert.ok(Math.abs(lateral.userData.areaDaFaixa - 7 * 150) < 1e-6 && Math.abs(lateral.userData.area - 143 * 150) < 1e-6)
  assert.equal(poligonos(b, [0, 0], 0).lados.length, 2); assert.equal(poligonos(b, [74, 0], 0).lados.length, 1)
})

test('Largura personalizada e simetria: ângulo θ e θ+π dão o mesmo chão', () => {
  const a = criarTerreno(boards[0], [3, 4], 0.7), b = criarTerreno(boards[0], [3, 4], 0.7 + Math.PI)
  assert.ok(Math.abs(a.userData.area - b.userData.area) < 1e-6)
  const l = criarTerreno(boards[0], [0, 0], 0.3, { largura: 20 }); assert.ok(Math.abs(l.userData.area + l.userData.areaDaFaixa - 22500) < 1e-6)
  assert.ok(l.userData.areaDaFaixa > criarTerreno(boards[0], [0, 0], 0.3).userData.areaDaFaixa)
  assert.equal(anguloDaPonte(0.4), 0.4 + Math.PI)
})

test('Prolongamento da água: quanto falta de cada lado para a borda, com centro, comprimento e plano', () => {
  const r = prolongamentoDaAgua(boards[0], [0, 0], 0)
  assert.equal(r.bordaVisual, 75)
  for (const l of [r.menos, r.mais]) { assert.equal(l.bordaLocal, 75); assert.equal(l.faltaCobrir, 35); assert.equal(l.comprimento, 35); assert.equal(l.plano.largura, 12); assert.equal(l.plano.y, -2.5) }
  assert.deepEqual(r.mais.centroLocal, [0, 57.5]); assert.deepEqual(r.menos.centroMundo, [0, -57.5])
  // mesa grande (scale 2): chão de 300, borda a 150
  assert.equal(prolongamentoDaAgua(boards[2], [0, 0], 0).mais.faltaCobrir, 150 - 40)
  // ângulo e centro deslocado: o ponto na borda está mesmo no limite do chão
  const c = [10, -20], a = 0.8, p = prolongamentoDaAgua(boards[0], c, a)
  for (const l of [p.menos, p.mais]) {
    const x = c[0] + Math.sin(a) * l.sinal * l.bordaLocal, z = c[1] + Math.cos(a) * l.sinal * l.bordaLocal
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) - 75 < 1e-9 && Math.max(Math.abs(x), Math.abs(z)) - 75 > -1e-9, `(${x}, ${z})`)
    assert.ok(Math.abs(l.centroMundo[0] - (c[0] + Math.sin(a) * l.sinal * (40 + l.faltaCobrir / 2))) < 1e-9)
  }
  // rio mais longo que o chão: nada falta
  assert.equal(prolongamentoDaAgua(boards[0], [0, 0], 0, { rioMeiaCompr: 200 }).mais.faltaCobrir, 0)
  assert.equal(TERRENO.rioMeiaCompr, 40)
})

test('Entradas inválidas', () => {
  const b = boards[0]
  assert.throws(() => criarTerreno(null, [0, 0], 0), TypeError); assert.throws(() => criarTerreno({}, [0, 0], 0), TypeError); assert.throws(() => criarTerreno({ scale: 0 }, [0, 0], 0), TypeError)
  for (const c of [null, [0], [0, NaN], ['a', 1], [Infinity, 0], 'x']) assert.throws(() => criarTerreno(b, c, 0), TypeError)
  for (const a of [NaN, Infinity, '1', undefined]) assert.throws(() => criarTerreno(b, [0, 0], a), TypeError)
  for (const w of [0, -2, NaN]) assert.throws(() => criarTerreno(b, [0, 0], 0, { largura: w }), RangeError)
  assert.throws(() => prolongamentoDaAgua(b, [0, 0], NaN), TypeError)
})

test('Determinístico, sem alterar a mesa, e usável como malha (bounding box e material padrão)', () => {
  const b = boards[1], antes = JSON.stringify(b)
  const g1 = criarTerreno(b, [1, 2], 0.5), g2 = criarTerreno(b, [1, 2], 0.5)
  assert.deepEqual(Array.from(g1.attributes.position.array), Array.from(g2.attributes.position.array))
  assert.equal(JSON.stringify(b), antes)
  g1.computeBoundingBox(); assert.ok(g1.boundingBox.max.x <= 150 + 1e-6 && g1.boundingBox.min.y === 0 && g1.boundingBox.max.y === 0)
  const m = new THREE.Mesh(g1, new THREE.MeshStandardMaterial()); m.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(new THREE.Vector3(-30, 5, 30), new THREE.Vector3(0, -1, 0))
  const lado = uMundo(-30, 30, [1, 2], 0.5)
  assert.equal(ray.intersectObject(m).length, Math.abs(lado) > 6 ? 1 : 0)
  assert.equal(new THREE.Raycaster(new THREE.Vector3(1, 5, 2), new THREE.Vector3(0, -1, 0)).intersectObject(m).length, 0) // sobre o centro do rio
})
