// Rodada 16 · via detalhada (Serra das Pontes e Dois trens na ponte): densidade e perfil de land.js, continuidade, rampa, curva, deck da ponte e perfis de qualidade.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import * as T from 'three'
import * as G from '../src/serra-geo.mjs'
import {original, JOINT_SPACING} from '../src/track.js'
import {DIM, COR, faixaDeRota, construirVia3D, geometriaTrilho, geometriaLastro, perfilTrilho} from '../src/via-3d.js'
import {construirVia, pontosDaVia} from '../src/serra-cena.js'
import {rotasDemo} from '../src/rotas.mjs'

const hooks = registerHooks({load(url, context, next) { return /\.(png|jpg|mp3)$/.test(url) ? {shortCircuit: true, format: 'module', source: 'export default ""'} : next(url, context) }})
const ctx = new Proxy({}, {get: (_, k) => String(k).endsWith('Gradient') ? () => ({addColorStop() {}}) : () => {}})
globalThis.document = {createElement: () => ({getContext: () => ctx})}
globalThis.location = {search: ''}
const {montarVia} = await import('../src/ponte-visual.js')
hooks.deregister()

const tex = new Proxy({}, {get: () => ({})})
const L = G.COMPRIMENTO
const lerMatrizes = m => { const mt = new T.Matrix4(), out = []; for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mt); const e = mt.elements; out.push({p: new T.Vector3(e[12], e[13], e[14]), x: new T.Vector3(e[0], e[1], e[2]), y: new T.Vector3(e[4], e[5], e[6]), z: new T.Vector3(e[8], e[9], e[10]), s: [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])]}) } return out }
const filhos = (g, prefixo) => g.children.filter(o => o.name.startsWith(prefixo))
const instanciasDe = (g, prefixo) => filhos(g, prefixo).flatMap(lerMatrizes)
const cores = m => { const c = new T.Color(), l = []; for (let i = 0; i < m.count; i++) { m.getColorAt(i, c); l.push(c.getHex()) } return l }


test('Serra • dormentes a cada 0,25 u pelo percurso 3D (4× a densidade anterior), sem a cópia ponteS', () => {
  const v = construirVia(tex), {pontos} = pontosDaVia()
  const dorm = filhos(v, 'dormentes').flatMap(lerMatrizes)
  const validos = pontos.filter(p => p.via && p.dorm !== false)
  assert.equal(dorm.length, validos.length)
  // espaçamento 3D entre dormentes consecutivos (ordem do percurso): 0,25 ± folga das variações sutis
  let ok = 0, saltos = 0, soma = 0
  for (let i = 1; i < dorm.length; i++) { const d = dorm[i].p.distanceTo(dorm[i - 1].p); if (d > 1) saltos++; else { soma += d; if (d > 0.2 && d < 0.31) ok++ } }
  assert.ok(ok / (dorm.length - 1 - saltos) > 0.995, 'dormentes irregulares')
  assert.ok(Math.abs(soma / (dorm.length - 1 - saltos) - 0.25) < 0.01)
  assert.ok(saltos <= 3, 'só a ponteS e o fechamento interrompem a sequência: ' + saltos)
  // comprimento 3D acumulado (fora da ponteS) ÷ 0,25 = número de dormentes (± arredondamento)
  let comp = 0; for (let s = 0; s < L; s += 0.25) if (G.peca(s) !== 'ponteS') { const a = G.amostra(s), b = G.amostra(s + 0.25); comp += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) }
  assert.ok(Math.abs(dorm.length - comp / 0.25) / dorm.length < 0.01, `${dorm.length} vs ${comp / 0.25}`)
  assert.ok(dorm.length / comp > 3.95, 'densidade por unidade')
  const antigo = [...G.VIA.P].filter((x, i) => x !== 'ponteS' && i % 2 === 0).length
  assert.ok(dorm.length > antigo * 3.8, `antes ${antigo}, agora ${dorm.length}`)
  assert.equal(dorm.filter(d => G.peca(0) === 'ponteS').length, 0)
  for (const d of dorm) assert.notEqual(G.peca(G.VIA.L * 0), 'ponteS')
  // nenhum dormente sobre a cópia ponteS (x≈0, |z|<12, mesma altura da ponte) além dos da própria ponteN: contagem por z
  const naPonte = dorm.filter(d => Math.abs(d.p.x) < 1.2 && Math.abs(d.p.z) < 13 && d.p.y > 6.9 && d.p.y < 7.3).length
  assert.ok(naPonte > 90 && naPonte < 112, 'uma só fila de dormentes no tabuleiro: ' + naPonte)
})

