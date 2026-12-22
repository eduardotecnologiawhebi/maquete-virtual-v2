// Rodada 17: fumaça diesel de qualidade (emissão por esforço, dissipação, origem na chaminé real, pausa, troca de perfil, limites, material e luz).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { criarFumaca, PARAMETROS, PONTOS_ESCAPE, LUZ_HORA } from '../src/escape.mjs'
import { profiles } from '../src/quality.js'

const P = PARAMETROS
const loco = () => { const o = new THREE.Object3D(); o.rotation.order = 'YZX'; return o }
const montar = (perfil = profiles.high) => { const cena = new THREE.Scene(), f = criarFumaca({ cena }), o = loco(); f.definirLocomotivas([{ objeto: o, modelo: 1 }]); f.sincronizar(perfil); return { cena, f, o } }
// anda ao longo de -X (frente) com inclinação `incl` (subida/avanço), a `kmh`, por `s` segundos
const andar = (f, o, kmh, s, incl = 0, dt = 1 / 30, yaw = 0) => {
  const u = kmh / 3.6 / 3
  for (let i = 0; i < Math.round(s / dt); i++) {
    o.rotation.y = yaw; o.rotation.z = -Math.atan(incl)
    o.position.x -= Math.cos(yaw) * u * dt * Math.cos(Math.atan(incl)); o.position.z += Math.sin(yaw) * u * dt * Math.cos(Math.atan(incl)); o.position.y += incl * u * dt
    f.atualizar(dt, [{ v: kmh }])
  }
}
const nascimentos = (f, o, kmh, s, incl) => { // conta nascimentos medindo partículas com idade < 0,12 s a cada quadro
  let n = 0; const dt = 1 / 30, u = kmh / 3.6 / 3
  for (let i = 0; i < Math.round(s / dt); i++) { o.rotation.z = -Math.atan(incl); o.position.x -= u * dt; o.position.y += incl * u * dt; f.atualizar(dt, [{ v: kmh }]); n += f.particulas(0).filter(p => p.idade <= dt * 1.01 && p.idade > 0).length }
  return n
}

test('emissão: a subida pede esforço (mais partículas e mais densas) que velocidade estável no plano; a descida quase não emite', () => {
  const plano = montar(), subida = montar(), descida = montar()
  andar(plano.f, plano.o, 30, 6, 0); andar(subida.f, subida.o, 30, 6, 0.09); andar(descida.f, descida.o, 30, 6, -0.09)
  const n0 = nascimentos(plano.f, plano.o, 30, 6, 0), n1 = nascimentos(subida.f, subida.o, 30, 6, 0.09), n2 = nascimentos(descida.f, descida.o, 30, 6, -0.09)
  assert.ok(n1 > n0 * 1.5, `subida ${n1} vs plano ${n0}`); assert.ok(n2 < n0 * 0.6, `descida ${n2} vs plano ${n0}`)
  const amax = f => Math.max(...f.particulas(0).map(p => p.alfa))
  assert.ok(amax(subida.f) > amax(plano.f), 'a subida tem plumas mais densas')
  assert.ok(amax(plano.f) < 0.13, 'em velocidade estável a pluma é discreta')
})

