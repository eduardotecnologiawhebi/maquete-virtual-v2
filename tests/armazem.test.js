import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarArmazem, ARMAZEM, CORES } from '../src/armazem.js'

const EPS = 1e-6
const caixa = o => { let r = o; while (r.parent) r = r.parent; r.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o) }
const malhas = g => { const r = []; g.traverse(o => { if (o.isMesh) r.push(o) }); return r }
const sub = (g, n) => g.getObjectByName(n)
const girado = turnos => { const g = criarArmazem(); g.rotation.y = turnos * Math.PI / 2; return g }

test('Estrutura: grupo "armazem" com predio, telhado, doca e carga', () => {
  const g = criarArmazem()
  assert.ok(g.isGroup && g.name === 'armazem')
  assert.deepEqual(g.children.map(c => c.name), ['predio', 'telhado', 'doca', 'carga'])
  g.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
})

test('Limites sem giro: X ±4, Z ±1,8 (doca inclusa) e altura até 3,5, apoiado em Y 0', () => {
  const b = caixa(criarArmazem())
  assert.ok(b.min.x >= -4 - EPS && b.max.x <= 4 + EPS, `x ${b.min.x}..${b.max.x}`)
  assert.ok(b.min.z >= -1.8 - EPS && b.max.z <= 1.8 + EPS, `z ${b.min.z}..${b.max.z}`)
  assert.ok(b.min.y >= -EPS && b.max.y <= 3.5 + EPS, `y ${b.min.y}..${b.max.y}`)
  // aproveita bem a área: não é um modelo pequeno demais
  assert.ok(b.max.x - b.min.x > 7.8 && b.max.z - b.min.z > 3.5 && b.max.y > 3.3)
  assert.ok(Math.abs(b.min.x + b.max.x) < 0.02)
})

test('Limites após giro de 90°, 180° e 270°: os eixos trocam e nada passa de X ±1,8 / Z ±4', () => {
  for (const turnos of [1, 3]) {
    const b = caixa(girado(turnos))
    assert.ok(b.min.x >= -1.8 - EPS && b.max.x <= 1.8 + EPS, `x ${b.min.x}..${b.max.x}`)
    assert.ok(b.min.z >= -4 - EPS && b.max.z <= 4 + EPS, `z ${b.min.z}..${b.max.z}`)
    assert.ok(b.min.y >= -EPS && b.max.y <= 3.5 + EPS)
  }
  const b2 = caixa(girado(2))
  assert.ok(b2.min.x >= -4 - EPS && b2.max.x <= 4 + EPS && b2.min.z >= -1.8 - EPS && b2.max.z <= 1.8 + EPS)
})

test('A doca fica no lado +Z e acompanha o giro: +Z leva a +X (90°), −Z a −X (270°)', () => {
  const doca = g => caixa(sub(g, 'doca'))
  const predio = g => caixa(sub(g, 'predio'))
  const d0 = doca(criarArmazem()), p0 = predio(criarArmazem())
  assert.ok(d0.max.z <= 1.8 + EPS && d0.max.z > 1.79 && d0.min.z >= 0.94, `doca z ${d0.min.z}..${d0.max.z}`)
  assert.ok(d0.min.z > p0.min.z && (d0.min.z + d0.max.z) / 2 > 0.5) // fica do lado +Z
  assert.ok(d0.max.x <= 4 + EPS && d0.min.x >= -4 - EPS)
  // após 90°: doca em +X, de X 0,95 a 1,8, dentro de ±1,8 e de Z ±4
  const d1 = doca(girado(1))
  assert.ok(d1.max.x <= 1.8 + EPS && d1.max.x > 1.79 && d1.min.x >= 0.94, `doca x ${d1.min.x}..${d1.max.x}`)
  assert.ok(d1.min.z >= -4 - EPS && d1.max.z <= 4 + EPS)
  // após 270°: doca em −X
  const d3 = doca(girado(3))
  assert.ok(d3.min.x >= -1.8 - EPS && d3.min.x < -1.79 && d3.max.x <= -0.94)
  // após 180°: doca em −Z
  const d2 = doca(girado(2))
  assert.ok(d2.min.z >= -1.8 - EPS && d2.min.z < -1.79)
})

