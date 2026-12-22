// Placas de via para a maquete: limite 20, limite 40, apito, pare. Só Three.js local, sem DOM, sem texturas.
// Poste na origem (eixo Y), face voltada para +X, de pé no chão (Y = 0). Largura (Z) até 0,65 e altura até 1,9 (unidades da cena;
// 1 unidade = 3 m, então são placas de brinquedo "de maquete", maiores que a escala real para ficarem legíveis).
// Letras e números são feitos de caixinhas (fonte geométrica 3×5) em UM InstancedMesh; tudo opaco, para continuar sólido
// na cabine (câmera 3), onde nada pode ficar transparente.
//
// criarPlaca(tipo) → THREE.Group com `userData = {tipo, texto, pixel, colunas, linhas}` e filhos:
//   poste, base, fundo (e `aro`/`moldura` conforme o tipo), glifos (InstancedMesh). No máximo 6 draw calls.
//   LEITURA: quem olha de +X para −X (câmera na frente) lê o texto da esquerda para a direita com Z decrescente.
import * as THREE from 'three'

export const TIPOS = ['limite20', 'limite40', 'apito', 'pare']
export const PLACA = Object.freeze({
  alturaPainel: 1.5, // centro do painel (Y)
  raio: 0.3, // meia largura do painel
  alturaTotalMax: 1.9,
  larguraMax: 0.65,
  espessura: 0.012
})

// fonte 3×5 (linhas de cima para baixo; 1 = caixa)
export const FONTE = Object.freeze({
  '0': ['111', '101', '101', '101', '111'], '2': ['111', '001', '111', '100', '111'], '4': ['101', '101', '111', '001', '001'],
  A: ['111', '101', '111', '101', '101'], P: ['111', '101', '111', '100', '100'], R: ['111', '101', '110', '101', '101'], E: ['111', '100', '111', '100', '111']
})

const CORES = { poste: 0x8a8f94, base: 0x6b7075, branco: 0xf4f1e8, vermelho: 0xc8261f, preto: 0x1b1b1d, azul: 0x1f5fa8, verso: 0x7d838a }
const DEFS = {
  limite20: { texto: '20', forma: 'disco', fundo: CORES.branco, aro: CORES.vermelho, glifo: CORES.preto, pixel: 0.05 },
  limite40: { texto: '40', forma: 'disco', fundo: CORES.branco, aro: CORES.vermelho, glifo: CORES.preto, pixel: 0.05 },
  apito: { texto: 'A', forma: 'quadro', fundo: CORES.azul, aro: CORES.branco, glifo: CORES.branco, pixel: 0.07 },
  pare: { texto: 'PARE', forma: 'octogono', fundo: CORES.vermelho, aro: CORES.branco, glifo: CORES.branco, pixel: 0.028 }
}

const cache = new Map()
const geo = (chave, f) => { if (!cache.has(chave)) cache.set(chave, f()); return cache.get(chave) }
// cilindro com o eixo ao longo de +X (a face aponta para +X); `giro` gira o polígono dentro do plano Y-Z
const disco = (raio, esp, seg, giro = 0) => geo(`d${raio}|${esp}|${seg}|${giro}`, () => { const g = new THREE.CylinderGeometry(raio, raio, esp, seg); g.rotateY(giro); g.rotateZ(-Math.PI / 2); return g })
const caixa = (x, y, z) => geo(`c${x}|${y}|${z}`, () => new THREE.BoxGeometry(x, y, z))
const unidade = () => geo('u', () => new THREE.BoxGeometry(1, 1, 1))
const mat = cor => new THREE.MeshStandardMaterial({ color: cor, roughness: 0.75, metalness: 0.05, flatShading: true })

export function criarPlaca(tipo) {
  const d = DEFS[tipo]
  if (!d) throw new RangeError(`tipo de placa desconhecido: ${String(tipo)} (use ${TIPOS.join(', ')})`)
  const g = new THREE.Group(); g.name = `placa-${tipo}`
  const cy = PLACA.alturaPainel, e = PLACA.espessura, r = PLACA.raio
  const add = (nome, geometria, cor, x, y, z = 0) => { const m = new THREE.Mesh(geometria, mat(cor)); m.name = nome; m.position.set(x, y, z); g.add(m); return m }

  add('poste', geo('poste', () => new THREE.CylinderGeometry(0.03, 0.03, cy, 10)), CORES.poste, 0, cy / 2)
  add('base', geo('base', () => new THREE.CylinderGeometry(0.09, 0.11, 0.06, 12)), CORES.base, 0, 0.03)
  // camadas (X): verso 0,04..0,05 · aro 0,05..0,062 · fundo 0,062..0,074 · glifos 0,074..0,086
  const x0 = 0.045
  let face // x da superfície do fundo
  if (d.forma === 'disco') {
    add('verso', disco(r, e, 28), CORES.verso, x0, cy)
    add('aro', disco(r - 0.004, e, 28), d.aro, x0 + e, cy)
    add('fundo', disco(r * 0.78, e, 28), d.fundo, x0 + 2 * e, cy)
    face = x0 + 2.5 * e
  } else if (d.forma === 'octogono') {
    const ro = r / Math.cos(Math.PI / 8) * 0.995 // largura entre lados = 2r
    add('verso', disco(ro, e, 8, Math.PI / 8), CORES.verso, x0, cy)
    add('aro', disco(ro - 0.004, e, 8, Math.PI / 8), d.aro, x0 + e, cy)
    add('fundo', disco((ro - 0.004) * 0.9, e, 8, Math.PI / 8), d.fundo, x0 + 2 * e, cy)
    face = x0 + 2.5 * e
  } else {
    add('verso', caixa(e, 2 * r, 2 * r), CORES.verso, x0, cy)
    add('moldura', caixa(e, 2 * r - 0.008, 2 * r - 0.008), d.aro, x0 + e, cy)
    add('fundo', caixa(e, 2 * r * 0.84, 2 * r * 0.84), d.fundo, x0 + 2 * e, cy)
    face = x0 + 2.5 * e
  }
  // glifos
  const letras = [...d.texto], p = d.pixel, colunas = letras.length * 4 - 1, linhas = 5
  const cel = []
  letras.forEach((ch, k) => FONTE[ch].forEach((linha, i) => [...linha].forEach((b, j) => { if (b === '1') cel.push([k * 4 + j, i]) })))
  const im = new THREE.InstancedMesh(unidade(), mat(d.glifo), cel.length); im.name = 'glifos'
  const o = new THREE.Object3D(), z0 = (colunas * p) / 2 - p / 2, y0 = cy + (linhas * p) / 2 - p / 2
  cel.forEach(([c, l], n) => {
    o.position.set(face + e / 2, y0 - l * p, z0 - c * p) // colunas crescem para −Z: leitura da esquerda para a direita vista de +X
    o.scale.set(e, p * 0.98, p * 0.98); o.updateMatrix(); im.setMatrixAt(n, o.matrix)
  })
  im.instanceMatrix.needsUpdate = true
  g.add(im)
  g.userData = { tipo, texto: d.texto, pixel: p, colunas, linhas, pixels: cel.length }
  return g
}
