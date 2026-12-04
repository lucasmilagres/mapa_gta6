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
- `mapa/categorias.json`, `mapa/pontos.json` (seus pontos), `mapa/pontos-gtadb.json`, `mapa/pontos-opengta6.json`, `mapa/regioes.json` — dados do mapa. `mapa/fotos/` — prints dos pontos.
- `mapa/tiles/` — a imagem do mapa cortada em tiles (`{z}/{x}/{y}.webp` + `tiles.json`).
- `ferramentas/importar-gtadb.mjs` e `importar-opengta6.mjs` — importam as fontes abertas. `ferramentas/cortar-tiles.mjs` — corta qualquer imagem grande em tiles.
- `docs/ENGENHARIA-REVERSA.md` — como o mapa.clubegta6.com.br funciona por dentro e o que foi aproveitado aqui.
- `i/` — prints do guia.

## Fontes do mapa e dos pontos
Tudo sob **CC BY 4.0**, com crédito obrigatório (já aparece no rodapé do mapa e na ficha de cada ponto):

| Fonte | O que vem dela | Arquivos |
|---|---|---|
| [GTADB](https://map.gtadb.org) | Imagem do mapa (arte oficial da Rockstar em tiles, zoom 7 a 15) e 4.890 prédios e lugares | `mapa/tiles/`, `mapa/pontos-gtadb.json` |
| [Open GTA 6 Map (fbritoferreira)](https://github.com/fbritoferreira/gta6) | 7.212 colecionáveis, atividades, crimes e serviços, 2.590 prints, nomes de cidades, bairros e condados | `mapa/pontos-opengta6.json`, `mapa/fotos/ogm/`, `mapa/regioes.json` |

> GTA VI Map Tiles e Landmarks Data (CC BY 4.0) — https://map.gtadb.org · Map data from Open GTA 6 Map (fbritoferreira), CC BY 4.0 · arte do mapa © Rockstar Games

- `mapa/pontos.json` — os **seus** pontos (os do editor). Ficam separados para as atualizações não apagarem nada seu.
- As descrições e os tipos do Open GTA 6 Map são traduzidos para o português pelo dicionário `ferramentas/traducao/opengta6-pt.json` (texto em inglês → português). Nomes genéricos ("Yellow Loot Box", "ATM", "Hoop 74"...) viram português pela lista `NOMES` do importador; nomes próprios ficam como no jogo.
- Depois de atualizar a fonte, o importador lista o que ainda não tem tradução em `ferramentas/traducao/faltando-opengta6.txt`: traduza e acrescente no dicionário.
- **Prédios que dá para entrar:** no mapa oficial, prédio azul-escuro dá para entrar e azul-claro não. `ferramentas/detectar-predios.mjs` acha os prédios azul-escuro nos tiles e põe um pin 🚪 em cada um (`mapa/pontos-entrar.json`), com o nome do lugar conhecido que fica dentro ou o bairro. Esses pins só aparecem do zoom 12 para perto.
- Casas e prédios sem outra utilidade (residenciais, sem nome no jogo, escritórios) só entram no mapa se o GTADB marcar que dá para entrar: ficam na categoria "🚪 Casas e prédios que dá para entrar". Lugares com nome mas sem tipo ganham categoria pelas palavras do nome (lista `REGRAS_NOME` em `importar-gtadb.mjs`).
- Códigos de acesso (cofre, porta, garagem) achados nas descrições aparecem em destaque na ficha ("🔑 Código") e, nos cofres, também no nome do pin. Cofre sem código conhecido mostra "ainda não descoberto". Códigos pesquisados em guias (cofres, portas, garagens, senhas) ficam em `ferramentas/codigos.json`: `pontos` liga o código a um ponto pelo id, `novos` cria pontos que não existiam e `sem_local` guarda códigos ainda sem lugar no mapa. O importador gera também `guia-codigos.js`, a aba "🔑 Códigos" do guia (não editar à mão). No mapa, o botão "🔑 Só com código" mostra só os pontos com código.

### Atualizar as fontes
As duas pedem para baixar pelo git, não direto do site:
```
git clone --depth 1 --filter=blob:none --sparse https://github.com/rolux/gtadb.org gtadb-fonte
cd gtadb-fonte && git sparse-checkout set maps/tiles/6/day map/data/6 && cd ..
git clone --depth 1 --filter=blob:none --sparse https://github.com/fbritoferreira/gta6 opengta6-fonte
cd opengta6-fonte && git sparse-checkout set public/data public/screenshots && cd ..

cd mapa_gta6/ferramentas && npm install
node importar-gtadb.mjs ../../gtadb-fonte              # tiles + pontos (~10 min; --so-pontos leva segundos)
node importar-opengta6.mjs ../../opengta6-fonte        # sempre depois do GTADB: tira do GTADB o que se repete
node detectar-predios.mjs                             # pins nos prédios azul-escuro (dá para entrar)
node montar-listas.mjs                                # por último: listas especiais do mapa e abas do guia
```
As categorias saem das listas `REGRAS` (GTADB) e `POR_KIND`/`POR_TIPO` (Open GTA 6 Map) nos importadores. Para conferir se os pinos caem no lugar: `node conferir-alinhamento.mjs o-gas-station-004 15 teste.jpg`.

Coordenadas: o mundo do jogo (32.768 m, centro em 0,0) ocupa `lng -1.40625 → 0` e `lat 0 → 1.40611` (o tile z8 127/127); a conversão está em `ferramentas/coords.mjs`. Detalhes em `docs/ENGENHARIA-REVERSA.md`.

Quer usar outra imagem do mapa? `ferramentas/cortar-tiles.mjs` corta qualquer imagem grande no mesmo esquema.

## Listas especiais
No painel **📋 Coleções** do mapa, no topo: carros grátis (melhores para o primeiro registro), garagens grátis, laboratórios do Tyrone, pontos de meditação, onde mais paga (roubos), troféus no mapa e perdíveis (com capítulo e prazo). O guia ganha as abas 🎁 Carros e garagens grátis, 🏆 Troféus no mapa e ⚠️ Perdíveis, com os itens que não têm lugar fixo. Os dados ficam em `ferramentas/listas.json` (itens ligados aos pontos pelo id); rode `node ferramentas/montar-listas.mjs` por último para gerar `mapa/listas.json` e `guia-listas.js`.

### Guia de missões

A aba **🎯 Missões** do guia traz a história principal capítulo por capítulo (missões em ordem e o que se perde ao avançar), as 24 linhas de missões secundárias (quem passa, capítulo, personagem, onde começa, recompensa, troféu, prazo e se é perdível) e as missões opcionais da história. No mapa, a lista **🎯 Missões secundárias (onde começam)** do painel 📋 Coleções marca o ponto de partida de cada linha que tem lugar no mapa. Os dados ficam em `ferramentas/missoes.json` (nomes das missões como no jogo, em inglês); `montar-listas.mjs` gera tudo junto com as outras listas.

## App no celular
O site é instalável (PWA): no Android/Chrome aparece o botão **📲 Instalar app** no painel do mapa; no iPhone, Compartilhar → Adicionar à Tela de Início. O **⬇ Usar sem internet** salva o mapa até o zoom 13 (cerca de 520 tiles) e os dados; o que você abrir mais de perto também fica salvo. Arquivos: `manifest.webmanifest`, `sw.js` (troque `VERSAO` quando quiser forçar todo mundo a baixar de novo) e os ícones gerados por `ferramentas/gerar-icones.mjs`.

## Coleções
No mapa, o botão **📋 Coleções** troca o painel pela lista de coleções (colecionáveis, mistérios e atividades) com o progresso de cada uma. Cartas aparecem separadas por time/série e tesouros por naufrágio. Clicar num conjunto mostra só os itens dele no mapa, com a lista para marcar o que já achou; "Só o que falta" esconde os achados.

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
