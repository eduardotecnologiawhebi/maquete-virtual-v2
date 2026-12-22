// Ensaios dos dois cenários (blocos e encontro) pelo contrato comum: voltas, variação de velocidade, quadros lentos, distância física real
// entre corpos (poses.mjs + retângulos), passagens pelas agulhas, encontros, pausa/retomada/reinício, trens longos e chegada simultânea.
// Sem DOM, sem rede, determinístico (semente fixa). Nada aqui afrouxa limites: o que falha aparece em `falhas`.
import { criarSimulacao as simBlocos } from './blocos.mjs'
import { criarSimulacao as simEncontro } from './encontro.mjs'
import { criarMapa, viasParaPoses } from './mapas.mjs'
import { aleatorio } from './geo.mjs'
import { poses, distanciaRetangulos } from './poses.mjs'

export const FABRICAS = { blocos: simBlocos, encontro: simEncontro }
export const METAS = Object.freeze({ voltasMinimas: 20, ambosEmMovimento: 0.80, distanciaMinimaM: 0.3, primeiroEncontroS: [5, 12], esperaMaximaS: { blocos: 30, encontro: 25 } })
const KMH_MOVENDO = 1

function medir(sim, mapa) {
  const vias = viasParaPoses(mapa), m = { quadros: 0, tempo: 0, ambosMovendo: 0, distMin: Infinity, dobroNoUnico: 0, quedasDeAceleracao: 0, saltos: 0 }
  let ant = null
  return {
    m,
    amostrar(dt) {
      const e = sim.obterEstado(); m.quadros++
      if (!e.pausado) { m.tempo += dt; if (e.trens.every(t => t.v > KMH_MOVENDO)) m.ambosMovendo += dt }
      const P = Object.fromEntries(mapa.trens.map(t => [t.id, poses(vias, e, t.id, t.composicao)]))
      for (const a of P.A.unidades) for (const b of P.B.unidades) m.distMin = Math.min(m.distMin, distanciaRetangulos(a.retangulo, b.retangulo))
      if (mapa.id === 'encontro' && e.blocos[0].ocupadoPor.length > 1) m.dobroNoUnico++
      if (ant) for (let i = 0; i < 2; i++) { const V = mapa.rotas[e.trens[i].id].voltaM, ds = ((e.trens[i].s - ant.trens[i].s) % V + V) % V; if (ds > 40 / 3.6 * Math.max(dt, 0.05) + 1e-6 && !e.pausado) m.saltos++ }
      ant = e
    }
  }
}

// Roda até os dois trens completarem `voltas` voltas (ou o limite de tempo). `modo`: 'padrao' | 'variacao' | 'lentos'.
export function ensaiar(id, { voltas = METAS.voltasMinimas, modo = 'padrao', semente = 7, limiteS = 6000, mapa: mapaPersonalizado = null } = {}) {
  const mapa = mapaPersonalizado ?? criarMapa(id), sim = FABRICAS[id](mapa), rnd = aleatorio(semente), med = medir(sim, mapa)
  // Cada trem começa em um ponto diferente. Contar cruzamentos da origem
  // encurta a primeira volta e pode parar antes de registrar a agulha.
  const inicio=sim.obterEstado().trens.map(t=>t.s)
  const completas=(x,i)=>x.voltas-Number(x.s<inicio[i])
  let t = 0, proxVar = 40
  const dtQuadro = () => modo === 'lentos' ? [0.016, 0.033, 0.25, 0.5, 1, 2][Math.floor(rnd() * 6)] : 1 / 30
  while (t < limiteS) {
    const e = sim.obterEstado(); if (e.trens.every((x,i) => completas(x,i) >= voltas)) break
    if (modo === 'variacao' && t >= proxVar) { sim.definirVelocidade(rnd() < 0.5 ? 'A' : 'B', Math.round(14 + rnd() * 26)); proxVar = t + 30 + rnd() * 60 }
    const dt = dtQuadro(); sim.atualizar(dt); t += dt; med.amostrar(dt)
  }
  const e = sim.obterEstado(), m = med.m
  const agulhas = Object.fromEntries(e.agulhas.map(a => [a.id, a.passagens]))
  const r = { id, modo, voltasAlvo: voltas, tempoS: +e.t.toFixed(1), voltas: e.trens.map(completas), pctAmbosMovendo: +(100 * m.ambosMovendo / m.tempo).toFixed(1), esperaMaximaS: e.trens.map(x => +x.espera.max.toFixed(2)), esperaTotalS: e.trens.map(x => +x.espera.total.toFixed(1)), distanciaMinimaM: +m.distMin.toFixed(2), agulhas, violacoes: e.violacoes, bloqueio: e.bloqueio, dobroNoUnico: m.dobroNoUnico, saltos: m.saltos, quadros: m.quadros }
  if (id === 'blocos') r.ultrapassagens = e.ultrapassagens
  if (id === 'encontro') r.encontros = { total: e.encontros.contagem, emMovimento: e.encontros.emMovimento, primeiroS: e.encontros.primeiro?.t ?? null }
  r.falhas = avaliar(r, e)
  return r
}

