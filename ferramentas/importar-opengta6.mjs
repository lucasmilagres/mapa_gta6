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

/* Tradução: ferramentas/traducao/opengta6-pt.json ({tipos, segmentos}). Descrições vêm separadas por "; "
   e cada pedaço é traduzido. O que não estiver no dicionário fica em inglês e vai para traducao/faltando-opengta6.txt. */
const DIC_PATH = path.join(AQUI, "traducao/opengta6-pt.json");
const DIC = existsSync(DIC_PATH) ? JSON.parse(await fs.readFile(DIC_PATH, "utf8")) : { tipos: {}, segmentos: {} };
const faltando = new Set();
const ptTipo = t => DIC.tipos[t] || (t && faltando.add("TIPO: " + t), t);
function ptDesc(s) {
  const partes = String(s).split(/;\s+/).map(x => x.trim()).filter(Boolean);
  let out = "";
  partes.forEach((x, i) => {
    const t = DIC.segmentos[x] || (faltando.add(x), x);
    out += i === 0 ? t : (/^[A-ZÀ-Ú][^:]{1,30}: /.test(t) ? "\n" : "; ") + t;
  });
  return out;
}
/* Nomes genéricos em inglês -> português (nomes próprios ficam como no jogo). */
const NOMES = [
  [/^Yellow Loot Box/, "Caixa amarela"], [/^Under the Bridge:/, "Sob a ponte:"], [/^Towable ATM/, "Caixa eletrônico rebocável"],
  [/^ATM\b/, "Caixa eletrônico"], [/^Hoop (\d+)/, "Cesta $1"], [/^Electric Vehicle Charger/, "Carregador elétrico"],
  [/^Ahol Street Art:/, "Arte do Ahol:"], [/^Meteorite Fragment/, "Fragmento de meteorito"], [/^Meteorite\b/, "Meteorito"],
  [/^Street Food Vendor/, "Vendedor de comida de rua"], [/^SCOOP Container/, "Container SCOOP"], [/^Cocaine Flamingo/, "Flamingo de cocaína"],
  [/^Safe\b/, "Cofre"], [/^Collectible Card/i, "Carta colecionável"], [/^(.+?) card:/, "Carta $1:"], [/^Helipad/, "Heliponto"],
  [/^Kitty Litter Lab/, "Laboratório Kitty Litter"], [/^Book:/, "Livro:"], [/^Styling Magazine:/, "Revista de estilo:"], [/^Magazine:/, "Revista:"],
  [/^Luxury Watch/, "Relógio de luxo"], [/^Street Trash (\d+)/, "Lixo de rua $1"], [/^Bus Stop/, "Ponto de ônibus"],
  [/^Hidden Package/, "Pacote escondido"], [/^Stunt Jump/, "Salto"], [/^Treasure\b/, "Tesouro"], [/^Fishing Spot/, "Ponto de pesca"],
  [/^Message in a Bottle/i, "Mensagem na garrafa"], [/^Cafe$/, "Café"], [/^Wyman Car/, "Carro do Wyman"], [/^Random Event:?/, "Evento aleatório:"],
  [/^Unique Weapon:?/, "Arma única:"], [/^Weapon Pickup:?/, "Arma no chão:"], [/^Shooting Range/, "Estande de tiro"], [/^Mini Golf/i, "Minigolfe"],
];
const ptNome = n => { for (const [re, t] of NOMES) if (re.test(n)) return n.replace(re, t).replace(/:\s*$/, ""); return n; };

/* Códigos de acesso no texto em inglês: "Code: 1747", "safe code: 4242", "(code 23554)", "Code is 6961",
   "Door code: 789987, safe code: 031462", "pin “0212”". */
/* Códigos pesquisados em guias (ferramentas/codigos-cofres.json), por id; valem por cima do texto da fonte. */
const PESQ_PATH = path.join(AQUI, "codigos.json");
const CODIGOS = existsSync(PESQ_PATH) ? JSON.parse(await fs.readFile(PESQ_PATH, "utf8")) : { pontos: {}, novos: [], sem_local: [] };
const PESQUISA = CODIGOS.pontos || {};
const FONTES_NOME = { vice: "Vice", dexerto: "Dexerto", gta6heists: "GTA6Heists", gtaboss: "GTA Boss", raiddex: "RaidDex", space4games: "Space4Games",
  techwiser: "TechWiser", culturedvultures: "Cultured Vultures", thebestmods: "TheBestMods", gameboost: "GameBoost", outputlag: "OutputLag", gamerant: "Game Rant" };
