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
import { criarCurso } from '../src/curso.mjs'
import { superficieDe } from '../src/riacho.mjs'
import { criarPonteCurta, montarRiacho, medidasDaPonteCurta, PONTE_CURTA } from '../src/curta.mjs'

const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo); return { d, c: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) } }
const diagonal = () => { const a = 35 * Math.PI / 180, b = boards[1]; const t = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(([x, z]) => [Math.round(x * Math.cos(a) - z * Math.sin(a)), Math.round(x * Math.sin(a) + z * Math.cos(a))]), b); return { t, c: avaliarTodas(t, [], { passo: 2 }).aceitos.find(c => c.tipo === 'par') } }

// caixas (OBB) de todas as instâncias do grupo, em coordenadas locais da ponte: { c, e:[meias], R:Matrix3 columns }
function caixas(g) {
  const out = [], m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3()
  for (const im of g.children) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.decompose(p, q, s); out.push({ nome: im.name, c: p.clone(), q: q.clone(), e: s.clone().multiplyScalar(0.5) }) }
  return out
}
// o OBB intersecta o paralelepípedo livre [−X,X]×[y0,y1]×[−Z,Z]? (SAT simples com amostragem dos 8 cantos + eixos da caixa)
function entraNaPassagem(b, X, Z, y0, y1) {
  const cantos = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) cantos.push(new THREE.Vector3(sx * b.e.x, sy * b.e.y, sz * b.e.z).applyQuaternion(b.q).add(b.c))
  const min = a => Math.min(...cantos.map(v => v[a])), max = a => Math.max(...cantos.map(v => v[a]))
  if (max('x') <= -X || min('x') >= X || max('y') <= y0 || min('y') >= y1 || max('z') <= -Z || min('z') >= Z) return false
  // eixos da caixa
  const R = new THREE.Matrix4().makeRotationFromQuaternion(b.q), eixos = [0, 1, 2].map(k => new THREE.Vector3().setFromMatrixColumn(R, k))
  const meia = new THREE.Vector3(X, (y1 - y0) / 2, Z), cen = new THREE.Vector3(0, (y0 + y1) / 2, 0)
  for (const ax of eixos) {
    const r = Math.abs(ax.x) * meia.x + Math.abs(ax.y) * meia.y + Math.abs(ax.z) * meia.z
    const d = Math.abs(ax.dot(b.c.clone().sub(cen))), rb = b.e.x * Math.abs(ax.dot(eixos[0])) + b.e.y * Math.abs(ax.dot(eixos[1])) + b.e.z * Math.abs(ax.dot(eixos[2]))
    if (d > r + rb) return false
  }
  return true
}

test('três tamanhos: comprimento = vão + 1,6, painéis pares e dimensões da ponte longa preservadas', () => {
  for (const [vao, comp, paineis] of [[4, 5.6, 4], [5, 6.6, 4], [6, 7.6, 6]]) {
    const m = medidasDaPonteCurta(vao); assert.equal(m.comprimento, comp); assert.equal(m.paineis, paineis); assert.ok(m.paineis % 2 === 0)
    const g = criarPonteCurta(vao); assert.equal(g.name, 'ponte-curta'); assert.deepEqual(g.children.map(c => c.name), ['tabuleiro', 'trelicas', 'encontros'])
    const bb = new THREE.Box3().setFromObject(g)
    assert.ok(Math.abs(bb.max.x - comp / 2) < 0.2 && Math.abs(bb.min.x + comp / 2) < 0.2, `comprimento total ${bb.max.x - bb.min.x}`)
    assert.ok(Math.abs(bb.max.z - 1.955) < 0.15 && bb.max.y < 3.1 && bb.max.y > 2.9, `largura/altura ${bb.max.z} ${bb.max.y}`)
    // topo do tabuleiro em −0,01 (lastro): nenhuma peça do tabuleiro passa de −0,009
    const tab = caixas(g).filter(b => b.nome === 'tabuleiro'); assert.ok(Math.max(...tab.map(b => b.c.y + b.e.y)) <= -0.0099 && Math.max(...tab.map(b => b.c.y + b.e.y)) > -0.0101)
    g.userData.liberar()
  }
  assert.throws(() => criarPonteCurta(3.9), RangeError); assert.throws(() => criarPonteCurta(6.1), RangeError)
})

