// Ensaio sem renderização: despacho.mjs + patio.mjs + as rotas fechadas de retornos/rotas.mjs, com composições de composicao.mjs.
// Sem DOM, sem Three.js e sem imports: recebe os módulos por injeção (`api`), então roda em qualquer pasta.
//   api = { despacho: {criarEstado, passo, comando}, composicao: {validarComposicao}, demo: rotasDemo(), patio: {cenarios, dentroDoTrecho} }
// Unidades: o despacho trabalha em METROS e km/h; as rotas em unidades da cena (1 unidade = 3 m). O comprimento real de cada
// percurso (`rota.comprimentoM`) é a `volta` do trem e `rota.aproximacaoM` é onde começa o trecho comum.
//
// O QUE SE VERIFICA, passo a passo (0,2 s), com a GEOMETRIA das rotas e não só com os números do despacho:
//   • locomotiva e cauda: pontos do corpo do trem (a cada 1,5 m, da frente até a cauda) transformados por route(d);
//   • o trecho comum é x ∈ [−25, 25] em z = 0. Dois trens com pontos nele ao mesmo tempo = falha 'dois-no-trecho';
//   • distância mínima entre os corpos < 1,1 unidade (largura do vagão ≈ 1,05) = falha 'sobreposicao';
//   • alertas do despacho (entrada sem reserva) = falha 'alerta';
//   • depois de uma parada e retomada, os dois trens têm de andar = falha 'sem-progresso'.
// Os casos que falharem ficam em `falhas` (com instante, distância e posições). Nada é escondido nem ajustado nos módulos da raiz.

export const PASSO_S = 0.2
export const LARGURA_CORPO = 1.1 // distância mínima (unidades) entre eixos de dois trens
export const COMPOSICOES_PADRAO = Object.freeze({
  A: Object.freeze(['passageiros', 'passageiros', 'carga']),
  B: Object.freeze(['carga', 'tanque', 'tanque', 'tanque', 'carga'])
})
const M = 3 // metros por unidade

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// Pontos do eixo do trem (unidades), da frente à cauda, a cada `passoM` metros.
export function pontosDoTrem(rota, tr, passoM = 1.5) {
  const pts = [], n = Math.max(1, Math.ceil(tr.comprimento / passoM))
  for (let k = 0; k <= n; k++) pts.push(rota.route((tr.s - Math.min(tr.comprimento, k * passoM)) / M))
  return pts
}
const noTrecho = p => Math.abs(p[1]) < 1e-6 && p[0] >= -25 - 1e-6 && p[0] <= 25 + 1e-6

// Estado inicial do despacho com as rotas reais. `s0` em metros (posição da frente na volta).
export function montarEstado(api, { composicaoA = COMPOSICOES_PADRAO.A, composicaoB = COMPOSICOES_PADRAO.B, config, s0 = { A: 30, B: 10 }, v = { A: 0, B: 0 }, vAlvo = { A: 40, B: 25 } } = {}) {
  const [N, S] = api.demo.rotas, cA = api.composicao.validarComposicao(composicaoA), cB = api.composicao.validarComposicao(composicaoB)
  if (!cA.ok || !cB.ok) throw new RangeError((cA.erros.concat(cB.erros)).join(' '))
  const trens = [[N, cA, 'A', 'Trem A'], [S, cB, 'B', 'Trem B']].map(([r, c, id, nome]) => ({
    id, nome, comprimento: c.comprimentoM, aproximacao: r.aproximacaoM, volta: r.comprimentoM, s: s0[id], v: v[id], vAlvo: vAlvo[id]
  }))
  return api.despacho.criarEstado({ trecho: api.demo.trechoComum.comprimento * M, trens, config })
}