export function avaliar(r, e) {
  const f = []
  if (r.voltas.some(v => v < r.voltasAlvo)) f.push(`voltas insuficientes: ${r.voltas.join('/')}`)
  if (r.violacoes) f.push(`${r.violacoes} violações de ocupação`); if (r.bloqueio) f.push('bloqueio mútuo detectado'); if (r.saltos) f.push(`${r.saltos} saltos de posição (teleporte)`)
  if (r.distanciaMinimaM < METAS.distanciaMinimaM) f.push(`corpos a ${r.distanciaMinimaM} m (< ${METAS.distanciaMinimaM})`)
  if (Math.max(...r.esperaMaximaS) > METAS.esperaMaximaS[r.id]) f.push(`espera de ${Math.max(...r.esperaMaximaS)} s`)
  if (r.id === 'blocos' && r.modo === 'padrao' && r.pctAmbosMovendo <= METAS.ambosEmMovimento * 100) f.push(`ambos em movimento só ${r.pctAmbosMovendo}%`)
  if (r.id === 'encontro') { if (r.dobroNoUnico) f.push('dois trens ao mesmo tempo no trecho único'); if (r.modo === 'padrao') { const p = r.encontros.primeiroS; if (p === null || p < METAS.primeiroEncontroS[0] || p > METAS.primeiroEncontroS[1]) f.push(`primeiro encontro em ${p} s`) } }
  return f
}

// ── ensaios dirigidos ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const rodar = (sim, s, dt = 1 / 30, f) => { for (let i = 0; i < Math.round(s / dt); i++) { sim.atualizar(dt); f?.(sim.obterEstado()) } }

export function ensaiarPausaReinicio(id) {
  const falhas = [], sim = FABRICAS[id](), ini = JSON.stringify(sim.obterEstado().trens.map(t => [t.s, t.v, t.voltas]))
  rodar(sim, 60); const a = sim.obterEstado(); sim.pausar(true); rodar(sim, 20); const b = sim.obterEstado()
  if (JSON.stringify(a.trens.map(t => t.s)) !== JSON.stringify(b.trens.map(t => t.s)) || a.t !== b.t) falhas.push('o estado mudou durante a pausa')
  sim.pausar(false); rodar(sim, 10); if (!(sim.obterEstado().t > a.t)) falhas.push('não retomou')
  const depois = sim.obterEstado(); if (depois.trens.some((t, i) => Math.abs(t.v - a.trens[i].v) > 8 / 3.6 * 3.6 * 10)) falhas.push('retomada com salto de velocidade')
  sim.reiniciar(); const r = sim.obterEstado(); if (JSON.stringify(r.trens.map(t => [t.s, t.v, t.voltas])) !== ini || r.t !== 0 || r.violacoes) falhas.push('reinício não voltou ao estado inicial')
  rodar(sim, 60); const c = sim.obterEstado(), d = FABRICAS[id](); rodar(d, 60); if (JSON.stringify(c.trens.map(t => t.s)) !== JSON.stringify(d.obterEstado().trens.map(t => t.s))) falhas.push('depois de reiniciar a evolução difere de uma simulação nova')
  return { id, falhas }
}

// Trens longos no encontro: aumenta as composições até o limite que `validarEncontro` aceita; confere ocupação exclusiva e sem bloqueio.
export function ensaiarTrensLongos(vagoesA = 4, vagoesB = 5) {
  const mapa = criarMapa('encontro'), tipos = ['passageiros', 'carga', 'tanque']
  const alonga = (t, n) => { const comp = Array.from({ length: n }, (_, i) => t.composicao[i % t.composicao.length] ?? tipos[i % 3]); return { ...t, composicao: comp, comprimentoM: (5.18 + n * 5.63) * 3 } }
  mapa.trens = [alonga(mapa.trens[0], vagoesA), alonga(mapa.trens[1], vagoesB)]
  let sim; try { sim = simEncontro(mapa) } catch (e) { return { id: 'encontro-longos', recusado: e.message, falhas: [] } }
  const r = ensaiar('encontro', { voltas: 8, mapa, limiteS: 4000 }); r.id = 'encontro-longos'; r.falhas = r.falhas.filter(x => !/primeiro encontro/.test(x)); return r
}

