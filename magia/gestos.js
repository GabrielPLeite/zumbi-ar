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

export class LeitorDeMaos {
  async carregar() {
    const arquivos = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
    const criar = (delegate) => GestureRecognizer.createFromOptions(arquivos, {
      baseOptions: { modelAssetPath: new URL('./vendor/gesture_recognizer.task', import.meta.url).href, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
    });
    try {
      this.modelo = await criar('GPU');
    } catch (erro) {
      console.warn('Sem GPU, usando o processador:', erro);
      this.modelo = await criar('CPU');
    }
  }

  ler(video, agora) {
    const r = this.modelo.recognizeForVideo(video, agora);
    if (!r.landmarks.length) return { pontos: null, sinal: null, bruto: 'sem mão' };
    const palpite = r.gestures[0]?.[0];
    const nome = palpite?.categoryName ?? 'None';
    let sinal = null;
    if (nome !== 'None' && palpite.score >= CONFIANCA_MINIMA) sinal = SINAL_DO_MODELO[nome] ?? null;
    else sinal = sinalPelosDedos(r.worldLandmarks[0]);
    return { pontos: r.landmarks[0], sinal, bruto: `${nome} ${(palpite?.score ?? 0).toFixed(2)}` };
  }
}
