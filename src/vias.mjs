// Adaptador do despacho.mjs para DOIS trens que circulam no MESMO sentido num circuito editado, com desvio (siding.js):
// o trem A faz a volta sempre pela via principal e o trem B sempre pelo desvio. O trecho comum é o resto do circuito (de onde o desvio
// volta à principal até onde ele sai dela). Sem DOM, sem Three.js e sem globais do Node; roda em Node sem WebGL.
// Unidades: unidades da cena na geometria (track), METROS e km/h no despacho (1 unidade = 3 m).
//
// GEOMETRIA (sentido de d crescente; `s` = chainage do desvio em siding.js)
//     ═══════════ trecho comum ═══════════╗ saída do desvio (start)      ╔═ junção de volta (end)  ═══ trecho comum ═══
//                                          ╠═══ A: principal, `span` ═════╣
//                                          ╚═══ B: desvio, `span + extra` ╝
//   • A: volta = comprimento da principal (L). B: volta = L + extra (o desvio é um pouco mais comprido).
//   • Nos dois, o trecho comum mede L − span e a "aproximação" do trecho (a parte própria de cada um) mede span (A) e span + extra (B).
//   • O chainage local `s` do despacho começa na junção de saída (start). A: d = (start + s) mod L na principal.
//     B: d = (start + s) mod (L + extra) em `track.siding.route`.
// FOLGAS NAS DUAS JUNÇÕES
//   O despacho para o trem que espera `margemParada` antes da boca do trecho comum (junção de VOLTA: frente) e exige
//   volta ≥ comprimento + trecho + 2 × margem, ou seja, a cauda do trem que espera fica a `margemParada` da junção de SAÍDA (cauda).
//   Nas duas junções os trilhos principal e desvio divergem em curvas de raio 6: só a ≥ 5,3 unidades (≈ 16 m) da junção estão a 2,2 de distância.
//   Por isso a margem usada é no mínimo (comprimento da transição até 2,2) + 1 m, calculada com avaliar.geometriaDoDesvio (≈ 18 m na prática).
//   O cliente pode pedir mais (`opcoes.margemParadaM`), nunca menos: pedir menos é recusado com explicação.
// CONFIGURAÇÃO INVIÁVEL (resultado `ok:false`, com `motivos[]` e `mensagens[]` em português):
//   'sentido' (só o sentido normal) · 'sem-desvio' · 'composicao' · 'margem' (menor que a mínima) ·
//   'desvio-curto' (o trem não cabe no trecho próprio com as duas margens) · 'despacho' (criarEstado recusou).
import { criarEstado } from './despacho.mjs'
import { geometriaDoDesvio } from './avaliar.mjs'
import { validarComposicao } from './composicao.mjs'

export const METROS = 3
export const FOLGA_EXTRA_M = 1 // além da transição
export const PASSO_AMOSTRA_M = 1.5
export const LARGURA_CORPO = 1.1 // distância mínima (unidades) entre eixos de trens
const mod = (d, n) => ((d % n) + n) % n
const fm = n => (Math.round(n * 10) / 10).toString().replace('.', ',')

// Margem mínima de parada (m) para este desvio.
export function margemMinimaM(track) {
  const geo = geometriaDoDesvio(track)
  return geo ? Math.ceil((Math.max(geo.entradaU, geo.saidaU) * METROS + FOLGA_EXTRA_M) * 10) / 10 : null
}

