// Regras da partida. Não desenha nada nem fala com a câmera: recebe os sinais prontos
// e avisa o que aconteceu por meio de `avisar(nome, dados)`.
export const VIDA_MAXIMA = 5;

// lado: -1 (esquerda) a 1 (direita). longe: 1 no fundo da neblina, 0 colado em você.
const TIPOS = {
  zumbi: { vida: 2, velocidade: 1 / 9, dano: { fogo: 2, raio: 1 }, som: 2.1 },
  espectro: { vida: 2, velocidade: 1 / 6.5, dano: { fogo: 1, raio: 2 }, som: 1.4 },
  bruxo: { vida: 14, velocidade: 1 / 6, dano: { fogo: 1, raio: 1 }, para: 0.55 },
  boneco: { vida: Infinity, velocidade: 0, dano: { fogo: 1, raio: 1 } },
};

export const ONDAS = [
  { nome: 'Os mortos acordam', dica: 'Zumbis queimam: use a palma aberta',
    chegadas: [[0.5, 'zumbi', 0], [5, 'zumbi', -0.9], [9.5, 'zumbi', 0.9], [13, 'zumbi', -0.5], [15.5, 'zumbi', 0.6]] },
  { nome: 'Vozes na neblina', dica: 'Espectros temem o raio: use dois dedos',
    chegadas: [[0.5, 'espectro', 0.8], [5, 'espectro', -0.8], [8.5, 'zumbi', 0.3], [12, 'espectro', -0.4], [14, 'zumbi', 0.9], [17, 'espectro', 0.2]] },
  { nome: 'O duelo', dica: 'Quando o bruxo atirar, feche a mão',
    chegadas: [[0.5, 'bruxo', 0], [11, 'zumbi', -0.9], [20, 'espectro', 0.9], [30, 'zumbi', 0.7]] },
];

const ESPERA_ENTRE_FEITICOS = 0.45;
const REPETIR_SEGURANDO = 1.4;
const CARGA_DO_BRUXO = 1.5;

export class Duelo {
  constructor(avisar) {
    this.avisar = avisar;
    this.vida = VIDA_MAXIMA;
    this.energia = 1;
    this.escudo = false;
    this.inimigos = [];
    this.projeteis = [];
    this.derrotados = 0;
    this.bloqueios = 0;
    this.onda = -1;
    this.estado = 'livre'; // livre | onda | intervalo | vitoria | derrota
    this.tempo = 0;
    this.recarga = 0;
    this.segurando = 0;
    this.sinal = null;
  }

  comecarOnda(numero) {
    this.onda = numero;
    this.estado = 'onda';
    this.tempo = 0;
    this.fila = [...ONDAS[numero].chegadas];
    this.avisar('onda', { numero, ...ONDAS[numero] });
  }

  chegar(tipo, lado, longe = 1) {
    const inimigo = { tipo, lado, longe, vida: TIPOS[tipo].vida, vidaMaxima: TIPOS[tipo].vida, idade: 0, proximoSom: 0, tremor: 0, ciclo: 0, carga: 0 };
    this.inimigos.push(inimigo);
    this.avisar('chegou', inimigo);
    return inimigo;
  }

  // sinal: o que a mão está fazendo agora. formou: true só no instante em que o sinal nasce.
  receberSinal(sinal, formou) {
    if (sinal !== this.sinal) this.segurando = 0;
    this.sinal = sinal;
    if (formou && (sinal === 'fogo' || sinal === 'raio')) this.lancar(sinal);
  }

  alvo() {
    return this.inimigos.filter((i) => i.longe < 0.97).sort((a, b) => a.longe - b.longe)[0] ?? null;
  }

  lancar(feitico) {
    if (this.recarga > 0 || this.estado === 'vitoria' || this.estado === 'derrota') return;
    this.recarga = ESPERA_ENTRE_FEITICOS;
    this.segurando = 0;
    const alvo = this.alvo();
    this.avisar('feitico', { feitico, alvo });
    if (feitico === 'raio') { if (alvo) this.acertar(alvo, 'raio'); }
    else this.projeteis.push({ tipo: 'fogo', alvo, t: 0, duracao: 0.25 + (alvo?.longe ?? 1) * 0.3 });
  }

  acertar(inimigo, feitico, dano = TIPOS[inimigo.tipo].dano[feitico]) {
    if (!this.inimigos.includes(inimigo)) return;
    inimigo.vida -= dano;
    inimigo.tremor = 1;
    const forte = dano > 1 || inimigo.tipo === 'bruxo' || inimigo.tipo === 'boneco';
    this.avisar('acertou', { inimigo, feitico, forte });
    if (inimigo.vida > 0) return;
    this.inimigos.splice(this.inimigos.indexOf(inimigo), 1);
    this.derrotados++;
    this.avisar('derrotou', { inimigo, feitico });
  }

