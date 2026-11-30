#!/usr/bin/env node
/*
  Acha no mapa os prédios azul-escuro (no mapa oficial, azul-escuro = dá para entrar; azul-claro = não dá)
  e cria um pin em cada um: mapa/pontos-entrar.json, categoria "entrar".

  Como funciona: junta os tiles do zoom 13 (2 m por pixel), marca os pixels com a cor do azul-escuro,
  agrupa os pixels vizinhos em prédios e põe o pin no meio de cada um. O nome vem do lugar conhecido
  mais perto (GTADB / Open GTA 6 Map) ou do bairro.

  Rode depois dos importadores:  node detectar-predios.mjs [--min 40]
  (--min = área mínima do prédio em pixels do zoom 13; 40 px ≈ 160 m²)
*/
import sharp from "sharp";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..");
const Z = 13, T = 512;
const args = process.argv.slice(2);
const MIN = +(args[args.indexOf("--min") + 1] || 40) || 40;

// cor do azul-escuro dos prédios onde dá para entrar (o azul-claro tem R acima de ~160; a água tem G bem maior que R)
const escuro = (r, g, b) => r >= 120 && r <= 158 && g >= 145 && g <= 175 && b >= 175 && b <= 202 && b - r >= 28 && g - r <= 30; // g - r alto = água (lagos/piscinas)

const dir = path.join(RAIZ, "mapa/tiles", String(Z));
const xs = (await fs.readdir(dir)).map(Number).filter(n => !isNaN(n));
const tiles = [];
for (const x of xs) for (const f of await fs.readdir(path.join(dir, String(x)))) tiles.push([x, parseInt(f)]);
const x0 = Math.min(...tiles.map(t => t[0])), y0 = Math.min(...tiles.map(t => t[1]));
const W = (Math.max(...tiles.map(t => t[0])) - x0 + 1) * T, H = (Math.max(...tiles.map(t => t[1])) - y0 + 1) * T;
const mask = new Uint8Array(W * H);

