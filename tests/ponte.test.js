import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarPonte, PONTE, CORES } from '../src/ponte.js'

const ponte = criarPonte()
ponte.updateMatrixWorld(true)
const meshes = []
ponte.traverse(o => { if (o.isMesh) meshes.push(o) })
const caixa = o => new THREE.Box3().setFromObject(o)
const EPS = 1e-6
const grupo = nome => ponte.getObjectByName(nome)

// todos os vértices (instâncias aplicadas) de um grupo
function vertices(raiz) {
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), pts = []
  raiz.traverse(m => {
    if (!m.isInstancedMesh) return
    const p = m.geometry.attributes.position
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, m4); for (let k = 0; k < p.count; k++) pts.push(v.fromBufferAttribute(p, k).applyMatrix4(m4).clone()) }
  })
  return pts
}

test('Estrutura: grupo "ponte" com tabuleiro, treliças e pilares e nada mais', () => {
  assert.ok(ponte.isGroup && ponte.name === 'ponte')
  assert.deepEqual(ponte.children.map(c => c.name), ['tabuleiro', 'trelicas', 'pilares'])
  assert.ok(ponte.position.equals(new THREE.Vector3()) && ponte.scale.equals(new THREE.Vector3(1, 1, 1)))
  ponte.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
})

test('Medidas: comprimento 12 em X (±6), largura até 4 em Z, de Y −3 até um pouco acima de 3', () => {
  const b = caixa(ponte), t = b.getSize(new THREE.Vector3())
  assert.ok(b.min.x >= -6 - EPS && b.max.x <= 6 + EPS, `x ${b.min.x}..${b.max.x}`)
  assert.ok(t.x > 11.95, `comprimento ${t.x}`)
  assert.ok(t.z <= 4 + EPS && t.z > 3.5, `largura ${t.z}`)
  assert.ok(b.min.z >= -2 && b.max.z <= 2)
  assert.ok(Math.abs(b.min.y + 3) < 1e-6, `fundo ${b.min.y}`)
  assert.ok(b.max.y > 2.9 && b.max.y < 3.2, `topo ${b.max.y}`)
  assert.equal(PONTE.comprimento, 12)
})

test('O tabuleiro fica abaixo de Y 0 (topo em −0,01) e os pilares descem até Y −3 sem passar disso', () => {
  const tab = caixa(grupo('tabuleiro'))
  assert.ok(tab.max.y <= -0.01 + EPS && tab.max.y > -0.02, `topo do tabuleiro ${tab.max.y}`)
  assert.ok(Math.abs(tab.max.y - PONTE.topoTabuleiro) < 1e-6)
  assert.ok(tab.min.y < -0.8)
  const pil = caixa(grupo('pilares'))
  assert.ok(Math.abs(pil.min.y - PONTE.fundo) < 1e-6 && pil.max.y <= tab.min.y + 0.02, `pilares ${pil.min.y}..${pil.max.y}`)
  // a laje do tabuleiro cobre a largura da via (±1,6) e os 12 de comprimento
  assert.ok(tab.max.x >= 5.99 && tab.min.x <= -5.99 && tab.max.z >= 1.5 && tab.min.z <= -1.5)
  // nenhuma peça do tabuleiro ou das treliças passa de 0 a não ser dentro das treliças
  for (const p of vertices(grupo('tabuleiro'))) assert.ok(p.y <= 0 + 1e-6)
})

test('Os trilhos (Y 0,18) ficam livres: nada do tabuleiro, dos pilares ou das treliças ocupa Z ±1 acima de Y 0', () => {
  for (const g of ['tabuleiro', 'trelicas', 'pilares']) for (const p of vertices(grupo(g))) {
    if (Math.abs(p.z) < 1 - 1e-9) assert.ok(p.y <= 1e-6, `${g} em y ${p.y}, z ${p.z}`)
  }
})

// ---------- Passagem livre, como no túnel ----------
const raycaster = new THREE.Raycaster()
const alturas = [0.01, 0.18, 0.5, 0.9, 1.3, 1.7, 2.1, 2.4, 2.65]
const larguras = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]

test('Raios no sentido de X, nos dois sentidos, atravessam de ponta a ponta sem tocar em nada', () => {
  let n = 0
  for (const dir of [1, -1]) for (const y of alturas) for (const z of larguras) {
    raycaster.set(new THREE.Vector3(-dir * 20, y, z), new THREE.Vector3(dir, 0, 0)); raycaster.far = 40
    const h = raycaster.intersectObject(ponte, true)
    assert.equal(h.length, 0, `dir ${dir} y ${y} z ${z} bateu em ${h[0]?.object.parent.name} x=${h[0]?.point.x.toFixed(2)}`)
    n++
  }
  assert.equal(n, 2 * alturas.length * larguras.length)
})

test('Raios levemente inclinados dentro da passagem, nos dois sentidos, também não batem em nada', () => {
  for (const dir of [1, -1]) for (const y of [0.3, 1.2, 2.2]) for (const z of [-0.9, 0, 0.9]) {
    const de = new THREE.Vector3(-dir * 6, y, z), para = new THREE.Vector3(dir * 6, y + 0.3, -z * 0.5 + 0.1)
    raycaster.set(de, para.clone().sub(de).normalize()); raycaster.far = de.distanceTo(para)
    assert.equal(raycaster.intersectObject(ponte, true).length, 0, `${dir} ${y} ${z}`)
  }
})

