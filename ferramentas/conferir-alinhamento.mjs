/* Confere se os pontos caem no lugar certo: desenha os pinos sobre 3x3 tiles em volta de um ponto.
   Uso: node conferir-alinhamento.mjs <id-do-ponto> <zoom> <saida.jpg>   (ex.: g-L345 14 aero.jpg) */
import sharp from "sharp"; import fs from "node:fs"; import path from "node:path";
const [,, alvo, zs, saida] = process.argv; const z = +zs;
const pts = ["../mapa/pontos-gtadb.json", "../mapa/pontos-opengta6.json", "../mapa/pontos-entrar.json"].filter(f => fs.existsSync(f)).flatMap(f => JSON.parse(fs.readFileSync(f)));
const p = pts.find(x => x.id === alvo);
const lon2x = (lng, z) => (lng + 180) / 360 * 2 ** z;
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
const cx = lon2x(p.lng, z), cy = lat2y(p.lat, z), tx = Math.floor(cx), ty = Math.floor(cy);
const comp = [];
for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const f = `../mapa/tiles/${z}/${tx + i}/${ty + j}.webp`; if (fs.existsSync(f)) comp.push({ input: f, left: (i + 1) * 512, top: (j + 1) * 512 }); }
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1536">`;
for (const q of pts) { const x = (lon2x(q.lng, z) - tx + 1) * 512, y = (lat2y(q.lat, z) - ty + 1) * 512; if (x < 0 || y < 0 || x > 1536 || y > 1536) continue;
  const me = q.id === alvo; svg += `<circle cx="${x}" cy="${y}" r="${me ? 14 : 7}" fill="${me ? "#ff3d7f" : q.c === "entrar" ? "#ff3d7f" : q.fonte === "ogm" ? "#7CFC00" : "#ffc23d"}" stroke="#000" stroke-width="2"/>`;
  svg += `<text x="${x + 10}" y="${y - 8}" font-size="${me ? 22 : 13}" font-family="Arial" fill="#000" stroke="#fff" stroke-width="3" paint-order="stroke">${q.n.split(",")[0].replace(/&/g, "&amp;").replace(/</g, "")}</text>`; }
svg += "</svg>"; comp.push({ input: Buffer.from(svg), left: 0, top: 0 });
await sharp({ create: { width: 1536, height: 1536, channels: 3, background: "#2f90b0" } }).composite(comp).jpeg({ quality: 80 }).toFile(saida);
console.log(p.n, "z", z, "tile", tx, ty);