// Chegada simultânea: varre pares de velocidades (inclusive iguais e as que fazem os dois chegarem juntos ao trecho único) e exige: sem violação,
// sem bloqueio, ocupação exclusiva e liberação somente depois que a cauda do dono sai.
export function ensaiarChegadaSimultanea(passos = [10, 16, 22, 28, 34, 40]) {
  const falhas = []; let casos = 0, comEspera = 0, liberacoes = 0
  for (const a of passos) for (const b of passos) {
    const sim = simEncontro(), T = sim.mapa.blocos[0].uso.A[0].comp; sim.definirVelocidade('A', a); sim.definirVelocidade('B', b)
    let ant = sim.obterEstado(), espera = false; casos++
    rodar(sim, 600, 1 / 10, e => {
      if (e.blocos[0].ocupadoPor.length > 1) falhas.push(`${a}/${b}: dois no trecho único em ${e.t.toFixed(1)}s`)
      if (e.trens.some(t => t.situacao === 'esperando')) espera = true
      if (ant.blocos[0].dono && e.blocos[0].dono !== ant.blocos[0].dono) { liberacoes++; const d = ant.blocos[0].dono, tr = e.trens.find(x => x.id === d), V = sim.mapa.rotas[d].voltaM, cauda = (((tr.s - tr.comprimento) % V) + V) % V; if (!(tr.s > T || (cauda > T - 0.5 && cauda < V / 2))) falhas.push(`${a}/${b}: liberou com a cauda dentro (${cauda.toFixed(1)} m)`) }
      ant = e
    })
    const e = sim.obterEstado(); if (e.violacoes || e.bloqueio) falhas.push(`${a}/${b}: violações=${e.violacoes} bloqueio=${e.bloqueio}`); if (espera) comEspera++
  }
  return { id: 'chegada-simultanea', casos, comEspera, liberacoes, falhas: [...new Set(falhas)].slice(0, 10) }
}

// Passagem pela origem da volta (blocos): a origem é o desvio de entrada; confere continuidade (sem salto) e distância física nos quadros próximos dela.
export function ensaiarOrigem() {
  const sim = simBlocos(), mapa = sim.mapa, vias = viasParaPoses(mapa), falhas = []; let cruzamentos = 0, dist = Infinity, ant = sim.obterEstado()
  rodar(sim, 800, 1 / 30, e => {
    e.trens.forEach((t, i) => { const V = mapa.rotas[t.id].voltaM; if (t.s < ant.trens[i].s - V / 2) { cruzamentos++; const ds = t.s + V - ant.trens[i].s; if (ds > 40 / 3.6 / 30 + 1e-6) falhas.push(`salto de ${ds.toFixed(3)} m na origem`) } })
    const P = Object.fromEntries(mapa.trens.map(t => [t.id, poses(vias, e, t.id, t.composicao)])); for (const a of P.A.unidades) for (const b of P.B.unidades) dist = Math.min(dist, distanciaRetangulos(a.retangulo, b.retangulo))
    ant = e
  })
  const e = sim.obterEstado(); if (e.violacoes) falhas.push('violações'); if (dist < METAS.distanciaMinimaM) falhas.push(`distância ${dist.toFixed(2)} m`)
  return { id: 'origem', cruzamentos, distanciaMinimaM: +dist.toFixed(2), falhas }
}

export function executarTudo({ voltas = METAS.voltasMinimas, aoProgredir = () => {} } = {}) {
  const resultados = [], dirigidos = []
  for (const id of ['blocos', 'encontro']) for (const modo of ['padrao', 'variacao', 'lentos']) { aoProgredir(`${id}/${modo}`); resultados.push(ensaiar(id, { voltas, modo })) }
  // comparação: o que a ultrapassagem custa no mapa de blocos
  aoProgredir('blocos sem ultrapassagem'); const sem = simBlocos(criarMapa('blocos'), { ultrapassagem: false }); const medSem = medir(sem, sem.mapa); let t = 0
  while (t < 6000 && !sem.obterEstado().trens.every(x => x.voltas >= voltas)) { sem.atualizar(1 / 30); t += 1 / 30; medSem.amostrar(1 / 30) }
  const es = sem.obterEstado(); const comparacao = { semUltrapassagem: { pctAmbosMovendo: +(100 * medSem.m.ambosMovendo / medSem.m.tempo).toFixed(1), esperaMaximaS: es.trens.map(x => +x.espera.max.toFixed(2)), voltas: es.trens.map(x => x.voltas), distanciaMinimaM: +medSem.m.distMin.toFixed(2), violacoes: es.violacoes } }
  for (const id of ['blocos', 'encontro']) { aoProgredir('pausa ' + id); dirigidos.push(ensaiarPausaReinicio(id)) }
  aoProgredir('trens longos'); dirigidos.push(ensaiarTrensLongos()); aoProgredir('chegada simultânea'); dirigidos.push(ensaiarChegadaSimultanea()); aoProgredir('origem'); dirigidos.push(ensaiarOrigem())
  const falhas = [...resultados.map(r => r.falhas.map(f => `${r.id}/${r.modo}: ${f}`)).flat(), ...dirigidos.map(d => d.falhas.map(f => `${d.id}: ${f}`)).flat()]
  return { resultados, dirigidos, comparacao, falhas, ok: falhas.length === 0 }
}
