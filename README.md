# Maquete Virtual V2

Maquete de ferreomodelismo em 3D que roda no navegador (computador, tablet e celular), com trens e construções da Cordeiro’s Hobby Shop modelados no Blender. A V1 continua no projeto antigo e não foi alterada.

- **Início** (`/`): escolha da maquete e vitrine de produtos
- **Grande Entroncamento** (`#grande-entroncamento`): 5 trens com bloqueio por trechos, 3 estações, pátio e rotunda ligados à linha, laço, túnel, comandos por trem (botões A a E), Central de tráfego e modo Cinema
- **Serra das Pontes** (`#serra-das-pontes`): dois trens, ponte de via única, passagem de nível, vila, cidade, fazenda e mina
- **Duas Estações** (`#ultrapassagens`): desvios, viaduto, túnel e doca de carga
- **Monte a sua** (`#montar`): traçado dos trilhos, trem, cores, 28 peças, horário e clima. Salva no navegador e gera link
- **Vitrine 3D** (`#vitrine`, `#vitrine-c39`...): cada produto em base giratória
- Outros percursos da V1: `#blocos`, `#encontro`, `#ponte`, `#serra`

## Publicar no GitHub Pages
Settings › Pages › Deploy from a branch › `main` › `/docs`.

## Mudar e gerar de novo
```
npm install
npm run build     # refaz docs/index.html
npm run preview   # abre em http://127.0.0.1:4173
```
`docs/modelos`, `docs/solo`, `docs/mini` e `docs/capa` guardam modelos, texturas, miniaturas e capas. O build só refaz a página.

## O que você deve querer editar
| Para mudar | Arquivo |
|---|---|
| Nome e categoria dos produtos | `src/produtos.mjs` |
| Peças do editor | `src/pecas.mjs` |
| Construções e outdoors da Serra | `src/serra-vila.js`, `src/serra-visual.mjs` |
| Construções do Duas Estações | `src/ultrapassagens.mjs` |
| Construções do Grande Entroncamento | `src/entr-cena.js` (lista `LUGARES`) |
| Trens, rotas e velocidades do Grande Entroncamento | `src/entr-sim.mjs` (lista `TRENS`) |
| Níveis de desempenho | `src/quality.js` |
| Horário, clima e céu | `src/horario.mjs` |
| Adesivos próprios nos modelos | `src/decalques/` (veja o `LEIA-ME.txt` da pasta) |

Os produtos não têm preço de propósito: valor e estoque mudam, então o botão leva à categoria da loja.

## Desempenho
Automático reconhece a placa de vídeo, começa no nível certo e ajusta enquanto o trem anda. A pessoa também escolhe entre Simples, Equilibrado e Placa potente. No Simples entram os modelos de `docs/modelos/leve`.

## Modelos no Blender
Os modelos são gerados por scripts em `blender/` (Blender 5 ou o pacote `bpy`).
```
cd blender
python gravar.py glb sd40 u28             # versão completa
LEVE=1 python gravar.py glb-leve sd40 u28 # versão leve
node comprimir.mjs glb ../docs/modelos
node comprimir.mjs glb-leve ../docs/modelos/leve
python miniaturas.py ../docs/mini sd40 u28
```
As ferrovias são citadas pelo nome do produto. Nenhum logotipo de ferrovia foi desenhado.

## Testes
`node --test tests/*.test.js` confere a circulação dos trens, colisões, geometria, editor e níveis de desempenho.
