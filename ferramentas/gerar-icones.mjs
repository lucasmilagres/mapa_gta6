#!/usr/bin/env node
/* Gera os ícones do app (icone-192.png, icone-512.png, icone-maskable-512.png, apple-touch-icon.png). */
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// pino de mapa branco sobre o degradê rosa→laranja do guia, com "VI" dentro
const svg = (tam, margem) => `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 512 512">
 <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff3d7f"/><stop offset="1" stop-color="#ff7a59"/></linearGradient></defs>
 <rect width="512" height="512" rx="${margem ? 0 : 112}" fill="url(#g)"/>
 <g transform="translate(256 ${margem ? 262 : 258}) scale(${margem ? 0.78 : 1})">
  <path d="M0 190 C -40 120 -150 40 -150 -40 A150 150 0 1 1 150 -40 C 150 40 40 120 0 190 Z" fill="#fff"/>
  <circle cx="0" cy="-40" r="92" fill="#0b6e79"/>
  <text x="0" y="-2" text-anchor="middle" font-family="Impact, Anton, Arial Black, sans-serif" font-size="112" font-weight="900" fill="#ffc23d">VI</text>
 </g>
</svg>`;

const sai = [["icone-192.png", 192, false], ["icone-512.png", 512, false], ["icone-maskable-512.png", 512, true], ["apple-touch-icon.png", 180, true]];
for (const [nome, tam, maskable] of sai) {
  await sharp(Buffer.from(svg(tam, maskable))).resize(tam, tam).png().toFile(path.join(RAIZ, nome));
  console.log("ok", nome);
}
