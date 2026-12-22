// Sinalização das duas junções do circuito com desvio, a partir da reserva real do despacho. Sem three, DOM ou WebGL.
// sinalizacao(vias, estado, { anterior }) → { dono, sinais[], agulhas[], resumo }
//
// JUNÇÕES (sentido do percurso; `s.start` e `s.end` do desvio em siding.js)
//   saída   = s.start : o tronco comum se divide em principal (trem A) e desvio (trem B). É o FIM do trecho comum.
//   entrada = s.end   : principal e desvio voltam a se juntar. É a BOCA do trecho comum: o despacho reserva o trecho a partir dela e
//             faz o trem sem reserva parar `margemParada` metros antes dela (a margem de vias.mjs, ≈ 17,8 m).
// SINAIS (modelo de sinal.js: três lentes, as lentes olham para +X local, e a peça gira por `rotacaoY`)
//   entrada-A  linha principal, no ponto onde a FRENTE do trem A pára (boca − margem), do lado oposto ao desvio;
//   entrada-B  linha do desvio, idem, do lado oposto à principal;
//   saida      tronco comum, 4 unidades antes da divisão, do lado oposto ao desvio.
//   rotacaoY = yaw da rota naquele ponto: leva o X local a (cos yaw, −sin yaw), isto é, contra o sentido do percurso, de frente para o trem.
//   Afastamento lateral 1,2 do eixo (as lâmpadas de agulha de land.js ficam a 0,85, nos pontos exatos de start/end).
// ASPECTOS ('pare' | 'atencao' | 'livre'), todos a partir do estado do despacho:
//   entrada-X:  'livre'   só quem TEM a reserva (dono === X): no máximo UM sinal verde por vez, nunca sem reserva;
//               'pare'    o trem X está na fila (dentro do aviso de 60 m, parado ou freando) ou foi parado pelo operador;
//               'atencao' nos demais casos: trecho livre (a reserva sai na chegada) ou ocupado por outro com X ainda longe.
//   saida:      'livre'   o dono está DENTRO do trecho (autorizado a sair pela agulha alinhada);
//               'atencao' o dono tem a reserva mas ainda não entrou;
//               'pare'    ninguém tem a reserva ou há alerta de invasão.
//   A reserva só passa ao outro trem quando a CAUDA do dono sai do trecho (regra 4 do despacho): é nesse passo que o verde muda de linha.
// AGULHAS (para a futura animação): [{ id:'entrada'|'saida', x, z, yaw, posicao:'principal'|'desvio', abertura:0|1, alinhadaPara, travada }]
//   posicao   segue o dono (A → principal, B → desvio). Sem dono: o primeiro da fila; sem fila: `anterior.agulhas` (mantém), senão 'principal'.
//   travada   há trem sobre ela: a frente de algum trem chegou a menos de `margemParada` (menos 1 m) da agulha e a cauda dele ainda não passou
//             `margemParada` depois dela. Com trem em cima, a lâmina fica alinhada para ESSE trem, mesmo que a reserva já tenha passado ao outro
//             (a reserva solta quando a cauda sai do trecho, antes de ela estar longe da agulha de saída). Travada nunca muda de posição.
//   conflito  mais de um trem sobre a mesma agulha (não deve ocorrer; o teste confere).
//   abertura  0 principal, 1 desvio: valor para interpolar a lâmina.
const METROS = 3
const FOLGA_PARADA = 1 // m: o trem parado na margem (frente a −margemParada) ainda não está sobre a agulha
const mod = (d, n) => ((d % n) + n) % n
export const DISTANCIA_LATERAL = 1.2
export const RECUO_SAIDA = 4

