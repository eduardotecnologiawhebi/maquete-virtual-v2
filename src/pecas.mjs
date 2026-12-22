// Peças do editor, na ordem gravada nos códigos. 0 a 6 existem desde a V1; as demais são da V2.
// meia: meia largura e meia profundidade da base, em unidades (1 = 3 m).
const p=(nome,modelo,meia,icone,slug,extra={})=>Object.freeze({nome,modelo,meia,icone,slug,...extra})
export const PECAS=Object.freeze([
  p('Árvore','arvore',[.46,.46],'tree','vegetacoes-e-britas'),
  p('Pinheiro','pinheiro',[.38,.38],'pine','vegetacoes-e-britas'),
  p('Casa','casa',[1.3,1.05],'house','construcoes-prontas'),
  p('Caixa d’água','caixa',[.92,.92],'tank','construcoes-em-kits'),
  p('Cerca','cerca',[1.31,.09],'fence','acessorios-e-ornamentos'),
  p('Sinal','sinal',[.15,.15],'signal','sinaleiros-postes-e-outros-ho'),
  p('Estação','estacao',[6.05,2.28],'train','construcoes-prontas'),
  p('Igreja barroca','barroca',[1.7,2.4],'church','construcoes-prontas'),
  p('Igreja matriz','matriz',[1.45,2.25],'church','construcoes-prontas'),
  p('Estação rural','rural',[2.7,1.42],'train','construcoes-prontas'),
  p('Hospital','hospital',[3.1,1.95],'hospital','construcoes-prontas'),
  p('Prédio','predio',[1.65,1.65],'tower','construcoes-prontas'),
  p('Posto','posto',[2.35,1.95],'pump','construcoes-prontas'),
  p('Casa moderna','moderna',[2.05,1.4],'house','construcoes-prontas'),
  p('Silo completo','silo',[2.2,1.5],'silo','construcoes-prontas'),
  p('Silo metálico','metalico',[1.6,1.4],'silo','construcoes-prontas'),
  p('Cimenteiro','cimenteiro',[2.5,1.7],'silo','construcoes-prontas'),
  p('Mineradora','mineradora',[3.6,1.6],'tower','construcoes-prontas'),
  p('Combustível','combustivel',[1.42,1.0],'tank','construcoes-prontas'),
  p('Subestação','subestacao',[1.5,1.5],'bolt','construcoes-prontas'),
  p('Armazém','armazem',[4.0,1.85],'house','construcoes-prontas'),
  p('Coqueiro','coqueiro',[.4,.4],'tree','vegetacoes-e-britas'),
  p('Ipê','ipe',[.46,.46],'tree','vegetacoes-e-britas'),
  p('Araucária','araucaria',[.4,.4],'pine','vegetacoes-e-britas'),
  p('Pessoas','gente',[.45,.22],'people','acessorios-e-ornamentos'),
  p('Poste','poste',[.16,.16],'lamp','sinaleiros-postes-e-outros-ho'),
  p('Outdoor','outdoor',[1.7,.6],'sign','acessorios-e-ornamentos'),
  p('Cancela','cancela',[1.45,4.2],'gate','sinaleiros-postes-e-outros-ho',{passagem:true})
])
export const CLASSICAS=7
