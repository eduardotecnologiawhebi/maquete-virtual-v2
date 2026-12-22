// Travessia completa de um rio: ponte(s) + água + prolongamento até a borda do chão, pronta para entrar na cena. Só 'three'; sem WebGL, DOM ou rede.
// montarTravessia(track, candidato, leve = false) → { grupo, atualizar(dt), liberar(), info }
//
// COMPOSIÇÃO (tudo no mundo, Y = 0 no chão, trilhos em Y 0,18)
//   grupo 'travessia'
//     ├─ 'rio'           criarRio() de agua.js, centrado no MEIO do par de pontes (ou na ponte, se só há uma), girado `angulo`
//     ├─ 'prolongamento' água e margens estáticas de |z local| 40 até a borda do chão (recorte.prolongamentoDaAgua), uma por lado
//     └─ 'ponte-0' (e 'ponte-1') criarPonte() de ponte.js em (x, 0, z), rotation.y = anguloDaPonte(yaw do trilho)
//   O rio é centrado no meio do par porque as duas travessias podem ficar a mais de 40 uma da outra (mesa Grande: até 62); com o
//   centro no meio, as duas ficam dentro de |z local| ≤ 40 em qualquer mapa.
// LARGURA: a faixa de água mede 12 (X local ±6) = comprimento da ponte; é conferido e recusado se o candidato disser outra coisa.
// ALTURA: topo do tabuleiro −0,01; os trilhos de land.js ficam em Y 0,18 (cabeça do trilho 0,1765, dormente 0,043–0,109, brita 0,003–0,061).
//   A ponte já foi desenhada para esses trilhos: NENHUM ajuste de altura (`info.ajusteY = 0`).
// ROTAÇÃO: sempre a do trilho naquele ponto (track.route(s) → yaw) e não a do candidato: se divergirem mais de 1e-3, recusa.
// LIMITES DO MAPA: o chão tem lado 150·scale e a água nunca passa da borda: cada prolongamento termina exatamente nela.
//   O rio nunca sai do chão (a borda fica a ≥ 49·scale do centro) e o rio de agua.js cobre só ±40; o resto é o prolongamento.
// ATUALIZAR(dt): avança o relógio da água e da espuma em segundos (dt ≥ 0; NaN/negativo são ignorados). Modo leve: sem pedras, plantas e
//   espuma, e a malha de ondas só é reescrita a cada 1/12 s.
// LIBERAR(): descarta tudo o que a travessia criou (geometrias, materiais, instâncias do rio e do prolongamento) e tira o grupo da cena.
//   NÃO descarta a geometria e o material compartilhados de ponte.js (outras travessias e a página da ponte os usam): só o InstancedMesh.
//   Pode ser chamado várias vezes. Depois de liberar, atualizar() não faz nada.
//
// PARTES DOS TRILHOS ORIGINAIS A OCULTAR (land.js, dentro de |u| ≤ 6, u ao longo do trilho): NENHUMA é obrigatória.
//   dormentes (topo 0,109) e trilhos (0,18) assentam na ponte, 0,05 acima do lastro dela; a brita (0,003 a 0,061) cobre o lastro (−0,01)
//   por 1,77 de largura, dentro dos 2,2 do lastro, então também serve de leito da ponte. As juntas de trilho idem.
//   O que PRECISA sumir ali é só o chão (leito/recortar.mjs) e a grama (vegetacao/filtrar.mjs). `info.trilhos` lista, por ponte, o
//   intervalo de percurso e a contagem de dormentes e juntas cobertos, para a interface conferir.
import * as THREE from 'three'
import { criarPonte, PONTE } from './ponte.js'
import { criarRio, RIO, bordaX, alturaMargem } from './agua.js'
import { prolongamentoDaAgua, anguloDaPonte, TERRENO } from './recorte.js'

export const TRAVESSIA = Object.freeze({ passoLeve: 1 / 12, yTrilho: 0.18, yTopoTabuleiro: PONTE.topoTabuleiro, dormenteCada: 0.25 })
const COR_AGUA = 0x378ca5
const lama = new THREE.Color(0x66563f), terra = new THREE.Color(0x799143)