// Observa o estado: ocupação geométrica do trecho e folga entre os corpos.
export function observar(api, estado) {
  const [N, S] = api.demo.rotas, rotas = { A: N, B: S }
  const pts = Object.fromEntries(estado.trens.map(t => [t.id, pontosDoTrem(rotas[t.id], t)]))
  const ocupa = Object.fromEntries(Object.entries(pts).map(([id, p]) => [id, p.some(noTrecho)]))
  let folga = Infinity, onde = null
  for (const a of pts.A) for (const b of pts.B) { const d = dist(a, b); if (d < folga) { folga = d; onde = [a, b] } }
  return { ocupa, dois: ocupa.A && ocupa.B, folga, onde }
}

// Simula passo a passo e junta as falhas. `aoPasso(estado, t)` pode devolver um estado novo (comandos).
function simular(api, estado, { ate, dt = PASSO_S, aoPasso = null, ate20 = null, parar = null }) {
  const falhas = [], marcas = { folgaMin: Infinity, passosDois: 0, passos: 0, maxAlertas: 0 }
  let e = estado, jaDois = false, jaSobre = false, jaAlerta = false
  const t0 = e.t
  while (e.t - t0 < ate - 1e-9) {
    e = api.despacho.passo(e, dt)
    const o = observar(api, e)
    marcas.passos++
    marcas.folgaMin = Math.min(marcas.folgaMin, o.folga)
    if (o.dois) { marcas.passosDois++; if (!jaDois) { jaDois = true; falhas.push({ tipo: 'dois-no-trecho', t: +e.t.toFixed(1), detalhe: 'locomotiva ou cauda dos dois trens no trecho comum ao mesmo tempo' }) } }
    if (o.folga < LARGURA_CORPO && !jaSobre) { jaSobre = true; falhas.push({ tipo: 'sobreposicao', t: +e.t.toFixed(1), folga: +o.folga.toFixed(3), onde: o.onde.map(p => p.slice(0, 2).map(v => +v.toFixed(2))), detalhe: `corpos a ${o.folga.toFixed(2)} unidades (mínimo ${LARGURA_CORPO})` }) }
    if (e.alertas.length && !jaAlerta) { jaAlerta = true; falhas.push({ tipo: 'alerta', t: +e.t.toFixed(1), detalhe: e.alertas.at(-1).texto }) }
    marcas.maxAlertas = Math.max(marcas.maxAlertas, e.alertas.length)
    if (aoPasso) { const n = aoPasso(e); if (n) e = n }
    if (ate20 && e.trens.every(t => t.voltas >= ate20)) break
    if (parar && parar(e)) break
  }
  return { estado: e, falhas, marcas }
}

const distanciaPercorrida = (t0, t1) => (t1.voltas - t0.voltas) * t1.volta + (t1.s - t0.s)

// 1) Duas composições por N voltas cada, sem paradas.
export function ensaiarVoltas(api, { voltas = 20, config, composicaoA, composicaoB, limiteS = 12000 } = {}) {
  const e0 = montarEstado(api, { composicaoA, composicaoB, config })
  const r = simular(api, e0, { ate: limiteS, ate20: voltas })
  const [A, B] = r.estado.trens
  const completou = A.voltas >= voltas && B.voltas >= voltas
  const falhas = r.falhas.slice()
  if (!completou) falhas.push({ tipo: 'voltas', t: +r.estado.t.toFixed(1), detalhe: `em ${limiteS} s: A ${A.voltas} voltas, B ${B.voltas} voltas (meta ${voltas})` })
  return {
    caso: 'voltas', ok: falhas.length === 0, falhas, completou, tempoS: +r.estado.t.toFixed(1), voltas: { A: A.voltas, B: B.voltas },
    passagens: { A: A.passagens, B: B.passagens }, espera: { A: +A.espera.toFixed(1), B: +B.espera.toFixed(1) }, folgaMin: +r.marcas.folgaMin.toFixed(3),
    voltaM: { A: A.volta, B: B.volta }, comprimentoM: { A: A.comprimento, B: B.comprimento }, passos: r.marcas.passos
  }
}

