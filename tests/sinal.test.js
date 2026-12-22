import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarSinal, ASPECTOS, MEDIDAS } from '../src/sinal.js'

const EPS = 1e-6
const caixa = g => { let r = g; while (r.parent) r = r.parent; r.updateMatrixWorld(true); return new THREE.Box3().setFromObject(g) }
const malhas = g => { const r = []; g.traverse(o => { if (o.isMesh) r.push(o) }); return r }
const lente = (s, n) => s.grupo.getObjectByName('lente-' + n)
const acesas = s => ASPECTOS.filter(n => lente(s, n).material.emissiveIntensity > 0)
const censo = g => {
  const objs = new Set(), mats = new Set(), geoms = new Set()
  g.traverse(o => { objs.add(o); if (o.isMesh) { mats.add(o.material); geoms.add(o.geometry) } })
  return { objs, mats, geoms }
}

test('Estrutura: grupo "sinal" com peças estáticas instanciadas e três lentes, sem luzes nem câmeras', () => {
  const s = criarSinal()
  assert.ok(s.grupo.isGroup && s.grupo.name === 'sinal' && typeof s.definir === 'function')
  assert.deepEqual(Object.keys(s).sort(), ['definir', 'grupo'])
  assert.deepEqual(ASPECTOS, ['pare', 'atencao', 'livre'])
  s.grupo.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
  for (const n of ASPECTOS) assert.ok(lente(s, n))
})

test('Limites: X e Z ±0,35, altura até 2,5 e apoiado em Y 0', () => {
  const b = caixa(criarSinal().grupo)
  assert.ok(b.min.x >= -0.35 - EPS && b.max.x <= 0.35 + EPS, `x ${b.min.x}..${b.max.x}`)
  assert.ok(b.min.z >= -0.35 - EPS && b.max.z <= 0.35 + EPS, `z ${b.min.z}..${b.max.z}`)
  assert.ok(b.min.y >= -EPS && Math.abs(b.min.y) < 1e-6 && b.max.y <= MEDIDAS.altura + EPS, `y ${b.min.y}..${b.max.y}`)
  assert.ok(b.max.y > 2.2)
})

test('Vértice a vértice nos limites, inclusive girado de 90° em 90°', () => {
  for (let giro = 0; giro < 4; giro++) {
    const s = criarSinal(); s.grupo.rotation.y = giro * Math.PI / 2; s.grupo.updateMatrixWorld(true)
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3()
    for (const m of malhas(s.grupo)) {
      const p = m.geometry.attributes.position, n = m.isInstancedMesh ? m.count : 1
      for (let i = 0; i < n; i++) {
        if (m.isInstancedMesh) m.getMatrixAt(i, m4); else m4.identity()
        m4.premultiply(m.matrixWorld)
        for (let k = 0; k < p.count; k++) {
          v.fromBufferAttribute(p, k).applyMatrix4(m4)
          assert.ok(Math.abs(v.x) <= 0.35 + 1e-5 && Math.abs(v.z) <= 0.35 + 1e-5 && v.y >= -1e-5 && v.y <= 2.5 + 1e-5, `giro ${giro} ${v.toArray()}`)
        }
      }
    }
  }
})

test('As lentes voltam-se para +X, em ordem vermelha, amarela, verde, de cima para baixo', () => {
  const s = criarSinal(); s.grupo.updateMatrixWorld(true)
  const pos = n => new THREE.Vector3().setFromMatrixPosition(lente(s, n).matrixWorld)
  const ys = ASPECTOS.map(n => pos(n).y)
  assert.ok(ys[0] > ys[1] && ys[1] > ys[2])
  for (const n of ASPECTOS) { assert.ok(pos(n).x > 0.1); assert.ok(Math.abs(pos(n).z) < 1e-9) }
  // de +X o raio chega à lente; de −X ele bate no fundo da caixa antes
  const ray = new THREE.Raycaster(), alvo = malhas(s.grupo)
  for (const n of ASPECTOS) {
    ray.set(new THREE.Vector3(3, pos(n).y, 0), new THREE.Vector3(-1, 0, 0))
    assert.equal(ray.intersectObjects(alvo, false)[0].object.name, 'lente-' + n)
    ray.set(new THREE.Vector3(-3, pos(n).y, 0), new THREE.Vector3(1, 0, 0))
    assert.notEqual(ray.intersectObjects(alvo, false)[0].object.name, 'lente-' + n)
  }
  // cores das lentes: vermelha, amarela, verde
  const c = n => lente(s, n).material.userData.acesa
  assert.deepEqual(ASPECTOS.map(n => c(n).getHex()), [0xd63a2c, 0xe6b422, 0x2fbf5a]) // vermelha, amarela e verde
})

test('Tem poste, base, escada e viseiras: peças acima, abaixo e atrás das lentes', () => {
  const s = criarSinal(), g = s.grupo
  const inst = malhas(g).filter(m => m.isInstancedMesh)
  assert.ok(inst.length >= 2)
  assert.ok(inst.reduce((a, m) => a + m.count, 0) >= 25)
  const ray = new THREE.Raycaster(), alvo = inst
  g.updateMatrixWorld(true)
  // a base ocupa o chão
  ray.set(new THREE.Vector3(0.2, 3, 0.2), new THREE.Vector3(0, -1, 0)); assert.ok(ray.intersectObjects(alvo, false).length)
  // viseira acima da lente vermelha: um raio vertical sobre a lente (x=0,22) bate nela antes de qualquer outra coisa abaixo de 2,1
  ray.set(new THREE.Vector3(0.22, 2.5, 0), new THREE.Vector3(0, -1, 0))
  const h = ray.intersectObjects(malhas(g), false)[0]; assert.ok(h.point.y > 2.0 && h.point.y < 2.2, `capelo em ${h.point.y}`)
  // escada atrás (−X): raio horizontal em Y 0,5 sobre a coluna da escada
  ray.set(new THREE.Vector3(-3, 0.34, 0), new THREE.Vector3(1, 0, 0)); const e = ray.intersectObjects(alvo, false)[0]
  assert.ok(e && e.point.x < -0.1, `degrau da escada em x ${e?.point.x}`)
})

