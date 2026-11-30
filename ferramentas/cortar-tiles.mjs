#!/usr/bin/env node
/*
  Corta uma imagem grande do mapa em tiles para o mapa.html.

  Esquema (o mesmo dos mapas de jogo feitos em MapLibre/Leaflet):
  a imagem inteira ocupa o tile z8 x=127 y=127 do Web Mercator, ou seja
  lng -1.40625 → 0 e lat 0 → 1.40611. No zoom z são 2^(z-8) tiles de 512 px por lado.

  Uso:
    cd ferramentas && npm install
    node cortar-tiles.mjs ../mapa-original.png
    node cortar-tiles.mjs ../mapa-original.png --max 12 --fino 14 --area 0.25,0.12,0.88,0.87
    node cortar-tiles.mjs --teste            (gera uma imagem de grade para testar)

  Opções:
    --saida <pasta>   onde gravar (padrão ../mapa/tiles)
    --max <z>         último zoom do mapa inteiro (padrão: o que a imagem aguenta, até 12)
    --fino <z>        zoom máximo extra só dentro de --area (padrão: nenhum)
    --area x0,y0,x1,y1  recorte do --fino em frações da imagem (0 a 1, origem no canto de cima à esquerda)
    --qualidade <n>   qualidade WebP (padrão 82)
*/
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

sharp.cache(false);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const T = 512;            // tamanho do tile
const Z0 = 8, X0 = 127;   // tile que contém o mapa inteiro
const LNG0 = -1.40625, LNG1 = 0;

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const flag = n => args.includes("--" + n);

// tile y/x -> lat/lng do canto (Web Mercator padrão)
const tile2lng = (x, z) => x / 2 ** z * 360 - 180;
const tile2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
const LAT1 = tile2lat(X0, Z0), LAT0 = tile2lat(X0 + 1, Z0); // 1.40611 e 0
const r6 = v => Math.round(v * 1e6) / 1e6;

async function imagemTeste(dest) {
  const S = 8192, n = 16, c = S / n;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}"><rect width="100%" height="100%" fill="#e9dcc4"/>`;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cor = (i + j) % 2 ? "#d8c7a8" : "#efe4cf";
    svg += `<rect x="${i * c}" y="${j * c}" width="${c}" height="${c}" fill="${cor}" stroke="#7a6a55" stroke-width="4"/>`;
    svg += `<text x="${i * c + c / 2}" y="${j * c + c / 2 + 40}" font-size="120" font-family="Arial" font-weight="bold" text-anchor="middle" fill="#7a6a55">${String.fromCharCode(65 + j)}${i + 1}</text>`;
  }
  svg += `<circle cx="${S / 2}" cy="${S / 2}" r="900" fill="none" stroke="#ff3d7f" stroke-width="30"/><text x="${S / 2}" y="${S / 2 - 1000}" font-size="260" font-family="Arial" font-weight="bold" text-anchor="middle" fill="#ff3d7f">MAPA DE TESTE</text></svg>`;
  await sharp(Buffer.from(svg), { limitInputPixels: false }).png({ compressionLevel: 3 }).toFile(dest);
  return dest;
}

async function main() {
  let src = args.find(a => !a.startsWith("--") && !/^[\d.,]+$/.test(a));
  if (flag("teste")) { src = await imagemTeste(path.join(AQUI, "mapa-teste.png")); console.log("Imagem de teste:", src); }
  if (!src) { console.log("Uso: node cortar-tiles.mjs <imagem-do-mapa> [--max 12] [--fino 14 --area x0,y0,x1,y1]"); process.exit(1); }

  const saida = path.resolve(AQUI, opt("saida", "../mapa/tiles"));
  const q = +opt("qualidade", 82);
  const meta = await sharp(src, { limitInputPixels: false }).metadata();
  const S = Math.max(meta.width, meta.height);
  if (S > 16384) console.warn(`Aviso: imagem de ${S}px usa muita memória (~${Math.round(S * S * 4 / 1e9)} GB). Considere reduzir para 16384.`);

  // deixa quadrada, centralizada, fundo transparente (o mar do mapa.html aparece por baixo)
  const padX = Math.floor((S - meta.width) / 2), padY = Math.floor((S - meta.height) / 2);
  const { data: raw } = await sharp(src, { limitInputPixels: false }).ensureAlpha()
    .extend({ left: padX, right: S - meta.width - padX, top: padY, bottom: S - meta.height - padY, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw().toBuffer({ resolveWithObject: true });
  const base = () => sharp(raw, { raw: { width: S, height: S, channels: 4 }, limitInputPixels: false });

  const zNativo = Z0 + Math.max(0, Math.round(Math.log2(S / T)));
  const zMax = +opt("max", Math.min(12, zNativo));
  const zFino = +opt("fino", 0);
  const area = (opt("area", "0,0,1,1")).split(",").map(Number);

  let total = 0;
  const grava = async (z, x, y, buf) => {
    const dir = path.join(saida, String(z), String(x));
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, y + ".webp"), buf);
    total++;
  };
  const vazio = async buf => { const s = await sharp(buf).stats(); return s.channels[3] && s.channels[3].max === 0; };

  // z7: o mapa ocupa o quarto de baixo à direita do tile 63/63
  {
    const mini = await base().resize(T / 2, T / 2).png().toBuffer();
    const buf = await sharp({ create: { width: T, height: T, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: mini, left: T / 2, top: T / 2 }]).webp({ quality: q }).toBuffer();
    await grava(7, 63, 63, buf);
  }

  const nivel = async (z, recorte) => {
    const n = 2 ** (z - Z0), lado = S / n;
    const [a0, b0, a1, b1] = recorte || [0, 0, 1, 1];
    const i0 = Math.floor(a0 * n), i1 = Math.ceil(a1 * n), j0 = Math.floor(b0 * n), j1 = Math.ceil(b1 * n);
    let feitos = 0;
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      const left = Math.round(i * lado), top = Math.round(j * lado);
      const w = Math.min(S, Math.round((i + 1) * lado)) - left, h = Math.min(S, Math.round((j + 1) * lado)) - top;
      const png = await base().extract({ left, top, width: w, height: h }).resize(T, T, { kernel: "lanczos3" }).png().toBuffer();
      if (await vazio(png)) continue;
      await grava(z, X0 * n + i, X0 * n + j, await sharp(png).webp({ quality: q, alphaQuality: 90 }).toBuffer());
      feitos++;
    }
    console.log(`z${z}: ${feitos} tiles`);
  };

  for (let z = Z0; z <= zMax; z++) await nivel(z);
  for (let z = zMax + 1; z <= zFino; z++) await nivel(z, area);

  // bounds para o mapa.html
  const fx = f => r6(LNG0 + f * (LNG1 - LNG0));
  const fy = f => r6(tile2lat(X0 + f, Z0));
  const info = {
    gerado: new Date().toISOString(), origem: path.basename(src), pixels: S,
    base: { minzoom: 7, maxzoom: zMax, bounds: [LNG0, r6(LAT0), LNG1, r6(LAT1)] },
    fino: zFino > zMax ? { minzoom: zMax + 1, maxzoom: zFino, bounds: [fx(area[0]), fy(area[3]), fx(area[2]), fy(area[1])] } : null,
  };
  await fs.writeFile(path.join(saida, "tiles.json"), JSON.stringify(info, null, 2));
  console.log(`Pronto: ${total} tiles em ${saida}`);
  console.log(`Zoom nativo da imagem: ${zNativo} (acima disso o MapLibre só estica)`);
}

main().catch(e => { console.error(e); process.exit(1); });