test('gabarito: nenhuma peça dentro da passagem livre (X ±comprimento/2, Z ±1, Y 0 a 2,65) e o vão não tem pilares', () => {
  for (const vao of [4, 5, 6]) {
    const g = criarPonteCurta(vao), m = medidasDaPonteCurta(vao), cs = caixas(g)
    for (const b of cs) assert.equal(entraNaPassagem(b, m.comprimento / 2 + 1, PONTE_CURTA.passagem.z, 0, PONTE_CURTA.passagem.yMax), false, `${b.nome} entra na passagem em ${b.c.toArray().map(v => v.toFixed(2))}`)
    // vão livre: nenhuma peça entre os encontros abaixo do tabuleiro (|x| < vão/2 − 0,3, y < −0,9), nada na água
    for (const b of cs) assert.ok(!(Math.abs(b.c.x) < vao / 2 - 0.3 && b.c.y + b.e.y < -0.85), 'pilar no vão: ' + b.nome)
    // a água fica abaixo da estrutura do tabuleiro
    assert.ok(superficieDe(vao * 0.6) < -0.84 - 0.1)
    g.userData.liberar()
  }
})

// gabarito dos vagões: um corpo de 5,22 × 1,10 (alt. 1,9) e engates em ±2,87, percorrendo o trilho pela ponte em qualquer rotação
test('passagem dos vagões em qualquer rotação: o corpo (Z ±0,55, Y 0,18–1,9) atravessa a ponte sem tocar a estrutura', () => {
  const casos = [[exemplo(0).d.track, exemplo(0).c], [exemplo(2).d.track, exemplo(2).c], (() => { const { t, c } = diagonal(); return [t, c] })()]
  for (const [track, cand] of casos) for (const largura of [4, 5, 6]) {
    const k = criarCurso(track, cand, { largura, curva: 1, semente: 2 }), r = montarRiacho(track, k)
    for (const [i, p] of k.pontes.entries()) {
      const ponte = r.grupo.getObjectByName(`ponte-${i}`), inv = new THREE.Matrix4().copy(ponte.matrixWorld).invert()
      // o eixo X local aponta ao longo do trilho (± o rumo): (cos a, −sin a) com a = yaw + π
      const ex = new THREE.Vector3(1, 0, 0).transformDirection(ponte.matrixWorld)
      assert.ok(Math.abs(ex.x - -Math.cos(p.yaw)) < 1e-9 && Math.abs(ex.z - Math.sin(p.yaw)) < 1e-9, 'X local = rumo do trilho')
      const b = track.base || track, reta = b.straights.find(l => l.index === p.index)
      // percorre o trilho de −(L/2+3) a +(L/2+3) em passos de 0,1 e testa o corpo na pose
      const L = k.pontes[0].comprimento, local = caixas(ponte)
      for (let s = -L / 2 - 3; s <= L / 2 + 3; s += 0.1) {
        const [x, z, yaw] = b.route(reta.start + p.tick / 4 + s), centro = new THREE.Vector3(x, 0, z).applyMatrix4(inv)
        assert.ok(Math.abs(centro.z) < 0.06, 'o trilho passa pelo eixo da ponte: ' + centro.z)
        // retângulo do corpo no sistema local (X ao longo do trilho): meio-comprimento 2,61, meia largura 0,55, Y 0,18..1,9
        const corpo = { c: new THREE.Vector3(centro.x, 1.04, centro.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)), e: new THREE.Vector3(2.61, 0.86, 0.55) }
        void yaw
        for (const peca of local) assert.equal(sobrepoeCaixas(corpo, peca), false, `largura ${largura}, pose ${s.toFixed(1)}: ${peca.nome} toca o corpo`)
      }
    }
    r.liberar()
  }
})
function sobrepoeCaixas(a, b) { // OBB × OBB por SAT (15 eixos)
  const Ra = new THREE.Matrix4().makeRotationFromQuaternion(a.q), Rb = new THREE.Matrix4().makeRotationFromQuaternion(b.q)
  const A = [0, 1, 2].map(k => new THREE.Vector3().setFromMatrixColumn(Ra, k)), B = [0, 1, 2].map(k => new THREE.Vector3().setFromMatrixColumn(Rb, k)), t = b.c.clone().sub(a.c)
  const ea = [a.e.x, a.e.y, a.e.z], eb = [b.e.x, b.e.y, b.e.z], eixos = [...A, ...B]
  for (const i of A) for (const j of B) { const c = new THREE.Vector3().crossVectors(i, j); if (c.lengthSq() > 1e-9) eixos.push(c.normalize()) }
  for (const ax of eixos) {
    const ra = ea[0] * Math.abs(ax.dot(A[0])) + ea[1] * Math.abs(ax.dot(A[1])) + ea[2] * Math.abs(ax.dot(A[2]))
    const rb = eb[0] * Math.abs(ax.dot(B[0])) + eb[1] * Math.abs(ax.dot(B[1])) + eb[2] * Math.abs(ax.dot(B[2]))
    if (Math.abs(t.dot(ax)) > ra + rb - 1e-9) return false
  }
  return true
}

