import test from 'node:test'
import assert from 'node:assert/strict'
import { cenarios } from '../src/patio.mjs'
import { bridgeState } from '../src/bridge-routes.js'
import { passo as passoD, comando as comandoD } from '../src/despacho.mjs'
import { sinais, ocupaCancela } from '../src/ponte-oito.mjs'
import { criarPonte, passoPonte, pedirOito, comandoPonte, veiculos, sincronia, resumo, agulhas, rodar, colisoes, distanciaMinima, noComum, poses, saltos } from './ponte-oito-util.mjs'

const comRota = ev => ev.filter(e => e.tipo === 'rota')
const passagens = S => S.d.trens.map(t => t.passagens)
const limpo = (st, rotulo = '') => {
  assert.equal(st.colisoes.length, 0, rotulo + ' colisão ' + JSON.stringify(st.colisoes[0]))
  assert.equal(st.saltos.length, 0, rotulo + ' salto ' + JSON.stringify(st.saltos[0]))
  assert.equal(st.doisNoComum, 0, rotulo + ' dois trens no trecho comum')
  assert.equal(st.alertas, 0, rotulo + ' alertas do despacho')
}

test('modo padrão: a trajetória é idêntica à do despacho puro nos três cenários', () => {
  for (const sc of cenarios) {
    let S = criarPonte(sc), D = bridgeState(sc), t = 0, liberou = false
    const liberar = sc.comandos[0]?.t
    while (t < 900) {
      if (liberar !== undefined && !liberou && t >= liberar) { liberou = true; S = comandoPonte(S, 'B', 20); D = comandoD(D, 'B', 20) }
      S = passoPonte(S, 0.1); D = passoD(D, 0.1); t += 0.1
      for (const [i, tr] of D.trens.entries()) {
        assert.ok(Math.abs(S.d.trens[i].v - tr.v) < 1e-6, `${sc.id} v ${t}`)
        assert.ok(Math.abs(S.d.trens[i].s - tr.s) < 1e-6, `${sc.id} s ${t}`)
      }
    }
    assert.deepEqual(S.ex.A.pecas.map(p => p.loop), S.ex.A.pecas.map(() => 'N'), sc.id + ': A só na própria alça')
    assert.equal(sincronia(S).estado, 'desligado')
  }
})

test('Em oito começa desligado e cada trem repete a própria alça', () => {
  for (const sc of cenarios) {
    const S0 = criarPonte(sc), st = rodar(S0, 1500, 0.25)
    limpo(st, sc.id)
    assert.equal(st.rotas.filter(r => r.troca).length, 0, sc.id + ': desligado nunca troca de alça')
    assert.equal(st.S.ex.A.frame, 'N'); assert.equal(st.S.ex.B.frame, 'S')
  }
})

test('ligado: alterna os lados por 20 travessias de cada trem, sem salto, colisão ou impasse, nos três cenários', () => {
  for (const sc of cenarios) {
    let S = pedirOito(criarPonte(sc), true)
    const antes = passagens(S)
    const lib = sc.comandos[0]?.t
    const st = rodar(S, 3600, 0.2, (t, Sx) => (lib !== undefined && Math.abs(t - lib) < 0.1 ? comandoPonte(Sx, 'B', 20) : null))
    limpo(st, sc.id)
    const depois = passagens(st.S)
    assert.ok(depois[0] - antes[0] >= 20 && depois[1] - antes[1] >= 20, `${sc.id}: travessias ${depois}`)
    assert.ok(st.minDist > 3.5, 'distância mínima entre veículos ' + st.minDist)
    assert.ok(st.simultaneo > 100, 'circulação simultânea ' + st.simultaneo)
    assert.equal(sincronia(st.S).estado, 'ligado')
    assert.equal(st.S.t > 3000, true)
  }
})