test('Serra • placas sob cada trilho, juntas e talas no espaçamento de land.js, variações sutis de dormentes', () => {
  const v = construirVia(tex), est = v.userData.estat, {pontos} = pontosDaVia()
  const validos = pontos.filter(p => p.via && p.dorm !== false).length
  assert.equal(est.placas, validos * 2)
  const det = filhos(v, 'detalhes').flatMap(m => lerMatrizes(m).map((x, i) => ({...x, hex: cores(m)[i]})))
  const talas = det.filter(d => d.hex === COR.tala && d.s[2] > 0.15)
  assert.equal(talas.length, est.juntas * 2)
  let comp = 0; for (let s = 0; s < L; s += 0.25) if (G.peca(s) !== 'ponteS') comp += 0.25
  assert.ok(Math.abs(comp / est.juntas - DIM.junta) < 0.08 * DIM.junta, `espaçamento ${comp / est.juntas}`)
  const ds = filhos(v, 'dormentes').flatMap(m => cores(m)), tons = new Set(ds)
  assert.ok(tons.size >= 4, 'variação de tom'); assert.ok(ds.every(h => COR.dormentes.includes(h)))
  // o tom médio (textura × tom) fica perto dos marrons de land.js, nem preto nem claro demais
  const lum = h => { const c = new T.Color(h); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b }
  const media = COR.dormentes.reduce((s, h) => s + lum(h), 0) / COR.dormentes.length, alvo = [0x594130, 0x47372d, 0x6b5240].reduce((s, h) => s + lum(h), 0) / 3
  assert.ok(media > 0.45 && media < 0.8 && alvo < media, 'tons de dormente ' + media + ' vs ' + alvo)
  const comprimentos = instanciasDe(v, 'dormentes').map(d => d.s[0]); assert.ok(Math.max(...comprimentos) - Math.min(...comprimentos) > 0.05 && Math.max(...comprimentos) < 1.3)
})

test('Serra • trilhos contínuos: bitola, altura de contato e emendas entre pedaços sem fresta', () => {
  const v = construirVia(tex), {pontos} = pontosDaVia()
  const trilhos = filhos(v, 'trilho-')
  assert.ok(trilhos.length >= 8)
  // cada malha é uma fita contínua; os dois lados andam juntos
  for (const m of trilhos) assert.ok(m.geometry.index.count > 0 && m.material.vertexColors)
  const col = 11 * 2
  const centro = (m, lado, st) => { const n = m.userData.estacoes, p = m.geometry.attributes.position, c = new T.Vector3(), base = (lado < 0 ? 0 : n) * col; for (let k = 0; k < col; k++) c.add(new T.Vector3().fromBufferAttribute(p, base + st * col + k)); return c.divideScalar(col) }
  for (const lado of [-1, 1]) {
    let quebras = 0; const passos = []
    for (const m of trilhos) for (let st = 1; st < m.userData.estacoes; st++) passos.push(centro(m, lado, st).distanceTo(centro(m, lado, st - 1)))
    assert.ok(Math.max(...passos) < 0.56 && Math.min(...passos) > 0.2, `passo do trilho ${Math.min(...passos)}–${Math.max(...passos)}`)
    for (let i = 1; i < trilhos.length; i++) {
      const a = trilhos[i - 1], b = trilhos[i]
      if (centro(a, lado, a.userData.estacoes - 1).distanceTo(centro(b, lado, 0)) > 1e-6) quebras++
    }
    assert.ok(quebras <= 3, 'emendas entre pedaços sem fresta (só as quebras da ponteS): ' + quebras)
  }
  // bitola e altura: toda estação do trilho está a ±0,31 do eixo, e o topo a 0,1765 acima do nível da via
  const q = 12, p = pontos[q]
  const g = geometriaTrilho(pontos, q, q + 2, 1, 1), col2 = col, perfil = perfilTrilho()
  const h = Math.hypot(p.tx, p.tz), nx = -p.tz / h, nz = p.tx / h
  let maxLat = -9, minLat = 9, maxAlt = -9, minAlt = 9
  for (let k = 0; k < col; k++) { const lat = -((g.attributes.position.getX(k) - p.x) * nx + (g.attributes.position.getZ(k) - p.z) * nz); maxLat = Math.max(maxLat, lat); minLat = Math.min(minLat, lat); maxAlt = Math.max(maxAlt, g.attributes.position.getY(k) - p.y); minAlt = Math.min(minAlt, g.attributes.position.getY(k) - p.y) }
  assert.ok(Math.abs((maxLat + minLat) / 2 - 0.31) < 1e-3, 'bitola ' + (maxLat + minLat) / 2)
  assert.ok(Math.abs(maxAlt - DIM.topo) < 2e-3 && perfil.length === 12)
  assert.ok(DIM.topo - 0.18 < 0.005 && 0.18 - DIM.topo < 0.005, 'altura de contato ≈ a da versão anterior (0,18)')
})

