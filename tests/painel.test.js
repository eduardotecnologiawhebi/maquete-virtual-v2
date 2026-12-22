import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarPainel, anguloPonteiro, LIMITES, CAMERA, VELOCIDADE_MAXIMA } from '../src/painel.js'

const caixa = o => { o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o) }
const malhas = g => { const r = []; g.traverse(o => { if (o.isMesh) r.push(o) }); return r }
const E = 1e-6


test('O painel cabe nos limites X −1,82..−1,67, Y 1,15..1,37 e Z ±0,40, nos três tipos e em todos os estados', () => {
  for (const t of [0, 1, 2]) {
    const p = criarPainel(t)
    for (const [v, f, r] of [[0, false, false], [20, true, false], [40, true, true], [-5, false, true], [999, true, false], [NaN, true, true]]) {
      p.atualizar(v, f, r)
      const b = caixa(p.grupo)
      assert.ok(b.min.x >= LIMITES.x[0] - E && b.max.x <= LIMITES.x[1] + E, `x ${b.min.x}..${b.max.x}`)
      assert.ok(b.min.y >= LIMITES.y[0] - E && b.max.y <= LIMITES.y[1] + E, `y ${b.min.y}..${b.max.y}`)
      assert.ok(b.min.z >= LIMITES.z[0] - E && b.max.z <= LIMITES.z[1] + E, `z ${b.min.z}..${b.max.z}`)
    }
  }
})

test('O painel fica à frente da câmera da cabine (X menor que −1,48), voltado para +X', () => {
  const b = caixa(criarPainel(0).grupo)
  assert.ok(b.max.x < CAMERA[0] - 0.1)
  assert.ok(b.min.y > 1.1 && b.max.y < CAMERA[1])
})

test('Poucas chamadas de desenho, materiais padrão e nada transparente', () => {
  for (const t of [0, 1, 2]) {
    const ms = malhas(criarPainel(t).grupo)
    assert.ok(ms.length <= 15, `${ms.length} malhas`)
    for (const m of ms) {
      assert.ok(m.material.isMeshStandardMaterial)
      assert.equal(m.material.transparent, false)
      assert.equal(m.material.opacity, 1)
      assert.equal(m.material.depthWrite, true)
      assert.equal(m.material.alphaTest, 0)
    }
  }
})

test('Os três tipos têm cores diferentes de friso (instâncias) e geometria compatível', () => {
  const cores = [0, 1, 2].map(t => {
    const m = malhas(criarPainel(t).grupo).find(x => x.isInstancedMesh)
    const c = new THREE.Color(); m.getColorAt(2, c); return c.getHex()
  })
  assert.equal(new Set(cores).size, 3)
})

test('Ângulo do ponteiro: extremos, meio, limites e valores inválidos', () => {
  const g = 135 * Math.PI / 180
  assert.ok(Math.abs(anguloPonteiro(0) + g) < E)
  assert.ok(Math.abs(anguloPonteiro(20)) < E)
  assert.ok(Math.abs(anguloPonteiro(40) - g) < E)
  assert.equal(anguloPonteiro(-10), anguloPonteiro(0))
  assert.equal(anguloPonteiro(400), anguloPonteiro(40))
  for (const v of [NaN, undefined, null, 'x', Infinity * 0]) assert.equal(anguloPonteiro(v), anguloPonteiro(0))
  assert.ok(Math.abs(anguloPonteiro(10) - (-g / 2)) < E)
  let anterior = -Infinity
  for (let v = 0; v <= 40; v += 0.5) { const a = anguloPonteiro(v); assert.ok(a >= anterior); anterior = a }
})

test('O ponteiro de velocidade gira conforme os km/h (rotação em X, sentido horário visto da câmera)', () => {
  const p = criarPainel(0), n = p.grupo.getObjectByName('ponteiro-velocidade')
  for (const v of [0, 5, 10, 20, 30, 40]) {
    p.atualizar(v, true, false)
    assert.ok(Math.abs(n.rotation.x + anguloPonteiro(v)) < E, `v ${v}`)
  }
  // 0 km/h aponta para baixo à esquerda da tela (+Z, −Y); 40 para baixo à direita (−Z, −Y); 20 para cima
  const aponta = (v) => { p.atualizar(v, false, false); n.updateMatrixWorld(true); return new THREE.Vector3(0, 1, 0).transformDirection(n.matrixWorld) }
  const a0 = aponta(0), a20 = aponta(20), a40 = aponta(40)
  assert.ok(a0.y < -0.6 && a0.z > 0.6 && Math.abs(a0.x) < 1e-9)
  assert.ok(a20.y > 0.99)
  assert.ok(a40.y < -0.6 && a40.z < -0.6)
  // acima do máximo e abaixo de zero ficam presos
  p.atualizar(500, false, false); assert.ok(Math.abs(n.rotation.x + anguloPonteiro(40)) < E)
  p.atualizar(-5, false, false); assert.ok(Math.abs(n.rotation.x + anguloPonteiro(0)) < E)
  p.atualizar(NaN, false, false); assert.ok(Math.abs(n.rotation.x + anguloPonteiro(0)) < E)
  assert.equal(VELOCIDADE_MAXIMA, 40)
})