test('Cada grupo respeita os limites, e a doca fica em Y 0 a 0,55 com a marquise até 2,43', () => {
  for (const n of ['predio', 'telhado', 'doca', 'carga']) {
    const b = caixa(sub(criarArmazem(), n))
    assert.ok(Math.abs(b.min.x) <= 4 + EPS && Math.abs(b.max.x) <= 4 + EPS && b.min.z >= -1.8 - EPS && b.max.z <= 1.8 + EPS && b.min.y >= -EPS && b.max.y <= 3.5 + EPS, n)
  }
  const d = caixa(sub(criarArmazem(), 'doca'))
  assert.ok(d.max.y > 2.3 && d.max.y < 2.5)
  const c = caixa(sub(criarArmazem(), 'carga'))
  assert.ok(Math.abs(c.min.y - ARMAZEM.doca.topo) < 1e-3, `carga apoiada em ${c.min.y}`) // caixotes e barris em cima da doca
  assert.ok(c.min.z >= ARMAZEM.doca.z0 && c.max.z <= ARMAZEM.doca.z1) // dentro da área da doca
  assert.ok(c.max.y < 2.4)
})

test('O telhado cobre o prédio por cima (acima de 2,39) e o topo mais alto é o lanternim', () => {
  const t = caixa(sub(criarArmazem(), 'telhado')), p = caixa(sub(criarArmazem(), 'predio'))
  assert.ok(t.min.y >= 2.39 && t.max.y <= 3.5 + EPS && t.max.y > 3.4)
  assert.ok(Math.abs(p.max.y - ARMAZEM.corpo.parede) < 1e-6)
  assert.ok(t.max.x >= p.max.x - 0.01 && t.min.x <= p.min.x + 0.01)
})

test('Vértice a vértice: nada passa dos limites, antes e depois do giro', () => {
  for (const turnos of [0, 1]) {
    const g = girado(turnos); g.updateMatrixWorld(true)
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3()
    const lx = turnos ? 1.8 : 4, lz = turnos ? 4 : 1.8
    for (const m of malhas(g)) {
      const p = m.geometry.attributes.position
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, m4); m4.premultiply(m.matrixWorld)
        for (let k = 0; k < p.count; k++) {
          v.fromBufferAttribute(p, k).applyMatrix4(m4)
          assert.ok(Math.abs(v.x) <= lx + 1e-5 && Math.abs(v.z) <= lz + 1e-5 && v.y >= -1e-5 && v.y <= 3.5 + 1e-5, `giro ${turnos} em ${v.toArray()}`)
        }
      }
    }
  }
})

test('Sem textos nem marcas: sem textura, sem sprites, sem planos de rótulo, só materiais opacos', () => {
  const g = criarArmazem()
  for (const m of malhas(g)) {
    assert.equal(m.material.map, null)
    assert.equal(m.material.transparent, false); assert.equal(m.material.opacity, 1)
    assert.ok(m.isInstancedMesh && m.geometry.type !== 'PlaneGeometry')
  }
  g.traverse(o => assert.ok(!o.isSprite))
})

test('Tem tijolo (várias cores de tijolo), telhado, vidro, portas e madeira nas cores próprias', () => {
  const cores = new Set(), c = new THREE.Color()
  for (const m of malhas(criarArmazem())) for (let i = 0; i < m.count; i++) { m.getColorAt(i, c); cores.add(c.getHex()) }
  for (const t of CORES.tijolo) assert.ok(cores.has(t))
  for (const t of [CORES.telha, CORES.vidro, CORES.porta, CORES.vao, CORES.plinto, CORES.concreto, ...CORES.madeira, ...CORES.barril]) assert.ok(cores.has(t), t.toString(16))
})

test('Três portas de correr voltadas para a doca, em X −2,4, 0 e 2,4', () => {
  const g = criarArmazem(), m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), c = new THREE.Color()
  const portas = []
  for (const m of malhas(sub(g, 'predio'))) for (let i = 0; i < m.count; i++) {
    m.getColorAt(i, c); if (c.getHex() !== CORES.vao) continue
    m.getMatrixAt(i, m4); pos.setFromMatrixPosition(m4); portas.push(+pos.x.toFixed(3))
  }
  assert.deepEqual(portas.sort((a, b) => a - b), [-2.4, 0, 2.4])
})

test('Poucas chamadas de desenho (≤ 15), sem NaN, determinístico e independente entre criações', () => {
  const g = criarArmazem()
  assert.ok(malhas(g).length <= 15, `${malhas(g).length}`)
  const ok = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true }
  for (const m of malhas(g)) assert.ok(ok(m.geometry.attributes.position.array) && ok(m.instanceMatrix.array) && ok(m.instanceColor.array))
  const a = criarArmazem(), b = criarArmazem(); a.position.set(5, 0, 5)
  assert.deepEqual(caixa(b).min.toArray(), caixa(criarArmazem()).min.toArray())
  const ma = malhas(criarArmazem()), mb = malhas(criarArmazem())
  assert.deepEqual(ma.map(m => Array.from(m.instanceMatrix.array)), mb.map(m => Array.from(m.instanceMatrix.array)))
})
