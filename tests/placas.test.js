import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarPlaca, TIPOS, PLACA, FONTE } from '../src/placas.js'

const finito = o => { let ok = true; o.updateMatrixWorld(true); o.traverse(m => { const a = m.geometry?.attributes?.position; if (a) for (const v of a.array) if (!Number.isFinite(v)) ok = false; for (const v of m.matrix.elements) if (!Number.isFinite(v)) ok = false; if (m.isInstancedMesh) for (const v of m.instanceMatrix.array) if (!Number.isFinite(v)) ok = false }); return ok }
// caixa real, com as instâncias aplicadas (vértice por vértice)
function caixa(o) {
  o.updateMatrixWorld(true)
  const b = new THREE.Box3(), v = new THREE.Vector3(), mi = new THREE.Matrix4(), w = new THREE.Matrix4()
  o.traverse(m => {
    if (!m.isMesh) return
    const pos = m.geometry.attributes.position, n = m.isInstancedMesh ? m.count : 1
    for (let k = 0; k < n; k++) { if (m.isInstancedMesh) { m.getMatrixAt(k, mi); w.multiplyMatrices(m.matrixWorld, mi) } else w.copy(m.matrixWorld); for (let i = 0; i < pos.count; i++) b.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(w)) }
  })
  return b
}
const meshes = o => { const l = []; o.traverse(m => m.isMesh && l.push(m)); return l }
const glifos = o => o.getObjectByName('glifos')
function texto(placa) { // reconstrói a grade de caixinhas vista de +X e devolve as linhas como "#" e "."
  const im = glifos(placa), { pixel: p, colunas, linhas } = placa.userData, m = new THREE.Matrix4(), v = new THREE.Vector3()
  const pts = []
  for (let k = 0; k < im.count; k++) { im.getMatrixAt(k, m); pts.push(v.setFromMatrixPosition(m).clone()) }
  const zmax = Math.max(...pts.map(q => q.z)), ymax = Math.max(...pts.map(q => q.y))
  const grade = Array.from({ length: linhas }, () => Array(colunas).fill('.'))
  for (const q of pts) { const c = Math.round((zmax - q.z) / p), l = Math.round((ymax - q.y) / p); assert.ok(c >= 0 && c < colunas && l >= 0 && l < linhas); assert.equal(grade[l][c], '.', 'caixinhas sobrepostas'); grade[l][c] = '#' }
  return grade.map(l => l.join(''))
}
const esperado = t => Array.from({ length: 5 }, (_, i) => [...t].map(ch => FONTE[ch][i].replace(/1/g, '#').replace(/0/g, '.')).join('.'))

test('Os quatro tipos são criados, com nomes e dados', () => {
  assert.deepEqual(TIPOS, ['limite20', 'limite40', 'apito', 'pare'])
  const textos = { limite20: '20', limite40: '40', apito: 'A', pare: 'PARE' }
  for (const t of TIPOS) { const p = criarPlaca(t); assert.ok(p.isGroup); assert.equal(p.name, 'placa-' + t); assert.equal(p.userData.texto, textos[t]); assert.ok(p.getObjectByName('poste') && p.getObjectByName('fundo') && p.getObjectByName('glifos')) }
})

test('Tipo desconhecido ou inválido lança RangeError claro', () => {
  for (const t of ['x', '', undefined, null, 20, 'LIMITE20', {}]) assert.throws(() => criarPlaca(t), RangeError)
  assert.throws(() => criarPlaca('x'), /limite20, limite40, apito, pare/)
})

