import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarCancela, CANCELA } from '../src/cancela.js'

const EPS = 1e-6
const malhas = o => { const r = []; o.traverse(m => { if (m.isMesh) r.push(m) }); return r }
function vertices(g) {
  g.updateMatrixWorld(true)
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), pts = []
  for (const m of malhas(g)) {
    const p = m.geometry.attributes.position, n = m.isInstancedMesh ? m.count : 1
    for (let i = 0; i < n; i++) {
      if (m.isInstancedMesh) m.getMatrixAt(i, m4); else m4.identity()
      m4.premultiply(m.matrixWorld)
      for (let k = 0; k < p.count; k++) pts.push(v.fromBufferAttribute(p, k).applyMatrix4(m4).clone())
    }
  }
  return pts
}
const caixa = g => { g.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g) }
const ponta = c => { // ponta do braço: centro da ponteira, em coordenadas do mundo
  c.grupo.updateMatrixWorld(true)
  return new THREE.Vector3(CANCELA.comprimento - 0.03, 0, 0).applyMatrix4(c.grupo.getObjectByName('braco').matrixWorld)
}
const lentes = c => [1, 2].map(i => c.grupo.getObjectByName('luz-' + i))
const acesas = c => lentes(c).map(m => m.material.emissiveIntensity > 0)

test('Estrutura: grupo "cancela" com braço, mecanismo e duas luzes; API {grupo, atualizar}', () => {
  const c = criarCancela()
  assert.ok(c.grupo.isGroup && c.grupo.name === 'cancela' && typeof c.atualizar === 'function')
  assert.deepEqual(Object.keys(c).sort(), ['atualizar', 'grupo'])
  assert.ok(c.grupo.getObjectByName('braco'))
  assert.equal(lentes(c).filter(Boolean).length, 2)
  c.grupo.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
})

test('Pivô em X −1,7 e Z 1,7 e eixo de rotação em Z', () => {
  const c = criarCancela(), b = c.grupo.getObjectByName('braco')
  assert.deepEqual([b.position.x, b.position.y, b.position.z], [-1.7, 1.0, 1.7])
  for (const a of [0, 0.3, 1]) { c.atualizar(a); assert.equal(b.rotation.x, 0); assert.equal(b.rotation.y, 0) }
  // a rotação mantém o braço no plano Z = 1,7 (nenhum vértice do braço sai de Z 1,66 a 1,74)
  for (const a of [0, 0.25, 0.5, 0.75, 1]) {
    c.atualizar(a)
    for (const p of vertices(b)) assert.ok(p.z > 1.66 && p.z < 1.74, `z ${p.z} em abertura ${a}`)
  }
})

test('Fechada (0): braço paralelo ao trilho, ao longo de +X, na altura do pivô, atravessando a estrada', () => {
  const c = criarCancela(); c.atualizar(0)
  const p = ponta(c)
  assert.ok(Math.abs(p.y - 1.0) < 1e-6 && Math.abs(p.z - 1.7) < 1e-6)
  assert.ok(Math.abs(p.x - (-1.7 + 2.2 - 0.03)) < 1e-6)
  const b = caixa(c.grupo.getObjectByName('braco'))
  assert.ok(b.max.x > 0.45 && b.min.x < -1.8)
  assert.ok(b.max.y - b.min.y < 0.2, 'fica baixo e reto') // altura do braço fechado (fino)
  assert.ok(Math.abs(c.grupo.getObjectByName('braco').rotation.z) < EPS)
})

test('Aberta (1): braço levantado até 80°, ponta a Y 3,17 e perto da vertical do pivô', () => {
  const c = criarCancela(); c.atualizar(1)
  const p = ponta(c), rel = p.clone().sub(new THREE.Vector3(-1.7, 1, 1.7))
  assert.ok(Math.abs(Math.atan2(rel.y, rel.x) - CANCELA.anguloAberta) < 1e-6)
  assert.ok(Math.abs(rel.length() - 2.17) < 1e-6)
  assert.ok(p.y > 3.1 && p.y < 3.2, `ponta ${p.y}`)
  assert.ok(Math.abs(p.x - (-1.7 + 2.17 * Math.cos(CANCELA.anguloAberta))) < 1e-6)
})

test('Intermediários: o ângulo é proporcional à abertura e a ponta sobe sem pular', () => {
  const c = criarCancela(), b = c.grupo.getObjectByName('braco')
  let yAnt = -Infinity
  for (let a = 0; a <= 1.0001; a += 0.05) {
    c.atualizar(a)
    assert.ok(Math.abs(b.rotation.z - Math.min(1, a) * CANCELA.anguloAberta) < 1e-9)
    const y = ponta(c).y; assert.ok(y >= yAnt - 1e-9); yAnt = y
  }
  c.atualizar(0.5); assert.ok(Math.abs(b.rotation.z - 40 * Math.PI / 180) < 1e-9)
  c.atualizar(0.5); const p1 = ponta(c).clone(); c.atualizar(0.5); assert.ok(p1.equals(ponta(c))) // repetir não muda nada
})

test('Extremos e valores inválidos: fora de [0,1] é limitado; valores não finitos (NaN, Infinity, texto, undefined) valem 0 (fechada)', () => {
  const c = criarCancela(), b = c.grupo.getObjectByName('braco')
  for (const [v, esp] of [[-3, 0], [-0.0001, 0], [1.0001, 1], [99, 1], [Infinity, 0], [-Infinity, 0], [NaN, 0], [undefined, 0], [null, 0], ['x', 0], [{}, 0]]) {
    c.atualizar(1); c.atualizar(v)
    assert.ok(Math.abs(b.rotation.z - esp * CANCELA.anguloAberta) < 1e-9, String(v))
  }
  assert.equal(c.atualizar(0.4), 0.4)
  assert.equal(c.atualizar(7), 1)
})

