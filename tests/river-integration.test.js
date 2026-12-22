import test from 'node:test'
import assert from 'node:assert/strict'
import {decode,encode} from '../src/storage.js'
import {rivers} from '../src/river-examples.js'
import {editHistory} from '../src/history.js'
import {montarTravessia} from '../src/travessia.mjs'
for(const example of rivers)test(example.nome+' preserva pontes e composição',()=>{
  const s=decode(example.codigo)
  assert.equal(encode(s),example.codigo)
  if(!s.river)return
  const crossing=montarTravessia(s.track,s.river,true)
  crossing.atualizar(.1)
  crossing.liberar()
  const h=editHistory()
  h.record(s)
  s.river=null
  assert.equal(decode(encode(s)).river,null)
  h.undo(s)
  assert.equal(encode(s),example.codigo)
  h.redo(s)
  assert.equal(s.river,null)
})
