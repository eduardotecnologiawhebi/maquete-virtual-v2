// The editor replaces arrays and track objects instead of mutating the old
// layout. A snapshot shares that geometry and stores no audio or camera state.
export function editHistory(limit=30){
  const past=[],future=[]
  const snapshot=({items,track,divert,river})=>({items,track,divert,...(river!==undefined?{river}:{})})
  function apply(state,from,to,accept){
    if(from.length&&accept&&!accept(from.at(-1).track))return false
    if(!from.length)return false
    to.push(snapshot(state))
    const old=from.pop()
    // Keep the selected driving route when just moving a scenery object.
    if(state.track===old.track)old.divert=state.divert
    Object.assign(state,old)
    return true
  }
  return {
    get canUndo(){return past.length>0},
    get canRedo(){return future.length>0},
    record(state){
      past.push(snapshot(state))
      if(past.length>limit)past.shift()
      future.length=0
    },
    undo:(state,accept)=>apply(state,past,future,accept),
    redo:(state,accept)=>apply(state,future,past,accept),
    clear(){past.length=0;future.length=0}
  }
}
