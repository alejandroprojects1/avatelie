// A "ficha" do avatar: medidas + escolhas. So numeros, nomes e cores. Nunca a foto.
import { MEDIA } from './media.js';
import { hex, luz, hsv, OLHOS } from './analise.js';

export const PELES = ['#fbdcc8','#f3c6a8','#e9b18c','#dc9c74','#c9865c','#b37049','#9a5c3a','#80492d','#663822','#4e2a1a','#3a1f15','#2a1712'];
export const CABELOS = ['#1c1614','#3a241a','#5c3821','#8a5630','#b8803f','#e0b769','#a8421f','#8d8a88','#e8e4dc','#e8478b','#7b4be0','#2b8be0','#1fa67a'];
export const CORES = ['#ff4f6d','#ff8a1f','#ffc52e','#2fbf71','#12b5b0','#2b7bff','#7b4be0','#f07fc4','#ffffff','#a9b4c4','#8a5a3b','#262b38'];

export const TIPOS_CABELO = [
  ['careca','Sem cabelo'],['raspado','Raspado'],['curto','Curto'],['topete','Topete'],['espetado','Espetado'],
  ['crespoCurto','Crespo curto'],['black','Black power'],['puffs','Dois puffs'],['cachoCurto','Cachos curtos'],['cachos','Cachos longos'],
  ['nago','Trança nagô'],['trancas','Tranças soltas'],['duasTrancas','Duas tranças'],['chanel','Chanel'],['longo','Liso longo'],['ondulado','Ondulado'],['rabo','Rabo de cavalo'],['coque','Coque']];

const copia = o => JSON.parse(JSON.stringify(o));
const sorteia = l => l[Math.random() * l.length | 0];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mistura = (a, b, t) => hex(lerp(rgb(a), rgb(b), t));

/** Cor do labio a partir da pele, com um pouco do que a foto mostrou. */
export function labioDe(pele, visto) { const b = mistura(pele, luz(rgb(pele)) > 120 ? '#c2414b' : '#8c3a3f', .42); return visto ? mistura(b, visto, .5) : b; }

export function fichaNova() {
  return { v: 1, med: copia(MEDIA), aj: {}, pele: '#c9865c', labio: labioDe('#c9865c'), olho: OLHOS.castanho, sobCor: '#3a241a', cilios: false, marcas: 'nao', barba: 'nao',
    cab: { tipo: 'cachoCurto', cor: '#3a241a', comp: 0, vol: 0, linha: .64, franja: false, risca: .35, enfeite: '#ffc52e' },
    cabeca: { tipo: 'nao', cor: '#7b4be0', cor2: '#ffc52e' }, oculos: { tipo: 'nao', cor: '#262b38' },
    roupa: { tipo: 'camiseta', cor: '#ffc52e', cor2: '#ff4f6d', estampa: 'estrela' }, baixo: { tipo: 'calca', cor: '#2b7bff' }, tenis: '#ff4f6d', extras: {}, fundo: 'ceu' };
}

