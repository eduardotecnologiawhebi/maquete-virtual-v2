// Aparelhos de mudança de via: dormentes longos sob as duas vias, contratrilhos no cruzamento e máquina de chave.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DIM, COR, geometriaLastro } from './via-3d.js'
const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const BITOLA = DIM.meiaBitola, SEPARA = 1.2 // até esta distância entre eixos os dormentes são comuns às duas vias
// ramal e principais: listas de pontos {x,y,z,tx,ty,tz} já prontas para construirVia3D (são marcadas no lugar)
export function prepararDesvio(ramal, ponta, principais) {
  const n = ramal.length, em = i => ponta ? ramal[n - 1 - i] : ramal[i], M = principais.flat(), pares = []
  for (let i = 0; i < Math.min(n, 90); i++) {
    const p = em(i); let q = null, m = 1e9; for (const k of M) { const d = (k.x - p.x) ** 2 + (k.z - p.z) ** 2; if (d < m) { m = d; q = k } }
    // distância lateral à via principal, no referencial dela
    const h = Math.hypot(q.tx, q.tz), sep = Math.abs(-(p.x - q.x) * q.tz / h + (p.z - q.z) * q.tx / h)
    if (i > 8 && sep > SEPARA) break
    pares.push({ p, q, sep, i })
  }
  for (const { p, q, sep } of pares) { p.dorm = false; q.dorm = false; p.baixa = .012 * (1 - suave(.9, 1.2, sep)); p.y = q.y + (p.y - q.y) * suave(.5, 1.2, sep) - .0035 * (1 - suave(.045, .085, sep)) }
  // um pouco antes da ponta os dormentes também são os do aparelho
  const p0 = pares[0]; if (p0) for (const k of M) { const d = Math.hypot(k.x - p0.p.x, k.z - p0.p.z); if (d < .3) k.dorm = false }
  return pares
}
export function lastroRamal(pontos, mat) {
  const m = new T.Mesh(geometriaLastro(pontos.map(p => ({ ...p, y: p.y - (p.baixa ?? 0) })), 0, pontos.length - 1), mat); m.receiveShadow = true; m.name = 'lastro-ramal'; m.geometry.computeBoundingSphere(); return m
}
export function construirDesvios(lista, matDorm) {
  const g = new T.Group(), dorm = [], aco = [], caixas = [], amarelo = [], o = new T.Object3D(), cx = (w, h, d, x, y, z, ry) => { const b = new T.BoxGeometry(w, h, d); b.rotateY(ry); b.translate(x, y, z); return b }
  let sem = 7; const r = () => ((sem = Math.imul(1664525, sem) + 1013904223 >>> 0) / 4294967296)
  for (const pares of lista) {
    if (pares.length < 6) continue
    const lado = (() => { const { p, q } = pares.at(-1), h = Math.hypot(q.tx, q.tz); return Math.sign(-(p.x - q.x) * q.tz / h + (p.z - q.z) * q.tx / h) || 1 })()
    pares.forEach(({ p, q, sep }) => {
      const h = Math.hypot(q.tx, q.tz), nx = -q.tz / h * lado, nz = q.tx / h * lado // da principal para o ramal
      const c = sep / 2, comp = 1.17 + sep + r() * .07
      o.position.set(q.x + nx * c, q.y + DIM.dormente.y, q.z + nz * c); o.rotation.set(0, Math.atan2(-nz, nx) + (r() - .5) * .02, 0); o.scale.set(comp, DIM.dormente.h, DIM.dormente.along); o.updateMatrix(); dorm.push([o.matrix.clone(), COR.dormentes[Math.floor(r() * COR.dormentes.length)]])
      void p
    })
    const cruza = pares.find(k => k.sep >= 2 * BITOLA)
    if (cruza) for (const [de, s] of [['q', -1], ['p', 1]]) for (let j = -2; j <= 2; j++) { // contratrilhos, do lado de dentro dos trilhos externos
      const k = pares[cruza.i + j] ; if (!k) continue; const a = k[de], h = Math.hypot(a.tx, a.tz), nx = -a.tz / h * lado, nz = a.tx / h * lado, l = s * (BITOLA - .075)
      aco.push(cx(.26, .05, .03, a.x + nx * l, a.y + .142, a.z + nz * l, Math.atan2(-a.tz, a.tx)))
    }
    { // máquina de chave ao lado da ponta das agulhas
      const k = pares[Math.min(3, pares.length - 1)].q, h = Math.hypot(k.tx, k.tz), nx = -k.tz / h * -lado, nz = k.tx / h * -lado, ry = Math.atan2(-k.tz, k.tx), em = (l, a = 0) => [k.x + nx * l + k.tx / h * a, k.z + nz * l + k.tz / h * a]
      let [x, z] = em(.86); caixas.push(cx(.34, .13, .2, x, k.y + .13, z, ry)); [x, z] = em(.82, .02); caixas.push(cx(.12, .05, .12, x, k.y + .215, z, ry)); [x, z] = em(.35); aco.push(cx(.035, .02, 1.0, x, k.y + .118, z, ry)); [x, z] = em(.86, -.24); aco.push(cx(.025, .42, .025, x, k.y + .3, z, ry)); amarelo.push(cx(.02, .13, .16, x, k.y + .47, z, ry))
    }
  }
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), matDorm, Math.max(1, dorm.length)), cor = new T.Color(); dorm.forEach(([mt, c], i) => { m.setMatrixAt(i, mt); m.setColorAt(i, cor.set(c)) }); m.count = dorm.length; m.receiveShadow = true; m.name = 'dormentes-desvio'; m.computeBoundingSphere(); g.add(m)
  const poe = (l, c, rough, met, nome) => { if (!l.length) return; const k = new T.Mesh(mergeGeometries(l), new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: met })); k.receiveShadow = true; k.name = nome; g.add(k) }
  poe(aco, 0x8f8a82, .4, .55, 'contratrilhos'); poe(caixas, 0x3c4246, .6, .3, 'maquinas'); poe(amarelo, 0xf0c22e, .6, 0, 'bandeirolas')
  return g
}
