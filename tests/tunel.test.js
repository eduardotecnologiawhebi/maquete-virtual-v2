import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarTunel, TUNEL } from '../src/tunel.js'

const tunel = criarTunel()
tunel.updateMatrixWorld(true)
const exterior = tunel.getObjectByName('exterior')
const interior = tunel.getObjectByName('interior')
const caixa = o => new THREE.Box3().setFromObject(o)
const meshes = []
tunel.traverse(o => { if (o.isMesh) meshes.push(o) })
const EPS = 1e-6

test('O grupo tem exatamente os subgrupos exterior e interior, sem transformação', () => {
  assert.ok(tunel.isGroup)
  assert.deepEqual(tunel.children.map(c => c.name), ['exterior', 'interior'])
  assert.ok(exterior.isGroup && interior.isGroup)
  assert.ok(tunel.position.equals(new THREE.Vector3()))
  assert.ok(tunel.scale.equals(new THREE.Vector3(1, 1, 1)))
  assert.equal(tunel.rotation.x + tunel.rotation.y + tunel.rotation.z, 0)
  assert.ok(exterior.children.length > 0 && interior.children.length > 0)
})

test('As dimensões cabem em X ±6, Z ±4, Y 0 a 6,5 e o comprimento é 12', () => {
  const b = caixa(tunel)
  assert.ok(b.min.x >= -6 - EPS && b.max.x <= 6 + EPS, `x ${b.min.x}..${b.max.x}`)
  assert.ok(b.min.z >= -4 - EPS && b.max.z <= 4 + EPS, `z ${b.min.z}..${b.max.z}`)
  assert.ok(b.min.y >= -EPS && b.max.y <= 6.5 + EPS, `y ${b.min.y}..${b.max.y}`)
  assert.ok(b.max.x - b.min.x > 11.9, 'comprimento perto de 12')
  assert.ok(b.max.z - b.min.z > 7.5, 'largura perto de 8')
  assert.ok(b.max.y > 5, 'montanha alta o bastante')
  assert.equal(TUNEL.comprimento, 12)
})

test('O interior fica dentro do túnel e o exterior contém monte, vegetação e fachadas', () => {
  const i = caixa(interior)
  assert.ok(i.min.x >= -5.7 && i.max.x <= 5.7 && Math.abs(i.min.z) <= 1.31 && i.max.z <= 1.31 && i.max.y <= 3.55, JSON.stringify(i))
  const nomes = exterior.children.map(c => c.name)
  for (const n of ['monte', 'bocas', 'pinheiros', 'copas-e-arbustos']) assert.ok(nomes.includes(n), n)
  assert.deepEqual(interior.children.map(c => c.name).sort(), ['forro', 'nervuras'])
})

test('Não há valores inválidos (NaN/Infinity) em geometrias, instâncias e cores', () => {
  const finito = arr => { for (let k = 0; k < arr.length; k++) if (!Number.isFinite(arr[k])) return false; return true }
  for (const m of meshes) {
    for (const nome of Object.keys(m.geometry.attributes)) assert.ok(finito(m.geometry.attributes[nome].array), `${m.name}.${nome}`)
    if (m.isInstancedMesh) {
      assert.ok(finito(m.instanceMatrix.array), m.name + ' matrizes')
      if (m.instanceColor) assert.ok(finito(m.instanceColor.array), m.name + ' cores')
    }
    const b = m.geometry.boundingBox
    assert.ok(b && Number.isFinite(b.min.x) && Number.isFinite(b.max.y), m.name)
  }
})

test('Poucas chamadas de desenho, materiais padrão e sombras', () => {
  assert.ok(meshes.length <= 9, `${meshes.length} malhas`)
  for (const m of meshes) assert.ok(m.material.isMeshStandardMaterial, m.name)
  const instanciadas = meshes.filter(m => m.isInstancedMesh)
  assert.ok(instanciadas.length >= 4)
  assert.ok(meshes.find(m => m.name === 'monte').castShadow && meshes.find(m => m.name === 'monte').receiveShadow)
  assert.ok(meshes.find(m => m.name === 'forro').receiveShadow)
})

