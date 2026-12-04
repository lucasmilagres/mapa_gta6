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
// ---- guia de missões (ferramentas/missoes.json): aba 🎯 Missões no guia + lista no mapa
const M = JSON.parse(await fs.readFile(path.join(AQUI, "missoes.json"), "utf8"));
const srcM = [M.fontes.map(f => f[0]).join(", "), M.fontes[0][1]];
const nM = n => n === 1 ? "1 missão" : `${n} missões`;
M.principais.forEach((c, i) => guia.push({ c: "missoes", id: `missao-historia-${i + 1}`, t: c.titulo, reg: "História principal", cap: c.cap,
  rec: `🎯 ${nM(c.missoes.length)}`, h1: "Resumo", where: c.resumo, h2: "Missões em ordem", steps: c.missoes, warn: c.aviso || "", img: [], src: srcM }));
const listaM = [];
for (const s of M.secundarias) {
  const temPonto = s.mapa && porId.has(s.mapa);
  if (s.mapa && !temPonto) faltam.push(`missoes: ${s.mapa}`);
  const extra = [s.recompensa && `Recompensa: ${s.recompensa}.`, s.trofeu && `Troféu: ${s.trofeu}.`].filter(Boolean).join(" ");
  const warn = [s.perdivel && `Perdível: faça antes de ${s.perdivel}.`, s.prazo && `${s.prazo}.`].filter(Boolean).join(" ");
  guia.push({ c: "missoes", id: `missao-${s.id}`, t: s.quem, reg: s.area, cap: `${s.cap}${s.personagem ? " · " + s.personagem : ""}`,
    rec: `🎯 ${nM(s.missoes.length)}${s.trofeu ? " · 🏆" : ""}`, h1: "Onde começa", where: [s.como, extra].filter(Boolean).join(" "),
    h2: "Missões em ordem", steps: s.missoes, warn, img: [], src: srcM, ...(temPonto ? { mapa: s.mapa } : {}) });
  if (temPonto) listaM.push({ id: s.mapa, nota: [s.quem, s.cap, s.missoes.join(", "), s.trofeu && `troféu ${s.trofeu}`, warn].filter(Boolean).join(" — ") });
}
const O = M.opcionais;
guia.push({ c: "missoes", id: "missao-opcionais", t: O.titulo, reg: "História principal", cap: "Vários capítulos", rec: `🎯 ${nM(O.missoes.length)}`,
  h1: "Resumo", where: O.resumo, h2: "Missões", steps: O.missoes, warn: O.aviso, img: [], src: srcM });
saida.push({ id: "missoes", nome: "Missões secundárias (onde começam)", icone: "🎯", cor: "#e4572e",
  descricao: "Onde começa cada linha de missões secundárias. A lista completa, com a história principal, está na aba Missões do guia.",
  fontes: M.fontes, itens: listaM,
  sem_local: M.secundarias.filter(s => !(s.mapa && porId.has(s.mapa))).map(s => ({ t: s.quem, nota: [s.cap, s.area, s.missoes.join(", ")].join(" — ") })) });

await fs.writeFile(path.join(RAIZ, "mapa/listas.json"), JSON.stringify(saida));
const abas = [...new Set(listas.filter(l => l.guia).map(l => l.guia))].map(n => ({ id: n === "Perdíveis" ? "perdiveis" : n === "Troféus no mapa" ? "trofeus" : "gratis", n: { "Perdíveis": "⚠️ Perdíveis", "Troféus no mapa": "🏆 Troféus no mapa" }[n] || "🎁 Carros e garagens grátis" }));
abas.unshift({ id: "missoes", n: "🎯 Missões" });
await fs.writeFile(path.join(RAIZ, "guia-listas.js"), "/* Gerado por ferramentas/montar-listas.mjs a partir de listas.json. Não editar à mão. */\nwindow.GUIA_LISTAS_C=" + JSON.stringify(abas) + ";\nwindow.GUIA_LISTAS=" + JSON.stringify(guia).replace(/\},\{/g, "},\n{") + ";\n");
console.log(saida.map(l => `${l.icone} ${l.nome}: ${l.itens.length} no mapa${l.sem_local.length ? `, ${l.sem_local.length} sem local` : ""}`).join("\n"));
console.log(`Guia: ${guia.length} itens em ${abas.length} abas`);
if (faltam.length) console.log("Ids que não existem mais no mapa:", faltam.join(", "));
