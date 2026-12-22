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
import { criarCurso, distanciaAoEixo } from '../src/curso.mjs'
import { criarSolo, recortarSolo, filtrarDetalhes, regiaoFora, areaDoCorredorNoChao } from '../src/terreno.mjs'

const exemplo = n => { const s = separar(rivers[n].codigo), d = decode(s.codigo); return { d, c: avaliarPosicao(d.track, d.items, s.rio.index, s.rio.tick) } }
const diagonal = () => { // retângulo girado 35° na mesa Ampliada: retas a 55°/145° e candidatos 'par'
  const a = 35 * Math.PI / 180, b = boards[1]
  const t = makeTrack([[22, 12], [-22, 12], [-22, -12], [22, -12]].map(([x, z]) => [Math.round(x * Math.cos(a) - z * Math.sin(a)), Math.round(x * Math.sin(a) + z * Math.cos(a))]), b)
  return { t, c: avaliarTodas(t, [], { passo: 2 }).aceitos.find(c => c.tipo === 'par' && c.tick > 60 && c.tick < 80) || avaliarTodas(t, [], { passo: 2 }).aceitos.find(c => c.tipo === 'par') }
}
const casos = () => {
  const out = []
  for (const n of [0, 2]) { const { d, c } = exemplo(n); for (const curva of [0, 1, 2]) out.push([`${rivers[n].nome} curva ${curva}`, criarCurso(d.track, c, { curva, semente: 4 })]) }
  const { t, c } = diagonal(); for (const curva of [0, 1, 2]) out.push([`diagonal curva ${curva}`, criarCurso(t, c, { curva, semente: 9 })])
  return out
}
const areaTri = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
function triangulosDe(g) { // [[ [x,z],[x,z],[x,z] ], …] em coordenadas XZ
  const p = g.getAttribute('position'), idx = g.index, n = (idx ? idx.count : p.count) / 3, v = i => [p.getX(i), p.getZ(i)], out = []
  for (let t = 0; t < n; t++) out.push([0, 1, 2].map(k => v(idx ? idx.getX(t * 3 + k) : t * 3 + k)))
  return out
}
const dentroTri = (q, [a, b, c]) => { const d1 = areaTri(a, b, q), d2 = areaTri(b, c, q), d3 = areaTri(c, a, q); return (d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9) || (d1 <= 1e-9 && d2 <= 1e-9 && d3 <= 1e-9) }
const rnd = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
// recorte do quadrado pelo corredor feito de outro jeito (Sutherland–Hodgman do polígono do corredor pelo quadrado)
function areaCorredorIndependente(k, H) {
  let poli = k.poligonos.corredor.map(p => p.slice())
  for (const [f, lim] of [[p => H - p[0], 0], [p => p[0] + H, 0], [p => H - p[1], 0], [p => p[1] + H, 0]]) {
    const ent = poli; poli = []
    for (let i = 0; i < ent.length; i++) {
      const p = ent[i], q = ent[(i + 1) % ent.length], fp = f(p) - lim, fq = f(q) - lim
      if (fp >= 0) poli.push(p)
      if ((fp > 0 && fq < 0) || (fp < 0 && fq > 0)) { const t = fp / (fp - fq); poli.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) }
    }
  }
  let s = 0; for (let i = 0; i < poli.length; i++) { const a = poli[i], b = poli[(i + 1) % poli.length]; s += a[0] * b[1] - b[0] * a[1] } return Math.abs(s) / 2
}
// topologia: arestas com chave soldada; devolve { internas2, bordas:[[a,b]], ruins }
function topologia(g) {
  const p = g.getAttribute('position'), idx = g.index, q = v => Math.round(v * 1e5), K = i => q(p.getX(i)) + ',' + q(p.getZ(i))
  const n = idx.count / 3, mapa = new Map(); let ruins = 0
  for (let t = 0; t < n; t++) {
    const ks = [0, 1, 2].map(k => idx.getX(t * 3 + k))
    for (let e = 0; e < 3; e++) { const a = K(ks[e]), b = K(ks[(e + 1) % 3]); if (a === b) { ruins++; continue } const ch = a < b ? a + '|' + b : b + '|' + a; const m = mapa.get(ch) || { c: 0, dir: [], a: ks[e], b: ks[(e + 1) % 3] }; m.c++; m.dir.push(a < b ? 1 : -1); mapa.set(ch, m) }
  }
  const bordas = [], erradas = []
  for (const m of mapa.values()) { if (m.c === 1) bordas.push([[p.getX(m.a), p.getZ(m.a)], [p.getX(m.b), p.getZ(m.b)]]); else if (m.c !== 2 || m.dir[0] === m.dir[1]) erradas.push(m) }
  return { bordas, erradas: erradas.length, ruins, arestas: mapa.size }
}
function conferirBordas(k, H, bordas) {
  for (const [a, b] of bordas) {
    const naBorda = (P, Q) => (Math.abs(Math.abs(P[0]) - H) < 1e-5 && Math.abs(Math.abs(Q[0]) - H) < 1e-5 && Math.sign(P[0]) === Math.sign(Q[0])) || (Math.abs(Math.abs(P[1]) - H) < 1e-5 && Math.abs(Math.abs(Q[1]) - H) < 1e-5 && Math.sign(P[1]) === Math.sign(Q[1]))
    if (naBorda(a, b)) continue
    for (const P of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) assert.ok(Math.abs(distanciaAoEixo(k, P[0], P[1]).d - k.meia) < 0.02, `aresta de borda fora do corredor e do quadrado: ${a} → ${b}`)
  }
}

