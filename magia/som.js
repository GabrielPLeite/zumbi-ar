// Todos os sons são gerados na hora, sem arquivos. Os dos inimigos passam por um
// posicionador 3D, para o fone indicar de que lado eles vêm.
export class Som {
  constructor() {
    this.ctx = new AudioContext();
    this.saida = this.ctx.createDynamicsCompressor();
    this.saida.connect(this.ctx.destination);
    const n = this.ctx.sampleRate * 2;
    this.ruidoBase = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.ruidoBase.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  retomar() { return this.ctx.resume(); }
  pausar() { return this.ctx.suspend(); }

  // lado: -1 esquerda, 1 direita. longe: 0 colado em você, 1 no fundo.
  lugar(lado, longe) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 2;
    p.rolloffFactor = 0.9;
    this.mover(p, lado, longe);
    p.connect(this.saida);
    return p;
  }
  mover(p, lado, longe) {
    p.positionX.value = lado * (2 + longe * 4);
    p.positionY.value = 0;
    p.positionZ.value = -(0.6 + longe * 5);
  }

  volume(pico, ataque, duracao, destino = this.saida) {
    const g = this.ctx.createGain(), t = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
    g.connect(destino);
    return g;
  }
  tom(tipo, de, ate, duracao, destino) {
    const o = this.ctx.createOscillator(), t = this.ctx.currentTime;
    o.type = tipo;
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(ate, t + duracao);
    o.connect(destino);
    o.start(t);
    o.stop(t + duracao);
    return o;
  }
  ruido(tipo, de, ate, duracao, destino, q = 1) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), t = this.ctx.currentTime;
    s.buffer = this.ruidoBase;
    s.loop = true;
    f.type = tipo;
    f.Q.value = q;
    f.frequency.setValueAtTime(de, t);
    f.frequency.exponentialRampToValueAtTime(ate, t + duracao);
    s.connect(f).connect(destino);
    s.start(t, Math.random());
    s.stop(t + duracao);
  }

  vento() {
    if (this.ventoLigado) return;
    this.ventoLigado = true;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    const onda = this.ctx.createOscillator(), forca = this.ctx.createGain();
    s.buffer = this.ruidoBase;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 320;
    f.Q.value = 1.5;
    g.gain.value = 0.05;
    onda.frequency.value = 0.13;
    forca.gain.value = 160;
    onda.connect(forca).connect(f.frequency);
    s.connect(f).connect(g).connect(this.saida);
    s.start();
    onda.start();
  }

  zumbi(p) {
    const base = 70 + Math.random() * 25;
    const v = this.volume(1.1, 0.25, 1.3, p);
    for (const formante of [420, 900]) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = formante;
      f.Q.value = 4;
      f.connect(v);
      this.tom('sawtooth', base * 1.25, base * 0.8, 1.3, f);
    }
    this.ruido('bandpass', 500, 260, 1.1, this.volume(0.25, 0.3, 1.1, p), 3);
  }
  espectro(p) {
    const f = 520 + Math.random() * 200;
    this.tom('sine', f, f * 1.7, 0.9, this.volume(0.35, 0.3, 0.9, p));
    this.tom('sine', f * 1.02, f * 1.5, 0.9, this.volume(0.3, 0.35, 0.9, p));
    this.ruido('bandpass', 2400, 4200, 0.9, this.volume(0.3, 0.4, 0.9, p), 6);
  }
  bruxoCarrega(p, duracao) {
    this.tom('sawtooth', 90, 520, duracao, this.volume(0.5, duracao * 0.9, duracao, p));
    this.tom('sine', 180, 1040, duracao, this.volume(0.5, duracao * 0.9, duracao, p));
  }
  bruxoAtira(p) { this.ruido('lowpass', 2600, 300, 0.7, this.volume(1, 0.02, 0.7, p)); }

  fogo() {
    this.ruido('lowpass', 500, 2800, 0.45, this.volume(0.6, 0.06, 0.5));
    this.tom('sine', 170, 60, 0.4, this.volume(0.5, 0.02, 0.4));
  }
  explosao(p) {
    this.ruido('lowpass', 1800, 120, 0.6, this.volume(1.6, 0.01, 0.6, p));
    this.tom('sine', 120, 35, 0.5, this.volume(1.4, 0.01, 0.5, p));
  }
  raio() {
    this.ruido('highpass', 5000, 900, 0.28, this.volume(0.5, 0.005, 0.28));
    this.tom('square', 1500, 70, 0.22, this.volume(0.16, 0.005, 0.22));
  }
  escudo() {
    this.tom('triangle', 220, 440, 0.4, this.volume(0.25, 0.05, 0.4));
    this.tom('sine', 330, 660, 0.5, this.volume(0.2, 0.08, 0.5));
  }
  bloqueio() {
    for (const f of [392, 587, 1175]) this.tom('sine', f, f * 0.98, 1.1, this.volume(0.28, 0.005, 1.1));
  }
  fraco(p) { this.tom('triangle', 300, 200, 0.15, this.volume(0.5, 0.01, 0.15, p)); }
  dano() {
    this.tom('sine', 140, 38, 0.45, this.volume(0.9, 0.005, 0.45));
    this.ruido('lowpass', 900, 150, 0.3, this.volume(0.5, 0.005, 0.3));
  }
  notas(lista) {
    lista.forEach((f, i) => setTimeout(() => this.tom('triangle', f, f, 0.6, this.volume(0.25, 0.02, 0.6)), i * 130));
  }
  acerto() { this.notas([523, 784]); }
  vitoria() { this.notas([392, 523, 659, 784, 1047]); }
  derrota() { this.notas([330, 294, 247, 165]); }
}
