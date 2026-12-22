// Resumo ilustrativo das peças da maquete, agrupado por categoria da loja.
// JavaScript puro: sem DOM, rede, armazenamento nem imports do simulador.
// Não gera HTML, não estima preço, estoque ou compatibilidade e não altera a entrada.

import {PECAS} from './pecas.mjs'
import {VAGOES_V2} from './composicao.mjs'
// Cópia dos nomes de `engines` (src/models.js): [modelo, ferrovia, número].
const LOCOMOTIVAS = [
  ['EMD SD40-2', 'Grand Trunk', '5933'],
  ['GE U28CG', 'Santa Fe', '351'],
  ['GE C39-8', 'Norfolk Southern', '8209'],
  ['EMD FT', 'Rio Grande', '546'],
  ['EMD SW1200', 'Missouri Kansas Texas', '3']
]
// Ordem e títulos dos grupos (os mesmos do menu "Ver na Cordeiro’s").
const TITULOS = {
  'locomotivas-importadas': 'Locomotivas importadas',
  'locomotivas-frateschi': 'Locomotivas Frateschi',
  'vagoes-e-carros-americanos': 'Vagões e carros americanos',
  'vagoes-e-carros-frateschi': 'Vagões e carros Frateschi',
  'trilhos-e-acessorios': 'Trilhos e acessórios',
  'construcoes-prontas': 'Construções prontas',
  'vegetacoes-e-britas': 'Vegetações e britas',
  'construcoes-em-kits': 'Construções em kits',
  'acessorios-e-ornamentos': 'Acessórios e ornamentos',
  'sinaleiros-postes-e-outros-ho': 'Sinaleiros, postes e outros'
}
const ORDEM = Object.keys(TITULOS)
export const CATEGORIAS = Object.freeze(TITULOS)

const inteiro = (valor, min, max) => {
  const n = Math.floor(Number(valor))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min
}

export function resumirMaquete({ engine, cars, types, items, track } = {}) {
  const grupos = new Map() // chave: slug ou null
  const adicionar = (slug, nome, quantidade) => {
    if (!(quantidade > 0)) return
    if (!grupos.has(slug)) grupos.set(slug, new Map())
    const linhas = grupos.get(slug)
    linhas.set(nome, (linhas.get(nome) || 0) + quantidade)
  }

  const indice = Number.isInteger(engine) ? engine : -1
  if (indice >= 0 && indice < LOCOMOTIVAS.length) {
    const [modelo, ferrovia, numero] = LOCOMOTIVAS[indice]
    const slug = 'locomotivas-importadas'
    adicionar(slug, `${modelo} · ${ferrovia} ${numero} (modelo ilustrativo)`, 1)
  }

  const labels={carga:'Vagão de carga',tanque:'Vagão tanque',passageiros:'Carro de passageiros',...VAGOES_V2}
  for(let i=0;i<inteiro(cars,0,8);i++)adicionar('vagoes-e-carros-americanos',labels[types?.[i]]||labels.carga,1)

  adicionar('trilhos-e-acessorios', 'Circuito virtual', 1)
  if (track && track.siding) adicionar('trilhos-e-acessorios', 'Desvio virtual', 1)

  if (track?.tunnel) adicionar('construcoes-prontas', 'Túnel com montanha (virtual)', 1)

  const contagem = new Array(PECAS.length).fill(0)
  for (const item of Array.isArray(items) ? items : []) {
    const tipo = Array.isArray(item) ? item[0] : undefined
    if (Number.isInteger(tipo) && tipo >= 0 && tipo < PECAS.length) contagem[tipo]++
  }
  contagem.forEach((quantidade, tipo) => adicionar(PECAS[tipo].slug, PECAS[tipo].nome, quantidade))

  const saida = []
  for (const slug of ORDEM) {
    if (!grupos.has(slug)) continue
    saida.push({ titulo: TITULOS[slug], slug, linhas: [...grupos.get(slug)].map(([nome, quantidade]) => ({ nome, quantidade })) })
  }
  return saida
}