for (const [x, y] of tiles) {
  const { data, info } = await sharp(path.join(dir, String(x), y + ".webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const ox = (x - x0) * T, oy = (y - y0) * T;
  for (let j = 0; j < info.height; j++) for (let i = 0; i < info.width; i++) {
    const k = (j * info.width + i) * 3;
    if (escuro(data[k], data[k + 1], data[k + 2])) mask[(oy + j) * W + ox + i] = 1;
  }
}

// agrupa pixels vizinhos (4-conectado) em prédios
const lab = new Int32Array(W * H);
const pilha = new Int32Array(W * H);
const predios = [];
let id = 0;
for (let p = 0; p < W * H; p++) {
  if (!mask[p] || lab[p]) continue;
  id++;
  let topo = 0, area = 0, sx = 0, sy = 0, minx = W, maxx = 0, miny = H, maxy = 0;
  pilha[topo++] = p; lab[p] = id;
  while (topo) {
    const q = pilha[--topo], qx = q % W, qy = (q / W) | 0;
    area++; sx += qx; sy += qy;
    if (qx < minx) minx = qx; if (qx > maxx) maxx = qx; if (qy < miny) miny = qy; if (qy > maxy) maxy = qy;
    for (const v of [q - 1, q + 1, q - W, q + W]) {
      if (v < 0 || v >= W * H || !mask[v] || lab[v]) continue;
      if ((v === q - 1 && qx === 0) || (v === q + 1 && qx === W - 1)) continue;
      lab[v] = id; pilha[topo++] = v;
    }
  }
  const lw = maxx - minx + 1, lh = maxy - miny + 1;
  if (area < MIN || lw < 4 || lh < 4 || area / (lw * lh) < 0.25) continue; // tira ruído, bordas finas e linhas
  // centro dentro do prédio (para prédio em L o centróide pode cair fora: pega o pixel do prédio mais perto)
  let cx = sx / area, cy = sy / area;
  if (lab[Math.round(cy) * W + Math.round(cx)] !== id) {
    let melhor = Infinity, bx = cx, by = cy;
    for (let j = miny; j <= maxy; j++) for (let i = minx; i <= maxx; i++) if (lab[j * W + i] === id) {
      const d = (i - cx) ** 2 + (j - cy) ** 2; if (d < melhor) { melhor = d; bx = i; by = j; }
    }
    cx = bx; cy = by;
  }
  predios.push({ id, area, cx, cy });
}

// pixel global -> lat/lng
const mundo = 2 ** Z * T;
const paraLatLng = (px, py) => {
  const gx = x0 * T + px, gy = y0 * T + py;
  const n = Math.PI - 2 * Math.PI * gy / mundo;
  return { lat: Math.round(180 / Math.PI * Math.atan(Math.sinh(n)) * 1e6) / 1e6, lng: Math.round((gx / mundo * 360 - 180) * 1e6) / 1e6 };
};
const paraPixel = (lat, lng) => {
  const gx = (lng + 180) / 360 * mundo, r = lat * Math.PI / 180;
  const gy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * mundo;
  return [Math.round(gx - x0 * T), Math.round(gy - y0 * T)];
};

// nomes: lugares conhecidos que caem dentro do prédio (ou a até ~16 m), senão o bairro mais perto
const ler = async f => existsSync(f) ? JSON.parse(await fs.readFile(f, "utf8")) : [];
const gtadb = await ler(path.join(RAIZ, "mapa/pontos-gtadb.json"));
const ogm = await ler(path.join(RAIZ, "mapa/pontos-opengta6.json"));
const regioes = (await ler(path.join(RAIZ, "mapa/regioes.json"))).filter(r => r.t === "district" || r.t === "area");
const doPredio = new Map(); // id do prédio -> [nomes]
const labPerto = (lat, lng) => {
  const [px, py] = paraPixel(lat, lng);
  for (let r = 0; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = px + dx, y = py + dy;
    if (x >= 0 && y >= 0 && x < W && y < H && lab[y * W + x]) return lab[y * W + x];
  }
  return 0;
};
const NOME_UTIL = ["entrar", "hotel", "loja", "mercado", "roupa", "comida", "bar", "banco", "hospital", "policia", "governo", "lazer", "marco", "beleza", "oficina", "posto", "ammu", "joalheria", "esconderijo", "personagem"];
const nomeLimpo = n => String(n).split(" · 🔑")[0].split(",")[0].trim();
for (const p of [...gtadb, ...ogm]) {
  if (!NOME_UTIL.includes(p.c) && p.c !== "cofre" && p.c !== "assalto-loja" && p.c !== "vitrine") continue;
  const l = labPerto(p.lat, p.lng);
  if (!l) continue;
  if (!doPredio.has(l)) doPredio.set(l, []);
  // nome de cofre/assalto só serve se não tiver outro (o prédio se chama pela loja, hotel etc.)
  doPredio.get(l).push({ n: nomeLimpo(p.n), peso: ["cofre", "assalto-loja", "vitrine", "entrar"].includes(p.c) ? 1 : 0 });
}
for (const [k, v] of doPredio) doPredio.set(k, v.sort((a, b) => a.peso - b.peso));
const bairro = (lat, lng) => {
  let melhor = null, d0 = Infinity;
  for (const r of regioes) { const d = (r.lat - lat) ** 2 + (r.lng - lng) ** 2; if (d < d0) { d0 = d; melhor = r; } }
  return melhor ? String(melhor.n).replace(/\n/g, " ") : "";
};

// os pins "entrar" do GTADB que caem num prédio detectado viram nome desse prédio (e saem do arquivo do GTADB)
const gtadbFica = gtadb.filter(p => p.c !== "entrar" || !labPerto(p.lat, p.lng));
const out = predios.map(b => {
  const { lat, lng } = paraLatLng(b.cx, b.cy);
  const lista = doPredio.get(b.id) || [], nomes = [...new Set(lista.map(x => x.n))];
  const nomeBom = (lista.find(x => x.peso === 0) || {}).n;
  const m2 = Math.round(b.area * 4);
  return {
    id: "e-" + b.id, c: "entrar", n: nomeBom || `Prédio que dá para entrar · ${bairro(lat, lng)}`, lat, lng,
    d: [`**🚪 Dá para entrar** (prédio azul-escuro no mapa oficial)`, nomes.length > (nomeBom ? 1 : 0) ? `**Aqui dentro:** ${nomes.slice(0, 6).join(", ")}` : "", `Área aproximada: ${m2.toLocaleString("pt-BR")} m²`].filter(Boolean).join("\n\n"),
    f: [], fonte: "mapa",
  };
});
await fs.writeFile(path.join(RAIZ, "mapa/pontos-entrar.json"), JSON.stringify(out));
await fs.writeFile(path.join(RAIZ, "mapa/pontos-gtadb.json"), JSON.stringify(gtadbFica));
console.log(`Prédios azul-escuro: ${out.length} (com nome de lugar: ${out.filter(p => !p.n.startsWith("Prédio que")).length})`);
console.log(`Pins "entrar" do GTADB absorvidos: ${gtadb.length - gtadbFica.length}, ficam ${gtadbFica.filter(p => p.c === "entrar").length} fora dos prédios detectados`);
