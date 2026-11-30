/* Service worker do Mapa GTA VI: deixa o app instalável e funcionando sem internet.
   - Páginas e dados (HTML, JS, JSON): rede primeiro, cache se estiver sem internet (assim as atualizações chegam).
   - Tiles do mapa, fotos, ícones e bibliotecas: cache primeiro (não mudam), guardados conforme você navega.
   - Mensagem {tipo:"baixar-mapa", ate: 13} baixa de uma vez os tiles até esse zoom para usar offline. */
const VERSAO = "v2";
// tiles e mídia têm nome fixo: trocar a VERSAO atualiza as páginas sem apagar o mapa salvo
const CACHE_APP = "app-" + VERSAO, CACHE_TILES = "tiles-v1", CACHE_MIDIA = "midia-v1";

const APP = [
  "./", "./index.html", "./mapa.html", "./guia-dados.js", "./guia-codigos.js", "./guia-listas.js", "./manifest.webmanifest",
  "./mapa/categorias.json", "./mapa/pontos.json", "./mapa/pontos-gtadb.json", "./mapa/pontos-opengta6.json",
  "./mapa/pontos-entrar.json", "./mapa/regioes.json", "./mapa/listas.json", "./mapa/tiles/tiles.json",
  "./icone-192.png", "./icone-512.png",
  "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js", "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE_APP).then(c => Promise.allSettled(APP.map(u => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![CACHE_APP, CACHE_TILES, CACHE_MIDIA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const ehTile = u => /\/mapa\/tiles\/\d+\/\d+\/\d+\.webp$/.test(u.pathname);
const ehMidia = u => /\.(jpe?g|png|webp|woff2?|ttf)$/i.test(u.pathname) || u.hostname.includes("fonts.") || u.hostname === "unpkg.com";

async function cacheaPrimeiro(req, nome) {
  const c = await caches.open(nome);
  const achou = await c.match(req, { ignoreSearch: true });
  if (achou) return achou;
  const r = await fetch(req);
  if (r.ok || r.type === "opaque") c.put(req, r.clone());
  return r;
}
async function redePrimeiro(req) {
  const c = await caches.open(CACHE_APP);
  try {
    const r = await fetch(req);
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (err) {
    const achou = await c.match(req, { ignoreSearch: true });
    if (achou) return achou;
    if (req.mode === "navigate") return (await c.match("./mapa.html")) || Response.error();
    throw err;
  }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (ehTile(u)) { e.respondWith(cacheaPrimeiro(req, CACHE_TILES).catch(() => new Response("", { status: 404 }))); return; }
  if (u.origin === location.origin && !ehMidia(u)) { e.respondWith(redePrimeiro(req)); return; }
  if (ehMidia(u)) { e.respondWith(cacheaPrimeiro(req, CACHE_MIDIA)); return; }
});

/* baixar o mapa para usar offline: todos os tiles até o zoom pedido */
self.addEventListener("message", e => {
  if (!e.data || e.data.tipo !== "baixar-mapa") return;
  e.waitUntil(baixarMapa(e.data.ate || 13, e.source));
});
async function baixarMapa(ate, cliente) {
  const base = new URL("./mapa/tiles/", self.registration.scope);
  const lista = [];
  // o mapa inteiro é o tile z8 127/127: no zoom z são 2^(z-8) tiles por lado
  lista.push(`7/63/63.webp`);
  for (let z = 8; z <= ate; z++) {
    const n = 2 ** (z - 8), x0 = 127 * n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lista.push(`${z}/${x0 + i}/${x0 + j}.webp`);
  }
  const c = await caches.open(CACHE_TILES);
  let feitos = 0, ok = 0;
  const avisa = fim => cliente && cliente.postMessage({ tipo: "progresso-mapa", feitos, total: lista.length, ok, fim });
  const fila = lista.slice();
  async function trabalhador() {
    while (fila.length) {
      const t = fila.shift(), url = new URL(t, base).href;
      try {
        if (!(await c.match(url))) { const r = await fetch(url); if (r.ok) { await c.put(url, r); ok++; } } else ok++;
      } catch (_) { /* tile que não existe (mar) ou sem rede: segue */ }
      feitos++;
      if (feitos % 25 === 0) avisa(false);
    }
  }
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  avisa(true);
}