test('Mantém livre |Z| < 1,2 e o corredor da via em qualquer abertura, vértice a vértice', () => {
  const c = criarCancela()
  for (let a = 0; a <= 1.0001; a += 0.05) {
    c.atualizar(a)
    for (const p of vertices(c.grupo)) assert.ok(p.z >= 1.2 && p.z >= 1.45 - 1e-6, `z ${p.z} em abertura ${a}`)
  }
  const livre = new THREE.Box3(new THREE.Vector3(-6, 0, -1.2), new THREE.Vector3(6, 2.65, 1.2))
  for (const a of [0, 0.5, 1]) { c.atualizar(a); assert.ok(!caixa(c.grupo).intersectsBox(livre)) }
})

test('Medidas do conjunto: X −2,05 a 0,5, Z 1,67 a 2,4, Y de 0 a 3,18, sem NaN', () => {
  const c = criarCancela()
  for (const a of [0, 0.5, 1]) {
    c.atualizar(a)
    const b = caixa(c.grupo)
    assert.ok(b.min.x >= -2.1 && b.max.x <= 0.51 && b.min.z >= 1.66 && b.max.z <= 2.41 && b.min.y >= -EPS && b.max.y <= 3.2)
    for (const v of [...b.min.toArray(), ...b.max.toArray()]) assert.ok(Number.isFinite(v))
  }
  c.atualizar(0); assert.ok(caixa(c.grupo).max.y < 1.75) // fechada, a peça mais alta é a cabeça das luzes
})

test('Braço listrado: listras vermelhas e brancas alternadas, 8 segmentos', () => {
  const c = criarCancela(), inst = malhas(c.grupo.getObjectByName('braco'))[0], cor = new THREE.Color(), lista = []
  for (let i = 0; i < 8; i++) { inst.getColorAt(i, cor); lista.push(cor.getHex()) }
  assert.deepEqual(lista, [0xd32f2f, 0xf1eee6, 0xd32f2f, 0xf1eee6, 0xd32f2f, 0xf1eee6, 0xd32f2f, 0xf1eee6])
})

test('Luzes: apagadas com a cancela aberta, acesas ao fechar e alternadas com o tempo; sem luzes dinâmicas', () => {
  const c = criarCancela()
  assert.deepEqual(acesas(c), [false, false]) // começa aberta
  for (const a of [0, 0.3, 0.99]) { c.atualizar(a); assert.deepEqual(acesas(c), [true, true], `abertura ${a} sem tempo: as duas acesas`) }
  c.atualizar(1); assert.deepEqual(acesas(c), [false, false])
  c.atualizar(0, 0.1); assert.deepEqual(acesas(c), [true, false])
  c.atualizar(0, 0.6); assert.deepEqual(acesas(c), [false, true])
  c.atualizar(0.5, 1.2); assert.deepEqual(acesas(c), [true, false])
  c.atualizar(1, 0.1); assert.deepEqual(acesas(c), [false, false]) // aberta: nunca acesas
  // cor viva quando acesa e escura quando apagada
  c.atualizar(0); assert.ok(lentes(c)[0].material.color.r > lentes(c)[0].material.userData.apagada.r)
  c.grupo.traverse(o => assert.ok(!o.isLight))
})

test('Poucas chamadas de desenho (≤ 15), opaco, sem textura', () => {
  const c = criarCancela(), ms = malhas(c.grupo)
  assert.ok(ms.length <= 15 && ms.length >= 4, `${ms.length}`)
  for (const m of ms) { assert.equal(m.material.transparent, false); assert.equal(m.material.opacity, 1); assert.equal(m.material.map, null) }
})

test('Sem alocações em atualizar: mesmos objetos, materiais e arrays depois de 20 000 chamadas', () => {
  const c = criarCancela(), antes = [], mats = new Set()
  c.grupo.traverse(o => { antes.push(o); if (o.isMesh) mats.add(o.material) })
  const arr = malhas(c.grupo).map(m => m.instanceMatrix?.array)
  for (let i = 0; i < 20000; i++) c.atualizar((i % 11) / 10, i * 0.013)
  const depois = []; c.grupo.traverse(o => depois.push(o))
  assert.deepEqual(depois, antes)
  for (const m of malhas(c.grupo)) assert.ok(mats.has(m.material))
  assert.deepEqual(malhas(c.grupo).map(m => m.instanceMatrix?.array), arr)
})

test('Duas cancelas são independentes e espelháveis (giro de 180° leva a peça ao outro lado sem invadir |Z| < 1,2)', () => {
  const a = criarCancela(), b = criarCancela()
  a.atualizar(0); b.atualizar(1)
  assert.notEqual(a.grupo.getObjectByName('braco').rotation.z, b.grupo.getObjectByName('braco').rotation.z)
  assert.deepEqual(acesas(a), [true, true]); assert.deepEqual(acesas(b), [false, false])
  b.grupo.rotation.y = Math.PI; b.atualizar(0)
  for (const p of vertices(b.grupo)) assert.ok(p.z <= -1.2 + 1e-6, `z ${p.z}`)
})
