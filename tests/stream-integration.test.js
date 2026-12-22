import test from 'node:test'
import assert from 'node:assert/strict'
import {rivers} from '../src/river-examples.js'
import {encode,decode} from '../src/storage.js'
import {gerarPrevia,ajustar} from '../src/previa.mjs'
import {conflict} from '../src/layout.js'
import {faixa} from '../src/faixa.mjs'
import {pecaToca} from '../src/ocupacao.mjs'
import {montarRiacho} from '../src/curta.mjs'
test('Casa na faixa recuperada permanece ao compartilhar e reabrir',()=>{
 const s=decode(rivers[0].codigo), house=[2,-6,-6.6,0]
 const p=gerarPrevia(s.track,s.items,s.river,{largura:5,curva:1,semente:1})
 assert.ok(faixa(s.river).sobrepoe(-6,-6.6,1.3,1.05))
 assert.ok(!conflict(house,s.items,-1,s.track))
 assert.equal(pecaToca(p.curso,house),false)
 s.items.push(house)
 assert.throws(()=>decode(encode(s)))
 s.river.config={largura:5,curva:1,semente:1}
 const copy=decode(encode(s))
 assert.deepEqual(copy.items.at(-1),house)
 assert.deepEqual(copy.river.curso.amostras,p.curso.amostras)
 copy.items.push([2,copy.river.x,copy.river.z,0])
 assert.throws(()=>decode(encode(copy)))
})
test('Desenho muda dentro do intervalo de salvamento e abre em ambos os perfis',()=>{
 const s=decode(rivers.find(r=>r.riacho).codigo)
 const config=ajustar({...s.river.config,semente:255},{tipo:'proxima-semente'})
 assert.equal(config.semente,0)
 s.river.config=config
 const d=decode(encode(s))
 for(const leve of [true,false]){
   const m=montarRiacho(d.track,d.river.curso,leve)
   m.atualizar(.1)
   m.liberar()
 }
})
