// Desenha a cena: fundo, inimigos, feitiços e a mão mágica.
export const COR = { fogo: '#ff8a3c', raio: '#7fe3ff', escudo: '#ffd66b', maldicao: '#a4f05a' };
const TAU = Math.PI * 2;
const DEDOS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];

export class Desenho {
  constructor(tela) {
    this.tela = tela;
    this.c = tela.getContext('2d');
    this.particulas = [];
    this.raios = [];
    this.abalo = 0;
    this.clarao = 0;
    this.relogio = 0;
    this.usarCamera = false;
    this.ajustar();
  }

  ajustar() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.L = innerWidth;
    this.A = innerHeight;
    this.tela.width = this.L * dpr;
    this.tela.height = this.A * dpr;
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.horizonte = this.A * 0.4;
    this.fundo = document.createElement('canvas');
    this.fundo.width = this.L;
    this.fundo.height = this.A;
    this.pintarFundo(this.fundo.getContext('2d'));
    this.brilhos = {};
    for (const [nome, cor] of Object.entries(COR)) this.brilhos[nome] = this.criarBrilho(cor);
  }

  // Um brilho pronto é bem mais leve do que usar sombra borrada a cada quadro.
  criarBrilho(cor) {
    const b = document.createElement('canvas');
    b.width = b.height = 128;
    const c = b.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.18, cor);
    g.addColorStop(0.45, cor + '55');
    g.addColorStop(1, cor + '00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    return b;
  }
  brilho(nome, x, y, raio, forca = 1) {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, forca);
    c.drawImage(this.brilhos[nome], x - raio, y - raio, raio * 2, raio * 2);
    c.restore();
  }

  pintarFundo(c) {
    const { L, A, horizonte: h } = this;
    let g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0d1524');
    g.addColorStop(1, '#3a5560');
    c.fillStyle = g;
    c.fillRect(0, 0, L, h);
    const lx = L * 0.3, ly = h * 0.36, lr = Math.min(L, A) * 0.085;
    g = c.createRadialGradient(lx, ly, lr * 0.5, lx, ly, lr * 5);
    g.addColorStop(0, 'rgba(240,226,180,.45)');
    g.addColorStop(1, 'rgba(240,226,180,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, L, h);
    c.fillStyle = '#efe3bd';
    c.beginPath(); c.arc(lx, ly, lr, 0, TAU); c.fill();
    // árvores secas no fundo
    c.strokeStyle = '#16242c';
    const galho = (x, y, ang, tam, esp) => {
      if (tam < 6) return;
      const x2 = x + Math.cos(ang) * tam, y2 = y + Math.sin(ang) * tam;
      c.lineWidth = esp;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      galho(x2, y2, ang - 0.42, tam * 0.7, esp * 0.65);
      galho(x2, y2, ang + 0.36, tam * 0.66, esp * 0.65);
    };
    for (const [fx, t] of [[0.05, 1.1], [0.24, 0.65], [0.62, 0.55], [0.95, 1]]) galho(L * fx, h + 6, -Math.PI / 2 + (0.5 - fx) * 0.2, h * 0.24 * t, 9 * t);
    // chão com caminho de pedra
    g = c.createLinearGradient(0, h, 0, A);
    g.addColorStop(0, '#34494f');
    g.addColorStop(0.3, '#1d2b30');
    g.addColorStop(1, '#0b1114');
    c.fillStyle = g;
    c.fillRect(0, h, L, A - h);
    c.fillStyle = 'rgba(150,170,165,.13)';
    c.beginPath();
    c.moveTo(L * 0.47, h); c.lineTo(L * 0.53, h); c.lineTo(L * 0.95, A); c.lineTo(L * 0.05, A);
    c.fill();
    c.strokeStyle = 'rgba(8,14,16,.5)';
    for (let i = 1; i < 12; i++) {
      const p = (i / 12) ** 2.2, y = h + (A - h) * p, meia = L * (0.03 + 0.42 * p);
      c.lineWidth = 1 + p * 5;
      c.beginPath(); c.moveTo(L / 2 - meia, y); c.lineTo(L / 2 + meia, y); c.stroke();
    }
    // lápides
    for (const [fx, p] of [[0.12, 0.05], [0.3, 0.02], [0.72, 0.03], [0.88, 0.08]]) {
      const s = this.A * (0.035 + p * 0.5), x = L * fx, y = h + (A - h) * p + s * 0.3;
      c.fillStyle = '#22343a';
      c.beginPath();
      c.moveTo(x - s * 0.4, y); c.lineTo(x - s * 0.4, y - s * 0.7);
      c.arc(x, y - s * 0.7, s * 0.4, Math.PI, 0);
      c.lineTo(x + s * 0.4, y);
      c.fill();
    }
  }

  posicao(lado, longe) {
    const perto = (1 - longe) ** 1.7;
    return {
      x: this.L / 2 + lado * this.L * (0.2 + perto * 0.16),
      y: this.horizonte + 12 + (this.A * 0.86 - this.horizonte) * perto,
      s: this.A * (0.11 + perto * 0.55),
    };
  }
  peito(i) {
    const p = this.posicao(i.lado, i.longe);
    return { x: p.x, y: p.y - p.s * 0.6, s: p.s };
  }

  // Leva os pontos da câmera (0 a 1) para a tela, espelhados.
  ponto(p, video) {
    const prop = (video.videoWidth / video.videoHeight) || 4 / 3;
    if (this.usarCamera) {
      const esc = Math.max(this.L / prop, this.A);
      return { x: this.L / 2 + (0.5 - p.x) * esc * prop, y: this.A / 2 + (p.y - 0.5) * esc };
    }
    const alt = Math.min(this.A * 0.55, (this.L * 1.25) / prop);
    return { x: this.L / 2 + (0.5 - p.x) * alt * prop, y: this.A * 0.93 - alt * (1 - p.y) };
  }

  faiscas(nome, x, y, n, forca) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = forca * (0.3 + Math.random());
      this.particulas.push({ nome, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 1, r: 4 + Math.random() * 10 });
    }
  }
  relampago(de, ate) { this.raios.push({ de, ate, vida: 1 }); }

  quadro(dt, { duelo, video, pontos, sinal }) {
    const c = this.c;
    this.relogio += dt;
    this.abalo = Math.max(0, this.abalo - dt * 2.5);
    this.clarao = Math.max(0, this.clarao - dt * 4);
    c.save();
    c.translate((Math.random() - 0.5) * this.abalo * 26, (Math.random() - 0.5) * this.abalo * 26);
    this.desenharFundo(video);
    const inimigos = duelo ? [...duelo.inimigos].sort((a, b) => b.longe - a.longe) : [];
    for (const i of inimigos) this.inimigo(i);
    this.neblina();
    const mao = pontos ? pontos.map((p) => this.ponto(p, video)) : null;
    if (duelo) for (const p of duelo.projeteis) this.projetil(p);
    this.efeitos(dt);
    if (mao) {
      this.palma = mao[9];
      if (duelo?.escudo) this.escudo(this.palma, duelo.energia);
      this.mao(mao, sinal);
    }
    c.restore();
    if (this.clarao > 0) {
      c.fillStyle = `rgba(210,245,255,${this.clarao * 0.35})`;
      c.fillRect(0, 0, this.L, this.A);
    }
  }

  desenharFundo(video) {
    const c = this.c;
    if (!this.usarCamera || !video.videoWidth) { c.drawImage(this.fundo, 0, 0, this.L, this.A); return; }
    const esc = Math.max(this.L / video.videoWidth, this.A / video.videoHeight);
    c.save();
    c.translate(this.L / 2, this.A / 2);
    c.scale(-esc, esc);
    c.drawImage(video, -video.videoWidth / 2, -video.videoHeight / 2);
    c.restore();
    c.fillStyle = 'rgba(10,18,26,.55)';
    c.fillRect(0, 0, this.L, this.A);
  }

  neblina() {
    const c = this.c, h = this.horizonte;
    for (let k = 0; k < 3; k++) {
      const x = this.L * (0.5 + 0.45 * Math.sin(this.relogio * 0.12 + k * 2.1)), r = this.L * 0.7;
      c.save();
      c.translate(x, h + 14 + k * 14);
      c.scale(1, 0.16);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(150,180,180,.26)');
      g.addColorStop(1, 'rgba(150,180,180,0)');
      c.fillStyle = g;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.restore();
    }
  }

  inimigo(i) {
    const c = this.c, p = this.posicao(i.lado, i.longe);
    c.save();
    // sai da neblina aos poucos: primeiro você só ouve
    c.globalAlpha = i.tipo === 'boneco' ? 1 : Math.min(1, Math.max(0, (0.97 - i.longe) / 0.17));
    c.translate(p.x + Math.sin(i.tremor * 25) * i.tremor * p.s * 0.06, p.y);
    c.scale(p.s, p.s);
    c.lineCap = c.lineJoin = 'round';
    this[i.tipo](c, i);
    c.restore();
    if (i.carga > 0) {
      const o = this.orbe(i);
      this.brilho('maldicao', o.x, o.y, p.s * (0.12 + i.carga * 0.35), 0.5 + i.carga * 0.5);
    }
    if (i.tipo === 'bruxo') {
      const w = p.s * 0.6, y = p.y - p.s * 1.32;
      c.fillStyle = 'rgba(0,0,0,.6)';
      c.fillRect(p.x - w / 2, y, w, 6);
      c.fillStyle = COR.maldicao;
      c.fillRect(p.x - w / 2, y, w * Math.max(0, i.vida / i.vidaMaxima), 6);
    }
  }
  orbe(i) {
    const p = this.posicao(i.lado, i.longe);
    return { x: p.x + p.s * 0.36, y: p.y - p.s * 0.98 };
  }

  // Cada figura é desenhada em pé, com 1 de altura e os pés em (0, 0).
  zumbi(c, i) {
    const passo = Math.sin(i.idade * 4.5), claro = i.tremor > 0.6;
    const pele = claro ? '#fff' : '#86a86a', roupa = claro ? '#ffe2c8' : '#4b3f4f', calca = claro ? '#ffe2c8' : '#2a3038';
    c.rotate(passo * 0.05);
    c.strokeStyle = calca; c.lineWidth = 0.12;
    c.beginPath(); c.moveTo(-0.07, -0.42); c.lineTo(-0.09 + passo * 0.04, -0.03); c.moveTo(0.07, -0.42); c.lineTo(0.09 - passo * 0.04, -0.03); c.stroke();
    c.fillStyle = roupa;
    c.beginPath(); c.moveTo(-0.19, -0.75); c.lineTo(0.19, -0.75); c.lineTo(0.15, -0.36); c.lineTo(0.06, -0.41); c.lineTo(-0.02, -0.34); c.lineTo(-0.15, -0.39); c.fill();
    c.strokeStyle = pele; c.lineWidth = 0.075;
    c.beginPath(); c.moveTo(-0.18, -0.7); c.lineTo(-0.27, -0.56 + passo * 0.03); c.lineTo(-0.2, -0.47 + passo * 0.05);
    c.moveTo(0.18, -0.7); c.lineTo(0.28, -0.6 - passo * 0.03); c.lineTo(0.22, -0.5 - passo * 0.05); c.stroke();
    c.fillStyle = pele;
    c.save();
    c.translate(0.01, -0.87); c.rotate(-0.16 + passo * 0.06);
    c.beginPath(); c.ellipse(0, 0, 0.115, 0.135, 0, 0, TAU); c.fill();
    c.fillStyle = '#1b2417';
    c.beginPath(); c.arc(-0.045, -0.015, 0.032, 0, TAU); c.arc(0.05, -0.02, 0.026, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0.005, 0.07, 0.05, 0.022 + Math.abs(passo) * 0.02, 0, 0, TAU); c.fill();
    c.fillStyle = '#ffdf6e';
    c.beginPath(); c.arc(-0.045, -0.012, 0.012, 0, TAU); c.arc(0.05, -0.018, 0.01, 0, TAU); c.fill();
    c.restore();
  }

  espectro(c, i) {
    c.translate(Math.sin(i.idade * 2.2) * 0.08, -0.1 + Math.sin(i.idade * 3) * 0.04);
    c.globalAlpha *= 0.85;
    c.fillStyle = i.tremor > 0.6 ? '#fff' : '#a9c8e6';
    c.beginPath();
    c.moveTo(-0.24, -0.08);
    c.bezierCurveTo(-0.26, -0.6, -0.2, -0.95, 0, -0.95);
    c.bezierCurveTo(0.2, -0.95, 0.26, -0.6, 0.24, -0.08);
    for (let k = 0; k < 6; k++) c.lineTo(0.24 - (k + 0.5) * 0.08, k % 2 ? -0.04 : -0.2 + Math.sin(i.idade * 6 + k) * 0.03);
    c.fill();
    c.fillStyle = '#14202e';
    c.beginPath(); c.ellipse(-0.075, -0.7, 0.036, 0.06, 0.15, 0, TAU); c.ellipse(0.075, -0.7, 0.036, 0.06, -0.15, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0, -0.52, 0.05, 0.085, 0, 0, TAU); c.fill();
  }

  bruxo(c, i) {
    const manto = i.tremor > 0.6 ? '#e6ffd0' : '#3b2540', respira = Math.sin(i.idade * 2) * 0.01;
    c.strokeStyle = '#6b4a2f'; c.lineWidth = 0.035;
    c.beginPath(); c.moveTo(0.32, 0); c.lineTo(0.36, -0.95); c.stroke();
    c.fillStyle = manto;
    c.beginPath(); c.moveTo(-0.3, 0); c.lineTo(-0.13, -0.78 + respira); c.lineTo(0.13, -0.78 + respira); c.lineTo(0.27, 0); c.fill();
    c.strokeStyle = manto; c.lineWidth = 0.12;
    c.beginPath(); c.moveTo(0.1, -0.7); c.lineTo(0.31, -0.6); c.moveTo(-0.1, -0.7); c.lineTo(-0.25, -0.45); c.stroke();
    c.fillStyle = '#c9b08a';
    c.beginPath(); c.arc(0.345, -0.6, 0.045, 0, TAU); c.fill();
    c.fillStyle = '#120c16';
    c.beginPath(); c.ellipse(0, -0.86, 0.11, 0.125, 0, 0, TAU); c.fill();
    c.fillStyle = manto;
    c.beginPath(); c.ellipse(0, -0.95, 0.27, 0.045, 0, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-0.14, -0.96); c.quadraticCurveTo(-0.04, -1.15, 0.12, -1.26); c.quadraticCurveTo(0.08, -1.1, 0.14, -0.96); c.fill();
    c.fillStyle = COR.maldicao;
    c.beginPath(); c.arc(-0.042, -0.86, 0.019, 0, TAU); c.arc(0.042, -0.86, 0.019, 0, TAU); c.fill();
    c.strokeStyle = COR.maldicao; c.lineWidth = 0.02;
    c.beginPath(); c.moveTo(-0.13, -0.42); c.lineTo(0.12, -0.42); c.stroke();
  }

  boneco(c, i) {
    c.rotate(Math.sin(i.tremor * 12) * i.tremor * 0.15);
    c.strokeStyle = '#7a5636'; c.lineWidth = 0.06;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -0.8); c.moveTo(-0.3, -0.62); c.lineTo(0.3, -0.62); c.stroke();
    c.fillStyle = '#c9a25c';
    c.beginPath(); c.ellipse(0, -0.5, 0.16, 0.22, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(0, -0.85, 0.12, 0, TAU); c.fill();
    c.strokeStyle = '#8c3b2a'; c.lineWidth = 0.022;
    for (const r of [0.05, 0.11]) { c.beginPath(); c.arc(0, -0.5, r, 0, TAU); c.stroke(); }
  }

  projetil(p) {
    const origem = this.palma ?? { x: this.L / 2, y: this.A * 0.8 };
    const alvo = p.alvo ? this.peito(p.alvo) : { x: this.L / 2, y: this.horizonte, s: this.A * 0.1 };
    const centro = { x: this.L / 2, y: this.A * 0.7 };
    let de, ate, nome;
    if (p.tipo === 'fogo') [de, ate, nome] = [origem, alvo, 'fogo'];
    else if (p.tipo === 'devolvido') [de, ate, nome] = [origem, alvo, 'escudo'];
    else [de, ate, nome] = [this.orbe(p.alvo), centro, 'maldicao'];
    const t = Math.min(1, p.t), indo = p.tipo !== 'maldicao';
    const x = de.x + (ate.x - de.x) * t, y = de.y + (ate.y - de.y) * t - Math.sin(t * Math.PI) * 30;
    const raio = this.A * (indo ? 0.13 - t * 0.07 : 0.05 + t * t * 0.3);
    this.brilho(nome, x, y, raio, 1);
    this.brilho(nome, x, y, raio * 0.6, 1);
    if (Math.random() < 0.7) this.faiscas(nome, x, y, 1, 40);
  }

  efeitos(dt) {
    for (const q of this.particulas) {
      q.vida -= dt * 1.8;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += 160 * dt;
      if (q.vida > 0) this.brilho(q.nome, q.x, q.y, q.r * q.vida * 1.6, q.vida);
    }
    this.particulas = this.particulas.filter((q) => q.vida > 0).slice(-160);
    const c = this.c;
    for (const r of this.raios) {
      r.vida -= dt * 4;
      if (r.vida <= 0) continue;
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const [esp, cor] of [[14, 'rgba(127,227,255,.25)'], [5, COR.raio], [2, '#fff']]) {
        c.globalAlpha = r.vida;
        c.strokeStyle = cor;
        c.lineWidth = esp;
        c.beginPath();
        c.moveTo(r.de.x, r.de.y);
        for (let k = 1; k < 9; k++) {
          const t = k / 9, d = 34 * Math.sin(t * Math.PI);
          c.lineTo(r.de.x + (r.ate.x - r.de.x) * t + (Math.random() - 0.5) * d * 2, r.de.y + (r.ate.y - r.de.y) * t + (Math.random() - 0.5) * d);
        }
        c.lineTo(r.ate.x, r.ate.y);
        c.stroke();
      }
      c.restore();
    }
    this.raios = this.raios.filter((r) => r.vida > 0);
  }

  escudo(p, energia) {
    const c = this.c, r = Math.min(this.L, this.A) * 0.34;
    this.brilho('escudo', p.x, p.y, r * 1.3, 0.35);
    c.save();
    c.translate(p.x, p.y);
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = COR.escudo;
    c.globalAlpha = 0.35 + energia * 0.6;
    c.lineWidth = 4;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, r * 0.84, 0, TAU); c.stroke();
    c.rotate(this.relogio * 0.7);
    for (const giro of [0, Math.PI / 4]) {
      c.rotate(giro);
      c.strokeRect(-r * 0.594, -r * 0.594, r * 1.188, r * 1.188);
    }
    c.restore();
  }

  mao(m, sinal) {
    const c = this.c, cor = COR[sinal] ?? '#c4d3da';
    const tam = Math.hypot(m[0].x - m[9].x, m[0].y - m[9].y);
    c.save();
    c.lineCap = c.lineJoin = 'round';
    for (const [esp, estilo, alfa] of [[0.3, cor, 0.28], [0.13, cor, 0.9], [0.05, '#fff', 0.9]]) {
      c.strokeStyle = estilo;
      c.globalAlpha = alfa;
      c.lineWidth = Math.max(2, tam * esp);
      c.beginPath();
      for (const linha of DEDOS) linha.forEach((k, j) => (j ? c.lineTo(m[k].x, m[k].y) : c.moveTo(m[k].x, m[k].y)));
      c.stroke();
    }
    c.restore();
    if (sinal === 'fogo') this.brilho('fogo', m[9].x, m[9].y, tam * (1.1 + Math.random() * 0.2), 0.8);
    if (sinal === 'raio') for (const k of [8, 12]) this.brilho('raio', m[k].x, m[k].y, tam * (0.5 + Math.random() * 0.2), 0.9);
  }
}
