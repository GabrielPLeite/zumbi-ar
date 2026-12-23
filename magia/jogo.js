// Junta tudo: câmera, leitura da mão, regras, desenho e som.
import { LeitorDeMaos, Estabilizador } from './gestos.js';
import { Duelo, VIDA_MAXIMA } from './duelo.js';
import { Desenho } from './desenho.js';
import { Som } from './som.js';

const $ = (seletor) => document.querySelector(seletor);
const video = $('#video');
const opcoes = new URLSearchParams(location.search);
const desenho = new Desenho($('#cena'));
const leitor = new LeitorDeMaos();
const estabilizador = new Estabilizador();

let som, duelo = null, pausado = false, treino = null;
let mao = { pontos: null, sinal: null, bruto: '' };
let ultimaImagem = -1, vistaEm = 0, escuro = false, apagarMensagem;

/* ---------- avisos na tela ---------- */

function mensagem(titulo, texto = '', segundos = 2.6) {
  const caixa = $('#mensagem'), forte = document.createElement('strong');
  forte.textContent = titulo;
  caixa.replaceChildren(forte, texto);
  caixa.classList.add('vis');
  clearTimeout(apagarMensagem);
  if (segundos) apagarMensagem = setTimeout(() => caixa.classList.remove('vis'), segundos * 1000);
}

function mostrarVidas() {
  const perdidas = document.createElement('span');
  perdidas.textContent = '♥'.repeat(VIDA_MAXIMA - Math.max(0, duelo.vida));
  $('#vidas').replaceChildren('♥'.repeat(Math.max(0, duelo.vida)), perdidas);
}

function encerrar(venceu) {
  setTimeout(() => {
    $('#fim h1').textContent = venceu ? 'O bruxo caiu' : 'A noite venceu';
    $('#fim p').textContent = `Você derrotou ${duelo.derrotados} e bloqueou ${duelo.bloqueios}. `
      + (venceu ? `Sobraram ${duelo.vida} de ${VIDA_MAXIMA} vidas.` : `Você chegou à onda ${duelo.onda + 1} de 3.`);
    $('#mensagem').classList.remove('vis');
    $('#fim').hidden = false;
  }, 1400);
}

/* ---------- o que acontece em cada evento da partida ---------- */

const lugares = new WeakMap(); // posição do som de cada inimigo
function lugarDe(inimigo) {
  if (!lugares.has(inimigo)) lugares.set(inimigo, som.lugar(inimigo.lado, inimigo.longe));
  const p = lugares.get(inimigo);
  som.mover(p, inimigo.lado, inimigo.longe);
  return p;
}

const reacoes = {
  onda({ numero, nome, dica }) { mensagem(nome, `Onda ${numero + 1} de 3. ${dica}.`, 4); },
  fimDaOnda() { som.acerto(); mensagem('Onda vencida', '', 2); },
  som(i) { som[i.tipo](lugarDe(i)); },
  feitico({ feitico, alvo }) {
    som[feitico]();
    if (feitico !== 'raio') return;
    const de = desenho.palma ?? { x: desenho.L / 2, y: desenho.A * 0.8 };
    desenho.relampago(de, alvo ? desenho.peito(alvo) : { x: desenho.L / 2, y: desenho.horizonte * 0.6 });
    desenho.clarao = 1;
  },
  acertou({ inimigo, feitico, forte }) {
    const p = desenho.peito(inimigo);
    if (forte) som.explosao(lugarDe(inimigo));
    else som.fraco(lugarDe(inimigo));
    desenho.faiscas(feitico === 'devolvido' ? 'escudo' : feitico, p.x, p.y, forte ? 22 : 7, p.s * 0.9);
  },
  derrotou({ inimigo, feitico }) {
    const p = desenho.peito(inimigo);
    desenho.faiscas(feitico === 'devolvido' ? 'escudo' : feitico, p.x, p.y, 34, p.s * 1.4);
  },
  escudo() { som.escudo(); if (treino) treino.escudo = true; },
  bloqueou() { som.bloqueio(); desenho.abalo = 0.35; navigator.vibrate?.(40); },
  bruxoCarrega({ inimigo, duracao }) { som.bruxoCarrega(lugarDe(inimigo), duracao); },
  bruxoAtira(i) { som.bruxoAtira(lugarDe(i)); },
  dano() {
    som.dano();
    mostrarVidas();
    desenho.abalo = 1;
    navigator.vibrate?.(180);
    $('#dor').classList.remove('vis');
    void $('#dor').offsetWidth; // reinicia a animação
    $('#dor').classList.add('vis');
  },
  vitoria() { som.vitoria(); encerrar(true); },
  derrota() { som.derrota(); encerrar(false); },
};

