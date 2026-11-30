#!/usr/bin/env node
/*
  Importa o mapa e os pontos do GTADB (https://map.gtadb.org) para o esquema do mapa.html.
  Licença dos dados e tiles do GTADB: CC BY 4.0 — crédito obrigatório:
    "GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org"
    "GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org"
  A arte do mapa é © Rockstar Games.

  1) Baixe só o que precisa (não puxe direto do site deles, eles pedem git):
       git clone --depth 1 --filter=blob:none --sparse https://github.com/rolux/gtadb.org gtadb-fonte
       cd gtadb-fonte && git sparse-checkout set maps/tiles/6/day map/data/6
  2) Rode:
       node importar-gtadb.mjs <pasta gtadb-fonte> [--so-pontos] [--max-nivel 6]

  Esquema do GTADB: mundo de 32 768 m centrado em (0,0); nível L tem 2^(L+2) tiles de 256 px
  por lado (nível 5 = 1 px/m), arquivo {L}/{L},{y},{x}.jpg.
  Esquema do mapa.html: o mesmo quadrado de 32 768 m ocupa o tile z8 127/127 (512 px).
  Então nível L do GTADB = zoom L+9 aqui, e cada tile nosso junta 2×2 tiles deles.
*/
import sharp from "sharp";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jogoParaLatLng, MUNDO, MEIO, X0, Z0 } from "./coords.mjs";

sharp.cache(false);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const fonte = args.find(a => !a.startsWith("--") && !/^\d+$/.test(a));
if (!fonte) { console.log("Uso: node importar-gtadb.mjs <pasta gtadb-fonte> [--so-pontos] [--max-nivel 6]"); process.exit(1); }

const MAR = { r: 47, g: 144, b: 176 };        // cor do mar dos tiles oficiais (#2f90b0)
const T = 512;
const saidaTiles = path.resolve(AQUI, "../mapa/tiles");
const saidaPontos = path.resolve(AQUI, "../mapa/pontos-gtadb.json");
async function tiles() {
  const dir = path.join(fonte, "maps/tiles/6/day");
  const niveis = (await fs.readdir(dir)).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
  const maxN = Math.min(+opt("max-nivel", 6), Math.max(...niveis));
  await fs.rm(saidaTiles, { recursive: true, force: true });
  let total = 0;
  const grava = async (z, x, y, img) => {
    const d = path.join(saidaTiles, String(z), String(x));
    await fs.mkdir(d, { recursive: true });
    await img.webp({ quality: 80 }).toFile(path.join(d, y + ".webp"));
    total++;
  };
  const fundo = () => sharp({ create: { width: T, height: T, channels: 3, background: MAR } });

  for (const L of niveis.filter(n => n <= maxN)) {
    const arqs = await fs.readdir(path.join(dir, String(L)));
    const grupos = new Map(); // tile nosso -> filhos
    for (const a of arqs) {
      const m = a.match(/^(\d+),(\d+),(\d+)\.jpg$/); if (!m) continue;
      const gy = +m[2], gx = +m[3], k = (gx >> 1) + "," + (gy >> 1);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push({ input: path.join(dir, String(L), a), left: (gx & 1) * 256, top: (gy & 1) * 256 });
    }
    const z = L + 9, base = X0 * 2 ** (z - Z0);
    for (const [k, filhos] of grupos) {
      const [i, j] = k.split(",").map(Number);
      await grava(z, base + i, base + j, sharp(await fundo().composite(filhos).png().toBuffer()));
    }
    console.log(`nível ${L} → z${z}: ${grupos.size} tiles`);
    if (L === 0) {
      // z8 = mapa inteiro num tile; z7 = mapa no quarto de baixo à direita
      const abs = arqs.map(a => a.match(/^(\d+),(\d+),(\d+)\.jpg$/)).filter(Boolean)
        .map(m => ({ input: path.join(dir, "0", m[0]), left: +m[3] * 256, top: +m[2] * 256 }));
      const inteiro = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: MAR } }).composite(abs).png().toBuffer();
      await grava(8, X0, X0, sharp(inteiro).resize(T, T));
      const mini = await sharp(inteiro).resize(T / 2, T / 2).png().toBuffer();
      await grava(7, 63, 63, sharp({ create: { width: T, height: T, channels: 3, background: MAR } }).composite([{ input: mini, left: T / 2, top: T / 2 }]));
    }
  }
  const info = {
    gerado: new Date().toISOString(),
    origem: "GTADB official day map — GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org · arte © Rockstar Games",
    base: { minzoom: 7, maxzoom: maxN + 9, bounds: [-1.40625, 0, 0, 1.406109] },
    fino: null,
  };
  await fs.writeFile(path.join(saidaTiles, "tiles.json"), JSON.stringify(info, null, 2));
  console.log(`Tiles: ${total} em ${saidaTiles}`);
}

