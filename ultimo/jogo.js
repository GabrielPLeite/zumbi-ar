// Junta tudo: câmera, leitura do corpo, regras, cena e som.
import { Corpo } from './corpo.js';
import { Leitor } from './leitor.js';
import { Luta, Treino, INIMIGOS, PODERES, ESCOLHAS, VIDA_DO_JOGADOR, novoJogador, receberPoder } from './luta.js';
import { Cena } from './cena.js';
import { Som } from './som.js';

const $ = (s) => document.querySelector(s);
const opcoes = new URLSearchParams(location.search);
const porTeclado = opcoes.has('teclado'); // para testar no computador, sem câmera
const video = $('#video');
const corpo = new Corpo();
const leitor = new Leitor(receberLeitura);

let cena, som, fase = 'inicio', pausado = false;
let jogador = novoJogador(), indice = 0, luta = null, sabeLutar = false;
let pontos = null, vistoEm = 0, camaraLenta = 0, segurando = 0, golpesAntes = 0;
let comecouEm = 0, leituras = 0, atraso = 0, ultimoSoco = '';

/* ---------- textos na tela ---------- */

let apagar;
function palavra(titulo, texto = '', segundos = 1.4, perigo = false) {
  const caixa = $('#palavra');
  caixa.children[0].textContent = titulo;
  caixa.children[1].textContent = texto;
  caixa.className = 'vis' + (perigo ? ' perigo' : '');
  void caixa.offsetWidth; // reinicia a animação
  caixa.classList.add('bate');
  clearTimeout(apagar);
  if (segundos) apagar = setTimeout(calar, segundos * 1000);
}
function calar() { $('#palavra').className = ''; }
const encher = (seletor, v) => { $(seletor + ' i').style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; };
function mostrarVida() {
  encher('#vida', jogador.vida / VIDA_DO_JOGADOR);
  $('#vida').classList.toggle('baixa', jogador.vida <= 35);
}

/* ---------- o que acontece em cada evento da luta ---------- */

const SALVA = { alto: 'baixo', esquerda: 'direita', direita: 'esquerda' };
const ORDEM = { alto: 'Abaixe', esquerda: 'Direita', direita: 'Esquerda' };
const LADO_DO_SOM = { alto: 0, esquerda: -1, direita: 1 };

function semPerigo() {
  $('#zona').style.opacity = 0;
  delete $('#seta').dataset.para;
}

