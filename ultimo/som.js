// Todos os sons são gerados na hora, sem arquivos. Os do inimigo saem do lado
// em que ele prepara o golpe, para o fone avisar antes da vista.
export class Som {
  constructor() {
    const c = this.ctx = new AudioContext();
    this.saida = c.createDynamicsCompressor();
    this.saida.threshold.value = -16;
    this.saida.connect(c.destination);
    const n = c.sampleRate * 2;
    this.chiado = c.createBuffer(1, n, c.sampleRate);
    const d = this.chiado.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // Eco de poço de pedra.
    const eco = c.createConvolver(), resposta = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate);
    for (let canal = 0; canal < 2; canal++) {
      const r = resposta.getChannelData(canal);
      for (let i = 0; i < r.length; i++) r[i] = (Math.random() * 2 - 1) * (1 - i / r.length) ** 3.2;
    }
    eco.buffer = resposta;
    const nivel = c.createGain();
    nivel.gain.value = 0.16;
    this.eco = eco;
    eco.connect(nivel).connect(this.saida);
    this.musica = c.createGain();
    this.musica.gain.value = 0.75;
    this.musica.connect(this.saida);
    this.musica.connect(eco);
    this.intensidade = 0;
  }
  retomar() { return this.ctx.resume(); }
  pausar() { return this.ctx.suspend(); }

  // lado: -1 esquerda, 0 na frente, 1 direita.
  lugar(lado = 0, altura = 0) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.refDistance = 1.5;
    p.positionX.value = lado * 1.8;
    p.positionY.value = altura;
    p.positionZ.value = lado ? -0.8 : -1.5;
    p.connect(this.saida);
    p.connect(this.eco);
    return p;
  }
  volume(pico, ataque, duracao, destino, quando = this.ctx.currentTime) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, quando);
    g.gain.exponentialRampToValueAtTime(pico, quando + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);
    g.connect(destino);
    return g;
  }
  tom(tipo, de, ate, duracao, destino, quando = this.ctx.currentTime) {
    const o = this.ctx.createOscillator();
    o.type = tipo;
    o.frequency.setValueAtTime(de, quando);
    o.frequency.exponentialRampToValueAtTime(ate, quando + duracao);
    o.connect(destino);
    o.start(quando);
    o.stop(quando + duracao);
  }
  ruido(tipo, de, ate, duracao, destino, q = 1, quando = this.ctx.currentTime) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.chiado;
    s.loop = true;
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(de, quando);
    f.frequency.exponentialRampToValueAtTime(ate, quando + duracao);
    s.connect(f).connect(destino);
    s.start(quando, Math.random());
    s.stop(quando + duracao);
  }

  /* ---------- trilha: tambores que apertam conforme a luta ---------- */

  comecarTrilha() {
    if (this.relogio) return;
    const c = this.ctx, grave = c.createBiquadFilter(), g = c.createGain();
    grave.type = 'lowpass';
    grave.frequency.value = 170;
    g.gain.value = 0.16;
    for (const f of [41.2, 41.5, 61.8]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(grave);
      o.start();
    }
    grave.connect(g).connect(this.musica);
    this.passo = 0;
    this.proximo = c.currentTime + 0.1;
    this.relogio = setInterval(() => this.marcar(), 60);
  }
  marcar() {
    const c = this.ctx;
    if (c.state !== 'running') return;
    if (this.proximo < c.currentTime) this.proximo = c.currentTime + 0.05;
    while (this.proximo < c.currentTime + 0.16) {
      const p = this.passo++ % 16, i = this.intensidade, t = this.proximo;
      // 0 silêncio, 1 espera, 2 luta, 3 fim da luta.
      if (i >= 1 && (p === 0 || (i >= 2 && (p === 6 || p === 10)) || (i >= 3 && p % 2 === 0))) this.tambor(t, p === 0 ? 1 : 0.62);
      if (i >= 2 && (p === 4 || p === 12)) this.placa(t, 0.4);
      if (i >= 2 && p % 2 === 1 && (i >= 3 || p % 4 === 3)) this.ruido('highpass', 7000, 5000, 0.05, this.volume(0.07, 0.002, 0.05, this.musica, t), 1, t);
      this.proximo += 60 / (i >= 3 ? 148 : 122) / 4;
    }
  }
  tambor(t, v) {
    this.tom('sine', 105, 38, 0.42, this.volume(0.9 * v, 0.004, 0.42, this.musica, t), t);
    this.ruido('lowpass', 420, 90, 0.12, this.volume(0.5 * v, 0.003, 0.12, this.musica, t), 1, t);
  }
  placa(t, v) {
    this.ruido('bandpass', 1500, 500, 0.2, this.volume(v * 0.6, 0.002, 0.2, this.musica, t), 1.2, t);
    this.tom('triangle', 210, 90, 0.16, this.volume(v * 0.5, 0.002, 0.16, this.musica, t), t);
  }

  /* ---------- luta ---------- */

  vento(mao) { this.ruido('bandpass', 700, 1700, 0.13, this.volume(0.25, 0.03, 0.13, this.lugar(mao === 'direita' ? 0.4 : -0.4)), 1.5); }
  impacto(forca, critico) {
    const p = this.lugar(0), v = 0.8 + forca * 0.5;
    this.tom('sine', critico ? 150 : 120, 36, 0.24, this.volume(v * 1.3, 0.003, 0.24, p));
    this.ruido('lowpass', critico ? 3200 : 1900, 180, 0.13, this.volume(v, 0.002, 0.13, p));
    if (critico) this.ruido('bandpass', 2600, 900, 0.07, this.volume(0.6, 0.002, 0.07, p), 3);
  }
  explosao() {
    const p = this.lugar(0);
    this.ruido('lowpass', 2400, 90, 0.8, this.volume(1.6, 0.005, 0.8, p));
    this.tom('sine', 90, 28, 0.7, this.volume(1.5, 0.005, 0.7, p));
  }
  bloqueio() {
    const p = this.lugar(0);
    for (const f of [310, 747, 1290, 2110]) this.tom('triangle', f, f * 0.97, 0.22, this.volume(0.16, 0.002, 0.22, p));
    this.ruido('lowpass', 900, 200, 0.08, this.volume(0.5, 0.002, 0.08, p));
  }
  rosnar(lado, duracao = 0.8, tomBase = 62) {
    const p = this.lugar(lado), v = this.volume(1.1, duracao * 0.3, duracao, p);
    for (const formante of [310, 760]) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = formante;
      f.Q.value = 3.5;
      f.connect(v);
      this.tom('sawtooth', tomBase, tomBase * 1.45, duracao, f);
      this.tom('sawtooth', tomBase * 1.03, tomBase * 1.4, duracao, f);
    }
    this.ruido('bandpass', 380, 620, duracao, this.volume(0.3, duracao * 0.4, duracao, p), 2);
  }
  // Golpe alto: metal arrastando. Golpe de um lado: rosnado naquele lado.
  ameaca(golpe, duracao) {
    if (golpe === 'alto') {
      const p = this.lugar(-0.5, 1);
      this.ruido('bandpass', 1900, 4600, duracao * 0.9, this.volume(0.5, duracao * 0.7, duracao * 0.9, p), 9);
      this.tom('triangle', 840, 1320, duracao * 0.9, this.volume(0.13, duracao * 0.7, duracao * 0.9, p));
    } else this.rosnar(golpe === 'direita' ? 1 : -1, duracao * 0.9);
  }
  golpe(golpe) {
    const p = this.lugar(golpe === 'alto' ? 0 : golpe === 'direita' ? 0.8 : -0.8);
    this.ruido('bandpass', 380, 1500, 0.28, this.volume(1.4, 0.09, 0.28, p), 1.2);
    if (golpe !== 'alto') this.tom('sine', 75, 30, 0.45, this.volume(0.9, 0.1, 0.45, p));
  }
  dano() {
    this.tom('sine', 130, 30, 0.55, this.volume(1.5, 0.004, 0.55, this.saida));
    this.ruido('lowpass', 1500, 120, 0.35, this.volume(1, 0.003, 0.35, this.saida));
    this.tom('sine', 2900, 2700, 1.1, this.volume(0.05, 0.05, 1.1, this.saida)); // zumbido no ouvido
  }
  esquiva() { this.tom('sine', 66, 44, 0.5, this.volume(0.8, 0.01, 0.5, this.saida)); }
  abriu() {
    this.rosnar(0, 0.45, 48);
    this.tom('sine', 52, 98, 0.35, this.volume(0.8, 0.2, 0.35, this.saida));
  }
  sino(v = 1) {
    for (const [f, d] of [[110, 3], [221, 2.4], [331, 1.7], [467, 1.2]]) this.tom('sine', f, f * 0.995, d, this.volume(0.34 * v, 0.004, d, this.eco));
    this.tom('sine', 110, 109, 2.4, this.volume(0.5 * v, 0.004, 2.4, this.saida));
  }
  queda() {
    this.rosnar(0, 1.7, 44);
    this.explosao();
    this.ruido('highpass', 3000, 900, 2.4, this.volume(0.3, 0.4, 2.4, this.lugar(0)));
  }
  marca() { this.tambor(this.ctx.currentTime, 0.9); }
}
