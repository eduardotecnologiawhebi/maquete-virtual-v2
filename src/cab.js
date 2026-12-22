import {parts} from './models.js'

// Simplified forward cab in the locomotive's local coordinates.
export function cab(color){
  const p=parts(),b=p.box,metal=0x253139
  b(color,-2.14,1.06,0,.77,.36,.77)
  b(0x485458,-2.14,1.245,0,.77,.012,.78)
  b(metal,-1.88,1.22,0,.21,.18,1.08)
  b(0x586166,-1.88,1.315,0,.22,.012,1.08)
  b(metal,-1.86,1.735,0,.2,.08,1.12)
  for(const sign of [-1,1]){
    b(metal,-1.875,1.5,sign*.48,.065,.44,.052)
    b(0x12191d,-1.84,1.5,sign*.45,.012,.4,.012)
    b(0x98a6a6,-2.5,1.03,sign*.48,.016,.48,.016)
    b(0x98a6a6,-2.47,1.27,sign*.48,.09,.013,.014)
  }
  return p.finish(false)
}