const reacoes = {
  licao({ licao, restam }) {
    if (licao === 'soco') palavra('Soque', `Punhos no rosto. Bata ${restam} vezes.`, 0);
    else palavra(licao === 'alto' ? 'Agora desvie' : 'De novo', licao === 'alto' ? 'O vermelho mostra onde ele vai bater.' : 'O golpe vem de cima, por um lado.', 0);
  },
  contou({ restam }) { if (restam > 0) palavra(String(restam), '', 0); else palavra('Isso', '', 1); },
  raspou({ golpe }) {
    som.dano();
    piscarDor();
    cena.levou();
    semPerigo();
    palavra(golpe === 'alto' ? 'Mais baixo' : 'Incline mais', golpe === 'alto' ? 'Dobre os joelhos quando a tela avisar.' : 'Leve o tronco todo para o lado.', 1.4);
  },
  treinoFeito() {
    sabeLutar = true;
    fase = 'entre';
    palavra('Chega de aviso', 'Agora ele bate de verdade.', 2.4);
    setTimeout(() => apresentar(0), 2600);
  },

  ameaca({ golpe, duracao }) {
    som.ameaca(golpe, duracao);
    $('#zona').dataset.golpe = golpe;
    $('#seta').dataset.para = SALVA[golpe];
    // Do segundo inimigo em diante, só a seta e o vermelho: a palavra vira reflexo.
    if (indice === 0) palavra(ORDEM[golpe], '', 0, true);
    else calar();
  },
  golpe({ golpe }) { som.golpe(golpe); },
  esquivou() {
    som.esquiva();
    semPerigo();
    calar();
    camaraLenta = 0.32;
    navigator.vibrate?.(25);
  },
  levou() {
    som.dano();
    cena.levou();
    semPerigo();
    calar();
    mostrarVida();
    piscarDor();
    navigator.vibrate?.(220);
  },
  abriu() { som.abriu(); palavra('Bata', '', 0.8); },
  quebrouGuarda() { som.explosao(); },
  acertou(d) {
    som.vento(d.mao);
    if (d.bloqueado) som.bloqueio();
    else som.impacto(d.forca, d.critico);
    if (d.explodiu) som.explosao();
    cena.acertou(d);
    encher('#inimigo', luta.vida / luta.tipo.vida);
    if (d.restam > 0) palavra(String(d.restam), '', 0);
  },
  ajoelhou({ restam }) {
    semPerigo();
    som.sino();
    som.intensidade = 3;
    camaraLenta = 0.5;
    palavra('Acabe com ele', `${restam} golpes, rápido`, 0, true);
  },
  levantou() {
    som.intensidade = 2;
    som.rosnar(0, 1);
    encher('#inimigo', luta.vida / luta.tipo.vida);
    palavra('Ele levantou', '', 1.2);
  },
  venceu() {
    som.queda();
    som.intensidade = 1;
    camaraLenta = 0.9;
    calar();
    fase = 'entre';
    setTimeout(depoisDaVitoria, 3400);
  },
  derrota() {
    som.intensidade = 0;
    som.sino(0.7);
    camaraLenta = 1;
    fase = 'entre';
    setTimeout(() => encerrar(false), 1700);
  },
};
const avisar = (nome, dados = {}) => reacoes[nome]?.(dados);

function piscarDor() {
  const d = $('#dor');
  d.classList.remove('vis');
  void d.offsetWidth;
  d.classList.add('vis');
}

/* ---------- andamento da partida ---------- */

function posicionar() {
  fase = 'posicionar';
  segurando = 0;
  $('#espelho').hidden = false;
  $('#hud').hidden = true;
}
function depoisDePosicionar() {
  corpo.marcarBase();
  $('#espelho').hidden = true;
  som.sino();
  if (sabeLutar) apresentar(indice);
  else treinar();
}
function treinar() {
  fase = 'luta';
  indice = 0;
  cena.trocarInimigo(INIMIGOS[0].id);
  luta = new Treino(jogador, avisar);
  som.intensidade = 1;
  $('#inimigo').hidden = $('#vida').hidden = true;
  $('#hud').hidden = false;
}
function apresentar(i) {
  indice = i;
  fase = 'luta';
  segurando = 0;
  golpesAntes = jogador.golpes;
  comecouEm ||= performance.now();
  if (!(luta instanceof Treino && i === 0)) cena.trocarInimigo(INIMIGOS[i].id);
  luta = new Luta(i, jogador, avisar);
  $('#inimigo span').textContent = luta.tipo.nome;
  $('#inimigo').hidden = $('#vida').hidden = false;
  $('#hud').hidden = false;
  $('#fim').hidden = $('#escolha').hidden = true;
  encher('#inimigo', 1);
  mostrarVida();
  semPerigo();
  palavra(luta.tipo.nome, luta.tipo.frase, 2.3);
  som.sino();
  som.rosnar(0, 1.4, 50);
  som.intensidade = 2;
}
function depoisDaVitoria() {
  if (indice >= INIMIGOS.length - 1) { encerrar(true); return; }
  fase = 'escolha';
  segurando = 0;
  $('#hud').hidden = true;
  $('#escolha').hidden = false;
  [...$('#opcoes').children].forEach((b, i) => {
    const poder = PODERES[ESCOLHAS[indice][i]];
    b.children[1].textContent = poder.nome;
    b.children[2].textContent = poder.texto;
    b.classList.remove('mira');
    b.children[0].style.transform = '';
  });
}
function escolher(i) {
  if (fase !== 'escolha') return;
  receberPoder(jogador, ESCOLHAS[indice][i]);
  som.marca();
  apresentar(indice + 1);
}
function encerrar(venceu) {
  fase = venceu ? 'fimVitoria' : 'fimDerrota';
  segurando = 0;
  som.intensidade = 0;
  $('#hud').hidden = true;
  $('#fim').hidden = false;
  $('#fim h1').textContent = venceu ? 'Último de pé' : 'Você caiu';
  const s = Math.round((performance.now() - comecouEm) / 1000);
  const dados = [[jogador.golpes, 'golpes'], [jogador.esquivas, 'esquivas'], [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 'no poço']];
  $('#fim dl').replaceChildren(...dados.map(([n, nome]) => {
    const div = document.createElement('div'), dd = document.createElement('dd'), dt = document.createElement('dt');
    dd.textContent = n;
    dt.textContent = nome;
    div.append(dt, dd);
    return div;
  }));
  $('#fim .historia').textContent = venceu
    ? 'A porta está aberta. Levante os punhos e segure para descer de novo.'
    : `${luta.tipo.nome} ainda está de pé. Levante os punhos e segure para voltar.`;
  encher('#denovo', 0);
}
function recomecar() {
  if (fase === 'fimVitoria') {
    jogador = novoJogador();
    comecouEm = 0;
    apresentar(0);
  } else { // volta no mesmo inimigo, com os poderes que já tinha
    jogador.vida = VIDA_DO_JOGADOR;
    jogador.golpes = golpesAntes;
    apresentar(indice);
  }
}

