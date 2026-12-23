// Traduz os pontos do corpo em movimentos do jogo: soco, agachar e inclinar.
// Não depende da câmera nem da tela, então dá para testar com vídeos gravados.

// Índices dos pontos do modelo de pose.
const NARIZ = 0, OMBROS = [11, 12], COTOVELOS = [13, 14], PULSOS = [15, 16], QUADRIS = [23, 24];
const LADOS = ['esquerda', 'direita'];

// Distâncias em "larguras de ombro" da pessoa, para valer em qualquer distância da câmera.
export const LIMITES = {
  inclinar: 0.4, voltarDeInclinar: 0.26,
  agachar: 0.5, voltarDeAgachar: 0.32, quadrilDesce: 0.14,
  subidaDoSoco: 0.18, velocidadeDoSoco: 1.5, alturaDoSoco: 0.7, recolher: 0.12, intervaloDoSoco: 0.18,
};

const meio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const dist = (a, b, pesoZ = 1) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * pesoZ);
const visivel = (p, minimo = 0.5) => (p.visibility ?? 1) >= minimo;

export class Corpo {
  constructor() {
    this.base = null;
    this.zerar();
  }
  zerar() {
    this.inclinacao = 0; // -1 esquerda do jogador, 1 direita
    this.queda = 0;
    this.lado = 0;
    this.agachado = false;
    this.guarda = false;
    this.maos = [novaMao(), novaMao()];
    this.paradoDesde = null;
    this.foraDesde = null;
    this.vistoEm = -1;
  }

  // pontos: 33 pontos normalizados. proporcao: largura / altura da imagem. t: segundos.
  // Devolve a lista de socos dados neste quadro.
  ler(pontos, proporcao, t) {
    if (!pontos) return [];
    const p = pontos.map((q) => ({ x: q.x * proporcao, y: q.y, z: q.z * proporcao, visibility: q.visibility }));
    if (!OMBROS.every((i) => visivel(p[i]))) return [];
    const dt = this.vistoEm < 0 ? 0 : Math.min(0.3, t - this.vistoEm);
    this.vistoEm = t;

    const ombros = meio(p[11], p[12]), quadril = meio(p[23], p[24]);
    const temQuadril = QUADRIS.every((i) => visivel(p[i], 0.5) && p[i].y < 1);
    this.medida = {
      x: (p[NARIZ].x + ombros.x) / 2,
      y: ombros.y,
      quadril: temQuadril ? quadril.y : null,
      // De lado, os ombros parecem estreitos; o tronco segura a escala.
      escala: Math.max(dist(p[11], p[12]), temQuadril ? dist(ombros, quadril, 0) * 0.62 : 0),
    };
    this.guarda = [0, 1].every((i) => p[PULSOS[i]].y < p[COTOVELOS[i]].y && p[PULSOS[i]].y < ombros.y + this.medida.escala * 0.55);
    if (!this.base) return [];
    this.lerPostura(dt, t);
    return this.lerSocos(p, ombros, t);
  }

  // Guarda a posição de agora como a posição "em pé".
  marcarBase() {
    this.base = { ...this.medida };
    this.zerar();
  }

