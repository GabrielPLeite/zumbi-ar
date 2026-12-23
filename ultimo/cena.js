// A arena em 3D vista pelos olhos do jogador. A câmera segue o corpo dele:
// agachar abaixa a vista, inclinar desloca a vista, socar lança os punhos.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, Points, BufferGeometry, BufferAttribute, CylinderGeometry,
  PlaneGeometry, CircleGeometry, TorusGeometry, InstancedMesh, Object3D, MeshStandardMaterial, MeshBasicMaterial,
  PointsMaterial, CanvasTexture, Color, Vector2, Vector3, FogExp2, SpotLight, PointLight, HemisphereLight,
  WebGLRenderTarget, HalfFloatType, RepeatWrapping, SRGBColorSpace, ACESFilmicToneMapping, PCFShadowMap,
  AdditiveBlending, BackSide, DoubleSide, DynamicDrawUsage, EffectComposer, RenderPass, UnrealBloomPass, OutputPass,
} from './vendor/three.min.js';
import { esculpirTudo, montarInimigo, montarPunho } from './corpos.js';

const DISTANCIA = 2.15, ALTURA_DOS_OLHOS = 1.6;
const CLIMA = {
  carcereiro: { fundo: 0x7fa4c8, tocha: 0xff7a2a, nevoa: 0x0b0f14 },
  ceifador: { fundo: 0x8fb58a, tocha: 0xd8a04a, nevoa: 0x0a0f0c },
  carrasco: { fundo: 0xc9785a, tocha: 0xff5a20, nevoa: 0x120a08 },
};

/* ---------- poses: ângulos de cada junta do inimigo ---------- */

// Ombro: x negativo levanta o braço para a frente, z abre para o lado, y gira na horizontal.
// Os valores de z e y são os do braço direito; o esquerdo usa o espelho.
const NEUTRA = {
  qy: 0, qz: 0, qr: 0, tx: 0.1, ty: 0, tz: 0, cx: 0, cy: 0,
  Dx: 0, Dy: 0, Dz: 0, Dc: 0, Dp: 0.5, Ex: 0, Ey: 0, Ez: 0, Ec: 0, Ep: 0.5,
  cDx: -0.32, cDz: -0.16, jD: 0.42, cEx: -0.2, cEz: 0.16, jE: 0.42,
};
const pose = (p) => ({ ...NEUTRA, ...p });
const POSES = {
  longe: pose({ qz: -1.5, tx: 0.2, cx: 0.35, Dx: -0.1, Dz: -0.22, Dc: -0.15, Dp: 1.3, Ex: -0.1, Ez: 0.22, Ec: -0.15, Ep: 1.3, cDx: -0.1, jD: 0.15, cEx: -0.05, jE: 0.15 }),
  guarda: pose({ qy: -0.06, tx: 0.2, ty: -0.12, cx: -0.1, cy: 0.1, Dx: -0.95, Dy: 0.4, Dz: 0, Dc: -1.75, Dp: 0.35, Ex: -1.1, Ey: -0.4, Ez: 0, Ec: -1.65, Ep: 0.35 }),
  altoPrepara: pose({ qy: -0.1, qz: 0.05, ty: -0.95, tx: 0.05, cy: 0.8, Dz: -1.85, Dy: -0.25, Dc: -0.35, Dp: 1.35, Ex: -0.9, Ey: -0.3, Ec: -1.5, cDx: -0.1, jD: 0.5, cEx: -0.6, jE: 0.5 }),
  altoGolpe: pose({ qy: -0.08, qz: 0.35, ty: 1.05, tx: 0.12, cy: -0.6, Dz: -1.85, Dy: 1.0, Dc: -0.05, Dp: 1.5, Ex: -0.2, Ez: 0.7, Ec: -1.0, cDx: -0.6, jD: 0.6, cEx: 0.1, jE: 0.4 }),
  quedaPrepara: pose({ qy: 0.02, qz: 0.0, ty: -0.35, tx: -0.22, tz: 0.1, cx: 0.2, cy: 0.3, Dx: -2.85, Dy: 0.05, Dc: -0.55, Dp: 0.7, Ex: -0.35, Ey: 0, Ez: 0.35, Ec: -0.9, Ep: 1, cDx: 0.1, jD: 0.2, cEx: -0.5, jE: 0.4 }),
  quedaGolpe: pose({ qy: -0.22, qz: 0.4, ty: 0.28, tx: 0.62, cx: -0.4, Dx: -0.85, Dy: 0.0, Dc: -0.08, Dp: 1.25, Ex: 0.4, Ez: 0.4, Ec: -0.9, cDx: -1.0, jD: 0.9, cEx: 0.25, jE: 0.6 }),
  aberto: pose({ qy: -0.14, qz: 0.12, tx: 0.42, ty: 0.12, tz: 0.12, cx: 0.35, Dx: -0.15, Dz: -0.45, Dc: -0.3, Dp: 1.2, Ex: -0.05, Ez: 0.5, Ec: -0.35, Ep: 1.2, cDx: -0.6, jD: 0.75, cEx: -0.25, jE: 0.7 }),
  joelhos: pose({ qy: -0.5, qz: 0.42, tx: 0.16, cx: -0.12, tz: 0.06, Dx: 0.1, Dz: -0.35, Dc: -0.2, Dp: 1.3, Ex: 0.1, Ez: 0.38, Ec: -0.2, Ep: 1.3, cDx: -0.12, jD: 1.62, cEx: -0.05, jE: 1.55 }),
  morto: pose({ qy: -0.62, qz: 0.1, tx: -0.5, cx: -0.7, Dx: 0.3, Dz: -0.7, Dc: -0.1, Ex: 0.3, Ez: 0.7, Ec: -0.1, cDx: 0.1, jD: 1.75, cEx: 0.1, jE: 1.75 }),
};
function espelhar(p) {
  const e = { ...p };
  for (const k of ['ty', 'tz', 'cy', 'qr']) e[k] = -p[k];
  for (const k of ['x', 'y', 'z', 'c', 'p']) { e[`D${k}`] = p[`E${k}`]; e[`E${k}`] = p[`D${k}`]; }
  for (const k of ['Dy', 'Ey', 'Dz', 'Ez']) e[k] = -e[k];
  e.cDx = p.cEx; e.cEx = p.cDx; e.jD = p.jE; e.jE = p.jD;
  e.cDz = -p.cEz; e.cEz = -p.cDz;
  return e;
}
// "esquerda" e "direita" são do ponto de vista do jogador; a mão direita do inimigo fica à esquerda dele.
const POSES_DO_GOLPE = {
  alto: [POSES.altoPrepara, POSES.altoGolpe],
  esquerda: [POSES.quedaPrepara, POSES.quedaGolpe],
  direita: [espelhar(POSES.quedaPrepara), espelhar(POSES.quedaGolpe)],
};