/* ---------- leitura do corpo ---------- */

function receberLeitura({ pontos: novos, t }) {
  leituras++;
  atraso = performance.now() - t;
  pontos = novos;
  if (novos) vistoEm = performance.now();
  if (pausado) return;
  const socos = corpo.ler(novos, video.videoWidth / video.videoHeight, t / 1000);
  if (fase === 'luta') socos.forEach(socar);
}
function socar(soco) {
  ultimoSoco = `${soco.mao} ${soco.forca.toFixed(2)}`;
  cena.soco(soco.mao);
  luta.soco(soco);
}

const ORIENTACOES = {
  ninguem: ['Afaste-se', 'Vá para trás até aparecer da cabeça ao quadril.'],
  cabeca: ['Mais longe', 'Sua cabeça está cortada. Afaste-se ou incline o celular para cima.'],
  perto: ['Mais longe', 'Preciso ver do quadril para cima.'],
  vaParaEsquerda: ['Para a esquerda', 'Fique no meio da tela.'],
  vaParaDireita: ['Para a direita', 'Fique no meio da tela.'],
  guarda: ['Levante os punhos', 'Na altura do rosto, e segure.'],
};
function verPosicao(dt) {
  const visto = performance.now() - vistoEm < 500 ? pontos : null;
  const problema = porTeclado ? null : corpo.problemaDePosicao(visto) ?? (corpo.guarda ? null : 'guarda');
  segurando = problema ? Math.max(0, segurando - dt * 2) : segurando + dt;
  const [titulo, texto] = problema ? ORIENTACOES[problema] : ['Fique assim', ''];
  const caixa = $('#orientacao');
  if (caixa.children[0].textContent !== titulo) {
    caixa.children[0].textContent = titulo;
    caixa.children[1].textContent = texto;
  }
  encher('#firme', segurando / 1.3);
  desenharEsqueleto(visto);
  if (segurando > 1.3) depoisDePosicionar();
}
const OSSOS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];
function desenharEsqueleto(p) {
  const c = $('#esqueleto'), ctx = c.getContext('2d');
  if (c.width !== video.videoWidth) { c.width = video.videoWidth; c.height = video.videoHeight; }
  ctx.clearRect(0, 0, c.width, c.height);
  if (!p) return;
  ctx.strokeStyle = '#ff5a1f';
  ctx.lineWidth = c.height / 130;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b] of OSSOS) {
    if (p[a].visibility < 0.5 || p[b].visibility < 0.5) continue;
    ctx.moveTo(p[a].x * c.width, p[a].y * c.height);
    ctx.lineTo(p[b].x * c.width, p[b].y * c.height);
  }
  ctx.stroke();
}