/* ---------- treino e partida ---------- */

const LICOES = [
  { sinal: 'fogo', titulo: 'Abra a mão', texto: 'Mostre a palma para a câmera.' },
  { sinal: 'raio', titulo: 'Dois dedos', texto: 'Estique o indicador e o médio.' },
  { sinal: 'escudo', titulo: 'Feche a mão', texto: 'O punho levanta o escudo.' },
];

function novoDuelo() {
  duelo = new Duelo((nome, dados) => {
    if (treino && nome === 'feitico') treino[dados.feitico] = true;
    reacoes[nome]?.(dados);
  });
  estabilizador.zerar();
  mostrarVidas();
  $('#fim').hidden = true;
}

function comecarTreino() {
  treino = { licao: 0, espera: 0 };
  novoDuelo();
  duelo.chegar('boneco', 0, 0.62);
  mostrarLicao();
}
function mostrarLicao() {
  const { titulo, texto, sinal } = LICOES[treino.licao];
  treino[sinal] = false;
  mensagem(titulo, `Treino ${treino.licao + 1} de 3. ${texto}`, 0);
}
function seguirTreino(dt) {
  if (treino.espera > 0) {
    treino.espera -= dt;
    if (treino.espera > 0) return;
    if (treino.licao === LICOES.length) comecarPartida();
    else mostrarLicao();
  } else if (treino[LICOES[treino.licao].sinal]) {
    treino.licao++;
    treino.espera = 1.6;
    som.acerto();
    mensagem('Isso!', treino.licao === LICOES.length ? 'Agora é para valer.' : '', 0);
  }
}
function comecarPartida() {
  treino = null;
  novoDuelo();
  duelo.comecarOnda(0);
}

/* ---------- câmera ---------- */

const medidor = Object.assign(document.createElement('canvas'), { width: 16, height: 12 }).getContext('2d', { willReadFrequently: true });
function medirLuz() {
  if (!video.videoWidth || pausado) return;
  medidor.drawImage(video, 0, 0, 16, 12);
  const d = medidor.getImageData(0, 0, 16, 12).data;
  let soma = 0;
  for (let i = 0; i < d.length; i += 4) soma += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1;
  escuro = soma / (d.length / 4) < 45;
}

function lerMao(agora) {
  if (video.currentTime === ultimaImagem || video.readyState < 2) return;
  ultimaImagem = video.currentTime;
  mao = leitor.ler(video);
  if (mao.pontos) vistaEm = agora;
  const formou = estabilizador.ler(mao.sinal, agora);
  duelo.receberSinal(estabilizador.atual, formou);
  leituras++;
}

async function ligarCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
  });
  // Se o Android tirar a câmera do jogo (ligação, outro app), pausa em vez de travar.
  video.srcObject.getVideoTracks()[0].addEventListener('ended', pausar);
  await video.play();
}

function explicarErro(erro) {
  console.error(erro);
  if (erro.name === 'NotAllowedError') return 'A câmera está bloqueada. Toque no ícone ao lado do endereço da página, abra Permissões, libere a câmera e tente de novo.';
  if (erro.name === 'NotFoundError') return 'Não encontrei uma câmera neste aparelho.';
  if (erro.name === 'NotReadableError') return 'Outro app está usando a câmera. Feche-o e tente de novo.';
  if (erro.name === 'NotSupportedError') return 'Este navegador não libera a câmera. Abra o link no app do Chrome.';
  return 'Não consegui carregar a leitura das mãos. Confira a internet e tente de novo.';
}

