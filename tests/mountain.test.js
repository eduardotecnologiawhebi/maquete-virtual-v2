import test from 'node:test'
import assert from 'node:assert/strict'
import {locations} from '../src/tunnel-editor.js'
import {mountainAt,setMountain} from '../src/mountain.js'
import {boards} from '../src/maps.js'
import {original,makeTrack,presetsFor} from '../src/track.js'
import {encode,decode} from '../src/storage.js'
import {blocked,conflict,relocate,resizeIssue} from '../src/layout.js'
import {addSiding} from '../src/siding.js'
import {placements,shift} from '../src/placement.js'
import {resumirMaquete} from '../src/lista-loja.mjs'

const sample=decode('AgACCgIB')
const spot={index:2,tick:56}
const large=boards[2]
test('As retas dos nove modelos aceitam o túnel e preservam o trajeto',()=>{
  for(const board of boards)for(const [,points] of presetsFor(board)){
    const base=makeTrack(points,board),all=locations(base,[])
    assert.ok(all.length)
    for(const pos of [all[0],all.at(-1)]){
      const t=setMountain(base,pos.tunnel)
      assert.equal(t.route,base.route)
      assert.equal(t.length,base.length)
      assert.equal(setMountain(t,null),base)
      const copy=decode(encode({...sample,track:t}))
      assert.equal(copy.track.tunnel.tick,t.tunnel.tick)
      assert.equal(copy.track.tunnel.index,t.tunnel.index)
      assert.equal(copy.divert,false)
    }
  }
})
test('Túnel e desvio rejeitam sobreposição nas duas ordens de instalação',()=>{
  const t=setMountain(original,spot)
  const first=addSiding(original,2,1,[14,94])
  assert.equal(addSiding(t,2,1,[14,94]),null)
  assert.equal(setMountain(first,spot),null)
  assert.equal(mountainAt(original,2,12),null)
  assert.equal(mountainAt(original,2,90),null)
  assert.equal(mountainAt(original,2,29.5),null)
  for(const s of placements(t)){
    assert.equal(s.siding.index,0)
    assert.equal(s.base.tunnel,t.tunnel)
    assert.equal(shift(s,'move',1).tunnel,t.tunnel)
  }
  const long=makeTrack(presetsFor(large)[0][1],large)
  const both=setMountain(addSiding(long,0,1,[2,76]),{index:0,tick:200})
  assert.ok(both)
  assert.equal(shift(both,'move',120),null)
})
test('A área ocupada bloqueia peças e oferece reposicionamento sem descarte',()=>{
  const items=[[2,0,-6,0],[0,0,0,0]]
  const t=setMountain(original,spot)
  assert.deepEqual(blocked(items,original),[])
  assert.deepEqual(blocked(items,t),[0])
  assert.match(conflict(items[0],[],-1,t),/túnel/)
  const moved=relocate(items,t,[0])
  assert.equal(moved.length,items.length)
  assert.deepEqual(blocked(moved,t),[])
  assert.deepEqual(moved[1],items[1])
  assert.deepEqual(locations(original,items).find(p=>p.tunnel.index===2&&p.tunnel.tick===56).hits,[0])
  const summary=resumirMaquete({...sample,items:moved,track:t})
  assert.ok(summary.some(group=>group.linhas.some(l=>l.nome.includes('Túnel'))))
})
test('Diagonal, mudança de mapa e numeração do trecho respeitam os limites do morro',()=>{
  const diagonal=makeTrack([[39,22],[-42,8],[-37,-24],[45,-10]],large)
  const t=setMountain(diagonal,{index:0,tick:100}).tunnel
  assert.ok(t.w>6&&t.h>4)
  assert.ok(t.overlaps(t.x,t.z))
  assert.equal(t.overlaps(t.x+10,t.z),false)
  const pts=[[23,13],[-23,13],[-23,-13],[23,-13]]
  const track=setMountain(makeTrack(pts,large),spot)
  assert.match(resizeIssue({items:[],track},boards[0]),/túnel/)
  assert.equal(setMountain(makeTrack(pts),track.tunnel),null)
  const more=pts.slice();more.splice(1,0,[0,13])
  assert.equal(setMountain(makeTrack(more,large),track.tunnel).tunnel.index,3)
})
test('Formato 7 transporta os três tipos de via e rejeita posições impossíveis',()=>{
  for(const base of [original,addSiding(original,0,-1),addSiding(original,0,1,[17,95])]){
    const track=setMountain(base,spot),divert=!!track.siding
    const code=encode({...sample,track,divert}),copy=decode(code)
    assert.equal(encode(copy),code)
    assert.equal(copy.divert,divert)
    assert.deepEqual(copy.track.siding?.range,base.siding?.range)
    assert.equal(encode({...sample,track:setMountain(track,null),divert}),encode({...sample,track:base,divert}))
    for(const [i,n] of [[8,250],[9,0],[10,20],[11,3]]){
      const bytes=Buffer.from(code,'base64url')
      bytes[i]=n
      assert.throws(()=>decode(bytes.toString('base64url')))
    }
  }
})
test('O maior código com túnel e desvio cabe mesmo com 40 pontos e 240 peças',()=>{
  const pts=[[-50,-26]]
  for(let i=0;i<8;i++)pts.push([50,-26+i*6])
  for(let i=0;i<23;i++)pts.push([i?50-4*i-2:50,26])
  for(let i=0;i<8;i++)pts.push([-50,26-6*i])
  const track=setMountain(addSiding(makeTrack(pts,large),0,1,[4,80]),{index:0,tick:260})
  const items=Array.from({length:240},(_,i)=>[0,i%20*4-38,Math.floor(i/20)*3-16,0])
  const code=encode({...sample,track,items})
  assert.equal(code.length,1410)
  assert.equal(encode(decode(code)),code)
})