const baseDe = t => t.base || t
function validar(track, candidato) {
  if (!track || typeof track.route !== 'function' || !track.board || !Number.isFinite(track.board.scale)) throw new TypeError('track inválido')
  if (!candidato || candidato.ok === false || !Array.isArray(candidato.pontes) || !candidato.pontes.length) throw new TypeError('candidato inválido: use um resultado aceito de encaixe.mjs')
  if (candidato.comprimento !== undefined && Math.abs(candidato.comprimento - PONTE.comprimento) > 1e-9) throw new RangeError(`a ponte mede ${PONTE.comprimento}, o candidato pede ${candidato.comprimento}`)
  if (candidato.pontes.length > 2) throw new RangeError('no máximo duas pontes')
}

// Margens do prolongamento: mesma curva de agua.js nas bordas (continuidade com o rio em |z| = 40).
function geometriaProlongamento(sinal, comprimento) {
  const z0 = sinal * RIO.meiaLength, z1 = sinal * (RIO.meiaLength + comprimento)
  const pos = [], cor = [], idx = []
  // água: 12 × comprimento, Y −2,5
  const agua = new THREE.PlaneGeometry(2 * RIO.meiaLargura, comprimento, 1, 1)
  agua.rotateX(-Math.PI / 2); agua.translate(0, RIO.superficie, (z0 + z1) / 2)
  // margens: 5 colunas como em agua.js, só nas duas pontas da faixa (z0 e z1)
  const COLS = [0, 0.3, 0.6, 1]
  for (const lado of [-1, 1]) {
    const base = pos.length / 3
    for (const z of [z0, z1]) {
      const e = bordaX(z, lado)
      for (const u of COLS) {
        const x = lado * (e + (RIO.meiaLargura - e) * u)
        pos.push(x, Math.min(alturaMargem(x, z, lado), RIO.topoMargem), z)
        const c = lama.clone().lerp(terra, Math.min(1, Math.max(0, (u - 0.1) / 0.6))); cor.push(c.r, c.g, c.b)
      }
    }
    const w = COLS.length
    for (let k = 0; k < w - 1; k++) {
      const a = base + k, b = base + w + k, c = a + 1, d = b + 1
      if ((lado > 0) === (sinal > 0)) idx.push(a, c, b, c, d, b); else idx.push(a, b, c, c, b, d)
    }
  }
  const margens = new THREE.BufferGeometry()
  margens.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); margens.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3)); margens.setIndex(idx)
  margens.computeVertexNormals()
  return { agua, margens }
}

