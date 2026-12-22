import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarRio, RIO, bordaX, topoEm, alturaMargem } from '../src/agua.js'
import { criarPonte } from '../src/ponte.js' // só leitura: a ponte que o jogo já usa

const rio = criarRio()
rio.grupo.updateMatrixWorld(true)
const sub = n => rio.grupo.getObjectByName(n)
const malhas = o => { const r = []; o.traverse(m => { if (m.isMesh) r.push(m) }); return r }
const EPS = 1e-6

// todos os vértices (no espaço do rio) de uma malha, instanciada ou não
function vertices(raiz) {
  const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), pts = []
  for (const m of malhas(raiz)) {
    const p = m.geometry.attributes.position, n = m.isInstancedMesh ? m.count : 1
    for (let i = 0; i < n; i++) {
      if (m.isInstancedMesh) m.getMatrixAt(i, m4); else m4.identity()
      for (let k = 0; k < p.count; k++) pts.push(v.fromBufferAttribute(p, k).applyMatrix4(m4).clone())
    }
  }
  return pts
}

// caixas da ponte: pilares sob a água (colunas, cabeçotes e sapatas, |x| < 4,7), tabuleiro e treliças
const ponte = criarPonte(); ponte.updateMatrixWorld(true)
function caixasDa(grupo) {
  const out = [], mat = new THREE.Matrix4()
  for (const m of malhas(grupo)) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mat); out.push(m.geometry.boundingBox.clone().applyMatrix4(mat)) }
  return out
}
const pilarGrupo = ponte.getObjectByName('pilares')
const soCaixas = g => { const r = new THREE.Group(); for (const m of g.children) if (m.geometry.type === 'BoxGeometry') r.add(m.clone()); r.updateMatrixWorld(true); return r }
const pilares = caixasDa(pilarGrupo).filter(b => Math.abs((b.min.x + b.max.x) / 2) < 4.7)
const pilaresSemColunas = caixasDa(soCaixas(pilarGrupo)).filter(b => Math.abs((b.min.x + b.max.x) / 2) < 4.7) // as colunas redondas são tratadas por distância ao eixo
const via = [...caixasDa(ponte.getObjectByName('tabuleiro')), ...caixasDa(ponte.getObjectByName('trelicas'))]
const dentro = (p, b) => b.containsPoint(p) && p.x > b.min.x + 1e-4 && p.x < b.max.x - 1e-4 && p.y > b.min.y + 1e-4 && p.y < b.max.y - 1e-4 && p.z > b.min.z + 1e-4 && p.z < b.max.z - 1e-4

test('Estrutura: grupo "rio" com água, margens, espuma, pedras e vegetação, e a API {grupo, atualizar, definirHora}', () => {
  assert.ok(rio.grupo.isGroup && rio.grupo.name === 'rio' && typeof rio.atualizar === 'function')
  assert.deepEqual(Object.keys(rio).sort(), ['atualizar', 'definirHora', 'grupo']) // rodada 17: definirHora(dia|tarde|noite) acrescentada
  assert.deepEqual(rio.grupo.children.map(c => c.name), ['agua', 'margens', 'espuma', 'pedras', 'vegetacao'])
  rio.grupo.traverse(o => assert.ok(!o.isLight && !o.isCamera && !o.isSprite))
})

test('Faixa X ±6 e Z ±40 respeitadas por todos os vértices; as margens nunca passam de Y 0', () => {
  for (const p of vertices(rio.grupo)) assert.ok(Math.abs(p.x) <= 6 + 1e-5 && Math.abs(p.z) <= 40 + 1e-5, `fora em ${p.toArray()}`)
  const b = new THREE.Box3().setFromObject(rio.grupo)
  assert.ok(b.min.x >= -6 - EPS && b.max.x <= 6 + EPS && b.min.z >= -40 - EPS && b.max.z <= 40 + EPS)
  assert.ok(b.max.y <= 0 + EPS, `topo ${b.max.y}`)
  const m = new THREE.Box3().setFromObject(sub('margens'))
  assert.ok(m.max.y <= -0.02 + EPS && m.min.y < -2.5)
  assert.ok(b.max.x - b.min.x > 11.9 && b.max.z - b.min.z > 79.9)
})

