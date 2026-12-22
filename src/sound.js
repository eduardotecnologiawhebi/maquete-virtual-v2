import {JOINT_SPACING, TRUCK_OFFSET} from './track.js'

// Crossings use travelled distance, so a pause, a camera cut or returning
// to the station cannot trigger fictitious impacts. Include the arrival
// endpoint in both directions, but never the departure point.
export function crossings(start,delta){
  if(!delta)return []
  const result=[],sign=Math.sign(delta)
  for(const truck of [-1,1]){
    const x=(start+truck*TRUCK_OFFSET)*sign
    let gap=(Math.floor(x/JOINT_SPACING)+1)*JOINT_SPACING-x
    for(;gap<=Math.abs(delta)+1e-10;gap+=JOINT_SPACING){
      if(gap>1e-10)result.push({fraction:gap/Math.abs(delta),truck})
    }
  }
  return result.sort((a,b)=>a.fraction-b.fraction)
}

// Ural-66, CC0. See tools/recording.py for the source and edit points.
export const PAIRS=9, SLOT=.32
export function mix(speed){
  const ratio=Math.max(0,Math.min(1,speed/40))
  return {
    rate:.83+.24*ratio,
    roll:.10+.205*Math.sqrt(ratio),
    contact:.19+.13*ratio
  }
}
// The slider is linear, hearing is not: squaring it makes the middle of the
// slider sound like half as loud. Full volume is the original level.
export const loudness=percent=>{const v=Math.min(100,Math.max(0,Number(percent)||0))/100;return v*v}
export function seamless(pcm,rate){
  // Hide the restart in a constant-power crossfade just under a second long.
  const fade=Math.round(.85*rate),n=pcm.length-fade
  const bed=pcm.slice(0,n)
  for(let i=0;i<fade;i++){
    const angle=i*Math.PI/(2*fade)
    bed[i]=pcm[n+i]*Math.cos(angle)+pcm[i]*Math.sin(angle)
  }
  return bed
}
function decode(ac,uri){
  const raw=atob(uri.slice(uri.indexOf(',')+1))
  return ac.decodeAudioData(Uint8Array.from(raw,ch=>ch.charCodeAt(0)).buffer)
}

// `destination` is optional (default: the speakers) so another map can route the mix through its own gain stage.
export function railwayAudio(ac,recordings,onFailure,destination=ac.destination){
  const bus=ac.createGain(),roll=ac.createGain()
  bus.gain.value=0;bus.connect(destination)
  roll.connect(bus)
  let loop,bank,loading,enabled=false,lastHit=0,pair=0,speed=0,level=1
  function load(){
    loading=Promise.all(recordings.map(uri=>decode(ac,uri))).then(([bed,hits])=>{
      const pcm=seamless(bed.getChannelData(0),bed.sampleRate)
      const buffer=ac.createBuffer(1,pcm.length,bed.sampleRate)
      buffer.copyToChannel(pcm,0)
      bank=hits
      loop=ac.createBufferSource()
      loop.buffer=buffer;loop.loop=true
      loop.connect(roll);loop.start()
      set(enabled,speed)
    }).catch(()=>{loading=null;onFailure()})
  }
  function set(on,kmh){
    speed=kmh;enabled=on
    if(!loop){if(on&&!loading)load();return}
    const now=ac.currentTime,levels=mix(kmh)
    bus.gain.setTargetAtTime(on?level:0,now,on?.095:.028)
    roll.gain.setTargetAtTime(levels.roll,now,.2)
    loop.playbackRate.setTargetAtTime(levels.rate,now,.28)
  }
  function pass(d,delta,seconds,kmh){
    if(!enabled||!bank)return
    const now=ac.currentTime
    for(const {fraction,truck} of crossings(d,delta)){
      const first=truck*Math.sign(delta)>0
      if(first)pair=(pair+1+Math.floor(Math.random()*(PAIRS-1)))%PAIRS
      const slot=pair*2+(first?0:1)
      const src=ac.createBufferSource(),level=ac.createGain()
      src.buffer=bank
      src.playbackRate.value=.975+kmh*.001
      level.gain.value=mix(kmh).contact*(first?1:.86)
      src.connect(level).connect(bus)
      // Keep closely spaced contacts distinct even when a frame is slow.
      const when=Math.max(now+.003+fraction*Math.min(seconds,.08),lastHit+.061)
      src.start(when,slot*SLOT,.30)
      lastHit=when
    }
  }
  // Master level for the rolling and rail contacts only. The horn is separate.
  function volume(percent){
    level=loudness(percent)
    if(enabled&&loop)bus.gain.setTargetAtTime(level,ac.currentTime,.05)
  }
  return {set,pass,volume}
}

// No viaduto, s é a posição proporcional na linha curta. Só o odômetro
// mede a distância efetivamente percorrida entre dois quadros.
export function passagemSonora(pass,anterior,t,dt){
  if(dt<=0)return
  if(t.odometro==null){
    const delta=t.v*dt/10.8
    pass(t.s/3-delta,delta,dt,t.v)
    return
  }
  const metros=t.odometro-anterior?.odometro
  if(metros>0&&metros<=Math.max(t.v,anterior.v)*dt/3.6+.05)
    pass(anterior.odometro/3,metros/3,dt,t.v)
}
