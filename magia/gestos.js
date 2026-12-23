// Transforma a imagem da câmera em um dos três sinais do jogo.
import { FilesetResolver, GestureRecognizer } from './vendor/vision_bundle.mjs';

// O joinha conta como punho: muita gente fecha a mão com o polegar para cima.
const SINAL_DO_MODELO = { Open_Palm: 'fogo', Victory: 'raio', Closed_Fist: 'escudo', Thumb_Up: 'escudo' };
const CONFIANCA_MINIMA = 0.55;

const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Plano B quando o modelo não tem certeza (ex.: dois dedos juntos em vez de em "V"):
// conta quais dedos estão esticados. Um dedo está esticado se a ponta está bem mais
// longe do pulso do que a junta do meio.
export function sinalPelosDedos(p) {
  const esticado = (ponta, junta) => distancia(p[ponta], p[0]) > distancia(p[junta], p[0]) * 1.12;
  const indicador = esticado(8, 6), medio = esticado(12, 10), anelar = esticado(16, 14), minimo = esticado(20, 18);
  if (indicador && medio && anelar && minimo) return 'fogo';
  if (indicador && medio && !anelar && !minimo) return 'raio';
  if (!indicador && !medio && !anelar && !minimo) return 'escudo';
  return null;
}

// Só aceita um sinal depois que ele se repete, para um quadro errado não lançar feitiço.
export class Estabilizador {
  constructor(tempoParaAceitar = 90, tempoParaSoltar = 220) {
    this.tempoParaAceitar = tempoParaAceitar;
    this.tempoParaSoltar = tempoParaSoltar;
    this.zerar();
  }
  zerar() {
    this.atual = null;
    this.candidato = null;
    this.desde = 0;
    this.quadros = 0;
  }
  // Devolve true quando um sinal novo acaba de ser formado.
  ler(sinal, agora) {
    if (sinal !== this.candidato) {
      this.candidato = sinal;
      this.desde = agora;
      this.quadros = 0;
    }
    this.quadros++;
    if (sinal === this.atual) return false;
    const espera = sinal ? this.tempoParaAceitar : this.tempoParaSoltar;
    if (this.quadros < 2 || agora - this.desde < espera) return false;
    this.atual = sinal;
    return sinal !== null;
  }
}

// O modelo olha a imagem reduzida, então uma mão longe da câmera vira um borrão para ele.
// Por isso a leitura recorta: em volta da mão, quando já sabe onde ela está, ou em pedaços
// da imagem que se revezam, quando a está procurando. Valores em fração do lado menor/imagem.
const PROCURA = [
  { x: 0.5, y: 0.5, lado: null }, // imagem inteira
  { x: 0.5, y: 0.4, lado: 0.7 },
  { x: 0.3, y: 0.4, lado: 0.6 },
  { x: 0.7, y: 0.4, lado: 0.6 },
  { x: 0.3, y: 0.7, lado: 0.6 },
  { x: 0.7, y: 0.7, lado: 0.6 },
];
const TAMANHO_DO_RECORTE = 384;
const LENTO_DEMAIS = 70; // ms por leitura

export class LeitorDeMaos {
  constructor() {
    this.recorte = document.createElement('canvas');
    this.lapis = this.recorte.getContext('2d', { willReadFrequently: true });
    this.ultima = null; // última mão vista: centro e tamanho, em pixels do vídeo
    this.tentativa = 0;
  }

