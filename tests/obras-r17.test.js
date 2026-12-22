// Rodada 17: rochas e encostas, água e margens, pilares e encontros, galpões e pátio (materiais, geometria e folgas).
import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { texturasObra, materialObra, GERADORES, TAMANHO, definirDetalheObra, detalheObraAtivo, texturaEspuma } from '../src/texturas-obra.js'
import { GERADORES as GERA_SERRA } from '../src/serra-textura.js'
import { construirPilares, construirRiacho, geometriaPedra } from '../src/serra-cena.js'
import * as G from '../src/serra-geo.mjs'
import * as V from '../src/serra-visual.mjs'
import { criarPonte } from '../src/ponte.js'
import { criarArmazem, ARMAZEM } from '../src/armazem.js'
import { criarRio, RIO, bordaX } from '../src/agua.js'
import { PATIO, objetosDoPatio, caixasMeioFio } from '../src/detalhes-patio.mjs'
import { routes } from '../src/bridge-routes.js'

const estat = (fn, n = 64) => { const v = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = fn((i + 0.5) / n, (j + 0.5) / n); v.push((c[0] + c[1] + c[2]) / 3) } const m = v.reduce((a, b) => a + b, 0) / v.length; return { m, sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length), min: Math.min(...v), max: Math.max(...v) } }
const malhas = g => { const r = []; g.traverse(o => { if (o.isMesh) r.push(o) }); return r }
const caixa = o => new THREE.Box3().setFromObject(o)

// ---------------------------------------------------------------------------------------------------------------- materiais compartilhados
test('Texturas de obra: 4 tipos ladrilháveis com granulação, juntas e média neutra; mipmaps e anisotropia; compartilhadas (cache)', () => {
  const t = texturasObra(); assert.deepEqual(Object.keys(t).sort(), ['alvenaria', 'chapa', 'concreto', 'tijolo'])
  assert.equal(t, texturasObra(), 'mesmo objeto em todo o app')
  for (const [nome, tex] of Object.entries(t)) {
    assert.equal(tex.image.width, TAMANHO); assert.ok(tex.generateMipmaps && tex.anisotropy >= 4 && tex.wrapS === THREE.RepeatWrapping, nome)
    const e = estat(GERADORES[nome]); assert.ok(e.m > 0.8 && e.m < 1.4 && e.sd > 0.04 && e.min < e.m * 0.8, `${nome} ${JSON.stringify(e)}`)
    for (const k of [0.13, 0.5, 0.87]) { const a = GERADORES[nome](0.0005, k), b = GERADORES[nome](0.9995, k); const d = Math.abs(a[0] - b[0]); assert.ok(d < 0.5, `${nome} emenda em u (${d})`) }
  }
  assert.ok(texturaEspuma().image.data.some((x, i) => i % 4 === 1 && x > 200) && texturaEspuma().image.data.some((x, i) => i % 4 === 1 && x === 0))
})

test('materialObra: opaco, sem map (a amostra é triplanar por shader), com instância e detalhe no Alto; tipo inválido recusado', () => {
  const m = materialObra({ tipo: 'tijolo', ladrilho: 1.6, agua: { y: -2.5, faixa: 0.5 } })
  assert.ok(m.isMeshStandardMaterial && m.map === null && !m.transparent && m.opacity === 1)
  const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>' }; m.onBeforeCompile(sh)
  assert.match(sh.vertexShader, /USE_INSTANCING/); assert.match(sh.fragmentShader, /uTexObra/); assert.match(sh.fragmentShader, /uDetalhe > 0\.5/)
  assert.equal(sh.uniforms.uAgua.value.x, -2.5); assert.equal(sh.uniforms.uLadrilho.value, 1.6)
  definirDetalheObra(false); assert.equal(sh.uniforms.uDetalhe.value, 0); assert.equal(detalheObraAtivo(), false); definirDetalheObra(true); assert.equal(sh.uniforms.uDetalhe.value, 1)
  assert.throws(() => materialObra({ tipo: 'x' }), RangeError)
})

