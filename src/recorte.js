// Chão plano com o vão do rio recortado. Só 'three' e funções puras; sem DOM.
// Plano de land.js: PlaneGeometry(150·scale, 150·scale) girado −π/2 em X → quadrado centrado na origem, em Y = 0, normal +Y,
//   textura com map.repeat (15·scale). Este módulo reproduz exatamente esse plano e o mesmo UV (u = x/L + ½, v = ½ − z/L),
//   então o mesmo `map` serve sem ajuste e a emenda com o chão restante não se vê.
// Faixa do rio: 12 unidades de largura em X LOCAL (a direção da ponte e do trilho), perpendicular ao trilho, indo de uma borda
//   do chão à outra. O local é o da ponte: gira `angulo` em torno de Y no ponto `centro` [x, z].
//   Convenção do three.js: group.rotation.y = angulo leva o X local ao mundo (cos a, −sin a) no plano (x, z) e o Z local a (sin a, cos a).
//   Para um trilho com `yaw` de track.js use anguloDaPonte(yaw) (= yaw + π, o mesmo que bridge.js aplica).
// Recorte por polígonos (inclusive diagonal): o quadrado do chão é cortado pelos dois semiplanos |u| ≥ meia largura, onde u é a
//   distância ao longo do X local. Cada lado é um polígono convexo, triangulado em leque. Nada é desenhado dentro da faixa.
//
// COMO PROLONGAR A ÁGUA ATÉ A BORDA VISUAL: agua.js desenha o rio só em Z local ±40 (RIO.meiaCompr), mas o chão vai até ±75·scale
//   (e mais longe com as cristas de montanha em land.js, a partir de 47). Use `prolongamentoDaAgua(board, centro, angulo)`: devolve,
//   para os dois lados, o trecho que falta (de z local 40 até a borda do chão) com o centro, o comprimento e a largura de um
//   plano de água em Y −2,5. Dois jeitos: (1) um plano de água simples (BoxGeometry 12 × 0,2 × comprimento, Y −2,6, mesma cor
//   0x378ca5 de bridge.js) mais duas faixas de margem; ou (2) criarRio() repetido, deslocado 80 em Z local, sem a vegetação. Não
//   escale o grupo do rio em Z: isso estica as ondas, a espuma e as pedras.
import * as THREE from 'three'

export const TERRENO = Object.freeze({ ladoBase: 150, larguraFaixa: 12, rioMeiaCompr: 40, yAgua: -2.5, yChao: 0 })
const EPS = 1e-9

export const ladoDoChao = scale => TERRENO.ladoBase * scale
export const anguloDaPonte = yaw => yaw + Math.PI

function checar(board, centro, angulo, largura) {
  if (!board || !Number.isFinite(board.scale) || board.scale <= 0) throw new TypeError('board inválido: precisa de scale > 0')
  if (!Array.isArray(centro) || centro.length !== 2 || !centro.every(Number.isFinite)) throw new TypeError('centro deve ser [x, z] com números finitos')
  if (!Number.isFinite(angulo)) throw new TypeError('angulo deve ser um número finito (rotation.y em radianos)')
  if (!Number.isFinite(largura) || largura <= 0) throw new RangeError('largura da faixa deve ser positiva')
}
// u = distância ao longo do X local; w = ao longo do Z local
const eixos = a => ({ ux: Math.cos(a), uz: -Math.sin(a), wx: Math.sin(a), wz: Math.cos(a) })