  lerPostura(dt, t) {
    const { base, medida } = this;
    // A câmera frontal entrega a imagem sem espelhar: ir para a direita diminui o x.
    this.inclinacao = -(medida.x - base.x) / base.escala;
    this.queda = (medida.y - base.y) / base.escala;
    const quadrilDesceu = medida.quadril === null || base.quadril === null
      || (medida.quadril - base.quadril) / base.escala > LIMITES.quadrilDesce;

    this.agachado = this.agachado ? this.queda > LIMITES.voltarDeAgachar : this.queda > LIMITES.agachar && quadrilDesceu;
    const limite = this.lado ? LIMITES.voltarDeInclinar : LIMITES.inclinar;
    this.lado = Math.abs(this.inclinacao) > limite ? Math.sign(this.inclinacao) : 0;

    // A pessoa anda um pouco durante a luta: a base acompanha devagar quando está neutra,
    // e depressa se ela ficou muito tempo fora do lugar (mudou de posição, não inclinou).
    const neutro = Math.abs(this.inclinacao) < 0.25 && Math.abs(this.queda) < 0.25;
    if (neutro) this.foraDesde = null;
    else this.foraDesde ??= t;
    const mudouDeLugar = this.foraDesde !== null && t - this.foraDesde > 3.5;
    const ritmo = neutro ? 7 : mudouDeLugar ? 0.8 : 0;
    if (ritmo) {
      const k = 1 - Math.exp(-dt / ritmo);
      base.x += (medida.x - base.x) * k;
      base.y += (medida.y - base.y) * k;
      if (medida.quadril !== null) base.quadril = base.quadril === null ? medida.quadril : base.quadril + (medida.quadril - base.quadril) * k;
      if (neutro) base.escala += (medida.escala - base.escala) * k * 0.3;
    }
  }

  // Um soco é o cotovelo subindo depressa até perto da altura do ombro. Visto de frente, o
  // punho vem na direção da câmera e quase não se move na imagem, e a profundidade estimada
  // treme demais; já o cotovelo sobe em qualquer soco (reto, cruzado ou de baixo para cima).
  lerSocos(p, ombros, t) {
    const socos = [], E = this.base.escala;
    this.maos.forEach((mao, i) => {
      const pulso = p[PULSOS[i]], ombro = p[OMBROS[i]], cotovelo = p[COTOVELOS[i]];
      mao.x = -(pulso.x - ombros.x) / E;
      mao.y = -(pulso.y - ombros.y) / E;
      if (!visivel(cotovelo, 0.4)) { mao.passado.length = 0; return; }
      const altura = (ombro.y - cotovelo.y) / E; // 0 na linha do ombro, negativa abaixo
      const passado = mao.passado;
      passado.push({ t, altura });
      while (passado.length > 2 && t - passado[0].t > 0.2) passado.shift();
      mao.altura = altura;
      // Altura de descanso: acompanha o cotovelo baixo na hora e sobe devagar.
      mao.descanso = mao.descanso === null ? altura : Math.min(altura, mao.descanso + (altura - mao.descanso) * 0.03);
      if (!mao.pronta) {
        mao.pico = Math.max(mao.pico, altura);
        if (altura < mao.pico - LIMITES.recolher) mao.pronta = true;
      }
      const antes = passado.reduce((a, b) => (b.altura <= a.altura ? b : a));
      const subida = altura - antes.altura;
      mao.velocidade = subida / Math.max(t - antes.t, 0.04);
      if (!mao.pronta || t - mao.ultimo < LIMITES.intervaloDoSoco) return;
      if (subida > LIMITES.subidaDoSoco && mao.velocidade > LIMITES.velocidadeDoSoco && altura > mao.descanso * LIMITES.alturaDoSoco) {
        mao.pronta = false;
        mao.pico = altura;
        mao.ultimo = t;
        socos.push({ mao: LADOS[i], forca: Math.min(1, Math.max(0, (mao.velocidade - 1.5) / 5)) });
      }
    });
    return socos;
  }

  // O que falta para a pessoa estar bem posicionada. Devolve null quando está tudo certo.
  problemaDePosicao(pontos) {
    if (!pontos) return 'ninguem';
    if (!OMBROS.every((i) => visivel(pontos[i]))) return 'ninguem';
    if (pontos[NARIZ].y < 0.06) return 'cabeca';
    if (!QUADRIS.every((i) => visivel(pontos[i]) && pontos[i].y < 0.94)) return 'perto';
    const x = meio(pontos[11], pontos[12]).x;
    if (x < 0.3) return 'vaParaEsquerda';
    if (x > 0.7) return 'vaParaDireita';
    return null;
  }
}

function novaMao() {
  return { x: 0, y: 0, altura: 0, descanso: null, velocidade: 0, pico: 0, pronta: true, ultimo: -1, passado: [] };
}
