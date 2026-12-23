// Regras do combate, sem desenho nem som. Avisa o resto do jogo por eventos.

export const VIDA_DO_JOGADOR = 100;

// golpe 'alto' passa na altura da cabeça: agachar.
// golpe 'esquerda' ou 'direita' cai desse lado do jogador: inclinar para o outro.
export const INIMIGOS = [
  { id: 'carcereiro', nome: 'O Carcereiro', frase: 'Ele nunca deixou ninguém subir.', vida: 190, dano: 10, aviso: 1.5, espera: [1.1, 1.8], aberto: 2.1, combos: [1, 1, 1, 2] },
  { id: 'ceifador', nome: 'O Ceifador', frase: 'Rápido. Não olhe para a lâmina, olhe para o ombro.', vida: 250, dano: 12, aviso: 1.2, espera: [0.8, 1.4], aberto: 1.8, combos: [1, 2, 2] },
  { id: 'carrasco', nome: 'O Carrasco', frase: 'A porta está atrás dele.', vida: 340, dano: 14, aviso: 1.1, espera: [0.7, 1.3], aberto: 1.8, combos: [2, 2, 3] },
];

export const PODERES = {
  peso: { nome: 'Punho de ferro', texto: 'Seus golpes causam 35% mais dano.' },
  sangue: { nome: 'Sangue frio', texto: 'O inimigo fica aberto por mais tempo.' },
  brasa: { nome: 'Punho em brasa', texto: 'A cada 6 acertos seguidos, um golpe explode.' },
  casca: { nome: 'Casca grossa', texto: 'Recupera a vida e sofre 30% menos dano.' },
};
export const ESCOLHAS = [['peso', 'sangue'], ['brasa', 'casca']];

const SOCOS_PARA_QUEBRAR_GUARDA = 9;
const SOCOS_DO_FIM = 8;
const TEMPO_DO_FIM = 6;
// A câmera entrega o movimento com atraso, então a esquiva vale um pouco antes e depois do impacto.
const FOLGA_ANTES = 0.22, FOLGA_DEPOIS = 0.16;
const TEMPO_ENTRE_COMBOS = 0.75;

const sorteio = (min, max) => min + Math.random() * (max - min);

export class Luta {
  constructor(indice, jogador, aviso) {
    this.tipo = INIMIGOS[indice];
    this.jogador = jogador;
    this.emitir = aviso;
    this.vida = this.tipo.vida;
    this.folego = 1; // dificuldade: maior que 1 dá mais tempo de reação
    this.seguidos = 0;
    this.golpesNaGuarda = 0;
    this.ultimosGolpes = [];
    this.mudar('entrada', 2.4);
  }

  mudar(estado, duracao) {
    this.estado = estado;
    this.duracao = duracao;
    this.resta = duracao;
  }
  get progresso() { return 1 - Math.max(0, this.resta) / this.duracao; }

  // corpo: { lado: -1 | 0 | 1, agachado }
  atualizar(dt, corpo) {
    this.resta -= dt;
    if (this.estado === 'ameaca' && this.resta < FOLGA_ANTES) this.conferirEsquiva(corpo);
    if (this.estado === 'golpe') this.conferirEsquiva(corpo);
    if (this.resta > 0) return;

    if (this.estado === 'entrada' || this.estado === 'aberto' || this.estado === 'recuo') this.esperar();
    else if (this.estado === 'guarda') {
      this.faltam = this.tipo.combos[Math.floor(Math.random() * this.tipo.combos.length)];
      this.ameacar(this.tipo.aviso);
    } else if (this.estado === 'ameaca') {
      this.mudar('golpe', FOLGA_DEPOIS);
      this.emitir('golpe', { golpe: this.golpe });
    } else if (this.estado === 'golpe') this.resolverGolpe();
    else if (this.estado === 'fim') {
      // Não conseguiu terminar: o inimigo se levanta com um resto de vida.
      this.vida = this.tipo.vida * 0.15;
      this.emitir('levantou');
      this.mudar('recuo', 1.2);
    }
  }

