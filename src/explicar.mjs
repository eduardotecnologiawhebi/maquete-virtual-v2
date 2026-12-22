// Explica por que um trem está parado ou reduzindo, usando SÓ estados reais do núcleo (src/nucleo.mjs via experiencias.mjs): `pausado`, `situacao`, `motivo`
// {codigo,por,bloco}, `ocupa`, `s`, `comprimento` e os blocos do mapa (tipo e intervalos). Sem contagem regressiva, sem estimativas, sem DOM, sem alterar o motor.
//   explicarParada(estado, mapa, id) → null | { tipo, trem, por, bloco, curto, longo, parado }
//   statusDeTrens(estado, mapa)      → "A · aguarda o trecho único   /   B · 22 km/h"   (substitui o texto do cartão; não muda o tamanho do cartão)
// tipos: 'pausa' · 'manual' (parado pelo operador) · 'ultrapassagem' (esperando no desvio para o outro passar) · 'sinal' (esperando bloco/trecho ocupado)
//        · 'cauda' (o outro já passou a frente, só falta a cauda sair do bloco) · 'seguindo' (reduzindo atrás do outro; não é parada)
// Quem aciona: o texto é recalculado a cada quadro a partir do estado; a interface só repinta quando a string muda.
const NOME_DO_BLOCO = { J1: 'a agulha de saída', J2: 'a agulha de volta', P: 'a via principal', D: 'o desvio', T: 'o trecho único' }
const nomeBloco = (mapa, id) => { const n = NOME_DO_BLOCO[id] ?? mapa.blocos.find(b => b.id === id)?.nome?.toLowerCase() ?? id; return /^alça /.test(n) ? 'a ' + n : n } // “a alça norte 5” (percurso em oito)
const de = nome => nome.startsWith('o ') ? 'do ' + nome.slice(2) : nome.startsWith('a ') ? 'da ' + nome.slice(2) : 'de ' + nome
const mod = (a, m) => ((a % m) + m) % m

// Posição do trem `por` em relação ao bloco: 'dentro' (a ponta ainda está no bloco), 'cauda' (a ponta já saiu; a cauda ainda está) ou 'fora'.
function situacaoNoBloco(estado, mapa, porId, blocoId) {
  const b = mapa.blocos.find(x => x.id === blocoId), t = estado.trens.find(x => x.id === porId), uso = b?.uso?.[porId]
  if (t && t.frenteEm !== undefined) return t.frenteEm === blocoId ? 'dentro' : t.ocupa.includes(blocoId) ? 'cauda' : 'fora' // circuito com ramos de comprimento diferente
  if (!b || !t || !uso?.length) return 'fora'
  const V = mapa.rotas[porId].voltaM, folga = mapa.limites?.folgaCaudaM ?? 1.5
  let melhor = 'fora'
  for (const { inicio, comp } of uso) {
    const frente = mod(t.s - inicio, V), cauda = mod(t.s - t.comprimento - folga - inicio, V)
    if (frente <= comp) return 'dentro'
    if (cauda <= comp && frente > comp && frente - (t.comprimento + folga) <= comp) melhor = 'cauda'
  }
  return melhor
}

export function explicarParada(estado, mapa, id) {
  const t = estado.trens.find(x => x.id === id); if (!t) return null
  const nomeTrem = `Trem ${id}`
  if (estado.pausado) return { tipo: 'pausa', trem: id, por: null, bloco: null, curto: 'pausado', longo: 'Simulação pausada. Toque em Continuar para seguir.', parado: true }
  if (t.situacao === 'parado-operador') return { tipo: 'manual', trem: id, por: null, bloco: null, curto: 'parado (velocidade 0)', longo: `${nomeTrem} está parado porque a velocidade dele foi ajustada para 0 em Velocidades e opções.`, parado: true }
  const m = t.motivo; if (!m || m.codigo !== 'bloco-ocupado') return null
  const por = m.por, alvo = nomeBloco(mapa, m.bloco)
  const parado = t.situacao === 'esperando'
  if (!parado) {
    return { tipo: 'seguindo', trem: id, por, bloco: m.bloco, curto: `segue o ${por}`, longo: `${nomeTrem} reduz a velocidade: ${alvo} está com o trem ${por}.`, parado: false }
  }
  const noDesvio = mapa.blocos.some(b => b.tipo === 'desvio' && t.ocupa.includes(b.id))
  if (noDesvio) return { tipo: 'ultrapassagem', trem: id, por, bloco: m.bloco, curto: `no desvio, deixa o ${por} passar`, longo: `${nomeTrem} espera no desvio para o trem ${por} passar pela via principal.`, parado: true }
  const onde = situacaoNoBloco(estado, mapa, por, m.bloco)
  if (onde === 'cauda') return { tipo: 'cauda', trem: id, por, bloco: m.bloco, curto: `aguarda o fim do ${por}`, longo: `${nomeTrem} espera: a frente do trem ${por} já passou, falta a cauda sair ${de(alvo)}.`, parado: true }
  return { tipo: 'sinal', trem: id, por, bloco: m.bloco, curto: `aguarda ${alvo}`, longo: `${nomeTrem} espera (sinal vermelho): ${alvo} está ${alvo.startsWith('a alça') ? 'ocupada' : 'ocupado'} pelo trem ${por}.`, parado: true }
}

export function statusDeTrens(estado, mapa) {
  const partes = estado.trens.map(t => {
    if(t.embarque)return `${t.id} · ${t.embarque.estacao} · ${t.embarque.segundos} s`
    if(mapa.patios&&t.situacao==='esperando')return `${t.id} · aguarda ${t.motivo?.por??'sinal'}`
    const e = explicarParada(estado, mapa, t.id)
    if (e && e.parado && e.tipo !== 'pausa') return `${t.id} · ${e.curto}`
    return `${t.id} · ${Math.round(t.v)} km/h`
  })
  return (estado.pausado ? 'Pausado   ' : '') + partes.join('   /   ')
}
