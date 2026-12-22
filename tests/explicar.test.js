import test from 'node:test'
import assert from 'node:assert/strict'
import { explicarParada, statusDeTrens } from '../src/explicar.mjs'
import { criarControlador } from '../src/experiencias.mjs'

const DT = 1 / 30
const rodar = (c, s, f) => { for (let i = 0; i < Math.round(s / DT); i++) { c.quadro(DT); f?.(c.sim.obterEstado(), i) } }
const SEM_CONTAGEM = /\d+\s*(s\b|seg|min)|em \d|faltam|restam|\bcontagem\b/i

test('blocos: o cargueiro esperando no desvio aparece como ultrapassagem; o expresso atrás dele só "segue" (não é parada)', () => {
  const c = criarControlador({ id: 'blocos' }), mapa = c.sim.mapa, tipos = { A: new Set(), B: new Set() }; let exemplo = null
  rodar(c, 400, e => { for (const id of ['A', 'B']) { const x = explicarParada(e, mapa, id); if (x) { tipos[id].add(x.tipo); if (x.tipo === 'ultrapassagem') exemplo = x } } })
  assert.ok(tipos.B.has('ultrapassagem'), [...tipos.B].join()); assert.ok(tipos.A.has('seguindo') || tipos.A.size === 0, [...tipos.A].join())
  assert.equal(exemplo.parado, true); assert.equal(exemplo.por, 'A'); assert.match(exemplo.longo, /espera no desvio para o trem A passar/); assert.equal(exemplo.curto, 'no desvio, deixa o A passar')
  assert.ok(!tipos.A.has('ultrapassagem'), 'o expresso nunca é "ultrapassagem": quem espera é o cargueiro')
})

test('encontro: espera pelo trecho único = sinal; depois, cauda; depois some. Sem contagem regressiva em nenhum texto', () => {
  const c = criarControlador({ id: 'encontro' }), mapa = c.sim.mapa; c.sim.definirVelocidade('A', 26); c.sim.definirVelocidade('B', 24)
  const linha = []; let ant = null
  rodar(c, 500, e => { const x = explicarParada(e, mapa, 'A'); const k = x ? x.tipo : 'livre'; if (k !== ant) { linha.push(k); ant = k }; if (x) { assert.doesNotMatch(x.curto + ' ' + x.longo, SEM_CONTAGEM); assert.ok(x.curto.length <= 30, x.curto) } })
  assert.ok(linha.includes('sinal'), linha.join('>')); assert.ok(linha.includes('cauda'), linha.join('>') + ': a liberação pela cauda aparece')
  // a ordem em cada espera é sinal → cauda → livre (a cauda do outro libera o trecho)
  const i = linha.indexOf('sinal'); assert.ok(linha.indexOf('cauda', i) > i)
  const ultima = linha.lastIndexOf('livre'); assert.ok(ultima > linha.indexOf('cauda'))
})

test('a explicação "cauda" só ocorre com a frente do outro trem já fora do trecho e a cauda ainda dentro (conferido contra os intervalos do mapa)', () => {
  const c = criarControlador({ id: 'encontro' }), mapa = c.sim.mapa; c.sim.definirVelocidade('A', 26); c.sim.definirVelocidade('B', 24)
  const T = mapa.blocos[0].uso.A[0], V = mapa.rotas.B.voltaM, mod = (a, m) => ((a % m) + m) % m; let n = 0
  rodar(c, 500, e => { const x = explicarParada(e, mapa, 'A'); if (x?.tipo === 'cauda') { n++; const B = e.trens.find(t => t.id === 'B'), frente = mod(B.s - mapa.blocos[0].uso.B[0].inicio, V), cauda = mod(B.s - B.comprimento - 1.5 - mapa.blocos[0].uso.B[0].inicio, V); assert.ok(frente > T.comp && cauda <= T.comp, `frente ${frente.toFixed(1)} cauda ${cauda.toFixed(1)} bloco ${T.comp.toFixed(1)}`) } })
  assert.ok(n > 0)
})

test('pausa e parada manual têm prioridade e texto próprio; o estado do motor não é alterado', () => {
  const c = criarControlador({ id: 'blocos' }), mapa = c.sim.mapa; rodar(c, 30)
  const antes = JSON.stringify(c.sim.obterEstado()); const e = c.sim.obterEstado(); explicarParada(e, mapa, 'A'); statusDeTrens(e, mapa); assert.equal(JSON.stringify(c.sim.obterEstado()), antes)
  c.acoes.pausar(); let x = explicarParada(c.sim.obterEstado(), mapa, 'B'); assert.equal(x.tipo, 'pausa'); assert.match(statusDeTrens(c.sim.obterEstado(), mapa), /^Pausado {3}A · \d+ km\/h {3}\/ {3}B · \d+ km\/h$/)
  c.acoes.continuar(); c.sim.definirVelocidade('B', 0); rodar(c, 80)
  x = explicarParada(c.sim.obterEstado(), mapa, 'B'); assert.equal(x.tipo, 'manual'); assert.match(x.longo, /velocidade dele foi ajustada para 0/); assert.match(statusDeTrens(c.sim.obterEstado(), mapa), /B · parado \(velocidade 0\)/)
  assert.notEqual(explicarParada(c.sim.obterEstado(), mapa, 'A')?.tipo, 'manual')
})

test('trocar de trem durante a espera: o mesmo estado explica o trem seguido; nada trava nem some', () => {
  const c = criarControlador({ id: 'encontro' }), mapa = c.sim.mapa; c.sim.definirVelocidade('A', 26); c.sim.definirVelocidade('B', 24); let ok = 0
  rodar(c, 400, (e, i) => {
    const A = explicarParada(e, mapa, 'A'), B = explicarParada(e, mapa, 'B')
    if (A?.parado) { // quem espera é o A; troca para o B e volta, com a espera em andamento
      const antes = c.cabine.seguindo; c.acoes.trem(); const q = c.cabine.atualizar(0, e); assert.notEqual(q.seguindo, antes)
      const seguido = explicarParada(e, mapa, q.seguindo); assert.deepEqual(seguido, q.seguindo === 'A' ? A : B)
      c.acoes.trem(); assert.deepEqual(explicarParada(e, mapa, c.cabine.seguindo), c.cabine.seguindo === 'A' ? A : B); ok++
    }
  })
  assert.ok(ok > 5)
  // o texto do cartão mostra os dois trens ao mesmo tempo, independente de quem está seguido
  const e = c.sim.obterEstado(); assert.match(statusDeTrens(e, mapa), /A · .+ {3}\/ {3}B · .+/)
})

test('status: cabe no cartão (≤ 52 caracteres) em todos os casos e só cita velocidade real quando em movimento', () => {
  for (const id of ['blocos', 'encontro']) {
    const c = criarControlador({ id }); const mapa = c.sim.mapa; c.sim.definirVelocidade('A', 26); c.sim.definirVelocidade('B', 24); let max = 0, textos = new Set()
    rodar(c, 400, e => { const s = statusDeTrens(e, mapa); max = Math.max(max, s.length); textos.add(s.replace(/\d+ km\/h/g, 'N km/h')) })
    assert.ok(max <= 52, `${id}: ${max}`); assert.ok([...textos].some(s => /aguarda|no desvio/.test(s)), [...textos].slice(0, 6).join(' | '))
  }
  assert.equal(explicarParada({ pausado: false, trens: [] }, { blocos: [] }, 'A'), null)
})
