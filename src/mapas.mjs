// Dois mapas fixos para ver DOIS trens circulando ao mesmo tempo, sem configurar desvio e sem passar pelo Estudo.
//   criarMapa('blocos')   “Expresso e cargueiro”: oval ampliada com volta principal e desvio; os dois trens andam no mesmo sentido.
//   criarMapa('encontro') “Encontro na serra”: dois ovais lado a lado cujas linhas internas correm em sentidos opostos e se juntam num
//                         trecho curto compartilhado entre duas bifurcações.
// Cada chamada devolve uma instância NOVA (sem estado global). Sem DOM, sem armazenamento, sem rede, sem globais do Node. Só `three`
// indiretamente (track.js / layout.js do projeto). NÃO altera src/. Os trilhos são fixos: não há editor de vários trens.
//
// ─── CONTRATO (o que as outras tarefas consomem) ────────────────────────────────────────────────────────────────────────────────
//   mapa = {
//     id, nome, descricao, tabuleiro (id do board em maps.js), versao: 1,
//     track        objeto no formato de makeTrack/addSiding do jogo, pronto para land.js e o editor comum. No 'encontro' o trem A é o circuito
//                  principal; os trilhos do trem B entram em `track.touches` para nada ser colocado sobre eles.
//     items        [[kind, x, z, turn], …] decoração no formato do projeto (0 árvore, 1 pinheiro, 2 casa, 3 caixa d’água, 4 cerca, 6 estação).
//                  Nenhuma peça toca trilhos nem invade a segunda linha (tolerância em `folgaTrilho`).
//     viasExtras   [{ id, nome, at(d)→[x,z,a], length, path:[[x,z,a]…], agulhas:[…] }] SOMENTE os trilhos que o jogo ainda não desenha.
//                  Vazio no 'blocos' (o desvio já vem em track.siding). Mesma forma de `siding.at/length/path` usada por land.js.
//     rotas        { A: Rota, B: Rota }, com Rota = { id, nome, volta (unidades), voltaM (metros), cabeca (unidades nativas onde a distância 0
//                  fica), nativa(u)→[x,z,a] (unidades, a mesma função que poses.mjs chama), metros(m)→[x,z,a] (m = distância REAL percorrida
//                  desde a origem da volta, 0 ≤ m < voltaM) }.
//     trens        [{ id, nome, apelido, composicao:[tipos], comprimentoM, motor (0–2), vAlvoKmh, vInicialKmh, s0 (m: ponta da frente) }]
//     blocos       [{ id, nome, tipo:'comum'|'juncao'|'principal'|'desvio'|'trecho-unico', uso:{ A:[{inicio,comp}], B:[…] } }]
//                  Intervalos CIRCULARES em metros na distância de cada trem (inicio em [0, voltaM)); um intervalo pode passar pela origem.
//     agulhas      [{ id, nome, bloco, x, z, rotacaoY, posicoes:{ A:'principal', B:'desvio' } }]  (blocos: J1 e J2; encontro: S1 e S2)
//     sinais       [{ id, bloco, rota:'A'|'B'|'AB', tipo:'principal'|'avanco', x, z, rotacaoY }]  rotacaoY = rumo em que a lente olha para o trem
//     paralelas    [{ id, x:[x0,x1], rotas:{A:[m0,m1], B:[m0,m1]}, separacao }]  trechos de linhas paralelas (onde os trens se cruzam)
//     janelaEncontro { de, ate } só no 'encontro': janela em segundos reais, a 1×, do primeiro encontro desejado
//     limites      { conflito (unidades), margemParadaM, folgaCaudaM }  regras de segurança usadas pelo núcleo
//   }
//   viasParaPoses(mapa) → { ok:true, rotas:{A,B}, voltas:{A,B}, cabecas:{A,B}, trens:[{id,comprimentoM}] }  entrada direta de poses.mjs.
//   trackDoMapa(mapa) → o track completo (alias de mapa.track).  viasParaLand(mapa) → adaptador para land.js (ver PRONTO.md).
import {mapaDuplo} from './ultrapassagens.mjs'
import { makeTrack } from './track.js'
import { boards } from './maps.js'
import { addSiding } from './siding.js'
import { conflict, footprint } from './layout.js'
import { validarComposicao } from './composicao.mjs'
import { criarPercursoOito } from './oito.mjs'
import { METROS, mod, arredonda, amostrar, indiceDePontos, trechosOnde, comRotacao, aleatorio } from './geo.mjs'

