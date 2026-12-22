// Configuração compacta do Riacho (largura, curva, semente) e proposta de integração ao código da maquete. Sem DOM, sem imports de src/
// (funções de encaixe e curso são injetadas), sem globais do Node (só atob/btoa). NÃO altera storage.js nem rio.mjs e não reserva versão nova.
//
// BLOCO DE CONFIGURAÇÃO (2 bytes):
//   byte0 = 1000 0000 | (largura × 10 − 40) << 2 | curva    bit 7 = 1 marca "riacho"; largura em décimos de 4,0 a 6,0 (0–20, 5 bits); curva 0–2 (2 bits)
//   byte1 = semente 0–255
//   Sem bloco = Rio largo (mapas e links antigos não mudam). byte0 com bit 7 = 0 é reservado e recusado.
// PROPOSTA DE INTEGRAÇÃO (decisão do Codex):
//   • v9 de rio.mjs: o byte `flags` do cabeçalho [9, index, tickLo, tickHi, flags, …] hoje é 0 e leitores atuais recusam ≠ 0. Proposta: flags bit0 = 1
//     significa "2 bytes de configuração do riacho logo após o cabeçalho, antes do código interno". Um leitor antigo recusa com a mensagem de
//     "versão mais nova" que já existe. Sem ponte não há config. `empacotarRiacho` / `separarRiacho` são a implementação de referência.
//   • Dupla da rodada 6 (envelope v10, sem entrega até agora): o código de A (v3–9) viaja INTEIRO dentro do envelope, então a config do riacho
//     vai dentro do v9 de A sem mudar o v10. Basta que `abrirDupla` entregue o texto interno a `separarRiacho`. Nada aqui assume o número v10.
//   • Custo: +2 bytes (+3 caracteres base64) só nos mapas com riacho.
export const CONFIG = Object.freeze({ largura: Object.freeze({ min: 4, max: 6 }), semente: Object.freeze({ min: 0, max: 255 }), padrao: Object.freeze({ largura: 5, curva: 1, semente: 1 }) })
export const VERSAO_ENVELOPE = 9, CABECALHO = 5, LIMITE_CODIGO = 1414, LIMITE_URL = 2000
const ALFABETO = /^[A-Za-z0-9_-]+$/
const dec = t => Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const enc = b => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

export function validarConfig(c) {
  if (!c || typeof c !== 'object') return { ok: false, erro: 'Configuração ausente.' }
  const { largura, curva, semente } = c, d10 = Math.round(largura * 10)
  if (!Number.isFinite(largura) || Math.abs(largura * 10 - d10) > 1e-6 || d10 < 40 || d10 > 60) return { ok: false, erro: 'A largura deve estar entre 4 e 6, em passos de 0,1.' }
  if (![0, 1, 2].includes(curva)) return { ok: false, erro: 'A curva deve ser 0 (reta), 1 (suave) ou 2 (forte).' }
  if (!Number.isInteger(semente) || semente < 0 || semente > 255) return { ok: false, erro: 'A semente deve ser um inteiro de 0 a 255.' }
  return { ok: true, config: { largura: d10 / 10, curva, semente } }
}
export function codificarConfig(c) {
  const v = validarConfig(c); if (!v.ok) throw new RangeError(v.erro)
  return [0x80 | ((v.config.largura * 10 - 40) << 2) | v.config.curva, v.config.semente]
}
export function decodificarConfig(bytes) {
  if (!Array.isArray(bytes) || bytes.length < 2 || !bytes.every(b => Number.isInteger(b) && b >= 0 && b < 256)) return { ok: false, erro: 'Configuração do riacho incompleta.' }
  const [a, s] = bytes
  if (!(a & 0x80)) return { ok: false, erro: 'Configuração do riacho desconhecida.' }
  const d = (a >> 2) & 31, curva = a & 3
  if (d > 20 || curva > 2) return { ok: false, erro: 'Configuração do riacho inválida.' }
  return { ok: true, config: { largura: (40 + d) / 10, curva, semente: s } }
}