  sofrer(origem) {
    if (this.escudo) {
      this.bloqueios++;
      this.avisar('bloqueou', origem);
      return true;
    }
    this.vida--;
    this.avisar('dano', origem);
    if (this.vida <= 0) {
      this.estado = 'derrota';
      this.avisar('derrota');
    }
    return false;
  }

  atualizar(dt) {
    if (this.estado === 'vitoria' || this.estado === 'derrota') return;
    this.tempo += dt;
    this.recarga = Math.max(0, this.recarga - dt);
    this.atualizarSinal(dt);
    this.atualizarProjeteis(dt);
    for (const inimigo of [...this.inimigos]) {
      this.atualizarInimigo(inimigo, dt);
      if (this.estado === 'derrota') return;
    }
    this.atualizarOnda();
  }

  atualizarSinal(dt) {
    this.segurando += dt;
    if ((this.sinal === 'fogo' || this.sinal === 'raio') && this.segurando > REPETIR_SEGURANDO) this.lancar(this.sinal);
    // Depois de esgotar, o escudo só volta com um pouco de energia, senão ficaria piscando.
    const podeProteger = this.escudo ? this.energia > 0 : this.energia > 0.2;
    const antes = this.escudo;
    this.escudo = this.sinal === 'escudo' && podeProteger;
    if (this.escudo && !antes) this.avisar('escudo');
    this.energia = Math.min(1, Math.max(0, this.energia + dt * (this.escudo ? -0.3 : 0.22)));
  }

  atualizarProjeteis(dt) {
    for (const p of [...this.projeteis]) {
      p.t += dt / p.duracao;
      if (p.t < 1) continue;
      this.projeteis.splice(this.projeteis.indexOf(p), 1);
      if (p.tipo === 'fogo') { if (p.alvo) this.acertar(p.alvo, 'fogo'); }
      else if (p.tipo === 'devolvido') this.acertar(p.alvo, 'devolvido', 3);
      else if (this.sofrer(p.alvo)) this.projeteis.push({ tipo: 'devolvido', alvo: p.alvo, t: 0, duracao: 0.5 });
    }
  }

  atualizarInimigo(i, dt) {
    const tipo = TIPOS[i.tipo];
    i.idade += dt;
    i.tremor = Math.max(0, i.tremor - dt * 4);
    i.longe = Math.max(tipo.para ?? 0, i.longe - tipo.velocidade * dt);
    if (tipo.som && (i.proximoSom -= dt) <= 0) {
      i.proximoSom = tipo.som * (0.8 + Math.random() * 0.4);
      this.avisar('som', i);
    }
    if (i.tipo === 'bruxo') this.atualizarBruxo(i, dt);
    else if (i.longe <= 0.05 && tipo.velocidade) {
      this.sofrer(i);
      i.longe = 0.45; // o golpe, acertando ou não, joga o inimigo para trás
    }
  }

  atualizarBruxo(i, dt) {
    if (i.longe > TIPOS.bruxo.para) return;
    i.ciclo += dt;
    if (i.carga === 0 && i.ciclo > 2) {
      i.carga = 0.001;
      this.avisar('bruxoCarrega', { inimigo: i, duracao: CARGA_DO_BRUXO });
    } else if (i.carga > 0) {
      i.carga = Math.min(1, i.carga + dt / CARGA_DO_BRUXO);
      if (i.carga === 1) {
        i.carga = 0;
        i.ciclo = 0;
        this.projeteis.push({ tipo: 'maldicao', alvo: i, t: 0, duracao: 0.9 });
        this.avisar('bruxoAtira', i);
      }
    }
  }

  atualizarOnda() {
    if (this.estado === 'onda') {
      while (this.fila.length && this.fila[0][0] <= this.tempo) {
        const [, tipo, lado] = this.fila.shift();
        this.chegar(tipo, lado);
      }
      // Derrotar o bruxo encerra o duelo, mesmo que faltem ajudantes.
      const bruxoCaiu = this.onda === ONDAS.length - 1 && this.tempo > 1 && !this.inimigos.some((i) => i.tipo === 'bruxo');
      if (bruxoCaiu) {
        this.estado = 'vitoria';
        this.inimigos = [];
        this.avisar('vitoria');
      } else if (!this.fila.length && !this.inimigos.length) {
        this.estado = 'intervalo';
        this.tempo = 0;
        this.avisar('fimDaOnda');
      }
    } else if (this.estado === 'intervalo' && this.tempo > 2.5) {
      this.comecarOnda(this.onda + 1);
    }
  }
}