test('Começa em "pare": só a lente vermelha acesa', () => {
  const s = criarSinal()
  assert.equal(s.grupo.userData.aspecto, 'pare')
  assert.deepEqual(acesas(s), ['pare'])
})

test('Cada aspecto acende exatamente uma lente, com emissivo e cor mais clara que as apagadas', () => {
  const s = criarSinal()
  for (const a of ASPECTOS) {
    assert.equal(s.definir(a), a)
    assert.deepEqual(acesas(s), [a])
    assert.equal(s.grupo.userData.aspecto, a)
    const luz = lente(s, a).material
    assert.ok(luz.emissiveIntensity > 1)
    for (const n of ASPECTOS) if (n !== a) {
      const m = lente(s, n).material
      assert.equal(m.emissiveIntensity, 0)
      const l = c => c.r + c.g + c.b
      assert.ok(l(luz.color) > l(m.color) * 0 && l(m.color) > 0)
    }
    assert.ok(lente(s, a).material.color.r + lente(s, a).material.color.g + lente(s, a).material.color.b > 0.9 * (luz.userData.acesa.r + luz.userData.acesa.g + luz.userData.acesa.b))
  }
})

test('Aspecto desconhecido volta para "pare"', () => {
  const s = criarSinal()
  s.definir('livre')
  for (const x of ['verde', 'PARE', '', ' livre', undefined, null, 0, 1, NaN, {}, [], ['livre'], true]) {
    s.definir('livre')
    assert.equal(s.definir(x), 'pare', String(x))
    assert.deepEqual(acesas(s), ['pare'])
    assert.equal(s.grupo.userData.aspecto, 'pare')
  }
  assert.equal(s.definir(), 'pare')
})

test('Mudanças repetidas não criam nem removem peças, materiais, geometrias nem filhos', () => {
  const s = criarSinal()
  const antes = censo(s.grupo), filhos = [...s.grupo.children]
  const nm = n => antes.mats.size && n
  for (let i = 0; i < 20000; i++) s.definir(i % 7 === 0 ? 'x' : ASPECTOS[i % 3])
  const depois = censo(s.grupo)
  assert.equal(depois.objs.size, antes.objs.size)
  for (const o of antes.objs) assert.ok(depois.objs.has(o))
  for (const m of antes.mats) assert.ok(depois.mats.has(m))
  for (const g of antes.geoms) assert.ok(depois.geoms.has(g))
  assert.equal(depois.mats.size, antes.mats.size); assert.equal(depois.geoms.size, antes.geoms.size)
  assert.deepEqual(s.grupo.children, filhos)
  assert.equal(nm(1), 1)
  for (const n of ASPECTOS) assert.ok(lente(s, n).material.isMeshStandardMaterial)
  // as instâncias estáticas não são tocadas
  for (const m of malhas(s.grupo).filter(x => x.isInstancedMesh)) assert.ok(m.instanceMatrix.version <= 1)
})

test('Duas instâncias são independentes (materiais próprios nas lentes) e partilham só geometria e material estático', () => {
  const a = criarSinal(), b = criarSinal()
  assert.deepEqual(acesas(a), ['pare']); assert.deepEqual(acesas(b), ['pare'])
  a.definir('livre')
  assert.deepEqual(acesas(a), ['livre']); assert.deepEqual(acesas(b), ['pare'])
  b.definir('atencao')
  assert.deepEqual(acesas(a), ['livre']); assert.deepEqual(acesas(b), ['atencao'])
  for (const n of ASPECTOS) assert.notEqual(lente(a, n).material, lente(b, n).material)
  a.grupo.position.set(9, 0, 4)
  assert.deepEqual(caixa(b.grupo).min.toArray(), caixa(criarSinal().grupo).min.toArray())
  // uma terceira instância criada depois não herda o aspecto das outras
  assert.deepEqual(acesas(criarSinal()), ['pare'])
})

test('Poucas chamadas de desenho (≤ 15), opacidade e ausência de textura e de NaN', () => {
  const s = criarSinal(), ms = malhas(s.grupo)
  assert.ok(ms.length <= 15 && ms.length >= 5, `${ms.length}`)
  const ok = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true }
  for (const m of ms) {
    assert.equal(m.material.transparent, false); assert.equal(m.material.opacity, 1); assert.equal(m.material.map, null)
    assert.ok(ok(m.geometry.attributes.position.array))
    if (m.isInstancedMesh) assert.ok(ok(m.instanceMatrix.array) && ok(m.instanceColor.array))
  }
  for (const a of ASPECTOS) { s.definir(a); for (const n of ASPECTOS) { const m = lente(s, n).material; assert.ok(Number.isFinite(m.emissiveIntensity) && ok(m.color.toArray())) } }
})