// 2) Parada e retomada. `quando`: instante (s) em que A pára; ele fica parado `duracao` s. Depois B também é parado e retomado.
// Os dois têm de avançar (distância percorrida) depois de cada retomada.
export function ensaiarParadas(api, { config, composicaoA, composicaoB, quandoA = 120, duracao = 90, janela = 400, dentroDoTrecho = false } = {}) {
  let e = montarEstado(api, { composicaoA, composicaoB, config })
  const falhas = [], etapas = []
  const alvoA = e.trens[0].vAlvo, alvoB = e.trens[1].vAlvo
  // 2a) até o instante da parada (ou até A estar dentro do trecho, se pedido)
  let r = simular(api, e, { ate: 4000, parar: x => dentroDoTrecho ? api.patio.dentroDoTrecho(x, x.trens[0]) && x.t > quandoA : x.t >= quandoA })
  falhas.push(...r.falhas); e = r.estado
  const antes = structuredClone(e.trens)
  e = api.despacho.comando(e, 'A', 0)
  const dentroAoParar = api.patio.dentroDoTrecho(e, e.trens[0])
  r = simular(api, e, { ate: duracao }); falhas.push(...r.falhas); e = r.estado
  const durante = structuredClone(e.trens)
  const A = e.trens[0]
  if (A.v > 0.05) falhas.push({ tipo: 'nao-parou', t: +e.t.toFixed(1), detalhe: `A ainda a ${A.v.toFixed(1)} km/h depois de ${duracao} s parado` })
  etapas.push({ etapa: 'A parado', t: +e.t.toFixed(1), dentroDoTrecho: dentroAoParar, v: { A: +A.v.toFixed(2), B: +e.trens[1].v.toFixed(2) }, dono: e.dono, situacaoB: e.trens[1].situacao, motivoB: e.trens[1].motivo?.codigo ?? null })
  // retomada de A
  e = api.despacho.comando(e, 'A', alvoA)
  const base = structuredClone(e.trens)
  r = simular(api, e, { ate: janela }); falhas.push(...r.falhas); e = r.estado
  for (const [i, id] of ['A', 'B'].entries()) {
    const d = distanciaPercorrida(base[i], e.trens[i])
    etapas.push({ etapa: `${id} depois de A retomar`, percorridoM: +d.toFixed(1) })
    if (d < 50) falhas.push({ tipo: 'sem-progresso', t: +e.t.toFixed(1), detalhe: `${id} andou só ${d.toFixed(1)} m em ${janela} s depois da retomada de A` })
  }
  // parada de B por `duracao`, e retomada
  e = api.despacho.comando(e, 'B', 0)
  r = simular(api, e, { ate: duracao }); falhas.push(...r.falhas); e = r.estado
  e = api.despacho.comando(e, 'B', alvoB)
  const base2 = structuredClone(e.trens)
  r = simular(api, e, { ate: janela }); falhas.push(...r.falhas); e = r.estado
  for (const [i, id] of ['A', 'B'].entries()) {
    const d = distanciaPercorrida(base2[i], e.trens[i])
    etapas.push({ etapa: `${id} depois de B retomar`, percorridoM: +d.toFixed(1) })
    if (d < 50) falhas.push({ tipo: 'sem-progresso', t: +e.t.toFixed(1), detalhe: `${id} andou só ${d.toFixed(1)} m em ${janela} s depois da retomada de B` })
  }
  void antes; void durante
  return { caso: dentroDoTrecho ? 'paradas-dentro-do-trecho' : 'paradas', ok: falhas.length === 0, falhas, etapas, tempoS: +e.t.toFixed(1) }
}