function verEscolha(dt) {
  const mira = corpo.lado ? (corpo.lado > 0 ? 1 : 0) : -1;
  [...$('#opcoes').children].forEach((b, i) => {
    if (i === mira && !b.classList.contains('mira')) { segurando = 0; som.marca(); }
    b.classList.toggle('mira', i === mira);
    b.children[0].style.transform = `scaleY(${i === mira ? Math.min(1, segurando / 1.2) : 0})`;
  });
  segurando = mira < 0 ? 0 : segurando + dt;
  if (segurando > 1.2) escolher(mira);
}
function verRecomeco(dt) {
  segurando = corpo.guarda && performance.now() - vistoEm < 500 ? segurando + dt : Math.max(0, segurando - dt * 2);
  encher('#denovo', segurando / 1.6);
  if (segurando > 1.6) recomecar();
}

/* ---------- câmera ---------- */

async function ligarCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  video.srcObject = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  video.srcObject.getVideoTracks()[0].addEventListener('ended', () => pausar());
  await video.play();
}
function explicarErro(erro) {
  console.error(erro);
  if (erro.name === 'NotAllowedError') return 'A câmera está bloqueada. Toque no ícone ao lado do endereço da página, abra Permissões, libere a câmera e tente de novo.';
  if (erro.name === 'NotFoundError') return 'Não encontrei uma câmera neste aparelho.';
  if (erro.name === 'NotReadableError') return 'Outro app está usando a câmera. Feche-o e tente de novo.';
  if (erro.name === 'NotSupportedError') return 'Este navegador não libera a câmera. Abra o link no app do Chrome.';
  return `Não consegui carregar o jogo. Confira a internet e tente de novo. (${erro.message})`;
}
async function manterTelaAcesa() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* sem isso o jogo funciona igual */ }
}

/* ---------- ciclo principal ---------- */

let anterior = 0, quadros = 0, lentos = 0;
function ciclo(agora) {
  requestAnimationFrame(ciclo);
  const real = (agora - anterior) / 1000, dt = Math.min(0.05, real);
  anterior = agora;
  if (!cena?.punhos || pausado) return;
  passo(dt, agora);
  quadros++;
  // Menos de 40 quadros por segundo por um bom tempo: reduz a nitidez.
  lentos = real > 0.025 && real < 0.5 ? lentos + 1 : Math.max(0, lentos - 0.5);
  if (lentos > 90) { lentos = 0; cena.aliviar(); }
}
function passo(dt, agora) {
  if (video.srcObject) leitor.enviar(video, agora);
  // Saiu da frente da câmera: a luta espera.
  const sumiu = fase === 'luta' && !porTeclado && agora - vistoEm > 1300;
  if (sumiu !== passo.sumiu) {
    passo.sumiu = sumiu;
    if (sumiu) palavra(pontos ? 'Um instante' : 'Volte', pontos ? 'A câmera está lenta.' : 'Não vejo você na câmera.', 0);
    else calar();
  }
  camaraLenta = Math.max(0, camaraLenta - dt);
  const dtJogo = camaraLenta > 0 ? dt * 0.35 : dt;
  if (fase === 'posicionar') verPosicao(dt);
  else if (fase === 'escolha') verEscolha(dt);
  else if (fase.startsWith('fim')) verRecomeco(dt);
  else if (fase === 'luta' && !sumiu) {
    luta.atualizar(dtJogo, corpo);
    if (luta.estado === 'ameaca') $('#zona').style.opacity = 0.25 + 0.75 * luta.progresso ** 2;
  }
  cena.quadro(sumiu ? 0 : dtJogo, { luta: fase === 'inicio' || fase === 'posicionar' ? null : luta, corpo, vidaDoInimigo: luta && !(luta instanceof Treino) ? luta.vida / luta.tipo.vida : 1 });
}