test('Água em Y −2,5, só com ondulações pequenas (±0,035), em qualquer instante', () => {
  const pos = sub('agua').geometry.attributes.position
  for (const t of [0, 0.37, 1, 5.5, 60, 3600, 123456.789, 1e9]) {
    rio.atualizar(t)
    let min = Infinity, max = -Infinity
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); assert.ok(Number.isFinite(y)); min = Math.min(min, y); max = Math.max(max, y) }
    assert.ok(min >= -2.5 - RIO.amplitude - 1e-6 && max <= -2.5 + RIO.amplitude + 1e-6, `t ${t}: ${min}..${max}`)
    assert.ok(max - min > 0.02, `ondulação ${max - min}`)
  }
  rio.atualizar(0)
})

test('A água se move com o tempo, é contínua e determinística (mesmo t, mesmo resultado)', () => {
  const pos = sub('agua').geometry.attributes.position
  const foto = t => { rio.atualizar(t); return Float32Array.from(pos.array) }
  const a = foto(2), b = foto(2.04), c = foto(9), d = foto(2)
  assert.deepEqual(a, d)
  let difPeq = 0, difGrande = 0
  for (let i = 1; i < a.length; i += 3) { difPeq = Math.max(difPeq, Math.abs(a[i] - b[i])); difGrande = Math.max(difGrande, Math.abs(a[i] - c[i])) }
  assert.ok(difPeq < 0.004, `salto em 0,04 s: ${difPeq}`)
  assert.ok(difGrande > 0.01)
  // periodicidade das fases: t muito grande não "estoura" (continua dentro da faixa e sem NaN)
  rio.atualizar(1e12)
  for (let i = 1; i < pos.array.length; i += 3) assert.ok(Math.abs(pos.array[i] + 2.5) <= 0.036)
  rio.atualizar(0)
})

test('Valores inválidos de tempo (NaN, undefined, texto) não quebram nada', () => {
  const pos = sub('agua').geometry.attributes.position
  for (const t of [NaN, undefined, null, 'a', Infinity, -Infinity]) {
    rio.atualizar(t)
    for (let i = 0; i < pos.array.length; i++) assert.ok(Number.isFinite(pos.array[i]))
  }
  for (const t of [-5, -1e6]) { rio.atualizar(t); for (let i = 1; i < pos.array.length; i += 3) assert.ok(Math.abs(pos.array[i] + 2.5) <= 0.036) }
  rio.atualizar(0)
})

test('Sem alocações por quadro: os mesmos buffers, atributos, matrizes e filhos antes e depois de 2000 atualizações', () => {
  const antes = { filhos: [], arrays: new Map() }
  rio.grupo.traverse(o => { antes.filhos.push(o); if (o.isMesh) { antes.arrays.set(o, [o.geometry, o.geometry.attributes.position.array, o.material, o.instanceMatrix?.array]) } })
  for (let i = 0; i < 2000; i++) rio.atualizar(i * 0.016)
  const depois = []; rio.grupo.traverse(o => depois.push(o))
  assert.deepEqual(depois, antes.filhos)
  for (const [m, [g, pa, mat, im]] of antes.arrays) {
    assert.equal(m.geometry, g); assert.equal(m.geometry.attributes.position.array, pa); assert.equal(m.material, mat); assert.equal(m.instanceMatrix?.array, im)
  }
  // a espuma e a água de fato mudaram (não é um teste vazio)
  const e0 = Float32Array.from(sub('espuma').children[0].instanceMatrix.array)
  rio.atualizar(1.234); assert.notDeepEqual(Float32Array.from(sub('espuma').children[0].instanceMatrix.array), e0)
  rio.atualizar(0)
})

