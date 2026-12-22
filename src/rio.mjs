// Guarda a posição da ponte do rio (index da reta + tick) num ENVELOPE de versão 9 que encapsula, sem mexer, o código da
// versão 3 a 8 gerado por storage.encode. Sem DOM, sem imports e sem globais do Node. storage.js não é alterado.
//
// FORMATO (bytes; depois o mesmo base64url sem preenchimento de storage.js)
//   [ 9, index, tickLo, tickHi, flags, ...bytes do código interno (v3–v8 exatamente como saíram de encode) ]
//   index  = índice da reta na `track.straights` (0–255)         tick = tickLo | tickHi << 8 (0–65 535, 0,25 unidade cada)
//   flags  = 0 (reservado; um leitor recusa qualquer valor ≠ 0, para que versões futuras não sejam lidas errado)
//   O candidato completo (segunda ponte, faixa, peças afetadas) NÃO é gravado: é recalculado por encaixe.avaliarPosicao(track, items, index, tick).
// COMPATIBILIDADE
//   • Sem rio: `empacotar(codigo, null)` devolve o código original, byte a byte (a v9 só existe quando há ponte).
//   • `separar` aceita o código puro, "#m=código" ou uma URL com "#m=" (como main.js faz com `split('#m=').pop()`). Texto sem
//     envelope volta com `rio: null` e `codigo` igual ao original, então links antigos continuam abrindo.
//   • storage.decode NÃO entende a v9 (rejeita: versão fora de 1–8): sempre passe `separar(texto).codigo` ao decode.
// LIMITE: storage.decode recusa texto com mais de 1 414 caracteres (≈ 1 060 bytes). O envelope soma 5 bytes (7 caracteres), então um código
//   interno com mais de 1 407 caracteres não cabe: `empacotar` lança RangeError e diz quantos caracteres faltam; `capacidade(codigo)` informa a folga.

export const VERSAO_RIO = 9
export const LIMITE_CODIGO = 1414 // caracteres, o mesmo limite de storage.decode
export const CABECALHO = 5
export const LIMITES = Object.freeze({ index: 255, tick: 65535 })
export const LIMITE_URL = 2000 // referência prática para a URL completa (base + "#m=" + código)

const ALFABETO = /^[A-Za-z0-9_-]+$/
const decodificar = txt => Array.from(atob(txt.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const codificar = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const inteiro = (v, max, nome) => { if (!Number.isInteger(v) || v < 0 || v > max) throw new RangeError(`${nome} deve ser um inteiro de 0 a ${max} (recebido ${String(v)})`); return v }

function lerInterno(codigo) {
  if (typeof codigo !== 'string' || !codigo.trim()) throw new TypeError('código inválido: informe o texto gerado por encode()')
  const t = codigo.trim()
  if (!ALFABETO.test(t)) throw new TypeError('código inválido: só letras, números, "-" e "_"')
  let bytes
  try { bytes = decodificar(t) } catch { throw new TypeError('código inválido: base64 ilegível') }
  if (bytes.length < 6) throw new RangeError('código curto demais')
  if (bytes[0] < 3 || bytes[0] > 8) throw new RangeError(`o envelope só encapsula as versões 3 a 8 (recebido ${bytes[0]})`)
  return { texto: t, bytes }
}

// Folga: quantos caracteres ainda cabem. negativa = já não cabe com o envelope.
export function capacidade(codigo) {
  const { bytes } = lerInterno(codigo)
  const comEnvelope = codificar([VERSAO_RIO, 0, 0, 0, 0, ...bytes]).length
  return { caracteresInterno: codificar(bytes).length, caracteresComEnvelope: comEnvelope, folga: LIMITE_CODIGO - comEnvelope, cabe: comEnvelope <= LIMITE_CODIGO }
}

// candidato: objeto com {index, tick} (de encaixe.mjs) ou null/undefined para "sem rio".
export function empacotar(codigo, candidato) {
  const { texto, bytes } = lerInterno(codigo)
  if (candidato === null || candidato === undefined) return texto
  if (typeof candidato !== 'object' || candidato.ok === false) throw new TypeError('candidato inválido: use um resultado aceito de encaixe.mjs ou {index, tick}')
  const index = inteiro(candidato.index, LIMITES.index, 'index'), tick = inteiro(candidato.tick, LIMITES.tick, 'tick')
  const saida = codificar([VERSAO_RIO, index, tick & 255, tick >> 8, 0, ...bytes])
  if (saida.length > LIMITE_CODIGO) throw new RangeError(`o código com a ponte teria ${saida.length} caracteres e o limite é ${LIMITE_CODIGO} (faltam ${saida.length - LIMITE_CODIGO}). Retire peças do cenário.`)
  return saida
}

// Nunca lança: {ok, versao, codigo, rio: {index, tick} | null, erro?}
export function separar(texto) {
  const falha = erro => ({ ok: false, versao: null, codigo: null, rio: null, erro })
  if (typeof texto !== 'string') return falha('Informe o código como texto.')
  let t = texto.trim().split('#m=').pop().trim()
  if (t.startsWith('#')) t = t.slice(1)
  if (!t) return falha('O código está vazio.')
  if (t.length > LIMITE_CODIGO) return falha(`O código tem ${t.length} caracteres; o máximo é ${LIMITE_CODIGO}.`)
  if (!ALFABETO.test(t)) return falha('O código tem caracteres inválidos.')
  let bytes
  try { bytes = decodificar(t) } catch { return falha('O código está ilegível.') }
  if (!bytes.length) return falha('O código está vazio.')
  if (bytes[0] !== VERSAO_RIO) return { ok: true, versao: bytes[0], codigo: t, rio: null }
  if (bytes.length < CABECALHO + 6) return falha('O código com ponte está incompleto.')
  if (bytes[4] !== 0) return falha('O código usa recursos de uma versão mais nova.')
  const inner = bytes.slice(CABECALHO)
  if (inner[0] < 3 || inner[0] > 8) return falha(`Versão interna ${inner[0]} não é aceita (3 a 8).`)
  return { ok: true, versao: VERSAO_RIO, codigo: codificar(inner), rio: { index: bytes[1], tick: bytes[2] | (bytes[3] << 8) } }
}

// Confere a ponte gravada contra o circuito já decodificado. `avaliarPosicao` vem de encaixe.mjs (injetado).
// Devolve o candidato aceito ou {ok:false, motivo,…} (rejeição de encaixe) ou null se não há rio.
export function restaurar(estado, rio, avaliarPosicao) {
  if (!rio) return null
  if (!estado || !estado.track || typeof avaliarPosicao !== 'function') throw new TypeError('restaurar(estado, rio, avaliarPosicao): estado decodificado e a função de encaixe.mjs')
  return avaliarPosicao(estado.track, estado.items || [], rio.index, rio.tick)
}

// A URL completa cabe? (a parte depois de # não vai ao servidor, mas colar e compartilhar tem limite prático)
export const cabeNaUrl = (codigo, base = '') => `${base.split('#')[0]}#m=${codigo}`.length <= LIMITE_URL