export function sinalizacao(vias, estado, { anterior = null } = {}) {
  if (!vias || !vias.ok || !vias.desvio || !vias.rotas) throw new TypeError('vias inválidas: use o resultado ok de criarVias')
  if (!estado || !Array.isArray(estado.trens) || estado.trens.length !== 2) throw new TypeError('estado inválido: dois trens')
  const e = estado, d = vias.desvio, M = vias.margemParadaM, trecho = e.trecho
  const trem = id => e.trens.find(t => t.id === id)
  const A = trem('A'), B = trem('B')
  if (!A || !B) throw new RangeError('o estado precisa dos trens A e B')
  const aviso = e.config?.aviso ?? 60

  // lado do desvio em relação à principal (o mesmo eixo lateral de land.js: (sin yaw, cos yaw))
  const meio = (d.start + d.end) / 2, [bx, bz, by] = vias.rotas.A(meio), [sx, sz] = vias.rotas.B(meio + (d.extra * (meio - d.start)) / (d.span || 1))
  const lado = Math.sign((sx - bx) * Math.sin(by) + (sz - bz) * Math.cos(by)) || 1 // +1: o desvio fica do lado (sin, cos) da principal
  const pontoLateral = (rota, u, deslado) => { const [x, z, yaw] = rota(mod(u, rota === vias.rotas.A ? vias.voltas.A : vias.voltas.B)); return { x: x + Math.sin(yaw) * deslado, z: z + Math.cos(yaw) * deslado, yaw } }

  const dono = e.dono
  const aspectoEntrada = t => {
    if (dono === t.id) return { aspecto: 'livre', motivo: 'tem a reserva do trecho' }
    if (t.motivo && t.motivo.codigo === 'parado-pelo-operador') return { aspecto: 'pare', motivo: t.motivo.texto }
    if (t.situacao === 'na-fila') return { aspecto: 'pare', motivo: t.motivo?.texto || 'aguardando a vez' }
    if (dono) return { aspecto: 'atencao', motivo: `trecho ocupado por ${dono}` }
    return { aspecto: 'atencao', motivo: 'trecho livre; a reserva sai na chegada' }
  }
  const sinais = []
  for (const [id, t, rota, deslado, mouth] of [['A', A, vias.rotas.A, -lado * DISTANCIA_LATERAL, d.end], ['B', B, vias.rotas.B, lado * DISTANCIA_LATERAL, d.end + d.extra]]) {
    const u = mouth - M / METROS
    const p = pontoLateral(rota, u, deslado), a = aspectoEntrada(t)
    sinais.push({ id: `entrada-${id}`, juncao: 'entrada', linha: id, x: p.x, z: p.z, yaw: p.yaw, rotacaoY: p.yaw, percurso: u, ...a, distanciaDaBocaM: M })
  }
  const dentro = dono && trem(dono).situacao === 'dentro'
  const invasao = (e.alertas || []).some(a => a.tipo === 'invasao' && e.t - a.t < 1)
  const sSaida = invasao || !dono ? { aspecto: 'pare', motivo: invasao ? 'invasão detectada' : 'ninguém tem a reserva' }
    : dentro ? { aspecto: 'livre', motivo: `${dono} dentro do trecho: segue pela agulha alinhada` } : { aspecto: 'atencao', motivo: `${dono} tem a reserva e ainda não entrou` }
  const ps = pontoLateral(vias.rotas.A, d.start - RECUO_SAIDA, -lado * DISTANCIA_LATERAL)
  sinais.push({ id: 'saida', juncao: 'saida', linha: null, x: ps.x, z: ps.z, yaw: ps.yaw, rotacaoY: ps.yaw, percurso: d.start - RECUO_SAIDA, ...sSaida, distanciaDaBocaM: RECUO_SAIDA * METROS })

  // agulhas
  const primeiroDaFila = e.trens.find(t => t.ordem === 1 && t.situacao === 'na-fila')
  const alvo = dono || primeiroDaFila?.id || null
  const livre = id => id === 'B' ? 'desvio' : 'principal'
  const sobre = (t, nome) => { // distância assinada da frente à agulha (m, + = já passou) e da cauda
    const boca = t.aproximacao + (nome === 'entrada' ? 0 : trecho)
    const frente = mod(t.s - boca + t.volta / 2, t.volta) - t.volta / 2
    return frente >= -M + FOLGA_PARADA && frente - t.comprimento <= M
  }
  const agulhas = [['entrada', d.end], ['saida', d.start]].map(([nome, uPrinc]) => {
    const [x, z, yaw] = vias.rotas.A(mod(uPrinc, vias.voltas.A))
    const antes = anterior?.agulhas?.find(g => g.id === nome)
    // quem está SOBRE a agulha manda: a lâmina não pode mudar com trem em cima, mesmo depois de a reserva já ter passado ao outro
    const emCima = e.trens.filter(t => sobre(t, nome)).sort(t => (t.id === dono ? -1 : 1))
    const alinhada = emCima[0]?.id || alvo
    const posicao = alinhada ? livre(alinhada) : (antes?.posicao || 'principal')
    return { id: nome, x, z, yaw, posicao, abertura: posicao === 'desvio' ? 1 : 0, alinhadaPara: alinhada, travada: emCima.length > 0, conflito: emCima.length > 1 }
  })
  return { dono, sinais, agulhas, resumo: sinais.map(s => `${s.id}:${s.aspecto}`).join(' ') }
}