/* ---------- texturas desenhadas ---------- */

function tela(lado, desenhar) {
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  desenhar(c.getContext('2d'), lado);
  return c;
}
function manchas(ctx, L, n, cor, raio, opacidade) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * L, y = Math.random() * L, r = raio * (0.3 + Math.random());
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${cor},${opacidade * Math.random()})`);
    g.addColorStop(1, `rgba(${cor},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
function pedras(relevo) {
  return tela(512, (ctx, L) => {
    ctx.fillStyle = relevo ? '#111' : '#0c0b0a';
    ctx.fillRect(0, 0, L, L);
    const linhas = 8, h = L / linhas;
    let semente = 5; // a mesma sequência nas duas texturas, para cor e relevo coincidirem
    const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < linhas; j++) {
      const partes = 4, w = L / partes, desvio = (j % 2) * w * 0.5;
      for (let i = -1; i <= partes; i++) {
        const v = sorte(), x = i * w + desvio + 3 + sorte() * 3, y = j * h + 3 + sorte() * 2;
        const c = relevo ? 120 + v * 110 : 52 + v * 34;
        ctx.fillStyle = relevo ? `rgb(${c},${c},${c})` : `rgb(${c * 1.03},${c * 0.98},${c * 0.92})`;
        ctx.beginPath();
        ctx.roundRect(x, y, w - 7 - sorte() * 3, h - 6 - sorte() * 3, 5);
        ctx.fill();
      }
    }
    manchas(ctx, L, 500, '0,0,0', 26, 0.55);
    manchas(ctx, L, 260, relevo ? '255,255,255' : '150,140,125', 9, 0.3);
  });
}
function chao() {
  return tela(1024, (ctx, L) => {
    ctx.fillStyle = '#3a3632';
    ctx.fillRect(0, 0, L, L);
    manchas(ctx, L, 700, '0,0,0', 60, 0.4);
    manchas(ctx, L, 900, '150,140,125', 14, 0.25);
    ctx.strokeStyle = 'rgba(0,0,0,.75)';
    ctx.lineWidth = 5;
    for (const r of [0.13, 0.25, 0.37, 0.48]) {
      ctx.beginPath(); ctx.arc(L / 2, L / 2, L * r, 0, 7); ctx.stroke();
      const n = Math.round(r * 44);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + r * 9;
        ctx.beginPath();
        ctx.moveTo(L / 2 + Math.cos(a) * L * r, L / 2 + Math.sin(a) * L * r);
        ctx.lineTo(L / 2 + Math.cos(a) * L * (r + 0.12), L / 2 + Math.sin(a) * L * (r + 0.12));
        ctx.stroke();
      }
    }
    manchas(ctx, L, 26, '48,6,4', 90, 0.9);
  });
}
const brilho = () => tela(64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});