function lerInterno(codigo) {
  if (typeof codigo !== 'string' || !codigo || !ALFABETO.test(codigo)) throw new TypeError('código interno inválido')
  let bytes; try { bytes = dec(codigo) } catch { throw new TypeError('código interno ilegível') }
  if (bytes[0] < 3 || bytes[0] > 8) throw new RangeError('o código interno deve ser v3 a v8 (um código com envelope não pode ser reempacotado)')
  return bytes
}
const inteiro = (v, max, nome) => { if (!Number.isInteger(v) || v < 0 || v > max) throw new RangeError(`${nome} deve ser um inteiro de 0 a ${max}`); return v }

// candidato = { index, tick } da ponte; config null = Rio largo (v9 sem bloco, idêntico ao de rio.mjs)
export function empacotarRiacho(codigo, candidato, config = null) {
  const bytes = lerInterno(codigo)
  if (!candidato) { if (config) throw new TypeError('não há riacho sem ponte'); return enc(bytes) }
  const index = inteiro(candidato.index, 255, 'index'), tick = inteiro(candidato.tick, 65535, 'tick')
  const extra = config ? codificarConfig(config) : []
  const saida = enc([VERSAO_ENVELOPE, index, tick & 255, tick >> 8, config ? 1 : 0, ...extra, ...bytes])
  if (saida.length > LIMITE_CODIGO) throw new RangeError(`o código teria ${saida.length} caracteres e o limite é ${LIMITE_CODIGO} (faltam ${saida.length - LIMITE_CODIGO}). Retire peças.`)
  return saida
}

// Nunca lança: { ok, versao, codigo, rio, config, estilo:'largo'|'riacho'|null, erro? }
export function separarRiacho(texto) {
  const falha = erro => ({ ok: false, versao: null, codigo: null, rio: null, config: null, estilo: null, erro })
  if (typeof texto !== 'string') return falha('Informe o código como texto.')
  let t = texto.trim().split('#m=').pop().trim(); if (t.startsWith('#')) t = t.slice(1)
  if (!t) return falha('O código está vazio.')
  if (t.length > LIMITE_CODIGO) return falha(`O código tem ${t.length} caracteres; o máximo é ${LIMITE_CODIGO}.`)
  if (!ALFABETO.test(t)) return falha('O código tem caracteres inválidos.')
  let b; try { b = dec(t) } catch { return falha('O código está ilegível.') }
  if (!b.length) return falha('O código está vazio.')
  if (b[0] !== VERSAO_ENVELOPE) return { ok: true, versao: b[0], codigo: t, rio: null, config: null, estilo: null }
  if (b.length < CABECALHO + 6) return falha('O código com ponte está incompleto.')
  if (b[4] > 1) return falha('O código usa recursos de uma versão mais nova.')
  let ini = CABECALHO, config = null
  if (b[4] === 1) { const c = decodificarConfig(b.slice(CABECALHO, CABECALHO + 2)); if (!c.ok) return falha(c.erro); config = c.config; ini += 2 }
  const inner = b.slice(ini)
  if (inner.length < 6 || inner[0] < 3 || inner[0] > 8) return falha(`Versão interna ${inner[0]} não é aceita (3 a 8).`)
  return { ok: true, versao: VERSAO_ENVELOPE, codigo: enc(inner), rio: { index: b[1], tick: b[2] | (b[3] << 8) }, config, estilo: config ? 'riacho' : 'largo' }
}

// Reabre: recalcula candidato e curso do que foi gravado. Funções injetadas (encaixe.avaliarPosicao, curso.criarCurso).
// { ok, estilo, candidato, curso? } ou { ok:false, motivo:'ponte'|'riacho', detalhe } quando os trilhos editados já não aceitam.
export function restaurarRiacho(estado, lido, { avaliarPosicao, criarCurso }) {
  if (!lido?.rio) return { ok: true, estilo: null, candidato: null }
  const candidato = avaliarPosicao(estado.track, estado.items || [], lido.rio.index, lido.rio.tick)
  if (!candidato.ok) return { ok: false, motivo: 'ponte', detalhe: candidato.motivo }
  if (!lido.config) return { ok: true, estilo: 'largo', candidato }
  const curso = criarCurso(estado.track, candidato, lido.config)
  return curso.ok ? { ok: true, estilo: 'riacho', candidato, curso } : { ok: false, motivo: 'riacho', detalhe: curso.detalhe, candidato }
}
export const cabeNaUrl = (codigo, base = '') => `${base.split('#')[0]}#m=${codigo}`.length <= LIMITE_URL