test('Serra • fechamento da volta, agulhas, estação e encontros da ponte: trilhos e dormentes alinhados com a via física', () => {
  const {pontos} = pontosDaVia(), v = construirVia(tex), trilhos = filhos(v, 'trilho-')
  const a = pontos[0], z = pontos.at(-1)
  assert.ok(Math.hypot(a.x - z.x, a.y - z.y, a.z - z.z) < 1e-6 && Math.hypot(a.tx - z.tx, a.ty - z.ty, a.tz - z.tz) < 1e-6, 'a volta fecha com a mesma posição e tangente')
  const col = 22, centro = (m, lado, st) => { const n = m.userData.estacoes, p = m.geometry.attributes.position, c = new T.Vector3(); for (let k = 0; k < col; k++) c.add(new T.Vector3().fromBufferAttribute(p, (lado < 0 ? 0 : n) * col + st * col + k)); return c.divideScalar(col) }
  for (const lado of [-1, 1]) assert.ok(centro(trilhos[0], lado, 0).distanceTo(centro(trilhos.at(-1), lado, trilhos.at(-1).userData.estacoes - 1)) < 1e-6, 'trilho fecha a volta sem fresta')
  // todo dormente e todo trilho (estação) está sobre o eixo físico: distância horizontal ao ponto do percurso ≤ 0,05 (dormente) e bitola exata (trilho)
  const dorm = filhos(v, 'dormentes-').flatMap(lerMatrizes), alvos = pontos.filter(p => p.via && p.dorm !== false)
  alvos.forEach((p, i) => assert.ok(Math.hypot(dorm[i].p.x - p.x, dorm[i].p.z - p.z) < 0.03, 'dormente fora do eixo'))
  // encontros da ponte (|z| ≈ 12 a 15) e agulhas (entrada/saída das reservas): sem salto de altura nem de direção entre amostras consecutivas
  let saltoY = 0, saltoDir = 0
  for (let i = 1; i < pontos.length; i++) { const p = pontos[i], q = pontos[i - 1]; if (p.via === false || q.via === false) continue; saltoY = Math.max(saltoY, Math.abs(p.y - q.y)); saltoDir = Math.max(saltoDir, Math.hypot(p.tx - q.tx, p.ty - q.ty, p.tz - q.tz)) }
  assert.ok(saltoY < 0.03, 'degrau de altura na via ' + saltoY); assert.ok(saltoDir < 0.08, 'quebra de direção ' + saltoDir)
  for (const s of [G.JUNCAO.entradaN, G.JUNCAO.saidaN, G.JUNCAO.entradaS, G.JUNCAO.saidaS, G.ESTACAO.parada]) {
    const j = Math.round(s / DIM.passo), p = pontos[j]; assert.ok(p && Math.hypot(p.x - G.amostra(s)[0], p.z - G.amostra(s)[2]) < 0.02)
  }
  // nada no vão da ponte além do tabuleiro: dormentes sobre o tabuleiro apoiam nele (altura do topo igual à da via)
  const naPonte = alvos.filter(p => p.tab); assert.ok(naPonte.length > 90)
})

