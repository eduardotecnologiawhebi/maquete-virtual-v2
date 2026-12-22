// Serra das Pontes · planejamento visual sem DOM e sem three: pesos de material do solo, tons, vegetação em grupos
// naturais com clareiras e margens do riacho. Tudo determinístico (sementes fixas) e testável em Node.
// Só lê a geometria (serra-geo.mjs); nada aqui altera trilhos, estação, ponte, circulação ou física.
import * as G from './serra-geo.mjs'

export const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const lim = (v, a, b) => Math.min(b, Math.max(a, v))
export const semente = s => () => ((s = Math.imul(1664525, s) + 1013904223 >>> 0) / 4294967296)
// Ruído suave de baixa frequência em [0, 1) (soma de senos incomensuráveis; sem tabelas).
export const ruido = (x, z) => 0.5 + 0.5 * (0.5 * Math.sin(x * 0.13 + Math.sin(z * 0.09) * 1.7) + 0.3 * Math.sin(z * 0.17 - x * 0.05 + 1.9) + 0.2 * Math.sin((x + z) * 0.31 + Math.cos(x * 0.21) * 1.3))
export const ruidoFino = (x, z) => 0.5 + 0.5 * (0.6 * Math.sin(x * 0.83 + Math.sin(z * 0.61) * 1.1) + 0.4 * Math.sin(z * 0.97 - x * 0.71 + 0.7))

// Pesos {grama, terra, rocha, brita} somando 1. Combinam inclinação, altitude, distância ao leito, corte/aterro e margem do riacho.
//  inclinacao: subida/avanço (|grad|); y: altitude; distLeito: até o eixo da via; dNat: y − terreno natural (negativo = corte; positivo = aterro);
//  corrego: |z − eixo do riacho|; n/nf: ruídos lento e fino.
export function pesosSolo({inclinacao, y, distLeito, dNat, corrego, n, nf}) {
  const perto = 1 - sstep(1.35, 2.75 + 1.5 * (n - 0.5), isFinite(distLeito) ? distLeito : 99)
  let rocha = sstep(0.55, 0.98, inclinacao) + (dNat < -0.7 ? sstep(0.3, 0.7, inclinacao) * 0.8 : 0) + (y > 16 ? sstep(0.4, 0.8, inclinacao) * 0.45 : 0)
  rocha = lim(rocha * (0.85 + 0.3 * nf), 0, 1)
  let brita = dNat > 0.5 ? sstep(0.3, 0.7, inclinacao) * 0.55 : 0
  brita += y < 0.9 ? 1 - sstep(2.0, 3.9, corrego) : 0
  brita = lim(brita, 0, 1)
  const manchas = sstep(0.68, 0.84, ruido(corrego * 0.3 + y * 0.7 + n * 9, n * 13 + nf)) * 0.45
  let terra = lim(perto * (1 - 0.12 * nf) + manchas * (1 - perto), 0, 1)
  const resto = Math.max(0, 1 - rocha - brita)
  terra = Math.min(terra, resto)
  const grama = Math.max(0, resto - terra)
  const soma = grama + terra + rocha + brita || 1
  return {grama: grama / soma, terra: terra / soma, rocha: rocha / soma, brita: brita / soma}
}
// Multiplicador de cor suave (≈0,8–1,15): verde viçoso ↔ seco, mais frio no alto, mais escuro no vale.
export function tomSolo(x, z, y) {
  const n = ruido(x * 0.5, z * 0.5), m = ruido(x * 0.8 + 40, z * 0.8), alto = sstep(8, 22, y)
  const seco = sstep(0.55, 0.85, n)
  const base = 0.94 + 0.2 * (m - 0.5) + 0.05 * (y > 3 ? 1 : 0)
  return [base * (1 + 0.04 * seco - 0.06 * alto), base * (1.04 - 0.02 * alto), base * (1 - 0.08 * seco)]
}