/** Transforma o que a IA mediu na ficha do avatar. */
export function fichaDaFoto(a) {
  const f = fichaNova(), v = a.visto, c = v.c;
  f.med = copia(a.medidas);
  // pele: a mesma cor, so sem ficar cinza por causa da luz
  f.pele = hex(v.pele);
  f.labio = labioDe(f.pele, hex(v.labio));
  f.olho = OLHOS[v.nomeOlho]; f.nomeOlho = v.nomeOlho;
  let tipo;
  const careca = c.area < .03, cor = v.cab || [40, 28, 22];
  if (careca) tipo = 'careca';
  else if (c.area < .15 && c.topo < .33 && c.desce > .3) tipo = 'raspado';
  else if (c.coer < .32) tipo = c.desce < -.75 ? 'cachos' : c.volAlto > 1.36 ? 'black' : 'crespoCurto';
  else if (c.coer < .43 && c.volAlto > 1.36) tipo = c.desce < -.6 ? 'cachos' : 'cachoCurto';
  else if (c.desce > .06) tipo = c.topo > .43 && c.volAlto < 1.25 ? 'topete' : 'curto';
  else if (c.desce > -.6) tipo = 'chanel';
  else tipo = c.coer < .52 ? 'ondulado' : 'longo';
  f.cab.tipo = tipo;
  // preto puro esconde as formas: clareia um tiquinho
  const l = luz(cor); f.cab.cor = careca ? hex(v.sob) : hex(l < 34 ? lerp(cor, [70, 48, 38], .35) : cor.map(x => Math.min(255, x * (l > 150 ? 1.08 : 1))));
  f.cab.linha = Math.min(.74, Math.max(.52, c.linha)); f.cab.franja = !careca && c.linha < .54;
  f.cab.vol = Math.max(-.7, Math.min(1, tipo === 'black' ? (c.volAlto - 1.58) * 2 : tipo === 'cachoCurto' ? (c.volAlto - 1.4) * 2 : (c.topo - .42) * 5 + (c.volLado - 1.3) * .6 * (c.desce < .06)));
  f.cab.comp = tipo === 'chanel' ? Math.max(-1, Math.min(1, (-.38 - c.desce) * 2.2)) : ['longo','ondulado','cachos'].includes(tipo) ? Math.max(-1, Math.min(1, (-1 - c.desce) * 2)) : 0;
  const lado = (c.testa[4] + c.testa[3]) - (c.testa[0] + c.testa[1]); f.cab.risca = lado > 0 ? .4 : -.4;
  // sobrancelha: entre a cor vista e a do cabelo
  const s = v.sob, ls = luz(s), lp = luz(v.pele); f.sobCor = ls > lp * .72 ? mistura(f.pele, '#3a241a', .5) : hex(lerp(s, l < 200 && !careca ? cor : s, .35));
  const oc = v.oculos.ponte > .3; f.oculos.tipo = oc ? 'redondo' : 'nao';
  const b = v.barba; if (b.q[0] > .35 && b.q[1] > .15) { f.barba = 'cavanhaque'; f.barbaCor = hex(v.barba.cor); }
  if (v.roupa) { const [h, sa, va] = hsv(v.roupa); if (va > .12) { f.roupa.cor = hex(sa > .25 ? v.roupa.map(x => Math.min(255, x * 1.25)) : v.roupa); f.roupa.cor2 = luz(v.roupa) > 150 ? '#ff4f6d' : '#ffffff'; } else { f.roupa.cor = '#262b38'; f.roupa.cor2 = '#ffc52e'; } }
  return f;
}

/** Outro rosto, para quem monta sem foto. */
export function sortearRosto(f) {
  const r = () => Math.random() * 2 - 1;
  for (const k of ['rosto','queixo','altura','olhoTam','olhoDist','olhoAbre','sobr','nariz','narizLarg','bocaTam','labio']) f.aj[k] = +(r() * .85).toFixed(2);
  f.aj.sorriso = +(Math.random() * .8).toFixed(2);
  return f;
}
export function sortearTudo() {
  const f = sortearRosto(fichaNova()), i = Math.random() * PELES.length | 0;
  f.pele = PELES[i]; f.labio = labioDe(f.pele); f.olho = sorteia([OLHOS.preto, OLHOS.castanho, OLHOS.castanho, OLHOS.mel, OLHOS.verde, OLHOS.azul]);
  f.cab.tipo = sorteia(TIPOS_CABELO.slice(1))[0]; f.cab.cor = sorteia(CABELOS.slice(0, Math.random() < .8 ? 7 : 13)); f.sobCor = luz(rgb(f.cab.cor)) > 160 ? '#8a5630' : mistura(f.cab.cor, '#1c1614', .3);
  f.cab.vol = +(r1() * .6).toFixed(2); f.cab.franja = Math.random() < .25;
  sortearRoupa(f); if (Math.random() < .3) f.oculos = { tipo: sorteia(['redondo','quadrado','gatinho']), cor: sorteia(CORES) };
  if (Math.random() < .2) f.marcas = 'sardas';
  return f;
}
const r1 = () => Math.random() * 2 - 1;
export function sortearRoupa(f) {
  const a = sorteia(CORES); let b = sorteia(CORES); while (b === a) b = sorteia(CORES);
  f.roupa = { tipo: sorteia(['camiseta','listrada','regata','moletom','jaqueta','xadrez','time','poa','jardineira','vestido']), cor: a, cor2: b, estampa: sorteia(['nao','estrela','coracao','raio','planeta','chip']) };
  f.baixo = { tipo: sorteia(['calca','calca','bermuda','saia']), cor: sorteia(CORES) }; f.tenis = sorteia(CORES); return f;
}
