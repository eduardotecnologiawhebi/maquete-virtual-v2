// Half extents in scene units. Increasing the board never scales placed models.
export const boards=['Original','Ampliado','Grande'].map((name,id)=>{
  const scale=1+id/2
  return Object.freeze({name,id,scale,x:26*scale,z:16*scale,maxItems:120*scale,maxPoints:20*scale})
})
export const standard=boards[0]
export const fitsPoint=([x,z],board)=>Math.abs(x)<=board.x-1&&Math.abs(z)<=board.z-1
