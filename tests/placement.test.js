import test from 'node:test'
import assert from 'node:assert/strict'
import {original,makeTrack,presetsFor} from '../src/track.js'
import {boards} from '../src/maps.js'
import {addSiding,refit,ticks,minSpan,changeLine,startPosition} from '../src/siding.js'
import {placement,placements,shift,dragTo,handleAt,resizeSpan,sameSiding} from '../src/placement.js'
import {encode,decode} from '../src/storage.js'
import {editHistory} from '../src/history.js'
import {blocked,relocate} from '../src/layout.js'

const sample=decode('AgACCgIB')
const range=t=>placement(t).range
const midpoint=({siding:s})=>s.at(s.length/2)
const large=boards[2]
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6)
test('Deslocar até cada limite conserva o comprimento nos nove modelos',()=>{
  for(const board of boards)for(const [,points] of presetsFor(board)){
    const choices=placements(makeTrack(points,board))
    assert.ok(choices.length)
    for(const t of choices){
      const {limits:{lo,hi},range:[a,b]}=placement(t)
      for(const sign of [-1,1]){
        const target=shift(t,'move',sign*1000)
        if(!target)continue // margin valid, but the neighbouring rail can block that end
        const [from,to]=range(target)
        assert.equal(to-from,b-a)
        assert.equal(sign<0?from:to,sign<0?lo:hi)
        close(t.siding.length,target.siding.length)
        assert.equal(shift(target,'move',sign),target)
        for(const dir of [1,-1])for(const active of [true,false]){
          const d=startPosition(target,active,5,dir)
          assert.equal(changeLine(target,d,5,active,!active).active,!active)
          const s=target.siding
          assert.equal(changeLine(target,s.start+1,5,active,!active).active,active)
        }
      }
    }
  }
})
test('Arraste diagonal projeta o gesto sobre a reta e separa as alças',()=>{
  const base=makeTrack([[39,22],[-42,8],[-37,-24],[45,-10]],large)
  const choices=placements(base),t=choices[0],{dx,dz,range:[a,b]}=placement(t)
  assert.ok(Math.abs(dx)>.1&&Math.abs(dz)>.1)
  const s=t.siding
  for(const [part,p,expected] of [['a',s.at(0),[a+4,b]],['b',s.at(s.length),[a,b+4]],['move',midpoint(t),[a+4,b+4]]]){
    assert.equal(handleAt(t,p,1),part)
    const next=dragTo(t,part,p,[p[0]+dx,p[1]+dz],choices)
    assert.deepEqual(range(next),expected)
    assert.deepEqual(range(t),[a,b])
  }
  assert.equal(handleAt(t,[0,0],1),null)
  assert.deepEqual(range(shift(t,'a',1000)),[b-minSpan,b])
  assert.deepEqual(range(shift(t,'b',-1000)),[a,a+minSpan])
})
test('Transferir o desvio entre lados e retas conserva a extensão',()=>{
  const t=addSiding(original,0,1,[14,94]),choices=placements(t)
  assert.equal(choices.length,4)
  for(const dest of choices){
    const copy=dragTo(t,'move',midpoint(t),midpoint(dest),choices)
    assert.equal(copy.siding.index,dest.siding.index)
    assert.equal(copy.siding.side,dest.siding.side)
    close(copy.siding.length,t.siding.length)
  }
})
test('Desvio antigo continua idêntico até a primeira edição e aceita encurtamento',()=>{
  const code='BQACKAIBBwACLxoDGgMCEQIaCiICLwIEkcYAmiFDAXxhpwHROSQA'
  const old=decode(code)
  assert.equal(shift(old.track,'move',1),old.track)
  const [a,b]=range(old.track)
  const track=shift(resizeSpan(old.track,b-a-ticks),'move',1)
  assert.equal(encode(old),code)
  const updated=encode({...old,track}),copy=decode(updated)
  assert.equal(Buffer.from(updated,'base64url')[0],6)
  assert.ok(sameSiding(track.siding,copy.track.siding))
  assert.equal(encode(copy),updated)
  for(const [i,n] of [[9,0],[10,255],[11,8],[12,255]]){
    const bad=Buffer.from(updated,'base64url')
    bad[i]=n
    assert.throws(()=>decode(bad.toString('base64url')))
  }
  for(const r of [[2,44],[2,77.5],[5,1024],[5],[]])assert.equal(addSiding(original,0,1,r),null)
})
test('Código 6 com 40 pontos, 240 peças e alça acima de 255 cabe no compartilhamento',()=>{
  const pts=[[-50,-30]]
  for(let i=0;i<10;i++)pts.push([50,-30+6*i])
  for(let i=0;i<19;i++)pts.push([i===0?50:49-5*i,30])
  for(let i=0;i<10;i++)pts.push([-50,30-6*i])
  const track=addSiding(makeTrack(pts,large),0,-1,[100,301])
  const items=Array.from({length:240},(_,i)=>[0,i%20*4-38,Math.floor(i/20)*4-22,0])
  assert.deepEqual(blocked(items,track),[])
  const code=encode({...sample,items,track,divert:true})
  assert.equal(code.length,1404)
  const copy=decode(code)
  assert.deepEqual(range(copy.track),[100,301])
  assert.deepEqual(copy.items,items)
  assert.equal(encode(copy),code)
  assert.throws(()=>decode(code+'A'))
})
test('Desvio permanece no trecho após mudar o mapa ou inserir um ponto em outra reta',()=>{
  const t=addSiding(original,2,-1,[14,94])
  const expanded=refit(makeTrack(original.points,large),t.siding)
  assert.ok(sameSiding(t.siding,expanded.siding))
  const pts=original.points.slice()
  pts.splice(1,0,[0,9])
  const next=refit(makeTrack(pts),t.siding)
  assert.equal(next.siding.index,3)
  assert.deepEqual(next.siding.path,t.siding.path)
  pts.splice(4,0,[0,-9])
  assert.equal(refit(makeTrack(pts),t.siding),null)
})
test('Desfazer e refazer incluem as peças deslocadas, sem alterar os controles do trem',()=>{
  const h=editHistory(),state={...sample,items:[[2,0,12,0]]},old=encode(state)
  const track=addSiding(original,0,1,[14,94])
  const hits=blocked(state.items,track)
  assert.deepEqual(hits,[0])
  h.record(state)
  state.items=relocate(state.items,track,hits)
  state.track=track;state.divert=true
  assert.deepEqual(blocked(state.items,track),[])
  const edited=encode(state)
  assert.ok(h.undo(state))
  assert.equal(encode(state),old)
  assert.ok(h.redo(state))
  assert.equal(encode(state),edited)
  state.speed=17
  h.record(state);state.items=[];state.divert=false
  assert.ok(h.undo(state))
  assert.equal(state.divert,false)
  assert.equal(state.speed,17)
  assert.ok(h.canRedo)
  h.record(state)
  assert.equal(h.canRedo,false)
  for(let i=0;i<35;i++)h.record(state)
  for(let i=0;i<30;i++)assert.ok(h.undo(state))
  assert.equal(h.undo(state),false)
  h.clear()
  assert.equal(h.canRedo,false)
})
