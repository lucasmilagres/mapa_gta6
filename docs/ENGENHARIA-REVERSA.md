# Engenharia reversa: mapa.clubegta6.com.br ("El Plano")

Análise feita em 30/11/2026, olhando o site aberto no Chrome (rede, scripts, estilo do mapa e arquivos públicos).
Serve de referência para o `mapa.html` deste repositório. Nada do conteúdo deles (tiles, pontos, textos, fotos) foi copiado para cá: só a arquitetura.

## 1. Stack

| Parte | O que usam |
|---|---|
| Motor do mapa | **MapLibre GL JS** (arquivo `r/maplibre-gl.<hash>.js`, servido por eles mesmos) |
| Front | JS puro, sem framework. Arquivos com hash no nome (`r/app.<hash>.js`, `r/clube.<hash>.js`, `r/config.<hash>.js`, `r/tema.<hash>.js`) |
| Ofuscação | `app.js` (~217 KB) e `clube.js` (~343 KB) passam por *javascript-obfuscator* (string array + RC4). O que é pago fica nessa parte |
| Hospedagem | Cloudflare (cabeçalho `server: cloudflare`, Web Analytics `cdn-cgi/rum`). Tiles com `cache-control: public, max-age=31536000, immutable` |
| Login | Google Sign-In (client id em `CLUBE_CFG.google`) |
| Monetização | Teste de 24 h, código de grupo do WhatsApp e "acesso vitalício". Meta Pixel para anúncios |
| PWA | `manifest.webmanifest` (`display: minimal-ui`, ícones 192/512) |

Globais expostas na página: `maplibregl`, `ELP` (`porId`, `vit`, `vitCompra`, `mapa`, `mostraPontos`), `CLUBE`, `CLUBE_CFG`, `TEMA`, `FORMATO_ICONES`, `ROUPAS`.
`ELP.mapa` é a instância do MapLibre: dá para ler o estilo inteiro com `ELP.mapa.getStyle()`.

## 2. O truque das coordenadas (o mais importante)

O mapa do jogo não tem latitude/longitude real. Eles colam a imagem do mapa **num pedacinho do globo perto de lat 0 / lng 0**, em Web Mercator padrão:

```
bounds do mapa  = lng -1.40625 → 0   e   lat 0 → 1.40611
```

Esse retângulo é **exatamente o tile z8 x=127 y=127**. Consequências:

- No zoom 8 o mapa inteiro cabe em 1 tile. No zoom `z`, são `2^(z-8)` tiles por lado.
- Tiles de 512 px: z10 = 4×4 tiles (2048 px), z12 = 16×16 (8192 px), z15 = 128×128 (65 536 px).
- Como fica colado no equador, a distorção do Mercator é desprezível: a imagem é cortada em linha reta, sem reprojeção.
- Qualquer ponto do jogo vira um par `lat/lng` pequeno, ex.: `{"lat": 0.672481, "lng": -0.592149}`.

Esse mesmo esquema é o usado por vários mapas interativos de jogos, por isso os dados deles têm cara de terem vindo de outra base (ids numéricos sequenciais tipo `1096611`, nomes em inglês no campo `en`, ícones `m.atms.f297a15b`). É só uma suspeita, não confirmei.

## 3. Camadas do mapa (estilo MapLibre)

| id | tipo | fonte | observação |
|---|---|---|---|
| `fundo` | background | — | cor do mar `#2f90b0` |
| `base` | raster | `/mapa/v2/{z}/{x}/{y}.webp` | z7–12, tileSize 512, `bounds [-1.40625, 0, 0, 1.40611]` |
| `fino` | raster | mesma URL | z13–15, só na área com cidade (`bounds [-1.0547, 0.1758, -0.1758, 1.2304]`). Fora disso dá 404 e o MapLibre estica o z12 |
| `areas-f` / `areas-l` | fill / line | geojson `areas` (109 polígonos) | áreas de busca (círculos viram polígonos), laranja `#ffb020`, linha tracejada |
| `calor-cat` | heatmap | geojson | mapa de calor da categoria escolhida |
| `regioes-*` | symbol | geojson `regioes` (112) | nomes de estado/condado/área/bairro. **O texto é desenhado num canvas e entra como imagem** (`rg-0`, `rg-1`…), por isso não precisam de servidor de fontes (glyphs) |
| `pontos` | symbol | geojson `pontos` (6 480) | ícone por categoria vindo de sprite (`icones.webp` + `icones.json`), `icon-allow-overlap`, opacidade 0.35 para achados |
| `meus` | circle | geojson | pinos do usuário (círculo colorido com borda branca) |