export const MAPAS = Object.freeze(['blocos', 'encontro', 'ultrapassagens'])
export const LIMITES = Object.freeze({ conflito: 3.0, margemParadaM: 4, folgaCaudaM: 1.5, folgaTrilho: 1.6 })
const PAD_M = 3 // folga (m) antes e depois das zonas de conflito
const XA0 = 41 // onde está a ponta do trem A, no eixo x, no início do encontro (linha leste)

// ───────────────────────────── utilidades comuns ─────────────────────────────
const intervalo = (inicioM, compM, voltaM) => ({ inicio: mod(inicioM, voltaM), comp: compM })
const rota = (id, nome, nativa, volta, cabeca) => ({ id, nome, volta, voltaM: volta * METROS, cabeca, nativa, metros: m => nativa(cabeca + m / METROS) })

function trem(id, nome, apelido, composicao, motor, vAlvoKmh, vInicialKmh) {
  const c = validarComposicao(composicao)
  if (!c.ok) throw new RangeError(c.erros.join(' '))
  return { id, nome, apelido, composicao: c.composicao, comprimentoM: c.comprimentoM, motor, vAlvoKmh, vInicialKmh, s0: 0 }
}

// Distância (unidades) do ponto da rota ao outro percurso, e primeiro ponto em que ela passa de `lim` (varrendo para frente ou para trás).
function escalar(rotaX, de, ate, passo, indiceOutro, lim) {
  for (let u = de; passo > 0 ? u <= ate : u >= ate; u += passo) { const p = rotaX(u); if (indiceOutro.distancia(p[0], p[1], lim + 2) >= lim) return u }
  return ate
}

// Posição lateral (±) de um sinal: o lado do trilho mais livre; devolve [x, z, rotacaoY].
function ladoLivre(nativa, u, indices, dist = 1.9) {
  const [x, z, a] = nativa(u), fx = -Math.cos(a), fz = Math.sin(a), nx = -fz, nz = fx // normal à esquerda do rumo
  let melhor = null
  for (const lado of [-1, 1]) {
    const X = x + lado * dist * nx, Z = z + lado * dist * nz
    const ds = indices.map(i => i.distancia(X, Z, 8)), d = Math.min(...ds) + 0.01 * ds.reduce((a, b) => a + b, 0) // folga mínima; no empate, o lado mais afastado das demais linhas
    if (!melhor || d > melhor.d) melhor = { d, X, Z }
  }
  return [melhor.X, melhor.Z, a]
}

// Decoração determinística: cada peça só entra se o jogo a aceitar e se ficar longe dos trilhos (inclusive a segunda linha).
function decorar(track, indices, regioes, semente, proibido = () => false) {
  const rnd = aleatorio(semente), items = []
  for (const [kind, quantos, regiao, tentativas = 600] of regioes) {
    let n = 0
    for (let t = 0; t < tentativas && n < quantos; t++) {
      const x = arredonda(regiao.x[0] + rnd() * (regiao.x[1] - regiao.x[0]), 1), z = arredonda(regiao.z[0] + rnd() * (regiao.z[1] - regiao.z[0]), 1), turn = regiao.turn ?? (rnd() < 0.5 ? 0 : 1)
      const item = [kind, x, z, turn], [w, h] = footprint(item)
      if (proibido(x, z, w, h)) continue
      if (conflict(item, items, -1, track)) continue
      if (Math.min(...indices.map(i => i.distancia(x, z, 8))) < Math.hypot(w, h) + LIMITES.folgaTrilho) continue
      items.push(item); n++
    }
  }
  return items
}

