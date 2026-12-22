// Dois trens cabem no circuito e no desvio? Só avalia: não controla trens. Funções puras, sem DOM nem imports.
// Unidades: unidades da cena (1 unidade = 3 m, METRES_PER_UNIT de layout.js) e metros; velocidades em km/h.
// Frenagem de 8 km/h/s e carGap de 5,63 (passo entre vagões, siding.js) como no resto do jogo; veja `CONSTANTES`.
//
// MODELO
//   Comprimento de um trem = locomotiva (5,18) + vagões × carGap (5,63), em unidades (15,54 m + 16,89 m por vagão).
//   Folga entre dois trens na via principal = a maior entre FOLGA_M (6 m) e a distância de frenagem na velocidade `kmh`.
//   Via principal: o circuito precisa conter os dois trens e as duas folgas:  L_circuito ≥ L_A + L_B + 2·folga.
//   Desvio: um dos dois trens espera dentro do desvio enquanto o outro passa pela principal. O espaço útil é o trecho do
//   desvio em que o trem NÃO atrapalha a principal, isto é, onde o eixo do desvio está a pelo menos 2,2 do eixo da principal
//   (a mesma distância mínima entre trilhos de track.js). As duas transições curvas (entrada e saída) ficam fora desse espaço.
//   Espaço necessário = max(comprimento + folga na cauda, distância de frenagem) + folga na frente.
//   O resultado é "cabe" só se a principal comporta os dois E pelo menos um dos trens cabe no desvio.

export const CONSTANTES = Object.freeze({
  metrosPorUnidade: 3, carGap: 5.63, locomotiva: 5.18, frenagemKmhPorS: 8,
  folgaM: 6, distanciaLivre: 2.2, velocidadePadraoKmh: 20, maxVagoes: 30
})
const C = CONSTANTES, KMH = 1 / 3.6

export const comprimentoDoTrem = vagoes => C.locomotiva + vagoes * C.carGap // unidades
export const frenagemM = kmh => { const v = Math.max(0, kmh) * KMH; return v * v / (2 * C.frenagemKmhPorS * KMH) }
const m = u => u * C.metrosPorUnidade
const fmt = n => (Math.round(n * 10) / 10).toString().replace('.', ',')

function validarVagoes(v, nome) {
  if (!Number.isInteger(v) || v < 0 || v > C.maxVagoes) throw new RangeError(`vagões do trem ${nome} deve ser um inteiro de 0 a ${C.maxVagoes} (recebido ${String(v)})`)
}

// Trecho do desvio livre da principal: comprimento medido pelo caminho do desvio, e as transições de cada lado.
export function geometriaDoDesvio(track) {
  const s = track && track.siding, b = track && (track.base || track)
  if (!s || !b) return null
  const path = s.path, n = path.length - 1, passo = s.length / n
  const [X, Z, a] = b.route(s.start), sn = Math.sin(a), cs = Math.cos(a)
  const lat = i => Math.abs((path[i][0] - X) * sn + (path[i][1] - Z) * cs) // distância ao eixo da principal
  let i0 = -1, i1 = -1
  for (let i = 0; i <= n; i++) if (lat(i) >= C.distanciaLivre) { if (i0 < 0) i0 = i; i1 = i }
  if (i0 < 0 || i1 <= i0) return { totalU: s.length, paralelaU: 0, entradaU: s.length / 2, saidaU: s.length / 2, utilU: 0, vaoMainU: s.end - s.start, extraU: s.extra }
  const utilU = (i1 - i0) * passo
  return { totalU: s.length, utilU, entradaU: i0 * passo, saidaU: (n - i1) * passo, extraU: s.extra, vaoMainU: s.end - s.start }
}

function necessarioNoDesvio(vagoes, kmh) {
  const L = comprimentoDoTrem(vagoes), folga = C.folgaM / C.metrosPorUnidade, freio = frenagemM(kmh) / C.metrosPorUnidade
  return { comprimentoU: L, necessarioU: Math.max(L + folga, freio) + folga, frenagemU: freio, folgaU: folga }
}