test('criarSolo: área = chão − corredor (cálculo independente), sem triângulos degenerados, faces para cima', () => {
  for (const [nome, k] of casos()) {
    const g = criarSolo(k), H = k.chao.meiaLado, u = g.userData.solo
    const indep = areaCorredorIndependente(k, H)
    assert.ok(Math.abs(u.areaDoCorredor - indep) < 1e-5, `${nome}: corredor ${u.areaDoCorredor} vs ${indep}`)
    assert.ok(Math.abs(areaDoCorredorNoChao(k) - indep) < 1e-5)
    let soma = 0, minArea = Infinity
    for (const t of triangulosDe(g)) { const a = areaTri(...t); soma += Math.abs(a); minArea = Math.min(minArea, Math.abs(a)); assert.ok(a < 0, 'horário no plano (x,z) ⇒ normal +Y') }
    assert.ok(Math.abs(soma - u.area) < 2e-6 * u.area, `${nome}: soma dos triângulos ${soma} vs ${u.area}`) // posições em Float32
    assert.equal(u.degenerados, 0); assert.ok(minArea > 1e-9, `${nome}: menor triângulo ${minArea}`)
    const n = g.getAttribute('normal'); for (let i = 0; i < n.count; i++) assert.deepEqual([n.getX(i), n.getY(i), n.getZ(i)], [0, 1, 0])
    const uv = g.getAttribute('uv'), p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) { assert.ok(Math.abs(uv.getX(i) - (p.getX(i) / (2 * H) + 0.5)) < 1e-6); assert.ok(Math.abs(uv.getY(i) - (0.5 - p.getZ(i) / (2 * H))) < 1e-6); assert.equal(p.getY(i), 0) }
  }
})

test('sólido entre as curvas e vazio no leito: cobertura por pontos, sem parede reta atravessando', () => {
  const r = rnd(8)
  for (const [nome, k] of casos()) {
    const tris = triangulosDe(criarSolo(k)), H = k.chao.meiaLado
    let dentro = 0, fora = 0
    for (let n = 0; n < 1500; n++) {
      const q = [(r() * 2 - 1) * H * 0.98, (r() * 2 - 1) * H * 0.98], d = distanciaAoEixo(k, q[0], q[1]).d
      if (Math.abs(d - k.meia) < 0.02) continue
      const coberto = tris.some(t => dentroTri(q, t))
      if (d < k.meia) { dentro++; assert.equal(coberto, false, `${nome}: terreno sobre o leito em ${q}`) } else { fora++; assert.equal(coberto, true, `${nome}: furo no chão em ${q} (d=${d.toFixed(2)})`) }
    }
    // varredura fina perto da mesa, onde ficam as curvas
    for (let x = -k.mesa.x; x <= k.mesa.x; x += 1.7) for (let z = -k.mesa.z; z <= k.mesa.z; z += 1.3) {
      const d = distanciaAoEixo(k, x, z).d; if (Math.abs(d - k.meia) < 0.02) continue
      assert.equal(tris.some(t => dentroTri([x, z], t)), d >= k.meia, `${nome}: varredura em ${x},${z}`)
    }
    assert.ok(dentro > 20 && fora > 500, nome)
  }
})