for (const t of TIPOS) {
  test(`${t}: poste na origem, no chão, largura ≤ 0,65 e altura ≤ 1,9, sem NaN`, () => {
    const p = criarPlaca(t), b = caixa(p)
    assert.ok(finito(p))
    assert.ok(Math.abs(b.min.y) < 1e-9, `chão em Y=${b.min.y}`)
    assert.ok(b.max.y <= PLACA.alturaTotalMax + 1e-9 && b.max.y > 1.6, `altura ${b.max.y}`)
    assert.ok(b.max.z - b.min.z <= PLACA.larguraMax + 1e-9 && b.max.z - b.min.z > 0.5, `largura ${b.max.z - b.min.z}`)
    assert.ok(b.min.z >= -0.325 - 1e-9 && b.max.z <= 0.325 + 1e-9) // centrada no poste
    assert.ok(b.min.x >= -0.12 - 1e-9 && b.max.x <= 0.12 + 1e-9, `X ${b.min.x}..${b.max.x}`) // fina: pouca profundidade
    const poste = new THREE.Box3().setFromObject(p.getObjectByName('poste'))
    assert.ok(poste.min.x < 0 && poste.max.x > 0 && poste.min.z < 0 && poste.max.z > 0) // o poste contém a origem em planta
  })

  test(`${t}: a face aponta para +X e o texto é legível (grade ${t}) e lê da esquerda para a direita`, () => {
    const p = criarPlaca(t), im = glifos(p), fundo = p.getObjectByName('fundo')
    assert.deepEqual(texto(p), esperado(p.userData.texto))
    const bg = new THREE.Box3().setFromObject(fundo), bi = caixa(im)
    assert.ok(bi.min.x >= bg.max.x - 1e-9, 'os glifos ficam à frente (+X) do fundo')
    // todos os glifos dentro do painel (margem), centrados
    const cy = PLACA.alturaPainel
    assert.ok(bi.min.y > cy - 0.2 && bi.max.y < cy + 0.2)
    assert.ok(Math.abs((bi.min.z + bi.max.z) / 2) < 0.03 && Math.abs((bi.min.y + bi.max.y) / 2 - cy) < 0.03)
    assert.ok(bi.max.z - bi.min.z <= 0.45 && bi.max.y - bi.min.y >= 0.13, `texto ${bi.max.z - bi.min.z} x ${bi.max.y - bi.min.y}`)
    // raios: vindo de +X acerta o glifo (ou o fundo) primeiro; vindo de −X acerta o verso/poste, nunca os glifos
    p.updateMatrixWorld(true); const ray = new THREE.Raycaster(), alvo = [p]
    ray.set(new THREE.Vector3(2, PLACA.alturaPainel, 0.1), new THREE.Vector3(-1, 0, 0)); const frente = ray.intersectObjects(alvo, true)
    assert.ok(frente.length && frente[0].point.x > 0.06, `frente x=${frente[0]?.point.x}`)
    ray.set(new THREE.Vector3(-2, PLACA.alturaPainel, 0.1), new THREE.Vector3(1, 0, 0)); const costas = ray.intersectObjects(alvo, true)
    assert.ok(costas.length && costas[0].object.name === 'verso' && costas[0].point.x < 0.06)
  })

  test(`${t}: opaco, sem textura, no máximo 6 draw calls, geometrias compartilhadas, determinístico`, () => {
    const p = criarPlaca(t), l = meshes(p)
    assert.ok(l.length <= 6 && l.length >= 4, `${l.length} meshes`)
    for (const m of l) { assert.ok(!m.material.transparent && m.material.opacity === 1 && m.material.depthWrite !== false && !m.material.map && !m.material.alphaMap, m.name); assert.equal(m.material.side, THREE.FrontSide) }
    assert.ok(l.every(m => m.geometry.index === null || m.geometry.index.count > 0))
    assert.equal(glifos(p).count, p.userData.pixels)
    assert.equal(criarPlaca(t).getObjectByName('poste').geometry, p.getObjectByName('poste').geometry) // geometria em cache
    assert.deepEqual(Array.from(glifos(criarPlaca(t)).instanceMatrix.array), Array.from(glifos(p).instanceMatrix.array))
    assert.notEqual(criarPlaca(t).getObjectByName('fundo').material, p.getObjectByName('fundo').material) // instâncias independentes
  })
}

test('Cores: limites com aro vermelho e dígitos pretos, apito azul e branco, pare vermelho com letras brancas', () => {
  const c = (p, n) => p.getObjectByName(n).material.color.getHex()
  for (const t of ['limite20', 'limite40']) { const p = criarPlaca(t); assert.equal(c(p, 'aro'), 0xc8261f); assert.equal(c(p, 'fundo'), 0xf4f1e8); assert.equal(c(p, 'glifos'), 0x1b1b1d) }
  const a = criarPlaca('apito'); assert.equal(c(a, 'fundo'), 0x1f5fa8); assert.equal(c(a, 'glifos'), 0xf4f1e8)
  const r = criarPlaca('pare'); assert.equal(c(r, 'fundo'), 0xc8261f); assert.equal(c(r, 'glifos'), 0xf4f1e8)
})

test('Formas: disco redondo nos limites, quadrado no apito, octógono no pare (extensões iguais em Y e Z)', () => {
  for (const t of TIPOS) {
    const b = new THREE.Box3().setFromObject(criarPlaca(t).getObjectByName('verso')), w = b.max.z - b.min.z, h = b.max.y - b.min.y
    assert.ok(Math.abs(w - h) < 0.01 && w <= 0.65 && w >= 0.55, `${t} ${w} x ${h}`)
  }
  const oct = criarPlaca('pare').getObjectByName('verso').geometry.parameters.radialSegments, circ = criarPlaca('limite20').getObjectByName('verso').geometry.parameters.radialSegments
  assert.equal(oct, 8); assert.ok(circ >= 24)
  assert.ok(criarPlaca('apito').getObjectByName('verso').geometry.type === 'BoxGeometry')
})

test('Os números 20 e 40 se distinguem, e as letras de PARE têm quantidade de caixas certa', () => {
  const n = t => criarPlaca(t).userData.pixels
  const soma = s => [...s].reduce((a, ch) => a + FONTE[ch].join('').replace(/0/g, '').length, 0)
  assert.equal(n('limite20'), soma('20')); assert.equal(n('limite40'), soma('40')); assert.equal(n('pare'), soma('PARE')); assert.equal(n('apito'), soma('A'))
  assert.notDeepEqual(texto(criarPlaca('limite20')), texto(criarPlaca('limite40')))
  for (const ch of Object.keys(FONTE)) assert.ok(FONTE[ch].length === 5 && FONTE[ch].every(l => /^[01]{3}$/.test(l)))
})

test('Posicionadas em uma via de exemplo não invadem o corredor dos trilhos: cabem em |Z| ≤ 0,325 junto ao poste', () => {
  for (const t of TIPOS) { const p = criarPlaca(t); p.position.set(10, 0, 2.2); const b = caixa(p); assert.ok(b.min.z >= 2.2 - 0.325 - 1e-9 && b.max.z <= 2.2 + 0.325 + 1e-9) }
})
