// Manda quadros da câmera para a leitura do corpo, um de cada vez, sempre o mais novo.
const LADO_MAIOR = 512;

export class Leitor {
  constructor(aoLer) {
    this.aoLer = aoLer;
    this.ocupado = false;
    this.ultimaImagem = -1;
    this.ms = 0;
  }
  carregar() {
    return new Promise((ok, falha) => {
      this.operario = new Worker(new URL('./leitor-worker.js', import.meta.url));
      this.operario.onerror = (e) => falha(new Error(e.message || 'leitura do corpo não carregou'));
      this.operario.onmessage = ({ data }) => {
        if (data.tipo === 'pronto') { this.pronto = true; ok(); }
        else if (data.tipo === 'falhou') falha(new Error(data.erro));
        else {
          this.ocupado = false;
          this.ms = data.ms;
          this.modelo = data.modelo;
          this.aoLer(data);
        }
      };
      this.operario.postMessage({ tipo: 'preparar' });
    });
  }
  async enviar(video, agora) {
    if (!this.pronto || this.ocupado || video.readyState < 2 || video.currentTime === this.ultimaImagem) return;
    this.ocupado = true;
    this.ultimaImagem = video.currentTime;
    const escala = Math.min(1, LADO_MAIOR / Math.max(video.videoWidth, video.videoHeight));
    try {
      const imagem = await createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * escala), resizeHeight: Math.round(video.videoHeight * escala),
      });
      this.operario.postMessage({ tipo: 'ler', imagem, t: agora }, [imagem]);
    } catch (erro) {
      this.ocupado = false; // a câmera pode sumir entre um quadro e outro
      console.warn(erro);
    }
  }
}
