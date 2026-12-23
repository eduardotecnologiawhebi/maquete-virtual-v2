import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/entr-geo.mjs'
import { criarEntroncamento } from '../src/entr-sim.mjs'
import { PECAS } from '../src/pecas.mjs'
import { readFileSync } from 'node:fs'
const fonte = readFileSync(new URL('../src/entr-cena.js', import.meta.url), 'utf8'), PI = Math.PI
const FILA = (lista, z, giro) => lista.map(([id, x, c1, c2]) => [id, x, z, giro, c1, c2]); void FILA; void PI
const corpo = fonte.slice(fonte.indexOf('LUGARES = Object.freeze(') + 24, fonte.indexOf('const DE_FORA')).trim().replace(/\)$/, '')
const LUGARES = eval(corpo), meia = id => PECAS.find(p => p.modelo === id).meia
const dist = ([id, cx, cz, g], x, z) => { const [w, h] = meia(id), dx = x - cx, dz = z - cz, c = Math.cos(g), s = Math.sin(g); return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - w), Math.max(0, Math.abs(dx * s + dz * c) - h)) }
test('nenhuma construção fica no gabarito das vias, e nenhuma invade a outra', () => {
  const vias = Object.values(G.VIAS).flatMap(t => t.pontos)
  for (const q of LUGARES) { const d = Math.min(...vias.map(p => dist(q, p[0], p[2]))); assert.ok(d > 1.05, `${q[0]} em ${q[1]},${q[2]} a ${d.toFixed(2)} da via`) }
  LUGARES.forEach((a, i) => LUGARES.slice(0, i).forEach(b => { const [w, h] = meia(a[0]); let d = 99; for (let u = -1; u <= 1; u += .25) for (let v = -1; v <= 1; v += .25) { const c = Math.cos(a[3]), s = Math.sin(a[3]); d = Math.min(d, dist(b, a[1] + u * w * c + v * h * s, a[2] - u * w * s + v * h * c)) } assert.ok(d > .02, `${a[0]} ${a[1]},${a[2]} × ${b[0]} ${b[1]},${b[2]}`) }))
})
test('traçado: raio mínimo, rampa e altura livre no laço', () => {
  for (const [id, t] of Object.entries(G.TRECHOS)) for (let i = 8; i < t.pontos.length; i++) assert.ok(Math.abs(t.pontos[i][1] - t.pontos[i - 8][1]) / 2 < .1, id)
  let livre = 9; for (const p of G.TRECHOS.S1.pontos) for (const q of [...G.TRECHOS.S2.pontos, ...G.TRECHOS.S3.pontos]) if (Math.hypot(p[0] - q[0], p[2] - q[2]) < .2 && q[1] - p[1] > .5) livre = Math.min(livre, q[1] - p[1])
  assert.ok(livre > 2.5 && livre < 9)
})
test('pátio e rotunda ligados à linha: as pontas de cada trecho se encontram', () => {
  const pontas = Object.entries(G.TRECHOS).map(([id, t]) => [id, t.pontos[0], t.pontos.at(-1)]), perto = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]) < .3
  const todos = Object.entries(G.VIAS).flatMap(([id, t]) => t.pontos.map(p => [id, p]))
  for (const id of ['YN', 'YS', 'DS', 'DN']) { const [, a, b] = pontas.find(p => p[0] === id); let n = 0; for (const p of [a, b]) if (todos.some(([k, q]) => k !== id && perto(p, q))) n++; assert.ok(n >= 1, id + ' solto'); if (id[0] === 'Y') assert.equal(n, 2, id) }
})
test('cinco trens por duas horas com ordens ao acaso, sem encostar e sem travar', () => {
  let s = 5; const r = () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296), S = criarEntroncamento({ sorteio: r }), parado = {}, linha = {}
  for (let q = 0; q < 14400; q++) {
    S.avancar(.5)
    if (q % 90 === 0) { const t = S.trens[Math.floor(r() * 5)], o = t.perfil.ordens; S.ordenar(t.id, o[Math.floor(r() * o.length)][0]) }
    if (q % 240 === 0) S.trocarLocomotiva(Math.floor(r() * 4)); if (q % 500 === 0) S.velocidade('ABCDE'[Math.floor(r() * 5)], 10 + r() * 50)
    for (const t of S.trens) { linha[t.id] ||= t.estado === 'linha'; parado[t.id] = t.v < .01 && t.estado === 'linha' ? (parado[t.id] ?? 0) + .5 : 0; assert.ok(parado[t.id] < 200, t.id + ' travou') }
    if (q % 4 === 0) { const P = S.trens.map(t => { const o = []; for (let u = 0; u <= t.comprimento; u += 1.4) o.push(S.pos(t, u)); return o }); for (let i = 1; i < 5; i++) for (let j = 0; j < i; j++) for (const a of P[i]) for (const b of P[j]) if (Math.abs(a[1] - b[1]) < 1.9) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 2.4, S.trens[i].id + S.trens[j].id) }
  }
  assert.ok(Object.values(linha).filter(Boolean).length === 5, 'todos saem para a linha')
})
test('cada ordem é cumprida: manobra e rotunda saem para a linha e voltam', () => {
  for (const [id, fora, volta, base] of [['D', 'linha', 'patio', 'patio'], ['E', 'linha', 'deposito', 'vaga']]) {
    const S = criarEntroncamento(), t = S.trens.find(t => t.id === id); S.ordenar(id, fora); let q = 0; while (t.estado !== 'linha' && q++ < 3000) S.avancar(.2); assert.equal(t.estado, 'linha', id)
    for (let k = 0; k < 600; k++) S.avancar(.2); S.ordenar(id, volta); q = 0; while (t.estado !== base && q++ < 6000) S.avancar(.2); assert.equal(t.estado, base, id)
  }
})
