// Limita as comparações de desenvolvimento ao servidor da própria máquina.
export function buscaLocal(url){
  return ['localhost','127.0.0.1','[::1]'].includes(url.hostname)?url.search:''
}