// ───────────────────────────── mapa 1: blocos ─────────────────────────────
function mapaBlocos() {
  const placa = boards[1]
  const base = makeTrack([[33, 18], [-33, 18], [-33, -18], [33, -18]], placa)
  const track = addSiding(base, 0, -1, [6, 182]) // desvio voltado para o centro, 44 unidades de comprimento
  if (!track) throw new Error('o desvio do mapa blocos não coube')
  const s = track.siding, L = base.length, span = s.end - s.start, extra = s.extra, lap = s.lap, spanB = span + extra
  const nativaA = u => base.route(u), nativaB = u => s.route(u)
  const ptsA = indiceDePontos(amostrar(nativaA, L)), ptsB = indiceDePontos(amostrar(nativaB, lap))
  const lim = LIMITES.conflito
  // transições onde as duas linhas estão a menos de `lim` uma da outra
  const t1A = escalar(u => nativaA(s.start + u), 0, span, 0.05, ptsB, lim), t1B = escalar(u => nativaB(s.start + u), 0, spanB, 0.05, ptsA, lim)
  const t2A = span - escalar(u => nativaA(s.start + u), span, 0, -0.05, ptsB, lim), t2B = spanB - escalar(u => nativaB(s.start + u), spanB, 0, -0.05, ptsA, lim)
  const LA = L * METROS, LB = lap * METROS, P = PAD_M
  const j1 = { A: intervalo(-P, P + t1A * METROS + P, LA), B: intervalo(-P, P + t1B * METROS + P, LB) }
  const j2 = { A: intervalo(span * METROS - t2A * METROS - P, P + t2A * METROS + P, LA), B: intervalo(spanB * METROS - t2B * METROS - P, P + t2B * METROS + P, LB) }
  const m = intervalo(t1A * METROS + P, span * METROS - t2A * METROS - P - (t1A * METROS + P), LA)
  const sd = intervalo(t1B * METROS + P, spanB * METROS - t2B * METROS - P - (t1B * METROS + P), LB)
  // bloco comum: do fim da junção de volta ao início da junção de saída, em partes de ~36 m
  const ini = span * METROS + P, fim = LA - P, n = Math.max(2, Math.round((fim - ini) / 36)), blocos = [
    { id: 'J1', nome: 'Agulha de saída', tipo: 'juncao', uso: { A: [j1.A], B: [j1.B] } },
    { id: 'P', nome: 'Principal', tipo: 'principal', uso: { A: [m], B: [] } },
    { id: 'D', nome: 'Desvio', tipo: 'desvio', uso: { A: [], B: [sd] } },
    { id: 'J2', nome: 'Agulha de volta', tipo: 'juncao', uso: { A: [j2.A], B: [j2.B] } }
  ]
  for (let k = 0; k < n; k++) {
    const a = ini + (fim - ini) * k / n, b = ini + (fim - ini) * (k + 1) / n
    blocos.push({ id: 'C' + (k + 1), nome: 'Bloco ' + (k + 1), tipo: 'comum', uso: { A: [intervalo(a, b - a, LA)], B: [intervalo(a + extra * METROS, b - a, LB)] } })
  }
  const rotas = { A: rota('A', 'Expresso', nativaA, L, s.start), B: rota('B', 'Cargueiro', nativaB, lap, s.start) }
  const trens = [
    trem('A', 'Expresso', 'Expresso', ['passageiros', 'passageiros', 'passageiros'], 0, 38, 38),
    trem('B', 'Cargueiro', 'Cargueiro', ['carga', 'tanque', 'carga'], 1, 20, 20)
  ]
  trens[0].s0 = 450; trens[1].s0 = 20 // B acaba de passar pela agulha de saída; A vem dois blocos atrás (ensaios confirmam o início seguro)
  const ang = (r, d) => r.nativa(d)[2]
  const pto = (id, d) => { const p = rotas[id].metros(d); return p }
  const agulhas = [
    { id: 'J1', nome: 'Agulha de saída', bloco: 'J1', x: pto('A', 0)[0], z: pto('A', 0)[1], rotacaoY: ang(rotas.A, s.start), posicoes: { A: 'principal', B: 'desvio' } },
    { id: 'J2', nome: 'Agulha de volta', bloco: 'J2', x: pto('A', span * METROS)[0], z: pto('A', span * METROS)[1], rotacaoY: ang(rotas.A, s.end), posicoes: { A: 'principal', B: 'desvio' } }
  ]
  // sinais: um por entrada de bloco, do lado de fora das duas linhas
  const sinais = []
  const colocar = (bloco, id, tipo, rotaId, dM, suf = '') => {
    const r = rotas[rotaId], u = r.cabeca + dM / METROS, [x, z, a] = ladoLivre(r.nativa, u, [ptsA, ptsB])
    sinais.push({ id: `${tipo === 'avanco' ? 'av' : 's'}-${bloco}${suf}`, bloco, rota: id, tipo, x: arredonda(x), z: arredonda(z), rotacaoY: a })
  }
  for (const b of blocos) {
    if (b.id === 'D') { colocar('D', 'B', 'principal', 'B', b.uso.B[0].inicio, '-B'); continue }
    if (b.id === 'P') { colocar('P', 'A', 'principal', 'A', b.uso.A[0].inicio, '-A'); continue }
    colocar(b.id, 'AB', 'principal', 'A', b.uso.A[0].inicio + (b.id === 'J1' ? P : 0))
  }
  // Centralizar cada aviso no trecho anterior. O recuo fixo de 70 m
  // coincidia com outro principal a dois blocos de distância.
  let anterior = j2.A.inicio
  for (const b of [...blocos.filter(x => x.tipo === 'comum'), blocos.find(x => x.id === 'J1')]) {
    const entrada = b.uso.A[0].inicio
    colocar(b.id, 'AB', 'avanco', 'A', (anterior + entrada) / 2)
    anterior = entrada
  }
  const paralelas = [{ id: 'desvio-paralelo', x: [arredonda(nativaA(s.start + t1A + 1)[0]), arredonda(nativaA(s.end - t2A - 1)[0])], rotas: { A: [m.inicio, m.inicio + m.comp], B: [sd.inicio, sd.inicio + sd.comp] }, separacao: 3 }]
  const mapa = {
    id: 'blocos', nome: 'Expresso e cargueiro', descricao: 'Oval ampliada com desvio. O expresso alcança o cargueiro, que entra no desvio para o expresso passar.',
    tabuleiro: placa.id, versao: 1, track, items: [], viasExtras: [], rotas, trens, blocos, agulhas, sinais, paralelas,
    preferencias: [{ trem: 'A', bloco: 'J2', toleranciaS: 10, motivo: 'o expresso tem preferência na agulha de volta se chegar até 8 s depois do cargueiro' }],
    limites: { ...LIMITES }, geometria: { transicoesU: { t1A, t1B, t2A, t2B }, desvio: { start: s.start, end: s.end, extra, span, comprimentoPrincipalU: L, voltaDesvioU: lap } }
  }
  const indices = [ptsA, ptsB]
  mapa.items = decorar(track, indices, [
    [6, 1, { x: [-2, 2], z: [-7, -5], turn: 0 }, 50],
    [2, 7, { x: [-26, 26], z: [-12, 10] }], [3, 2, { x: [-26, 26], z: [-12, 8] }], [4, 8, { x: [-27, 27], z: [-13, 10] }],
    [0, 12, { x: [-36, 36], z: [-12, 10] }, 900], [1, 10, { x: [-36, 36], z: [-13, 10] }, 900],
    [0, 6, { x: [-37, 37], z: [-23, -20] }], [1, 5, { x: [-37, 37], z: [20, 23] }], [2, 4, { x: [-30, 30], z: [-23, -21] }]
  ], 20241208)
  return mapa
}

