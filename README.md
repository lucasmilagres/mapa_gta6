# Mapa GTA 6 — Guia + mapa interativo

Guia interativo de GTA VI em português (easter eggs, carros, armas raras, cartas, dinheiro, tesouros) e um mapa interativo de Leonida feito com MapLibre.

## Como rodar
O mapa lê arquivos JSON, então precisa de um servidor local (abrir o arquivo direto não funciona):

```
npx serve .
```

Abra `http://localhost:3000` (guia) e `http://localhost:3000/mapa` (mapa). Para publicar, qualquer hospedagem estática serve (GitHub Pages, Vercel, Netlify, Cloudflare Pages).

## Estrutura
- `index.html` — o guia.
- `guia-dados.js` — dados do guia (`GUIA_C` categorias, `GUIA_D` itens). Usado pelo guia e pelo mapa.
- `mapa.html` — o mapa interativo (MapLibre GL, HTML/CSS/JS num arquivo só).
- `mapa/categorias.json`, `mapa/pontos.json` (seus pontos), `mapa/pontos-gtadb.json` (GTADB), `mapa/regioes.json` — dados do mapa.
- `mapa/tiles/` — a imagem do mapa cortada em tiles (`{z}/{x}/{y}.webp` + `tiles.json`).
- `ferramentas/importar-gtadb.mjs` — importa mapa e pontos do GTADB. `ferramentas/cortar-tiles.mjs` — corta qualquer imagem grande em tiles.
- `docs/ENGENHARIA-REVERSA.md` — como o mapa.clubegta6.com.br funciona por dentro e o que foi aproveitado aqui.
- `i/` — prints do guia.

## Mapa e pontos do GTADB
O mapa (arte oficial da Rockstar, cortada em tiles) e os 5.042 pontos vêm do [GTADB](https://map.gtadb.org), que libera tiles e dados sob **CC BY 4.0**. O crédito é obrigatório e já aparece no rodapé do mapa e na ficha de cada ponto:

> GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org · GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org · arte do mapa © Rockstar Games

- `mapa/tiles/` — 7.846 tiles WebP (zoom 7 a 15, ~44 MB).
- `mapa/pontos-gtadb.json` — pontos do GTADB já convertidos. Prédios sem nome no jogo viram "Inspirado em X · Bairro" (categoria desligada por padrão).
- `mapa/pontos.json` — os **seus** pontos (os do editor). Ficam separados para a atualização do GTADB não apagar nada seu.

Para atualizar com a versão mais nova do GTADB (eles pedem para baixar pelo git, não direto do site):
```
git clone --depth 1 --filter=blob:none --sparse https://github.com/rolux/gtadb.org gtadb-fonte
cd gtadb-fonte && git sparse-checkout set maps/tiles/6/day map/data/6 && cd ..
cd mapa_gta6/ferramentas && npm install
node importar-gtadb.mjs ../../gtadb-fonte              # tiles + pontos (~10 min)
node importar-gtadb.mjs ../../gtadb-fonte --so-pontos  # só os pontos (segundos)
```
As etiquetas do GTADB viram categorias pela lista `REGRAS` em `ferramentas/importar-gtadb.mjs`. Para conferir se os pinos caem no lugar: `node conferir-alinhamento.mjs g-L345 14 teste.jpg`.

Coordenadas: o mundo do jogo (32.768 m, centro em 0,0) ocupa `lng -1.40625 → 0` e `lat 0 → 1.40611` (o tile z8 127/127). Um ponto em metros do jogo vira lat/lng com `jogoParaLatLng(x, y)` do importador. Detalhes em `docs/ENGENHARIA-REVERSA.md`.

Quer usar outra imagem do mapa? `ferramentas/cortar-tiles.mjs` corta qualquer imagem grande no mesmo esquema.

## Adicionar pontos no mapa
1. No mapa, clique em **✏️ Editor** e clique no lugar.
2. Escolha **Ponto** (nome, categoria, descrição, fotos) ou **Nome: estado/condado/área/bairro/lugar** para os rótulos.
3. **Adicionar** salva neste navegador. **⬇ pontos.json** / **⬇ regioes.json** baixa o arquivo completo: substitua o de `mapa/` e faça commit.

Formato de um ponto (`mapa/pontos.json`):
```json
{"id":"n1", "c":"atm", "n":"Caixa do Ocean Beach", "lat":0.6501, "lng":-0.6012,
 "d":"**Recursos:**\n- Saque", "f":["i/a01.jpg"]}
```
`c` é o id de uma categoria de `mapa/categorias.json` (cada uma tem `nome`, `icone` emoji e `cor`).

## Ligar um item do guia ao mapa
No editor, clique no lugar e em **Copiar pos para o guia**. Cole no item do `guia-dados.js`:
```js
{c:"misterios", id:"inferno", pos:[0.7012,-0.6834], t:"Inferno...", ...}
```
O item aparece no mapa no grupo "Do guia", com botão "Abrir no guia", e o guia ganha o botão "📍 Ver no mapa".

## Adicionar um item no guia
Inclua um objeto em `GUIA_D` (em `guia-dados.js`):
```js
{c:"misterios", id:"meu-item", t:"Título", reg:"Região", cap:"Capítulo/horário", rec:"Recompensa",
 where:"Onde fica", steps:["Passo 1","Passo 2"], warn:"Aviso opcional",
 img:[["n01","Legenda"]], src:["Fonte","https://..."], pos:[lat,lng]}
```
Categorias: `misterios`, `carros`, `armas`, `cartas`, `dinheiro`, `tesouros`.