/* Etiquetas do GTADB -> categorias do mapa/categorias.json. A primeira que bater vence. */
const REGRAS = [
  ["atm", ["#atm"]], ["banco", ["#bank"]], ["posto", ["#gas"]], ["ammu", ["#guns"]],
  ["pnspray", ["#pay'n'spray", "#carwash"]], ["oficina", ["#modshop", "#bikeshop", "#garage"]],
  ["esconderijo", ["#safehouse"]], ["hospital", ["#hospital", "#pharmacy"]], ["policia", ["#police", "#jail"]],
  ["joalheria", ["#jewels", "#diamonds"]], ["roupa", ["#clothes", "#clothing", "#shoes", "clothes"]],
  ["beleza", ["#hair", "#tattoos", "//pink.#tattoos"]],
  ["mercado", ["#supermarket", "supermarket", "#liquor", "#electronics", "#vendor", "#ice"]],
  ["comida", ["#food", "#fastfood", "fastfood", "restaurant", "#drinks"]], ["bar", ["#bar", "#nightclub", "#stripclub"]],
  ["onibus", ["#bus"]], ["trem", ["#train", "#metro", "#metromover"]], ["aeroporto", ["#airport", "#airbase", "#blimp"]],
  ["marina", ["#marina"]], ["lazer", ["leisure", "recreation", "#racetrack", "#golf", "#tennis", "#gym", "#volleyball", "#ferriswheel", "events"]],
  ["hotel", ["hotel"]], ["marco", ["landmark", "#landmark", "#sculpture", "#curiosity", "point-of-interest"]],
  ["loja", ["retail"]], ["transporte", ["transportation"]], ["governo", ["government", "public", "church"]],
  ["natureza", ["natural", "agriculture"]], ["industria", ["industrial", "utilities", "construction", "office", "service"]],
  ["residencial", ["residential"]],
];
const DESCARTA = t => /^\/\/(doesnt|duplicate)/.test(t);

// pelo nome do lugar real só valem categorias de comércio/serviço (endereços reais têm "Beach", "Tower" etc. demais)
const FALLBACK_REAL = new Set(["hotel", "comida", "bar", "loja", "mercado", "roupa", "beleza", "banco", "hospital", "posto", "governo", "lazer", "marco", "oficina"]);
/* Lugares com nome mas sem etiqueta de tipo: a categoria sai de palavras do nome (antes da 1ª vírgula).
   A primeira regra que bater vence; o que não bater fica em "outros". */
const REGRAS_NOME = [
  ["posto", /\b(Gas|Fuel|Gasoline)\b/i], ["banco", /(\bBank\b|Lombank|Fleeca|Maze Bank|Bank of Liberty)/i],
  ["roupa", /\b(Clothing|Clothes|Apparel|Fashion|Shoes?|Sneakers?|Boutique)\b/i],
  ["hospital", /\b(Hospital|Medical|Clinic|Pharmacy|Health|Dental|Urgent Care)\b/i],
  ["policia", /\b(Police|Sheriff|Jail|Prison|Detention)\b/i],
  ["pnspray", /\b(Car ?Wash|Pay ?'?n'? ?Spray)\b/i], ["oficina", /(\bAuto|\bRepair|\b(Mechanic|Body Shop|Tires?|Tyres?|Customs)\b)/i],
  ["aeroporto", /\b(Airport|Airfield|Airstrip|Hangar|Heliport|Helipad)\b/i],
  ["beleza", /\b(Salon|Barber|Tattoo|Spa|Nails?|Hair)\b/i],
  ["comida", /\b(Restaurant|Caf[eé]|Bakery|Diner|Grill|Pizza|Pizzeria|Burgers?|Tacos?|Deli|Kitchen|BBQ|Bistro|Eatery|Coffee|Juice|Ice Cream|Donuts?|Seafood|Steakhouse|Sushi|Waffles?|Foods?|Cuisine|Cantina|Taqueria)\b/i],
  ["hotel", /\b(Hotel|Motel|Inn|Resort|Suites|Lodge|Hostel)\b/i],
  ["bar", /\b(Bar|Pub|Saloon|Tavern|Lounge|Nightclub|Brewery|Club)\b/i],
  ["marco", /\b(Museum|Gallery|Murals?|Sculpture|Statue|Monument|Memorial|Sign|Lighthouse|Landmark|Fountain|Oceanarium|Aquarium|Wheel)\b/i],
  ["governo", /\b(City Hall|Hall|Library|School|College|University|Academy|Church|Chapel|Cathedral|Temple|Courthouse|Court|Post Office|Fire|Cemetery|Community Cent(er|re)|Civic|Government|Embassy|Military|Coast Guard|Consulate)\b/i],
  ["lazer", /\b(Park|Golf|Country Club|Stadium|Arena|Gym|Fitness|Pool|Zoo|Theat(er|re)|Cinema|Raceway|Speedway|Bowling|Arcade|Playground|Field|Court|Marina)\b/i],
  ["mercado", /\b(Market|Mart|Supermarket|Grocery|Liquor)\b/i],
  ["loja", /\b(Shop|Store|Mall|Boutique|Outlet|Pawn|Supply|Supplies|Plaza|Cent(er|re)|Emporium)\b/i],
  ["transporte", /\b(Bridge|Tunnel|Station|Terminal|Interchange|Overpass|Highway|Causeway|Rail(way)?|Depot|Port|Docks?|Pier|Ferry|Parking|Lot|Garage)\b/i],
  ["natureza", /\b(River|Lake|Creek|Bay|Canal|Swamp|Island|Key|Beach|Point|Springs?|Falls|Waterfall|Forest|Woods|Hill|Mountain|Mount|Canyon|Reservoir|Lagoon|Marsh|Cave|Trail|Pond|Sound|Inlet|Cove|Bayou|Farm|Ranch|Grove|Preserve)\b/i],
  ["residencial", /\b(Apartments?|Condominiums?|Condos?|Residences?|Towers?|House|Home|Estates?|Villas?|Mansion|Trailer|RV|Mobile Home|Cottage|Cabin)\b/i],
  ["industria", /\b(Warehouse|Factory|Plant|Mill|Refinery|Mine|Quarry|Yard|Office|Offices|Building|Storage|Industrial|Works|Facility|Substation|Power|Silo|Landfill|Junkyard|Construction|Logistics|Shipping)\b/i],
];