// ───────────────────────────── mapa 2: encontro ─────────────────────────────
function mapaEncontro() {
  const placa = boards[2], d = 3
  // Circuito do trem A (oval de cima, z < 0). A linha interna z = −3 faz uma chicane de 3 até o trecho único em z = 0.
  const base = makeTrack([[6, 0], [-6, 0], [-10, -d], [-48, -d], [-48, -27], [48, -27], [48, -d], [10, -d]], placa)
  const L = base.length
  const nativaA = u => base.route(u)
  // O circuito do trem B é o espelho de A em z, percorrido ao contrário: as linhas internas ficam em sentidos opostos e o trecho único é percorrido em sentidos opostos.
  const nativaB = comRotacao(u => { const p = base.route(-u); return [p[0], -p[1]] })
  const ptsA = indiceDePontos(amostrar(nativaA, L)), ptsB = indiceDePontos(amostrar(nativaB, L)), lim = LIMITES.conflito
  const zonaA = trechosOnde(L, u => ptsB.distancia(...nativaA(u).slice(0, 2), lim + 2) < lim)
  const zonaB = trechosOnde(L, u => ptsA.distancia(...nativaB(u).slice(0, 2), lim + 2) < lim)
  if (zonaA.length !== 1 || zonaB.length !== 1) throw new Error('o trecho único do mapa encontro não ficou contínuo')
  const pad = PAD_M / METROS
  const cabA = zonaA[0].inicio - pad, cabB = zonaB[0].inicio - pad
  const compU = zonaA[0].comp + 2 * pad, compM = compU * METROS, LM = L * METROS
  const rotas = { A: rota('A', 'Trem A', nativaA, L, mod(cabA, L)), B: rota('B', 'Trem B', nativaB, L, mod(cabB, L)) }
  const bloco = { id: 'T', nome: 'Trecho único', tipo: 'trecho-unico', uso: { A: [{ inicio: 0, comp: compM }], B: [{ inicio: 0, comp: compM }] } }
  const trens = [
    trem('A', 'Trem A · Serra', 'Cabine A', ['passageiros', 'passageiros'], 2, 34, 34),
    trem('B', 'Trem B · Cargueiro', 'Cabine B', ['carga', 'tanque', 'carga'], 1, 22, 22)
  ]
  // posições iniciais: B acaba de sair do trecho único (ainda o ocupa com a cauda); A vem da linha leste, de frente para B, com o encontro à vista
  trens[1].s0 = compM + 3
  const nariz = (id, m) => rotas[id].metros(m)
  let melhor = null
  for (let m = LM - 160; m < LM; m += 0.25) { const e = Math.abs(nariz('A', m)[0] - XA0); if (!melhor || e < melhor.e) melhor = { e, m } }
  trens[0].s0 = melhor.m
  // trilhos próprios do trem B: da saída do trecho comum (onde deixa de coincidir com A) até a entrada
  const reta = base.straights.find(r => r.start === 0), Cl = reta.length // o trecho reto central de A (rota nativa [0, Cl]) é o que B percorre ao contrário
  const comuns = [{ inicio: L - Cl, comp: Cl }]
  const uSaidaB = L, compB = L - Cl // B sai do trecho reto em u = L (≡ 0) e dá a volta até u = L − Cl
  const atB = s => nativaB(uSaidaB + s)
  const pathB = Array.from({ length: Math.ceil(compB / 0.16) + 1 }, (_, i) => atB(i * compB / Math.ceil(compB / 0.16)))
  const iniC = nativaB(comuns[0].inicio), fimC = nativaB(uSaidaB)
  const agulhas = [
    { id: 'S1', nome: 'Agulha oeste', bloco: 'T', x: arredonda(iniC[0]), z: arredonda(iniC[1]), rotacaoY: iniC[2], posicoes: { A: 'A', B: 'B' } },
    { id: 'S2', nome: 'Agulha leste', bloco: 'T', x: arredonda(fimC[0]), z: arredonda(fimC[1]), rotacaoY: fimC[2], posicoes: { A: 'A', B: 'B' } }
  ]
  const viasExtras = [{ id: 'B', nome: 'Linha do trem B', at: atB, length: compB, path: pathB, agulhas, start: 0, end: compB, extra: 0, lap: L }]
  // o jogo precisa saber que nada pode ser posto sobre os trilhos de B
  const ptsExtra = indiceDePontos(pathB.map(p => [p[0], p[1]]))
  const touches = (x, z, w, h, margin = 0.93) => base.touches(x, z, w, h, margin) || pathB.some(([u, v]) => Math.max(0, Math.abs(x - u) - w) ** 2 + Math.max(0, Math.abs(z - v) - h) ** 2 < margin ** 2)
  const track = { ...base, base, touches, viasExtras, path: [...base.path, ...pathB.map(p => [p[0], p[1], p[2]])] }
  // sinais: um por aproximação do trecho único e um “aviso” 70 m antes
  const sinais = []
  for (const id of ['A', 'B']) {
    const r = rotas[id], [x, z, a] = ladoLivre(r.nativa, r.cabeca - 2 * pad, [ptsA, ptsB], 2.3), [x2, z2, a2] = ladoLivre(r.nativa, r.cabeca - 70 / METROS, [ptsA, ptsB], 2.3)
    sinais.push({ id: 's-T-' + id, bloco: 'T', rota: id, tipo: 'principal', x: arredonda(x), z: arredonda(z), rotacaoY: a }, { id: 'av-T-' + id, bloco: 'T', rota: id, tipo: 'avanco', x: arredonda(x2), z: arredonda(z2), rotacaoY: a2 })
  }
  const mapa = {
    id: 'encontro', nome: 'Encontro na serra', descricao: 'Duas linhas paralelas em sentidos opostos que se juntam num trecho curto: um espera o outro passar.',
    tabuleiro: placa.id, versao: 1, track, items: [], viasExtras, rotas, trens, blocos: [bloco], agulhas, sinais,
    preferencias: [], paralelas: [], limites: { ...LIMITES }, janelaEncontro: { de: 5, ate: 12 },
    geometria: { separacao: 2 * d, trechoUnicoM: compM, zonaA: zonaA[0], zonaB: zonaB[0], comumU: comuns[0].comp, voltaU: L }
  }
  // Percurso opcional “Em oito” (src/oito.mjs): visão alternativa com rotas, blocos, agulhas e sinais próprios. O Original acima não muda.
  const oito = criarPercursoOito({ base, L, cabA, compM, trens, limites: LIMITES, ladoLivre, indices: [ptsA, ptsB] })
  mapa.oito = { ...oito, agulhas: agulhas.map(a => ({ ...a, posicaoPara: (dono, s) => oito.posicaoDaAgulha(a.id, dono, s) })) }
  mapa.sinaisTodos = [...sinais, ...oito.sinais.filter(x => !sinais.some(o => o.id === x.id))] // união dos sinais dos dois percursos (posições fixas)
  // paralelas: onde as duas linhas internas ficam retas e separadas (leste e oeste do trecho único)
  const retas = base.straights.filter(r => r.length > 20)
  mapa.paralelas = [
    { id: 'leste', x: [14.5, 40.5], rotas: { A: [0, 0], B: [0, 0] }, separacao: 2 * d },
    { id: 'oeste', x: [-40.5, -14.5], rotas: { A: [0, 0], B: [0, 0] }, separacao: 2 * d }
  ]
  void retas
  mapa.items = decorar(track, [ptsA, ptsB, ptsExtra], [
    [6, 1, { x: [-3, 3], z: [-19, -16], turn: 0 }, 80],
    [2, 6, { x: [-40, 40], z: [-24, -10] }], [3, 1, { x: [-40, 40], z: [-24, -10] }], [4, 6, { x: [-40, 40], z: [-24, -10] }],
    [2, 7, { x: [-40, 40], z: [10, 24] }], [3, 2, { x: [-40, 40], z: [10, 24] }], [4, 6, { x: [-40, 40], z: [10, 24] }],
    [0, 14, { x: [-48, 48], z: [-30, 30] }, 1200], [1, 14, { x: [-48, 48], z: [-30, 30] }, 1200]
  ], 20241209, (x, z, w, h) => Math.abs(z) - h < 8) // faixa central de ±8 fica livre: visão desimpedida entre as linhas
  return mapa
}

