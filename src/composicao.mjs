// Composições de trem de 0 a 8 vagões mistos (carga, tanque, passageiros). Funções puras, sem DOM nem imports.
// Unidades: metros (comprimentos) e unidades da cena (1 unidade = 3 m, carGap = 5,63).
//
// Hoje o jogo guarda só a QUANTIDADE de vagões (`state.cars`, byte 2 do código, 0 a 8) e todos são de carga
// (models.train(engine, i)). Aqui entram os tipos. Uma composição é um array de tipos, do primeiro vagão (logo atrás da
// locomotiva) ao último: ['carga','tanque','passageiros',...]. A quantidade antiga é aceita e vira a formação de carga equivalente.
//
// ENTRADAS aceitas por validarComposicao: inteiro 0–8 (formato antigo) · array de tipos · texto compacto 'CTP' (C carga,
// T tanque, P passageiros; maiúsculas ou minúsculas) · nomes por extenso 'carga', 'tanque', 'passageiros' ('passageiro' também).
//
// SERIALIZAÇÃO PROPOSTA (versão 8 do código de compartilhamento, sem tocar em storage.js)
//   Cada vagão ocupa 2 bits: 00 carga · 01 tanque · 10 passageiros (11 é inválido). Oito vagões = 16 bits = 2 bytes.
//   Versão 8 = layout da versão 7 com DOIS BYTES NOVOS logo depois do byte `light` (índices 6 e 7):
//       [8, engine, cars, speed, dir+1, light, tiposLo, tiposHi, pontos, ...resto como na v7, deslocado em 2]
//   `cars` continua sendo a quantidade (0–8). tipos = tiposLo | tiposHi << 8; o vagão k usa os bits 2k e 2k+1; bits além de
//   2·cars precisam ser 0. Só carga → tipos = 0, então "carga pura" é fácil de reconhecer e a v8 pode ser emitida somente
//   quando há vagão que não seja de carga; todas as outras combinações continuam saindo como v3–v7 (compatíveis com versões antigas
//   do aplicativo). Leitura: versões 1 a 7 → `cars` vagões de carga; versão 8 → formação completa.
//   Texto compacto para depuração e para a interface: textoCompacto(comp) ↔ validarComposicao('CTP').

export const TIPOS = Object.freeze(['carga', 'tanque', 'passageiros'])
export const MAX_VAGOES = 8
// Vagões da V2: cada um é um modelo próprio. Nos códigos antigos contam como carga.
export const VAGOES_V2 = Object.freeze({ fechado: 'Fechado', conteiner: 'Contêiner', graneleiro: 'Graneleiro', carvao: 'Carvão', cegonha: 'Cegonha', toras: 'Toras', ftb: 'FT unidade B' })

// Manter a composição inteira fora das agulhas, com folga para trocar de via.
export function limiteVagoes(track) {
  const s = track.siding
  const livre = track.length - (s ? s.end - s.start : 0)
  return Math.max(0, Math.min(MAX_VAGOES, Math.floor((livre - 7) / MEDIDAS.carGap)))
}
export const ROTULOS = Object.freeze({ carga: 'Carga', tanque: 'Tanque', passageiros: 'Passageiros' })
export const LETRAS = Object.freeze({ carga: 'C', tanque: 'T', passageiros: 'P' })
export const MEDIDAS = Object.freeze({ metrosPorUnidade: 3, locomotivaU: 5.18, carGap: 5.63 })
const CODIGO = Object.freeze({ carga: 0, tanque: 1, passageiros: 2 })
const ALIAS = { c: 'carga', carga: 'carga', t: 'tanque', tanque: 'tanque', p: 'passageiros', passageiro: 'passageiros', passageiros: 'passageiros' }

export const comprimentoM = vagoes => (MEDIDAS.locomotivaU + vagoes * MEDIDAS.carGap) * MEDIDAS.metrosPorUnidade // igual a circulacao.comprimentoDoTrem

function normalizarTipo(t) {
  if (typeof t !== 'string') return null
  const k = t.trim().toLowerCase()
  return ALIAS[k] || (Object.hasOwn(VAGOES_V2, k) ? k : null)
}

