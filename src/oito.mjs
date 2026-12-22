// Percurso “Em oito” do mapa 'encontro' (opcional; o percurso Original continua sendo o padrão e não muda).
// Sem DOM, sem three, sem estado global. Só dados: devolve a “visão” do mapa para o núcleo (nucleo.mjs).
//
// TOPOLOGIA (por que a troca em movimento não é possível)
//   O mapa tem duas alças que se ligam por um trecho comum curto (a reta central, T) entre duas bifurcações (oeste e leste).
//   No Original, A percorre a alça NORTE no sentido horário (entra em T pelo leste, sai pelo oeste) e B percorre a alça SUL
//   também no sentido horário, mas entra em T pelo oeste e sai pelo leste: T é usado em sentidos opostos.
//   Um trem que cruza T para OESTE (sentido de A) só alcança a alça sul pela ponta oeste, ou seja, percorrendo-a no sentido
//   ANTI-horário, ao contrário de B. Dois trens em oito, cada um passando pelas duas alças, só convivem sem choque frontal se
//   percorrerem T no MESMO sentido, e então uma das alças é percorrida ao contrário do Original. Quem hoje está na alça sul teria
//   de inverter o sentido de marcha em movimento (o que o pedido proíbe) ou de andar de ré. Por isso a troca de percurso é um
//   REINÍCIO EXPLÍCITO, com confirmação do jogador. Ver encontro.mjs (criarSimulacao) e RESUMO.md.
//
// CICLO DIRIGIDO ÚNICO (os dois trens, defasados, no mesmo anel)
//   O anel tem 2 × volta de A. A primeira metade é a volta de A (reta central → alça norte → aproximação leste pela linha norte);
//   a segunda é a volta de A espelhada em z (reta central → alça sul percorrida ao contrário → aproximação leste pela linha sul).
//   A reta central é percorrida sempre para oeste, duas vezes por anel:
//     cruzamento 0 (c ∈ [0, T]):        entra pela linha norte (leste) e SAI PELA ALÇA SUL;
//     cruzamento 1 (c ∈ [V/2, V/2+T]):  entra pela linha sul (leste)   e SAI PELA ALÇA NORTE.
//   Cada composição alterna a alça em cada passagem por T e repete isso indefinidamente. Os dois trens usam a MESMA rota; as
//   rotas A e B só diferem no nome. Cada vagão segue o caminho da locomotiva porque poses.mjs deriva todas as unidades da mesma rota.
//
// BLOCOS (reserva tudo ou nada, como no resto do núcleo)
//   T: um bloco com DOIS intervalos (os dois cruzamentos ocupam a mesma via física) → exclusivo entre os dois trens e entre os dois cruzamentos.
//   Cada alça é dividida em seções de ~100 m (blocos comuns): um trem só entra na seção que estiver livre, o que mantém a distância
//   entre as composições também fora do centro.
import { METROS, mod, arredonda, comRotacao } from './geo.mjs'

const SECAO_M = 104 // comprimento alvo de cada seção das alças

export function criarPercursoOito({ base, L, cabA, compM, trens, limites, ladoLivre, indices }) {
  const LM = L * METROS, V = 2 * LM, cab = mod(cabA, 2 * L)
  const pos = u => { const k = mod(u, 2 * L); if (k < L) { const p = base.route(k); return [p[0], p[1]] } const p = base.route(k - L); return [p[0], -p[1]] }
  const nativa = comRotacao(pos)
  const rota = (id, nome) => ({ id, nome, volta: 2 * L, voltaM: V, cabeca: cab, nativa, metros: m => nativa(cab + m / METROS) })
  const rotas = { A: rota('A', 'Trem A'), B: rota('B', 'Trem B') }

  const cruzamentos = [{ inicio: 0, comp: compM }, { inicio: LM, comp: compM }]
  const blocos = [{ id: 'T', nome: 'Trecho único', tipo: 'trecho-unico', uso: { A: cruzamentos, B: cruzamentos } }]
  const alcas = [{ lado: 'sul', sufixo: 'S', de: compM, ate: LM }, { lado: 'norte', sufixo: 'N', de: LM + compM, ate: V }]
  for (const alca of alcas) {
    const n = Math.max(2, Math.round((alca.ate - alca.de) / SECAO_M))
    alca.secoes = []
    for (let k = 0; k < n; k++) {
      const a = alca.de + (alca.ate - alca.de) * k / n, b = alca.de + (alca.ate - alca.de) * (k + 1) / n, iv = { inicio: a, comp: b - a }
      const id = 'A' + alca.sufixo + (k + 1)
      blocos.push({ id, nome: `Alça ${alca.lado} ${k + 1}`, tipo: 'comum', uso: { A: [iv], B: [iv] } }); alca.secoes.push(id)
    }
  }

  // Agulhas: S1 (oeste, saída de T) e S2 (leste, entrada de T). 'A' = alça norte, 'B' = alça sul (mesmas cores do Original).
  const comp = Object.fromEntries(trens.map(t => [t.id, t.comprimentoM + limites.folgaCaudaM]))
  const fim = cruzamentos.map(c => c.inicio + c.comp)
  const cruzamentoDe = (dono, s) => { const cauda = mod(s - comp[dono], V); return mod(fim[0] - cauda, V) <= mod(fim[1] - cauda, V) ? 0 : 1 }
  const tabela = { S1: ['B', 'A'], S2: ['A', 'B'] } // por cruzamento: o oeste sai pela sul (0) ou norte (1); o leste vem da norte (0) ou da sul (1)

  const sinais = []
  const colocar = (id, bloco, tipo, c, iv) => {
    const [x, z, a] = ladoLivre(nativa, cab + c / METROS, indices, 2.3)
    sinais.push({ id, bloco, rota: 'AB', tipo, ...(iv === undefined ? {} : { iv }), x: arredonda(x), z: arredonda(z), rotacaoY: a })
  }
  // entradas de T: iv 0 vem da linha norte (mesmo ponto do sinal do trem A no Original) e iv 1 da linha sul
  colocar('s-T-A', 'T', 'principal', -6, 0); colocar('av-T-A', 'T', 'avanco', -70, 0)
  colocar('s-T-S', 'T', 'principal', LM - 6, 1); colocar('av-T-S', 'T', 'avanco', LM - 70, 1)
  for (const alca of alcas) for (const id of alca.secoes) { const b = blocos.find(x => x.id === id); colocar('s-' + id, id, 'principal', b.uso.A[0].inicio) }

  // Posições iniciais: A onde está no Original (linha norte, ~95 m antes de T) e B no ponto espelhado da linha sul, 95 m antes do
  // cruzamento 1. Os dois já em marcha; A chega a T primeiro e B espera no trecho anterior (espera justa) até a cauda de A sair.
  const sA = trens.find(t => t.id === 'A').s0, trens8 = trens.map(t => ({ ...t, s0: t.id === 'A' ? LM + sA : sA }))
  return {
    percurso: 'oito', rotas, trens: trens8, blocos, sinais, preferencias: [], limites: { ...limites },
    posicaoDaAgulha: (idAgulha, dono, s) => tabela[idAgulha][cruzamentoDe(dono, s)],
    geometria: { cicloM: V, alcaM: LM, trechoUnicoM: compM, cruzamentos, secoes: Object.fromEntries(alcas.map(a => [a.lado, a.secoes])), cruzamentoDe }
  }
}
