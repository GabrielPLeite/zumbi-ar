// As peças: corpo dos inimigos, cabeças, armas e os punhos do jogador.
import {
  Group, Mesh, MeshStandardMaterial, CylinderGeometry, ConeGeometry, TorusGeometry, ExtrudeGeometry, Shape, Color,
} from './vendor/three.min.js';
import { esfera, elipse, membro, caixa, unir, cavar, ruido, ruidoDuplo, esculpir } from './escultura.js';

const PASSO = 0.0115;
const respirar = () => new Promise((ok) => setTimeout(ok)); // deixa a tela de carregamento viva

/* ---------- pinturas ---------- */

// Fendas em brasa: a linha onde o ruído cruza o meio.
function fenda(x, y, z, escala = 7) {
  const n = Math.abs(ruidoDuplo(x * escala + 3, y * escala, z * escala + 9) - 0.5);
  const onde = ruido(x * 3 + 20, y * 3, z * 3);
  return Math.max(0, 1 - n / 0.022) * Math.max(0, Math.min(1, (onde - 0.42) * 6));
}
function pele(x, y, z) {
  const n = ruidoDuplo(x * 16, y * 16, z * 16), m = ruido(x * 5, y * 5 + 4, z * 5);
  const f = fenda(x, y, z), c = (0.2 + n * 0.2) * (1 - f * 0.6);
  return [c * (1.05 + m * 0.25), c * 0.9, c * 0.82, f];
}
function couro(x, y, z) {
  const n = ruidoDuplo(x * 22, y * 9, z * 22);
  return [0.07 + n * 0.07, 0.052 + n * 0.045, 0.042 + n * 0.03, 0];
}
function ferro(x, y, z) {
  const n = ruidoDuplo(x * 18, y * 18, z * 18), ferrugem = Math.max(0, n - 0.5) * 1.6;
  return [0.17 + n * 0.12 + ferrugem * 0.16, 0.165 + n * 0.1 + ferrugem * 0.03, 0.17 + n * 0.09 - ferrugem * 0.05, 0];
}
const pano = (tom) => (x, y, z) => {
  const n = ruidoDuplo(x * 30, y * 12, z * 30);
  return [tom[0] * (0.6 + n * 0.8), tom[1] * (0.6 + n * 0.8), tom[2] * (0.6 + n * 0.8), 0];
};

/* ---------- partes do corpo ---------- */

