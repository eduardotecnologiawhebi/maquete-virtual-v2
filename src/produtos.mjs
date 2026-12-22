// Produtos da loja ligados aos modelos 3D. Sem preço de propósito: valor e estoque mudam, então o link leva à categoria da loja.
const L='https://cordeiroshobby.com.br/categoria-produto/ferreo-ho/'
const CATEGORIA={'Locomotiva':'locomotivas-importadas','Vagão':'vagoes-e-carros-americanos','Carro de passageiros':'vagoes-e-carros-americanos','Construção pronta':'construcoes-prontas'}
const p=(nome,tipo)=>Object.freeze({nome,tipo,url:L+CATEGORIA[tipo]+'/?utm_source=maquete-v2&utm_medium=3d'})
export const PRODUTOS=Object.freeze({
  sd40:p('EMD SD40-2 / Grand Trunk Railway 5933 · DCC + som','Locomotiva'),
  u28:p('GE U28CG / ATSF Santa Fe 351 · DCC e som','Locomotiva'),
  c39:p('GE C39-8 fase III / Norfolk Southern 8209 · DCC + som','Locomotiva'),
  ft:p('EMD FTA + FTB / Denver Rio Grande Western 546 · DCC','Locomotiva'),
  ftb:p('EMD FTA + FTB / Denver Rio Grande Western 546 · DCC','Locomotiva'),
  sw12:p('EMD SW1200 / Missouri Kansas Texas 3 · DCC + som','Locomotiva'),
  fechado:p('Vagão fechado 50 pés / Toledo Peoria Western','Vagão'),
  conteiner:p('Plataformas para contêineres Maxi-IV / Pacer','Vagão'),
  tanque:p('Tanque curto 8.000 gal / Diamond Chemicals','Vagão'),
  graneleiro:p('Hopper fechado 54 pés / ECC International','Vagão'),
  carvao:p('Hopper 70-Ton Coal / Rio Grande (3 vagões)','Vagão'),
  cegonha:p('Plataforma cegonha Double-Deck 50 pés / TTX','Vagão'),
  toras:p('Plataforma Pulpwood 63 pés / Georgia Pacific (3 vagões)','Vagão'),
  passageiros:p('Carro Pullman / Union Pacific Overland · com interior','Carro de passageiros'),
  estacao:p('Estação Ferroviária Mod.01','Construção pronta'),
  rural:p('Estação Rural Mod.02','Construção pronta'),
  barroca:p('Igreja Barroca','Construção pronta'),
  matriz:p('Igreja Matriz','Construção pronta'),
  hospital:p('Hospital e Maternidade','Construção pronta'),
  predio:p('Prédio Moderno Mod.03','Construção pronta'),
  posto:p('Posto de Combustível (Vermelho)','Construção pronta'),
  metalico:p('Silo Metálico Mod.3','Construção pronta'),
  silo:p('Silo Completo','Construção pronta'),
  cimenteiro:p('Cimenteiro','Construção pronta'),
  mineradora:p('Mineradora Mod.2','Construção pronta'),
  moderna:p('Casa Moderna Mod.6','Construção pronta'),
  combustivel:p('Depósito de Combustível Mod.1','Construção pronta'),
  subestacao:p('Subestação Elétrica Mod.02','Construção pronta')
})
export const produtoDe=id=>PRODUTOS[id]??null
