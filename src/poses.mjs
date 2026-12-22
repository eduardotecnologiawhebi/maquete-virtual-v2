// Poses 3D da locomotiva e de cada vagão a partir do estado do despacho e das rotas de vias.mjs, com as MESMAS regras de view.js. Sem three, DOM nem WebGL.
// poses(vias, estado, id, tipos) → { id, cabeca, unidades[], engates[], cauda }
//
// REGRAS (view.js, linhas do `fleet.forEach`)
//   • A unidade i (0 = locomotiva, 1… = vagões) tem o CENTRO no percurso  u_i = d − i·carGap  (carGap = 5,63); d é o percurso do centro da locomotiva.
//   • O despacho mede o trem pela FRENTE: `s` (m) é a ponta da frente da locomotiva e o corpo se estende comprimento = (5,18 + 5,63·vagões)·3 m para trás.
//     Logo o centro da locomotiva fica 5,18/2 = 2,59 unidades atrás de `s`:  d = cabeça + s/3 − 2,59  (cabeça = vias.cabecas[id], em unidades).
//   • Cada unidade tem dois truques em u ± 1,57 (TRUQUE = track.TRUCK_OFFSET). A posição é o ponto médio deles e a rotação é a de view.js:
//       rotacaoY = atan2(zb − za, xa − xb)      (a = truque de trás, b = truque da frente; o three gira o modelo por esse ângulo em torno de Y).
//     O eixo longitudinal do modelo (X local) aponta para o mundo em (−cos yaw, sin yaw)… que é o sentido de d crescente (a frente).
//   • Percurso fora de [0, volta) é reduzido com módulo antes de chamar a rota.
// DIMENSÕES REAIS (models.js `chassis`, comum à locomotiva e aos vagões; tanque.js e carro.js ficam dentro dele)
//   corpo (vigas de ponta) X ±2,61, Z ±0,55 → retângulo de colisão 5,22 × 1,10; engate (cabeça do engate) até X ±2,87.
//   Dois engates vizinhos, a 5,63 de distância, se sobrepõem 0,11: é o engate fechado, no ponto médio u_i − carGap/2.
//   Entre os corpos de duas unidades sobra 5,63 − 5,22 = 0,41 em reta.
// RESULTADO de cada unidade: { indice, tipo, x, z, rotacaoY, u, truques:[{x,z},{x,z}], frente:{x,z}, tras:{x,z} (pontas do corpo),
//   engateFrente:{x,z}, engateTras:{x,z} (cabeças), retangulo:[[x,z]×4] }. `engates[i]` liga a unidade i à i+1: ponto médio das cabeças e
//   `desalinho` (distância entre as duas cabeças, que em curva deixa de ser ≈ −0,11 sobre o eixo e ganha componente lateral).
import { validarComposicao, MEDIDAS } from './composicao.mjs'

export const DIM = Object.freeze({
  carGap: MEDIDAS.carGap, locomotivaU: MEDIDAS.locomotivaU, truque: 1.57, metros: MEDIDAS.metrosPorUnidade,
  corpoMeio: 2.61, corpoLargura: 1.10, engateMeio: 2.87
})
const mod = (d, n) => ((d % n) + n) % n

export function poses(vias, estado, id, tipos = []) {
  if (!vias || !vias.ok || !vias.rotas || !vias.rotas[id]) throw new TypeError('vias inválidas: use o resultado ok de criarVias')
  if (!estado || !Array.isArray(estado.trens)) throw new TypeError('estado inválido')
  const trem = estado.trens.find(t => t.id === id)
  if (!trem) throw new RangeError(`o trem ${id} não está no estado`)
  const comp = validarComposicao(tipos)
  if (!comp.ok) throw new RangeError(comp.erros.join(' '))
  const info = vias.trens.find(t => t.id === id)
  if (Math.abs(trem.comprimento - comp.comprimentoM) > 1e-6 || (info && Math.abs(info.comprimentoM - comp.comprimentoM) > 1e-6)) {
    throw new RangeError(`a composição tem ${comp.comprimentoM.toFixed(2)} m e o trem ${id} do despacho tem ${trem.comprimento.toFixed(2)} m`)
  }
  // Trem com trajeto 3D (mapa Duas estações): as rodas são amostradas pela distância REAL percorrida (odômetro) nas peças do plano do trem,
  // então o mesmo trem pode andar por rotas de comprimentos diferentes e por rampas/viaduto. Sem trajeto: rota plana de sempre (y = 0).
  const traj = trem.trajeto
  const rota = traj ? (m => { const [x, y, z] = traj.amostra(m * DIM.metros); return [x, z, y] }) : vias.percursos?.[id]?.percurso?.(trem.s / DIM.metros) ?? vias.rotas[id]
  const volta = traj ? Infinity : vias.voltas[id], cab = traj ? 0 : vias.cabecas[id]
  const d = traj ? trem.odometro / DIM.metros - DIM.locomotivaU / 2 : cab + trem.s / DIM.metros - DIM.locomotivaU / 2
  const nomes = ['locomotiva', ...comp.composicao]
  const unidades = nomes.map((tipo, i) => {
    const u = d - i * DIM.carGap
    const [xa, za, ra] = rota(traj ? u - DIM.truque : mod(u - DIM.truque, volta)), [xb, zb, rb] = rota(traj ? u + DIM.truque : mod(u + DIM.truque, volta)), ya = traj ? ra : 0, yb = traj ? rb : 0
    const x = (xa + xb) / 2, z = (za + zb) / 2, y = (ya + yb) / 2, rotacaoY = Math.atan2(zb - za, xa - xb)
    const inclinacao = Math.atan2(yb - ya, Math.hypot(xb - xa, zb - za))
    const fx = -Math.cos(rotacaoY), fz = Math.sin(rotacaoY)
    const ponto = k => ({ x: x + fx * k, z: z + fz * k })
    const f = DIM.corpoMeio, w = DIM.corpoLargura / 2, nx = -fz, nz = fx
    return {
      indice: i, tipo, x, y, z, rotacaoY, inclinacao, u, truques: traj ? [{ x: xa, y: ya, z: za }, { x: xb, y: yb, z: zb }] : [{ x: xa, z: za }, { x: xb, z: zb }], frente: ponto(f), tras: ponto(-f), engateFrente: ponto(DIM.engateMeio), engateTras: ponto(-DIM.engateMeio),
      retangulo: [[x - fx * f - nx * w, z - fz * f - nz * w], [x + fx * f - nx * w, z + fz * f - nz * w], [x + fx * f + nx * w, z + fz * f + nz * w], [x - fx * f + nx * w, z - fz * f + nz * w]]
    }
  })
  const engates = []
  for (let i = 0; i + 1 < unidades.length; i++) {
    const a = unidades[i].engateTras, b = unidades[i + 1].engateFrente
    engates.push({ entre: [i, i + 1], x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, desalinho: Math.hypot(a.x - b.x, a.z - b.z), folgaCorpos: distanciaRetangulos(unidades[i].retangulo, unidades[i + 1].retangulo) })
  }
  const ult = unidades.at(-1)
  const uc = d + DIM.locomotivaU / 2, [cabx, cabz, cabr] = rota(traj ? uc : mod(uc, volta)), caby = traj ? cabr : 0 // a ponta da frente que o despacho conhece (`s`)
  return { id, cabeca: { x: cabx, y: caby, z: cabz, u: uc }, unidades, engates, cauda: { x: ult.tras.x, z: ult.tras.z } }
}