// ---------------------------------------------------------------------------------------------------------------- 1. rochas e encostas
test('Rocha da encosta: granulação, fraturas escuras, variação de tom e ladrilho contínuo; transição por altura só com detalhe', () => {
  const e = estat(GERA_SERRA.rocha, 96)
  assert.ok(e.sd > 12 && e.max - e.min > 90 && e.min < e.m * 0.6, JSON.stringify(e)) // valores 0-255
  for (const k of [0.2, 0.6]) { const a = GERA_SERRA.rocha(0.0004, k), b = GERA_SERRA.rocha(0.9996, k); assert.ok(Math.abs(a[0] - b[0]) < 70, 'emenda em u') }
  const tons = new Set(); for (let i = 0; i < 40; i++) tons.add(Math.round(GERA_SERRA.rocha(i / 40, 0.31)[0] / 8)); assert.ok(tons.size > 6, 'tons variados')
})

test('Blocos de pedra: geometria fraturada (facetas planas, base e topo cortados), assentada no terreno, fora da via e da estação', () => {
  const g = geometriaPedra(); assert.equal(g, geometriaPedra()); const p = g.attributes.position
  let ymin = Infinity, ymax = -Infinity, r = []; for (let i = 0; i < p.count; i++) { ymin = Math.min(ymin, p.getY(i)); ymax = Math.max(ymax, p.getY(i)); r.push(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))) }
  assert.ok(ymin >= -0.62 - 1e-6 && ymax <= 0.5 + 1e-6, 'base e topo achatados'); assert.ok(Math.max(...r) - Math.min(...r) > 0.2, 'não é uma esfera')
  assert.ok(g.attributes.normal && !g.index, 'facetas planas (não indexada)')
  const pedras = V.planejarPedras()
  for (const t of pedras) {
    const fundo = t.y - 0.62 * t.sy * 1.1, chao = G.alturaTerreno(t.x, t.z)
    assert.ok(fundo <= chao + 0.05 && fundo >= chao - 1.2, `pedra ${t.x.toFixed(1)},${t.z.toFixed(1)} fundo ${fundo.toFixed(2)} chão ${chao.toFixed(2)}`) // nunca flutua
    assert.ok(G.leito(t.x, t.z, 12).d >= 4.2 - 1e-6, 'fora da faixa dos trilhos')
  }
})

// ---------------------------------------------------------------------------------------------------------------- 2. água e margens
test('Riacho da serra: largura e área preservadas; margem rasa e leito fundo; espuma só junto a obstáculos dentro d\'água', () => {
  const tex = new Proxy({}, { get: () => ({}) }), r = construirRiacho(tex), { agua, espuma, obstaculos } = r.userData
  const b = caixa(agua); assert.ok(b.min.x >= -135 - 1e-6 && b.max.x <= 140.01 + 1e-6)
  const p = agua.geometry.attributes.position, c = agua.geometry.attributes.color
  let rasoA = Infinity, fundoA = 0, fundoLum = 0, rasoLum = 0
  for (let i = 0; i < p.count; i++) { const lat = p.getZ(i) - G.leitoCentral(p.getX(i)); assert.ok(Math.abs(lat) <= 4.51); assert.ok(Math.abs(p.getY(i) - V.NIVEL_AGUA) < 1e-5) }
  const nv = p.count, lum = i => c.getX(i) + c.getY(i) + c.getZ(i); let nr = 0, nf = 0
  for (let i = 0; i < nv; i++) { const a = c.getW(i); if (a > 0.3 && a < 0.5) { rasoLum += lum(i); nr++ } if (a > 0.62) { fundoLum += lum(i); nf++ } }
  assert.ok(nr > 20 && nf > 20); assert.ok(fundoLum / nf < rasoLum / nr * 0.8, 'leito fundo mais escuro e mais opaco que a margem rasa')
  assert.ok(agua.geometry.index.count > 3000, 'área útil: ' + agua.geometry.index.count)
  assert.ok(obstaculos.length >= 1 && espuma.count === obstaculos.length)
  for (const o of obstaculos) { const meia = V.meiaLarguraRiacho(o.x, o.z < G.leitoCentral(o.x) ? -1 : 1); assert.ok(Math.abs(o.z - G.leitoCentral(o.x)) < meia + 0.6) }
  assert.ok(agua.material.transparent && agua.material.depthWrite === false && agua.material.roughness >= 0.3, 'sem cintilação de brilho agudo')
  const sh = { uniforms: {}, fragmentShader: '#include <common>\n#include <map_fragment>\n#include <opaque_fragment>' }; agua.material.onBeforeCompile(sh)
  assert.match(sh.fragmentShader, /uT \* 0\.045/); assert.match(sh.fragmentShader, /uCeu/)
  r.userData.atualizar(1, 'dia'); const dia = sh.uniforms.uCeu.value.length(); r.userData.atualizar(0, 'noite'); const noite = sh.uniforms.uCeu.value.length()
  assert.ok(noite < dia * 0.2, 'reflexo escuro à noite (sem água neon)'); const t0 = sh.uniforms.uT.value; r.userData.atualizar(0, 'noite'); assert.equal(sh.uniforms.uT.value, t0, 'pausa congela a correnteza')
})

