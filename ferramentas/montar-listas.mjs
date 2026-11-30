#!/usr/bin/env node
/*
  Monta as listas especiais (ferramentas/listas.json) com os pontos atuais do mapa:
   - mapa/listas.json  → painel "📋 Coleções" do mapa (seção Listas especiais)
   - guia-listas.js    → abas do guia (Carros e garagens grátis, Troféus no mapa, Perdíveis)
  Rode por último, depois dos importadores e do detectar-predios.mjs.
*/
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..");
const ler = async f => JSON.parse(await fs.readFile(path.join(RAIZ, f), "utf8"));
const { listas } = JSON.parse(await fs.readFile(path.join(AQUI, "listas.json"), "utf8"));
const pontos = [...await ler("mapa/pontos-opengta6.json"), ...await ler("mapa/pontos-gtadb.json"), ...await ler("mapa/pontos-entrar.json")];
const porId = new Map(pontos.map(p => [p.id, p]));
const valorMax = p => { const m = (p.d || "").match(/Valor do roubo: \$([\d.]+) a \$([\d.]+)/); return m ? +m[2].replace(/\./g, "") : 0; };
const nomeLimpo = n => String(n).split(" · 🔑")[0];

const saida = [], guia = [], faltam = [];
for (const L of listas) {
  let itens = [];
  if (L.itens) for (const it of L.itens) { if (porId.has(it.id)) itens.push(it); else faltam.push(`${L.id}: ${it.id}`); }
  if (L.categoria) itens = pontos.filter(p => p.c === L.categoria).map(p => ({ id: p.id }));
  if (L.ranking) itens = pontos.filter(valorMax).sort((a, b) => valorMax(b) - valorMax(a)).slice(0, L.ranking.quantos)
    .map(p => ({ id: p.id, nota: `Até $${valorMax(p).toLocaleString("pt-BR")}` }));
  saida.push({ id: L.id, nome: L.nome, icone: L.icone, cor: L.cor, descricao: L.descricao, fontes: L.fontes,
    itens: itens.map(it => ({ id: it.id, nota: [it.t, it.cap && `${it.cap} · até ${it.prazo}`, it.nota].filter(Boolean).join(" — ") })),
    sem_local: (L.sem_local || []).map(s => ({ t: s.t, nota: [s.cap && `${s.cap} · até ${s.prazo}`, s.nota].filter(Boolean).join(" — ") })) });

  // abas do guia
  if (L.guia) {
    const src = [L.fontes.map(f => f[0]).join(", "), L.fontes[0][1]];
    const cat = L.guia === "Perdíveis" ? "perdiveis" : L.guia === "Troféus no mapa" ? "trofeus" : "gratis";
    const tag = it => it.cap ? `${it.cap} · até ${it.prazo}` : (L.id === "trofeus" ? "Troféu" : L.nome);
    for (const it of itens) {
      const p = porId.get(it.id);
      guia.push({ c: cat, id: `${L.id}-${it.id}`, t: it.t || nomeLimpo(p.n), reg: ((p.d || "").match(/\*\*Área:\*\* ([^\n]+)/) || [])[1] || "Leonida",
        cap: tag(it), rec: L.icone + " " + (it.t ? nomeLimpo(p.n) : L.nome), where: it.nota || "", steps: [], warn: "", img: [], src, mapa: it.id });
    }
    for (const s of L.sem_local || []) guia.push({ c: cat, id: `${L.id}-${s.t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-")}`, t: s.t, reg: "Leonida",
      cap: tag(s), rec: L.icone + " " + L.nome, where: s.nota, steps: [], warn: "", img: [], src });
  }
}
await fs.writeFile(path.join(RAIZ, "mapa/listas.json"), JSON.stringify(saida));
const abas = [...new Set(listas.filter(l => l.guia).map(l => l.guia))].map(n => ({ id: n === "Perdíveis" ? "perdiveis" : n === "Troféus no mapa" ? "trofeus" : "gratis", n: { "Perdíveis": "⚠️ Perdíveis", "Troféus no mapa": "🏆 Troféus no mapa" }[n] || "🎁 Carros e garagens grátis" }));
await fs.writeFile(path.join(RAIZ, "guia-listas.js"), "/* Gerado por ferramentas/montar-listas.mjs a partir de listas.json. Não editar à mão. */\nwindow.GUIA_LISTAS_C=" + JSON.stringify(abas) + ";\nwindow.GUIA_LISTAS=" + JSON.stringify(guia).replace(/\},\{/g, "},\n{") + ";\n");
console.log(saida.map(l => `${l.icone} ${l.nome}: ${l.itens.length} no mapa${l.sem_local.length ? `, ${l.sem_local.length} sem local` : ""}`).join("\n"));
console.log(`Guia: ${guia.length} itens em ${abas.length} abas`);
if (faltam.length) console.log("Ids que não existem mais no mapa:", faltam.join(", "));
