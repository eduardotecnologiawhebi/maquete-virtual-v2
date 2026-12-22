// Buzina da maquete (mesma síntese de src/main.js: três serras 277/349/415 Hz, envelope e filtro 1450 Hz).
// Não depende do DOM. Devolve uma voz que pode ser solta uma única vez e descarta todos os nós ao terminar.
export const BUZINA = Object.freeze({tons: [277, 349, 415], ganho: 0.053, filtro: 1450, ataque: 0.065, minimo: 0.16, cauda: 0.28})
export function iniciarBuzina(ac, destino = ac.destination) {
  const env = ac.createGain(), filtro = ac.createBiquadFilter(), agora = ac.currentTime
  filtro.frequency.value = BUZINA.filtro; filtro.Q.value = 0.5
  env.gain.setValueAtTime(0, agora); env.gain.linearRampToValueAtTime(BUZINA.ganho, agora + BUZINA.ataque)
  env.connect(filtro).connect(destino)
  const tons = BUZINA.tons.map(hz => {
    const o = ac.createOscillator()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.97, agora); o.frequency.linearRampToValueAtTime(hz, agora + 0.07)
    o.connect(env); o.start(); return o
  })
  let solta = false
  return {
    get solta() { return solta },
    soltar() {
      if (solta) return
      solta = true
      const em = Math.max(ac.currentTime, agora + BUZINA.minimo)
      env.gain.setValueAtTime(BUZINA.ganho, em)
      env.gain.exponentialRampToValueAtTime(0.0001, em + BUZINA.cauda)
      tons.forEach((o, i) => {
        o.stop(em + BUZINA.cauda + 0.02)
        o.onended = () => { try { o.disconnect() } catch {} if (i === tons.length - 1) { try { env.disconnect(); filtro.disconnect() } catch {} } }
      })
    },
    // corte imediato (pagehide/encerramento): sem cauda
    cortar() {
      if (solta) return
      solta = true
      try { env.gain.cancelScheduledValues(ac.currentTime); env.gain.setValueAtTime(0, ac.currentTime) } catch {}
      tons.forEach(o => { try { o.stop() } catch {} try { o.disconnect() } catch {} })
      try { env.disconnect(); filtro.disconnect() } catch {}
    }
  }
}
