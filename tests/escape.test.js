import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { criarFumaca, PONTOS_ESCAPE, AREAS_EVITADAS, PARAMETROS, ehAlto, dentroDoTunel } from '../src/escape.mjs'
import { profiles, qualityControl } from '../src/quality.js'

const loco = (x = 0, z = 0, ry = 0) => { const o = new THREE.Object3D(); o.position.set(x, 0, z); o.rotation.y = ry; return o }
const montar = (n = 1, perfil = profiles.high) => {
  const cena = new THREE.Scene(), f = criarFumaca({ cena }), locos = Array.from({ length: n }, (_, i) => loco(i * 20, 0, 0))
  f.definirLocomotivas(locos.map((objeto, i) => ({ objeto, modelo: i % 3 }))); f.sincronizar(perfil); return { cena, f, locos }
}
const rodar = (f, locos, vs, s, dt = 1 / 30, mover = null) => { for (let i = 0; i < Math.round(s / dt); i++) { const v = typeof vs === 'function' ? vs(i * dt) : vs; mover?.(locos, v, dt); f.atualizar(dt, locos.map((_, j) => ({ v: Array.isArray(v) ? v[j] : v }))) } }



test('aceleração, velocidade constante e parada: baforada ao arrancar, fio fino em marcha, quase nada parado ou frenando', () => {
  const { f, locos } = montar(1)
  rodar(f, locos, 0, 3); const parada = f.particulasVivas()
  rodar(f, locos, t => Math.min(40, t * 8), 5) // arranque forte
  const arranque = f.particulas(0), alfaMaxArr = Math.max(...arranque.map(p => p.alfa))
  rodar(f, locos, 40, 8); const marcha = f.particulas(0), alfaMarcha = Math.max(...marcha.map(p => p.alfa))
  assert.ok(alfaMaxArr > 0.15, `baforada visível: ${alfaMaxArr}`); assert.ok(alfaMarcha < 0.13 && alfaMarcha > 0, `fio fino em marcha: ${alfaMarcha}`)
  assert.ok(parada <= 4, `parado emite pouquíssimo: ${parada}`); assert.ok(f.particulasVivas() < 40, 'sem nuvem contínua (≤ 40 por emissor)')
  rodar(f, locos, t => Math.max(0, 40 - t * 12), 3.4); rodar(f, locos, 0, 4); assert.ok(f.particulasVivas() <= 4, 'dissipa depois de frear')
})


test('pausa congela (posições e idades) e retomada continua de onde parou', () => {
  const { f, locos } = montar(1); rodar(f, locos, 30, 3)
  const a = f.particulas(0).map(p => [p.x, p.y, p.z, p.alfa, p.idade]); f.pausar(true); rodar(f, locos, 30, 2)
  assert.deepEqual(f.particulas(0).map(p => [p.x, p.y, p.z, p.alfa, p.idade]), a); assert.equal(f.custo().atualizacoes, 90)
  f.pausar(false); rodar(f, locos, 30, 0.5); assert.ok(f.particulas(0).some((p, i) => p.idade > (a[i]?.[4] ?? 0)))
})

test('dois emissores independentes: velocidades e esperas diferentes, buffers separados', () => {
  const { f, locos } = montar(2)
  for (let i = 0; i < 180; i++) f.atualizar(1 / 30, [{ v: 38 }, { v: 0, suspenso: true }]) // B espera dentro de um túnel: nada nasce
  const A = f.particulas(0), B = f.particulas(1)
  assert.ok(A.length >= 3 && B.length === 0, `A ${A.length} B ${B.length}`); assert.ok(A.every(p => p.x < 12), 'A perto da sua locomotiva')
  for (let i = 0; i < 90; i++) f.atualizar(1 / 30, [{ v: 38 }, { v: 20 }]); assert.ok(f.particulas(1).length >= 1 && f.particulas(1).every(p => p.x > 12), 'B perto da sua locomotiva')
  assert.equal(f.custo().chamadasDeDesenho, 1); assert.equal(f.custo().particulasMax, 80)
  f.limpar(); assert.equal(f.particulasVivas(), 0)
  assert.throws(() => f.definirLocomotivas([{}, {}, {}]), RangeError)
})

test('túnel suspende emissão; reposicionar limpa; reiniciar (limpar) zera', () => {
  const { f, locos } = montar(1)
  rodar(f, locos, 30, 2); const vivas = f.particulasVivas()
  f.limpar(); for (let i = 0; i < 90; i++) f.atualizar(1 / 30, [{ v: 30, suspenso: true }]); assert.equal(f.particulasVivas(), 0, 'dentro do túnel não nasce nada'); assert.ok(vivas > 0)
  rodar(f, locos, 30, 2); locos[0].position.x += 80; f.atualizar(1 / 30, [{ v: 30 }]); assert.ok(f.particulas(0).every(p => Math.abs(p.x - locos[0].position.x) < 2), 'teleporte: a fumaça antiga some')
  assert.ok(dentroDoTunel({ x: 0, z: 0, yaw: 0 }, 3, 0.5) && !dentroDoTunel({ x: 0, z: 0, yaw: 0 }, 9, 0) && !dentroDoTunel(null, 0, 0))
})

test('câmera interna: nada cobre o para-brisa (partículas próximas ficam transparentes)', () => {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), f = criarFumaca({ cena, camera: cam }), o = loco()
  f.definirLocomotivas([{ objeto: o, modelo: 0 }]); f.sincronizar(profiles.high)
  // ré com a câmera da cabine atrás do escape: a cabine passa onde a fumaça acabou de nascer
  cam.position.set(-1.48, 1.51, 0); f.definirCamera(cam, true)
  for (let i = 0; i < 120; i++) { f.atualizar(1 / 30, [{ v: 30 }]) }
  for (const p of f.particulas(0)) { const d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z); if (d < 1.5) assert.equal(p.alfa, 0); else if (d < 4.5) assert.ok(p.alfa <= 0.11) }
  f.definirCamera(cam, false); f.atualizar(1 / 30, [{ v: 30 }]); assert.ok(f.particulas(0).some(p => p.alfa > 0))
})


test('custo: 1 chamada de desenho e ≤ 80 partículas para dois trens; sem alocação por quadro', () => {
  const { f, locos } = montar(2), r = f.recursos, arrays = [r.pos, r.alfa, r.tam, r.tom, r.idade], attrs = Object.values(r.geo.attributes)
  rodar(f, locos, [38, 20], 2)
  const antes = process.memoryUsage().heapUsed; rodar(f, locos, [38, 20], 60, 1 / 60); const depois = process.memoryUsage().heapUsed
  assert.ok(depois - antes < 6e6, `heap +${((depois - antes) / 1e6).toFixed(1)} MB em 3600 quadros`)
  assert.deepEqual([r.pos, r.alfa, r.tam, r.tom, r.idade], arrays); assert.deepEqual(Object.values(r.geo.attributes), attrs)
  assert.ok(f.particulasVivas() <= 80); assert.equal(f.custo().chamadasDeDesenho, 1); assert.equal(PARAMETROS.porEmissor * 2, 80)
})