/* ---------- cena ---------- */

const N_FAGULHAS = 420, N_RASTRO = 16;
const suavizar = (de, para, ritmo, dt) => de + (para - de) * (1 - Math.exp(-ritmo * dt));

export class Cena {
  constructor(canvas) {
    this.render = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.render.toneMapping = ACESFilmicToneMapping;
    this.render.toneMappingExposure = 1.15;
    this.render.shadowMap.enabled = true;
    this.render.shadowMap.type = PCFShadowMap;
    this.cena = new Scene();
    this.cena.fog = new FogExp2(0x0b0f14, 0.115);
    this.cena.background = new Color(0x050607);
    this.camera = new PerspectiveCamera(72, 1, 0.05, 40);
    this.cena.add(this.camera);
    this.t = 0;
    this.nitidez = Math.min(devicePixelRatio || 1, 1.6);
    this.vista = { x: 0, y: ALTURA_DOS_OLHOS, giro: 0 };
    this.tremor = 0;
    this.recuo = { x: 0, y: 0, vx: 0, vy: 0 };
    this.luzDoGolpe = 0;
    this.montarArena();
    this.montarFagulhas();
    this.montarRastro();

    const alvo = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
    this.composto = new EffectComposer(this.render, alvo);
    this.composto.addPass(new RenderPass(this.cena, this.camera));
    this.bloom = new UnrealBloomPass(new Vector2(4, 4), 0.55, 0.6, 0.82);
    this.composto.addPass(this.bloom);
    this.composto.addPass(new OutputPass());
    this.ajustar();
  }

  async preparar(aoAvancar) {
    await esculpirTudo(aoAvancar);
    this.punhos = [-1, 1].map((lado) => {
      const p = montarPunho(lado);
      p.lado = lado;
      p.golpe = 9; // segundos desde o último soco
      p.x = p.y = 0;
      this.camera.add(p.grupo);
      return p;
    });
    this.trocarInimigo('carcereiro');
  }

  ajustar() {
    const L = innerWidth, A = innerHeight;
    this.camera.aspect = L / A;
    // Na tela em pé o campo de visão é medido pela largura, para o golpe lateral caber.
    const largura = 2 * Math.atan(Math.tan(20.5 * Math.PI / 180) / this.camera.aspect) * 180 / Math.PI;
    this.camera.fov = Math.min(82, Math.max(56, largura));
    this.camera.updateProjectionMatrix();
    this.render.setPixelRatio(this.nitidez);
    this.render.setSize(L, A, false);
    this.composto.setPixelRatio(this.nitidez);
    this.composto.setSize(L, A);
    this.bloom.resolution.set(L / 2, A / 2);
  }
  // Se o celular não dá conta, perde nitidez em vez de travar.
  aliviar() {
    if (this.nitidez <= 0.8) return;
    this.nitidez = Math.max(0.8, this.nitidez - 0.25);
    this.ajustar();
  }

  montarArena() {
    const parede = new CanvasTexture(pedras(false)), relevo = new CanvasTexture(pedras(true));
    parede.colorSpace = SRGBColorSpace;
    for (const t of [parede, relevo]) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(7, 2); }
    const muro = new Mesh(new CylinderGeometry(6.2, 6.2, 7, 48, 1, true), new MeshStandardMaterial({ map: parede, bumpMap: relevo, bumpScale: 5, roughness: 0.92, side: BackSide }));
    muro.position.set(0, 3.5, -DISTANCIA);
    this.cena.add(muro);