test('Rio das pontes: margem rasa/leito fundo por cor, espuma nas pedras dentro d\'água, noite mais escura, folgas dos pilares e da ponte mantidas', () => {
  const rio = criarRio(), agua = rio.grupo.getObjectByName('agua'), cor = agua.geometry.attributes.color
  rio.atualizar(2); const m = a => { let s = 0; for (let i = 0; i < a.count; i++) s += a.getX(i) + a.getY(i) + a.getZ(i); return s / a.count }
  const dia = m(cor), p = agua.geometry.attributes.position; let centro = 0, borda = 0, nc = 0, nb = 0
  for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), z = p.getZ(i), l = cor.getX(i) + cor.getY(i) + cor.getZ(i); if (x < 1.5) { centro += l; nc++ } else if (x > bordaX(z, 1) - 0.4 && x < bordaX(z, 1)) { borda += l; nb++ } }
  assert.ok(nc > 50 && nb > 50 && borda / nb > centro / nc, 'borda rasa mais clara que o leito fundo')
  rio.definirHora('noite'); rio.atualizar(3); assert.ok(m(cor) < dia * 0.75, 'noite mais escura')
  rio.definirHora('dia')
  const esp = rio.grupo.getObjectByName('espuma'), pe = esp.getObjectByName('espuma-pedras'); assert.ok(pe && pe.count >= 3)
  const mm = new THREE.Matrix4(), v = new THREE.Vector3()
  for (let i = 0; i < pe.count; i++) { pe.getMatrixAt(i, mm); v.setFromMatrixPosition(mm); assert.ok(Math.abs(v.y - (RIO.superficie + 0.016)) < 1e-6); assert.ok(Math.abs(v.z) >= 2.3, 'fora do corredor da ponte'); assert.ok(Math.abs(v.x) <= RIO.meiaLargura) }
})

// ---------------------------------------------------------------------------------------------------------------- 3. pilares e encontros
test('Pilares da serra: alvenaria texturizada com marca de umidade no nível do riacho; cordões salientes sob o tabuleiro; apoio e vãos preservados', () => {
  const m = construirPilares(), mat = m.material
  assert.equal(m.name, 'pilares'); assert.ok(mat.isMeshStandardMaterial && mat.map === null && mat.userData.obra.tipo === 'alvenaria' && mat.userData.obra.agua.y === V.NIVEL_AGUA)
  const b = caixa(m); assert.ok(Math.abs(b.min.y - (-1)) < 1e-6 && Math.abs(b.max.y - 7) < 1e-6, `y ${b.min.y}..${b.max.y}`) // mesmas alturas de antes: apoio no vale e topo no tabuleiro
  assert.ok(b.min.x >= -2.2 && b.max.x <= 2.2 && b.min.z >= -14.1 && b.max.z <= 14.1, 'mesma pegada')
  const p = m.geometry.attributes.position; let maxCordao = -Infinity
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (Math.abs(y - 3.6) < 0.1 || Math.abs(y - 1.2) < 0.1 || Math.abs(y - 4.4) < 0.1) maxCordao = Math.max(maxCordao, y) }
  assert.ok(maxCordao < 6.1, 'nada novo invade a estrutura do tabuleiro (base em y 6,16)')
  // folga dos trens: nenhuma face dos pilares entra no gabarito x ±1,0 da via acima do vale
  let dentro = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 1.0 && Math.abs(p.getZ(i)) < 11 && Math.abs(p.getZ(i)) > 0.5 && !(Math.abs(Math.abs(p.getZ(i)) - 6) < 0.6)) dentro++
  assert.equal(dentro, 0)
})