const STATUS = { confirmado: "confirmado em mais de um guia", "um-guia": "visto em um guia só", "a-confirmar": "a confirmar", varia: "muda a cada jogo", missao: "vale na missão" };
/* linhas da ficha para um registro de codigos.json */
export function linhasCodigo(r) {
  const d = [];
  const st = STATUS[r.status] || "";
  d.push(`**🔑 Código:** ${r.codigos.map(([n, t]) => t ? `${n} (${t})` : n).join(" · ")}${st ? ` _(${st})_` : ""}`);
  if (r.onde) d.push(`**Onde achar o código:** ${r.onde}.`);
  if (r.nota) d.push(`_Obs.: ${r.nota}._`);
  d.push("Fontes do código: " + [...new Set(r.fontes.map(x => FONTES_NOME[x] || x))].join(", "));
  return d;
}
/* item do guia (formato de guia-dados.js) para um código */
const URL_FONTE = { ogm: "https://github.com/fbritoferreira/gta6" };
function itemGuia(r) {
  const fontes = [...new Set(r.fontes.map(x => FONTES_NOME[x] || (x === "ogm" ? "Open GTA 6 Map" : x)))];
  const url = URL_FONTE[r.fontes[0]] || (CODIGOS._fontes || {})[r.fontes[0]] || "";
  return {
    c: "codigos", id: "cod-" + r.id, t: r.n, reg: r.area || "Leonida", cap: STATUS[r.status] || "Da descrição do ponto",
    rec: "🔑 " + r.codigos.map(([n, t]) => t ? `${n} (${t})` : n).join(" · "),
    where: r.onde ? String(r.onde).replace(/\*\*/g, "").replace(/\n+/g, " ") : "Veja a ficha do ponto no mapa.",
    steps: r.codigos.map(([n, t]) => `${t ? t[0].toUpperCase() + t.slice(1) : "Código"}: ${n}`),
    warn: r.nota || "", img: [], src: [fontes.join(", "), url], ...(r.mapa ? { mapa: r.mapa } : {}),
  };
}
const sufixoCodigo = r => r.status === "varia" ? " · 🔑 varia" : ` · 🔑 ${r.codigos.filter(([n]) => /^\d/.test(n)).map(([n]) => n).join(" / ")}`;
const ROTULO = { safe: "cofre", door: "porta", garage: "garagem", keypad: "teclado", computer: "computador" };
function codigos(texto) {
  const out = [], vistos = new Set();
  const re = /\b(?:(safe|door|garage|keypad|computer)\s+)?(?:code|pin|password|combo)\b[\s:"“(]*(?:is\s+)?["“]?(\d{3,8})/gi;
  for (const m of String(texto || "").matchAll(re)) {
    if (vistos.has(m[2])) continue;
    vistos.add(m[2]);
    out.push({ num: m[2], rotulo: m[1] ? ROTULO[m[1].toLowerCase()] : "" });
  }
  return out;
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

  const out = [], semCat = {}, listaCodigos = [];
  let fotos = 0, semCodigoCofre = 0;
  for (const p of locs) {
    if (removidos.has(p.id) || !isFinite(p.x) || !isFinite(p.y)) continue;
    let c = categoria(p);
    if (!validas.has(c)) { semCat[c] = (semCat[c] || 0) + 1; c = "outros-pontos"; }
    const { lat, lng } = unidade(p.x, p.y);
    const d = [];
    // código de acesso (cofre, porta, garagem...) em destaque; nos cofres também vai no nome do pin
    const cods = codigos(p.description), semCodigo = /\bno code needed\b/i.test(p.description || "");
    let sufixo = "";
    const pesq = PESQUISA[p.id];
    if (pesq) {
      d.push(...linhasCodigo(pesq));
      sufixo = sufixoCodigo(pesq);
    } else if (cods.length) {
      d.push(`**🔑 Código:** ${cods.map(k => k.rotulo ? `${k.num} (${k.rotulo})` : k.num).join(" · ")}`);
      sufixo = ` · 🔑 ${(cods.find(k => k.rotulo === "cofre") || cods[0]).num}`;
    } else if (c === "cofre") {
      d.push(semCodigo ? "**🔑 Código:** não precisa de código" : "**🔑 Código:** ainda não descoberto.");
      if (semCodigo) sufixo = " · 🔑 sem código";
      else semCodigoCofre++;
    }
    if (p.type && norm(p.type) !== norm(p.name)) d.push(`**${ptTipo(p.type)}**`);
    if (p.area) d.push(`**Área:** ${p.area}`);
    if (p.description) d.push(ptDesc(p.description));
    const f = [];
    if (comFotos && p.screenshot) {
      const src = path.join(fonte, "public", p.screenshot);
      if (existsSync(src)) { const nome = path.basename(p.screenshot); await fs.copyFile(src, path.join(dirFotos, nome)); f.push("mapa/fotos/ogm/" + nome); fotos++; }
    }
    const nomeEn = p.name || p.type || "Sem nome";
    const nomePt = ptNome(nomeEn).replace(/\s*\(((code|pin)\s*\d+|no code)\)/i, "");
    out.push({ id: "o-" + p.id, c, n: nomePt + sufixo, en: nomeEn, lat, lng, d: d.join("\n\n"), f, fonte: "ogm" });
    // item da aba "Códigos" do guia
    if (pesq) listaCodigos.push(itemGuia({ id: p.id, n: nomePt, area: p.area, ...pesq, mapa: "o-" + p.id }));
    else if (cods.length) listaCodigos.push(itemGuia({ id: p.id, n: nomePt, area: p.area, codigos: cods.map(k => [k.num, k.rotulo]), status: "", onde: p.description ? ptDesc(p.description) : "", fontes: ["ogm"], mapa: "o-" + p.id }));
  }
  // pontos novos de codigos.json (lugares com código que a fonte não tinha)
  for (const r of CODIGOS.novos || []) {
    const { lat, lng } = jogoParaLatLng(r.jogo[0], r.jogo[1]);
    out.push({ id: "c-" + r.id, c: "porta-codigo", n: r.n + sufixoCodigo(r), en: r.n, lat, lng, d: linhasCodigo(r).join("\n\n"), f: [], fonte: "codigos" });
    listaCodigos.push(itemGuia({ ...r, mapa: "c-" + r.id }));
  }
  for (const r of CODIGOS.sem_local || []) listaCodigos.push(itemGuia({ ...r, id: "sl-" + norm(r.n).replace(/ /g, "-") }));
  // aba "Códigos" do guia: guia-codigos.js (gerado; não editar à mão)
  listaCodigos.sort((a, b) => (a.reg || "~").localeCompare(b.reg || "~") || a.t.localeCompare(b.t));
  await fs.writeFile(path.join(RAIZ, "guia-codigos.js"), "/* Gerado por ferramentas/importar-opengta6.mjs a partir de codigos.json e das descrições. Não editar à mão. */\nwindow.GUIA_CODIGOS=" + JSON.stringify(listaCodigos, null, 0).replace(/\},\{/g, "},\n{") + ";\n");
  console.log(`Aba Códigos do guia: ${listaCodigos.length} itens`);
  await fs.writeFile(path.join(RAIZ, "mapa/pontos-opengta6.json"), JSON.stringify(out.map(({ en, ...o }) => o)));
  const fPath = path.join(AQUI, "traducao/faltando-opengta6.txt");
  if (faltando.size) { await fs.writeFile(fPath, [...faltando].join("\n")); console.log(`Sem tradução: ${faltando.size} trechos (lista em traducao/faltando-opengta6.txt)`); }
  else { await fs.rm(fPath, { force: true }); console.log("Tradução: 100% coberta"); }

  // tira do GTADB o que já veio daqui (mesmo nome a menos de ~64 m)
  const gPath = path.join(RAIZ, "mapa/pontos-gtadb.json");
  if (existsSync(gPath)) {
    const g = JSON.parse(await fs.readFile(gPath, "utf8"));
    const idx = new Map(); out.forEach(o => { const k = norm(o.en); if (!idx.has(k)) idx.set(k, []); idx.get(k).push(o); });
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
  console.log(`Cofres: ${out.filter(p => p.c === "cofre").length}, sem código conhecido: ${semCodigoCofre}`);
  console.log(`Open GTA 6 Map: ${out.length} pontos, ${fotos} prints, ${reg.length} nomes de lugar`);
  console.log(Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(e => e.join(":")).join("  "));
  if (Object.keys(semCat).length) console.log("Sem categoria no categorias.json (foram para outros-pontos):", semCat);
}
main().catch(e => { console.error(e); process.exit(1); });
