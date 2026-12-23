// Esculpe os corpos por fórmula: cada parte é uma função de distância (negativa por dentro),
// que vira malha com o método "surface nets". Assim o jogo não precisa baixar modelos 3D.
import { BufferGeometry, BufferAttribute } from './vendor/three.min.js';

/* ---------- formas básicas ---------- */

export const esfera = (x, y, z, r) => Math.hypot(x, y, z) - r;
export function elipse(x, y, z, a, b, c) {
  const k = Math.hypot(x / a, y / b, z / c);
  return (k - 1) * Math.min(a, b, c) * (k < 1 ? 1 : 0.9);
}
// Cilindro arredondado entre dois pontos, com raio diferente em cada ponta.
export function membro(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ra + (rb - ra) * t);
}
export function caixa(x, y, z, a, b, c, r) {
  const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
export function unir(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export const cavar = (a, b, k) => -unir(-a, b, k);

/* ---------- ruído ---------- */

const sorte = (x, y, z) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(sorte(i, j, k), sorte(i + 1, j, k), u), l(sorte(i, j + 1, k), sorte(i + 1, j + 1, k), u), v),
    l(l(sorte(i, j, k + 1), sorte(i + 1, j, k + 1), u), l(sorte(i, j + 1, k + 1), sorte(i + 1, j + 1, k + 1), u), v), w);
}
export const ruidoDuplo = (x, y, z) => ruido(x, y, z) * 0.65 + ruido(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.35;

/* ---------- malha ---------- */

// forma(x, y, z): distância. pintar(x, y, z): [r, g, b, brasa]. limites: [x0, y0, z0, x1, y1, z1].
export function esculpir(forma, pintar, limites, passo) {
  const [x0, y0, z0, x1, y1, z1] = limites;
  const nx = Math.ceil((x1 - x0) / passo) + 1, ny = Math.ceil((y1 - y0) / passo) + 1, nz = Math.ceil((z1 - z0) / passo) + 1;
  const campo = new Float32Array(nx * ny * nz), em = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    campo[em(i, j, k)] = forma(x0 + i * passo, y0 + j * passo, z0 + k * passo);
  }
  const indice = new Int32Array(campo.length).fill(-1), pos = [], faces = [];
  const cantos = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let dentro = 0;
    for (let c = 0; c < 8; c++) {
      cantos[c] = campo[em(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
      if (cantos[c] < 0) dentro++;
    }
    if (dentro === 0 || dentro === 8) continue;
    // O vértice fica na média dos pontos em que a superfície cruza as arestas do cubo.
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
      if (c & bit) continue;
      const a = cantos[c], b = cantos[c | bit];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      sx += (c & 1) + (bit === 1 ? t : 0);
      sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
      sz += (c >> 2) + (bit === 4 ? t : 0);
      n++;
    }
    indice[em(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * passo, y0 + (j + sy / n) * passo, z0 + (k + sz / n) * passo);
  }
  const quadrado = (a, b, c, d, virar) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (virar) faces.push(a, c, b, a, d, c);
    else faces.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const d = campo[em(i, j, k)] < 0;
    if (d !== campo[em(i + 1, j, k)] < 0) quadrado(indice[em(i, j - 1, k - 1)], indice[em(i, j, k - 1)], indice[em(i, j, k)], indice[em(i, j - 1, k)], !d);
    if (d !== campo[em(i, j + 1, k)] < 0) quadrado(indice[em(i - 1, j, k - 1)], indice[em(i - 1, j, k)], indice[em(i, j, k)], indice[em(i, j, k - 1)], !d);
    if (d !== campo[em(i, j, k + 1)] < 0) quadrado(indice[em(i - 1, j - 1, k)], indice[em(i, j - 1, k)], indice[em(i, j, k)], indice[em(i - 1, j, k)], !d);
  }
  const total = pos.length / 3;
  const normais = new Float32Array(total * 3), cores = new Float32Array(total * 3), brasa = new Float32Array(total);
  const e = passo * 0.6;
  for (let v = 0; v < total; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const gx = forma(x + e, y, z) - forma(x - e, y, z), gy = forma(x, y + e, z) - forma(x, y - e, z), gz = forma(x, y, z + e) - forma(x, y, z - e);
    const g = Math.hypot(gx, gy, gz) || 1;
    normais.set([gx / g, gy / g, gz / g], v * 3);
    // Reentrâncias ficam mais escuras, como sujeira acumulada.
    const fundo = forma(x + gx / g * 0.03, y + gy / g * 0.03, z + gz / g * 0.03) / 0.03;
    const luz = Math.max(0.25, Math.min(1, fundo));
    const [r, gr, b, br] = pintar(x, y, z);
    cores.set([r * luz, gr * luz, b * luz], v * 3);
    brasa[v] = br;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(normais, 3));
  geo.setAttribute('color', new BufferAttribute(cores, 3));
  geo.setAttribute('brasa', new BufferAttribute(brasa, 1));
  geo.setIndex(faces);
  return geo;
}