test('emissão: não depende da altitude absoluta (mesma subida a y = 0 e y = 14 dá o mesmo resultado)', () => {
  const a = montar(), b = montar(); b.o.position.y = 14
  const na = nascimentos(a.f, a.o, 30, 8, 0.07), nb = nascimentos(b.f, b.o, 30, 8, 0.07)
  assert.ok(na > 3); assert.equal(na, nb)
  const src = readFileSync(new URL('../src/serra.js', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /p\.y\s*>\s*9/); assert.doesNotMatch(src, /IcosahedronGeometry\(0\.5/); assert.doesNotMatch(src, /puffs/)
  assert.match(src, /criarFumaca/); assert.match(src, /from '\.\/escape\.mjs'/)
})

test('dissipação: depois de parar a pluma some em poucos segundos, com alfa decrescente e tamanho crescente com a idade', () => {
  const { f, o } = montar(); andar(f, o, 35, 5, 0.08)
  const idades = f.particulas(0).filter(p => p.idade > 0.3).sort((a, b) => a.idade - b.idade)
  const m = idades.length >> 1, med = (l, k) => l.reduce((x, p) => x + p[k], 0) / Math.max(1, l.length)
  assert.ok(idades.length >= 6 && med(idades.slice(m), 'tam') > med(idades.slice(0, m), 'tam'), 'as velhas são maiores'); assert.ok(med(idades.slice(m), 'alfa') < med(idades.slice(0, m), 'alfa'), 'e mais transparentes')
  andar(f, o, 0, 1.5, 0); // para (frenagem)
  for (let i = 0; i < 4 * 30; i++) f.atualizar(1 / 30, [{ v: 0 }])
  assert.ok(f.particulasVivas() <= 4, 'parado: só o fio mínimo')
  f.limpar(); for (let i = 0; i < 90; i++) f.atualizar(1 / 30, [{ v: 0 }]); assert.ok(f.particulasVivas() <= 3)
  const vidaMax = P.vidaBaforada * 1.15; assert.ok(vidaMax < 4)
  const mais = f.particulas(0); assert.ok(mais.every(p => p.idade < vidaMax))
})

test('origem: nasce na chaminé real do modelo, inclusive com rampa (pitch) e curva (yaw)', () => {
  for (const [yaw, incl] of [[0, 0], [Math.PI / 3, 0.088], [-1.2, -0.088], [2.4, 0.05]]) {
    const { f, o } = montar(); o.position.set(10, 3, -4); o.rotation.y = yaw; o.rotation.z = -Math.atan(incl); o.updateMatrixWorld(true)
    const esperado = new THREE.Vector3(...PONTOS_ESCAPE[1].local).applyMatrix4(o.matrixWorld)
    f.atualizar(1 / 30, [{ v: 0 }]); for (let i = 0; i < 60 && !f.particulasVivas(); i++) f.atualizar(1 / 30, [{ v: 0 }])
    const p = f.particulas(0)[0]; assert.ok(p, 'nasceu')
    assert.ok(Math.hypot(p.x - esperado.x, p.z - esperado.z) < 0.15 && Math.abs(p.y - esperado.y) < 0.2, `yaw ${yaw} incl ${incl}: ${p.x} ${p.y} ${p.z} vs ${esperado.toArray()}`)
  }
})

test('ré: as partículas herdam o movimento real do escape (não o rumo da locomotiva)', () => {
  const { f, o } = montar(); o.position.x = 0
  for (let i = 0; i < 120; i++) { o.position.x += 0.04; f.atualizar(1 / 30, [{ v: 25 }]) } // frente é −X; anda para +X (de ré)
  const ps = f.particulas(0).filter(p => p.idade < 0.5)
  assert.ok(ps.length > 0); const dx = ps.map(p => p.x - o.position.x); assert.ok(dx.every(d => d < 0.6), 'a nuvem recente fica atrás do escape, no sentido do deslocamento anterior')
})

test('pausa: não emite nem envelhece; ao retomar não há rajada; aba oculta (dt enorme) não gera rajada', () => {
  const { f, o } = montar(); andar(f, o, 30, 4, 0.05)
  const antes = f.particulas(0).length; f.pausar(true); for (let i = 0; i < 300; i++) f.atualizar(1 / 30, [{ v: 30 }])
  assert.equal(f.particulas(0).length, antes); f.pausar(false)
  f.atualizar(1 / 30, [{ v: 30 }]); assert.ok(f.particulas(0).length - antes <= 2, 'retomada sem rajada')
  const n0 = f.particulas(0).length; f.atualizar(30, [{ v: 30 }]) // aba voltou depois de 30 s: dt limitado a dtMaximo
  assert.ok(f.particulas(0).length - n0 <= Math.ceil(P.baseMarcha * P.dtMaximo + P.subidaExtra * P.dtMaximo + P.baforadaMax * P.dtMaximo + 3), 'dt limitado')
  assert.ok(f.particulasVivas() <= 40)
})


test('limites: capacidade fixa, alfa e tamanho dentro das faixas, nada de NaN em 5 minutos de rotina variada, sem alocar buffers', () => {
  const { f, o } = montar(), r = f.recursos, ref = [r.pos, r.alfa, r.tam, r.tom, r.rot, r.variante], attrs = Object.values(r.geo.attributes)
  const rnd = (() => { let a = 7; return () => (a = (a * 1664525 + 1013904223) >>> 0) / 4294967296 })()
  let v = 0
  for (let i = 0; i < 9000; i++) {
    v = Math.max(0, Math.min(40, v + (rnd() - 0.5) * 2)); o.rotation.y += (rnd() - 0.5) * 0.02; o.position.x -= v / 10.8 / 30; o.position.y += (rnd() - 0.5) * 0.01
    f.atualizar(1 / 30, [{ v, suspenso: i % 1500 > 1400 }])
    if (i % 300 === 0) { const ps = f.particulas(0); assert.ok(ps.length <= P.porEmissor); for (const p of ps) { assert.ok(Number.isFinite(p.x + p.y + p.z)); assert.ok(p.alfa >= 0 && p.alfa <= P.alfaBaforada + 1e-6); assert.ok(p.tam >= 0 && p.tam <= P.tamanhoFim * 1.3 + 1e-6) } }
  }
  assert.deepEqual([r.pos, r.alfa, r.tam, r.tom, r.rot, r.variante], ref); assert.deepEqual(Object.values(r.geo.attributes), attrs)
  assert.equal(r.geo.instanceCount, P.porEmissor * 2); assert.equal(f.custo().chamadasDeDesenho, 1); assert.equal(f.custo().texturas, 1)
})

test('material e textura: faixas translúcidas sem escrita de profundidade, nuvem de bordas difusas e irregulares (não um disco), 4 variações', () => {
  const { cena, f } = montar(), m = cena.children[0]
  assert.ok(m.isMesh && m.material.isShaderMaterial && m.material.transparent && m.material.depthWrite === false)
  assert.ok(!m.material.uniforms.uMapa.value.isCompressedTexture); const t = f.recursos.mapa, d = t.image.data, N = 128, a = (x, y) => d[(y * N + x) * 4 + 3]
  assert.equal(t.image.width, 128)
  let bordaMax = 0; for (let v = 0; v < 4; v++) { const ox = (v & 1) * 64, oy = (v >> 1) * 64; for (let i = 0; i < 64; i++) bordaMax = Math.max(bordaMax, a(ox + i, oy), a(ox + i, oy + 63), a(ox, oy + i), a(ox + 63, oy + i)) }
  assert.equal(bordaMax, 0, 'alfa zero nas bordas de cada célula (sem emendas)')
  const celas = [0, 1, 2, 3].map(v => { const ox = (v & 1) * 64, oy = (v >> 1) * 64, s = []; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) s.push(a(ox + i, oy + j)); return s })
  for (const s of celas) { const distintos = new Set(s).size, max = Math.max(...s), cobre = s.filter(x => x > 8).length / s.length; assert.ok(distintos > 60, 'gradiente suave: ' + distintos); assert.ok(max > 120 && cobre > 0.12 && cobre < 0.75, `cobertura ${cobre}`) }
  // irregular: o raio da meia-altura varia com o ângulo (um círculo perfeito teria variação ~0)
  const s0 = celas[0], raios = []; for (let k = 0; k < 24; k++) { const ang = k / 24 * Math.PI * 2; let r = 0; for (; r < 32; r += 0.5) { const x = Math.round(31.5 + r * Math.cos(ang)), y = Math.round(31.5 + r * Math.sin(ang)); if (s0[y * 64 + x] < 40) break } raios.push(r) }
  assert.ok(Math.max(...raios) - Math.min(...raios) > 4, 'contorno irregular')
  let dif = 0; for (let i = 0; i < 4096; i++) dif += Math.abs(celas[0][i] - celas[1][i]); assert.ok(dif / 4096 > 8, 'variações diferentes')
})

test('luz: à noite a cor da fumaça é multiplicada por uma luz escura (nada de brilho próprio); alfa não sobe', () => {
  const { cena, f } = montar(), u = cena.children[0].material.uniforms.uLuz.value
  f.definirLuz('dia'); const dia = u.length(); f.definirLuz('noite'); const noite = u.length(); f.definirLuz('tarde'); assert.ok(u.x > u.z, 'tarde quente')
  assert.ok(noite < dia * 0.4, `${noite} < ${dia}`); assert.ok(Math.max(...LUZ_HORA.noite) <= 0.4)
  const frag = cena.children[0].material.fragmentShader; assert.match(frag, /vec3\(vT\)\*uLuz/); assert.doesNotMatch(frag, /emissive|additive|AdditiveBlending/i)
  assert.notEqual(cena.children[0].material.blending, THREE.AdditiveBlending)
})

test('câmera interna (cabine e último vagão): a fumaça perto da lente some; foco e suavização da rodada 16 não são tocados', () => {
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), f = criarFumaca({ cena, camera: cam }), o = loco(); f.definirLocomotivas([{ objeto: o, modelo: 0 }]); f.sincronizar(profiles.high)
  cam.position.set(-1.4, 1.9, 0); f.definirCamera(cam, true); for (let i = 0; i < 90; i++) f.atualizar(1 / 30, [{ v: 30 }])
  for (const p of f.particulas(0)) { const d = Math.hypot(p.x + 1.4, p.y - 1.9, p.z); if (d < 1.5) assert.equal(p.alfa, 0) }
  for (const arq of ['serra.js', 'bridge.js', 'view.js']) assert.match(readFileSync(new URL('../src/' + arq, import.meta.url), 'utf8'), /miniatura|focoMiniatura|quality\.profile\.blur/)
})