test('Ponte metálica: concreto dos pilares e encontros com textura e umidade na linha d\'água (-2,5); aço sem textura; passagem livre e contagem de desenho mantidas', () => {
  const ponte = criarPonte(), ms = malhas(ponte), concreto = ms.filter(x => x.material.userData.obra)
  assert.ok(concreto.length >= 1 && concreto.every(x => x.parent.name === 'pilares' && x.material.userData.obra.tipo === 'concreto' && x.material.userData.obra.agua.y === -2.5))
  for (const x of ms.filter(x => !x.material.userData.obra)) assert.equal(x.material.map, null)
  assert.ok(ms.length <= 15, 'desenhos ' + ms.length); for (const x of ms) assert.ok(!x.material.transparent)
  const b = caixa(ponte.getObjectByName('pilares')); assert.ok(Math.abs(b.min.y + 3) < 1e-6 && b.max.y < -0.84 + 1e-6, 'abaixo do tabuleiro')
})

// ---------------------------------------------------------------------------------------------------------------- 4. galpões
test('Galpão: tijolo, fundação/doca em concreto e telhado em chapa com textura; calhas, tubos, peitoris e vergas dentro dos limites; ≤ 15 desenhos', () => {
  const a = criarArmazem(), ms = malhas(a), tipos = new Set(ms.filter(x => x.material.userData.obra).map(x => x.material.userData.obra.tipo))
  for (const t of ['tijolo', 'concreto', 'chapa']) assert.ok(tipos.has(t), t)
  assert.ok(ms.length <= 15, 'desenhos ' + ms.length); for (const x of ms) { assert.equal(x.material.map, null); assert.ok(!x.material.transparent && x.material.opacity === 1) }
  const b = caixa(a); assert.ok(b.min.x >= -ARMAZEM.x - 1e-6 && b.max.x <= ARMAZEM.x + 1e-6 && b.min.z >= -ARMAZEM.z - 1e-6 && b.max.z <= ARMAZEM.z + 1e-6 && b.min.y >= -1e-6 && b.max.y <= ARMAZEM.altura + 1e-6, b.min.toArray() + ' ' + b.max.toArray())
  const telhado = a.getObjectByName('telhado'); assert.ok(malhas(telhado).some(x => x.material.userData.obra?.tipo === 'chapa'))
  const predio = a.getObjectByName('predio'); assert.ok(malhas(predio).reduce((s, x) => s + x.count, 0) > 150, 'detalhes de esquadria e fundação')
})

test('Pátio dos galpões: paletes, barris e meio-fio longe da via (≥ 1,2 u), da estrada e da cancela; nada no eixo da via', () => {
  const pts = []; for (const r of routes) { const n = Math.ceil(r.length / 0.25); for (let i = 0; i < n; i++) pts.push(r.route(i * r.length / n)) }
  let min = Infinity
  for (const o of objetosDoPatio()) { assert.ok(Math.abs(o.x) - o.r >= 15.8, 'longe da estrada em x = 14 (borda em 15,15)'); assert.ok(o.z <= -3.2); for (const p of pts) min = Math.min(min, Math.hypot(p[0] - o.x, p[1] - o.z) - o.r) }
  for (const k of caixasMeioFio()) { assert.ok(k.z + k.d / 2 <= -1.5 + 1e-6 || k.d > 1, 'fora do eixo'); assert.ok(!(k.x + k.w / 2 > 12.85 && k.x - k.w / 2 < 15.15 && k.z + k.d / 2 > -7.5 && k.z - k.d / 2 < 13.5), 'meio-fio fora da estrada'); for (const p of pts) { const dx = Math.max(Math.abs(p[0] - k.x) - k.w / 2, 0), dz = Math.max(Math.abs(p[1] - k.z) - k.d / 2, 0); min = Math.min(min, Math.hypot(dx, dz)) } }
  assert.ok(min >= 1.2, 'folga mínima à via ' + min); assert.equal(PATIO.paletes.length, 4)
})

test('ponte-visual.js (só roda no navegador): declarações não ficam comentadas por engano; luzes de janela âmbar contidas; pátio usa o módulo puro', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../src/ponte-visual.js', import.meta.url), 'utf8')
  for (const l of src.split('\n')) if (/lista=\[\]/.test(l)) assert.ok(!/\/\/.*lista=\[\]/.test(l), 'declaração dentro de comentário: ' + l)
  assert.match(src, /0xe3a85e/); assert.match(src, /from '\.\/detalhes-patio\.mjs'/); assert.match(src, /const det=detalhesDoPatio\(\);scene\.add\(det\)/)
  assert.doesNotMatch(src, /color:0xffd48a/) // era o amarelo vivo das janelas
})