export function criarVias(track, composicaoA, composicaoB, opcoes = {}) {
  const { sentido = 1, margemParadaM, vAlvoA = 30, vAlvoB = 25, config } = opcoes
  const motivos = [], mensagens = []
  const rejeitar = (codigo, texto) => { motivos.push(codigo); mensagens.push(texto) }
  const resultado = () => ({ ok: false, motivos, mensagens, resumo: mensagens[0], estado: null })
  if (sentido !== 1) { rejeitar('sentido', 'Os dois trens precisam andar no sentido normal da volta; o sentido inverso não é tratado.'); return resultado() }
  if (!track || !track.siding || !track.base) { rejeitar('sem-desvio', 'Este circuito não tem desvio. Sem ele os dois trens não têm como se alternar.'); return resultado() }
  const cA = validarComposicao(composicaoA), cB = validarComposicao(composicaoB)
  if (!cA.ok || !cB.ok) { rejeitar('composicao', [...cA.erros, ...cB.erros].join(' ')); return resultado() }
  const s = track.siding, base = track.base, L = base.length, lap = s.lap, span = s.end - s.start, geo = geometriaDoDesvio(track)
  const minimaM = margemMinimaM(track), margemM = margemParadaM ?? minimaM
  if (!Number.isFinite(margemM) || margemM < minimaM - 1e-9) {
    rejeitar('margem', `A margem de parada de ${fm(margemM)} m é menor que o mínimo de ${fm(minimaM)} m para as curvas deste desvio. Os trens se tocariam nas junções.`)
    return resultado()
  }
  const trens = [
    { id: 'A', nome: 'Trem A (principal)', c: cA, volta: L * METROS, aproximacao: span * METROS, vAlvo: vAlvoA },
    { id: 'B', nome: 'Trem B (desvio)', c: cB, volta: lap * METROS, aproximacao: (span + s.extra) * METROS, vAlvo: vAlvoB }
  ]
  for (const t of trens) {
    const preciso = t.c.comprimentoM + 2 * margemM
    if (preciso > t.aproximacao + 1e-9) rejeitar('desvio-curto', `${t.nome}: o trecho próprio mede ${fm(t.aproximacao)} m, mas o trem pede ${fm(preciso)} m (${fm(t.c.comprimentoM)} m de trem e duas folgas de ${fm(margemM)} m nas junções).`)
  }
  if (motivos.length) return resultado()
  const trecho = (L - span) * METROS
  let estado
  try {
    estado = criarEstado({
      trecho, config: { margemParada: margemM, ...config },
      trens: trens.map(t => ({ id: t.id, nome: t.nome, comprimento: t.c.comprimentoM, aproximacao: t.aproximacao, volta: t.volta, s: t.c.comprimentoM + margemM, v: 0, vAlvo: t.vAlvo }))
    })
  } catch (e) { rejeitar('despacho', `O despacho recusou o circuito: ${e.message}`); return resultado() }
  const rotas = { A: d => base.route(d), B: d => s.route(d) }
  const voltas = { A: L, B: lap }, cabecas = { A: s.start, B: s.start }
  const comum = { A: [s.end, s.start + L], B: [s.end + s.extra, s.start + lap] } // chainage de cada trem onde o trecho comum começa e termina
  return {
    ok: true, motivos, mensagens: [], estado, trecho, margemParadaM: margemM, margemMinimaM: minimaM,
    junccoes: { transicaoEntradaM: geo.entradaU * METROS, transicaoSaidaM: geo.saidaU * METROS, frenteM: margemM, caudaM: margemM },
    trens: trens.map(t => ({ id: t.id, nome: t.nome, comprimentoM: t.c.comprimentoM, voltaM: t.volta, proprioM: t.aproximacao, composicao: t.c.composicao })),
    rotas, voltas, cabecas, comum, desvio: { start: s.start, end: s.end, extra: s.extra, span, comprimentoPrincipalU: L, voltaDesvioU: lap }
  }
}

// Posição física (unidades) do eixo do trem, da frente à cauda, a partir do `s` e do comprimento do despacho.
export function pontosDoTrem(vias, id, estado) {
  const t = estado.trens.find(x => x.id === id), rota = vias.rotas[id], volta = vias.voltas[id], n = Math.max(1, Math.ceil(t.comprimento / PASSO_AMOSTRA_M))
  const pts = []
  for (let k = 0; k <= n; k++) pts.push(rota(mod(vias.cabecas[id] + (t.s - Math.min(t.comprimento, k * PASSO_AMOSTRA_M)) / METROS, volta)))
  return pts
}
// O ponto de chainage `d` (do próprio trem) está no trecho comum?
const noComum = (vias, id, d) => { const [a, b] = vias.comum[id], x = mod(d - vias.cabecas[id], vias.voltas[id]) + vias.cabecas[id]; return x >= a - 1e-9 && x <= b + 1e-9 }

// Medida física do estado: folga mínima entre os corpos, onde, e quem ocupa o trecho comum (frente ou cauda).
export function medir(vias, estado) {
  const pts = { A: pontosDoTrem(vias, 'A', estado), B: pontosDoTrem(vias, 'B', estado) }
  let folga = Infinity, onde = null
  for (const a of pts.A) for (const b of pts.B) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < folga) { folga = d; onde = [a.slice(0, 2), b.slice(0, 2)] } }
  const ocupa = {}
  for (const id of ['A', 'B']) {
    const t = estado.trens.find(x => x.id === id), n = Math.max(1, Math.ceil(t.comprimento / PASSO_AMOSTRA_M))
    ocupa[id] = Array.from({ length: n + 1 }, (_, k) => vias.cabecas[id] + (t.s - Math.min(t.comprimento, k * PASSO_AMOSTRA_M)) / METROS).some(d => noComum(vias, id, d))
  }
  return { folga, onde, ocupa, dois: ocupa.A && ocupa.B, pontos: pts }
}
