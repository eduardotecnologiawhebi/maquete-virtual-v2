import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../src/serra-geo.mjs'
import * as V from '../src/serra-visual.mjs'
import {construirTerreno, construirVia} from '../src/serra-cena.js'

const tex = new Proxy({}, {get: () => ({})}) // texturas só existem no navegador; as malhas não dependem delas
const L = G.COMPRIMENTO

test('Visual • pesos do solo somam 1 e combinam inclinação, altitude, via, corte e riacho', () => {
  const base = {inclinacao: 0.1, y: 5, distLeito: 30, dNat: 0, corrego: 20, n: 0.5, nf: 0.5}
  const soma = w => w.grama + w.terra + w.rocha + w.brita
  for (const p of [base, {...base, inclinacao: 1.2}, {...base, distLeito: 1}, {...base, y: 0.2, corrego: 1}, {...base, dNat: -3, inclinacao: 0.8}, {...base, distLeito: Infinity}]) assert.ok(Math.abs(soma(V.pesosSolo(p)) - 1) < 1e-9)
  const plano = V.pesosSolo(base), ingreme = V.pesosSolo({...base, inclinacao: 1.0}), corte = V.pesosSolo({...base, inclinacao: 0.8, dNat: -3}), via = V.pesosSolo({...base, distLeito: 1.4}), riacho = V.pesosSolo({...base, y: 0.1, corrego: 1})
  assert.ok(plano.grama > 0.6 && plano.rocha < 0.05, 'plano é grama')
  assert.ok(ingreme.rocha > plano.rocha + 0.5, 'encosta íngreme vira rocha')
  assert.ok(corte.rocha > V.pesosSolo({...base, inclinacao: 0.8}).rocha, 'corte da via expõe mais rocha')
  assert.ok(via.terra > 0.8, 'terra junto à via')
  assert.ok(riacho.brita > 0.6, 'cascalho no leito do riacho')
  assert.ok(V.pesosSolo({...base, y: 20, inclinacao: 0.6}).rocha > V.pesosSolo({...base, y: 3, inclinacao: 0.6}).rocha, 'altitude favorece rocha')
})
test('Visual • tom do solo varia suavemente (sem manchas repetidas nem saltos)', () => {
  let min = Infinity, max = -Infinity, salto = 0
  let ant = V.tomSolo(0, 7, 3)
  for (let x = 0; x < 200; x += 1) { const t = V.tomSolo(x, 7, 3); for (const c of t) { min = Math.min(min, c); max = Math.max(max, c) } salto = Math.max(salto, Math.abs(t[1] - ant[1])); ant = t }
  assert.ok(min > 0.7 && max < 1.3, `faixa ${min} ${max}`)
  assert.ok(max - min > 0.05, 'há variação')
  assert.ok(salto < 0.05, 'variação suave ' + salto)
})
const distEixo = (x, z) => G.leito(x, z, 14).d
test('Visual • vegetação: determinística, variada e fora de trilhos, estação, sinais, ponte e mirante', () => {
  const a = V.planejarVegetacao(), b = V.planejarVegetacao()
  assert.deepEqual(a.coniferas.slice(0, 20), b.coniferas.slice(0, 20))
  assert.ok(a.coniferas.length > 400 && a.latifoliadas.length > 150 && a.arbustos.length > 250 && a.capim.length > 2000, JSON.stringify(Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.length]))))
  assert.ok(new Set(a.coniferas.map(t => t.cor)).size >= 3 && new Set(a.latifoliadas.map(t => t.cor)).size >= 4, 'cores variadas')
  for (const [lista, minimo, fixos] of [[a.coniferas, V.MINIMOS.arvore, V.MINIMOS.fixos.arvore], [a.latifoliadas, V.MINIMOS.arvore, V.MINIMOS.fixos.arvore], [a.arbustos, V.MINIMOS.arbusto, V.MINIMOS.fixos.arbusto], [a.capim, V.MINIMOS.capim - 0.01, V.MINIMOS.fixos.capim]]) {
    for (const t of lista) {
      assert.ok(distEixo(t.x, t.z) >= minimo - 1e-6, 'perto da via')
      assert.ok(V.distanciaFixos(t.x, t.z) >= fixos - 1e-6, 'perto de estação/sinal/ponte/mirante')
      assert.ok(isFinite(t.y) && t.y > -0.5)
    }
  }
  // cabine, vãos e sinais: nada dentro do gabarito de 2,5 u de cada lado do eixo, nem 4 u de altura de passagem
  for (const t of [...a.coniferas, ...a.latifoliadas, ...a.arbustos, ...a.capim]) assert.ok(distEixo(t.x, t.z) > 3.3)
  // clareiras: densidade bem menor dentro do que fora
  const dentro = V.CLAREIRAS.reduce((s, [cx, cz, r]) => s + a.coniferas.filter(t => Math.hypot(t.x - cx, t.z - cz) < r).length / (Math.PI * r * r), 0) / V.CLAREIRAS.length
  const fora = a.coniferas.length / (265 * 144)
  assert.ok(dentro < fora * 0.2, `clareiras ${dentro} vs ${fora}`)
  // agrupamento: a contagem por células de 20 u varia (grupos naturais, não uma grade uniforme)
  const celulas = new Map(); for (const t of a.coniferas) { const k = Math.floor(t.x / 20) + ',' + Math.floor(t.z / 20); celulas.set(k, (celulas.get(k) || 0) + 1) }
  const v = [...celulas.values()], media = v.reduce((s, x) => s + x, 0) / v.length
  assert.ok(Math.sqrt(v.reduce((s, x) => s + (x - media) ** 2, 0) / v.length) > media * 0.5, 'agrupada')
})
test('Visual • estação e sinais livres de qualquer vegetação, pedra e junco num raio de segurança', () => {
  const a = V.planejarVegetacao(), pedras = V.planejarPedras(), m = V.planejarMargens()
  const pisos = G.pecasEstacao().filter(p => p.id === 'piso')
  const perto = (x, z) => pisos.some(p => Math.hypot(x - p.c[0], z - p.c[2]) < 3.2)
  for (const t of [...a.coniferas, ...a.latifoliadas, ...a.arbustos, ...a.capim, ...pedras, ...m.pedras, ...m.hastes]) assert.ok(!perto(t.x, t.z), 'objeto sobre a plataforma')
  for (const p of G.PASSES) { const s = G.amostra(p.sinal); for (const t of [...a.coniferas, ...a.arbustos, ...a.capim, ...pedras]) assert.ok(Math.hypot(t.x - s[0], t.z - s[2]) > 2.2, 'objeto no sinal') }
  for (const t of [...a.coniferas, ...a.latifoliadas, ...a.arbustos, ...pedras]) assert.ok(Math.hypot(t.x - 118, t.z - 36) > 5.5, 'objeto no mirante')
})
test('Visual • pedras e margens do riacho: barrancos recebem pedras, o riacho tem margens irregulares', () => {
  const p = V.planejarPedras(), m = V.planejarMargens()
  assert.ok(p.length > 100 && m.pedras.length > 150 && m.hastes.length > 100)
  for (const t of p) assert.ok(distEixo(t.x, t.z) >= 4.2 - 1e-6)
  const larguras = []; for (let x = -130; x < 135; x += 2) larguras.push(V.meiaLarguraRiacho(x, 1) + V.meiaLarguraRiacho(x, -1))
  assert.ok(Math.max(...larguras) - Math.min(...larguras) > 1.2, 'largura varia')
  assert.ok(V.meiaLarguraRiacho(0, 1) !== V.meiaLarguraRiacho(0, -1), 'margens assimétricas')
  for (const t of m.pedras) assert.ok(t.y < 0.6)
})
test('Visual • via: lastro fora do tabuleiro, dormentes e dois trilhos contínuos por trecho (sem ponteS duplicada); densidade detalhada em via-3d.test.js', () => {
  const via = construirVia(tex), lastros = via.children.filter(o => o.name.startsWith('lastro-')), dorm = via.children.filter(o => o.name.startsWith('dormentes-')), tril = via.children.filter(o => o.name.startsWith('trilho-'))
  const {P} = G.VIA, naoS = P.filter(x => x !== 'ponteS').length
  // trilhos: uma estação por amostra da grade física (0,5 u) fora da ponteS, nos dois lados (a versão anterior usava um bloco por amostra)
  const estacoes = tril.reduce((s, m) => s + m.userData.estacoes, 0)
  assert.ok(estacoes >= naoS && estacoes <= naoS + 2 * tril.length, `estações ${estacoes} vs amostras ${naoS}`)
  assert.equal(dorm.reduce((s, m) => s + m.count, 0), via.userData.estat.dormentes)
  assert.ok(via.userData.estat.dormentes >= naoS * 0.5 * 3.9, 'ao menos 4 dormentes por unidade (a versão anterior tinha 1)')
  for (const lastro of lastros) {
    const pos = lastro.geometry.attributes.position, idx = lastro.geometry.index.array
    for (let q = 0; q < idx.length; q += 3) {
      const cz = (pos.getZ(idx[q]) + pos.getZ(idx[q + 1]) + pos.getZ(idx[q + 2])) / 3, cx = (pos.getX(idx[q]) + pos.getX(idx[q + 1]) + pos.getX(idx[q + 2])) / 3, cy = (pos.getY(idx[q]) + pos.getY(idx[q + 1]) + pos.getY(idx[q + 2])) / 3
      assert.ok(!(Math.abs(cz) < 13.3 && Math.abs(cx) < 2.1 && cy > 6.5 && cy < 7.5), 'lastro sobre o tabuleiro')
    }
    assert.ok(lastro.geometry.attributes.normal.getY(3) > 0.5, 'lastro voltado para cima')
  }
  // os trilhos mantêm o eixo e a bitola (±0,31 do eixo) e a altura de contato dentro de 5 mm da versão anterior (0,18)
  const m = tril[0], p = m.geometry.attributes.position, a0 = G.amostra(0), t0 = G.tangente(0, 0.5), hz = Math.hypot(t0[0], t0[2])
  let ymax = -Infinity; for (let k = 0; k < 22; k++) ymax = Math.max(ymax, p.getY(k))
  assert.ok(Math.abs(ymax - (a0[1] + 0.18)) < 0.005, 'topo do trilho a ≤ 5 mm da altura anterior na primeira estação: ' + ymax)
  const c = {x: 0, z: 0}, n = 22; for (let k = 0; k < n; k++) { c.x += p.getX(k) / n; c.z += p.getZ(k) / n }
  const dist = sinal => Math.hypot(c.x - (a0[0] + sinal * 0.31 * (-t0[2] / hz)), c.z - (a0[2] + sinal * 0.31 * (t0[0] / hz)))
  assert.ok(Math.min(dist(-1), dist(1)) < 1e-3, 'o primeiro trilho continua num dos dois pontos ±0,31 do eixo (os mesmos da versão anterior)')
})
test('Visual • terreno: malha de 1 u segue exatamente a altura física e não passa da base do lastro', () => {
  const m = construirTerreno(tex), pos = m.geometry.attributes.position, nx = 276, {x0, z0} = G.MUNDO
  assert.equal(pos.count, 276 * 151)
  for (const [i, j] of [[0, 0], [100, 50], [137, 75], [275, 150], [60, 120]]) assert.ok(Math.abs(pos.getY(j * nx + i) - G.alturaTerreno(x0 + i, z0 + j)) < 1e-4)
  const H = (a, b) => pos.getY(b * nx + a)
  let pior = -Infinity
  for (let s = 0; s < L; s += 0.5) {
    const a = G.amostra(s); if (G.peca(s).startsWith('ponte') && Math.abs(a[2]) < 13.4) continue
    const t = G.tangente(s), hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, t[0] / hz]
    for (const lat of [-1.85, -1.3, 0, 1.3, 1.85]) {
      const fx = a[0] + n[0] * lat - x0, fz = a[2] + n[1] * lat - z0, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j
      const h = H(i, j) * (1 - u) * (1 - v) + H(i + 1, j) * u * (1 - v) + H(i, j + 1) * (1 - u) * v + H(i + 1, j + 1) * u * v
      pior = Math.max(pior, h - (a[1] - 0.03))
    }
  }
  assert.ok(pior < 0.01, 'terreno acima da base do lastro: ' + pior)
  // índice grosso (Leve/Equilibrado): 2 u, cobre o mesmo mundo e também não passa da base do lastro
  const g = m.userData.indices.grosso
  assert.ok(g.count < m.userData.indices.fino.count / 3.5 && g.count > 0)
  m.userData.detalheGeometrico(false); assert.equal(m.geometry.index.count, g.count)
  let piorGrosso = -Infinity
  for (let s = 0; s < L; s += 0.5) {
    const a = G.amostra(s); if (G.peca(s).startsWith('ponte') && Math.abs(a[2]) < 13.4) continue
    const t = G.tangente(s), hz = Math.hypot(t[0], t[2]), n = [-t[2] / hz, t[0] / hz]
    for (const lat of [-1.85, 0, 1.85]) {
      const fx = (a[0] + n[0] * lat - x0) / 2, fz = (a[2] + n[1] * lat - z0) / 2, i = Math.floor(fx) * 2, j = Math.floor(fz) * 2, u = fx - Math.floor(fx), v = fz - Math.floor(fz)
      const h = H(i, j) * (1 - u) * (1 - v) + H(i + 2, j) * u * (1 - v) + H(i, j + 2) * (1 - u) * v + H(i + 2, j + 2) * u * v
      piorGrosso = Math.max(piorGrosso, h - (a[1] - 0.03))
    }
  }
  assert.ok(piorGrosso < 0.05, 'malha de 2 u acima do lastro: ' + piorGrosso)
  m.userData.detalheGeometrico(true); assert.equal(m.geometry.index.count, m.userData.indices.fino.count)
  const spl = m.geometry.attributes.aSplat
  for (let k = 0; k < spl.count; k += 997) assert.ok(Math.abs(spl.getX(k) + spl.getY(k) + spl.getZ(k) + spl.getW(k) - 1) < 1e-5)
  assert.ok(m.material.userData.detalhe, 'uniform de detalhe (perfil Leve) disponível')
})
test('Visual • física intacta: peças da estação e geometria do circuito não foram alteradas', () => {
  const pecas = G.pecasEstacao()
  assert.equal(pecas.length, 6 + 6 + 4 + 6) // pisos, coberturas, pilares, mirante (1 piso + 4 pilares + 1 cobertura)
  assert.equal(G.ESTACAO.comprimento, 24); assert.equal(G.ESTACAO.folgaLateral, 1.9)
  assert.ok(Math.abs(L - 588) < 3)
  assert.ok(G.MUNDO.passo === 2, 'grade física continua em 2 u')
})
