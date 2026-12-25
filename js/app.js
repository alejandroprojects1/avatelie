import { Palco, FUNDOS } from './cena.js';
import { carregarIA, analisar, hex, OLHOS } from './analise.js';
import { PELES, CABELOS, CORES, TIPOS_CABELO, fichaNova, fichaDaFoto, sortearTudo, sortearRosto, sortearRoupa, labioDe, mistura } from './ficha.js';

const $ = id => document.getElementById(id), B = document.body, CHAVE = 'avatelie.avatar';
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
const copia = o => JSON.parse(JSON.stringify(o));
let ficha = null, passado = [], palco, daFoto = null, stream = null, lido = null, rodizio;

// quem usou a versao com o nome antigo nao perde o avatar
try { const a = localStorage.getItem('carinha.avatar'); if (a) { if (!localStorage.getItem(CHAVE)) localStorage.setItem(CHAVE, a); localStorage.removeItem('carinha.avatar'); } } catch {}
const ler = () => { try { const f = JSON.parse(localStorage.getItem(CHAVE)); return f && f.v === 1 && f.med ? f : null; } catch { return null; } };
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(ficha)); } catch {} };
let tAviso; const avisar = t => { $('aviso').textContent = t; $('aviso').classList.add('sim'); clearTimeout(tAviso); tAviso = setTimeout(() => $('aviso').classList.remove('sim'), 2600); };

// ------------------------------------------------ telas
function ir(t) {
  if (t !== 'foto') pararCamera();
  if (t !== 'ver') jogarFotoFora();
  B.dataset.tela = t; clearInterval(rodizio);
  if (palco) { palco.vivo = t === 'inicio' || t === 'editor'; palco.pronto = false; palco.off = null; }
  arrumar();
  if (t === 'inicio') telaInicio();
  if (t === 'editor') { palco.auto = false; palco.alvoGiro = 0; abrirAba(aba); }
  if (t === 'cartao') fazerCartao();
}
function arrumar() {
  if (!palco) return; const W = innerWidth, H = innerHeight, t = B.dataset.tela, larga = W >= 820 || (W >= 700 && H <= 540);
  if (t === 'editor') { const p = larga ? $('editor').offsetWidth + 24 : 0; larga ? palco.area(0, .06, 1 - p / W, .92) : palco.area(0, 62 / H, 1, .53 - 66 / H); }
  else if (larga) palco.area(.42, .05, .56, .92);
  else { const cima = $('inicio').querySelector('h1').getBoundingClientRect().bottom || 150, baixo = $('inicio').querySelector('.acoes').getBoundingClientRect().top || H * .7; palco.area(0, cima / H, 1, Math.max(.2, (baixo - cima - 6) / H)); }
}
addEventListener('resize', arrumar);
function fundo(f) { const [, a, b] = FUNDOS[f] || FUNDOS.ceu; document.documentElement.style.setProperty('--alto', a); document.documentElement.style.setProperty('--baixo', b); }

function telaInicio() {
  const s = ler(); $('continuar').hidden = !s; palco.auto = true; palco.foco = 'corpo'; arrumar();
  const mostra = f => { palco.vestir(f); palco.nasceu = 0; palco.acena = 2.6; };
  if (s) { fundo(s.fundo); mostra(s); } else { fundo('ceu'); mostra(sortearTudo()); rodizio = setInterval(() => { if (!document.hidden) mostra(sortearTudo()); }, 5200); }
}
$('voltar').onclick = () => ir({ foto: 'inicio', ver: 'foto', editor: 'inicio', cartao: 'editor' }[B.dataset.tela] || 'inicio');
$('comecar').onclick = () => { $('erroFoto').textContent = ''; ir('foto'); carregarIA().catch(() => {}); };
$('semfoto').onclick = () => { daFoto = null; aba = 'rosto'; comecarEdicao(fichaNova()); };
$('continuar').onclick = () => { daFoto = null; comecarEdicao(ler() || fichaNova()); };
function comecarEdicao(f) { ficha = f; passado = []; $('desfazer').disabled = true; fundo(f.fundo); guardar(); palco.vestir(f); palco.nasceu = 0; palco.giro = 0; palco.acena = 2.6; ir('editor'); }