export function avaliar(track, vagoesA, vagoesB, { kmh = C.velocidadePadraoKmh } = {}) {
  validarVagoes(vagoesA, 'A'); validarVagoes(vagoesB, 'B')
  if (!Number.isFinite(kmh) || kmh <= 0 || kmh > 40) throw new RangeError('kmh deve estar entre 0 e 40')
  if (!track || !Number.isFinite(track.length)) throw new TypeError('track inválido')
  const L = { A: comprimentoDoTrem(vagoesA), B: comprimentoDoTrem(vagoesB) }
  const folgaFreio = frenagemM(kmh) / C.metrosPorUnidade, folga = Math.max(C.folgaM / C.metrosPorUnidade, folgaFreio)
  const principal = { circuitoU: track.length, ocupadoU: L.A + L.B + 2 * folga, folgaU: folga }
  principal.ok = principal.circuitoU >= principal.ocupadoU - 1e-9
  principal.sobraU = principal.circuitoU - principal.ocupadoU

  const geo = geometriaDoDesvio(track)
  const nec = { A: necessarioNoDesvio(vagoesA, kmh), B: necessarioNoDesvio(vagoesB, kmh) }
  const desvio = { existe: !!geo, geometria: geo }
  const cabeNo = { A: false, B: false }
  if (geo) { cabeNo.A = geo.utilU >= nec.A.necessarioU - 1e-9; cabeNo.B = geo.utilU >= nec.B.necessarioU - 1e-9 }
  desvio.cabe = cabeNo; desvio.ok = cabeNo.A || cabeNo.B
  // quem espera no desvio: o mais curto que couber (precisa de menos espaço e libera a principal para o mais longo)
  let esperaNoDesvio = null
  if (desvio.ok) esperaNoDesvio = cabeNo.A && cabeNo.B ? (L.A <= L.B ? 'A' : 'B') : cabeNo.A ? 'A' : 'B'

  const motivos = []
  if (!principal.ok) motivos.push('principal-curta')
  if (!geo) motivos.push('sem-desvio'); else if (!desvio.ok) motivos.push('desvio-curto')
  const cabe = motivos.length === 0

  // frases curtas para o cliente
  const frases = []
  for (const id of ['A', 'B']) {
    const v = id === 'A' ? vagoesA : vagoesB
    frases.push(`O trem ${id} (locomotiva e ${v} ${v === 1 ? 'vagão' : 'vagões'}) mede ${fmt(m(L[id]))} m.`)
  }
  frases.push(principal.ok
    ? `A via principal tem ${fmt(m(principal.circuitoU))} m e comporta os dois trens, com ${fmt(m(principal.sobraU))} m de sobra.`
    : `A via principal tem ${fmt(m(principal.circuitoU))} m, mas os dois trens pedem ${fmt(m(principal.ocupadoU))} m. Faltam ${fmt(-m(principal.sobraU))} m.`)
  if (!geo) frases.push('Não há desvio nesta maquete. Os dois trens não conseguem se cruzar.')
  else {
    frases.push(`O espaço útil do desvio é de ${fmt(m(geo.utilU))} m, fora as duas curvas de entrada e saída.`)
    for (const id of ['A', 'B']) frases.push(cabeNo[id]
      ? `O trem ${id} cabe no desvio: precisa de ${fmt(m(nec[id].necessarioU))} m, com folga para a cauda e a frenagem.`
      : `O trem ${id} não cabe no desvio: precisa de ${fmt(m(nec[id].necessarioU))} m e há ${fmt(m(geo.utilU))} m.`)
  }
  const resumo = cabe
    ? `Cabe. O trem ${esperaNoDesvio} espera no desvio e o outro passa pela via principal.`
    : `Não cabe. ${motivos.includes('sem-desvio') ? 'A maquete não tem desvio.' : motivos.includes('desvio-curto') ? 'Nenhum dos trens cabe no desvio.' : ''}${motivos.includes('principal-curta') ? ' A via principal é curta demais para os dois trens.' : ''}`.replace(/\s+/g, ' ').trim()
  return {
    cabe, rejeitado: !cabe, motivos, esperaNoDesvio, resumo, frases, kmh,
    trens: { A: { vagoes: vagoesA, comprimentoU: L.A, comprimentoM: m(L.A), necessarioNoDesvioM: m(nec.A.necessarioU) }, B: { vagoes: vagoesB, comprimentoU: L.B, comprimentoM: m(L.B), necessarioNoDesvioM: m(nec.B.necessarioU) } },
    principal: { ...principal, circuitoM: m(principal.circuitoU), ocupadoM: m(principal.ocupadoU), folgaM: m(folga), sobraM: m(principal.sobraU) },
    desvio: { ...desvio, utilM: geo ? m(geo.utilU) : 0, entradaM: geo ? m(geo.entradaU) : 0, saidaM: geo ? m(geo.saidaU) : 0 },
    condicoes: [
      { id: 'principal', ok: principal.ok, texto: 'Os dois trens cabem na via principal, com folga de frenagem.', necessarioM: m(principal.ocupadoU), disponivelM: m(principal.circuitoU) },
      { id: 'desvio', ok: desvio.ok, texto: 'Pelo menos um trem cabe inteiro no desvio, com folga na cauda e na frente.', necessarioM: geo ? m(Math.min(nec.A.necessarioU, nec.B.necessarioU)) : null, disponivelM: geo ? m(geo.utilU) : 0 }
    ]
  }
}