test('sem frestas: toda aresta interna é compartilhada por exatamente 2 triângulos e a borda é só o quadrado e o corredor', () => {
  for (const [nome, k] of casos()) {
    const g = criarSolo(k), t = topologia(g)
    assert.equal(t.erradas, 0, `${nome}: arestas mal casadas`); assert.equal(t.ruins, 0)
    conferirBordas(k, k.chao.meiaLado, t.bordas)
    // a borda do corredor usa as mesmas amostras do curso: cada amostra esq/dir dentro do chão é vértice do solo
    const pos = g.getAttribute('position'), celula = new Map(), C = 0.01
    for (let i = 0; i < pos.count; i++) { const kk = Math.floor(pos.getX(i) / C) + ',' + Math.floor(pos.getZ(i) / C); if (!celula.has(kk)) celula.set(kk, []); celula.get(kk).push([pos.getX(i), pos.getZ(i)]) }
    const existe = e => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of celula.get((Math.floor(e[0] / C) + i) + ',' + (Math.floor(e[1] / C) + j)) || []) if (Math.hypot(q[0] - e[0], q[1] - e[1]) < 1e-4) return true; return false }
    let faltam = 0, vistas = 0
    for (const a of k.amostras) for (const e of [a.esq, a.dir]) if (Math.abs(e[0]) < k.chao.meiaLado - 1e-3 && Math.abs(e[1]) < k.chao.meiaLado - 1e-3) { vistas++; if (!existe(e)) faltam++ }
    assert.equal(faltam, 0, `${nome}: ${faltam}/${vistas} amostras de borda não são vértices do solo`)
  }
})

test('recortarSolo (malha qualquer): plano de land.js com 7×7 segmentos e cor; atributos coerentes e sem T-junções', () => {
  const { d, c } = exemplo(2), k = criarCurso(d.track, c, { curva: 2, semente: 6 }), H = k.chao.meiaLado, L = 2 * H
  const plano = new THREE.PlaneGeometry(L, L, 7, 7); plano.rotateX(-Math.PI / 2)
  const cor = new Float32Array(plano.getAttribute('position').count * 3); const p0 = plano.getAttribute('position')
  for (let i = 0; i < p0.count; i++) cor.set([p0.getX(i) / L + 0.5, 0.25, p0.getZ(i) / L + 0.5], i * 3)
  plano.setAttribute('color', new THREE.BufferAttribute(cor, 3))
  const antes = JSON.stringify([Array.from(p0.array), plano.index.array.length])
  const g = recortarSolo(plano, k), info = g.userData.recorte
  assert.equal(JSON.stringify([Array.from(plano.getAttribute('position').array), plano.index.array.length]), antes, 'entrada intacta')
  assert.ok(Math.abs(info.areaRemovida - areaCorredorIndependente(k, H)) < 1e-4, `área removida ${info.areaRemovida}`)
  assert.ok(Math.abs(info.areaRestante + info.areaRemovida - L * L) < 1e-4)
  const p = g.getAttribute('position'), uv = g.getAttribute('uv'), cl = g.getAttribute('color'), n = g.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.abs(uv.getX(i) - (p.getX(i) / L + 0.5)) < 1e-4 && Math.abs(uv.getY(i) - (0.5 - p.getZ(i) / L)) < 1e-4, 'UV contínuo')
    assert.ok(Math.abs(cl.getX(i) - (p.getX(i) / L + 0.5)) < 1e-4 && Math.abs(cl.getZ(i) - (p.getZ(i) / L + 0.5)) < 1e-4, 'cor interpolada')
    assert.ok(Math.abs(n.getY(i) - 1) < 1e-6 && Math.abs(p.getY(i)) < 1e-6)
  }
  for (const t of triangulosDe(g)) { const a = areaTri(...t); if (Math.abs(a) > 1e-3) assert.ok(a < 0, 'faces para cima') } // abaixo de 1e-3 é ruído de Float32
  assert.ok(info.menorTriangulo > 1e-7, 'menor triângulo (precisão dupla) ' + info.menorTriangulo)
  // geometria sem frestas nem sobreposição: a soma das áreas dos triângulos é a área do chão restante, e a cobertura por pontos é exata
  let soma = 0; const tris = triangulosDe(g); for (const t of tris) soma += Math.abs(areaTri(...t))
  assert.ok(Math.abs(soma - info.areaRestante) < 2e-6 * L * L, `soma ${soma} vs ${info.areaRestante}`)
  const rr = rnd(21)
  for (let n = 0; n < 1200; n++) {
    const q = [(rr() * 2 - 1) * H * 0.995, (rr() * 2 - 1) * H * 0.995], dd = distanciaAoEixo(k, q[0], q[1]).d
    if (Math.abs(dd - k.meia) < 0.03) continue
    const n_ = tris.filter(t => dentroTri(q, t)).length
    assert.equal(n_ > 0, dd >= k.meia, `cobertura em ${q}: ${n_} triângulos, d=${dd.toFixed(2)}`)
  }
  // topologia: a triangulação por orelhas da região deixa poucas arestas desencontradas (só onde um corte passa a < 1e-5 de um vértice)
  const topo = topologia(g); assert.ok(topo.ruins <= 0.002 * topo.arestas, 'triângulos colapsados na soldagem a 1e-5: ' + topo.ruins)
  assert.ok(topo.erradas <= 0.002 * topo.arestas, `arestas desencontradas: ${topo.erradas} de ${topo.arestas}`)
  // não-indexada e com grupos: os grupos continuam e a área bate
  const solta = plano.toNonIndexed(); solta.clearGroups(); solta.addGroup(0, 36, 0); solta.addGroup(36, solta.getAttribute('position').count - 36, 1)
  const g2 = recortarSolo(solta, k); assert.ok(g2.groups.length === 2 && g2.groups.every(x => x.count > 0)); assert.ok(Math.abs(g2.userData.recorte.areaRemovida - info.areaRemovida) < 1e-4)
})