  esperar() {
    this.golpesNaGuarda = 0;
    this.mudar('guarda', sorteio(...this.tipo.espera) * this.folego);
    this.emitir('guarda');
  }
  ameacar(tempo) {
    // Nunca o mesmo golpe três vezes seguidas, para o corpo trabalhar por inteiro.
    let opcoes = ['alto', 'esquerda', 'direita'];
    const [a, b] = this.ultimosGolpes;
    if (a && a === b) opcoes = opcoes.filter((g) => g !== a);
    this.golpe = opcoes[Math.floor(Math.random() * opcoes.length)];
    this.ultimosGolpes = [this.golpe, a];
    this.esquivou = false;
    this.mudar('ameaca', tempo * this.folego);
    this.emitir('ameaca', { golpe: this.golpe, duracao: this.duracao });
  }
  conferirEsquiva({ lado, agachado }) {
    if (this.golpe === 'alto' ? agachado : lado === (this.golpe === 'esquerda' ? 1 : -1)) this.esquivou = true;
  }
  resolverGolpe() {
    const { jogador } = this;
    if (this.esquivou) {
      jogador.esquivas++;
      this.folego = Math.max(0.85, this.folego - 0.03);
      this.emitir('esquivou', { golpe: this.golpe });
    } else {
      const dano = this.tipo.dano * (jogador.poderes.has('casca') ? 0.7 : 1);
      jogador.vida = Math.max(0, jogador.vida - dano);
      this.seguidos = 0;
      this.folego = Math.min(1.45, this.folego + 0.1);
      this.emitir('levou', { golpe: this.golpe });
      if (jogador.vida <= 0) {
        this.mudar('derrota', Infinity);
        this.emitir('derrota');
        return;
      }
    }
    this.faltam--;
    if (this.faltam > 0) this.ameacar(Math.max(0.85, this.tipo.aviso * TEMPO_ENTRE_COMBOS));
    else if (this.esquivou) this.abrir();
    else this.mudar('recuo', 0.9);
  }
  abrir() {
    this.mudar('aberto', this.tipo.aberto * (this.jogador.poderes.has('sangue') ? 1.4 : 1));
    this.emitir('abriu');
  }

  soco({ mao, forca }) {
    const { jogador, estado } = this;
    if (estado === 'entrada' || estado === 'derrota' || estado === 'morto') return;
    jogador.golpes++;
    if (estado === 'fim') {
      this.golpesDoFim++;
      this.emitir('acertou', { mao, forca, critico: true, bloqueado: false, restam: SOCOS_DO_FIM - this.golpesDoFim });
      if (this.golpesDoFim >= SOCOS_DO_FIM) {
        this.mudar('morto', Infinity);
        this.emitir('venceu');
      }
      return;
    }
    const bloqueado = estado === 'guarda';
    let dano = 3 + forca * 3.5;
    if (jogador.poderes.has('peso')) dano *= 1.35;
    dano *= bloqueado ? 0.35 : estado === 'aberto' ? 1.6 : 0.8;
    let explodiu = false;
    if (!bloqueado) {
      this.seguidos++;
      if (jogador.poderes.has('brasa') && this.seguidos % 6 === 0) { dano += 14; explodiu = true; }
    }
    this.vida = Math.max(0, this.vida - dano);
    this.emitir('acertou', { mao, forca, bloqueado, critico: estado === 'aberto', explodiu });
    if (this.vida <= 0) {
      this.golpesDoFim = 0;
      this.mudar('fim', TEMPO_DO_FIM);
      this.emitir('ajoelhou', { restam: SOCOS_DO_FIM });
    } else if (bloqueado && ++this.golpesNaGuarda >= SOCOS_PARA_QUEBRAR_GUARDA) {
      this.emitir('quebrouGuarda');
      this.abrir();
    }
  }
}

export function novoJogador() {
  return { vida: VIDA_DO_JOGADOR, poderes: new Set(), golpes: 0, esquivas: 0 };
}
export function receberPoder(jogador, poder) {
  jogador.poderes.add(poder);
  jogador.vida = Math.min(VIDA_DO_JOGADOR, jogador.vida + (poder === 'casca' ? VIDA_DO_JOGADOR : 35));
}

// Primeiro contato: o Carcereiro ataca devagar e sem causar dano, até cada movimento sair uma vez.
export const LICOES = ['soco', 'alto', 'esquerda', 'direita'];
const SOCOS_DO_TREINO = 4;
export class Treino extends Luta {
  constructor(jogador, aviso) {
    super(0, jogador, aviso);
    this.licao = 0;
    this.socos = 0;
  }
  esperar() {
    if (this.licao >= LICOES.length) {
      this.mudar('guarda', Infinity);
      this.emitir('treinoFeito');
      return;
    }
    const licao = LICOES[this.licao];
    this.mudar('guarda', licao === 'soco' ? Infinity : 1.3);
    this.emitir('licao', { licao, restam: SOCOS_DO_TREINO });
  }
  ameacar() {
    this.golpe = LICOES[this.licao];
    this.esquivou = false;
    this.mudar('ameaca', 2.3);
    this.emitir('ameaca', { golpe: this.golpe, duracao: this.duracao });
  }
  resolverGolpe() {
    if (this.esquivou) {
      this.licao++;
      this.emitir('esquivou', { golpe: this.golpe });
    } else this.emitir('raspou', { golpe: this.golpe });
    this.mudar('recuo', 1.5);
  }
  soco({ mao, forca }) {
    if (this.estado === 'entrada') return;
    this.emitir('acertou', { mao, forca, bloqueado: false, critico: false });
    if (LICOES[this.licao] !== 'soco') return;
    this.socos++;
    this.emitir('contou', { restam: SOCOS_DO_TREINO - this.socos });
    if (this.socos >= SOCOS_DO_TREINO) {
      this.licao++;
      this.mudar('recuo', 1.2);
    }
  }
}