// ------------------------------------------------ foto
function pararCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; $('disparo').textContent = 'Abrir a câmera'; }
$('disparo').onclick = async () => {
  const v = $('video'); $('erroFoto').textContent = '';
  if (stream) {
    if (!v.videoWidth) return;
    // recorta em 4:5, igual ao que aparece na tela
    const vw = Math.min(v.videoWidth, v.videoHeight * .8), vh = vw / .8, c = document.createElement('canvas'), q = Math.min(1, 720 / vw); c.width = vw * q; c.height = vh * q;
    const x = c.getContext('2d', { willReadFrequently: true }); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(v, (v.videoWidth - vw) / 2, (v.videoHeight - vh) / 2, vw, vh, 0, 0, c.width, c.height);
    pararCamera(); return olhar(c);
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw 0;
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    if (B.dataset.tela !== 'foto') return s.getTracks().forEach(t => t.stop());
    stream = s; v.srcObject = s; await v.play(); $('disparo').textContent = 'Tirar a foto';
  } catch { $('erroFoto').textContent = 'A câmera não abriu aqui. Escolha uma foto ou monte sem foto.'; }
};
$('arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; pararCamera(); $('erroFoto').textContent = '';
  const u = URL.createObjectURL(f), im = new Image();
  try { im.src = u; await im.decode(); const q = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = im.naturalWidth * q; c.height = im.naturalHeight * q; c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); olhar(c); }
  catch { $('erroFoto').textContent = 'Não consegui abrir essa foto. Tente outra.'; }
  finally { URL.revokeObjectURL(u); im.src = ''; }
};
/** Apaga a foto da memoria e da tela. */
function jogarFotoFora() { if (lido?.foto) lido.foto.width = lido.foto.height = 0; lido = null; const v = $('visao'); v.width = v.height = 0; }

