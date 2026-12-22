import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { makeTrack, presetsFor } from '../src/track.js'
import { boards } from '../src/maps.js'
import { avaliarPosicao, avaliarTodas } from '../src/encaixe.mjs'
import { PONTE } from '../src/ponte.js'
import { montarTravessia, TRAVESSIA } from '../src/travessia.mjs'

const P = [[22, 12], [-22, 12], [-22, -12], [22, -12]]
const oval = (b = boards[0]) => makeTrack(b.id ? P.map(p => p.map(v => Math.round(v * b.scale))) : P, b)
const mundo = (obj, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4((obj.updateMatrixWorld(true), obj.matrixWorld))

test('Estrutura: rio, prolongamento e uma ponte por travessia, com nomes estáveis', () => {
  const t = oval(), c = avaliarPosicao(t, [], 0, 60), r = montarTravessia(t, c)
  assert.deepEqual(r.grupo.children.map(x => x.name), ['rio', 'prolongamento', 'ponte-0', 'ponte-1'])
  assert.equal(r.grupo.name, 'travessia'); assert.equal(typeof r.atualizar, 'function'); assert.equal(typeof r.liberar, 'function')
  const s = montarTravessia(t, avaliarTodas(t, []).aceitos.find(k => k.tipo === 'simples') || c)
  assert.ok(s.grupo.children.filter(x => x.name.startsWith('ponte-')).length >= 1)
  r.liberar(); s.liberar()
})

test('Rotação e posição: os extremos de cada ponte caem sobre o trilho de land.js (route) e a altura bate com os trilhos', () => {
  for (const b of boards) {
    const t = oval(b)
    for (const c of avaliarTodas(t, [], { passo: 8 }).aceitos.slice(0, 6)) {
      const r = montarTravessia(t, c)
      c.pontes.forEach((p, i) => {
        const g = r.grupo.getObjectByName(`ponte-${i}`)
        for (const sinal of [-1, 1]) {
          const w = mundo(g, sinal * 6, 0, 0), [x, z] = t.route(p.s + sinal * 6)
          assert.ok(Math.hypot(w.x - x, w.z - z) < 1e-6, `${b.name} reta ${c.index}/${c.tick} ponte ${i}: ${Math.hypot(w.x - x, w.z - z)}`)
        }
        const eixoZ = mundo(g, 0, 0, 1).sub(mundo(g, 0, 0, 0)), rumo = new THREE.Vector3(c.rumo[0], 0, c.rumo[1])
        assert.ok(Math.abs(eixoZ.dot(rumo)) < 1e-9, 'o Z local é perpendicular ao trilho')
        assert.equal(g.position.y, 0)
      })
      assert.equal(r.info.ajusteY, 0); assert.equal(r.info.yTrilho, 0.18); assert.ok(PONTE.topoTabuleiro < 0)
      r.liberar()
    }
  }
})

test('Limites do mapa: a água de cada lado termina exatamente na borda do chão e o rio nunca sai dele', () => {
  for (const b of boards) {
    const t = oval(b), L = 150 * b.scale
    for (const c of avaliarTodas(t, [], { passo: 6 }).aceitos.slice(0, 5)) {
      const r = montarTravessia(t, c), pro = r.grupo.getObjectByName('prolongamento')
      pro.updateMatrixWorld(true)
      for (const lado of ['mais', 'menos']) {
        const m = pro.getObjectByName(`prolongamento-${lado}`)
        const pos = m.geometry.getAttribute('position'); let zmax = 0
        for (let i = 0; i < pos.count; i++) zmax = Math.max(zmax, Math.abs(pos.getZ(i)))
        const pontaMundo = mundo(pro, 0, 0, (lado === 'mais' ? 1 : -1) * zmax)
        assert.ok(Math.abs(Math.max(Math.abs(pontaMundo.x), Math.abs(pontaMundo.z)) - L / 2) < 1e-6, `${b.name}: ponta em (${pontaMundo.x.toFixed(2)}, ${pontaMundo.z.toFixed(2)})`)
        assert.ok(Math.abs(pontaMundo.x) <= L / 2 + 1e-6 && Math.abs(pontaMundo.z) <= L / 2 + 1e-6)
      }
      // o rio (±40) cabe no chão
      for (const s of [-40, 40]) { const p = mundo(r.grupo.getObjectByName('rio'), 0, 0, s); assert.ok(Math.abs(p.x) < L / 2 && Math.abs(p.z) < L / 2) }
      r.liberar()
    }
  }
})

test('Par de pontes em mesa grande: o rio é centrado no meio e as duas pontes ficam dentro de ±40', () => {
  const b = boards[2], t = makeTrack([[-44, 28], [44, 28], [44, -28], [-44, -28]], b)
  const c = avaliarTodas(t, []).aceitos.find(k => k.tipo === 'par')
  assert.ok(c, 'candidato par')
  const r = montarTravessia(t, c), rio = r.grupo.getObjectByName('rio')
  for (const p of c.pontes) { const l = rio.worldToLocal(new THREE.Vector3(p.x, 0, p.z)); assert.ok(Math.abs(l.z) <= 40 && Math.abs(l.x) < 0.2, `z local ${l.z}`) }
  assert.ok(Math.hypot(c.pontes[0].x - c.pontes[1].x, c.pontes[0].z - c.pontes[1].z) > 40, 'distância entre pontes > 40: o centro no meio é necessário')
  r.liberar()
})

test('atualizar: a água se mexe com o tempo, é periódica/estável e ignora dt inválido; modo leve tira detalhes e poupa trabalho', () => {
  const t = oval(), c = avaliarPosicao(t, [], 0, 60)
  const r = montarTravessia(t, c), agua = r.grupo.getObjectByName('agua'), y = () => agua.geometry.getAttribute('position').array.slice()
  const y0 = y(); r.atualizar(0.5); const y1 = y(); assert.notDeepEqual(y0, y1)
  r.atualizar(NaN); r.atualizar(-1); r.atualizar(Infinity); assert.deepEqual(y(), y1)
  const l = montarTravessia(t, c, true)
  for (const n of ['pedras', 'vegetacao', 'espuma']) { assert.ok(r.grupo.getObjectByName(n)); assert.equal(l.grupo.getObjectByName(n), undefined) }
  const la = l.grupo.getObjectByName('agua'), a0 = la.geometry.getAttribute('position').array.slice()
  l.atualizar(0.01); assert.deepEqual(la.geometry.getAttribute('position').array, a0, 'leve: ignora passos curtos')
  l.atualizar(0.2); assert.notDeepEqual(la.geometry.getAttribute('position').array, a0)
  let n = 0; r.grupo.traverse(() => n++); let m = 0; l.grupo.traverse(() => m++); assert.ok(m < n)
  r.liberar(); l.liberar()
})

test('liberar: descarta o que é da travessia, poupa a geometria e o material compartilhados da ponte, e é idempotente', () => {
  const t = oval(), c = avaliarPosicao(t, [], 0, 60), r = montarTravessia(t, c)
  const cena = new THREE.Scene(); cena.add(r.grupo)
  const proprios = [], compartilhados = []
  r.grupo.traverse(o => {
    for (const x of [o.geometry, o.material].flat().filter(Boolean)) {
      const lista = o.userData.compartilhado ? compartilhados : proprios, flag = { x, chamado: false }
      x.addEventListener('dispose', () => { flag.chamado = true }); lista.push(flag)
    }
  })
  const instancias = []; r.grupo.traverse(o => { if (o.isInstancedMesh) { const f = { o, n: 0 }; o.addEventListener('dispose', () => f.n++); instancias.push(f) } })
  assert.ok(proprios.length > 5 && compartilhados.length > 0 && instancias.length > 3)
  r.liberar(); r.liberar()
  assert.equal(cena.children.length, 0)
  assert.ok(proprios.every(f => f.chamado), 'geometrias e materiais próprios')
  assert.ok(compartilhados.every(f => !f.chamado), 'ponte.js compartilha geometria e material')
  assert.ok(instancias.every(f => f.n === 1))
  r.atualizar(1) // depois de liberar não faz nada nem lança
})

test('Documentação dos trilhos a ocultar e erros', () => {
  const t = oval(), c = avaliarPosicao(t, [], 0, 60), r = montarTravessia(t, c)
  assert.deepEqual(r.info.ocultar.obrigatorio, []); assert.equal(r.info.trilhos.length, 2)
  for (const tr of r.info.trilhos) { assert.equal(tr.ocultar, false); assert.ok(tr.dormentes >= 47 && tr.dormentes <= 49, `dormentes ${tr.dormentes}`); assert.ok(tr.juntas >= 1) }
  assert.equal(r.info.larguraFaixa, 12)
  for (const ruim of [null, {}, { ok: false }, { pontes: [] }]) assert.throws(() => montarTravessia(t, ruim), TypeError)
  assert.throws(() => montarTravessia(null, c), TypeError)
  assert.throws(() => montarTravessia(t, { ...c, comprimento: 10 }), RangeError)
  assert.throws(() => montarTravessia(t, { ...c, pontes: [{ ...c.pontes[0], x: c.pontes[0].x + 1 }] }), /não está sobre o trilho/)
  assert.throws(() => montarTravessia(t, { ...c, pontes: [{ ...c.pontes[0], yaw: c.pontes[0].yaw + 0.5 }] }), /yaw/)
  assert.throws(() => montarTravessia(t, { ...c, pontes: [c.pontes[0], c.pontes[0], c.pontes[0]] }), RangeError)
  assert.ok(TRAVESSIA.yTrilho === 0.18)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\.|WebGLRenderer/m.test(readFileSync(new URL('../src/travessia.mjs', import.meta.url), 'utf8')))
  r.liberar()
})