test('Raios verticais de cima para baixo na faixa Z ±1 só acertam o tabuleiro (em −0,01) abaixo da altura livre', () => {
  for (const x of [-5.9, -4.4, -2.1, 0, 2.7, 4.4, 5.9]) for (const z of [-0.9, -0.3, 0.4, 0.95]) {
    raycaster.set(new THREE.Vector3(x, 8, z), new THREE.Vector3(0, -1, 0)); raycaster.far = 20
    // as travessas de topo (Y ≥ 2,84) cruzam o vão por cima da altura livre; só contam os acertos abaixo de 2,65
    const h = raycaster.intersectObject(ponte, true).filter(x => x.point.y < 2.65)
    assert.ok(h.length > 0, 'tem tabuleiro')
    assert.ok(Math.abs(h[0].point.y + 0.01) < 1e-6, `primeiro acerto em y ${h[0].point.y}`)
    assert.equal(h[0].object.parent.name, 'tabuleiro')
  }
})

test('Nenhum triângulo nem instância invade o volume livre (X±6, Z±1, Y 0–2,65)', () => {
  const livre = new THREE.Box3(new THREE.Vector3(-6, 0, -1), new THREE.Vector3(6, 2.65, 1))
  const mat = new THREE.Matrix4(), b = new THREE.Box3()
  for (const m of meshes) {
    assert.ok(m.isInstancedMesh)
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mat); b.copy(m.geometry.boundingBox).applyMatrix4(mat)
      // o friso de borda toca Y 0, mas em Z ±1,55: só vale a interseção real com o volume
      assert.ok(!b.intersectsBox(livre) || b.max.y <= 1e-6 + 0.0, `${m.parent.name} instância ${i} ${b.min.toArray()} ${b.max.toArray()}`)
    }
  }
  // varredura de vértices: nenhum vértice dentro do volume (com folga 1e-6)
  const dentro = new THREE.Box3(new THREE.Vector3(-6, 1e-6, -1 + 1e-6), new THREE.Vector3(6, 2.65, 1 - 1e-6))
  for (const g of ponte.children) for (const p of vertices(g)) assert.ok(!dentro.containsPoint(p), `${g.name} vértice ${p.toArray()}`)
})

test('Acima de Y 2,65 há travessas de topo, mas nada abaixo dessa altura cruza o espaço entre as treliças', () => {
  const tr = grupo('trelicas'), mat = new THREE.Matrix4(), b = new THREE.Box3()
  let cruzam = 0
  for (const m of tr.children) for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, mat); b.copy(m.geometry.boundingBox).applyMatrix4(mat)
    if (b.min.z < -1.2 && b.max.z > 1.2) { cruzam++; assert.ok(b.min.y >= 2.65 - 1e-6, `travessa em y ${b.min.y}`) }
  }
  assert.ok(cruzam >= 7 + 14, `travessas e contraventamento de topo: ${cruzam}`)
})

test('Simetria: a ponte é simétrica em Z e em X (caixas dos grupos espelhadas)', () => {
  for (const g of ponte.children) { const b = caixa(g); assert.ok(Math.abs(b.min.x + b.max.x) < 1e-6 && Math.abs(b.min.z + b.max.z) < 1e-6, g.name) }
})

test('Poucas chamadas de desenho (≤ 15), instanciadas, opacas, sem textura', () => {
  assert.ok(meshes.length <= 15 && meshes.length >= 3, `${meshes.length}`)
  for (const m of meshes) {
    assert.ok(m.isInstancedMesh && m.material.isMeshStandardMaterial)
    assert.equal(m.material.transparent, false); assert.equal(m.material.opacity, 1); assert.equal(m.material.map, null)
  }
})

test('Sem NaN em geometrias, instâncias, matrizes e caixas; cores próprias presentes', () => {
  const ok = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true }
  const c = new THREE.Color(), cores = new Set()
  for (const m of meshes) {
    assert.ok(ok(m.geometry.attributes.position.array) && ok(m.instanceMatrix.array) && ok(m.instanceColor.array))
    for (let i = 0; i < m.count; i++) { m.getColorAt(i, c); cores.add(c.getHex()) }
  }
  const b = caixa(ponte); assert.ok(ok(b.min.toArray()) && ok(b.max.toArray()))
  for (const hex of [CORES.aco, CORES.acoEscuro, CORES.concreto]) assert.ok(cores.has(hex))
})

test('Determinismo e independência: duas criações são iguais, e mover uma não move a outra', () => {
  const a = criarPonte(), b = criarPonte(); a.position.set(9, 0, 3); a.rotation.y = 1
  assert.deepEqual(caixa(b).min.toArray(), caixa(criarPonte()).min.toArray())
  assert.deepEqual(caixa(b).max.toArray(), caixa(criarPonte()).max.toArray())
})

test('Girada 90° a passagem livre também fica livre (ponte ao longo de Z)', () => {
  const g = criarPonte(); g.rotation.y = Math.PI / 2; g.updateMatrixWorld(true)
  for (const dir of [1, -1]) for (const y of alturas) for (const x of larguras) {
    raycaster.set(new THREE.Vector3(x, y, -dir * 20), new THREE.Vector3(0, 0, dir)); raycaster.far = 40
    assert.equal(raycaster.intersectObject(g, true).length, 0)
  }
})

test('Dados de recorte do terreno: retângulo cobre o tabuleiro e a profundidade alcança as sapatas', () => {
  const b = caixa(ponte)
  assert.ok(PONTE.recorte.x >= b.max.x - 0.01 && PONTE.recorte.z >= 1.67 && PONTE.recorte.profundidade <= b.min.y + 1e-6)
})