const espera = ms => new Promise(r => setTimeout(r, ms));
let vez = 0;
async function olhar(foto) {
  const minha = ++vez; ir('ver'); lido = { foto };
  const v = $('visao'), x = v.getContext('2d'); v.width = foto.width; v.height = foto.height; x.drawImage(foto, 0, 0);
  $('nascer').disabled = true; $('confere').hidden = true; $('carga').hidden = false; $('amostras').textContent = ''; [...$('passos').children].forEach(l => l.classList.remove('sim'));
  const valeu = () => minha === vez && B.dataset.tela === 'ver' && lido;
  let a;
  try {
    await carregarIA(p => { $('cargaBarra').style.width = Math.max(3, p * 100) + '%'; $('cargaTexto').textContent = p < 1 ? 'Ligando a IA' : 'Medindo'; });
    await espera(60); if (!valeu()) return; a = await analisar(foto);
  } catch (e) { console.error(e); if (valeu()) { ir('foto'); $('erroFoto').textContent = 'A IA não carregou. Confira a internet e tente de novo, ou monte sem foto.'; } return; }
  if (!valeu()) return;
  if (a.erro || a.deLado || a.pequeno) { ir('foto'); $('erroFoto').textContent = a.erro ? 'Não achei um rosto. Tente com mais luz e de frente.' : a.deLado ? 'O rosto está de lado. Olhe bem de frente.' : 'O rosto está longe. Chegue mais perto.'; return; }
  Object.assign(lido, { ficha: fichaDaFoto(a) }); const vis = a.visto, P = a.pontos;
  $('carga').hidden = true; if (a.muitos) avisar('Vi mais de um rosto. Usei o maior.');
  const W = v.width, H = v.height, px = i => [P[i].x * W, P[i].y * H], e = Math.hypot(px(234)[0] - px(454)[0], px(234)[1] - px(454)[1]) / 100;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches, passos = $('passos').children;
  const pontos = n => { x.fillStyle = '#fff'; for (let i = 0; i < n; i++) { const [q, r] = px(i); x.beginPath(); x.arc(q, r, e * .75, 0, 7); x.fill(); } };
  const cena = n => { x.drawImage(foto, 0, 0); x.fillStyle = 'rgba(20,45,95,.35)'; x.fillRect(0, 0, W, H); pontos(n); };
  passos[0].classList.add('sim');
  for (let n = 0; n <= 478; n += calmo ? 478 : 16) { if (!valeu()) return; cena(n); await espera(22); }
  cena(478); if (!calmo) await espera(500); if (!valeu()) return;
  passos[1].classList.add('sim');
  const reguas = [[234, 454, '#ffc52e'], [10, 152, '#ffc52e'], [33, 133, '#7dffb0'], [362, 263, '#7dffb0'], [129, 358, '#ff9ec4'], [61, 291, '#ff9ec4'], [70, 107, '#8fd8ff'], [336, 300, '#8fd8ff']];
  for (const [p, q, c] of reguas) { if (!valeu()) return; const m = px(p), n = px(q); x.strokeStyle = c; x.lineWidth = e * 2; x.lineCap = 'round'; x.beginPath(); x.moveTo(...m); x.lineTo(...n); x.stroke(); x.fillStyle = c; for (const k of [m, n]) { x.beginPath(); x.arc(...k, e * 2.4, 0, 7); x.fill(); } if (!calmo) await espera(130); }
  if (!valeu()) return; passos[2].classList.add('sim');
  for (const [n, c] of [['pele', hex(vis.pele)], ['cabelo', lido.ficha.cab.cor], ['olhos', lido.ficha.olho], ['boca', hex(vis.labio)]]) { const i = el('i', '', n); i.style.setProperty('--c', c); $('amostras').append(i); }
  const chips = (id, l, atual, f) => { $(id).replaceChildren(...l.map(([v, n]) => { const b = el('button', '', n); b.type = 'button'; b.setAttribute('aria-pressed', v === atual); b.onclick = () => { [...$(id).children].forEach(o => o.setAttribute('aria-pressed', o === b)); f(v); }; return b; })); };
  chips('cobreChips', [['nao', 'Nada'], ['lenco', 'Lenço'], ['turbante', 'Turbante'], ['bone', 'Boné'], ['touca', 'Touca']], 'nao', v => { lido.ficha.cabeca.tipo = v; });
  chips('oculosChips', [['nao', 'Não uso'], ['redondo', 'Redondo'], ['quadrado', 'Quadrado']], lido.ficha.oculos.tipo, v => { lido.ficha.oculos.tipo = v; });
  $('confere').hidden = false; $('nascer').disabled = false; a = null;
}
$('nascer').onclick = () => { const f = lido?.ficha; if (!f) return; if (f.cabeca.tipo !== 'nao' && f.roupa.cor) f.cabeca.cor = '#7b4be0'; daFoto = copia(f); aba = 'rosto'; comecarEdicao(f); avisar('Pronto! A foto foi apagada.'); };

// ------------------------------------------------ editor
let aba = 'rosto', agendado = 0;
function redesenhar() { cancelAnimationFrame(agendado); agendado = requestAnimationFrame(() => palco.vestir(ficha)); }
function marco() { passado.push(JSON.stringify(ficha)); if (passado.length > 40) passado.shift(); $('desfazer').disabled = false; }
function mudar(f, refaz = true) { marco(); f(ficha); guardar(); redesenhar(); if (refaz) abrirAba(aba, true); }
$('desfazer').onclick = () => { if (!passado.length) return; ficha = JSON.parse(passado.pop()); $('desfazer').disabled = !passado.length; guardar(); fundo(ficha.fundo); redesenhar(); abrirAba(aba, true); };
$('surpresa').onclick = () => { mudar(f => { if (aba === 'rosto') sortearRosto(f); else if (aba === 'roupa') sortearRoupa(f); else if (aba === 'cabelo') { f.cab.tipo = um(TIPOS_CABELO)[0]; f.cab.cor = um(CABELOS); } else if (aba === 'extras') { f.cabeca.tipo = um(CABECA)[0]; f.cabeca.cor = um(CORES); f.oculos = { tipo: um(OCULOS)[0], cor: um(CORES) }; } else { f.fundo = um(Object.keys(FUNDOS)); fundo(f.fundo); } }); palco.nasceu = .25; };
const um = l => l[Math.random() * l.length | 0];