// Visão do mapa 'encontro' para um percurso: 'original' devolve o próprio mapa; 'oito' devolve o mesmo mapa (trilhos, cenário, trens) com as rotas,
// os blocos, as agulhas e os sinais do percurso em oito. A visão é calculada uma vez por mapa.
const visoes = new WeakMap()
export function visaoDoMapa(mapa, percurso = 'original') {
  if (percurso === 'original' || !mapa?.oito) return mapa
  if (!visoes.has(mapa)) visoes.set(mapa, { ...mapa, ...mapa.oito })
  return visoes.get(mapa)
}

export function criarMapa(id) {
  if(id==='ultrapassagens')return mapaDuplo({trem,decorar,limites:LIMITES})
  if (id === 'blocos') return mapaBlocos()
  if (id === 'encontro') return mapaEncontro()
  throw new RangeError(`mapa desconhecido: ${String(id)} (use ${MAPAS.join(' ou ')})`)
}

// Entrada direta de poses.mjs (ver src/poses.mjs). `ok:true`, rotas em unidades nativas, `cabecas` = distância nativa da origem de cada trem.
export function viasParaPoses(mapa) {
  const rotas = {}, voltas = {}, cabecas = {}
  for (const id of ['A', 'B']) { rotas[id] = mapa.rotas[id].nativa; voltas[id] = mapa.rotas[id].volta; cabecas[id] = mapa.rotas[id].cabeca }
  return { ok: true, motivos: [], mensagens: [], rotas, voltas, cabecas, percursos:mapa.rotas, trens: mapa.trens.map(t => ({ id: t.id, nome: t.nome, get comprimentoM(){return t.comprimentoM}, composicao: t.composicao })) }
}
export const trackDoMapa = mapa => mapa.track

// Adaptador para land.js: cada via extra tem a forma de `siding` (at, length, path); `agulhas` ficam onde o desenho do jogo põe as lâmpadas.
export function viasParaLand(mapa) {
  return mapa.viasExtras.map(v => ({ id: v.id, at: v.at, length: v.length, path: v.path, agulhas: v.agulhas.map(a => ({ id: a.id, x: a.x, z: a.z, rotacaoY: a.rotacaoY })) }))
}