const PARTES = {
  // Origem na cintura.
  torso: {
    limites: [-0.36, -0.14, -0.24, 0.36, 0.72, 0.26],
    forma(x, y, z) {
      const s = Math.abs(x);
      let d = elipse(x, y - 0.36, z + 0.01, 0.235, 0.25, 0.155);                         // caixa torácica
      d = unir(d, elipse(x, y - 0.08, z, 0.17, 0.2, 0.125), 0.09);                       // abdome
      d = unir(d, elipse(s - 0.095, y - 0.43, z - 0.1, 0.115, 0.085, 0.06), 0.035);      // peitoral
      d = unir(d, membro(s, y, z, 0.02, 0.64, -0.02, 0.22, 0.54, -0.02, 0.07, 0.085), 0.07); // trapézio e ombro
      d = unir(d, membro(x, y, z, 0, 0.52, 0, 0, 0.7, 0.03, 0.075, 0.062), 0.05);        // pescoço
      d = unir(d, elipse(s - 0.16, y - 0.3, z + 0.08, 0.09, 0.2, 0.08), 0.05);           // costas
      for (const h of [0.02, 0.105, 0.19]) d = unir(d, elipse(s - 0.045, y - h, z - 0.108, 0.043, 0.04, 0.03), 0.018); // abdominais
      for (const h of [0.25, 0.3, 0.35]) d = cavar(d, membro(s, y, z, 0.12, h, 0.15, 0.24, h + 0.05, 0.03, 0.007, 0.006), 0.022); // costelas
      d = cavar(d, membro(x, y, z, 0, 0.0, 0.142, 0, 0.5, 0.165, 0.006, 0.008), 0.03);   // linha do meio
      // Tira de couro cruzada no peito.
      const tira = Math.abs(x * 0.62 + (y - 0.32) * 0.78) - 0.035;
      d = Math.min(d, Math.max(d - 0.014, tira));
      // Cinturão largo.
      d = Math.min(d, Math.max(elipse(x, y + 0.02, z, 0.205, 0.5, 0.165), Math.abs(y + 0.045) - 0.06));
      return d - (ruidoDuplo(x * 24, y * 24, z * 24) - 0.5) * 0.008 + fenda(x, y, z) * 0.006;
    },
    pintar(x, y, z) {
      if (y < 0.022 || Math.abs(x * 0.62 + (y - 0.32) * 0.78) < 0.036) return couro(x, y, z);
      return pele(x, y, z);
    },
  },
  // Origem no ombro, pendurado para baixo.
  braco: {
    limites: [-0.13, -0.38, -0.14, 0.13, 0.13, 0.14],
    forma(x, y, z) {
      let d = membro(x, y, z, 0, 0, 0, 0, -0.31, 0, 0.08, 0.052);
      d = unir(d, elipse(x, y + 0.02, z, 0.098, 0.115, 0.098), 0.05);
      d = unir(d, elipse(x, y + 0.17, z - 0.032, 0.056, 0.1, 0.052), 0.03);
      d = unir(d, elipse(x, y + 0.16, z + 0.035, 0.055, 0.12, 0.05), 0.03);
      return d - (ruidoDuplo(x * 24, y * 24, z * 24) - 0.5) * 0.008 + fenda(x, y, z) * 0.006;
    },
    pintar: pele,
  },
  // Origem no cotovelo; a mão fechada fica na ponta.
  antebraco: {
    limites: [-0.11, -0.42, -0.11, 0.11, 0.09, 0.12],
    forma(x, y, z) {
      let d = membro(x, y, z, 0, 0, 0, 0, -0.27, 0, 0.056, 0.038);
      d = unir(d, elipse(x, y + 0.085, z, 0.066, 0.11, 0.062), 0.03);
      d = Math.min(d, membro(x, y, z, 0, -0.12, 0, 0, -0.25, 0, 0.066, 0.05) + Math.max(0, Math.sin(y * 190)) * 0.004); // bracelete
      d = unir(d, caixa(x, y + 0.335, z - 0.012, 0.046, 0.052, 0.05, 0.026), 0.02);
      for (let i = 0; i < 4; i++) d = unir(d, esfera(x, y + 0.3 + i * 0.024, z - 0.058, 0.0165), 0.008);
      return d - (ruidoDuplo(x * 26, y * 26, z * 26) - 0.5) * 0.006;
    },
    pintar: (x, y, z) => (y < -0.11 && y > -0.27 ? couro(x, y, z) : pele(x, y, z)),
  },
  // Origem no quadril.
  coxa: {
    limites: [-0.15, -0.52, -0.16, 0.15, 0.14, 0.16],
    forma(x, y, z) {
      let d = membro(x, y, z, 0, 0, 0, 0, -0.45, 0, 0.118, 0.07);
      d = unir(d, elipse(x, y + 0.18, z - 0.03, 0.1, 0.2, 0.09), 0.05);
      const pregas = Math.sin(x * 60 + y * 25 + ruido(x * 9, y * 9, z * 9) * 6) * 0.005;
      return d + pregas - (ruidoDuplo(x * 14, y * 14, z * 14) - 0.5) * 0.018;
    },
    pintar: couro,
  },
  // Origem no joelho.
  canela: {
    limites: [-0.12, -0.52, -0.13, 0.12, 0.1, 0.24],
    forma(x, y, z) {
      let d = membro(x, y, z, 0, 0, 0, 0, -0.42, 0, 0.072, 0.05);
      d = unir(d, elipse(x, y + 0.14, z + 0.025, 0.07, 0.14, 0.066), 0.03);
      d = unir(d, elipse(x, y, z - 0.03, 0.062, 0.07, 0.058), 0.02);
      d = unir(d, caixa(x, y + 0.46, z - 0.055, 0.058, 0.038, 0.14, 0.03), 0.04);
      if (y < -0.12) d += Math.max(0, Math.sin(y * 150)) * 0.004;
      return d - (ruidoDuplo(x * 20, y * 20, z * 20) - 0.5) * 0.01;
    },
    pintar: couro,
  },
  saia: { // trapos do quadril; origem na cintura
    limites: [-0.27, -0.42, -0.23, 0.27, 0.02, 0.23],
    forma(x, y, z) {
      const abre = 1 + -y * 0.32, a = Math.atan2(z, x);
      const barra = -0.27 - ruido(Math.cos(a) * 4 + 5, Math.sin(a) * 4 + 5, 1) * 0.15;
      const raio = Math.hypot(x / 0.205, z / 0.165) / abre + Math.sin(a * 13 + y * 5) * 0.045 * (-y * 3);
      return Math.max((Math.abs(raio - 1) - 0.05) * 0.15, barra - y, y - 0.0);
    },
    pintar: pano([0.12, 0.05, 0.045]),
  },
};