test('O segundo mostrador sobe com a velocidade e nunca passa do fim do arco', () => {
  const p = criarPainel(2), n = p.grupo.getObjectByName('ponteiro-esforco')
  let anterior = -Infinity
  for (let v = 0; v <= 40; v += 4) { p.atualizar(v, false, false); const a = -n.rotation.x; assert.ok(a > anterior && a <= anguloPonteiro(40) + E); anterior = a }
})

test('Luzes: farol, ré e movimento acendem e apagam (emissivo) conforme o estado', () => {
  const p = criarPainel(1)
  const luz = n => p.grupo.getObjectByName(n).material
  p.atualizar(0, false, false)
  assert.deepEqual(['luz-farol', 'luz-re', 'luz-movimento'].map(n => luz(n).emissiveIntensity), [0, 0, 0])
  p.atualizar(10, true, false)
  assert.ok(luz('luz-farol').emissiveIntensity > 1 && luz('luz-re').emissiveIntensity === 0 && luz('luz-movimento').emissiveIntensity > 1)
  p.atualizar(10, false, true)
  assert.ok(luz('luz-farol').emissiveIntensity === 0 && luz('luz-re').emissiveIntensity > 1)
  p.atualizar(0.2, true, true) // quase parado: luz de movimento apagada
  assert.equal(luz('luz-movimento').emissiveIntensity, 0)
  // acesa e apagada têm cores diferentes
  p.atualizar(10, true, false); const ligada = luz('luz-farol').color.getHex()
  p.atualizar(10, false, false); assert.notEqual(luz('luz-farol').color.getHex(), ligada)
  // valores "truthy"/"falsy" comuns
  p.atualizar(10, 1, 0); assert.ok(luz('luz-farol').emissiveIntensity > 1)
  p.atualizar(10, undefined, undefined); assert.equal(luz('luz-farol').emissiveIntensity, 0)
})

test('Chaves mudam de posição com faróis e ré', () => {
  const p = criarPainel(0), f = p.grupo.getObjectByName('chave-farol'), s = p.grupo.getObjectByName('chave-sentido')
  p.atualizar(5, true, false); const a = [f.rotation.z, s.rotation.z]
  p.atualizar(5, false, true); const b = [f.rotation.z, s.rotation.z]
  assert.ok(a[0] > 0 && b[0] < 0 && a[1] > 0 && b[1] < 0)
})

test('Atualizar não cria nem remove malhas, materiais, geometrias nem filhos', () => {
  const p = criarPainel(0)
  const foto = () => {
    const ms = malhas(p.grupo)
    return { n: ms.length, mats: new Set(ms.map(m => m.material)).size, geos: new Set(ms.map(m => m.geometry)).size, filhos: (() => { let c = 0; p.grupo.traverse(() => c++); return c })() }
  }
  const antes = foto()
  for (let i = 0; i < 5000; i++) p.atualizar((i * 7) % 45 - 2, i % 3 === 0, i % 5 === 0)
  assert.deepEqual(foto(), antes)
})

test('Sem valores inválidos em geometrias, instâncias e transformações', () => {
  const p = criarPainel(2)
  p.atualizar(33, true, true)
  const ok = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true }
  for (const m of malhas(p.grupo)) {
    assert.ok(ok(m.geometry.attributes.position.array))
    if (m.isInstancedMesh) { assert.ok(ok(m.instanceMatrix.array)); assert.ok(ok(m.instanceColor.array)) }
  }
  p.grupo.updateMatrixWorld(true)
  p.grupo.traverse(o => assert.ok(ok(o.matrixWorld.elements)))
})

test('Sem luzes, câmeras, sprites, textos nem texturas', () => {
  const p = criarPainel(0)
  p.grupo.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
  for (const m of malhas(p.grupo)) assert.equal(m.material.map, null)
})

test('Dois painéis são independentes', () => {
  const a = criarPainel(0), b = criarPainel(0)
  a.atualizar(40, true, true); b.atualizar(0, false, false)
  assert.notEqual(a.grupo.getObjectByName('ponteiro-velocidade').rotation.x, b.grupo.getObjectByName('ponteiro-velocidade').rotation.x)
  assert.ok(a.grupo.getObjectByName('luz-farol').material !== b.grupo.getObjectByName('luz-farol').material)
})