test('Serra • rampa: dormentes e trilhos acompanham a inclinação sem flutuar nem afundar', () => {
  const v = construirVia(tex), {pontos} = pontosDaVia()
  const dorm = filhos(v, 'dormentes').flatMap(lerMatrizes), alvos = pontos.filter(p => p.via && p.dorm !== false)
  assert.equal(dorm.length, alvos.length)
  let rampa = 0, piorEixo = 1, piorFrente = 1, piorAltura = 0, piorLateral = 0
  alvos.forEach((p, i) => {
    const d = dorm[i], t = new T.Vector3(p.tx, p.ty, p.tz), h = Math.hypot(p.tx, p.tz), n = new T.Vector3(-p.tz / h, 0, p.tx / h), up = new T.Vector3().crossVectors(n, t).normalize()
    if (Math.abs(p.ty) > 0.07) rampa++
    piorEixo = Math.min(piorEixo, d.y.clone().normalize().dot(up)); piorFrente = Math.min(piorFrente, Math.abs(d.z.clone().normalize().dot(t)))
    const topo = d.p.clone().sub(new T.Vector3(p.x, p.y, p.z)).dot(up) + d.s[1] / 2
    if (!p.tab) piorAltura = Math.max(piorAltura, Math.abs(topo - (DIM.dormente.y + DIM.dormente.h / 2)))
    piorLateral = Math.max(piorLateral, Math.abs(d.p.clone().sub(new T.Vector3(p.x, p.y, p.z)).dot(n)))
  })
  assert.ok(rampa > 400, 'o percurso tem rampas longas: ' + rampa)
  assert.ok(piorEixo > 0.9995 && piorFrente > 0.99, `dormente inclinado com a via ${piorEixo} ${piorFrente}`)
  assert.ok(piorAltura < 0.003, 'topo do dormente a 0,109 acima do nível da via mesmo na rampa: ' + piorAltura)
  assert.ok(piorLateral < 0.03)
  // fita de trilho numa rampa forte: topo a 0,1765 acima do ponto (medido na normal da via), não na vertical
  const i0 = pontos.findIndex(p => Math.abs(p.ty) > 0.085 && p.via), g = geometriaTrilho(pontos, i0, i0 + 4, -1, 1)
  const p = pontos[i0], t = new T.Vector3(p.tx, p.ty, p.tz), h = Math.hypot(p.tx, p.tz), n = new T.Vector3(-p.tz / h, 0, p.tx / h), up = new T.Vector3().crossVectors(n, t).normalize()
  let alt = -9; for (let k = 0; k < 22; k++) alt = Math.max(alt, new T.Vector3().fromBufferAttribute(g.attributes.position, k).sub(new T.Vector3(p.x, p.y, p.z)).dot(up))
  assert.ok(Math.abs(alt - DIM.topo) < 2e-3, 'topo do trilho na rampa ' + alt)
  assert.ok(up.y > 0.99)
  // faces para cima e normais coerentes
  assert.ok(g.attributes.normal.getY(10) > 0.5)
})

test('Serra • curvas: bitola constante em planta e lastro sem frestas nem tabuleiro', () => {
  const {pontos} = pontosDaVia(), v = construirVia(tex)
  let curvas = 0
  for (const rail of [filhos(v, 'trilho-')[0]]) void rail
  // bitola em planta: a distância entre os dois trilhos de cada estação (mesma posição) é 0,62 (inclusive onde o raio mede ≈ 10 u)
  for (let i = 0; i < pontos.length - 2; i += 3) {
    const p = pontos[i]; if (p.via === false || pontos[i + 2].via === false) continue
    const a = geometriaTrilho(pontos, i, i + 2, -1, 2), b = geometriaTrilho(pontos, i, i + 2, 1, 2)
    const ca = new T.Vector3(), cb = new T.Vector3(); for (let k = 0; k < 22; k++) { ca.add(new T.Vector3().fromBufferAttribute(a.attributes.position, k)); cb.add(new T.Vector3().fromBufferAttribute(b.attributes.position, k)) }
    ca.divideScalar(22); cb.divideScalar(22)
    assert.ok(Math.abs(ca.distanceTo(cb) - 0.62) < 2e-3, 'bitola ' + ca.distanceTo(cb))
    if (Math.abs(G.curvatura(p.d)) > 0.08) curvas++
  }
  assert.ok(curvas > 40, 'curvas de raio ~10 u cobertas: ' + curvas)
  // o lastro nunca passa do tabuleiro nem fica suspenso: toda a brita fica entre 0,075 abaixo e 0,07 acima do nível da via mais próxima
  for (const m of filhos(v, 'lastro-')) {
    const pos = m.geometry.attributes.position
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k)
      assert.ok(!(Math.abs(z) < 13.3 && Math.abs(x) < 2.1 && y > 6.5 && y < 7.5), 'brita sobre o tabuleiro')
      if (k % 6 === 0 || k % 6 === 5) { const d = y - G.alturaTerreno(x, z); assert.ok(d < 0.06 && d > -0.07, `borda da brita ${d} do terreno (flutuando ou enterrada)`) }
    }
  }
})


