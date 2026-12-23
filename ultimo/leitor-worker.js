// Lê o corpo fora da linha principal, para o jogo não engasgar enquanto a câmera é analisada.
// Usa o processador: no S25, a leitura pela placa de vídeo é a suspeita da falha no Duelo de magias.
const PASTA = new URL('../magia/vendor/', self.location.href).href;
const LENTO_DEMAIS = 48; // ms por leitura, em média
let modelo, criar, lento = 0, leituras = 0, trocou = false;

async function preparar() {
  const { FilesetResolver, PoseLandmarker } = await import(PASTA + 'vision_bundle.mjs');
  const arquivos = await FilesetResolver.forVisionTasks(PASTA + 'wasm');
  criar = (nome) => PoseLandmarker.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: new URL(`./vendor/${nome}.task`, self.location.href).href, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  modelo = await criar('pose_full');
}

self.onmessage = async ({ data }) => {
  if (data.tipo === 'preparar') {
    try {
      await preparar();
      postMessage({ tipo: 'pronto' });
    } catch (erro) {
      postMessage({ tipo: 'falhou', erro: String(erro?.message ?? erro) });
    }
    return;
  }
  const inicio = performance.now();
  let pontos = null;
  try {
    pontos = modelo.detectForVideo(data.imagem, data.t).landmarks[0] ?? null;
  } catch (erro) {
    console.error(erro);
  }
  const ms = performance.now() - inicio;
  data.imagem.close();
  postMessage({ tipo: 'leitura', pontos, t: data.t, ms, modelo: trocou ? 'leve' : 'completo' });

  // Celular quente ou lento: passa para o modelo leve, uma vez só. As primeiras leituras não contam.
  if (trocou || ++leituras < 15) return;
  lento = lento * 0.95 + ms * 0.05;
  if (leituras > 60 && lento > LENTO_DEMAIS) {
    trocou = true;
    const antigo = modelo;
    modelo = await criar('pose_lite');
    antigo.close();
  }
};