test('montarRiacho: água + pontes juntas, posições do curso, rotação e info', () => {
  const { d, c } = exemplo(0), k = criarCurso(d.track, c, { largura: 5, curva: 2, semente: 7 }), r = montarRiacho(d.track, k)
  assert.equal(r.grupo.name, 'riacho-pontes'); assert.deepEqual(r.grupo.children.map(x => x.name), ['riacho', 'ponte-0', 'ponte-1'])
  k.pontes.forEach((p, i) => { const g = r.grupo.getObjectByName(`ponte-${i}`); assert.ok(Math.hypot(g.position.x - p.x, g.position.z - p.z) < 1e-9); assert.ok(Math.abs(g.rotation.y - p.rotacaoY) < 1e-12) })
  assert.equal(r.info.pontes, 2); assert.equal(r.info.comprimentoPonte, 6.6); assert.ok(r.info.triangulos > 1000)
  r.atualizar(1 / 60); r.atualizar(1 / 60)
  const leve = montarRiacho(d.track, k, true); assert.ok(leve.info.leve && leve.info.triangulos < r.info.triangulos); leve.liberar(); r.liberar()
  // curso de outro circuito → recusa
  const outro = exemplo(2); assert.throws(() => montarRiacho(outro.d.track, k), RangeError)
  assert.throws(() => montarRiacho(d.track, { ok: false }), TypeError)
})

test('descarte seguro: libera geometrias e materiais próprios, idempotente, sem tocar src/ponte.js', () => {
  const { d, c } = exemplo(2), k = criarCurso(d.track, c, { curva: 1 }), r = montarRiacho(d.track, k), vistos = new Set(), cont = { geo: 0, mat: 0 }
  const pai = new THREE.Group(); pai.add(r.grupo)
  r.grupo.traverse(o => { for (const x of [o.geometry, o.material]) if (x && !vistos.has(x)) { vistos.add(x); x.addEventListener('dispose', () => (x.isBufferGeometry ? cont.geo++ : cont.mat++)) } })
  const geo = [...vistos].filter(x => x.isBufferGeometry).length, mat = [...vistos].filter(x => x.isMaterial).length
  r.liberar(); assert.equal(cont.geo, geo); assert.equal(cont.mat, mat); assert.equal(pai.children.length, 0)
  r.liberar(); r.atualizar(1); assert.equal(cont.geo, geo)
  const fonte = readFileSync(new URL('../src/curta.mjs', import.meta.url), 'utf8')
  assert.ok(!/src\/ponte\.js/.test(fonte), 'não depende de ponte.js (sem geometria compartilhada a poupar)')
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(fonte))
})
