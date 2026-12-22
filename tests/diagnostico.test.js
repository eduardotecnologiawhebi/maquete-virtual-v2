import test from 'node:test'
import assert from 'node:assert/strict'
import {buscaLocal} from '../src/diagnostico.mjs'
test('as opções de diagnóstico só funcionam em loopback',()=>{
  const query='?medir=1&original=1&hora=noite&camera=cauda'
  for(const host of ['localhost','127.0.0.1','[::1]'])assert.equal(buscaLocal(new URL('http://'+host+':4173/'+query)),query)
  for(const host of ['cordeiros-maquete-virtual.pages.dev','localhost.example.org','127.0.0.1.example.org'])assert.equal(buscaLocal(new URL('https://'+host+'/'+query)),'')
})
