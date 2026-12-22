import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { criarSinais, CORES_AGULHA } from '../src/sinais.mjs'
import { criarMapa } from '../src/mapas.mjs'
import { criarSimulacao as blocos } from '../src/blocos.mjs'
import { criarSimulacao as encontro } from '../src/encontro.mjs'

const contar = g => { let m = new Set(), geo = new Set(), n = 0; g.traverse(o => { n++; if (o.material) m.add(o.material); if (o.geometry) geo.add(o.geometry) }); return { n, m: m.size, geo: geo.size } }

test('um sinal por entrada de bloco, voltado para o trem; modo leve tem menos peças', () => {
  for (const id of ['blocos', 'encontro']) {
    const mapa = criarMapa(id), cheio = criarSinais(mapa), leve = criarSinais(mapa, { leve: true })
    const defs = mapa.sinaisTodos ?? mapa.sinais // 'encontro' cria também os sinais do percurso em oito (ocultos no Original)
    assert.equal(cheio.info.sinais, defs.length); assert.equal(leve.info.sinais, defs.filter(s => s.tipo === 'principal').length)
    assert.ok(cheio.info.avisos > 0 && leve.info.avisos === 0 && cheio.info.agulhas === mapa.agulhas.length && leve.info.agulhas === 0)
    assert.ok(contar(leve.grupo).n < contar(cheio.grupo).n)
    for (const s of defs) {
      const obj = cheio.grupo.getObjectByName('sinal-' + s.id), lente = new THREE.Vector3(1, 0, 0).applyQuaternion(obj.quaternion), rumo = new THREE.Vector3(-Math.cos(s.rotacaoY), 0, Math.sin(s.rotacaoY))
      assert.ok(Math.abs(obj.position.x - s.x) < 1e-9 && Math.abs(obj.position.z - s.z) < 1e-9); assert.ok(lente.dot(rumo) < -0.999, `${s.id}: a lente olha contra o rumo do trem`)
    }
    cheio.liberar(); leve.liberar()
  }
})

test('aspectos seguem o núcleo em todos os quadros; uma lente acesa por vez; nada é criado durante a simulação', () => {
  const sim = blocos(), mapa = sim.mapa, s = criarSinais(mapa); const antes = contar(s.grupo)
  const vistos = new Set()
  for (let i = 0; i < 400 * 10; i++) {
    sim.atualizar(0.1)
    if (i % 3) continue
    const e = sim.obterEstado(); s.atualizar(e)
    for (const x of e.sinais) {
      assert.equal(s.aspectoDe(x.id), x.aspecto); vistos.add(x.aspecto)
      const obj = s.grupo.getObjectByName('sinal-' + x.id), acesas = ['pare', 'atencao', 'livre'].filter(n => obj.getObjectByName('lente-' + n).material.emissiveIntensity > 0)
      assert.deepEqual(acesas, [x.aspecto])
    }
  }
  assert.deepEqual([...vistos].sort(), ['atencao', 'livre', 'pare'])
  assert.deepEqual(contar(s.grupo), antes); s.liberar()
})

test('marcadores de agulha: cores do jogo e trava sob o trem', () => {
  const mapa = criarMapa('blocos'), s = criarSinais(mapa), fake = (pos, ocupada) => ({ sinais: [], agulhas: [{ id: 'J1', posicao: pos, ocupada }, { id: 'J2', posicao: 'principal', ocupada: false }] })
  s.atualizar(fake('principal', false)); assert.equal(s.posicaoDaAgulha('J1'), 'principal')
  assert.equal(s.grupo.getObjectByName('agulha-J1').children[2].material.color.getHex(), CORES_AGULHA.principal)
  s.atualizar(fake('desvio', true)); assert.equal(s.posicaoDaAgulha('J1'), 'principal'); assert.equal(s.retidas('J1'), 1) // sob um vagão: não troca
  s.atualizar(fake('desvio', false)); assert.equal(s.posicaoDaAgulha('J1'), 'desvio'); assert.equal(s.grupo.getObjectByName('agulha-J1').children[2].material.color.getHex(), CORES_AGULHA.desvio)
  // no encontro as cores são por trem
  const e = criarMapa('encontro'), s2 = criarSinais(e); s2.atualizar({ sinais: [], agulhas: [{ id: 'S1', posicao: 'B', ocupada: false }] }); assert.equal(s2.grupo.getObjectByName('agulha-S1').children[2].material.color.getHex(), CORES_AGULHA.B)
  // com simulação real nunca houve retenção (o núcleo já só troca com o bloco livre)
  const sim = blocos(), s3 = criarSinais(sim.mapa); let r = 0
  for (let i = 0; i < 3000; i++) { sim.atualizar(0.1); s3.atualizar(sim.obterEstado()) }
  r = s3.retidas('J1') + s3.retidas('J2'); assert.equal(r, 0); s.liberar(); s2.liberar(); s3.liberar()
})

test('encontro: sinais alinhados ao sentido de cada trem e ao dono do trecho único', () => {
  const sim = encontro(), s = criarSinais(sim.mapa); let viuPareA = false, viuPareB = false
  sim.definirVelocidade('A', 26); sim.definirVelocidade('B', 24)
  for (let i = 0; i < 900 * 10; i++) { sim.atualizar(0.1); const e = sim.obterEstado(); s.atualizar(e); const dono = e.blocos[0].dono
    for (const x of e.sinais) { if (x.tipo !== 'principal') continue; if (x.aspecto === 'pare') { assert.ok(dono && (dono !== x.rota || x.trem === null), `${x.id} vermelho sem o outro como dono`); if (x.rota === 'A') viuPareA = true; else viuPareB = true } else if (dono && dono !== x.rota && x.trem === x.rota) assert.fail(`${x.id} ${x.aspecto} com o trecho do outro`) } }
  assert.ok(viuPareA || viuPareB); s.liberar()
})

test('liberar: descarta o que é próprio, é idempotente e preserva o compartilhado; sem DOM', () => {
  const mapa = criarMapa('blocos'), s = criarSinais(mapa); let proprios = 0, compart = 0
  const geos = new Set(); s.grupo.traverse(o => { if (o.isInstancedMesh) geos.add(o.geometry) })
  for (const g of geos) g.addEventListener('dispose', () => compart++)
  s.grupo.traverse(o => { if (o.isMesh && (o.name.startsWith('lente-') || !o.isInstancedMesh)) o.material.addEventListener?.('dispose', () => proprios++) })
  s.liberar(); s.liberar(); assert.ok(proprios > 0 && compart === 0, `${proprios} próprios, ${compart} compartilhados`); assert.equal(s.grupo.children.length, 0)
  assert.deepEqual(s.atualizar({ sinais: [] }), { mudaram: 0 }); assert.throws(() => criarSinais(null), TypeError)
  assert.ok(!/\bdocument\.|window\.|process\b|import\.meta|localStorage/.test(readFileSync(new URL('../src/sinais.mjs', import.meta.url), 'utf8')))
})