  async carregar() {
    const arquivos = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    const foto = new Image();
    foto.src = new URL('./vendor/teste-mao.jpg', import.meta.url).href;
    await foto.decode();
    const criar = (delegate) => GestureRecognizer.createFromOptions(arquivos, {
      baseOptions: { modelAssetPath: new URL('./vendor/gesture_recognizer.task', import.meta.url).href, delegate },
      runningMode: 'IMAGE',
      numHands: 1,
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
    });
    // Em alguns celulares a placa de vídeo carrega o modelo mas erra a conta e nunca acha a mão.
    // O processador é o caminho seguro; a placa só entra se ele for lento e ela passar na prova.
    const cpu = await criar('CPU');
    const provaCpu = this.provar(cpu, foto);
    this.modelo = cpu;
    this.motor = `processador ${provaCpu.ms.toFixed(0)} ms`;
    if (provaCpu.achou && provaCpu.ms < LENTO_DEMAIS) return;
    try {
      const gpu = await criar('GPU');
      const provaGpu = this.provar(gpu, foto);
      if (provaGpu.achou && (!provaCpu.achou || provaGpu.ms < provaCpu.ms)) {
        this.modelo = gpu;
        this.motor = `placa de vídeo ${provaGpu.ms.toFixed(0)} ms`;
        cpu.close();
      } else gpu.close();
    } catch (erro) {
      console.warn('Sem placa de vídeo:', erro);
    }
  }

  // Lê uma foto conhecida. A primeira leitura só aquece o modelo e não conta no tempo.
  provar(modelo, foto) {
    modelo.recognize(foto);
    const inicio = performance.now();
    let achou = true;
    for (let i = 0; i < 3; i++) achou = modelo.recognize(foto).gestures[0]?.[0]?.categoryName === 'Victory' && achou;
    return { achou, ms: (performance.now() - inicio) / 3 };
  }

  escolherArea(L, A) {
    if (this.ultima) {
      const lado = Math.min(Math.max(this.ultima.tamanho * 2.2, Math.min(L, A) * 0.3), Math.max(L, A));
      return { x: this.ultima.x - lado / 2, y: this.ultima.y - lado / 2, l: lado, a: lado };
    }
    const p = PROCURA[this.tentativa++ % PROCURA.length];
    if (!p.lado) return { x: 0, y: 0, l: L, a: A };
    const lado = Math.min(L, A) * p.lado;
    const dentro = (centro, total) => Math.min(Math.max(centro * total - lado / 2, 0), total - lado);
    return { x: dentro(p.x, L), y: dentro(p.y, A), l: lado, a: lado };
  }

  ler(imagem) {
    const L = imagem.videoWidth || imagem.width, A = imagem.videoHeight || imagem.height;
    const area = this.escolherArea(L, A);
    const escala = TAMANHO_DO_RECORTE / Math.max(area.l, area.a);
    this.recorte.width = Math.round(area.l * escala);
    this.recorte.height = Math.round(area.a * escala);
    this.lapis.drawImage(imagem, -area.x * escala, -area.y * escala, L * escala, A * escala);
    const r = this.modelo.recognize(this.recorte);
    if (!r.landmarks.length) {
      // Perdeu a mão: volta a procurar, começando pela imagem inteira.
      if (this.ultima) this.tentativa = 0;
      this.ultima = null;
      return { pontos: null, sinal: null, bruto: 'sem mão' };
    }
    const pontos = r.landmarks[0].map((p) => ({ x: (area.x + p.x * area.l) / L, y: (area.y + p.y * area.a) / A }));
    this.lembrar(pontos, L, A);
    const palpite = r.gestures[0]?.[0];
    const nome = palpite?.categoryName ?? 'None';
    let sinal = null;
    if (nome !== 'None' && palpite.score >= CONFIANCA_MINIMA) sinal = SINAL_DO_MODELO[nome] ?? null;
    else sinal = sinalPelosDedos(r.worldLandmarks[0]);
    return { pontos, sinal, bruto: `${nome} ${(palpite?.score ?? 0).toFixed(2)}` };
  }

  lembrar(pontos, L, A) {
    const xs = pontos.map((p) => p.x * L), ys = pontos.map((p) => p.y * A);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    // Mede também a palma, para o recorte não encolher demais com a mão fechada.
    const palma = Math.hypot(xs[0] - xs[9], ys[0] - ys[9]) * 1.9;
    this.ultima = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, tamanho: Math.max(x1 - x0, y1 - y0, palma) };
  }
}