test('O módulo não cria luzes, câmeras nem animações', () => {
  tunel.traverse(o => { assert.ok(!o.isLight && !o.isCamera && !o.isSprite && !o.isLine && !o.isPoints, o.type) })
  assert.deepEqual(tunel.animations, [])
})

test('Mesmo resultado a cada chamada (semente fixa)', () => {
  const resumo = g => {
    let soma = 0, n = 0
    g.traverse(o => {
      if (!o.isMesh) return
      for (const v of o.geometry.attributes.position.array) soma += v
      if (o.isInstancedMesh) for (const v of o.instanceMatrix.array) soma += v
      if (o.instanceColor) for (const v of o.instanceColor.array) soma += v
      n++
    })
    return [soma, n]
  }
  assert.deepEqual(resumo(criarTunel()), resumo(tunel))
})

// ---------- Passagem livre ----------
const raycaster = new THREE.Raycaster()
const alturas = [0.01, 0.18, 0.5, 0.9, 1.3, 1.7, 2.1, 2.4, 2.65]
const larguras = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]

test('Raios no sentido de X, nos dois sentidos, atravessam de ponta a ponta sem tocar em nada', () => {
  let testados = 0
  for (const dir of [1, -1]) for (const y of alturas) for (const z of larguras) {
    raycaster.set(new THREE.Vector3(-dir * 20, y, z), new THREE.Vector3(dir, 0, 0))
    raycaster.far = 40
    const hits = raycaster.intersectObject(tunel, true)
    assert.equal(hits.length, 0, `dir ${dir} y ${y} z ${z} bateu em ${hits[0]?.object.name} x=${hits[0]?.point.x.toFixed(2)}`)
    testados++
  }
  assert.equal(testados, 2 * alturas.length * larguras.length)
})

test('Raios levemente inclinados dentro da passagem também não batem em nada', () => {
  for (const dir of [1, -1]) for (const y of [0.3, 1.2, 2.2]) for (const z of [-0.8, 0, 0.8]) {
    // sai de dentro de uma boca e anda até a outra com pequena variação de altura e lado
    const de = new THREE.Vector3(-dir * 6, y, z), para = new THREE.Vector3(dir * 6, y + 0.3, z * -0.5 + 0.1)
    raycaster.set(de, para.clone().sub(de).normalize())
    raycaster.far = de.distanceTo(para)
    assert.equal(raycaster.intersectObject(tunel, true).length, 0, `${dir} ${y} ${z}`)
  }
})

test('Nenhum triângulo nem instância invade o volume livre (X±6, Z±1, Y 0–2,65)', () => {
  const livre = new THREE.Box3(new THREE.Vector3(-6, 0, -1), new THREE.Vector3(6, 2.65, 1))
  const caixaTri = new THREE.Box3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3()
  for (const m of meshes) {
    if (m.isInstancedMesh) {
      const g = m.geometry.boundingBox, mat = new THREE.Matrix4(), b = new THREE.Box3()
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, mat); b.copy(g).applyMatrix4(mat)
        assert.ok(!b.intersectsBox(livre), `${m.name} instância ${i}`)
      }
    } else {
      const p = m.geometry.attributes.position
      for (let i = 0; i < p.count; i += 3) {
        va.fromBufferAttribute(p, i); vb.fromBufferAttribute(p, i + 1); vc.fromBufferAttribute(p, i + 2)
        caixaTri.makeEmpty().expandByPoint(va).expandByPoint(vb).expandByPoint(vc)
        assert.ok(!caixaTri.intersectsBox(livre), `${m.name} triângulo ${i / 3}`)
      }
    }
  }
})

test('Nada cobre o chão na faixa dos trilhos (Z ±1,2, até Y 0,18)', () => {
  const faixa = new THREE.Box3(new THREE.Vector3(-6, -1, -1.2), new THREE.Vector3(6, 0.18, 1.2))
  const mat = new THREE.Matrix4(), b = new THREE.Box3(), t = new THREE.Box3(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (const m of meshes) {
    if (m.isInstancedMesh) {
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mat); b.copy(m.geometry.boundingBox).applyMatrix4(mat); assert.ok(!b.intersectsBox(faixa), `${m.name} ${i}`) }
    } else {
      const p = m.geometry.attributes.position
      for (let i = 0; i < p.count; i += 3) {
        v.forEach((vec, k) => vec.fromBufferAttribute(p, i + k))
        t.makeEmpty().expandByPoint(v[0]).expandByPoint(v[1]).expandByPoint(v[2])
        assert.ok(!t.intersectsBox(faixa), `${m.name} triângulo ${i / 3}`)
      }
    }
  }
})