test('diagonal: corredor a 55° e a 145° cortado sem sobra, nem furo nem triângulo degenerado', () => {
  const { t, c } = diagonal(); assert.ok(c)
  const k = criarCurso(t, c, { curva: 1, semente: 3 }), g = criarSolo(k), top = topologia(g)
  assert.ok(Math.abs(Math.atan2(k.fluxo[1], k.fluxo[0]) * 180 / Math.PI) % 90 > 10, 'o fluxo não é alinhado aos eixos')
  assert.equal(top.erradas, 0); assert.equal(g.userData.solo.degenerados, 0)
  assert.ok(Math.abs(g.userData.solo.areaDoCorredor - areaCorredorIndependente(k, k.chao.meiaLado)) < 1e-5)
  assert.ok(g.userData.solo.areaDoCorredor > 5 * 2 * k.chao.meiaLado * 0.9, 'corredor atravessa o chão de ponta a ponta (≥ 5 × 150)')
})

// grama sintética no formato de land.js: tufos de 3 lâminas, cada lâmina = 3 vértices, atributo color
function grama(H, tufos, semente) {
  const r = rnd(semente), pos = new Float32Array(tufos * 27), cor = new Float32Array(tufos * 27)
  for (let i = 0; i < tufos; i++) {
    const x = (r() * 2 - 1) * H, z = (r() * 2 - 1) * H
    for (let b = 0; b < 3; b++) for (let v = 0; v < 3; v++) { const o = (i * 9 + b * 3 + v) * 3; pos.set([x + (r() - 0.5) * 0.3, v === 2 ? 0.4 + r() * 0.4 : 0, z + (r() - 0.5) * 0.3], o); cor.set([r(), r(), r()], o) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); return g
}
test('filtrarDetalhes: nenhuma lâmina sobre o leito, o resto intacto e na mesma ordem (reta, curva, diagonal)', () => {
  for (const [nome, k] of casos()) {
    const H = k.chao.meiaLado, g = grama(H * 0.6, 4000, 3), antes = g.getAttribute('position').array.slice(), n0 = g.getAttribute('position').count
    const f = filtrarDetalhes(g, k), p = f.getAttribute('position'), info = f.userData.filtro
    assert.deepEqual(g.getAttribute('position').array, antes, 'entrada intacta')
    assert.equal(info.total, n0 / 3); assert.equal(info.mantidas * 3, p.count); assert.ok(info.removidas > 0 && info.mantidas > info.removidas, `${nome}: removidas ${info.removidas}`)
    for (let i = 0; i < p.count; i++) assert.ok(distanciaAoEixo(k, p.getX(i), p.getZ(i)).d >= k.meia - 1e-9, `${nome}: vértice sobre o leito`)
    // as removidas tinham mesmo um vértice no corredor; as mantidas estão na mesma ordem relativa
    const pa = g.getAttribute('position'); let w = 0
    for (let b = 0; b < info.total; b++) {
      const toca = [0, 1, 2].some(v => distanciaAoEixo(k, pa.getX(b * 3 + v), pa.getZ(b * 3 + v)).d < k.meia)
      if (!toca) { for (let v = 0; v < 3; v++) assert.equal(p.getX(w * 3 + v), pa.getX(b * 3 + v)); assert.deepEqual(Array.from(f.getAttribute('color').array.slice(w * 9, w * 9 + 9)), Array.from(g.getAttribute('color').array.slice(b * 9, b * 9 + 9))); w++ }
    }
    assert.equal(w, info.mantidas)
    assert.ok(f.getAttribute('position').array instanceof Float32Array)
  }
})

test('filtrarDetalhes: margem, malha indexada com grupos, erros e custo (≈ 234 mil vértices)', () => {
  const { d, c } = exemplo(2), k = criarCurso(d.track, c, { curva: 2, semente: 1 }), H = k.chao.meiaLado
  const g = grama(H, 3000, 5), m0 = filtrarDetalhes(g, k), m1 = filtrarDetalhes(g, k, { margem: 0.5 })
  assert.ok(m1.userData.filtro.removidas > m0.userData.filtro.removidas)
  const p = m1.getAttribute('position'); for (let i = 0; i < p.count; i++) assert.ok(distanciaAoEixo(k, p.getX(i), p.getZ(i)).d >= k.meia + 0.5 - 1e-9 || false)
  // indexada: 6 caixas de 36 índices, uma sobre o leito
  const caixa = new THREE.BoxGeometry(0.5, 0.5, 0.5), pts = [[k.amostras[40].x, k.amostras[40].z], [H * 0.9, H * 0.9], [-H * 0.9, H * 0.8], [H * 0.8, -H * 0.9]]
  const partes = pts.map(([x, z]) => caixa.clone().translate(x, 0.25, z)), junto = new THREE.BufferGeometry()
  const pos = [], idx = []; let base = 0
  for (const b of partes) { const a = b.getAttribute('position'); for (let i = 0; i < a.count; i++) pos.push(a.getX(i), a.getY(i), a.getZ(i)); for (const i of b.index.array) idx.push(i + base); base += a.count }
  junto.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); junto.setIndex(idx); junto.addGroup(0, 72, 0); junto.addGroup(72, 72, 1)
  const fi = filtrarDetalhes(junto, k, { tamanhoDoGrupo: 36 }); assert.equal(fi.userData.filtro.removidas, 1); assert.equal(fi.index.count, 108)
  assert.deepEqual(fi.groups.map(x => [x.start, x.count, x.materialIndex]), [[0, 36, 0], [36, 72, 1]])
  assert.throws(() => filtrarDetalhes(g, k, { margem: -1 }), RangeError); assert.throws(() => filtrarDetalhes(g, k, { tamanhoDoGrupo: 7 }), RangeError)
  assert.throws(() => filtrarDetalhes({}, k), TypeError); assert.throws(() => filtrarDetalhes(g, { ok: false }), TypeError)
  const grande = grama(H, 26000, 7), t0 = performance.now(); filtrarDetalhes(grande, k); const ms = performance.now() - t0
  assert.ok(ms < 1500, `ms para ${grande.getAttribute('position').count} vértices: ${ms}`)
})

test('regiaoFora: polígonos simples, sem repetir vértice, e DOM ausente', () => {
  for (const [nome, k] of casos()) {
    const r = regiaoFora(k), v = new Set()
    for (const poli of [r.esquerda, r.direita]) { for (const q of poli) { const c = q[0].toFixed(6) + ',' + q[1].toFixed(6); assert.ok(!v.has(c), `${nome}: vértice repetido ${c}`); v.add(c) } }
    assert.ok(r.area > 0 && r.degenerados === 0)
  }
  assert.throws(() => regiaoFora({ ok: false }), TypeError)
  assert.ok(!/\bprocess\b|import\.meta|^await |document\.|window\./m.test(readFileSync(new URL('../src/terreno.mjs', import.meta.url), 'utf8')))
})