function pausar(motivo = '') {
  if (fase === 'inicio' || pausado) return;
  pausado = true;
  som.pausar();
  $('#pausa .historia').textContent = motivo;
  $('#pausa').hidden = false;
}

/* ---------- botões ---------- */

$('#comecar').addEventListener('click', async () => {
  const botao = $('#comecar'), estado = $('#estado');
  botao.disabled = true;
  estado.className = '';
  som ??= new Som();
  som.retomar();
  try {
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    if (!porTeclado) {
      estado.textContent = 'Permita o uso da câmera.';
      if (!video.srcObject?.active) await ligarCamera();
    }
    estado.textContent = 'Acendendo as tochas.';
    cena ??= new Cena($('#cena'));
    if (!cena.punhos) await cena.preparar((v) => { estado.textContent = `Acendendo as tochas. ${Math.round(v * 100)}%`; });
    if (!porTeclado && !leitor.pronto) {
      estado.textContent = 'Preparando a leitura do corpo. Na primeira vez pode levar um minuto.';
      await leitor.carregar();
    }
  } catch (erro) {
    estado.textContent = explicarErro(erro);
    estado.className = 'erro';
    botao.disabled = false;
    return;
  }
  som.comecarTrilha();
  manterTelaAcesa();
  $('#inicio').hidden = true;
  posicionar();
});
$('#continuar').addEventListener('click', async () => {
  try {
    if (!porTeclado) {
      if (!video.srcObject.active) await ligarCamera();
      else await video.play();
    }
  } catch (erro) {
    $('#pausa .historia').textContent = explicarErro(erro);
    return;
  }
  $('#pausa').hidden = true;
  som.retomar();
  manterTelaAcesa();
  vistoEm = performance.now();
  pausado = false;
});
[...$('#opcoes').children].forEach((b, i) => b.addEventListener('click', () => escolher(i)));
$('#fim').addEventListener('click', () => { if (fase.startsWith('fim')) recomecar(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
addEventListener('resize', () => cena?.ajustar());

// ?teclado: setas inclinam e agacham, A e D socam, espaço segura a guarda.
if (porTeclado) {
  const teclas = new Set();
  const atualizar = () => {
    corpo.lado = teclas.has('ArrowRight') ? 1 : teclas.has('ArrowLeft') ? -1 : 0;
    corpo.inclinacao = corpo.lado * 0.7;
    corpo.agachado = teclas.has('ArrowDown');
    corpo.queda = corpo.agachado ? 1 : 0;
    corpo.guarda = teclas.has(' ');
    vistoEm = Infinity;
  };
  addEventListener('keydown', (e) => {
    if (!e.repeat && fase === 'luta' && 'ad'.includes(e.key)) socar({ mao: e.key === 'a' ? 'esquerda' : 'direita', forca: 0.7 });
    teclas.add(e.key);
    atualizar();
  });
  addEventListener('keyup', (e) => { teclas.delete(e.key); atualizar(); });
}

// ?diag mostra os números da leitura, para investigar problemas no celular.
if (opcoes.has('diag')) {
  $('#diag').hidden = false;
  setInterval(() => {
    $('#diag').textContent = `${quadros} quadros/s, nitidez ${cena?.nitidez.toFixed(2)}\n${leituras} leituras/s, ${leitor.ms.toFixed(0)} ms (${leitor.modelo ?? '-'}), atraso ${atraso.toFixed(0)} ms\n`
      + `lado ${corpo.inclinacao.toFixed(2)}  queda ${corpo.queda.toFixed(2)}\ncotovelos ${corpo.maos.map((m) => `${m.altura.toFixed(2)}/${m.velocidade.toFixed(1)}`).join('  ')}\nsoco ${ultimoSoco}`;
    quadros = leituras = 0;
  }, 500);
}
if (opcoes.has('teste')) window.jogo = { cena: () => cena, luta: () => luta, corpo, passo, parar: () => { pausado = true; }, ir: (i) => apresentar(i), fase: () => fase };
requestAnimationFrame(ciclo);