// ---------- O que precisa estar fechado e voltado para o lado certo ----------
test('A montanha fecha as laterais: raios de fora para dentro batem no monte ou na fachada', () => {
  for (const dir of [1, -1]) for (const z of [-3.5, -2.8, 2.8, 3.5]) {
    raycaster.set(new THREE.Vector3(-dir * 20, 0.5, z), new THREE.Vector3(dir, 0, 0)); raycaster.far = 40
    const h = raycaster.intersectObject(tunel, true)
    assert.ok(h.length > 0, `z ${z}`)
  }
  // da lateral para o centro, em baixa altura, o monte está no caminho
  for (const sz of [-1, 1]) {
    raycaster.set(new THREE.Vector3(0, 0.8, sz * 6), new THREE.Vector3(0, 0, -sz)); raycaster.far = 12
    assert.ok(raycaster.intersectObject(tunel, true).some(h => h.object.name === 'monte'))
  }
})

test('A fachada de cada boca está em X ±5,4 e voltada para fora', () => {
  for (const sx of [-1, 1]) {
    raycaster.set(new THREE.Vector3(sx * 20, 1, 2.6), new THREE.Vector3(-sx, 0, 0)); raycaster.far = 40
    const h = raycaster.intersectObject(tunel, true)[0]
    assert.ok(h, 'sem fachada')
    assert.equal(h.object.name, 'monte')
    assert.ok(Math.abs(Math.abs(h.point.x) - 5.4) < 1e-4, `x ${h.point.x}`)
    assert.ok(h.face.normal.x * sx > 0.99, 'normal para fora')
  }
})

test('O forro interno é visto de dentro (faces voltadas para o eixo) e tem o raio esperado', () => {
  const alvoForro = interior
  const direcoes = [[0, 0, 1], [0, 0, -1], [0, 1, 0]]
  for (const [y0, esperado] of [[0.6, 1.3], [1.5, 1.3]]) for (const sz of [1, -1]) {
    raycaster.set(new THREE.Vector3(0.7, y0, 0), new THREE.Vector3(0, 0, sz)); raycaster.far = 3
    const h = raycaster.intersectObject(alvoForro, true)[0]
    assert.ok(h, `lateral y ${y0}`)
    assert.ok(Math.abs(Math.abs(h.point.z) - esperado) < 0.09, `lateral ${h.point.z}`)
  }
  raycaster.set(new THREE.Vector3(0.7, 1, 0), new THREE.Vector3(0, 1, 0)); raycaster.far = 4
  const teto = raycaster.intersectObject(alvoForro, true)[0]
  assert.ok(teto && teto.point.y > 3.3 && teto.point.y < 3.55, `teto ${teto?.point.y}`)
  void direcoes
})

test('Vista de fora, o forro não aparece (só faces internas); a boca continua aberta', () => {
  // de cima, atravessando o monte, o primeiro objeto atingido não é o forro
  raycaster.set(new THREE.Vector3(1, 10, 0), new THREE.Vector3(0, -1, 0)); raycaster.far = 20
  const primeiro = raycaster.intersectObject(tunel, true)[0]
  assert.equal(primeiro.object.name === 'forro', false)
})

test('Vegetação: existe, fica sobre o monte e dentro dos limites', () => {
  const veg = ['pinheiros', 'copas-e-arbustos', 'troncos', 'rochas'].map(n => meshes.find(m => m.name === n))
  assert.ok(veg.every(Boolean))
  assert.ok(veg[0].count > 10 && veg[1].count > 20 && veg[2].count > 20)
  const mat = new THREE.Matrix4(), p = new THREE.Vector3()
  for (const m of veg) for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, mat); p.setFromMatrixPosition(mat)
    assert.ok(Math.abs(p.x) <= 6 && Math.abs(p.z) <= 4 && p.y >= -0.2 && p.y <= 6.5, `${m.name} ${i} ${p.toArray()}`)
  }
})