const CABECA = [['nao','Nada'],['turbante','Turbante'],['lenco','Lenço'],['bone','Boné'],['touca','Touca'],['laco','Laço'],['flor','Flor'],['coroa','Coroa'],['gato','Gatinho']];
const OCULOS = [['nao','Sem óculos'],['redondo','Redondo'],['quadrado','Quadrado'],['gatinho','Gatinho'],['escuro','Escuro']];
const ROUPAS = [['camiseta','Camiseta'],['listrada','Listrada'],['regata','Regata'],['moletom','Moletom'],['jaqueta','Jaqueta'],['xadrez','Xadrez'],['time','Time'],['poa','Bolinhas'],['jardineira','Jardineira'],['vestido','Vestido']];
const EXTRAS = [['aparelho','Aparelho auditivo',{ foco: 'rosto', giro: -.95 }],['cadeira','Cadeira de rodas'],['bengala','Bengala branca'],['fone','Fone',{ foco: 'rosto', giro: -.5 }],['brinco','Brinco',{ foco: 'rosto', giro: -.95 }],['colar','Colar',{ foco: 'tronco', giro: 0, margem: .8 }],['mochila','Mochila',{ foco: 'tronco', giro: 2.6 }]];
const ABAS = [['rosto','Rosto'],['cabelo','Cabelo'],['extras','Extras'],['roupa','Roupa'],['fundo','Fundo']];

const minis = new Map(); let fila = [];
function miniatura(chave, faz) {
  if (minis.has(chave)) return minis.get(chave);
  const d = el('span', 'vazio'); fila.push(() => { const c = faz(); if (minis.size > 160) minis.clear(); minis.set(chave, c); if (d.isConnected) d.replaceWith(c); }); return d;
}
(function gira() { setTimeout(() => { const f = fila.shift(); if (f && B.dataset.tela === 'editor') f(); gira(); }, fila.length ? 30 : 120); })();

