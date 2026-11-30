#!/usr/bin/env node
/*
  Importa colecionáveis, atividades, serviços e nomes de lugares do Open GTA 6 Map
  (https://github.com/fbritoferreira/gta6) para o mapa.html.
  Licença: CC BY 4.0 — crédito obrigatório: "Map data from Open GTA 6 Map (fbritoferreira), CC BY 4.0".

  1) Baixe só os dados e os prints:
       git clone --depth 1 --filter=blob:none --sparse https://github.com/fbritoferreira/gta6 opengta6-fonte
       cd opengta6-fonte && git sparse-checkout set public/data public/screenshots
  2) Rode (depois do importar-gtadb.mjs, porque tira do GTADB o que já vem daqui):
       node importar-opengta6.mjs <pasta opengta6-fonte> [--sem-fotos]

  Coordenadas: "map units" deles = metros do jogo / 32 (x = (gx+16384)/32, y = (16384-gy)/32),
  o mesmo mundo de 32 768 m do GTADB. Então gx = x*32 - 16384 e gy = 16384 - y*32.
*/
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jogoParaLatLng } from "./coords.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const fonte = args.find(a => !a.startsWith("--"));
if (!fonte || !existsSync(path.join(fonte, "public/data/locations.json"))) {
  console.log("Uso: node importar-opengta6.mjs <pasta opengta6-fonte> [--sem-fotos]"); process.exit(1);
}
const RAIZ = path.resolve(AQUI, "..");
const unidade = (x, y) => jogoParaLatLng(x * 32 - 16384, 16384 - y * 32);

/* kind -> categoria. Para "lugares" o tipo decide (lista de [regex do type, categoria]). */
const POR_KIND = {
  card: "carta", package: "pacote", meteorite: "meteorito", treasure: "tesouro", flamingo: "flamingo",
  waink: "waink", magazine: "revista", underwater: "subaquatico", kenton: "kenton", playlist: "playlist",
  bottle: "garrafa", bookswap: "troca-livro", mural: "mural", streetart: "ahol", vehicle: "veiculo-raro",
  hoop: "basquete", bret: "bret", stunt: "salto", race: "corrida", drone: "drone", range: "estande",
  bridge: "ponte", knife: "knife", basejump: "basejump", fishing: "pesca", hunting: "caca", event: "evento",
  arcade: "fliperama", meditation: "meditacao",
  gang: "gangue", bank: "banco", smash: "vitrine", store: "assalto-loja", fence: "receptador", safe: "cofre",
  towatm: "atm-rebocavel", payday: "agiota", weapon: "arma-chao",
  safehouse: "esconderijo", hotel: "hotel", nature: "natureza", building: "marco",
};
const POR_TIPO = {
  shop: [[/^ATM/i, "atm"], [/Ammu/i, "ammu"], [/Car wash/i, "pnspray"], [/Clothes|Shoe/i, "roupa"], [/Hair|Tattoo/i, "beleza"],
    [/Gas station/i, "posto"], [/EV charger/i, "eletroposto"], [/Mod shop/i, "oficina"], [/Vehicle (rental|request)/i, "aluguel"],
    [/Electronics/i, "mercado"], [/.*/, "loja"]],
  food: [[/Bar|Nightclub/i, "bar"], [/.*/, "comida"]],
  transport: [[/Bus/i, "onibus"], [/Station/i, "trem"], [/Airport/i, "aeroporto"], [/Marina|Ferry/i, "marina"], [/.*/, "transporte"]],
  civic: [[/Police/i, "policia"], [/Hospital/i, "hospital"], [/.*/, "governo"]],
  leisure: [[/.*/, "lazer"]],
  other: [[/Easter Egg/i, "easter-egg"], [/Kitty Litter/i, "laboratorio"], [/Luxury Watch/i, "relogio"], [/Scoop/i, "scoop"],
    [/Yellow Loot/i, "caixa-amarela"], [/Helipad/i, "heliponto"], [/Wyman/i, "wyman"], [/Car Meet/i, "lazer"],
    [/Waink/i, "waink"], [/.*/, "outros-pontos"]],
};
function categoria(p) {
  if (POR_KIND[p.kind]) return POR_KIND[p.kind];
  for (const [re, c] of POR_TIPO[p.kind] || []) if (re.test(p.type || "")) return c;
  return "outros-pontos";
}

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

