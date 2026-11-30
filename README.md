# Mapa GTA 6 — Guia interativo

Guia interativo de GTA VI em português: easter eggs, carros que ficam seus, armas raras, cartas, dinheiro e tesouros no mar. Cada item traz onde fica, o passo a passo e prints reais do mapa.

## Como usar
Abra o `index.html` no navegador (ou publique a pasta em qualquer hospedagem estática: GitHub Pages, Vercel, Netlify, Nginx).

- Escolha a categoria no topo, clique num item e veja os detalhes.
- Busca funciona em todas as categorias.
- "Marcar como feito" salva o progresso no `localStorage` do navegador.
- Link direto para um item: `index.html#id-do-item` (ex.: `#inferno`).

## Estrutura
- `index.html` — página completa (HTML, CSS e JS num arquivo só). Os dados ficam no array `D` dentro do script.
- `i/` — prints do mapa (`a01`–`a31`, `n01`–`n28`).

## Adicionar um item
Inclua um objeto no array `D`:
```js
{c:"misterios", id:"meu-item", t:"Título", reg:"Região", cap:"Capítulo/horário", rec:"Recompensa",
 where:"Onde fica", steps:["Passo 1","Passo 2"], warn:"Aviso opcional",
 img:[["n01","Legenda"]], src:["Fonte","https://..."]}
```
Categorias: `misterios`, `carros`, `armas`, `cartas`, `dinheiro`, `tesouros`.