async function pontos() {
  const bruto = JSON.parse(await fs.readFile(path.join(fonte, "map/data/6/landmarks.json"), "utf8"));
  const out = [];
  let semPos = 0, descartados = 0, semEntrada = 0;
  // casas e prédios sem outra utilidade só viram pin se der para entrar (etiqueta "enterable" do GTADB)
  const PREDIO = new Set(["inspirados", "residencial", "industria", "outros"]);
  for (const [chave, v] of Object.entries(bruto)) {
    const [nome, pos, , real, , , tags = []] = v;
    if (!Array.isArray(pos) || !isFinite(pos[0]) || !isFinite(pos[1])) { semPos++; continue; }
    if (tags.some(DESCARTA)) { descartados++; continue; }
    const pessoa = tags.find(t => t.startsWith("@"));
    let c = pessoa ? "personagem" : "outros";
    if (!pessoa) for (const [id, lista] of REGRAS) if (tags.some(t => lista.includes(t))) { c = id; break; }
    // sem etiqueta: tenta pelo nome no jogo e, se não der, pelo nome do lugar real que inspirou
    if (c === "outros") for (const texto of [String(nome).split(",")[0], real ? String(real).split(",")[0] : ""]) {
      const doJogo = texto === String(nome).split(",")[0];
      const r = texto && REGRAS_NOME.find(([id, re]) => (doJogo || FALLBACK_REAL.has(id)) && re.test(texto));
      if (r) { c = r[0]; break; }
    }
    // ~3 200 prédios não têm nome no jogo ("?, Bairro"): viram "Inspirado em X · Bairro" numa categoria própria
    let n = nome;
    const semNome = /^\?/.test(String(nome).trim());
    if (semNome) {
      const bairro = String(nome).replace(/^\?\s*,?\s*/, "").split(",")[0].trim();
      const curto = real ? String(real).split(",")[0].trim() : "";
      n = (curto ? `Inspirado em ${curto}` : "Prédio sem nome") + (bairro ? ` · ${bairro}` : "");
      if (!tags.some(t => t.startsWith("#") || t.startsWith("@"))) c = "inspirados";
    }
    if (PREDIO.has(c)) { if (!tags.includes("enterable")) { semEntrada++; continue; } c = "entrar"; }
    const { lat, lng } = jogoParaLatLng(pos[0], pos[1]);
    const notas = [];
    if (pessoa) notas.push(`**Personagem:** ${pessoa.slice(1).replace(/^./, s => s.toUpperCase())}`);
    if (real) notas.push(`**Inspirado em:** ${real}`);
    if (tags.includes("enterable")) notas.push("Dá para entrar.");
    if (tags.includes("unconfirmed")) notas.push("_Ainda não confirmado._");
    out.push({ id: "g-" + chave, c, n, lat, lng, d: notas.join("\n\n"), f: [], fonte: "gtadb" });
  }
  await fs.writeFile(saidaPontos, JSON.stringify(out));
  const porCat = {}; out.forEach(p => porCat[p.c] = (porCat[p.c] || 0) + 1);
  console.log(`Pontos: ${out.length} (sem posição: ${semPos}, descartados: ${descartados}, casas/prédios onde não dá para entrar: ${semEntrada})`);
  console.log(Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(e => e.join(":")).join("  "));
}

if (!existsSync(path.join(fonte, "map/data/6/landmarks.json"))) { console.error("Não achei map/data/6/landmarks.json em", fonte); process.exit(1); }
if (!args.includes("--so-pontos")) await tiles();
await pontos();