export const CLAREIRAS = Object.freeze([[-98, -42, 14], [-62, 36, 12], [-20, -50, 11], [34, 44, 16], [70, -24, 13], [96, 8, 10], [18, 22, 9]])
const emClareira = (x, z) => CLAREIRAS.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)
// Ponto de apoio das peças fixas (estação, mirante, sinais, ponte) para manter a vegetação longe delas.
let apoios
function pontosFixos() {
  if (apoios) return apoios
  const est = G.pecasEstacao().filter(p => p.id === 'piso').map(p => [p.c[0], p.c[2]])
  const sinais = G.PASSES.map(p => { const a = G.amostra(p.sinal); return [a[0], a[2]] })
  return apoios = {est, sinais}
}
// Distância mínima horizontal (u) entre um ponto e a estação, o mirante, os sinais e a ponte; 0 dentro da ponte.
export function distanciaFixos(x, z) {
  const {est, sinais} = pontosFixos()
  let m = Infinity
  for (const [a, b] of est) m = Math.min(m, Math.hypot(x - a, z - b) - 2.2)
  for (const [a, b] of sinais) m = Math.min(m, Math.hypot(x - a, z - b))
  m = Math.min(m, Math.hypot(x - 118, z - 36) - 5)
  if (Math.abs(x) < 7 && Math.abs(z) < 17) m = Math.min(m, 0)
  return Math.max(0, m)
}
export const MINIMOS = Object.freeze({arvore: 7.5, arbusto: 5.2, capim: 3.4, fixos: {arvore: 6, arbusto: 4, capim: 2.2}})
// Fora dos platôs (construções) e da estrada da passagem de nível.
export const PASSAGEM = Object.freeze({ x: -56, z0: -38.2, z1: -18.0, vias: Object.freeze([-26, -30.2]) })
// Outdoors da loja [x, z, giro], sempre fora do gabarito das vias (conferido em tests/colisoes.test.js).
export const OUTDOORS = Object.freeze([[-68.17, -16.23, -2.57], [32, 20.2, Math.PI], [84, 20.4, Math.PI]])
const ocupado = (x, z, f) => OUTDOORS.some(o => Math.hypot(x - o[0], z - o[1]) < 2 + f) || G.PLATOS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + f) || Math.abs(x - PASSAGEM.x) < 2.2 + f && z > PASSAGEM.z0 - 1 && z < PASSAGEM.z1 + 1 || Math.abs(x + 39.5) < 4.2 + f && Math.abs(z + 19.6) < 2.4 + f
function pontoLivre(x, z, tipo) {
  if (!isFinite(x)) return false
  if (ocupado(x, z, tipo === 'arvore' ? 1.2 : .3)) return false
  const l = G.leito(x, z, 11)
  if (l.d < MINIMOS[tipo]) return false
  if (distanciaFixos(x, z) < MINIMOS.fixos[tipo]) return false
  return true
}
const sloc = (x, z) => { const y = G.alturaTerreno(x, z); return [y, Math.abs(G.alturaTerreno(x + 1.5, z) - y) + Math.abs(G.alturaTerreno(x, z + 1.5) - y)] }

