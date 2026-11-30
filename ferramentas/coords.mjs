/* Esquema de coordenadas do mapa.html.
   O mundo do jogo (32 768 m, centro em 0,0, y para o norte) ocupa o tile z8 x=127 y=127 do Web Mercator:
   lng -1.40625 → 0 e lat 0 → 1.40611. */
export const MUNDO = 32768, MEIO = 16384, X0 = 127, Z0 = 8;
const r6 = v => Math.round(v * 1e6) / 1e6;
export const tile2lat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / 2 ** z; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
export function jogoParaLatLng(x, y) {
  const fx = (x + MEIO) / MUNDO, fy = (MEIO - y) / MUNDO;
  return { lat: r6(tile2lat(X0 + fy, Z0)), lng: r6(-1.40625 + fx * 1.40625) };
}