// Distância assinada entre dois retângulos (listas de 4 cantos): > 0 separados, 0 tangentes, < 0 penetração (menor translação).
export function distanciaRetangulos(A, B) {
  const eixos = P => [[P[1][0] - P[0][0], P[1][1] - P[0][1]], [P[3][0] - P[0][0], P[3][1] - P[0][1]]].map(([x, z]) => { const l = Math.hypot(x, z) || 1; return [-z / l, x / l] })
  let pen = Infinity
  for (const [ax, az] of [...eixos(A), ...eixos(B)]) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
    for (const [x, z] of A) { const v = x * ax + z * az; a0 = Math.min(a0, v); a1 = Math.max(a1, v) }
    for (const [x, z] of B) { const v = x * ax + z * az; b0 = Math.min(b0, v); b1 = Math.max(b1, v) }
    pen = Math.min(pen, Math.min(a1, b1) - Math.max(a0, b0))
  }
  if (pen > 1e-9) return -pen
  if (pen >= -1e-9) return 0
  const seg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz) }
  let m = Infinity
  for (let i = 0; i < 4; i++) { for (const q of B) m = Math.min(m, seg(q, A[i], A[(i + 1) % 4])); for (const q of A) m = Math.min(m, seg(q, B[i], B[(i + 1) % 4])) }
  return m
}

// Corre o despacho por `voltas` voltas de cada trem com as dimensões reais e mede tudo.
// `passo` = despacho.passo injetado (este módulo não importa o despacho). Devolve as folgas mínimas e a lista de colisões com receita.
export function conferirFolgas(vias, tiposPorTrem, passo, { voltas = 20, dt = 0.25, limiteS = 12000, tolerancia = 0 } = {}) {
  let e = vias.estado, t = 0
  const mins = { entreTrens: Infinity, mesmoTrem: Infinity, engateMax: -Infinity }
  const colisoes = []
  const onde = { entreTrens: null, mesmoTrem: null }
  while (e.trens.some(x => x.voltas < voltas) && t < limiteS) {
    e = passo(e, dt); t += dt
    const P = { A: poses(vias, e, 'A', tiposPorTrem.A), B: poses(vias, e, 'B', tiposPorTrem.B) }
    for (const x of ['A', 'B']) for (const en of P[x].engates) {
      if (en.folgaCorpos < mins.mesmoTrem) { mins.mesmoTrem = en.folgaCorpos; onde.mesmoTrem = { t, trem: x, entre: en.entre } }
      mins.engateMax = Math.max(mins.engateMax, en.desalinho)
      if (en.folgaCorpos <= tolerancia) colisoes.push({ tipo: 'mesmo-trem', t, trem: x, entre: en.entre, folga: en.folgaCorpos })
    }
    for (const a of P.A.unidades) for (const b of P.B.unidades) {
      const dd = distanciaRetangulos(a.retangulo, b.retangulo)
      if (dd < mins.entreTrens) { mins.entreTrens = dd; onde.entreTrens = { t, unidades: [a.indice, b.indice], voltas: e.trens.map(q => q.voltas) } }
      if (dd <= tolerancia) colisoes.push({ tipo: 'entre-trens', t, unidades: [a.indice, b.indice], folga: dd, voltas: e.trens.map(q => q.voltas) })
    }
  }
  return { concluiu: e.trens.every(x => x.voltas >= voltas), voltas: e.trens.map(x => x.voltas), tempoS: t, minimos: mins, onde, colisoes }
}