// Vegetação: coníferas, latifoliadas, arbustos e tufos de capim. Retorna listas planas (instâncias por tipo).
export function planejarVegetacao({coniferas = 520, latifoliadas = 240, arbustos = 380, capim = 3000, seed = 7} = {}) {
  const r = semente(seed), res = {coniferas: [], latifoliadas: [], arbustos: [], capim: []}
  const celula = 3.2, ocupado = new Map()
  const livreCel = (x, z, raio) => {
    const cx = Math.floor(x / celula), cz = Math.floor(z / celula), n = Math.ceil(raio / celula)
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const [px, pz, pr] of ocupado.get((cx + a) + ',' + (cz + b)) ?? []) if (Math.hypot(x - px, z - pz) < raio + pr) return false
    return true
  }
  const marcar = (x, z, raio) => { const k = Math.floor(x / celula) + ',' + Math.floor(z / celula); (ocupado.get(k) ?? ocupado.set(k, []).get(k)).push([x, z, raio]) }
  const area = () => [-130 + 265 * r(), -72 + 144 * r()]
  const verdes = [0x355b30, 0x2f5530, 0x3f6a34, 0x516730, 0x486a3a], altos = [0x4b5f33, 0x41583a, 0x56623a]
  const folhas = [0x5c8c3a, 0x6e9a3f, 0x7ba047, 0x4f8a3c, 0x5a9440, 0x8aa648, 0xb09a3c], arbs = [0x44703a, 0x56803a, 0x6b8a3d, 0x3d5f33, 0x7c8f40]
  const grupo = (x, z, escala) => { const d = ruido(x * 0.045, z * 0.045), e = ruido(x * 0.11 + 9, z * 0.11 - 4); return sstep(0.38, 0.62, d) * (0.45 + 0.8 * e) * escala }
  // Árvores: reserva ~15% a latifoliadas (preferem terreno baixo/úmido)
  for (let k = 0; k < 24000 && (res.coniferas.length < coniferas || res.latifoliadas.length < latifoliadas); k++) {
    const [x, z] = area()
    if (emClareira(x, z) || r() > grupo(x, z, 1)) continue
    if (!pontoLivre(x, z, 'arvore') || Math.abs(z - G.leitoCentral(x)) < 6) continue
    const [y, sl] = sloc(x, z)
    if (sl > 1.9) continue
    const baixa = y < 5 && sstep(0.4, 0.7, ruido(x * 0.08 + 3, z * 0.08)) > 0.4
    const lati = (baixa || r() < 0.12) && res.latifoliadas.length < latifoliadas
    if (!lati && res.coniferas.length >= coniferas) continue
    const s = 0.75 + 0.85 * r() * r() + 0.1
    if (!livreCel(x, z, 1.1 * s)) continue
    marcar(x, z, 1.0 * s)
    if (lati) res.latifoliadas.push({x, y, z, s, cor: folhas[Math.floor(r() * folhas.length)], cor2: folhas[Math.floor(r() * folhas.length)], giro: r() * 6.28})
    else res.coniferas.push({x, y, z, s, cor: y > 17 ? altos[Math.floor(r() * 3)] : verdes[Math.floor(r() * verdes.length)], camadas: r() < 0.55 ? 2 : 1})
  }
  for (let k = 0; k < 20000 && res.arbustos.length < arbustos; k++) {
    const [x, z] = area()
    if (emClareira(x, z) && r() > 0.18) continue
    if (r() > 0.25 + grupo(x, z, 1.4)) continue
    if (!pontoLivre(x, z, 'arbusto')) continue
    const [y, sl] = sloc(x, z)
    if (sl > 2.2 || y < -0.1) continue
    const s = 0.55 + 0.7 * r()
    if (!livreCel(x, z, 0.7 * s)) continue
    marcar(x, z, 0.5 * s)
    res.arbustos.push({x, y, z, s, cor: arbs[Math.floor(r() * arbs.length)], n: 2 + Math.floor(r() * 2), giro: r() * 6.28})
  }
  const cap = [0x4f7a34, 0x5f8a3a, 0x3f6e2e, 0x739a43, 0x89a848, 0x4a7a38]
  for (let k = 0; k < 40000 && res.capim.length < capim; k++) {
    const [x, z] = area()
    const dens = 0.18 + 0.82 * sstep(0.35, 0.6, ruido(x * 0.07 - 2, z * 0.07 + 5))
    if (r() > dens) continue
    if (!pontoLivre(x, z, 'capim')) continue
    const [y, sl] = sloc(x, z)
    if (sl > 1.6 || y < -0.1) continue
    const corrego = Math.abs(z - G.leitoCentral(x))
    if (corrego < 2.6 && y < 0.5) continue
    const raio = emClareira(x, z) ? 1.5 : 1
    for (let j = 0, nn = 3 + Math.floor(r() * 3); j < nn; j++) {
      const a = r() * 6.28, d = r() * 0.45 * raio, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      if (!pontoLivre(px, pz, 'capim')) continue
      res.capim.push({x: px, y: G.alturaTerreno(px, pz) - 0.02, z: pz, h: 0.3 + 0.4 * r(), w: 0.07 + 0.07 * r(), cor: cap[Math.floor(r() * cap.length)]})
    }
  }
  return res
}
// Pedras para barrancos: onde o corte da via deixa talude (dNat < −0.9) e nas bordas dos aterros.
export function planejarPedras({quantidade = 150, seed = 11} = {}) {
  const r = semente(seed), res = [], cores = [0x7b786f, 0x6d6a62, 0x8a847a, 0x77705f, 0x66625c]
  for (let k = 0; k < 6000 && res.length < quantidade; k++) {
    const s = r() * G.COMPRIMENTO, a = G.amostra(s)
    if (G.peca(s).startsWith('ponte') && Math.abs(a[2]) < 13) continue
    const t = G.tangente(s), h = Math.hypot(t[0], t[2]), nx = -t[2] / h, nz = t[0] / h, lado = r() < 0.5 ? -1 : 1
    const d = 4.4 + 6 * r() * r(), x = a[0] + nx * lado * d, z = a[2] + nz * lado * d
    if (G.leito(x, z, 12).d < 4.2 || distanciaFixos(x, z) < 3) continue
    const y = G.alturaTerreno(x, z), nat = G.terrenoNatural(x, z)
    const talude = nat - y > 0.7 || y - nat > 0.7 || (y - a[1]) > -3 && Math.abs(y - a[1]) > 0.8
    if (!talude && r() > 0.25) continue
    const e = 0.25 + 0.9 * r() * r()
    res.push({x, y: y + e * 0.18, z, sx: e * (1 + 0.6 * r()), sy: e * (0.6 + 0.5 * r()), sz: e * (0.9 + 0.7 * r()), giro: r() * 6.28, cor: cores[Math.floor(r() * cores.length)]})
  }
  return res
}
// Riacho: largura irregular (meia largura do espelho de água) e margens com seixos e juncos.
export const NIVEL_AGUA = -0.18
export const meiaLarguraRiacho = (x, lado) => lim(2.1 + 0.55 * Math.sin(x * 0.21 + lado * 1.7) + 0.35 * Math.sin(x * 0.57 + lado * 0.6), 1.3, 3.0)
export function planejarMargens({seixos = 260, juncos = 220, seed = 21} = {}) {
  const r = semente(seed), pedras = [], hastes = []
  const cores = [0x8b8579, 0x77746c, 0x9a9387, 0x6e675b, 0x7d725f], verdes = [0x5c8a3a, 0x6f9a3f, 0x93a64c, 0x4d7a35]
  for (let k = 0; k < seixos * 4 && pedras.length < seixos; k++) {
    const x = -132 + 270 * r(), lado = r() < 0.5 ? -1 : 1
    if (Math.abs(x) < 7) continue
    const z = G.leitoCentral(x) + lado * (meiaLarguraRiacho(x, lado) + (r() - 0.65) * 1.3)
    if (G.leito(x, z, 8).d < 4.5) continue
    const y = G.alturaTerreno(x, z), e = 0.08 + 0.34 * r() * r()
    if (y > 0.5) continue
    pedras.push({x, y: y + e * 0.2, z, sx: e * (1 + r()), sy: e * 0.6, sz: e * (0.8 + r()), giro: r() * 6.28, cor: cores[Math.floor(r() * cores.length)]})
  }
  for (let k = 0; k < juncos * 6 && hastes.length < juncos; k++) {
    const x = -132 + 270 * r(), lado = r() < 0.5 ? -1 : 1
    if (Math.abs(x) < 8 || ruido(x * 0.1, lado * 7) < 0.4) continue
    const z = G.leitoCentral(x) + lado * (meiaLarguraRiacho(x, lado) + 0.2 + 0.9 * r())
    if (G.leito(x, z, 8).d < 4.5) continue
    const y = G.alturaTerreno(x, z)
    if (y > 0.6) continue
    hastes.push({x, y, z, h: 0.5 + 0.8 * r(), w: 0.05 + 0.05 * r(), cor: verdes[Math.floor(r() * verdes.length)]})
  }
  return {pedras, hastes}
}
// Perfil transversal do lastro (lateral, altura relativa ao trilho): ombros de brita abaixo dos dormentes (topo em +0,115).
export const PERFIL_LASTRO = Object.freeze([[-1.85, -0.03], [-1.3, 0.035], [-0.62, 0.072], [0.62, 0.072], [1.3, 0.035], [1.85, -0.03]])
// Trechos em que o lastro (e o piso do terreno sob ele) não deve existir: sobre o tabuleiro da ponte.
export const noTabuleiro = (peca, z) => typeof peca === 'string' && peca.startsWith('ponte') && Math.abs(z) < 13.4
