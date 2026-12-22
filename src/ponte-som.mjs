// Som da cena "Dois trens na ponte": reaproveita railwayAudio (sound.js) e a buzina aprovada de main.js, com UM AudioContext criado só por gesto.
// Sem DOM: quem integra injeta `criarContexto` (new AudioContext), `railwayAudio` e as gravações (rodagem.mp3 e rodas.mp3, as mesmas do pacote).
//   const som = criarSomPonte({ criarContexto, railwayAudio, gravacoes:[rolling,wheelHits], aoFalhar, volumeInicial })
//   som.ativar()           (gesto: cria o contexto uma vez e o retoma)      som.alternar() → bool      som.volume(0–100)
//   som.buzinar(fonte)     som.soltar(fonte?)   som.soltarTudo()           (buzina sustentada; soltar sem fonte encerra qualquer uma)
//   som.quadro({ dtReal, pausado, oculto, dialogo, foco, sigmaM, kmh, epoca })  uma vez por quadro: rodagem e emendas pela distância REAL percorrida
// Distância: sigmaM é o percurso acumulado do trem em foco (metros, nunca volta a zero). O delta entre quadros vira unidades de 3 m e tempo de simulação
// já embutido na distância (o laço usa passo(dt·2)), então nada aqui multiplica a velocidade. A base é refeita (sem rajada) ao trocar de trem, reiniciar,
// pausar, ocultar a aba, abrir um diálogo ou quando o salto passa de SALTO_MAXIMO_M.
export const SALTO_MAXIMO_M = 24
export const BUZINA = Object.freeze({ tons: [277, 349, 415], ganho: 0.053, subida: 0.065, soltura: 0.28, minimo: 0.16 })
export function criarSomPonte({ criarContexto, railwayAudio, gravacoes, aoFalhar = () => {}, volumeInicial = 100 } = {}) {
  let ac = null, rails = null, audivel = false, voz = null, nivel = volumeInicial, base = null, ultimo = { on: null, kmh: -1 }
  const api = {
    get audivel() { return audivel }, get contextos() { return ac ? 1 : 0 }, get contexto() { return ac }, get tocando() { return !!voz },
    ativar() {
      if (!ac) {
        ac = criarContexto()
        rails = railwayAudio(ac, gravacoes, () => { audivel = false; ultimo = { on: null, kmh: -1 }; aoFalhar() })
        rails.volume(nivel)
      }
      try { ac.resume?.() } catch {}
      return true
    },
    alternar() { api.ativar(); audivel = !audivel; if (!audivel) api.soltarTudo(); ultimo = { on: null, kmh: -1 }; return audivel },
    volume(p) { nivel = Math.min(100, Math.max(0, Number(p) || 0)); rails?.volume(nivel) },
    buzinar(fonte) {
      if (voz) return false
      api.ativar()
      const now = ac.currentTime, env = ac.createGain(), filtro = ac.createBiquadFilter()
      filtro.frequency.value = 1450; filtro.Q.value = 0.5
      env.gain.setValueAtTime(0, now); env.gain.linearRampToValueAtTime(BUZINA.ganho, now + BUZINA.subida)
      env.connect(filtro).connect(ac.destination)
      const tons = BUZINA.tons.map(hz => {
        const o = ac.createOscillator(); o.type = 'sawtooth'
        o.frequency.setValueAtTime(hz * 0.97, now); o.frequency.linearRampToValueAtTime(hz, now + 0.07)
        o.connect(env); o.start(); return o
      })
      voz = { env, tons, now, fonte }
      return true
    },
    soltar(fonte) {
      if (!voz || (fonte !== undefined && fonte !== voz.fonte)) return false
      const { env, tons, now } = voz, at = Math.max(ac.currentTime, now + BUZINA.minimo)
      env.gain.setValueAtTime(BUZINA.ganho, at); env.gain.exponentialRampToValueAtTime(0.0001, at + BUZINA.soltura)
      tons.forEach(o => o.stop(at + BUZINA.soltura + 0.02)); voz = null
      return true
    },
    soltarTudo() { return api.soltar() },
    quadro({ dtReal = 0, pausado = false, oculto = false, dialogo = false, foco = 'A', sigmaM = 0, kmh = 0, epoca = 0 } = {}) {
      if (!rails) return
      const andando = !pausado && !oculto && !dialogo && kmh > 0.5
      const on = audivel && andando
      if (ultimo.on !== on || Math.abs(ultimo.kmh - kmh) > 0.25) { rails.set(on, kmh); ultimo = { on, kmh } }
      if (!andando || !(dtReal > 0)) { base = null; return }
      if (!base || base.foco !== foco || base.epoca !== epoca) { base = { foco, epoca, sigma: sigmaM }; return }
      const delta = sigmaM - base.sigma
      base.sigma = sigmaM
      if (!(delta > 0) || delta > SALTO_MAXIMO_M) return
      if (audivel) rails.pass(sigmaM / 3 - delta / 3, delta / 3, dtReal, kmh)
    }
  }
  return api
}
