import test from 'node:test'
import assert from 'node:assert/strict'
import {gallery} from '../src/gallery.js'
import {exemplos} from '../src/exemplos.mjs'
import {decode,encode} from '../src/storage.js'
import {conflict,blocked} from '../src/layout.js'
const html=gallery()
for(const [i,e] of exemplos.entries())test('Galeria • '+e.nome,()=>{
  const state=decode(e.codigo),{track,items}=state
  assert.equal(encode(state),e.codigo)
  assert.equal(track.board.id,i)
  assert.deepEqual(blocked(items,track),[])
  items.forEach((item,j)=>assert.equal(conflict(item,items,j,track),''))
  assert.ok(html.includes('href="#m='+e.codigo+'"'))
  if(i===1)assert.ok(track.siding.range)
})

test('a galeria navega na mesma aba, incluindo trajetos com dois trens',()=>{
  assert.doesNotMatch(html,/target="_blank"|outra aba/)
  for(const hash of ['#blocos','#encontro','#serra','#serra-das-pontes','#ponte'])assert.equal(html.split('href="'+hash+'"').length,2,hash)
})