Câmera: `minZoom 8`, `maxZoom 17.5`, `maxBounds [[-1.6, -0.15], [0.2, 1.55]]`.
Cada tipo de nome aparece só numa faixa de zoom (estado 8–9.2, condado 8.4–11.2, área 9.4–13.8, bairro 10.8–15.5, lugar 11.6–18) com fade de opacidade nas pontas.

## 4. Arquivos de dados

| Arquivo | Formato |
|---|---|
| `categorias.json` | `[{id, nome, cats: [{id, nome, en, icone, total}]}]` — 12+ grupos (Pontos de interesse, Roubos, Veículos, Estilo, Cartas…) |
| `pontos.json` (742 KB) | `[{id, c, n, lat, lng, d, f}]` — `c` = categoria, `n` = nome, `d` = descrição em markdown, `f` = fotos (`/i/<hash>.webp`). 3 343 pontos públicos |
| `regioes.json` | `[{n, t, lat, lng}]` — `t` = state, county, area, district, place, nature |
| `icones.json`, `icones3.json` | sprite no formato MapLibre: `{nome: {x, y, width, height, pixelRatio}}` |
| `el/fotos.json` | lista de ids de pontos que têm foto |
| `platina.json`, `vitalicio.json` | capítulos do guia de platina e categorias pagas |
| `/api/x`, `/api/p?q=<hash>`, `/api/g` | sessão, pontos pagos e grupo. Os outros ~3 100 pontos vêm cifrados daqui depois do login |

## 5. Interface

- Painel lateral (`aside.painel`) com abas: Leonida, Veículos, Easter eggs, Platina.
- Filtros: Todos / Só achados / Faltam, botões Mostrar / Ocultar / Resetar.
- Grupos recolhíveis com contador e botão "só este". Categorias pagas aparecem com cadeado.
- "Meus pinos", favoritos e progresso salvos por conta.
- Botão "Sugerir local".
- No celular o painel vira uma gaveta que se puxa de baixo.

## 6. O que foi reaproveitado aqui

O `mapa.html` deste repositório reproduz a **arquitetura**, não o conteúdo:

- mesmo esquema de coordenadas (tile z8 127/127, tiles de 512 px);
- tiles `base` + `fino` (zoom alto só onde tem detalhe);
- nomes de regiões desenhados em canvas (sem servidor de fontes);
- ícones gerados em canvas por categoria (sem sprite);
- `pontos.json` / `categorias.json` / `regioes.json` no mesmo formato;
- achados com opacidade menor, salvos no `localStorage`;
- modo editor para criar pontos clicando no mapa e exportar o JSON.

O mapa base e os pontos vêm do GTADB (seção 7), com crédito. Para outra imagem, `ferramentas/cortar-tiles.mjs` corta no mesmo esquema.

## 7. Fonte aberta usada no lugar (GTADB)

O site analisado usa a mesma cor de mar (`#2f90b0`) dos tiles oficiais do GTADB, então o mapa base deles provavelmente vem da mesma arte oficial da Rockstar.
Aqui usamos o GTADB direto, que permite o reuso sob CC BY 4.0:

- Tiles: `maps/tiles/6/day/{L}/{L},{y},{x}.jpg`, 256 px, mundo de 32 768 m centrado em (0,0), nível L com 2^(L+2) tiles por lado (nível 5 = 1 px/m).
- Conversão: nível L = zoom L+9 no nosso esquema; cada tile nosso de 512 px junta 2×2 tiles deles.
- Pontos: `map/data/6/landmarks.json`, objeto `{id: [nome, [x, y] em metros, …, lugar real, [lat, lng] reais, …, etiquetas, …]}`.
- Alinhamento conferido desenhando os pinos sobre os tiles (torre de controle no terminal do aeroporto, salva-vidas na praia, pontes sobre as pontes).

## 8. Segunda fonte aberta (Open GTA 6 Map)

Os colecionáveis e atividades (cartas, saltos, passar sob a ponte, meteoritos, eventos…) vêm do Open GTA 6 Map (github.com/fbritoferreira/gta6, CC BY 4.0).
As coordenadas deles são "map units" = metros do jogo / 32 (`x = (gx+16384)/32`, `y = (16384-gy)/32`), o mesmo mundo do GTADB, então a conversão é exata, sem calibrar.
Conferido nos tiles: pontos "Under the Bridge" caem nas pontes, postos nos postos, lojas dentro do shopping.