    const piso = new CanvasTexture(chao());
    piso.colorSpace = SRGBColorSpace;
    piso.anisotropy = 4;
    const solo = new Mesh(new CircleGeometry(6.2, 48), new MeshStandardMaterial({ map: piso, bumpMap: piso, bumpScale: 3, roughness: 0.55, metalness: 0.1 }));
    solo.rotation.x = -Math.PI / 2;
    solo.position.z = -DISTANCIA;
    solo.receiveShadow = true;
    this.cena.add(solo);

    // Portão com luz atrás: desenha a silhueta do inimigo.
    const portao = new Group();
    const vao = new Mesh(new PlaneGeometry(2.7, 4), this.luzDoPortao = new MeshBasicMaterial({ color: 0x35475a, fog: false }));
    vao.position.y = 2;
    portao.add(vao);
    const ferro = new MeshStandardMaterial({ color: 0x090909, roughness: 0.6, metalness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const b = new Mesh(new CylinderGeometry(0.035, 0.035, 4, 6), ferro);
      b.position.set(-1.2 + i * 0.343, 2, 0.08);
      portao.add(b);
    }
    for (const y of [0.7, 1.9, 3.1]) {
      const b = new Mesh(new CylinderGeometry(0.03, 0.03, 2.7, 6), ferro);
      b.rotation.z = Math.PI / 2;
      b.position.set(0, y, 0.1);
      portao.add(b);
    }
    const pilar = new MeshStandardMaterial({ map: parede, bumpMap: relevo, bumpScale: 4, roughness: 0.95 });
    const arco = new Mesh(new TorusGeometry(1.5, 0.28, 6, 24, Math.PI), pilar);
    arco.position.set(0, 3.4, 0.1);
    portao.add(arco);
    for (const s of [-1, 1]) {
      const p = new Mesh(new CylinderGeometry(0.3, 0.36, 3.5, 6), pilar);
      p.position.set(s * 1.5, 1.7, 0.1);
      portao.add(p);
    }
    portao.position.set(0, 0, -DISTANCIA - 5.6);
    this.cena.add(portao);

    // Feixe de luz do portão, em fatias transparentes.
    const nevoa = new CanvasTexture(brilho());
    this.feixes = [];
    for (let i = 0; i < 5; i++) {
      const f = new Mesh(new PlaneGeometry(4.6, 5), new MeshBasicMaterial({ map: nevoa, color: 0x7fa4c8, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, fog: false }));
      f.position.set(0, 1.7, -DISTANCIA - 1.1 - i * 0.9);
      this.feixes.push(f);
      this.cena.add(f);
    }

    // Braseiros acesos dos dois lados do portão.
    this.chamas = [];
    for (const x of [-1.95, 1.95]) {
      const taca = new Mesh(new CylinderGeometry(0.3, 0.12, 0.26, 10, 1, true), ferro);
      taca.position.set(x, 2.55, -6.3);
      const haste = new Mesh(new CylinderGeometry(0.035, 0.05, 2.45, 6), ferro);
      haste.position.set(x, 1.22, -6.3);
      this.cena.add(taca, haste);
      for (let i = 0; i < 6; i++) {
        const c = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: nevoa, color: 0xff6a1c, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }));
        c.userData = { x, fase: i / 6, z: -6.25 + i * 0.01 };
        this.chamas.push(c);
        this.cena.add(c);
      }
      const l = new PointLight(0xff7a2a, 26, 7, 1.7);
      l.position.set(x * 0.9, 3.1, -5.9);
      this.cena.add(l);
      (this.braseiros ??= []).push(l);
    }

    // Correntes penduradas.
    const elo = new TorusGeometry(0.045, 0.012, 5, 10), correntes = new InstancedMesh(elo, ferro, 6 * 34), o = new Object3D();
    let n = 0;
    for (const [x, z, fim] of [[-1.7, -3.6, 2.5], [1.55, -4.1, 2.2], [-2.6, -5, 1.7], [2.5, -5.2, 2.4], [-0.9, -6, 3], [1.1, -6.2, 2.9]]) {
      for (let i = 0; i < 34; i++) {
        o.position.set(x + Math.sin(i * 0.12) * 0.02, fim + i * 0.072, z);
        o.rotation.set(0, i % 2 ? Math.PI / 2 : 0, 0);
        o.scale.set(0.8, 1.2, 1);
        o.updateMatrix();
        correntes.setMatrixAt(n++, o.matrix);
      }
    }
    this.cena.add(correntes);

    // Luzes: contraluz forte, tochas dos lados e um fio de luz de frente.
    this.contraluz = new SpotLight(0x7fa4c8, 190, 14, 0.75, 0.7, 1.7);
    this.contraluz.position.set(0.5, 4.8, -DISTANCIA - 3.4);
    this.contraluz.target.position.set(0, 0.9, -DISTANCIA + 0.4);
    this.contraluz.castShadow = true;
    this.contraluz.shadow.mapSize.set(1024, 1024);
    this.contraluz.shadow.bias = -0.0015;
    this.contraluz.shadow.normalBias = 0.02;
    this.cena.add(this.contraluz, this.contraluz.target);
    this.tochas = [[-1.75, 2.15, -1.5], [1.85, 2.0, -1.75]].map((p) => {
      const l = new PointLight(0xff7a2a, 9, 9, 1.8);
      l.position.set(...p);
      this.cena.add(l);
      return l;
    });
    this.frente = new PointLight(0xffc9a0, 2.6, 6, 1.6);
    this.frente.position.set(0.25, 2.3, 0.35);
    this.ambiente = new HemisphereLight(0x55657a, 0x1c120c, 0.75);
    this.cena.add(this.frente, this.ambiente);

    // Poeira parada no ar.
    const pos = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) pos.set([(Math.random() - 0.5) * 5, Math.random() * 3.4, -0.7 - Math.random() * 5], i * 3);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    this.poeira = new Points(g, new PointsMaterial({ map: nevoa, size: 0.022, color: 0xffd9b0, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending }));
    this.cena.add(this.poeira);
  }

  montarFagulhas() {
    this.fag = { pos: new Float32Array(N_FAGULHAS * 3), cor: new Float32Array(N_FAGULHAS * 3), vel: new Float32Array(N_FAGULHAS * 3), vida: new Float32Array(N_FAGULHAS), tom: new Float32Array(N_FAGULHAS * 3), proxima: 0 };
    this.fag.pos.fill(-50);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.fag.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.fag.cor, 3).setUsage(DynamicDrawUsage));
    this.pontos = new Points(g, new PointsMaterial({ map: new CanvasTexture(brilho()), size: 0.045, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }));
    this.pontos.frustumCulled = false;
    this.cena.add(this.pontos);
  }
  fagulhas(onde, n, cor, forca = 1) {
    const f = this.fag;
    for (let k = 0; k < n; k++) {
      const i = f.proxima = (f.proxima + 1) % N_FAGULHAS;
      const a = Math.random() * 7, s = Math.random() * 2 - 1, v = (0.6 + Math.random() * 2.4) * forca, r = Math.sqrt(1 - s * s);
      f.pos.set([onde.x, onde.y, onde.z], i * 3);
      f.vel.set([Math.cos(a) * r * v, s * v + 0.9, Math.sin(a) * r * v + 0.5], i * 3);
      f.tom.set(cor, i * 3);
      f.vida[i] = 0.5 + Math.random() * 0.7;
    }
  }

  montarRastro() {
    const g = new BufferGeometry();
    this.rastro = { pos: new Float32Array(N_RASTRO * 6), cor: new Float32Array(N_RASTRO * 6), lista: [] };
    g.setAttribute('position', new BufferAttribute(this.rastro.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('color', new BufferAttribute(this.rastro.cor, 3).setUsage(DynamicDrawUsage));
    const f = [];
    for (let i = 0; i < N_RASTRO - 1; i++) f.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(f);
    const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
    m.frustumCulled = false;
    this.cena.add(m);
    this.rastro.malha = m;
  }

  trocarInimigo(id) {
    if (this.inimigo) {
      this.cena.remove(this.inimigo.raiz);
      this.inimigo.materiais.forEach((m) => m.dispose());
    }
    this.inimigo = montarInimigo(id);
    this.inimigo.raiz.position.z = -DISTANCIA;
    this.cena.add(this.inimigo.raiz);
    this.pose = { ...POSES.longe };
    this.morte = 0;
    this.rastro.lista.length = 0;
    const c = CLIMA[id];
    this.contraluz.color.set(c.fundo);
    this.luzDoPortao.color.set(c.fundo).multiplyScalar(0.34);
    this.feixes.forEach((f) => f.material.color.set(c.fundo));
    [...this.tochas, ...this.braseiros].forEach((l) => l.color.set(c.tocha));
    this.cena.fog.color.set(c.nevoa);
    // Compila os materiais agora, para não engasgar no meio da luta.
    this.render.compile(this.cena, this.camera);
  }

  /* ---------- reações ---------- */

  soco(mao) {
    const p = this.punhos[mao === 'direita' ? 1 : 0];
    p.golpe = 0;
  }
  pontoDeImpacto(mao, naCabeca) {
    const no = naCabeca ? this.inimigo.nos.cabeca : this.inimigo.nos.torso, v = new Vector3();
    no.getWorldPosition(v);
    if (!naCabeca) v.y += 0.36;
    else v.y += 0.12;
    v.x += mao === 'direita' ? 0.07 : -0.07;
    v.z += 0.2;
    return v;
  }
  acertou({ mao, forca, bloqueado, critico, explodiu }) {
    const s = mao === 'direita' ? 1 : -1, v = this.pontoDeImpacto(mao, critico);
    const brasa = this.inimigo.materiais[0].userData.corDaBrasa.value;
    if (bloqueado) this.fagulhas(v, 9, [1, 0.85, 0.6], 0.8);
    else this.fagulhas(v, explodiu ? 90 : critico ? 34 : 18, [brasa.r * 2.4, brasa.g * 2.4, brasa.b * 2.4], explodiu ? 2 : 1 + forca * 0.4);
    const peso = (bloqueado ? 0.35 : critico ? 1.25 : 0.7) * (0.6 + forca * 0.7) * (explodiu ? 2 : 1);
    this.recuo.vx += peso * 5.5;
    this.recuo.vy += -s * peso * 6;
    this.tremor = Math.max(this.tremor, 0.12 * peso + 0.05);
    if (!bloqueado) this.inimigo.materiais.forEach((m) => { m.userData.impacto.value = 0.5 + peso * 0.5; });
    this.luzDoGolpe = Math.max(this.luzDoGolpe, bloqueado ? 0.3 : 0.6 + peso * 0.5);
  }
  levou() { this.tremor = 1; }

  /* ---------- quadro ---------- */

  poseDesejada(luta) {
    if (!luta) return [POSES.longe, 3];
    const { estado, golpe, resta } = luta;
    if (estado === 'entrada') return [luta.progresso < 0.35 ? POSES.longe : POSES.guarda, 2.6];
    if (estado === 'ameaca') {
      const [prepara, bate] = POSES_DO_GOLPE[golpe];
      return resta < 0.13 ? [bate, 15] : [prepara, 6.5];
    }
    if (estado === 'golpe') return [POSES_DO_GOLPE[golpe][1], 22];
    if (estado === 'aberto') return [POSES.aberto, 6];
    if (estado === 'fim') return [POSES.joelhos, 6];
    if (estado === 'morto') return [POSES.morto, 2.2];
    return [POSES.guarda, 6];
  }

  // corpo: { lado, inclinacao, queda, agachado, maos }
  quadro(dt, { luta, corpo, vidaDoInimigo = 1 }) {
    this.t += dt;
    this.animarInimigo(dt, luta, vidaDoInimigo);
    this.animarVista(dt, corpo);
    this.animarPunhos(dt, corpo, luta);
    this.animarEfeitos(dt, luta);
    this.composto.render(dt);
  }

  animarInimigo(dt, luta, vida) {
    const { nos, raiz, materiais, armas } = this.inimigo, t = this.t, p = this.pose;
    const [alvo, ritmo] = this.poseDesejada(luta);
    for (const k in alvo) p[k] = suavizar(p[k], alvo[k], ritmo, dt);
    // Recuo dos golpes: mola que volta ao lugar.
    const r = this.recuo;
    r.vx += (-r.x * 130 - r.vx * 13) * dt; r.x += r.vx * dt;
    r.vy += (-r.y * 130 - r.vy * 13) * dt; r.y += r.vy * dt;

    const folego = Math.sin(t * 2.1), balanco = Math.sin(t * 1.25);
    raiz.position.x = luta?.estado === 'guarda' ? suavizar(raiz.position.x, balanco * 0.1, 3, dt) : suavizar(raiz.position.x, 0, 4, dt);
    nos.quadril.position.set(0, 1 + p.qy + folego * 0.008, p.qz - r.x * 0.12);
    nos.quadril.rotation.y = p.qr + r.y * 0.2;
    nos.torso.rotation.set(p.tx - r.x * 0.38 + folego * 0.018, p.ty + r.y * 0.5, p.tz + balanco * 0.03);
    nos.cabeca.rotation.set(p.cx - r.x * 0.75, p.cy + r.y * 0.9, 0);
    for (const l of ['D', 'E']) {
      nos[`ombro${l}`].rotation.set(p[`${l}x`] + folego * 0.02, p[`${l}y`], p[`${l}z`]);
      nos[`cotovelo${l}`].rotation.x = p[`${l}c`];
      nos[`pulso${l}`].rotation.x = p[`${l}p`];
      nos[`coxa${l}`].rotation.set(p[`c${l}x`], 0, p[`c${l}z`]);
      nos[`joelho${l}`].rotation.x = p[`j${l}`];
    }

    if (luta?.estado === 'morto') this.morte += dt;
    for (const m of materiais) {
      const u = m.userData;
      u.calor.value = suavizar(u.calor.value, luta?.estado === 'fim' ? 1.5 + Math.sin(t * 9) * 0.5 : 0.35 + (1 - vida) * 0.9, 5, dt);
      u.impacto.value = suavizar(u.impacto.value, 0, 11, dt);
      u.sumir.value = Math.max(0, Math.min(1, (this.morte - 0.7) / 2.2));
    }
    // A arma que vai bater esquenta durante a preparação.
    const ativa = luta?.estado === 'ameaca' || luta?.estado === 'golpe' ? (luta.golpe === 'direita' ? 1 : 0) : -1;
    armas.forEach((a, i) => {
      const calor = i === ativa ? 0.5 + (luta.estado === 'golpe' ? 1 : luta.progresso ** 1.5) * 2.4 : 0;
      a.metal.emissiveIntensity = suavizar(a.metal.emissiveIntensity, calor, 12, dt);
      a.grupo.visible = this.morte < 1.4;
    });
    this.animarRastro(ativa >= 0 && (luta.estado === 'golpe' || luta.resta < 0.2) ? armas[ativa] : null);
  }

  animarRastro(arma) {
    const { lista, pos, cor, malha } = this.rastro;
    if (arma) {
      arma.grupo.updateWorldMatrix(true, false);
      lista.unshift([new Vector3(0, 0, arma.ponta).applyMatrix4(arma.grupo.matrixWorld), new Vector3(0, 0, arma.ponta * 0.45).applyMatrix4(arma.grupo.matrixWorld)]);
    } else lista.pop();
    lista.length = Math.min(lista.length, N_RASTRO);
    malha.visible = lista.length > 1;
    for (let i = 0; i < N_RASTRO; i++) {
      const par = lista[Math.min(i, lista.length - 1)], b = Math.max(0, 1 - i / Math.max(1, lista.length - 1)) ** 1.6 * 0.9;
      if (!par) continue;
      par[0].toArray(pos, i * 6);
      par[1].toArray(pos, i * 6 + 3);
      cor.set([b * 1.6, b * 0.3, b * 0.07, b * 0.5, b * 0.05, 0], i * 6);
    }
    malha.geometry.attributes.position.needsUpdate = malha.geometry.attributes.color.needsUpdate = true;
  }

  animarVista(dt, corpo) {
    const v = this.vista, limite = (x, m) => Math.max(-m, Math.min(m, x));
    // Passou do limite do movimento, a vista vai até o fim: o jogador sente que esquivou.
    const x = corpo.lado ? corpo.lado * Math.max(0.5, Math.abs(limite(corpo.inclinacao, 1)) * 0.75) : limite(corpo.inclinacao, 0.4) * 0.5;
    const baixo = corpo.agachado ? Math.max(0.55, Math.min(0.85, corpo.queda * 0.7)) : Math.max(0, Math.min(0.4, corpo.queda)) * 0.45;
    v.x = suavizar(v.x, x, 13, dt);
    v.y = suavizar(v.y, ALTURA_DOS_OLHOS - baixo, 13, dt);
    v.giro = suavizar(v.giro, -v.x * 0.24, 13, dt);
    this.tremor = suavizar(this.tremor, 0, 7, dt);
    const k = this.tremor * 0.05, t = this.t * 47;
    this.camera.position.set(v.x + Math.sin(t) * k, v.y + Math.sin(t * 1.3) * k + Math.sin(this.t * 1.7) * 0.006, 0);
    this.camera.rotation.set(-0.075 + (ALTURA_DOS_OLHOS - v.y) * 0.2 + Math.sin(t * 0.9) * k * 0.6, v.x * 0.2, v.giro + Math.sin(t * 1.1) * k * 0.8, 'YXZ');
  }

  animarPunhos(dt, corpo, luta) {
        this.punhos.forEach((p, i) => {
      p.golpe += dt;
      const mao = corpo.maos[i];
      // Os punhos acompanham as mãos do jogador de leve, para a tela responder sempre.
      const dx = Math.max(-1, Math.min(1, mao.x - p.lado * 0.45)), dy = Math.max(-1, Math.min(1, mao.y - 0.1));
      p.x = suavizar(p.x, luta ? dx * 0.05 : 0, 12, dt);
      p.y = suavizar(p.y, luta ? dy * 0.07 : 0, 12, dt);
      // Soco: sai rápido, volta devagar.
      const g = p.golpe, ida = Math.min(1, g / 0.075), volta = Math.max(0, Math.min(1, (g - 0.1) / 0.24));
      const e = ida * (1 - volta * volta * (3 - 2 * volta));
      const base = 0.155, balanco = Math.sin(this.t * 2.2 + i * 1.6) * 0.006;
      p.grupo.position.set(p.lado * (base * (1 - e * 0.72)) + p.x, -0.26 + e * 0.21 + p.y + balanco, -0.5 - e * 0.72);
      p.grupo.rotation.set(0.55 - e * 0.22, p.lado * (0.32 + e * 0.06), p.lado * (-0.75 + e * 0.75), 'YXZ');
      p.grupo.visible = !!luta;
    });
  }

  animarEfeitos(dt, luta) {
    const t = this.t, f = this.fag;
    for (let i = 0; i < N_FAGULHAS; i++) {
      if (f.vida[i] <= 0) continue;
      f.vida[i] -= dt;
      const b = Math.max(0, Math.min(1, f.vida[i] * 2)), j = i * 3;
      f.vel[j + 1] -= 3.4 * dt;
      for (let k = 0; k < 3; k++) {
        f.vel[j + k] *= 1 - 1.6 * dt;
        f.pos[j + k] += f.vel[j + k] * dt;
        f.cor[j + k] = f.tom[j + k] * b;
      }
      if (f.vida[i] <= 0) f.pos[j + 1] = -50;
    }
    this.pontos.geometry.attributes.position.needsUpdate = this.pontos.geometry.attributes.color.needsUpdate = true;
    // O corpo se desfaz em brasas.
    if (this.morte > 0.6 && this.morte < 2.8 && Math.random() < 0.7) {
      const v = this.pontoDeImpacto('direita', false), c = this.inimigo.materiais[0].userData.corDaBrasa.value;
      v.x += (Math.random() - 0.5) * 0.5; v.y += (Math.random() - 0.7) * 1; v.z -= 0.15;
      this.fagulhas(v, 4, [c.r * 2, c.g * 2, c.b * 2], 0.5);
    }
    this.tochas.forEach((l, i) => { l.intensity = 9 + Math.sin(t * 11 + i * 4) * 0.8 + Math.sin(t * 17.3 + i) * 0.7 + Math.sin(t * 5.1 + i * 2) * 0.8; });
    this.braseiros.forEach((l, i) => { l.intensity = 26 + Math.sin(t * 9 + i * 3) * 3 + Math.sin(t * 15.7 + i) * 2.5; });
    for (const c of this.chamas) {
      const k = (t * 1.1 + c.userData.fase + c.userData.x) % 1, v = k < 0 ? k + 1 : k;
      c.position.set(c.userData.x + Math.sin(t * 6 + c.userData.fase * 20) * 0.05 * v, 2.68 + v * 0.62, c.userData.z);
      c.scale.set(0.62 * (1 - v * 0.75), 0.95 * (1 - v * 0.4), 1);
      c.material.opacity = Math.min(1, v * 5) * (1 - v) * 0.85;
    }
    this.luzDoGolpe = suavizar(this.luzDoGolpe, 0, 12, dt);
    this.frente.intensity = 2.6 + this.luzDoGolpe * 4;
    this.feixes.forEach((x, i) => { x.material.opacity = 0.085 + Math.sin(t * 0.5 + i * 1.7) * 0.02; });
    this.poeira.position.set(Math.sin(t * 0.13) * 0.25, Math.sin(t * 0.09) * 0.15, Math.cos(t * 0.11) * 0.2);
    this.bloom.strength = 0.55 + (luta?.estado === 'fim' ? 0.2 : 0) + this.luzDoGolpe * 0.2;
  }
}