// Corta um polígono convexo [[x,z],…] por u·n ≥ limite (n = ±direção u). Sutherland–Hodgman.
function cortar(poli, f, limite) {
  const out = []
  for (let i = 0; i < poli.length; i++) {
    const a = poli[i], b = poli[(i + 1) % poli.length], fa = f(a) - limite, fb = f(b) - limite
    if (fa >= -EPS) out.push(a)
    if ((fa > EPS && fb < -EPS) || (fa < -EPS && fb > EPS)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
  }
  return out
}
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return s / 2 }
const limpar = p => p.filter((q, i) => { const r = p[(i + 1) % p.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-7 })

// Polígonos do chão, fora da faixa: [{ lado: 'menos'|'mais', pontos }], e o polígono da faixa recortado pelo chão.
export function poligonos(board, centro, angulo, largura = TERRENO.larguraFaixa) {
  checar(board, centro, angulo, largura)
  const h = ladoDoChao(board.scale) / 2, e = eixos(angulo), meia = largura / 2
  const quadrado = [[-h, -h], [h, -h], [h, h], [-h, h]]
  const u = p => (p[0] - centro[0]) * e.ux + (p[1] - centro[1]) * e.uz
  const lados = []
  const menos = limpar(cortar(quadrado, p => -u(p), meia)) // u ≤ −meia
  const mais = limpar(cortar(quadrado, p => u(p), meia)) // u ≥ +meia
  if (menos.length >= 3 && Math.abs(area(menos)) > 1e-9) lados.push({ lado: 'menos', pontos: menos })
  if (mais.length >= 3 && Math.abs(area(mais)) > 1e-9) lados.push({ lado: 'mais', pontos: mais })
  const faixa = limpar(cortar(cortar(quadrado, p => u(p), -meia), p => -u(p), -meia))
  return { lados, faixa: faixa.length >= 3 ? faixa : [], areaFaixa: faixa.length >= 3 ? Math.abs(area(faixa)) : 0 }
}

// Geometria do chão. Posições em Y = 0, normais +Y, UV contínuo (mesmo de land.js), índices de triângulos com a face para cima.
export function criarTerreno(board, centro, angulo, { largura = TERRENO.larguraFaixa } = {}) {
  const { lados, faixa, areaFaixa } = poligonos(board, centro, angulo, largura)
  const L = ladoDoChao(board.scale)
  const pos = [], uv = [], idx = []
  let areaTotal = 0
  for (const { pontos } of lados) {
    let p = pontos
    if (area(p) < 0) p = p.slice().reverse() // ordem única para todos os polígonos
    const base = pos.length / 3
    for (const [x, z] of p) { pos.push(x, TERRENO.yChao, z); uv.push(x / L + 0.5, 0.5 - z / L) }
    for (let i = 1; i < p.length - 1; i++) {
      // ordem escolhida para a normal apontar para +Y (conferido nos testes)
      idx.push(base, base + i + 1, base + i)
    }
    areaTotal += Math.abs(area(p))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length / 3 }, () => [0, 1, 0]).flat(), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.userData = { area: areaTotal, areaDoChao: L * L, areaDaFaixa: areaFaixa, faixa, lado: L, largura, centro: centro.slice(), angulo }
  return g
}

// Quanto falta de rio de cada lado para chegar à borda do chão (z local ±). `rioMeiaCompr` é o que agua.js já cobre.
export function prolongamentoDaAgua(board, centro, angulo, { largura = TERRENO.larguraFaixa, rioMeiaCompr = TERRENO.rioMeiaCompr } = {}) {
  checar(board, centro, angulo, largura)
  const h = ladoDoChao(board.scale) / 2, e = eixos(angulo)
  const ate = sinal => { // distância do centro à borda do quadrado andando no Z local · sinal
    const dx = e.wx * sinal, dz = e.wz * sinal
    const tx = Math.abs(dx) < EPS ? Infinity : (Math.sign(dx) * h - centro[0]) / dx
    const tz = Math.abs(dz) < EPS ? Infinity : (Math.sign(dz) * h - centro[1]) / dz
    return Math.max(0, Math.min(tx, tz))
  }
  const lado = sinal => {
    const borda = ate(sinal), falta = Math.max(0, borda - rioMeiaCompr), meio = rioMeiaCompr + falta / 2
    return {
      sinal, bordaLocal: borda, faltaCobrir: falta, comprimento: falta,
      centroLocal: [0, sinal * meio], centroMundo: [centro[0] + e.wx * sinal * meio, centro[1] + e.wz * sinal * meio],
      plano: { largura, comprimento: falta, y: TERRENO.yAgua, rotacaoY: angulo }
    }
  }
  return { menos: lado(-1), mais: lado(1), bordaVisual: h }
}
