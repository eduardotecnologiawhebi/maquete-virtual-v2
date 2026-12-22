// Serra das Pontes · lógica de som sem DOM. Reaproveita railwayAudio (sound.js) e a buzina da maquete.
// O contexto, as gravações e a buzina chegam por `fabrica`, então tudo é testável com objetos falsos.
//
// Regras:
//  • Contexto de áudio só é criado/retomado por ação do usuário (alternar, buzinar). quadro() nunca cria nada.
//  • Um único AudioContext. A rodagem do trem acompanhado e a do outro trem usam duas instâncias de railwayAudio
//    por PAPEL (foco / outro): alternar o foco A/B só troca qual trem alimenta cada papel; nada é recriado.
//  • Rodagem proporcional à velocidade efetiva (u/s × 10,8 = km/h); parada cessa gradualmente (ganho por velocidade).
//  • Emendas pela distância 3D acumulada de cada trem (unidade de cena = 3 m, como METRES_PER_UNIT da maquete).
//    A distância é acumulada (não volta a zero na virada da volta), então a emenda da costura da volta não rajada.
//  • Pausa, silêncio, aba oculta ou diálogo aberto: ganho mestre cai rápido e o contexto é suspenso depois da cauda.
import {loudness} from './sound.js'
import {BUZINA, iniciarBuzina} from './buzina.mjs'