/* ---------- ciclo principal ---------- */

let anterior = 0, leituras = 0, quadros = 0;
function ciclo(agora) {
  requestAnimationFrame(ciclo);
  const dt = Math.min(0.05, (agora - anterior) / 1000);
  anterior = agora;
  if (pausado) return;
  if (duelo) {
    lerMao(agora);
    if (treino) seguirTreino(dt);
    duelo.atualizar(dt);
    atualizarHud(agora);
  }
  desenho.quadro(dt, { duelo, video, pontos: mao.pontos, sinal: estabilizador.atual });
  quadros++;
}

function atualizarHud(agora) {
  $('#energia i').style.transform = `scaleX(${duelo.energia})`;
  for (const li of $('#sinais').children) li.classList.toggle('ativo', li.dataset.sinal === estabilizador.atual);
  $('#espelho').classList.toggle('vejo', !!mao.pontos);
  const semMao = agora - vistaEm > 1500;
  let aviso = '';
  if (semMao) aviso = escuro ? 'Está escuro. Acenda uma luz na sua frente.' : 'Não vejo sua mão. Mostre-a inteira na câmera.';
  // Se a falha persiste, o próprio aviso traz o que preciso saber em um print da tela.
  if (agora - vistaEm > 8000) aviso += ` (${leitor.motor}, ${video.videoWidth}x${video.videoHeight})`;
  if ($('#aviso').textContent !== aviso) $('#aviso').textContent = aviso;
}

function pausar() {
  if (!duelo || pausado) return;
  pausado = true;
  som.pausar();
  $('#pausa').hidden = false;
}
async function manterTelaAcesa() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* sem isso o jogo funciona igual */ }
}

/* ---------- botões ---------- */

$('#comecar').addEventListener('click', async () => {
  const botao = $('#comecar'), estado = $('#estado');
  botao.disabled = true;
  estado.className = '';
  som ??= new Som();
  som.retomar();
  try {
    estado.textContent = 'Permita o uso da câmera.';
    if (!video.srcObject?.active) await ligarCamera();
    estado.textContent = 'Preparando a leitura das mãos. Na primeira vez pode levar um minuto.';
    if (!leitor.modelo) await leitor.carregar();
  } catch (erro) {
    estado.textContent = explicarErro(erro);
    estado.className = 'erro';
    botao.disabled = false;
    return;
  }
  som.vento();
  manterTelaAcesa();
  setInterval(medirLuz, 1000);
  $('#inicio').hidden = true;
  $('#hud').hidden = false;
  vistaEm = performance.now();
  comecarTreino();
});
$('#denovo').addEventListener('click', comecarPartida);
$('#treinar').addEventListener('click', comecarTreino);
$('#continuar').addEventListener('click', async () => {
  try {
    if (!video.srcObject.active) await ligarCamera();
    else await video.play();
  } catch (erro) {
    $('#pausa h1').textContent = 'Sem câmera';
    console.error(erro);
    return;
  }
  $('#pausa h1').textContent = 'Pausa';
  $('#pausa').hidden = true;
  som.retomar();
  manterTelaAcesa();
  pausado = false;
});
$('#fundo').addEventListener('click', () => {
  desenho.usarCamera = !desenho.usarCamera;
  $('#fundo').textContent = desenho.usarCamera ? 'Ver a floresta' : 'Ver meu quarto';
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
addEventListener('resize', () => desenho.ajustar());

// ?diag mostra os números da leitura, para investigar problemas no celular.
if (opcoes.has('diag')) {
  $('#diag').hidden = false;
  setInterval(() => {
    $('#diag').textContent = `${quadros} quadros/s\n${leituras} leituras/s\n${mao.bruto}\n${leitor.motor}\n${estabilizador.atual ?? '-'}`;
    quadros = leituras = 0;
  }, 1000);
}
requestAnimationFrame(ciclo);