function abrirAba(qual, manter) {
  aba = qual; fila = []; const o = $('opcoes'), y = manter ? o.scrollTop : 0, foco = manter && document.activeElement?.dataset?.k;
  $('abas').replaceChildren(...ABAS.map(([k, n]) => { const b = el('button', '', n); b.role = 'tab'; b.dataset.k = 'aba-' + k; b.setAttribute('aria-selected', k === aba); b.onclick = () => abrirAba(k); return b; }));
  palco.foco = ['rosto', 'cabelo'].includes(aba) ? 'rosto' : 'corpo';
  o.replaceChildren(); ({ rosto: aRosto, cabelo: aCabelo, extras: aExtras, roupa: aRoupa, fundo: aFundo })[aba](o); o.scrollTop = y;
  if (foco) document.querySelector(`[data-k="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
}
const titulo = (o, t) => o.append(el('h3', '', t));
function cores(o, t, id, lista, atual, põe) {
  titulo(o, t); const d = el('div', 'cores'); const baixa = (atual || '').toLowerCase();
  for (const c of lista) { const b = el('button'); b.style.setProperty('--c', c); b.dataset.k = id + c; b.setAttribute('aria-label', t + ' ' + c); b.setAttribute('aria-pressed', c === baixa); b.onclick = () => mudar(f => põe(f, c)); d.append(b); }
  const l = el('label'), i = el('input'); i.type = 'color'; i.value = baixa || '#888888'; i.dataset.k = id + 'livre'; i.setAttribute('aria-label', t + ': outra cor'); let ini = false;
  i.oninput = () => { if (!ini) { marco(); ini = true; } põe(ficha, i.value); guardar(); redesenhar(); }; i.onchange = () => abrirAba(aba, true); l.append(i); d.append(l); o.append(d);
}
function regua(o, t, valor, põe) {
  const l = el('label', 'regua'), i = el('input'); i.type = 'range'; i.min = -1; i.max = 1; i.step = .05; i.value = valor || 0; i.dataset.k = 'r-' + t; l.append(el('span', '', t), i); let ini = false;
  i.oninput = () => { if (!ini) { marco(); ini = true; } põe(ficha, +i.value); redesenhar(); }; i.onchange = () => { ini = false; guardar(); }; o.append(l);
}
function escolhas(o, t, id, lista, ligado, põe, padrao) {
  if (t) titulo(o, t); const g = el('div', 'grade');
  for (const [v, n, so] of lista) {
    const foto = so || padrao, b = el('button'); b.dataset.k = id + v; b.setAttribute('aria-pressed', !!ligado(v)); b.onclick = () => mudar(f => põe(f, v));
    const teste = copia(ficha); if (id !== 'x-') põe(teste, v); else { teste.extras = { [v]: v === 'aparelho' ? 'um' : 1 }; if (v === 'aparelho' || v === 'brinco') { teste.cabeca.tipo = 'nao'; teste.cab.tipo = 'raspado'; } }
    if (foto.foco !== 'corpo') teste.extras = id === 'x-' ? teste.extras : {}; b.append(miniatura(id + v + JSON.stringify([ficha.med.nariz, ficha.aj, ficha.pele, ficha.cab, ficha.cabeca, ficha.oculos, foto.foco === 'rosto' ? 0 : [ficha.roupa, ficha.baixo]]), () => palco.retrato(132, 132, { ...foto, ficha: teste, base: false })), n); g.append(b);
  }
  o.append(g);
}
const chipar = (o, t, id, lista, atual, põe) => { titulo(o, t); const d = el('div', 'chips'); for (const [v, n] of lista) { const b = el('button', '', n); b.dataset.k = id + v; b.setAttribute('aria-pressed', v === atual); b.onclick = () => mudar(f => põe(f, v)); d.append(b); } o.append(d); };

function aRosto(o) {
  cores(o, 'Tom da pele', 'p', daFoto ? [daFoto.pele, ...PELES] : PELES, ficha.pele, (f, c) => { f.pele = c; f.labio = labioDe(c); });
  titulo(o, 'Formato');
  for (const [k, n] of [['rosto','Largura'],['altura','Altura'],['queixo','Queixo'],['olhoTam','Olhos'],['olhoAbre','Olhos abertos'],['olhoDist','Entre os olhos'],['sobr','Sobrancelha'],['nariz','Nariz'],['narizLarg','Largura do nariz'],['bocaTam','Boca'],['labio','Lábios'],['sorriso','Sorriso']]) regua(o, n, ficha.aj[k], (f, v) => { f.aj[k] = v; });
  if (daFoto) { const b = el('button', 'segundo', 'Voltar às medidas da foto'); b.style.cssText = 'width:100%;background:var(--cinza);margin-top:8px'; b.onclick = () => mudar(f => { f.aj = {}; f.med = copia(daFoto.med); f.pele = daFoto.pele; f.labio = daFoto.labio; f.olho = daFoto.olho; }); o.append(b); }
  cores(o, 'Cor dos olhos', 'o', Object.values(OLHOS), ficha.olho, (f, c) => { f.olho = c; });
  cores(o, 'Cor da sobrancelha', 's', CABELOS.slice(0, 9), ficha.sobCor, (f, c) => { f.sobCor = c; });
  chipar(o, 'Marcas da pele', 'm', [['nao','Nenhuma'],['sardas','Sardas'],['pinta','Pinta'],['vitiligo','Vitiligo']], ficha.marcas, (f, v) => { f.marcas = v; });
  chipar(o, 'Cílios', 'c', [['nao','Simples'],['sim','Marcados']], ficha.cilios ? 'sim' : 'nao', (f, v) => { f.cilios = v === 'sim'; });
  chipar(o, 'Barba', 'b', [['nao','Sem barba'],['bigode','Bigode'],['cavanhaque','Cavanhaque'],['rala','Rala'],['cheia','Cheia']], ficha.barba, (f, v) => { f.barba = v; });
}
function aCabelo(o) {
  if (['lenco', 'turbante'].includes(ficha.cabeca.tipo)) { const p = el('p', '', 'O cabelo está coberto. Para ver, tire o que está na cabeça em Extras.'); o.append(p); }
  escolhas(o, '', 'c-', TIPOS_CABELO, v => ficha.cab.tipo === v, (f, v) => { f.cab.tipo = v; if (v !== 'careca' && f.cab.linha > .7) f.cab.linha = .66; if (['lenco', 'turbante'].includes(f.cabeca.tipo)) f.cabeca.tipo = 'nao'; }, { foco: 'rosto', giro: -.4 });
  cores(o, 'Cor do cabelo', 'cc', daFoto ? [daFoto.cab.cor, ...CABELOS] : CABELOS, ficha.cab.cor, (f, c) => { f.cab.cor = c; });
  titulo(o, 'Ajustes'); regua(o, 'Volume', ficha.cab.vol, (f, v) => { f.cab.vol = v; }); regua(o, 'Comprimento', ficha.cab.comp, (f, v) => { f.cab.comp = v; });
  regua(o, 'Testa', ((ficha.cab.linha ?? .64) - .63) / .11, (f, v) => { f.cab.linha = .63 + v * .11; });
  chipar(o, 'Franja', 'f', [['nao','Sem franja'],['sim','Com franja']], ficha.cab.franja ? 'sim' : 'nao', (f, v) => { f.cab.franja = v === 'sim'; });
  cores(o, 'Cor dos enfeites', 'ce', CORES, ficha.cab.enfeite, (f, c) => { f.cab.enfeite = c; });
}
function aExtras(o) {
  escolhas(o, 'Do meu jeito', 'x-', EXTRAS, v => ficha.extras[v], (f, v) => { if (f.extras[v]) delete f.extras[v]; else { f.extras[v] = v === 'aparelho' ? 'dois' : 1; if (v === 'cadeira') delete f.extras.bengala; if (v === 'bengala') delete f.extras.cadeira; } }, { foco: 'corpo', giro: .6 });
  const cor = { aparelho: ['corAparelho','Cor do aparelho','#2b7bff'], cadeira: ['corCadeira','Cor da cadeira','#ff4f6d'], fone: ['corFone','Cor do fone','#ff4f6d'], brinco: ['corBrinco','Cor do brinco','#ffc52e'], colar: ['corColar','Cor do colar','#ffffff'], mochila: ['corMochila','Cor da mochila','#ff8a1f'] };
  for (const k in cor) if (ficha.extras[k]) cores(o, cor[k][1], k, CORES, ficha[cor[k][0]] || cor[k][2], (f, c) => { f[cor[k][0]] = c; });
  escolhas(o, 'Óculos', 'o-', OCULOS, v => ficha.oculos.tipo === v, (f, v) => { f.oculos.tipo = v; }, { foco: 'rosto', giro: .2 });
  if (ficha.oculos.tipo !== 'nao') cores(o, 'Cor dos óculos', 'oc', CORES, ficha.oculos.cor, (f, c) => { f.oculos.cor = c; });
  escolhas(o, 'Na cabeça', 'k-', CABECA, v => ficha.cabeca.tipo === v, (f, v) => { f.cabeca.tipo = v; }, { foco: 'rosto', giro: .3, margem: 1.12 });
  if (ficha.cabeca.tipo !== 'nao') { cores(o, 'Cor principal', 'k1', CORES, ficha.cabeca.cor, (f, c) => { f.cabeca.cor = c; }); cores(o, 'Cor do detalhe', 'k2', CORES, ficha.cabeca.cor2, (f, c) => { f.cabeca.cor2 = c; }); }
}
function aRoupa(o) {
  escolhas(o, '', 'r-', ROUPAS, v => ficha.roupa.tipo === v, (f, v) => { f.roupa.tipo = v; }, { foco: 'tronco', giro: .25 });
  cores(o, 'Cor da roupa', 'r1', CORES, ficha.roupa.cor, (f, c) => { f.roupa.cor = c; }); cores(o, 'Cor do detalhe', 'r2', CORES, ficha.roupa.cor2, (f, c) => { f.roupa.cor2 = c; });
  if (!['jaqueta', 'jardineira'].includes(ficha.roupa.tipo)) chipar(o, 'Desenho', 'e', [['nao','Nenhum'],['estrela','Estrela'],['coracao','Coração'],['raio','Raio'],['planeta','Planeta'],['chip','Chip']], ficha.roupa.estampa, (f, v) => { f.roupa.estampa = v; });
  if (ficha.roupa.tipo !== 'vestido') { chipar(o, 'Parte de baixo', 'b', [['calca','Calça'],['bermuda','Bermuda'],['saia','Saia']], ficha.baixo.tipo, (f, v) => { f.baixo.tipo = v; }); if (ficha.roupa.tipo !== 'jardineira') cores(o, 'Cor de baixo', 'b1', CORES, ficha.baixo.cor, (f, c) => { f.baixo.cor = c; }); }
  cores(o, 'Tênis', 't', CORES, ficha.tenis, (f, c) => { f.tenis = c; });
}
function aFundo(o) {
  const g = el('div', 'grade'); for (const k in FUNDOS) { const [n, a, b] = FUNDOS[k], q = el('button'), v = el('span', 'vazio'); v.style.background = `linear-gradient(${a},${b})`; q.dataset.k = 'f-' + k; q.setAttribute('aria-pressed', ficha.fundo === k); q.onclick = () => mudar(f => { f.fundo = k; fundo(k); }); q.append(v, n); g.append(q); } o.append(g);
}
$('pronto').onclick = () => ir('cartao');

// ------------------------------------------------ cartao
let arte = null, cartaoUrl = null, cartaoBlob = null;
async function fazerCartao(refaz = true) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), [, a, b] = FUNDOS[ficha.fundo] || FUNDOS.ceu;
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(.85, b); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.22)'; for (const [q, r, s] of [[170, 250, 1], [900, 380, 1.25], [120, 800, .8], [980, 860, .7]]) { for (const [i, j, k] of [[-70, 10, 48], [0, -14, 68], [72, 8, 52]]) { x.beginPath(); x.arc(q + i * s, r + j * s, k * s, 0, 7); x.fill(); } }
  if (refaz || !arte) arte = palco.retrato(1080, 1200, { giro: .22, base: true });
  const nome = $('apelido').value.trim(); x.drawImage(arte, 0, nome ? 0 : 80);
  try { await document.fonts.load('800 90px Gabarito'); } catch {}
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(12,50,110,.35)'; x.shadowBlur = 18; if (nome) { let t = 110; do x.font = `800 ${t}px Gabarito, sans-serif`; while (x.measureText(nome).width > 940 && (t -= 6) > 40); x.fillText(nome, W / 2, 1300); }
  cartaoBlob = await new Promise(r => c.toBlob(r, 'image/png')); if (cartaoUrl) URL.revokeObjectURL(cartaoUrl); cartaoUrl = URL.createObjectURL(cartaoBlob); $('cartaoImg').src = cartaoUrl;
}
let tNome; $('apelido').oninput = () => { clearTimeout(tNome); tNome = setTimeout(() => fazerCartao(false), 250); };
$('baixar').onclick = async () => {
  $('erroCartao').textContent = ''; if (!cartaoBlob) return;
  if (window.claude?.use) { try { const d = await Promise.race([window.claude.use('downloads'), espera(4000)]); if (!d) throw 0; await d.save({ filename: 'meu-avatar.png', data: cartaoBlob }); } catch { $('erroCartao').textContent = 'Não consegui baixar aqui. Segure o dedo na imagem para salvar.'; } return; }
  const l = el('a'); l.href = cartaoUrl; l.download = 'meu-avatar.png'; l.click(); $('erroCartao').textContent = 'Imagem baixada.';
};

// ------------------------------------------------ privacidade
$('ajuda').onclick = () => { $('apagar').textContent = 'Apagar tudo'; delete $('apagar').dataset.certo; $('info').showModal(); };
$('fechar').onclick = () => $('info').close();
$('apagar').onclick = e => {
  const b = e.currentTarget; if (!b.dataset.certo) { b.dataset.certo = 1; b.textContent = 'Toque de novo para apagar'; return; }
  try { localStorage.removeItem(CHAVE); } catch {} ficha = daFoto = null; passado = []; minis.clear(); arte = cartaoBlob = null; $('apelido').value = ''; if (cartaoUrl) URL.revokeObjectURL(cartaoUrl); cartaoUrl = null; $('cartaoImg').removeAttribute('src'); $('info').close(); ir('inicio'); avisar('Tudo apagado.');
};
addEventListener('pagehide', () => { pararCamera(); jogarFotoFora(); });

try { palco = new Palco($('palco')); ir('inicio'); window.__pronto = true; }
catch (e) { console.error(e); document.querySelector('#inicio .acoes').replaceChildren(el('p', 'selo', 'Este aparelho não consegue mostrar 3D. Tente outro navegador.')); }
