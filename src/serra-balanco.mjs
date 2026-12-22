// Serra das Pontes · balanço lateral dos vagões. Aplica a mesma suspensão de balanco.mjs usada por view.js e bridge.js
// (userData.suspensao, que gira o pivô da carroceria sobre os truques). Sem three: roda em Node nos testes.
// Regras: um passo por vagão e por quadro, com o MESMO dt que moveu os trens; locomotivas não balançam (como nos outros mapas);
// pausa ou dt 0 não chama a suspensão (o estado fica congelado, sem impulso na retomada); reinício e saltos limpam o estado.
export function criarBalancoSerra(grupos) {
  let gen = 0
  return {
    // grupos: [[locomotiva, vagão, ...], ...]. dt em segundos de simulação. Retorna o número de vagões atualizados.
    atualizar(dt) {
      if (!(dt > 0)) return 0
      let n = 0
      for (const cars of grupos) for (let j = 1; j < cars.length; j++) {
        const m = cars[j].userData.suspensao
        if (!m) continue
        m.passo(cars[j].position, cars[j].rotation.y, dt); n++
      }
      gen++
      return n
    },
    // reinício, troca de rota, teletransporte: zera o estado e a rolagem de todos os vagões
    limpar() { for (const cars of grupos) for (let j = 1; j < cars.length; j++) cars[j].userData.suspensao?.limpar() },
    get quadros() { return gen }
  }
}