/* ---------- cabeças: origem na base do pescoço ---------- */

const olhos = (x, y, z, h, l, r) => Math.max(0, 1 - esfera(Math.abs(x) - l, y - h, z, 0) / r);

function cranio(x, y, z) {
  const s = Math.abs(x);
  let d = elipse(x, y - 0.17, z + 0.005, 0.088, 0.1, 0.108);
  d = unir(d, elipse(x, y - 0.1, z - 0.045, 0.062, 0.07, 0.062), 0.03);
  d = unir(d, caixa(x, y - 0.035, z - 0.045, 0.045, 0.026, 0.045, 0.02), 0.03);
  d = unir(d, membro(s, y, z, 0.02, 0.165, 0.092, 0.066, 0.16, 0.07, 0.016, 0.014), 0.015);
  d = unir(d, membro(s, y, z, 0.045, 0.105, 0.075, 0.08, 0.115, 0.02, 0.013, 0.012), 0.015);
  d = cavar(d, elipse(s - 0.035, y - 0.135, z - 0.1, 0.023, 0.02, 0.038), 0.012);
  d = cavar(d, elipse(s - 0.007, y - 0.095, z - 0.112, 0.009, 0.018, 0.025), 0.006);
  d = cavar(d, caixa(x, y - 0.056, z - 0.095, 0.034, 0.003, 0.03, 0.002), 0.006);
  if (y < 0.078 && y > 0.034 && z > 0.05) d += Math.max(0, Math.cos(x * 420)) * 0.004;
  return d - (ruidoDuplo(x * 40, y * 40, z * 40) - 0.5) * 0.004;
}
const osso = (x, y, z) => {
  const n = ruidoDuplo(x * 30, y * 30, z * 30), b = olhos(x, y, z - 0.075, 0.135, 0.035, 0.03);
  return [0.42 + n * 0.2, 0.36 + n * 0.17, 0.27 + n * 0.14, b * 2.5];
};

const CABECAS = {
  // Elmo de ferro fechado, com uma fresta.
  carcereiro: {
    limites: [-0.15, -0.05, -0.16, 0.15, 0.34, 0.18],
    forma(x, y, z) {
      const r = Math.hypot(x, z * 0.92);
      let d = Math.max(r - 0.112 - (y > 0.2 ? -(y - 0.2) * 0.25 : 0), Math.abs(y - 0.13) - 0.155) - 0.008;
      d = unir(d, elipse(x, y - 0.27, z, 0.1, 0.05, 0.1), 0.03);
      d = Math.min(d, Math.max(r - 0.127, Math.abs(y - 0.215) - 0.012), Math.max(r - 0.127, Math.abs(y - 0.01) - 0.014));
      d = Math.min(d, Math.max(r - 0.132, Math.abs(x) - 0.011, -z));
      d = cavar(d, caixa(Math.abs(x) - 0.048, y - 0.165, z - 0.12, 0.034, 0.009, 0.05, 0.004), 0.004);
      for (const h of [0.05, 0.075, 0.1]) d = cavar(d, caixa(Math.abs(x) - 0.045, y - h, z - 0.12, 0.018, 0.0045, 0.05, 0.003), 0.004);
      return d - (ruidoDuplo(x * 22, y * 22, z * 22) - 0.5) * 0.01;
    },
    pintar(x, y, z) {
      const dentro = z > 0.03 && Math.hypot(x, z * 0.92) < 0.108 && Math.abs(y - 0.165) < 0.02;
      const [r, g, b] = ferro(x, y, z);
      return [r, g, b, dentro ? 2.6 : 0];
    },
  },
  // Caveira sob um capuz.
  ceifador: {
    limites: [-0.2, -0.1, -0.2, 0.2, 0.36, 0.2],
    forma(x, y, z) {
      const c = cranio(x, y, z);
      let capuz = Math.abs(elipse(x, y - 0.16, z + 0.035, 0.135 + (y < 0.1 ? (0.1 - y) * 0.35 : 0), 0.18, 0.165)) - 0.009;
      capuz = Math.max(capuz, elipse(x, y - 0.13, z - 0.17, 0.088, 0.145, 0.16) * -1, -0.09 - y);
      capuz += Math.sin(Math.atan2(x, -z) * 9 + y * 14) * 0.004;
      return Math.min(c, capuz);
    },
    pintar(x, y, z) {
      return cranio(x, y, z) < 0.012 ? osso(x, y, z) : pano([0.055, 0.06, 0.06])(x, y, z);
    },
  },
  // Capuz de carrasco com chifres quebrados.
  carrasco: {
    limites: [-0.27, -0.1, -0.17, 0.27, 0.46, 0.19],
    forma(x, y, z) {
      const s = Math.abs(x);
      let d = elipse(x, y - 0.15, z, 0.108, 0.155, 0.122);
      d = unir(d, membro(x, y, z, 0, 0.12, 0, 0, -0.03, 0, 0.1, 0.13), 0.06);
      d = unir(d, elipse(x, y - 0.12, z - 0.09, 0.03, 0.045, 0.045), 0.04);
      d = cavar(d, elipse(s - 0.042, y - 0.165, z - 0.115, 0.024, 0.014, 0.035), 0.01);
      d += Math.sin(x * 55 + ruido(x * 12, y * 12, z * 12) * 5) * 0.003 * (y < 0.1 ? 1.4 : 0.6);
      d = Math.min(d, membro(s, y, z, 0.075, 0.23, 0, 0.185, 0.27, 0.015, 0.032, 0.024));
      d = unir(d, membro(s, y, z, 0.185, 0.27, 0.015, x > 0 ? 0.235 : 0.215, x > 0 ? 0.42 : 0.33, 0.05, 0.024, x > 0 ? 0.006 : 0.018), 0.012);
      return d - (ruidoDuplo(x * 30, y * 30, z * 30) - 0.5) * 0.006;
    },
    pintar(x, y, z) {
      if (Math.abs(x) > 0.105 && y > 0.2) return osso(x, y - 9, z).slice(0, 3).map((c) => c * 0.45).concat(0);
      const [r, g, b] = pano([0.13, 0.028, 0.024])(x, y, z);
      return [r, g, b, olhos(x, y, z - 0.1, 0.165, 0.042, 0.03) * 2.6];
    },
  },
};