// 3) Cenários de patio.mjs sobre as rotas reais. A posição dentro da volta é refeita para manter a mesma distância até a boca
// do trecho (s' = s − aproximacao + aproximacao da rota) e `comprimento` e velocidades ficam como no cenário.
export function ensaiarCenario(api, cenario, { config, duracao } = {}) {
  const [N, S] = api.demo.rotas, rotas = [N, S]
  const trens = cenario.inicio.trens.map((t, i) => ({
    ...structuredClone(t), aproximacao: rotas[i].aproximacaoM, volta: rotas[i].comprimentoM,
    s: ((t.s - t.aproximacao + rotas[i].aproximacaoM) % rotas[i].comprimentoM + rotas[i].comprimentoM) % rotas[i].comprimentoM
  }))
  let e
  try { e = api.despacho.criarEstado({ trecho: cenario.inicio.trecho, trens, config }) } catch (erro) {
    // incompatibilidade registrada, não escondida: o despacho recusa o início (por exemplo, trem mais longo que a volta)
    return { caso: 'patio:' + cenario.id, ok: false, falhas: [{ tipo: 'inicio-recusado', t: 0, detalhe: erro.message, comprimentosM: trens.map(t => +t.comprimento.toFixed(1)), voltasM: trens.map(t => +t.volta.toFixed(1)) }], folgaMin: null, tempoS: 0, passagens: [] }
  }
  const pend = cenario.comandos.map(c => ({ ...c })), falhas = []
  const r = simular(api, e, {
    ate: duracao ?? cenario.duracao,
    aoPasso: x => { if (pend.length && x.t >= pend[0].t) { const c = pend.shift(); return api.despacho.comando(x, c.id, c.vAlvo) } return null }
  })
  falhas.push(...r.falhas)
  return { caso: 'patio:' + cenario.id, ok: falhas.length === 0, falhas, folgaMin: +r.marcas.folgaMin.toFixed(3), tempoS: +r.estado.t.toFixed(1), passagens: r.estado.trens.map(t => t.passagens) }
}

// 4) Todas as combinações de 0 a 5 vagões (tipos fixos por posição), poucas voltas cada.
export function ensaiarMatriz(api, { voltas = 3, config, tipos = ['carga', 'tanque', 'passageiros', 'carga', 'tanque'] } = {}) {
  const resultados = []
  for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) {
    const r = ensaiarVoltas(api, { voltas, config, composicaoA: tipos.slice(0, a), composicaoB: tipos.slice().reverse().slice(0, b), limiteS: 4000 })
    resultados.push({ vagoesA: a, vagoesB: b, ok: r.ok, falhas: r.falhas.map(f => f.tipo), folgaMin: r.folgaMin })
  }
  return { resultados, falharam: resultados.filter(r => !r.ok) }
}

export function relatorio(r) {
  const l = [`${r.ok ? '✔' : '✖'} ${r.caso}`]
  for (const f of r.falhas) l.push(`   ✖ ${f.tipo} em t=${f.t}s: ${f.detalhe}`)
  return l.join('\n')
}

// Limitações e achados deste ensaio (também repetidos no PRONTO.md).
export const LIMITACOES = Object.freeze([
  'O despacho trata o trecho comum como um segmento exato (x de −25 a 25). Na junção as duas rotas divergem como um desvio; com a margem de parada padrão (6 m) o trem que espera fica a ~2 unidades da boca, onde os trilhos estão a menos de 0,5 unidade um do outro, e encosta na cauda do outro. Margem de parada de 15 m ou mais resolve (config.margemParada).',
  'A cena precisa de volta maior que comprimento + trecho + 2 × margem: o cargueiro de 30 vagões de patio.mjs (522 m) não cabe na rota sul (488 m) e o despacho recusa o início.',
  'A verificação geométrica usa o eixo do trem (pontos a cada 1,5 m) e a largura de 1,1 unidade; não considera balanço em curva nem acoplamentos.',
  'O despacho não modela os desvios das rotas nem os sinais; só reserva o trecho comum.',
  'Passos de 0,2 s: um contato mais curto que isso (a 40 km/h, 2,2 m) poderia passar despercebido; a folga mínima observada serve de margem.'
])