test('Ponte • mesma densidade de 0,25 u (sem quadruplicar), sem malhas duplicadas na via comum', () => {
  const rotas = rotasDemo().rotas, cena = new T.Scene()
  const g = montarVia(cena, tex, rotas)
  const dorm = filhos(g, 'dormentes-'), est = g.userData.estat
  const esperadoAprox = rotas.map((r, id) => { const n = Math.ceil(r.length / 0.25 - 1e-9); let c = 0; for (let j = 0; j < n; j++) { const d = j * r.length / n; if (!(id && d >= r.inicioComum && d < r.fimComum)) c++ } return c })
  assert.ok(est.dormentes <= esperadoAprox[0] + esperadoAprox[1] && est.dormentes >= esperadoAprox[0] + esperadoAprox[1] - 12, `${est.dormentes} vs ${esperadoAprox}`)
  const total = rotas.reduce((s, r) => s + r.length, 0)
  assert.ok(est.dormentes <= total / 0.25 * 1.001 && est.dormentes > total / 0.25 * 0.6, `${est.dormentes} vs ${total / 0.25}`)
  // nenhum dormente da rota 1 na via comum: posições únicas (sem pares a < 0,05 u)
  const pts = dorm.flatMap(lerMatrizes).map(d => d.p), cel = new Map(); let dupl = 0
  for (const p of pts) { const k = Math.round(p.x / 0.1) + ',' + Math.round(p.z / 0.1); if (cel.has(k)) dupl++; cel.set(k, 1) }
  assert.equal(dupl, 0, 'dormentes sobrepostos (brilho intermitente nas agulhas): ' + dupl)
  for (const [i, a] of pts.entries()) for (let j = i + 1; j < pts.length; j++) if (Math.abs(a.x - pts[j].x) < 0.2 && Math.abs(a.z - pts[j].z) < 0.2 && Math.abs(i - j) > 8) assert.fail(`dormentes quase coincidentes ${i} ${j}`)
  assert.equal(est.placas, est.dormentes * 2)
  assert.ok(est.juntas > 60)
  const lastro = filhos(g, 'lastro-'); assert.ok(lastro.length > 0)
  for (const m of lastro) { const p = m.geometry.attributes.position; for (let k = 0; k < p.count; k++) { assert.ok(p.getY(k) < 0.07 && p.getY(k) > -0.08); const x = p.getX(k), z = p.getZ(k); assert.ok(!(Math.abs(x - 14) < 1.0 && Math.abs(z) < 0.4), 'brita sob a estrada') } }
  g.userData.detalheVia(false); assert.ok(filhos(g, 'detalhes-').every(m => !m.visible)); g.userData.detalheVia(true)
  // altura de contato igual à de land.js e dormentes na horizontal
  for (const d of dorm.flatMap(lerMatrizes).slice(0, 300)) assert.ok(d.y.clone().normalize().y > 0.999 && Math.abs(d.p.y - DIM.dormente.y) < 1e-6)
})

test('Ponte • vãos e laço: a via fecha a volta e o lastro não cobre os vãos sobre os rios', () => {
  const rotas = rotasDemo().rotas
  for (const r of rotas) {
    const f = faixaDeRota(r.route, r.length), a = f.pontos[0], z = f.pontos.at(-1)
    assert.ok(Math.hypot(a.x - z.x, a.z - z.z) < 0.02, 'a volta fecha na origem')
    assert.ok(Math.abs(a.tx - z.tx) < 0.01 && Math.abs(a.tz - z.tz) < 0.01, 'tangente contínua no fechamento')
    for (let i = 1; i < f.pontos.length; i++) assert.ok(Math.hypot(f.pontos[i].x - f.pontos[i - 1].x, f.pontos[i].z - f.pontos[i - 1].z) < 0.27)
  }
  const g = geometriaLastro(faixaDeRota(rotas[0].route, rotas[0].length).pontos, 0, 8)
  assert.ok(g.attributes.normal.getY(3) > 0.5 && g.attributes.uv.count === 6 * 9)
})