test('ligado: quem entra pelo norte sai pelo sul e vice-versa, alternando', () => {
  const S0 = pedirOito(criarPonte(cenarios[0]), true)
  const st = rodar(S0, 2400, 0.2)
  const rot = st.rotas.filter(r => r.trem === 'A')
  assert.ok(rot.length >= 10)
  const saidas = rot.map(r => r.saida)
  for (let i = 1; i < saidas.length; i++) assert.notEqual(saidas[i], saidas[i - 1], 'A deve alternar de alça: ' + saidas.join())
})

test('alternar ao vivo: liga e desliga sem reiniciar o relógio nem teletransportar, em vários instantes', () => {
  for (const sc of cenarios) for (const t0 of [0, 7, 31, 58, 93, 140, 211]) {
    let S = criarPonte(sc), t = 0
    const marca = { ligou: false, desligou: false }
    const st = rodar(S, 900, 0.1, (tt, Sx) => {
      if (!marca.ligou && tt >= t0) { marca.ligou = true; return pedirOito(Sx, true) }
      if (!marca.desligou && tt >= t0 + 420) { marca.desligou = true; return pedirOito(Sx, false) }
    })
    limpo(st, `${sc.id} t0=${t0}`)
    assert.ok(Math.abs(st.S.t - 900) < 1e-6, 'relógio contínuo')
    assert.ok(st.S.d.trens.every(x => x.voltas >= 0))
    assert.equal(st.S.oito.pedido, false)
  }
})

test('desligar volta a dois percursos fixos e distintos, sem confirmação de reinício', () => {
  for (const sc of cenarios) {
    let S = pedirOito(criarPonte(sc), true)
    S = rodar(S, 600, 0.2).S
    S = pedirOito(S, false)
    const st = rodar(S, 900, 0.2)
    limpo(st, sc.id)
    const fim = st.S
    assert.equal(sincronia(fim).estado, 'desligado', sc.id + ' deveria concluir a sincronia: ' + sincronia(fim).texto)
    assert.notEqual(fim.ex.A.frame === fim.ex.B.frame && !noComum(fim, 'A'), true)
    const finais = fim.ids.map(id => fim.ex[id].commit?.exit ?? fim.ex[id].frame)
    assert.notEqual(finais[0], finais[1])
  }
})

test('pedido guardado: Sincronizando para ligar/desligar, com quem aguarda e por quê', () => {
  let S = criarPonte(cenarios[0])
  S = rodar(S, 5, 0.1).S
  S = pedirOito(S, true)
  const s = sincronia(S)
  assert.equal(s.pendente, true); assert.equal(s.estado, 'sincronizando-ligar')
  assert.match(s.rotulo, /Sincronizando para ligar/)
  assert.ok(s.detalhes.length >= 1 && s.detalhes.every(d => d.id && d.texto.length > 5))
  S = pedirOito(rodar(S, 1500, 0.2).S, false)
  assert.match(sincronia(S).rotulo, /Sincronizando para desligar|Desligado/)
})

test('pedidos repetidos: o último vale e nenhum desfaz rota já confirmada', () => {
  for (const sc of cenarios) {
    let S = criarPonte(sc)
    const lib = sc.comandos[0]?.t
    const st = rodar(S, 600, 0.1, (t, Sx) => {
      if (lib !== undefined && Math.abs(t - lib) < 0.05) return comandoPonte(Sx, 'B', 20)
      if (Math.round(t * 10) % 7 === 0) return pedirOito(Sx, Math.round(t) % 2 === 0)
    })
    limpo(st, sc.id)
    S = pedirOito(pedirOito(pedirOito(st.S, true), false), true)
    assert.equal(S.oito.pedido, true)
    S = rodar(S, 1200, 0.2, (t, Sx) => (sc.comandos[0] && Sx.ex.B.alvo === 0 ? comandoPonte(Sx, 'B', 20) : null)).S
    assert.equal(sincronia(S).estado, 'ligado')
  }
})

test('pausa: sem avanço não há física; o pedido fica guardado e é aplicado ao retomar', () => {
  let S = criarPonte(cenarios[0]); S = rodar(S, 40, 0.1).S
  const a = poses(S), t = S.t
  S = pedirOito(S, true)
  S = passoPonte(S, 0)
  assert.equal(S.t, t); assert.deepEqual(poses(S), a)
  assert.equal(S.oito.pedido, true); assert.equal(sincronia(S).pendente, true)
  limpo(rodar(S, 900, 0.1), 'retomada')
})