test('Atualizar com o mesmo tempo é gratuito (não reescreve nada) e custo por quadro é pequeno', () => {
  const agua = sub('agua'), v0 = agua.geometry.attributes.position.version
  rio.atualizar(7); const v1 = agua.geometry.attributes.position.version
  rio.atualizar(7); assert.equal(agua.geometry.attributes.position.version, v1)
  assert.ok(v1 > v0)
  const t0 = performance.now(); for (let i = 0; i < 200; i++) rio.atualizar(100 + i * 0.016); const ms = (performance.now() - t0) / 200
  assert.ok(ms < 8, `${ms.toFixed(2)} ms por atualização`) // folga larga: só pega um erro grosseiro
  rio.atualizar(0)
})

test('Margens irregulares: a borda varia ao longo do rio, mas é reta e afastada dos pilares sob a ponte', () => {
  for (const sign of [-1, 1]) {
    const xs = []; for (let z = 3; z <= 40; z += 0.25) xs.push(bordaX(z, sign))
    assert.ok(Math.max(...xs) - Math.min(...xs) > 0.5, 'borda irregular')
    assert.ok(Math.min(...xs) > 4.2 && Math.max(...xs) < 5.8)
    for (let z = -2.5; z <= 2.5; z += 0.1) assert.ok(Math.abs(bordaX(z, sign) - 5) < 1e-9, `reta sob a ponte em z ${z}`)
  }
  assert.ok(Math.abs(bordaX(10, 1) - bordaX(10, -1)) > 0.01 || Math.abs(bordaX(11, 1) - bordaX(11, -1)) > 0.01) // lados diferentes
  // altura: sobe da água até o topo, e fica baixa sob a ponte
  for (const z of [-30, -10, 10, 30]) {
    assert.ok(alturaMargem(bordaX(z, 1), z, 1) < -2.4 && alturaMargem(6, z, 1) > -0.05 && alturaMargem(6, z, 1) <= 0)
  }
  for (let z = -1.8; z <= 1.8; z += 0.3) assert.ok(alturaMargem(6, z, 1) <= -0.95 && topoEm(z) <= -0.95)
})

test('Vértices das margens: nenhum dentro dos pilares, do tabuleiro ou das treliças da ponte', () => {
  for (const p of vertices(sub('margens'))) {
    for (const b of pilares) assert.ok(!dentro(p, b), `margem em pilar ${p.toArray()}`)
    for (const b of via) assert.ok(!dentro(p, b), `margem na via ${p.toArray()}`)
    if (Math.abs(p.z) < 1.8) assert.ok(p.y <= -0.9, `margem alta sob a ponte: ${p.toArray()}`)
  }
})

test('Pedras, vegetação e espuma ficam fora de pilares, tabuleiro e treliças e fora do corredor |Z| < 2,3', () => {
  for (const n of ['pedras', 'vegetacao', 'espuma']) for (const p of vertices(sub(n))) {
    for (const b of [...(n === 'espuma' ? pilaresSemColunas : pilares), ...via]) assert.ok(!dentro(p, b), `${n} dentro da ponte em ${p.toArray()}`)
    if (n === 'espuma') for (const [cx, cz] of RIO.pilares) assert.ok(Math.hypot(p.x - cx, p.z - cz) >= 0.31 || p.y < -2.6, `espuma na coluna: ${p.toArray()}`)
    if (n !== 'espuma') assert.ok(Math.abs(p.z) >= 2.3 - 1e-6, `${n} em z ${p.z}`)
  }
  // nada ocupa o espaço livre da via (X ±6, Z ±1,2, Y 0 a 2,65)
  const livre = new THREE.Box3(new THREE.Vector3(-6, 0, -1.2), new THREE.Vector3(6, 2.65, 1.2))
  for (const p of vertices(rio.grupo)) assert.ok(!livre.containsPoint(p))
})