export const KMH = 10.8
export const LIMITES = Object.freeze({
  paradoKmh: 0.35,        // abaixo disto a rodagem é cortada
  rampaKmh: 5,            // ganho da rodagem sobe de 0 a 1 entre 0,35 e 5 km/h
  maxDelta: 6,            // u por quadro: acima disso é salto (reinício, retorno de aba), sem emendas
  maxEmendas: 8,          // emendas por quadro e por trem
  alcanceOutro: 70,       // u: além disso o outro trem some do som
  suspenderMs: 900,       // espera até suspender o contexto depois do silêncio (cauda da buzina incluída)
  passoAtualizacao: 1 / 20,
  ponteFreq: 150, ponteGanho: 0.5
})
const lim = (v, a, b) => Math.min(b, Math.max(a, v))
const passo = (a, b, v) => { const t = lim((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const kmhDe = v => lim(+v || 0, 0, 1e3) * KMH
// Ganho da rodagem por velocidade efetiva: 0 parado, 1 acima de 5 km/h (a gravação já escala o nível com a velocidade).
export const ganhoRodagem = kmh => passo(LIMITES.paradoKmh, LIMITES.rampaKmh, kmh)
// Outro trem: atenuação suave com a distância 3D e abafamento (passa-baixas) cada vez maior.
export const ganhoDistancia = d => !(d >= 0) ? 0 : Math.pow(1 - passo(6, LIMITES.alcanceOutro, d), 1.6) * 0.75
export const filtroDistancia = d => 700 + 3300 * (1 - passo(4, LIMITES.alcanceOutro, +d || 0))
// Trecho da ponte: peça "ponte…" com |z| < 12,5 (mesmo critério do terreno).
export const sobreAPonte = (peca, z) => typeof peca === 'string' && peca.startsWith('ponte') && Math.abs(z) < 12.5

export function criarSom({fabrica, volume = 100, aoFalhar = () => {}, agendar = (f, ms) => setTimeout(f, ms), cancelar = id => clearTimeout(id)}) {
  let ac = null, rails = null, outro = null, nos = null, buzina = null, fonteBuzina = null
  let ativo = false, vol = Math.min(100, Math.max(0, Math.round(+volume) || 0))
  let pausado = false, oculto = false, dialogo = false, falhou = false
  let ult = [null, null], focoAnt = null, tAtual = 0, tuneEm = -1, rodandoAnt = null, suspender = null, suspenso = false
  const estado = {contextos: 0, emendas: [0, 0], ultimaRodagem: [0, 0]}

  function criarContexto() {
    if (ac || falhou) return !!ac
    try {
      ac = fabrica.contexto(); estado.contextos++
      const mestre = ac.createGain(), foco = ac.createGain(), vozOutro = ac.createGain(), ponte = ac.createGain(), res = ac.createBiquadFilter(), passaBaixa = ac.createBiquadFilter()
      mestre.gain.value = 0; foco.gain.value = 0; vozOutro.gain.value = 0; ponte.gain.value = 0
      res.type = 'bandpass'; res.frequency.value = LIMITES.ponteFreq; res.Q.value = 3.5
      passaBaixa.type = 'lowpass'; passaBaixa.frequency.value = 4000
      mestre.connect(ac.destination)
      foco.connect(mestre); foco.connect(res); res.connect(ponte); ponte.connect(mestre)
      vozOutro.connect(passaBaixa); passaBaixa.connect(mestre)
      rails = fabrica.trilhos(ac, falha, foco); outro = fabrica.trilhos(ac, falha, vozOutro)
      rails.volume(vol); outro.volume(vol)
      nos = {mestre, foco, vozOutro, ponte, res, passaBaixa}
      return true
    } catch { ac = null; falhou = true; falha(); return false }
  }
  function falha() { ativo = false; aoFalhar() }
  function retomar() { try { if (ac && (suspenso || ac.state === 'suspended')) { ac.resume?.(); suspenso = false } } catch {} }
  const rodando = () => ativo && !pausado && !oculto && !dialogo
  const alvo = (param, v, tau) => { try { param.setTargetAtTime(v, ac.currentTime, tau) } catch {} }

  function silenciar() {
    if (!nos) return
    alvo(nos.mestre.gain, 0, 0.04)
    rails.set(false, 0); outro.set(false, 0)
    if (suspender === null && !suspenso) suspender = agendar(() => {
      suspender = null
      if (!rodando() && !buzina) { try { ac.suspend?.() } catch {} suspenso = true }
    }, LIMITES.suspenderMs)
  }
  function ligar() {
    if (!nos) return
    if (suspender !== null) { cancelar(suspender); suspender = null }
    retomar()
    alvo(nos.mestre.gain, 1, 0.06)
  }
  // Reaplica o estado desejado. `forcar` ignora a limitação de frequência.
  function aplicar(forcar = false) {
    if (!ac) return
    const r = rodando()
    if (r !== rodandoAnt) { rodandoAnt = r; forcar = true; r ? ligar() : silenciar() }
    if (!r) return forcar
    return forcar
  }

  function soltarBuzina(fonte) {
    if (!buzina || (fonte !== undefined && fonte !== fonteBuzina)) return false
    const b = buzina; buzina = null; fonteBuzina = null; b.soltar(); return true
  }
  const api = {
    get ativo() { return ativo }, get porcento() { return vol }, get contexto() { return ac }, get buzinando() { return !!buzina },
    get suspenso() { return suspenso }, estado,
    // Ação do usuário (clique, toque ou teclado no botão): cria/retoma o contexto e liga ou desliga o som.
    alternar() {
      if (!ativo) { if (!criarContexto()) return false; ativo = true; retomar(); suspenso = false; rodandoAnt = null; ult = [null, null]; aplicar(true) }
      else { ativo = false; soltarBuzina(); aplicar(true) }
      return ativo
    },
    volume(p) { vol = Math.min(100, Math.max(0, Math.round(+p) || 0)); rails?.volume(vol); outro?.volume(vol); return vol },
    // Buzina: precisa de ação do usuário (pointerdown/teclado). Igual à maquete principal: toca mesmo sem o som ligado.
    buzinar(fonte) {
      if (buzina) return false
      if (!criarContexto()) return false
      retomar(); suspenso = false
      if (suspender !== null) { cancelar(suspender); suspender = null }
      try { buzina = iniciarBuzina(ac); fonteBuzina = fonte } catch { buzina = null; return false }
      return true
    },
    soltar(fonte) { return soltarBuzina(fonte) },
    soltarTudo() { return soltarBuzina() },
    pausar(v) { pausado = !!v; aplicar(true) },
    ocultar(v) { oculto = !!v; if (v) soltarBuzina(); aplicar(true) },
    dialogo(v) { dialogo = !!v; aplicar(true) },
    // Nova simulação: zera os acumuladores e corta o que estiver soando.
    reiniciar() { soltarBuzina(); ult = [null, null]; focoAnt = null; tuneEm = -1; rodandoAnt = null; if (ac) { rails.set(false, 0); outro.set(false, 0); aplicar(true) } },
    // Chamado em todo quadro visível. trens: [{d, v}] (distância 3D acumulada e velocidade em u/s).
    // foco: índice do trem acompanhado. distancia: 3D entre os dois trens. naPonte: [bool, bool].
    quadro({dt = 0, trens, foco = 0, distancia = Infinity, naPonte = [false, false], pausado: p, dialogo: dlg}) {
      if (p !== undefined && p !== pausado) pausado = !!p
      if (dlg !== undefined && dlg !== dialogo) dialogo = !!dlg
      if (focoAnt !== foco) { focoAnt = foco; ult = [null, null]; tuneEm = -1 } // troca de foco: sem delta fictício
      tAtual += dt
      const papeis = [foco, 1 - foco]
      const deltas = [0, 0]
      papeis.forEach((i, k) => {
        const t = trens[i]; if (!t) return
        const d = +t.d
        if (isFinite(d)) {
          const antes = ult[k] === null ? d : ult[k]
          const delta = d - antes
          deltas[k] = delta > 0 && delta <= LIMITES.maxDelta ? delta : 0
          ult[k] = d
        }
      })
      if (!ac) return
      aplicar()
      if (!rodando()) return
      const inst = [rails, outro], kmh = papeis.map(i => kmhDe(trens[i]?.v))
      for (let k = 0; k < 2; k++) {
        if (deltas[k] > 0 && kmh[k] > LIMITES.paradoKmh && (k === 0 || distancia < LIMITES.alcanceOutro)) {
          const antes = ult[k] - deltas[k]
          inst[k].pass(antes, deltas[k], dt, kmh[k]); estado.emendas[k]++
        }
      }
      if (tAtual - tuneEm >= LIMITES.passoAtualizacao || tuneEm < 0) {
        tuneEm = tAtual
        const falta = !(distancia < LIMITES.alcanceOutro)
        const on = [kmh[0] > LIMITES.paradoKmh, !falta && kmh[1] > LIMITES.paradoKmh]
        inst[0].set(on[0], kmh[0]); inst[1].set(on[1], kmh[1])
        const g0 = ganhoRodagem(kmh[0]), g1 = ganhoRodagem(kmh[1]) * ganhoDistancia(distancia)
        estado.ultimaRodagem = [g0, g1]
        alvo(nos.foco.gain, g0, 0.35); alvo(nos.vozOutro.gain, g1, 0.35)
        alvo(nos.passaBaixa.frequency, filtroDistancia(distancia), 0.2)
        alvo(nos.ponte.gain, naPonte[0] ? LIMITES.ponteGanho * g0 : 0, 0.25)
      }
    },
    // Descarte total (saída da rota, pagehide).
    encerrar() {
      soltarBuzina(); ativo = false
      if (suspender !== null) { cancelar(suspender); suspender = null }
      if (ac) { try { rails.set(false, 0); outro.set(false, 0) } catch {} try { ac.close?.() } catch {} }
      ac = null; rails = outro = nos = null; rodandoAnt = null
    }
  }
  // Reservado: expõe a curva de volume do sound.js sem recalcular em outro lugar.
  api.nivel = () => loudness(vol)
  return api
}
export {BUZINA}