async function main() {
  const L = JSON.parse(await fs.readFile(path.join(fonte, "public/data/locations.json"), "utf8"));
  const locs = Array.isArray(L) ? L : L.locations;
  const removidos = new Set(JSON.parse(await fs.readFile(path.join(fonte, "public/data/removed.json"), "utf8")).map(r => r.id));
  const cats = JSON.parse(await fs.readFile(path.join(RAIZ, "mapa/categorias.json"), "utf8"));
  const validas = new Set(cats.flatMap(g => g.cats.map(c => c.id)));

  const comFotos = !args.includes("--sem-fotos");
  const dirFotos = path.join(RAIZ, "mapa/fotos/ogm");
  if (comFotos) { await fs.rm(dirFotos, { recursive: true, force: true }); await fs.mkdir(dirFotos, { recursive: true }); }

  const out = [], semCat = {};
  let fotos = 0;
  for (const p of locs) {
    if (removidos.has(p.id) || !isFinite(p.x) || !isFinite(p.y)) continue;
    let c = categoria(p);
    if (!validas.has(c)) { semCat[c] = (semCat[c] || 0) + 1; c = "outros-pontos"; }
    const { lat, lng } = unidade(p.x, p.y);
    const d = [];
    if (p.type && norm(p.type) !== norm(p.name)) d.push(`**${p.type}**`);
    if (p.area) d.push(`**Área:** ${p.area}`);
    if (p.description) d.push(p.description);
    const f = [];
    if (comFotos && p.screenshot) {
      const src = path.join(fonte, "public", p.screenshot);
      if (existsSync(src)) { const nome = path.basename(p.screenshot); await fs.copyFile(src, path.join(dirFotos, nome)); f.push("mapa/fotos/ogm/" + nome); fotos++; }
    }
    out.push({ id: "o-" + p.id, c, n: p.name || p.type || "Sem nome", lat, lng, d: d.join("\n\n"), f, fonte: "ogm" });
  }
  await fs.writeFile(path.join(RAIZ, "mapa/pontos-opengta6.json"), JSON.stringify(out));

  // tira do GTADB o que já veio daqui (mesmo nome a menos de ~64 m)
  const gPath = path.join(RAIZ, "mapa/pontos-gtadb.json");
  if (existsSync(gPath)) {
    const g = JSON.parse(await fs.readFile(gPath, "utf8"));
    const idx = new Map(); out.forEach(o => { const k = norm(o.n); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(o); });
    const perto = 64 / 32768 * 1.40625; // ~64 m em graus
    const fica = g.filter(p => { const k = norm(String(p.n).split(",")[0]); return !(idx.get(k) || []).some(o => Math.hypot(o.lat - p.lat, o.lng - p.lng) < perto); });
    await fs.writeFile(gPath, JSON.stringify(fica));
    console.log(`GTADB: ${g.length - fica.length} repetidos removidos, ficam ${fica.length}`);
  }

  // nomes de cidades (labels) e bairros (centro dos lugares de cada bairro) para regioes.json
  const labels = JSON.parse(await fs.readFile(path.join(fonte, "public/data/labels.json"), "utf8"));
  const places = JSON.parse(await fs.readFile(path.join(fonte, "public/data/places.json"), "utf8"));
  const cidades = new Set(labels.map(l => l.name));
  const bairros = {};
  for (const p of [...places, ...locs]) {
    const b = String(p.area || "").split(",")[0].trim();
    if (!b || cidades.has(b) || !isFinite(p.x)) continue;
    (bairros[b] ||= []).push([p.x, p.y]);
  }
  const mediana = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const reg = [
    ...labels.map(l => ({ n: l.name, t: "area", ...unidade(l.x, l.y), fonte: "ogm" })),
    ...Object.entries(bairros)
      .filter(([n, v]) => v.length >= 6 && !/\b(Dr|Blvd|Ave|St|Rd|Hwy|Route|Highway|Street|Road)\b/i.test(n))
      .map(([n, v]) => ({ n, t: n === "Leonida" ? "state" : /County$/.test(n) ? "county" : "district",
        ...unidade(mediana(v.map(q => q[0])), mediana(v.map(q => q[1]))), fonte: "ogm" })),
  ];
  const rPath = path.join(RAIZ, "mapa/regioes.json");
  const meus = existsSync(rPath) ? JSON.parse(await fs.readFile(rPath, "utf8")).filter(r => r.fonte !== "ogm") : [];
  await fs.writeFile(rPath, JSON.stringify([...meus, ...reg], null, 1));

  const porCat = {}; out.forEach(p => porCat[p.c] = (porCat[p.c] || 0) + 1);
  console.log(`Open GTA 6 Map: ${out.length} pontos, ${fotos} prints, ${reg.length} nomes de lugar`);
  console.log(Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(e => e.join(":")).join("  "));
  if (Object.keys(semCat).length) console.log("Sem categoria no categorias.json (foram para outros-pontos):", semCat);
}
main().catch(e => { console.error(e); process.exit(1); });