// Valida e normaliza. Nunca lança: devolve {ok, erros[], composicao, contagem, vagoes, comprimentoM, comprimentoU, legado, texto}.
export function validarComposicao(entrada) {
  const erros = []
  let lista = null, legado = false
  if (Number.isInteger(entrada)) {
    if (entrada < 0 || entrada > MAX_VAGOES) erros.push(`A quantidade de vagões deve ficar entre 0 e ${MAX_VAGOES} (recebido ${entrada}).`)
    else { lista = Array(entrada).fill('carga'); legado = true }
  } else if (typeof entrada === 'number') erros.push('A quantidade de vagões deve ser um número inteiro.')
  else if (typeof entrada === 'string') {
    const s = entrada.trim()
    const partes = /^[a-zA-Z]*$/.test(s) && s.length <= 12 && /^[ctpCTP]*$/.test(s) ? [...s] : s.split(/[\s,;|+]+/).filter(Boolean)
    lista = partes
  } else if (Array.isArray(entrada)) lista = entrada.slice()
  else erros.push('Informe a quantidade de vagões ou a lista de tipos (carga, tanque, passageiros).')
  let composicao = []
  if (lista && !legado) {
    if (lista.length > MAX_VAGOES) erros.push(`A composição aceita no máximo ${MAX_VAGOES} vagões (recebido ${lista.length}).`)
    lista.forEach((t, i) => {
      const n = normalizarTipo(t)
      if (!n) erros.push(`Vagão ${i + 1}: tipo desconhecido (${typeof t === 'string' ? `"${t}"` : String(t)}). Use carga, tanque ou passageiros.`)
      else composicao.push(n)
    })
  } else if (lista) composicao = lista
  const ok = erros.length === 0
  if (!ok) return { ok, erros, composicao: [], contagem: { carga: 0, tanque: 0, passageiros: 0 }, vagoes: 0, comprimentoM: comprimentoM(0), comprimentoU: MEDIDAS.locomotivaU, legado: false, texto: '' }
  return resumo(composicao, legado)
}
function resumo(composicao, legado) {
  const contagem = { carga: 0, tanque: 0, passageiros: 0 }
  for (const t of composicao) contagem[Object.hasOwn(contagem, t) ? t : 'carga']++
  const n = composicao.length
  return {
    ok: true, erros: [], composicao, contagem, vagoes: n, legado,
    comprimentoM: comprimentoM(n), comprimentoU: MEDIDAS.locomotivaU + n * MEDIDAS.carGap,
    texto: textoDescritivo(contagem, n)
  }
}
function textoDescritivo(c, n) {
  if (!n) return 'Só a locomotiva.'
  const f = (k, um, varios) => c[k] ? `${c[k]} ${c[k] === 1 ? um : varios}` : null
  const itens = [f('carga', 'vagão de carga', 'vagões de carga'), f('tanque', 'vagão-tanque', 'vagões-tanque'), f('passageiros', 'carro de passageiros', 'carros de passageiros')].filter(Boolean)
  return 'Locomotiva e ' + (itens.length > 1 ? itens.slice(0, -1).join(', ') + ' e ' + itens.at(-1) : itens[0]) + '.'
}
export const exigirComposicao = entrada => { const r = validarComposicao(entrada); if (!r.ok) throw new RangeError(r.erros.join(' ')); return r }
export const textoCompacto = comp => exigirComposicao(comp).composicao.map(t => LETRAS[t] ?? 'C').join('')

// Lista cada vagão com o que a cena precisa. `argumentosTrain` são os argumentos de models.train(engine, wagon, tanker):
// carga → train(e, i), tanque → train(e, i, true), passageiros → train(e, i, 'passageiros').
// `deslocamentoU`: posição do centro do vagão atrás do centro da locomotiva, em unidades (negativo = para trás, como bridge.js).
export function listarVagoes(entrada) {
  const r = exigirComposicao(entrada)
  return r.composicao.map((tipo, indice) => ({
    indice, tipo, rotulo: ROTULOS[tipo] ?? VAGOES_V2[tipo], letra: LETRAS[tipo] ?? 'C',
    comprimentoU: MEDIDAS.carGap, comprimentoM: MEDIDAS.carGap * MEDIDAS.metrosPorUnidade,
    deslocamentoU: -(indice + 1) * MEDIDAS.carGap,
    argumentosTrain: { wagon: indice, tanker: tipo === 'carga' ? false : tipo === 'tanque' ? true : tipo }
  }))
}

// ---------- serialização ----------
export function empacotarTipos(entrada) {
  const { composicao } = exigirComposicao(entrada)
  let n = 0
  composicao.forEach((t, k) => { n |= (CODIGO[t] ?? 0) << (2 * k) })
  return { cars: composicao.length, tipos: n, bytes: [n & 255, n >> 8], somenteCarga: n === 0 }
}
export function desempacotarTipos(cars, tipos) {
  if (!Number.isInteger(cars) || cars < 0 || cars > MAX_VAGOES) return { ok: false, erros: ['Quantidade de vagões inválida no código.'] }
  if (!Number.isInteger(tipos) || tipos < 0 || tipos >> (2 * cars) !== 0) return { ok: false, erros: ['Tipos de vagão inválidos no código.'] }
  const comp = []
  for (let k = 0; k < cars; k++) {
    const c = (tipos >> (2 * k)) & 3
    if (c > 2) return { ok: false, erros: [`Vagão ${k + 1}: tipo ${c} desconhecido.`] }
    comp.push(TIPOS[c])
  }
  return resumo(comp, false)
}
// Lê a composição de um código de compartilhamento JÁ DECODIFICADO em bytes (o array `a` de storage.decode, antes das validações).
// Versões 1–7: `cars` vagões de carga (legado). Versão 8: bytes 6 e 7 são os tipos. Devolve também `deslocamento` (0 ou 2) que a
// leitura do restante do código deve somar aos índices da v7.
export function lerComposicao(bytes) {
  if (!Array.isArray(bytes) && !(bytes instanceof Uint8Array)) return { ok: false, erros: ['Código ilegível.'] }
  const v = bytes[0]
  if (!Number.isInteger(v) || v < 1 || v > 8) return { ok: false, erros: [`Versão ${String(v)} desconhecida.`] }
  if (bytes.length < 6) return { ok: false, erros: ['Código curto demais.'] }
  const cars = bytes[2]
  if (v <= 7) {
    const r = validarComposicao(cars)
    return r.ok ? { ...r, versao: v, deslocamento: 0 } : { ...r, versao: v, deslocamento: 0 }
  }
  if (bytes.length < 8) return { ok: false, erros: ['Código da versão 8 curto demais.'] }
  const r = desempacotarTipos(cars, bytes[6] | (bytes[7] << 8))
  return { ...r, versao: 8, deslocamento: 2, legado: false }
}
// Bytes a inserir no cabeçalho de uma v8: [tiposLo, tiposHi]. Devolve null se a composição é só de carga (use a versão mais baixa possível).
export function bytesDaV8(entrada) {
  const p = empacotarTipos(entrada)
  return p.somenteCarga ? null : p.bytes
}
export const versaoMinima = (entrada, versaoSemTipos) => bytesDaV8(entrada) ? 8 : versaoSemTipos