export function montarTravessia(track, candidato, leve = false) {
  validar(track, candidato)
  const base = baseDe(track), board = track.board
  const pontes = candidato.pontes
  // centro do rio: meio do par (os dois centros estão sobre o eixo do rio)
  const cx = pontes.reduce((s, p) => s + p.x, 0) / pontes.length, cz = pontes.reduce((s, p) => s + p.z, 0) / pontes.length
  // rotação = a do trilho
  const yawDe = p => {
    if (!Number.isFinite(p.s)) return p.yaw
    const [rx, rz, ry] = base.route(p.s)
    if (Math.hypot(rx - p.x, rz - p.z) > 1e-3) throw new RangeError(`a ponte em (${p.x}, ${p.z}) não está sobre o trilho (a ${Math.hypot(rx - p.x, rz - p.z).toFixed(3)})`)
    if (Number.isFinite(p.yaw) && Math.abs(Math.atan2(Math.sin(ry - p.yaw), Math.cos(ry - p.yaw))) > 1e-3) throw new RangeError('o yaw do candidato difere do trilho')
    return ry
  }
  const yaws = pontes.map(yawDe)
  const angulo = anguloDaPonte(yaws[0])

  const grupo = new THREE.Group(); grupo.name = 'travessia'
  const rio = criarRio()
  rio.grupo.position.set(cx, 0, cz); rio.grupo.rotation.y = angulo
  if (leve) for (const nome of ['pedras', 'vegetacao', 'espuma']) { const g = rio.grupo.getObjectByName(nome); if (g) { rio.grupo.remove(g); disposeArvore(g) } }
  grupo.add(rio.grupo)

  const pro = prolongamentoDaAgua(board, [cx, cz], angulo)
  const prolong = new THREE.Group(); prolong.name = 'prolongamento'
  const matAgua = new THREE.MeshStandardMaterial({ color: COR_AGUA, roughness: 0.35, metalness: 0.05, flatShading: true })
  const matMargem = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true })
  for (const lado of [pro.menos, pro.mais]) {
    if (lado.comprimento <= 1e-6) continue
    const { agua, margens } = geometriaProlongamento(lado.sinal, lado.comprimento)
    const a = new THREE.Mesh(agua, matAgua), m = new THREE.Mesh(margens, matMargem)
    a.name = m.name = lado.sinal > 0 ? 'prolongamento-mais' : 'prolongamento-menos'; m.name += '-margens'; a.receiveShadow = m.receiveShadow = true
    prolong.add(a, m)
  }
  prolong.position.set(cx, 0, cz); prolong.rotation.y = angulo
  grupo.add(prolong)

  const objPontes = pontes.map((p, i) => {
    const g = criarPonte(); g.name = `ponte-${i}`
    g.position.set(p.x, 0, p.z); g.rotation.y = anguloDaPonte(yaws[i])
    g.traverse(o => { o.userData.compartilhado = true }) // geometria e material vêm de ponte.js
    grupo.add(g)
    return g
  })

  // trilhos de land.js cobertos por cada ponte (só para conferência)
  const trilhos = pontes.map((p, i) => {
    const total = base.length, n = Math.round(total / TRAVESSIA.dormenteCada), cada = total / n
    const ini = (p.s ?? 0) - PONTE.comprimento / 2, fim = (p.s ?? 0) + PONTE.comprimento / 2
    const covered = (a, b, passo) => Math.max(0, Math.floor(b / passo) - Math.ceil(a / passo) + 1)
    return { ponte: i, percurso: [ini, fim], dormentes: covered(ini, fim, cada), juntas: covered(ini, fim, base.spacing || Infinity), ocultar: false, motivo: 'assenta na ponte: topo do tabuleiro −0,01, base do dormente 0,043' }
  })

  let t = 0, acum = 0, liberado = false
  const passoLeve = TRAVESSIA.passoLeve
  function atualizar(dt) {
    if (liberado || !Number.isFinite(dt) || dt < 0) return
    t += dt
    if (leve) { acum += dt; if (acum < passoLeve) return; acum %= passoLeve }
    rio.atualizar(t)
  }
  function liberar() {
    if (liberado) return
    liberado = true
    grupo.removeFromParent()
    disposeArvore(grupo)
  }
  const info = {
    centroDoRio: [cx, cz], angulo, leve: !!leve, ajusteY: 0, larguraFaixa: 2 * RIO.meiaLargura, yTrilho: TRAVESSIA.yTrilho,
    pontes: pontes.map((p, i) => ({ x: p.x, z: p.z, rotacaoY: anguloDaPonte(yaws[i]) })),
    prolongamento: { menos: pro.menos.comprimento, mais: pro.mais.comprimento, bordaVisual: pro.bordaVisual },
    trilhos, ocultar: { obrigatorio: [], opcional: [], observacao: 'Nenhuma parte dos trilhos de land.js precisa ser ocultada; recorte o chão (leito) e filtre a grama (vegetação).' }
  }
  void objPontes
  const definirHora = h => rio.definirHora(h)
  return { grupo, atualizar, liberar, info, definirHora }
}

// Libera geometrias/materiais próprios; para o que veio de ponte.js, só as instâncias.
function disposeArvore(raiz) {
  raiz.traverse(o => {
    if (o.isInstancedMesh) o.dispose()
    if (o.userData.compartilhado) return
    if (o.geometry) o.geometry.dispose()
    const m = o.material
    if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.dispose())
  })
}