/* ---------- materiais ---------- */

// Material que brilha nas fendas, na intensidade de "calor" (sobe quando o inimigo apanha).
export function materialVivo(opcoes = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.12, ...opcoes });
  m.userData = { calor: { value: 0.5 }, impacto: { value: 0 }, sumir: { value: 0 }, corDaBrasa: { value: new Color(1, 0.2, 0.03) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float brasa;\nvarying float vBrasa;\nvarying vec3 vLugar;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrasa = brasa;\nvLugar = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vBrasa; varying vec3 vLugar;
        uniform float calor, impacto, sumir; uniform vec3 corDaBrasa;
        float sorte(vec3 p) { return fract(sin(dot(p, vec3(12.98, 78.23, 37.71))) * 43758.54); }
        float grao(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(mix(sorte(i), sorte(i + vec3(1,0,0)), f.x), mix(sorte(i + vec3(0,1,0)), sorte(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(sorte(i + vec3(0,0,1)), sorte(i + vec3(1,0,1)), f.x), mix(sorte(i + vec3(0,1,1)), sorte(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float g1 = grao(vLugar * 190.), g2 = grao(vLugar * 38.);
        diffuseColor.rgb *= .62 + .5 * g1 + .28 * g2;
        float queima = g2 - sumir * 1.15;
        if (sumir > 0. && queima < 0.) discard;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - .28 * g2 + .16 * g1, .2, 1.);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += corDaBrasa * (vBrasa * calor * 2.6 + impacto * .07 * (1. + 3. * vBrasa));
        if (sumir > 0.) totalEmissiveRadiance += corDaBrasa * 7. * smoothstep(.09, 0., queima);`);
  };
  return m;
}

/* ---------- armas: o cabo passa pela mão e a ponta aponta para +z ---------- */

function arma(id, lado) {
  const g = new Group();
  const metal = new MeshStandardMaterial({ color: 0x6d6a66, roughness: 0.38, metalness: 0.85, emissive: 0xff2a08, emissiveIntensity: 0 });
  const madeira = new MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.9 });
  const cabo = (comprimento, raio, z, mat = madeira) => {
    const m = new Mesh(new CylinderGeometry(raio, raio * 1.1, comprimento, 10), mat);
    m.rotation.x = Math.PI / 2;
    m.position.z = z;
    g.add(m);
  };
  const lamina = (forma, espessura) => {
    const m = new Mesh(new ExtrudeGeometry(forma, { depth: espessura, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 14 }), metal);
    m.rotation.set(0, -Math.PI / 2, 0); // x da forma vira z da arma
    m.position.x = espessura / 2;
    g.add(m);
  };
  let ponta = 0.62;
  if (id === 'carcereiro') { // clava de ferro com cravos
    cabo(0.4, 0.018, 0.06);
    const corpo = new Mesh(new CylinderGeometry(0.052, 0.034, 0.36, 8), metal);
    corpo.rotation.x = Math.PI / 2;
    corpo.position.z = 0.42;
    g.add(corpo);
    for (let anel = 0; anel < 3; anel++) for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + anel * 0.5, c = new Mesh(new ConeGeometry(0.013, 0.05, 5), metal);
      c.position.set(Math.cos(a) * 0.064, Math.sin(a) * 0.064, 0.33 + anel * 0.1);
      c.rotation.z = a - Math.PI / 2;
      g.add(c);
    }
  } else if (id === 'ceifador') { // foice curta
    cabo(0.42, 0.015, 0.08);
    const f = new Shape();
    f.moveTo(0.26, 0.02);
    f.bezierCurveTo(0.42, 0.06, 0.62, -0.02, 0.66, -0.3);
    f.bezierCurveTo(0.56, -0.1, 0.42, -0.05, 0.26, -0.03);
    lamina(f, 0.008);
    ponta = 0.66;
  } else { // machado
    cabo(0.72, 0.02, 0.16);
    const f = new Shape();
    f.moveTo(0.38, -0.03);
    f.quadraticCurveTo(0.36, -0.12, 0.27, -0.24);
    f.quadraticCurveTo(0.45, -0.31, 0.62, -0.22);
    f.quadraticCurveTo(0.51, -0.12, 0.5, -0.03);
    f.lineTo(0.5, 0.03);
    f.lineTo(0.54, 0.12);
    f.lineTo(0.38, 0.03);
    lamina(f, 0.018);
    ponta = 0.66;
  }
  const giro = new Group(); // gira a lâmina para ela aparecer de frente
  giro.rotation.z = id === 'carcereiro' ? 0 : lado * 0.95;
  giro.add(...g.children);
  g.add(giro);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { grupo: g, metal, ponta };
}

/* ---------- montagem ---------- */

const geometrias = {};
export async function esculpirTudo(aoAvancar) {
  const lista = [...Object.entries(PARTES), ...Object.entries(CABECAS), ['punho', PUNHO]];
  for (let i = 0; i < lista.length; i++) {
    const [nome, p] = lista[i];
    geometrias[nome] = esculpir(p.forma, p.pintar, p.limites, CABECAS[nome] ? 0.0062 : nome === 'punho' ? 0.0052 : PASSO);
    aoAvancar?.((i + 1) / lista.length);
    await respirar();
  }
}

const FISICO = {
  carcereiro: { altura: 1.02, largo: 1.14, brasa: [1, 0.24, 0.03] },
  ceifador: { altura: 1.05, largo: 0.86, brasa: [0.45, 0.85, 0.3] },
  carrasco: { altura: 1.14, largo: 1.24, brasa: [1, 0.1, 0.03] },
};

export function montarInimigo(id) {
  const fisico = FISICO[id], corpo = materialVivo(), cabecaMat = materialVivo(id === 'carcereiro' ? { metalness: 0.75, roughness: 0.5 } : {});
  corpo.side = 2;
  cabecaMat.side = 2;
  for (const m of [corpo, cabecaMat]) m.userData.corDaBrasa.value.setRGB(...fisico.brasa);
  const peca = (nome, mat = corpo, largo = fisico.largo) => {
    const m = new Mesh(geometrias[nome], mat);
    m.scale.set(largo, 1, largo);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const no = (pai, x, y, z) => {
    const g = new Group();
    g.position.set(x, y, z);
    pai.add(g);
    return g;
  };
  const raiz = new Group();
  raiz.scale.setScalar(fisico.altura);
  const q = no(raiz, 0, 1, 0);
  q.add(peca('saia'));
  const torso = no(q, 0, 0.04, 0);
  torso.add(peca('torso'));
  const cabeca = no(torso, 0, 0.66, 0.03);
  cabeca.add(peca(id, cabecaMat, 1.08));
  const nos = { quadril: q, torso, cabeca }, armas = [];
  // A mão direita do inimigo fica em x negativo: à esquerda de quem olha para ele.
  for (const [lado, s] of [['D', -1], ['E', 1]]) {
    const ombro = no(torso, s * 0.262 * fisico.largo, 0.53, 0);
    ombro.rotation.order = 'YZX';
    ombro.add(peca('braco'));
    const cotovelo = no(ombro, 0, -0.32, 0);
    cotovelo.add(peca('antebraco'));
    const pulso = no(cotovelo, 0, -0.335, 0.012);
    const a = arma(id, s);
    pulso.add(a.grupo);
    armas.push(a);
    const coxa = no(q, s * 0.115 * fisico.largo, -0.03, 0);
    coxa.add(peca('coxa'));
    const joelho = no(coxa, 0, -0.455, 0);
    joelho.add(peca('canela'));
    Object.assign(nos, { [`ombro${lado}`]: ombro, [`cotovelo${lado}`]: cotovelo, [`pulso${lado}`]: pulso, [`coxa${lado}`]: coxa, [`joelho${lado}`]: joelho });
  }
  return { raiz, nos, armas, materiais: [corpo, cabecaMat] };
}

/* ---------- punho do jogador: enfaixado, apontando para -z ---------- */

// Cada volta da faixa sobe até a borda e cai de repente sobre a seguinte.
const volta = (x, y, z) => {
  const v = (z + x * 0.4 * Math.sign(y + 0.01) + 1) / 0.027;
  return v - Math.floor(v);
};
const PUNHO = {
  limites: [-0.1, -0.13, -0.1, 0.1, 0.09, 0.78],
  forma(x, y, z) {
    // Mão direita com a palma para baixo: polegar do lado de dentro (x negativo).
    let d = caixa(x, y, z - 0.005, 0.044, 0.03, 0.045, 0.024);
    for (let i = 0; i < 4; i++) {
      const fx = -0.034 + i * 0.0225, r = 0.0135 - Math.abs(i - 1.3) * 0.0009;
      d = unir(d, membro(x, y, z, fx, 0.019, -0.03, fx, 0.01, -0.062, r, r), 0.006);
      d = unir(d, membro(x, y, z, fx, 0.01, -0.062, fx, -0.024, -0.052, r, r * 0.95), 0.004);
      d = unir(d, membro(x, y, z, fx, -0.024, -0.052, fx, -0.03, -0.018, r * 0.95, r * 0.9), 0.004);
    }
    d = unir(d, membro(x, y, z, -0.046, -0.008, 0.022, -0.046, -0.028, -0.028, 0.016, 0.0145), 0.01);
    d = unir(d, membro(x, y, z, -0.046, -0.028, -0.028, -0.012, -0.043, -0.045, 0.0145, 0.012), 0.006);
    d = unir(d, elipse(x + 0.028, y + 0.018, z + 0.012, 0.026, 0.024, 0.042), 0.012); // preenche entre o polegar e a palma
    d = unir(d, membro(x, y, z, 0, -0.002, 0.05, 0.004, -0.01, 0.3, 0.031, 0.05), 0.03);
    d = unir(d, membro(x, y, z, 0.004, -0.01, 0.3, 0.01, -0.03, 0.74, 0.05, 0.06), 0.03);
    // Faixas: voltas inclinadas no pulso e sobre a mão.
    if (z > -0.03 && z < 0.24) d -= 0.0025 + volta(x, y, z) * 0.0045;
    return d - (ruidoDuplo(x * 60, y * 60, z * 60) - 0.5) * 0.0015;
  },
  pintar(x, y, z) {
    const n = ruidoDuplo(x * 45, y * 45, z * 45);
    if (z > -0.03 && z < 0.24) {
      const sangue = Math.max(0, Math.min(1, (0.035 - z) * 18 + (n - 0.55) * 3)) * 0.75, c = (0.2 + n * 0.1) * (0.45 + 0.55 * Math.min(1, volta(x, y, z) * 2.2));
      return [c * (1 - sangue * 0.35), c * 0.88 * (1 - sangue * 0.85), c * 0.72 * (1 - sangue * 0.85), 0];
    }
    const no = Math.max(0, 1 - Math.hypot(y - 0.012, z + 0.062) / 0.03);
    return [0.27 + n * 0.07, 0.15 + n * 0.04 - no * 0.06, 0.1 + n * 0.03 - no * 0.05, 0];
  },
};
export function montarPunho(lado) {
  const mat = materialVivo({ roughness: 0.75, metalness: 0 });
  mat.userData.calor.value = 0;
  mat.side = 2;
  const m = new Mesh(geometrias.punho, mat);
  m.scale.x = lado; // a mão esquerda é a direita espelhada
  const g = new Group();
  g.add(m);
  return { grupo: g, mat };
}