test('A espuma dos pilares é um anel que não entra nas colunas (raio interno > 0,3) e fica sobre a água', () => {
  const aneis = sub('espuma').getObjectByName('espuma-pilares')
  assert.equal(aneis.count, 4)
  for (let t of [0, 1.1, 5, 77]) {
    rio.atualizar(t)
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), cols = RIO.pilares
    for (let i = 0; i < aneis.count; i++) {
      const [cx, cz] = cols[i]
      const p = aneis.geometry.attributes.position
      for (let k = 0; k < p.count; k++) {
        aneis.getMatrixAt(i, m4); v.fromBufferAttribute(p, k).applyMatrix4(m4)
        assert.ok(Math.hypot(v.x - cx, v.z - cz) >= 0.34,  `anel dentro da coluna: ${Math.hypot(v.x - cx, v.z - cz)}`)
        assert.ok(Math.abs(v.y + 2.5) < 0.03)
      }
    }
  }
  rio.atualizar(0)
  // e as colunas reais da ponte estão onde o módulo assume
  const cols = ponte.getObjectByName('pilares').children.find(m => m.geometry.type === 'CylinderGeometry'), mat = new THREE.Matrix4(), pp = new THREE.Vector3()
  const achadas = []
  for (let i = 0; i < cols.count; i++) { cols.getMatrixAt(i, mat); pp.setFromMatrixPosition(mat); achadas.push([+pp.x.toFixed(2), +pp.z.toFixed(2)]) }
  for (const [x, z] of RIO.pilares) assert.ok(achadas.some(([a, b]) => a === x && b === z), `coluna ${x},${z}`)
})

test('Pedras e vegetação existem em boa quantidade, em cores variadas, dos dois lados do rio', () => {
  for (const [n, minimo] of [['pedras', 30], ['juncos', 100], ['arbustos', 15], ['tufos', 30]]) assert.ok(rio.grupo.getObjectByName(n).count >= minimo, n)
  for (const n of ['pedras', 'juncos', 'arbustos']) {
    const m = rio.grupo.getObjectByName(n), mat = new THREE.Matrix4(), p = new THREE.Vector3(); let neg = 0, pos = 0
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mat); p.setFromMatrixPosition(mat); p.x < 0 ? neg++ : pos++ }
    assert.ok(neg > 5 && pos > 5, `${n}: ${neg}/${pos}`)
  }
  const cores = new Set(), c = new THREE.Color(), veg = rio.grupo.getObjectByName('juncos')
  for (let i = 0; i < veg.count; i++) { veg.getColorAt(i, c); cores.add(c.getHex()) }
  assert.ok(cores.size >= 3)
})

test('Poucas chamadas de desenho (≤ 15), opaco e sem textura, sem NaN, determinístico', () => {
  const ms = malhas(rio.grupo)
  assert.ok(ms.length <= 15, `${ms.length}`)
  for (const m of ms) { assert.equal(m.material.transparent, false); assert.equal(m.material.map, null) }
  const ok = a => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true }
  for (const m of ms) { assert.ok(ok(m.geometry.attributes.position.array)); if (m.isInstancedMesh) assert.ok(ok(m.instanceMatrix.array)) }
  const outro = criarRio(); outro.atualizar(3); rio.atualizar(3)
  assert.deepEqual(outro.grupo.getObjectByName('agua').geometry.attributes.position.array, sub('agua').geometry.attributes.position.array)
  assert.deepEqual(outro.grupo.getObjectByName('pedras').instanceMatrix.array, sub('pedras').instanceMatrix.array)
  rio.atualizar(0)
})

test('Duas instâncias do rio são independentes', () => {
  const a = criarRio(), b = criarRio()
  a.atualizar(10); b.atualizar(20)
  assert.notDeepEqual(a.grupo.getObjectByName('agua').geometry.attributes.position.array, b.grupo.getObjectByName('agua').geometry.attributes.position.array)
})