test('quadros lentos (0,5 s e 1 s) mantêm exclusividade e continuidade', () => {
  for (const sc of cenarios) for (const dt of [0.5, 1]) {
    const st = rodar(pedirOito(criarPonte(sc), true), 1500, dt, null, { vmax: 40 })
    limpo(st, `${sc.id} dt ${dt}`)
  }
  const lento = rodar(pedirOito(criarPonte(cenarios[2]), true), 1200, 0.1, null, { quadrosLentos: t => (Math.floor(t / 20) % 2 ? 1 : 0.05) })
  limpo(lento, 'quadros alternados')
})

test('trem parado pelo operador: o outro segue e, ao retomar, a troca conclui; o texto diz quem retomar', () => {
  for (const sc of cenarios) {
    let S = criarPonte(sc), parou = false, retomou = false, texto = ''
    const st = rodar(S, 1500, 0.1, (t, Sx) => {
      if (t >= 20 && !parou) { parou = true; return pedirOito(comandoPonte(Sx, 'A', 0), true) }
      if (parou && !retomou) { const s = sincronia(Sx); if (s.texto) texto = s.texto }
      if (t >= 300 && !retomou) { retomou = true; return comandoPonte(comandoPonte(Sx, 'A', 30), 'B', 20) }
    })
    limpo(st, sc.id)
    assert.ok(/A/.test(texto) || sincronia(st.S).estado === 'ligado')
    assert.equal(sincronia(st.S).estado, 'ligado')
    assert.ok(st.S.d.trens[0].passagens >= 3)
  }
})

test('velocidades diferentes entre os trens', () => {
  for (const [a, b] of [[40, 8], [8, 40], [20, 35], [5, 5]]) {
    let S = pedirOito(comandoPonte(comandoPonte(criarPonte(cenarios[0]), 'A', a), 'B', b), true)
    limpo(rodar(S, 1800, 0.2), `${a}/${b}`)
  }
})

test('um evento do cenário (cargueiro parado na ponte) não é desfeito pelo Em oito', () => {
  let S = pedirOito(criarPonte(cenarios[1]), true)
  const st = rodar(S, 1200, 0.1, (t, Sx) => (Math.abs(t - 150) < 0.05 && Sx.ex.B.alvo !== 20 ? comandoPonte(Sx, 'B', 20) : null))
  limpo(st)
  assert.equal(st.S.ex.B.alvo, 20)
})

test('vagões seguem o caminho histórico da locomotiva', () => {
  const st = rodar(pedirOito(criarPonte(cenarios[0]), true), 800, 0.05)
  limpo(st)
  const S = st.S, P = veiculos(S, 'A')
  for (let j = 1; j < P.length; j++) assert.ok(Math.hypot(P[j].x - P[j - 1].x, P[j].z - P[j - 1].z) < 5.8 * 1.01 && Math.hypot(P[j].x - P[j - 1].x, P[j].z - P[j - 1].z) > 3.5)
})

test('sinais, agulhas e cancela leem o estado real', () => {
  let S = pedirOito(criarPonte(cenarios[2]), true)
  let abriu = false, fechou = false
  const st = rodar(S, 600, 0.1, (t, Sx) => { if (ocupaCancela(Sx)) fechou = true; else abriu = true; const g = sinais(Sx); assert.ok(['livre', 'pare', 'atencao'].includes(g.N) && ['livre', 'pare', 'atencao'].includes(g.S)); assert.ok(agulhas(Sx).oeste && agulhas(Sx).leste) })
  limpo(st)
  assert.ok(abriu && fechou)
})

test('o resumo expõe alça, saída e motivo de cada trem', () => {
  const S = rodar(criarPonte(cenarios[2]), 30, 0.1).S, R = resumo(S)
  assert.equal(R.trens.length, 2)
  assert.ok(R.trens.some(t => t.motivo?.texto))
})
